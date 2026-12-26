//! Applications that are installed now, wherever they are.

use std::{
    collections::HashSet,
    path::{Path, PathBuf},
    process::Command,
    sync::{Arc, Mutex},
    time::{Duration, Instant},
};

use walkdir::WalkDir;

use crate::{
    operation::CancellationToken,
    process::{self, Limits},
    related::application,
};

use super::OwnerState;

const LIMITS: Limits = Limits {
    timeout: Duration::from_secs(20),
    output_bytes: 8 * 1024 * 1024,
};

/// How deep applications are looked for in an application folder.
const FOLDER_DEPTH: usize = 3;

/// One installed application, with lowercase identifier and names.
#[derive(Debug, Clone)]
struct Application {
    path: PathBuf,
    identifier: Option<String>,
    names: Vec<String>,
}

type Index = dyn Fn() -> Result<Vec<PathBuf>, String> + Send + Sync;

/// How long one reading of the installed applications is used. Checking many
/// items one after the other should not read them again for each.
const FRESH: Duration = Duration::from_secs(5);

/// The installed applications, read again when they are asked for later.
#[derive(Clone)]
pub(super) struct Installed {
    folders: Arc<Vec<PathBuf>>,
    index: Arc<Index>,
    last: Arc<Mutex<(Instant, Arc<Owners>)>>,
    fresh: Duration,
}

impl Installed {
    pub(super) fn read(
        folders: Vec<PathBuf>,
        index: impl Fn() -> Result<Vec<PathBuf>, String> + Send + Sync + 'static,
    ) -> Self {
        let owners = Arc::new(Owners::read(&folders, index()));
        Self {
            folders: Arc::new(folders),
            index: Arc::new(index),
            last: Arc::new(Mutex::new((Instant::now(), owners))),
            fresh: FRESH,
        }
    }

    /// Never uses an earlier reading.
    #[cfg(test)]
    pub(super) fn always_read(self) -> Self {
        Self {
            fresh: Duration::ZERO,
            ..self
        }
    }

    pub(super) fn owners(&self) -> Arc<Owners> {
        let mut last = self.last.lock().unwrap_or_else(|error| error.into_inner());
        if last.0.elapsed() >= self.fresh {
            let owners = Owners::read(&self.folders, (self.index)());
            *last = (Instant::now(), Arc::new(owners));
        }
        Arc::clone(&last.1)
    }
}

#[derive(Debug, Clone, Default)]
pub(super) struct Owners {
    applications: Vec<Application>,
    /// Whether applications outside the usual folders were looked for too.
    pub(super) complete: bool,
}

impl Owners {
    /// Reads the metadata of applications in `folders` and at `indexed` paths,
    /// or only in `folders` when the index could not be asked.
    pub(super) fn read(folders: &[PathBuf], indexed: Result<Vec<PathBuf>, String>) -> Self {
        let complete = indexed.is_ok();
        let in_folders = folders.iter().flat_map(|folder| {
            let mut entries = WalkDir::new(folder).max_depth(FOLDER_DEPTH).into_iter();
            std::iter::from_fn(move || {
                loop {
                    let Ok(entry) = entries.next()? else { continue };
                    if entry.file_type().is_dir() && is_bundle(entry.path()) {
                        entries.skip_current_dir();
                        return Some(entry.into_path());
                    }
                }
            })
        });
        let paths = in_folders
            .chain(indexed.unwrap_or_default())
            // What is in the Trash was removed.
            .filter(|path| {
                !path
                    .iter()
                    .any(|part| part == ".Trash" || part == ".Trashes")
            })
            .collect::<HashSet<_>>();
        let applications = paths
            .into_iter()
            .map(|path| {
                let bundle = application::read(&path).ok();
                let mut names = bundle
                    .iter()
                    .flat_map(|bundle| bundle.names())
                    .map(|name| name.to_lowercase())
                    .collect::<Vec<_>>();
                if let Some(name) = path.file_stem() {
                    names.push(name.to_string_lossy().to_lowercase());
                }
                Application {
                    identifier: bundle
                        .map(|bundle| bundle.identifier)
                        .or_else(|| wrapped_identifier(&path))
                        .map(|identifier| identifier.to_lowercase()),
                    names,
                    path,
                }
            })
            .collect();
        Self {
            applications,
            complete,
        }
    }

    /// Identifiers of applications that are not inside `item`. What a leftover
    /// folder contains does not prove that something else uses the folder.
    fn identifiers<'a>(&'a self, item: &'a Path) -> impl Iterator<Item = &'a str> {
        self.outside(item)
            .filter_map(|application| application.identifier.as_deref())
    }

    fn outside<'a>(&'a self, item: &'a Path) -> impl Iterator<Item = &'a Application> {
        self.applications
            .iter()
            .filter(move |application| !application.path.starts_with(item))
    }

    /// Whether an installed application has this identifier or contains the
    /// part it names, such as `com.example.app.helper`.
    pub(super) fn claims(&self, item: &Path, identifier: &str) -> bool {
        let identifier = identifier.to_lowercase();
        self.identifiers(item).any(|known| {
            identifier
                .strip_prefix(known)
                .is_some_and(|rest| rest.is_empty() || rest.starts_with('.'))
        })
    }

    /// Whether a folder of this name can belong to an installed application or
    /// to its maker. Any part of an identifier counts, so that too much is
    /// claimed rather than too little.
    pub(super) fn may_use(&self, item: &Path, name: &str) -> bool {
        let name = name.to_lowercase();
        self.outside(item).any(|application| {
            application.names.contains(&name)
                || application
                    .identifier
                    .as_ref()
                    .is_some_and(|identifier| identifier.split('.').any(|part| part == name))
        }) || self.claims(item, &name)
    }

    /// Whether an application of the same maker is installed.
    pub(super) fn has_maker(&self, item: &Path, identifier: &str) -> bool {
        let identifier = identifier.to_lowercase();
        let maker = maker_of(&identifier);
        self.identifiers(item).any(|known| maker_of(known) == maker)
    }

    pub(super) fn state(&self, item: &Path, identifier: &str) -> OwnerState {
        if !self.complete {
            return OwnerState::Unknown;
        }
        if self.has_maker(item, identifier) {
            OwnerState::MakerInstalled
        } else {
            OwnerState::NotFound
        }
    }
}

/// The first two parts of an identifier, such as `com.example`.
fn maker_of(identifier: &str) -> &str {
    identifier
        .match_indices('.')
        .nth(1)
        .map_or(identifier, |(end, _)| &identifier[..end])
}

/// Applications for iPhone and iPad are wrapped, and keep their metadata one
/// level deeper.
fn wrapped_identifier(path: &Path) -> Option<String> {
    let metadata = plist::Value::from_file(path.join("WrappedBundle/Info.plist")).ok()?;
    Some(
        metadata
            .as_dictionary()?
            .get("CFBundleIdentifier")?
            .as_string()?
            .to_owned(),
    )
}

fn is_bundle(path: &Path) -> bool {
    path.extension()
        .is_some_and(|extension| extension.eq_ignore_ascii_case("app"))
}

/// Applications the Spotlight index of this Mac knows. The index is local.
pub(super) fn indexed(cancellation: &CancellationToken) -> Result<Vec<PathBuf>, String> {
    let finished = process::run(
        Command::new("/usr/bin/mdfind")
            .args(["-0", "kMDItemContentType == 'com.apple.application-bundle'"]),
        &LIMITS,
        cancellation,
    )?;
    let paths = finished
        .stdout
        .split('\0')
        .filter(|path| !path.is_empty())
        .map(PathBuf::from)
        .collect::<Vec<_>>();
    // An index that is switched off answers without an error and without items.
    if !finished.status.success() || paths.is_empty() {
        return Err("Spotlight knows no applications".to_owned());
    }
    Ok(paths)
}
