//! Finds the projects below a scan root and decides which lockfile answers for
//! each of them.

use std::{
    collections::{BTreeSet, HashMap},
    fs,
    path::{Path, PathBuf},
};

use crate::{
    caches::Environment,
    dependency,
    error::DustResult,
    fs::{WalkOptions, visit_dirs},
    models::{Ecosystem, LockfileKind, ScanAccessSummary, SecurityNotice, SecurityNoticeKind},
    operation::CancellationToken,
    workspace_scan::exclusions_within,
};

/// Installed or generated content. A manifest in one of these describes a
/// dependency or a build product, not a project.
const NON_PROJECT_DIRECTORIES: &[&str] = &["node_modules", "target", "build", "dist"];

/// Lockfiles that are recognized but not parsed.
const YARN_LOCK: &str = "yarn.lock";
const BUN_BINARY_LOCK: &str = "bun.lockb";

/// What to look for below a root, and what to leave out.
pub(crate) struct Scope<'a> {
    pub root: &'a Path,
    pub ecosystems: Vec<Ecosystem>,
    pub exclusions: &'a [PathBuf],
    pub cancellation: &'a CancellationToken,
    /// Where the settings of the package managers are. Without it no registry
    /// is known.
    pub environment: Option<&'a Environment>,
}

impl Scope<'_> {
    pub fn includes(&self, ecosystem: Ecosystem) -> bool {
        self.ecosystems.contains(&ecosystem)
    }
}

#[derive(Default)]
pub(super) struct Discovery {
    /// Folders that hold a manifest or a lockfile, parents first.
    pub projects: Vec<PathBuf>,
    /// Every `package.json`, including those of installed packages.
    pub node_manifests: Vec<PathBuf>,
    pub notices: Vec<SecurityNotice>,
}

/// Walks the root once. Links, cloud content, other volumes, and excluded
/// folders are not entered. `installed` also enters dependency folders, but
/// only to find `node_manifests`.
pub(super) fn discover(scope: &Scope<'_>, installed: bool) -> DustResult<Discovery> {
    let root = scope.root;
    let options = WalkOptions {
        excluded: exclusions_within(root, scope.exclusions),
        cancellation: scope.cancellation.clone(),
        tolerant: true,
    };
    let names = project_file_names(scope);
    let mut summary = ScanAccessSummary::new(root);
    let mut found = Discovery::default();

    visit_dirs(root, &options, &mut summary, |directory, _| {
        let is_project_location = is_project_location(root, directory);
        if !is_project_location && !installed {
            return false;
        }
        if installed && fs::symlink_metadata(directory.join("package.json")).is_ok() {
            found.node_manifests.push(directory.join("package.json"));
        }
        if is_project_location {
            let files: Vec<_> = names
                .iter()
                .map(|name| directory.join(name))
                .filter_map(|path| Some((fs::symlink_metadata(&path).ok()?, path)))
                .collect();
            let link = files.iter().find(|(metadata, _)| metadata.is_symlink());
            match link {
                // The root was chosen by the user and keeps reading links.
                Some((_, path)) if directory != root => found.notices.push(notice(
                    path,
                    SecurityNoticeKind::Unreadable,
                    "Symbolic links are not followed; this project was not inspected.",
                )),
                _ if files.iter().any(|(metadata, _)| !metadata.is_dir()) => {
                    found.projects.push(directory.to_path_buf());
                }
                _ => {}
            }
        }
        true
    })?;

    found.projects.sort();
    found.node_manifests.sort();
    found.notices.extend(
        summary
            .failure_samples
            .iter()
            .map(|failure| (root.join(&failure.path), failure.reason.clone()))
            .map(|(path, reason)| notice(&path, SecurityNoticeKind::Unreadable, reason)),
    );
    for (count, reason) in [
        (
            summary
                .failures
                .saturating_sub(summary.failure_samples.len() as u64),
            "more folders could not be opened.",
        ),
        (
            summary.cloud_skipped,
            "folder(s) stored in the cloud were not inspected.",
        ),
        (
            summary.mounts_skipped,
            "folder(s) on other volumes were not inspected.",
        ),
    ] {
        if count > 0 {
            found.notices.push(notice(
                root,
                SecurityNoticeKind::Unreadable,
                format!("{count} {reason}"),
            ));
        }
    }
    Ok(found)
}

fn project_file_names(scope: &Scope<'_>) -> Vec<&'static str> {
    let mut names: Vec<_> = LockfileKind::all()
        .iter()
        .filter(|kind| scope.includes(kind.ecosystem()))
        .map(|kind| kind.filename())
        .collect();
    if scope.includes(Ecosystem::Node) {
        names.extend(["package.json", YARN_LOCK, BUN_BINARY_LOCK]);
    }
    if scope.includes(Ecosystem::Rust) {
        names.push("Cargo.toml");
    }
    names
}

/// Hidden folders hold tool stores, virtual environments, and caches. Only
/// `.github` is known to hold projects, namely local actions.
pub(crate) fn is_project_location(root: &Path, directory: &Path) -> bool {
    directory
        .strip_prefix(root)
        .unwrap_or(directory)
        .components()
        .all(|component| {
            let name = component.as_os_str().to_string_lossy();
            !NON_PROJECT_DIRECTORIES.contains(&name.as_ref())
                && (!name.starts_with('.') || name == ".github")
        })
}

/// Reports lockfiles of a project that exist but are not parsed.
pub(super) fn unsupported_lockfiles(project: &Path) -> Vec<SecurityNotice> {
    let yarn = project.join(YARN_LOCK);
    let bun = project.join(BUN_BINARY_LOCK);
    let mut notices = Vec::new();
    if yarn.is_file() {
        notices.push(notice(
            &yarn,
            SecurityNoticeKind::UnsupportedLockfile,
            "Yarn lockfiles are not supported.",
        ));
    }
    // Bun keeps the old binary file after it switches to the text format.
    if bun.is_file() && !project.join(LockfileKind::BunLock.filename()).is_file() {
        notices.push(notice(
            &bun,
            SecurityNoticeKind::UnsupportedLockfile,
            "The binary bun.lockb format is not supported.",
        ));
    }
    notices
}

pub(super) fn notice(
    path: &Path,
    kind: SecurityNoticeKind,
    reason: impl Into<String>,
) -> SecurityNotice {
    SecurityNotice {
        path: path.to_path_buf(),
        kind,
        reason: reason.into(),
    }
}

/// Remembers which workspace members the lockfiles of parent folders record.
#[derive(Default)]
pub(super) struct ParentLockfiles {
    members: HashMap<PathBuf, Option<BTreeSet<String>>>,
}

impl ParentLockfiles {
    /// Whether a workspace above the project resolves its dependencies, so
    /// that the project is not expected to have a lockfile of its own.
    pub fn cover(&mut self, root: &Path, project: &Path, ecosystem: Ecosystem) -> bool {
        project
            .ancestors()
            .skip(1)
            .take_while(|parent| parent.starts_with(root))
            .any(|parent| self.covers_from(parent, project, ecosystem))
    }

    fn covers_from(&mut self, parent: &Path, project: &Path, ecosystem: Ecosystem) -> bool {
        let lockfiles: Vec<_> = LockfileKind::all()
            .iter()
            .filter(|kind| kind.ecosystem() == ecosystem)
            .map(|kind| (*kind, parent.join(kind.filename())))
            .filter(|(_, path)| path.is_file())
            .collect();
        if lockfiles.is_empty() {
            // The workspace itself is reported for its missing or unsupported
            // lockfile. Repeating that for every member adds nothing.
            return declares_workspace(parent, ecosystem);
        }

        let member = match ecosystem {
            Ecosystem::Rust => cargo_package_name(project),
            _ => project.strip_prefix(parent).ok().map(|relative| {
                relative
                    .components()
                    .map(|component| component.as_os_str().to_string_lossy())
                    .collect::<Vec<_>>()
                    .join("/")
            }),
        };
        lockfiles.into_iter().any(|(kind, path)| {
            let members = self
                .members
                .entry(path)
                .or_insert_with_key(|path| dependency::lockfile_members(path, kind).ok());
            match (members, &member) {
                (Some(members), Some(member)) => members.contains(member),
                // An unreadable lockfile is reported where it is.
                (None, _) => true,
                (Some(_), None) => false,
            }
        })
    }
}

fn declares_workspace(directory: &Path, ecosystem: Ecosystem) -> bool {
    match ecosystem {
        Ecosystem::Rust => {
            read_toml(directory).is_some_and(|manifest| manifest.get("workspace").is_some())
        }
        _ => {
            directory.join("pnpm-workspace.yaml").is_file()
                || fs::read_to_string(directory.join("package.json"))
                    .ok()
                    .and_then(|content| serde_json::from_str::<serde_json::Value>(&content).ok())
                    .is_some_and(|manifest| manifest.get("workspaces").is_some())
        }
    }
}

fn cargo_package_name(project: &Path) -> Option<String> {
    let manifest = read_toml(project)?;
    let name = manifest.get("package")?.get("name")?.as_str()?;
    Some(name.to_owned())
}

fn read_toml(directory: &Path) -> Option<toml::Value> {
    toml::from_str(&fs::read_to_string(directory.join("Cargo.toml")).ok()?).ok()
}
