//! Packages installed in `node_modules` by npm, pnpm, Yarn, and Bun.

use std::{
    collections::{BTreeMap, BTreeSet, HashMap, HashSet},
    fs,
    path::{Path, PathBuf},
};

use rayon::prelude::*;

use super::{MAX_LISTED, Progress, read_json, source_host};
use crate::{
    dependency,
    fs::{DirectoryMeasurement, combined_footprint, measure_directory_with},
    models::{
        DependencyEntry, DependencyLockfileStatus, DependencyReport, DependencyReportStatus,
        DependencyScope, DuplicatePackage, Ecosystem, InstalledPackage, LockfileComparison,
        LockfileKind, NodeInstallation, ProjectIdentity,
    },
    operation::CancellationToken,
};

/// Folders in which managers keep the real packages behind links.
const VIRTUAL_STORES: &[&str] = &[".pnpm", ".bun", ".store"];
/// Nesting deeper than this does not come from a package manager.
const MAX_DEPTH: usize = 40;

#[derive(Default)]
struct Found {
    packages: Vec<PathBuf>,
    /// Links at the top level and where they lead.
    top_links: Vec<(String, PathBuf)>,
    external_links: usize,
    partial: bool,
}

pub(super) fn installations(
    projects: &[ProjectIdentity],
    cancellation: &CancellationToken,
    progress: &Progress<'_>,
) -> Vec<NodeInstallation> {
    let found = projects
        .iter()
        .filter_map(|project| {
            let modules = project.root.join("node_modules");
            fs::symlink_metadata(&modules)
                .is_ok_and(|metadata| metadata.is_dir())
                .then(|| {
                    let mut found = Found::default();
                    collect(&modules, &modules, 0, &mut found);
                    progress.expect(found.packages.len());
                    (project, modules, found)
                })
        })
        .collect::<Vec<_>>();
    let mut installations = found
        .into_iter()
        .take_while(|_| !cancellation.is_cancelled())
        .map(|(project, modules, found)| {
            installation(project, projects, modules, found, cancellation, progress)
        })
        .collect::<Vec<_>>();
    installations.sort_by_key(|item| std::cmp::Reverse(item.footprint.logical_bytes));
    installations
}

fn installation(
    project: &ProjectIdentity,
    projects: &[ProjectIdentity],
    modules: PathBuf,
    found: Found,
    cancellation: &CancellationToken,
    progress: &Progress<'_>,
) -> NodeInstallation {
    let lock = Lock::nearest(&project.root, projects);
    // Workspace members install into the shared root, so any of them can
    // declare a package that is at the top level here.
    let declared = projects
        .iter()
        .filter(|member| member.root.starts_with(&project.root))
        .map(|member| dependency::declared_node_packages(&member.root.join("package.json")))
        .collect::<Result<Vec<_>, _>>()
        .map(|names| names.into_iter().flatten().collect::<BTreeSet<_>>())
        .ok();
    let direct = declared.map(|declared| {
        let linked = found
            .top_links
            .iter()
            .filter(|(name, _)| declared.contains(name))
            .map(|(_, target)| target.clone());
        found
            .packages
            .iter()
            .filter(|path| folder_name(&modules, path).is_some_and(|name| declared.contains(&name)))
            .cloned()
            .chain(linked)
            .collect::<HashSet<_>>()
    });

    let measured = measure(&found.packages, cancellation, progress);
    let mut partial = found.partial || cancellation.is_cancelled();
    let unidentified = measured
        .iter()
        .filter(|(package, _)| package.is_none())
        .count();
    let footprint = combined_footprint(measured.iter().map(|(_, measurement)| measurement));
    partial |= footprint.partial;

    let mut packages = measured
        .into_iter()
        .filter_map(|(package, _)| package)
        .collect::<Vec<_>>();
    for package in &mut packages {
        package.scope = match &direct {
            None => DependencyScope::Unknown,
            Some(direct) if direct.contains(&package.path) => DependencyScope::Direct,
            Some(_) => DependencyScope::Transitive,
        };
        if let Ok(lock) = &lock {
            let entry = lock.entries.get(&key(package));
            package.in_lockfile = Some(entry.is_some());
            package.source = entry.and_then(|entry| source_host(entry.source.as_deref()?));
        }
    }
    let lockfile = match lock {
        Ok(lock) => {
            let installed = packages.iter().map(key).collect::<HashSet<_>>();
            LockfileComparison::Compared {
                kind: lock.kind,
                not_in_lockfile: packages
                    .iter()
                    .filter(|package| package.in_lockfile == Some(false))
                    .count(),
                not_installed: lock
                    .entries
                    .keys()
                    .filter(|entry| !installed.contains(*entry))
                    .count(),
            }
        }
        Err(reason) => LockfileComparison::Unavailable(reason),
    };

    let duplicates = duplicates(&packages);
    let package_count = packages.len();
    packages.sort_by(|left, right| {
        right
            .footprint
            .logical_bytes
            .cmp(&left.footprint.logical_bytes)
            .then_with(|| left.path.cmp(&right.path))
    });
    let rest = packages.split_off(packages.len().min(MAX_LISTED));
    NodeInstallation {
        project: project.display_name.clone(),
        path: modules,
        lockfile,
        footprint,
        package_count,
        external_links: found.external_links,
        packages,
        omitted: rest.len(),
        omitted_bytes: rest
            .iter()
            .map(|package| package.footprint.logical_bytes)
            .fold(0, u64::saturating_add),
        duplicates,
        unidentified,
        partial,
    }
}

/// Packages directly inside `modules`, for global installations.
pub(super) fn top_level(
    modules: &Path,
    cancellation: &CancellationToken,
    progress: &Progress<'_>,
) -> Vec<InstalledPackage> {
    let mut found = Found::default();
    collect(modules, modules, 0, &mut found);
    found
        .packages
        .retain(|path| folder_name(modules, path).is_some());
    progress.expect(found.packages.len());
    // A global package owns everything nested in it.
    let mut packages = found
        .packages
        .par_iter()
        .filter_map(|path| {
            let measurement = measure_directory_with(path, cancellation, &HashSet::new());
            progress.advance("Global packages");
            let mut package = identify(path)?;
            package.scope = DependencyScope::Direct;
            package.footprint = measurement.footprint();
            Some(package)
        })
        .collect::<Vec<_>>();
    packages.sort_by_key(|package| std::cmp::Reverse(package.footprint.logical_bytes));
    packages
}

/// Walks package folders only. Package contents are measured later.
fn collect(root: &Path, modules: &Path, depth: usize, found: &mut Found) {
    let Ok(entries) = fs::read_dir(modules) else {
        found.partial = true;
        return;
    };
    if depth > MAX_DEPTH {
        found.partial = true;
        return;
    }
    for entry in entries.flatten() {
        let name = entry.file_name().to_string_lossy().into_owned();
        let path = entry.path();
        let Ok(kind) = entry.file_type() else {
            found.partial = true;
            continue;
        };
        if VIRTUAL_STORES.contains(&name.as_str()) && kind.is_dir() {
            for package in fs::read_dir(&path).into_iter().flatten().flatten() {
                let nested = package.path().join("node_modules");
                if nested.is_dir() {
                    collect(root, &nested, depth + 1, found);
                }
            }
        } else if name.starts_with('.') {
            // Links to programs and manager bookkeeping.
        } else if name.starts_with('@') && kind.is_dir() {
            for scoped in fs::read_dir(&path).into_iter().flatten().flatten() {
                let scoped_name = format!("{name}/{}", scoped.file_name().to_string_lossy());
                if let Ok(kind) = scoped.file_type() {
                    add(root, scoped.path(), scoped_name, kind, depth, found);
                }
            }
        } else {
            add(root, path, name, kind, depth, found);
        }
    }
}

fn add(
    root: &Path,
    path: PathBuf,
    name: String,
    kind: fs::FileType,
    depth: usize,
    found: &mut Found,
) {
    if kind.is_symlink() {
        // Links inside a virtual store connect packages that are listed once.
        if let Ok(target) = fs::canonicalize(&path) {
            let inside = fs::canonicalize(root).is_ok_and(|root| target.starts_with(root));
            if !inside {
                found.external_links += 1;
            } else if depth == 0 {
                let target = fs::canonicalize(root)
                    .ok()
                    .and_then(|canonical| {
                        target
                            .strip_prefix(canonical)
                            .ok()
                            .map(|rest| root.join(rest))
                    })
                    .unwrap_or(target);
                found.top_links.push((name, target));
            }
        }
    } else if kind.is_dir() {
        let nested = path.join("node_modules");
        found.packages.push(path);
        if nested.is_dir() {
            collect(root, &nested, depth + 1, found);
        }
    }
}

fn measure(
    packages: &[PathBuf],
    cancellation: &CancellationToken,
    progress: &Progress<'_>,
) -> Vec<(Option<InstalledPackage>, DirectoryMeasurement)> {
    packages
        .par_iter()
        .map(|path| {
            let nested = HashSet::from([path.join("node_modules")]);
            let measurement = measure_directory_with(path, cancellation, &nested);
            progress.advance("Installed packages");
            let package = identify(path).map(|package| InstalledPackage {
                footprint: measurement.footprint(),
                ..package
            });
            (package, measurement)
        })
        .collect()
}

fn identify(path: &Path) -> Option<InstalledPackage> {
    let metadata = read_json(&path.join("package.json"))?;
    let name = metadata.get("name")?.as_str()?.to_owned();
    let folder = folder_name(
        path.ancestors()
            .find(|path| path.ends_with("node_modules"))?,
        path,
    );
    Some(InstalledPackage {
        version: metadata
            .get("version")
            .and_then(|version| version.as_str())
            .unwrap_or("unknown")
            .to_owned(),
        alias: folder.filter(|folder| *folder != name),
        name,
        path: path.to_path_buf(),
        scope: DependencyScope::Unknown,
        source: None,
        in_lockfile: None,
        footprint: Default::default(),
    })
}

/// `name` or `@scope/name` when `path` is directly inside `modules`.
fn folder_name(modules: &Path, path: &Path) -> Option<String> {
    let relative = path.strip_prefix(modules).ok()?;
    let parts = relative
        .iter()
        .map(|part| part.to_string_lossy())
        .collect::<Vec<_>>();
    match parts.as_slice() {
        [name] => Some(name.to_string()),
        [scope, name] if scope.starts_with('@') => Some(format!("{scope}/{name}")),
        _ => None,
    }
}

fn key(package: &InstalledPackage) -> (String, String) {
    (package.name.clone(), package.version.clone())
}

fn duplicates(packages: &[InstalledPackage]) -> Vec<DuplicatePackage> {
    let mut by_name = BTreeMap::<&str, DuplicatePackage>::new();
    for package in packages {
        let duplicate = by_name
            .entry(&package.name)
            .or_insert_with(|| DuplicatePackage {
                name: package.name.clone(),
                versions: Vec::new(),
                copies: 0,
                logical_bytes: 0,
            });
        duplicate.copies += 1;
        duplicate.logical_bytes = duplicate
            .logical_bytes
            .saturating_add(package.footprint.logical_bytes);
        if !duplicate.versions.contains(&package.version) {
            duplicate.versions.push(package.version.clone());
        }
    }
    let mut duplicates = by_name
        .into_values()
        .filter(|duplicate| duplicate.copies > 1)
        .collect::<Vec<_>>();
    for duplicate in &mut duplicates {
        duplicate.versions.sort();
    }
    duplicates.sort_by_key(|duplicate| std::cmp::Reverse(duplicate.logical_bytes));
    duplicates.truncate(MAX_LISTED);
    duplicates
}

/// Packages recorded by the lockfile that governs a project.
struct Lock {
    kind: LockfileKind,
    entries: HashMap<(String, String), DependencyEntry>,
}

impl Lock {
    /// Uses the project's own lockfile, or the one of the closest parent
    /// project, as workspaces do.
    fn nearest(root: &Path, projects: &[ProjectIdentity]) -> Result<Self, String> {
        let mut own = None;
        for project in root
            .ancestors()
            .filter(|path| projects.iter().any(|project| project.root == *path))
        {
            let report =
                dependency::report(project, &[Ecosystem::Node], &CancellationToken::default())
                    .map_err(|error| error.to_string())
                    .and_then(|reports| reports.into_iter().next().ok_or_else(String::new));
            match report {
                Ok(report) if report.status == DependencyReportStatus::Complete => {
                    return Self::from_report(report);
                }
                // A lockfile that is there but unusable must not be skipped.
                Ok(report) if !is_missing(&report) => return Err(reason(&report)),
                Ok(report) => {
                    own.get_or_insert_with(|| reason(&report));
                }
                Err(error) => return Err(error),
            }
        }
        Err(own.unwrap_or_else(|| "No lockfile was found.".to_owned()))
    }

    fn from_report(report: DependencyReport) -> Result<Self, String> {
        let kind = report
            .lockfile
            .and_then(|lockfile| lockfile.kind)
            .ok_or("The lockfile format is not known.")?;
        Ok(Self {
            kind,
            entries: report
                .resolved_dependencies
                .into_iter()
                .map(|entry| ((entry.name.clone(), entry.version.clone()), entry))
                .collect(),
        })
    }
}

fn is_missing(report: &DependencyReport) -> bool {
    report
        .lockfile
        .as_ref()
        .is_none_or(|lockfile| lockfile.status == DependencyLockfileStatus::Missing)
}

fn reason(report: &DependencyReport) -> String {
    report
        .lockfile
        .as_ref()
        .and_then(|lockfile| lockfile.reason.clone())
        .or_else(|| report.warnings.first().cloned())
        .unwrap_or_else(|| "The lockfile could not be used.".to_owned())
}
