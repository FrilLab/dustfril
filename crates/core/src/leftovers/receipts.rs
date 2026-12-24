//! Records that the macOS installer keeps about packages.

use std::{
    collections::HashMap,
    fs,
    path::{Path, PathBuf},
    process::Command,
    time::Duration,
};

use rayon::prelude::*;

use crate::{
    models::InstallRecord,
    operation::CancellationToken,
    process::{self, Limits},
};

const LIMITS: Limits = Limits {
    timeout: Duration::from_secs(20),
    output_bytes: 64 * 1024 * 1024,
};

/// One package with the absolute paths of the files it installed.
#[derive(Debug, Clone)]
pub(super) struct Receipt {
    pub(super) package: String,
    pub(super) installed_ms: Option<u64>,
    pub(super) files: Vec<PathBuf>,
}

/// Reads the records of all packages that are not from Apple.
pub(super) fn read(cancellation: &CancellationToken) -> Result<Vec<Receipt>, String> {
    Ok(pkgutil(&["--pkgs"], cancellation)?
        .lines()
        .filter(|package| !package.is_empty() && !package.starts_with("com.apple."))
        .map(str::to_owned)
        .collect::<Vec<_>>()
        .into_par_iter()
        .filter_map(|package| {
            // A record that cannot be read says nothing, so it is left out.
            let info = pkgutil(&["--pkg-info-plist", &package], cancellation).ok()?;
            let info = plist::Value::from_reader_xml(info.as_bytes()).ok()?;
            let info = info.as_dictionary()?;
            let root = Path::new(info.get("volume")?.as_string()?).join(
                info.get("install-location")
                    .and_then(plist::Value::as_string)
                    .unwrap_or_default()
                    .trim_start_matches('/'),
            );
            let files = pkgutil(&["--only-files", "--files", &package], cancellation)
                .ok()?
                .lines()
                .map(|file| root.join(file))
                .collect();
            Some(Receipt {
                installed_ms: info
                    .get("install-time")
                    .and_then(plist::Value::as_unsigned_integer)
                    .map(|seconds| seconds.saturating_mul(1000)),
                package,
                files,
            })
        })
        .collect())
}

fn pkgutil(arguments: &[&str], cancellation: &CancellationToken) -> Result<String, String> {
    let finished = process::run(
        Command::new("/usr/sbin/pkgutil").args(arguments),
        &LIMITS,
        cancellation,
    )?;
    if finished.status.success() {
        Ok(finished.stdout)
    } else {
        Err("the installer records could not be read".to_owned())
    }
}

/// Finds the packages that installed something at or below each path.
pub(super) fn attribute<'a>(
    receipts: &[Receipt],
    paths: impl Iterator<Item = &'a Path>,
) -> HashMap<PathBuf, Vec<InstallRecord>> {
    let mut found = paths
        .map(|path| (path.to_path_buf(), Vec::new()))
        .collect::<HashMap<_, Vec<InstallRecord>>>();
    for receipt in receipts {
        let mut owned = Vec::<PathBuf>::new();
        for file in &receipt.files {
            for ancestor in file.ancestors() {
                if found.contains_key(ancestor) && !owned.iter().any(|path| path == ancestor) {
                    owned.push(ancestor.to_path_buf());
                }
            }
        }
        if owned.is_empty() {
            continue;
        }
        let record = InstallRecord {
            package: receipt.package.clone(),
            installed_ms: receipt.installed_ms,
            files: receipt.files.len() as u64,
            present: receipt
                .files
                .iter()
                .filter(|file| fs::symlink_metadata(file).is_ok())
                .count() as u64,
        };
        for path in owned {
            found.entry(path).or_default().push(record.clone());
        }
    }
    found
}
