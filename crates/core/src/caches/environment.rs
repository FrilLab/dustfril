//! Resolves tool locations from environment variables and single settings.
//!
//! No tool is started and no configuration is executed. Only the one setting
//! that names a location is read; other values, such as tokens, are dropped.

use std::{
    collections::HashMap,
    ffi::OsString,
    fs,
    path::{Path, PathBuf},
};

use directories::BaseDirs;

use crate::models::{Evidence, EvidenceKind};

/// The PATH macOS gives to an application that is opened from Finder.
const SYSTEM_PATH: [&str; 4] = ["/usr/bin", "/bin", "/usr/sbin", "/sbin"];

const MAX_SETTINGS_BYTES: u64 = 1024 * 1024;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum System {
    MacOs,
    Linux,
    Other,
}

pub(crate) struct Environment {
    pub home: PathBuf,
    pub system: System,
    pub variables: HashMap<String, OsString>,
}

/// A location and why it is believed to be in use.
pub(super) type Resolved = Result<(PathBuf, Evidence), String>;

/// The value of one setting in a file, when the file has it.
pub(super) type Setting = (PathBuf, Option<String>);

impl Environment {
    pub(crate) fn current() -> Option<Self> {
        Some(Self {
            home: BaseDirs::new()?.home_dir().to_path_buf(),
            system: match std::env::consts::OS {
                "macos" => System::MacOs,
                "linux" => System::Linux,
                _ => System::Other,
            },
            variables: std::env::vars_os()
                .filter_map(|(name, value)| Some((name.into_string().ok()?, value)))
                .collect(),
        })
    }

    /// Nothing of the computer that runs the tests.
    #[cfg(test)]
    pub(crate) fn isolated() -> Self {
        Self {
            home: PathBuf::from("/dustfril-test-without-home"),
            system: System::Other,
            variables: HashMap::new(),
        }
    }

    pub(crate) fn variable(&self, name: &str) -> Option<PathBuf> {
        self.variables
            .get(name)
            .filter(|value| !value.is_empty())
            .map(PathBuf::from)
    }

    /// Directories to look for programs in. A desktop application does not get
    /// the shell's PATH, so the usual install locations are added. They come
    /// first when PATH has only system folders, as they do in a shell.
    pub(crate) fn search_path(&self) -> Vec<PathBuf> {
        let mut directories = Vec::new();
        if let Some(path) = self.variables.get("PATH") {
            let from_path: Vec<PathBuf> = std::env::split_paths(path).collect();
            let homebrew = ["/opt/homebrew/bin", "/usr/local/bin"].map(PathBuf::from);
            if self.system != System::MacOs {
                directories.extend(from_path);
            } else if from_path
                .iter()
                .all(|path| SYSTEM_PATH.iter().any(|system| path == Path::new(system)))
            {
                directories.extend(homebrew.into_iter().chain(from_path));
            } else {
                directories.extend(from_path.into_iter().chain(homebrew));
            }
            if self.system != System::Other {
                directories.extend(["/usr/bin", "/bin"].map(PathBuf::from));
            }
        }
        directories.extend([".cargo/bin", ".bun/bin"].map(|path| self.home.join(path)));
        let mut seen = std::collections::HashSet::new();
        directories.retain(|path| path.is_absolute() && seen.insert(path.clone()));
        directories
    }

    /// The per-user cache directory tools use by convention.
    pub(crate) fn caches(&self) -> PathBuf {
        match self.system {
            System::MacOs => self.home.join("Library/Caches"),
            _ => self.xdg_cache(),
        }
    }

    pub(crate) fn xdg_cache(&self) -> PathBuf {
        self.variable("XDG_CACHE_HOME")
            .unwrap_or_else(|| self.home.join(".cache"))
    }

    /// Applies the usual precedence: environment, settings, then default.
    pub(super) fn resolve(
        &self,
        variables: &[&str],
        settings: Vec<Setting>,
        default: PathBuf,
    ) -> Resolved {
        for name in variables {
            if let Some(path) = self.variable(name) {
                return if path.is_absolute() {
                    Ok((
                        path,
                        Evidence::new(EvidenceKind::ConfiguredLocation, format!("Set by {name}")),
                    ))
                } else {
                    Err(format!("{name} is not an absolute path"))
                };
            }
        }
        for (file, value) in settings {
            if let Some(value) = value {
                return self
                    .expand(&value)
                    .map(|path| {
                        (
                            path,
                            Evidence::new(
                                EvidenceKind::ConfiguredLocation,
                                format!("Set in {}", file.display()),
                            ),
                        )
                    })
                    .ok_or_else(|| {
                        format!("{} sets a location DustFril cannot resolve", file.display())
                    });
            }
        }
        Ok((
            default,
            Evidence::new(EvidenceKind::DefaultLocation, "Documented default location"),
        ))
    }

    /// Accepts absolute and home-relative paths without other substitutions.
    pub(super) fn expand(&self, value: &str) -> Option<PathBuf> {
        if value.contains('$') || value.contains('%') || value.contains('{') {
            return None;
        }
        let path = match value.strip_prefix("~/") {
            Some(relative) => self.home.join(relative),
            None => PathBuf::from(value),
        };
        path.is_absolute().then_some(path)
    }
}

/// Reads a small settings file. Missing and unreadable files have no setting.
pub(super) fn settings(path: &Path) -> Option<String> {
    let metadata = fs::metadata(path).ok()?;
    (metadata.is_file() && metadata.len() <= MAX_SETTINGS_BYTES)
        .then(|| fs::read_to_string(path).ok())
        .flatten()
}

/// Reads `key = value` from an ini-like file such as `.npmrc` or `pip.conf`.
pub(super) fn ini_setting(path: PathBuf, key: &str) -> Setting {
    let value = settings(&path).and_then(|content| {
        content
            .lines()
            .filter_map(|line| line.split_once('='))
            .filter(|(name, _)| name.trim() == key)
            .map(|(_, value)| unquote(value))
            .next_back()
    });
    (path, value)
}

/// Reads `key value` from a Yarn Classic configuration file.
pub(super) fn yarnrc_setting(path: PathBuf, key: &str) -> Setting {
    let value = settings(&path).and_then(|content| {
        content
            .lines()
            .filter_map(|line| line.trim().split_once(char::is_whitespace))
            .filter(|(name, _)| unquote(name) == key)
            .map(|(_, value)| unquote(value))
            .next_back()
    });
    (path, value)
}

pub(super) fn yaml_setting(path: PathBuf, key: &str) -> Setting {
    let value = settings(&path)
        .and_then(|content| serde_yaml::from_str::<serde_yaml::Value>(&content).ok())
        .and_then(|document| Some(document.get(key)?.as_str()?.to_owned()));
    (path, value)
}

/// Reads a list of locations. An entry is a path or a map with a `path`.
pub(super) fn yaml_paths(path: &Path, key: &str) -> Vec<String> {
    settings(path)
        .and_then(|content| serde_yaml::from_str::<serde_yaml::Value>(&content).ok())
        .and_then(|document| Some(document.get(key)?.as_sequence()?.clone()))
        .unwrap_or_default()
        .iter()
        .filter_map(|entry| {
            let path = entry.as_str().or_else(|| entry.get("path")?.as_str())?;
            Some(path.to_owned())
        })
        .collect()
}

pub(super) fn toml_setting(path: PathBuf, keys: &[&str]) -> Setting {
    let value = settings(&path)
        .and_then(|content| content.parse::<toml::Table>().ok())
        .and_then(|table| {
            let (first, rest) = keys.split_first()?;
            let mut value = table.get(*first)?;
            for key in rest {
                value = value.get(key)?;
            }
            Some(value.as_str()?.to_owned())
        });
    (path, value)
}

pub(super) fn json_setting(path: PathBuf, keys: &[&str]) -> Setting {
    let value = settings(&path)
        .and_then(|content| serde_json::from_str::<serde_json::Value>(&content).ok())
        .and_then(|document| {
            let value = keys
                .iter()
                .try_fold(&document, |value, key| value.get(*key))?;
            Some(value.as_str()?.to_owned())
        });
    (path, value)
}

fn unquote(value: &str) -> String {
    value
        .trim()
        .trim_matches(|quote| quote == '"' || quote == '\'')
        .to_owned()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn search_path(path: &str) -> Vec<PathBuf> {
        Environment {
            home: PathBuf::from("/Users/dev"),
            system: System::MacOs,
            variables: HashMap::from([("PATH".to_owned(), path.into())]),
        }
        .search_path()
    }

    #[test]
    fn finder_and_a_shell_find_the_same_program_first() {
        let position = |path: &str, directory: &str| {
            search_path(path)
                .iter()
                .position(|known| known == Path::new(directory))
                .unwrap()
        };
        let finder = "/usr/bin:/bin:/usr/sbin:/sbin";
        let shell = "/opt/homebrew/bin:/Users/dev/.cargo/bin:/usr/local/bin:/usr/bin:/bin";

        for path in [finder, shell] {
            assert!(position(path, "/opt/homebrew/bin") < position(path, "/usr/bin"));
            assert!(position(path, "/usr/local/bin") < position(path, "/usr/bin"));
            assert!(search_path(path).contains(&PathBuf::from("/Users/dev/.cargo/bin")));
        }
    }

    #[test]
    fn a_chosen_order_in_path_is_kept() {
        let paths = search_path("/Users/dev/tools:/usr/bin");

        assert_eq!(paths[0], Path::new("/Users/dev/tools"));
        assert_eq!(paths[1], Path::new("/usr/bin"));
    }
}
