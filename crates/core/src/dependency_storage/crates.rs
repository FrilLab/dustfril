//! Crate sources in Cargo's registry cache, compared with known lockfiles.

use std::{
    collections::{BTreeMap, HashSet},
    fs,
    path::{Path, PathBuf},
};

use rayon::prelude::*;

use super::MAX_LISTED;
use crate::{
    caches::Environment,
    dependency,
    fs::measure_directory_with,
    models::{CachedCrate, CrateReference, CrateSources, ProjectIdentity},
    operation::CancellationToken,
};

pub(super) fn sources(
    environment: &Environment,
    projects: &[ProjectIdentity],
    complete: bool,
    cancellation: &CancellationToken,
    warnings: &mut Vec<String>,
) -> CrateSources {
    let home = environment
        .variable("CARGO_HOME")
        .unwrap_or_else(|| environment.home.join(".cargo"));
    let registry = home.join("registry");
    if !registry.is_dir() {
        return CrateSources::default();
    }

    let mut lockfiles = BTreeMap::<PathBuf, Option<HashSet<(String, String)>>>::new();
    // Without any lockfile, "not observed" would describe every crate.
    let mut decidable = complete && !projects.is_empty();
    for project in projects {
        // Workspace members share the lockfile of their workspace.
        let Some(lockfile) = project
            .root
            .ancestors()
            .map(|folder| folder.join("Cargo.lock"))
            .find(|lockfile| lockfile.is_file())
        else {
            // Its dependencies are not recorded anywhere.
            decidable = false;
            continue;
        };
        let own = lockfile.parent() == Some(project.root.as_path());
        let packages = lockfiles.entry(lockfile).or_insert_with_key(|lockfile| {
            dependency::cargo_lock_packages(lockfile)
                .map(HashSet::from_iter)
                .map_err(|error| {
                    warnings.push(format!("{} was not read: {error}", lockfile.display()));
                })
                .ok()
        });
        // A lockfile further up that does not list the project belongs to
        // something else.
        decidable &= packages.as_ref().is_some_and(|packages| {
            own || package_name(&project.root)
                .is_some_and(|name| packages.iter().any(|(package, _)| *package == name))
        });
    }
    let recorded = lockfiles.values().flatten().collect::<Vec<_>>();
    let lockfiles_read = recorded.len();

    // One index can have several folders, for example `github.com-…` and
    // `index.crates.io-…` for crates.io. Each holds its own copies.
    let mut crates = BTreeMap::<(String, String, String), (u64, u64)>::new();
    for (index, path) in indexes(&registry.join("cache")) {
        for entry in fs::read_dir(&path).into_iter().flatten().flatten() {
            let file = entry.file_name().to_string_lossy().into_owned();
            if let Some((name, version)) = file.strip_suffix(".crate").and_then(split)
                && let Ok(metadata) = entry.metadata()
                && metadata.is_file()
            {
                let archived = &mut crates.entry((name, version, index.clone())).or_default().0;
                *archived = archived.saturating_add(metadata.len());
            }
        }
    }
    let unpacked = indexes(&registry.join("src"))
        .into_iter()
        .flat_map(|(index, path)| {
            fs::read_dir(path)
                .into_iter()
                .flatten()
                .flatten()
                .filter(|entry| entry.file_type().is_ok_and(|kind| kind.is_dir()))
                .filter_map(move |entry| {
                    let (name, version) = split(&entry.file_name().to_string_lossy())?;
                    Some(((name, version, index.clone()), entry.path()))
                })
        })
        .collect::<Vec<_>>()
        .into_par_iter()
        .map(|(key, path)| {
            let measurement = measure_directory_with(&path, cancellation, &HashSet::new());
            (key, measurement.footprint().logical_bytes)
        })
        .collect::<Vec<_>>();
    for (key, bytes) in unpacked {
        let unpacked = &mut crates.entry(key).or_default().1;
        *unpacked = unpacked.saturating_add(bytes);
    }
    decidable &= !cancellation.is_cancelled();

    let mut crates = crates
        .into_iter()
        .map(
            |((name, version, source), (archive_bytes, unpacked_bytes))| {
                let package = (name.clone(), version.clone());
                let reference = if recorded.iter().any(|known| known.contains(&package)) {
                    CrateReference::Referenced
                } else if decidable {
                    CrateReference::NotObserved
                } else {
                    CrateReference::Unknown
                };
                CachedCrate {
                    name,
                    version,
                    source,
                    archive_bytes,
                    unpacked_bytes,
                    reference,
                }
            },
        )
        .collect::<Vec<_>>();
    let bytes = |item: &CachedCrate| item.archive_bytes.saturating_add(item.unpacked_bytes);
    let total = |crates: &[CachedCrate]| crates.iter().map(bytes).fold(0, u64::saturating_add);
    let not_observed_bytes = decidable.then(|| {
        crates
            .iter()
            .filter(|item| item.reference == CrateReference::NotObserved)
            .map(bytes)
            .fold(0, u64::saturating_add)
    });
    crates.sort_by_key(|item| std::cmp::Reverse(bytes(item)));
    let (crate_count, logical_bytes) = (crates.len(), total(&crates));
    let rest = crates.split_off(crates.len().min(MAX_LISTED));

    CrateSources {
        path: Some(registry),
        crate_count,
        logical_bytes,
        lockfiles_read,
        not_observed_bytes,
        omitted: rest.len(),
        omitted_bytes: total(&rest),
        crates,
    }
}

fn package_name(root: &Path) -> Option<String> {
    let manifest = fs::read_to_string(root.join("Cargo.toml")).ok()?;
    let manifest = manifest.parse::<toml::Table>().ok()?;
    let name = manifest.get("package")?.get("name")?.as_str()?;
    Some(name.to_owned())
}

/// Registry folders are named `<host>-<16 hexadecimal digits>`.
fn indexes(path: &Path) -> Vec<(String, PathBuf)> {
    fs::read_dir(path)
        .into_iter()
        .flatten()
        .flatten()
        .filter(|entry| entry.file_type().is_ok_and(|kind| kind.is_dir()))
        .map(|entry| {
            let name = entry.file_name().to_string_lossy().into_owned();
            let host = name
                .rsplit_once('-')
                .map_or(name.as_str(), |(host, _)| host);
            let host = match host {
                "index.crates.io" | "github.com" => "crates.io",
                other => other,
            };
            (host.to_owned(), entry.path())
        })
        .collect()
}

/// Splits `name-1.2.3` at the first dash that starts a full version.
fn split(folder: &str) -> Option<(String, String)> {
    folder.match_indices('-').find_map(|(index, _)| {
        let version = &folder[index + 1..];
        let numbers = version.split(['-', '+']).next()?.split('.');
        (index > 0
            && numbers.clone().count() == 3
            && numbers
                .into_iter()
                .all(|part| !part.is_empty() && part.bytes().all(|byte| byte.is_ascii_digit())))
        .then(|| (folder[..index].to_owned(), version.to_owned()))
    })
}
