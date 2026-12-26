//! Saved workspaces, exclusions, and Keep protections.

use std::{
    fs, io,
    path::{Path, PathBuf},
};

use serde::{Deserialize, Serialize};

use crate::{
    error::{DustError, DustResult},
    models::{LastScan, Preferences, SavedWorkspace, VolumeThreshold},
    persist,
};

const VERSION: u32 = 1;
const FILE_NAME: &str = "workspaces.json";

#[derive(Serialize, Deserialize)]
struct PreferencesFile {
    version: u32,
    #[serde(flatten)]
    preferences: Preferences,
}

/// One change to the saved preferences.
#[derive(Debug, Clone, Deserialize, PartialEq, Eq)]
#[serde(tag = "type", rename_all = "camelCase", deny_unknown_fields)]
pub enum PreferenceChange {
    AddWorkspace { path: PathBuf },
    RemoveWorkspace { path: PathBuf },
    AddExclusion { path: PathBuf },
    RemoveExclusion { path: PathBuf },
    Keep { path: PathBuf },
    StopKeeping { path: PathBuf },
    SetThreshold(VolumeThreshold),
    ClearThreshold { volume: PathBuf },
    KeepHistory { days: Option<u32> },
}

/// Loads the preferences. An unreadable file is an error rather than an empty
/// result, because it may hold Keep protections.
pub(crate) fn load() -> DustResult<Preferences> {
    let path = persist::state_path(FILE_NAME)?;
    persist::with_lock(&path, || read(&path))
}

pub(crate) fn apply(change: PreferenceChange) -> DustResult<Preferences> {
    update(&persist::state_path(FILE_NAME)?, |preferences| {
        apply_to(preferences, change)
    })
}

/// Stores the outcome of a completed scan for a saved workspace.
pub(crate) fn record_scan(root: &Path, scan: LastScan) -> DustResult<Preferences> {
    update(&persist::state_path(FILE_NAME)?, |preferences| {
        let root = canonical_or_given(root);
        if let Some(workspace) = preferences
            .workspaces
            .iter_mut()
            .find(|workspace| workspace.path == root)
        {
            workspace.last_scan = Some(scan);
        }
        Ok(())
    })
}

fn update(
    path: &Path,
    change: impl FnOnce(&mut Preferences) -> DustResult<()>,
) -> DustResult<Preferences> {
    persist::with_lock(path, || {
        let mut preferences = read(path)?;
        change(&mut preferences)?;
        let content = serde_json::to_vec_pretty(&PreferencesFile {
            version: VERSION,
            preferences: preferences.clone(),
        })
        .map_err(|error| DustError::Preferences(error.to_string()))?;
        persist::write_atomic(path, &content)?;
        Ok(preferences)
    })
}

fn read(path: &Path) -> DustResult<Preferences> {
    let content = match fs::read(path) {
        Ok(content) => content,
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(Preferences::default()),
        Err(error) => return Err(error.into()),
    };
    let file: PreferencesFile = serde_json::from_slice(&content).map_err(|error| {
        DustError::Preferences(format!("{} is not readable: {error}", path.display()))
    })?;
    if file.version != VERSION {
        return Err(DustError::Preferences(format!(
            "{} was written by a different DustFril version",
            path.display()
        )));
    }
    Ok(file.preferences)
}

fn apply_to(preferences: &mut Preferences, change: PreferenceChange) -> DustResult<()> {
    match change {
        PreferenceChange::AddWorkspace { path } => {
            let path = existing_directory(&path)?;
            if !preferences
                .workspaces
                .iter()
                .any(|workspace| workspace.path == path)
            {
                preferences.workspaces.push(SavedWorkspace {
                    path,
                    last_scan: None,
                });
            }
        }
        // A saved path may no longer exist, so removal matches it literally.
        PreferenceChange::RemoveWorkspace { path } => {
            let canonical = canonical_or_given(&path);
            preferences
                .workspaces
                .retain(|workspace| workspace.path != path && workspace.path != canonical);
        }
        PreferenceChange::AddExclusion { path } => add(&mut preferences.exclusions, &path)?,
        PreferenceChange::RemoveExclusion { path } => remove(&mut preferences.exclusions, &path),
        PreferenceChange::Keep { path } => add(&mut preferences.kept, &path)?,
        PreferenceChange::StopKeeping { path } => remove(&mut preferences.kept, &path),
        PreferenceChange::SetThreshold(threshold) => {
            preferences
                .thresholds
                .retain(|known| known.volume != threshold.volume);
            preferences.thresholds.push(threshold);
        }
        PreferenceChange::ClearThreshold { volume } => preferences
            .thresholds
            .retain(|threshold| threshold.volume != volume),
        PreferenceChange::KeepHistory { days } => {
            if days == Some(0) {
                return Err(DustError::Preferences(
                    "Activity must be kept for at least one day".to_owned(),
                ));
            }
            preferences.history_days = days;
        }
    }
    Ok(())
}

fn existing_directory(path: &Path) -> DustResult<PathBuf> {
    let metadata =
        fs::symlink_metadata(path).map_err(|_| DustError::InvalidPath(path.to_path_buf()))?;
    if !metadata.is_dir() {
        return Err(DustError::InvalidPath(path.to_path_buf()));
    }
    Ok(fs::canonicalize(path)?)
}

fn add(paths: &mut Vec<PathBuf>, path: &Path) -> DustResult<()> {
    let path = fs::canonicalize(path).map_err(|_| DustError::InvalidPath(path.to_path_buf()))?;
    if !paths.contains(&path) {
        paths.push(path);
    }
    Ok(())
}

fn remove(paths: &mut Vec<PathBuf>, path: &Path) {
    let canonical = canonical_or_given(path);
    paths.retain(|known| known != path && *known != canonical);
}

fn canonical_or_given(path: &Path) -> PathBuf {
    fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf())
}

#[cfg(test)]
mod tests {
    use tempfile::TempDir;

    use super::*;

    fn change(path: &Path, change: PreferenceChange) -> DustResult<Preferences> {
        update(path, |preferences| apply_to(preferences, change))
    }

    #[test]
    fn workspaces_and_protections_survive_a_restart_without_duplicates() {
        let temp = TempDir::new().unwrap();
        let file = temp.path().join(FILE_NAME);
        let workspace = temp.path().join("작업 공간");
        fs::create_dir(&workspace).unwrap();

        for _ in 0..2 {
            change(
                &file,
                PreferenceChange::AddWorkspace {
                    path: workspace.clone(),
                },
            )
            .unwrap();
            change(
                &file,
                PreferenceChange::Keep {
                    path: workspace.clone(),
                },
            )
            .unwrap();
        }

        let loaded = read(&file).unwrap();
        let canonical = fs::canonicalize(&workspace).unwrap();
        assert_eq!(loaded.workspaces.len(), 1);
        assert_eq!(loaded.workspaces[0].path, canonical);
        assert_eq!(loaded.kept, [canonical]);
    }

    #[test]
    fn a_disconnected_workspace_can_still_be_removed() {
        let temp = TempDir::new().unwrap();
        let file = temp.path().join(FILE_NAME);
        let workspace = temp.path().join("external");
        fs::create_dir(&workspace).unwrap();
        let saved = change(
            &file,
            PreferenceChange::AddWorkspace {
                path: workspace.clone(),
            },
        )
        .unwrap()
        .workspaces[0]
            .path
            .clone();
        fs::remove_dir(&workspace).unwrap();

        let left = change(&file, PreferenceChange::RemoveWorkspace { path: saved }).unwrap();

        assert!(left.workspaces.is_empty());
    }

    #[test]
    fn unreadable_preferences_are_an_error_and_are_not_overwritten() {
        let temp = TempDir::new().unwrap();
        let file = temp.path().join(FILE_NAME);
        for content in ["not json", r#"{"version": 99}"#] {
            fs::write(&file, content).unwrap();

            let result = change(
                &file,
                PreferenceChange::Keep {
                    path: temp.path().to_path_buf(),
                },
            );

            assert!(matches!(result, Err(DustError::Preferences(_))));
            assert_eq!(fs::read_to_string(&file).unwrap(), content);
        }
    }

    #[test]
    fn a_missing_folder_cannot_be_registered() {
        let temp = TempDir::new().unwrap();
        let result = change(
            &temp.path().join(FILE_NAME),
            PreferenceChange::AddWorkspace {
                path: temp.path().join("missing"),
            },
        );
        assert!(matches!(result, Err(DustError::InvalidPath(_))));
    }
}
