//! Lists the applications a user can pick. Only `Contents/Info.plist` is read;
//! no application is started and no signature is checked.

use std::{
    collections::HashSet,
    fs, io,
    path::{Path, PathBuf},
};

use super::application;
use crate::{
    caches::{Environment, System},
    fs::measure_directory_with,
    inventory::modified_ms,
    models::{ApplicationSize, InstalledApplication, InstalledApplications},
    operation::CancellationToken,
};

/// Direct `.app` bundles of the system-wide and the user's own folder.
pub(crate) fn list(environment: &Environment) -> InstalledApplications {
    list_in(environment, &folders(environment))
}

/// Measures every listed application and reports each size as it is known.
pub(crate) fn measure(
    environment: &Environment,
    cancellation: &CancellationToken,
    on_size: &dyn Fn(ApplicationSize),
) {
    measure_in(environment, &folders(environment), cancellation, on_size);
}

fn folders(environment: &Environment) -> [PathBuf; 2] {
    [
        PathBuf::from("/Applications"),
        environment.home.join("Applications"),
    ]
}

pub(super) fn list_in(environment: &Environment, folders: &[PathBuf]) -> InstalledApplications {
    if environment.system != System::MacOs {
        return InstalledApplications::default();
    }
    let mut found = InstalledApplications {
        supported: true,
        ..InstalledApplications::default()
    };
    for folder in folders {
        let entries = match fs::read_dir(folder) {
            Ok(entries) => entries,
            Err(error) if error.kind() == io::ErrorKind::NotFound => continue,
            Err(_) => {
                found.unreadable_folders.push(folder.clone());
                continue;
            }
        };
        for entry in entries.flatten() {
            let path = entry.path();
            // `file_type` does not follow links, so a linked bundle is left out.
            if !is_bundle_name(&path) || !entry.file_type().is_ok_and(|kind| kind.is_dir()) {
                continue;
            }
            match application::read(&path) {
                Ok(bundle) if bundle.is_from_apple() => {}
                Ok(bundle) => found.applications.push(InstalledApplication {
                    name: bundle.name().map_or_else(
                        || {
                            path.file_stem()
                                .unwrap_or_default()
                                .to_string_lossy()
                                .into_owned()
                        },
                        str::to_owned,
                    ),
                    bundle_identifier: bundle.identifier,
                    version: bundle.version,
                    last_modified_ms: changed_ms(&path),
                    path,
                }),
                Err(_) => found.unreadable += 1,
            }
        }
    }
    found
        .applications
        .sort_by_cached_key(|app| (app.name.to_lowercase(), app.path.clone()));
    found
}

pub(super) fn measure_in(
    environment: &Environment,
    folders: &[PathBuf],
    cancellation: &CancellationToken,
    on_size: &dyn Fn(ApplicationSize),
) {
    for app in list_in(environment, folders).applications {
        let measurement = measure_directory_with(&app.path, cancellation, &HashSet::new());
        if cancellation.is_cancelled() {
            return;
        }
        on_size(ApplicationSize {
            path: app.path,
            logical_bytes: measurement.size_bytes,
            partial: measurement.is_partial(),
        });
    }
}

/// An update in place changes the metadata but not the date of the bundle folder.
fn changed_ms(bundle: &Path) -> Option<u64> {
    modified_ms(bundle).max(modified_ms(&bundle.join("Contents/Info.plist")))
}

fn is_bundle_name(path: &Path) -> bool {
    path.extension()
        .is_some_and(|extension| extension.eq_ignore_ascii_case("app"))
}
