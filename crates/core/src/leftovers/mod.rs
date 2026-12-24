//! Finds what applications left behind on macOS and collects what is known
//! about it. Nothing is started, changed, or sent anywhere.
//!
//! Only fixed folders are looked at. An item that an installed application may
//! use is left out, so a wrong answer is a leftover that is missed.

mod launch;
mod owners;
mod receipts;
#[cfg(test)]
mod tests;

use std::{
    fs, io,
    path::{Path, PathBuf},
};

use rayon::prelude::*;
use walkdir::WalkDir;

use self::{launch::Broken, owners::Owners, receipts::Receipt};
use crate::{
    caches::{Environment, System},
    error::{DustError, DustResult},
    integrity,
    models::{Leftover, LeftoverKind, LeftoverReport, OwnerState},
    operation::CancellationToken,
};

/// How a folder of the user's Library names its entries.
struct Location {
    folder: &'static str,
    suffix: &'static str,
    directory: bool,
    kind: LeftoverKind,
}

const fn location(
    folder: &'static str,
    suffix: &'static str,
    directory: bool,
    kind: LeftoverKind,
) -> Location {
    Location {
        folder,
        suffix,
        directory,
        kind,
    }
}

const LOCATIONS: &[Location] = &[
    location("Caches", "", true, LeftoverKind::Cache),
    location("HTTPStorages", "", true, LeftoverKind::Cache),
    location("Logs", "", true, LeftoverKind::Log),
    location(
        "Saved Application State",
        ".savedState",
        true,
        LeftoverKind::SavedState,
    ),
    location(
        "HTTPStorages",
        ".binarycookies",
        false,
        LeftoverKind::Cookies,
    ),
    location("Cookies", ".binarycookies", false, LeftoverKind::Cookies),
    location("WebKit", "", true, LeftoverKind::WebData),
    location("Preferences", ".plist", false, LeftoverKind::Settings),
];

/// Folders that macOS keeps in Application Support without its own prefix.
/// Compared without case.
const SYSTEM_FOLDERS: &[&str] = &[
    "accounts",
    "addressbook",
    "animoji",
    "app store",
    "apple",
    "applemediaservices",
    "applepushservice",
    "assistant",
    "backgroundtaskmanagement",
    "btserver",
    "caches",
    "callhistorydb",
    "callhistorytransactions",
    "clouddocs",
    "contextstoreagent",
    "controlcenter",
    "crashreporter",
    "differentialprivacy",
    "diskimages",
    "dock",
    "facetime",
    "familysettings",
    "fileprovider",
    "homeenergyd",
    "icdd",
    "icloud",
    "ilifemediabrowser",
    "intelligenceflow",
    "knowledge",
    "livefsd",
    "locationaccessstored",
    "mobilesync",
    "networkserviceproxy",
    "proapps",
    "quick look",
    "script editor",
    "stickersd",
    "syncservices",
    "tipsd",
    "tvidlescreen",
    "videosubscriptionsd",
];

/// First parts of identifiers. Without one, a name with a dot is only a name.
const DOMAINS: &[&str] = &[
    "ai", "app", "at", "au", "be", "br", "ca", "ch", "cn", "co", "com", "cz", "de", "dev", "edu",
    "es", "eu", "fi", "fr", "gov", "io", "it", "jp", "kr", "me", "md", "net", "nl", "no", "org",
    "pl", "ru", "se", "tv", "uk", "us", "xyz",
];

/// Where to look. Tests replace everything that is not the home folder.
struct Sources {
    /// `/Library`.
    shared_library: PathBuf,
    application_folders: Vec<PathBuf>,
    indexed: Result<Vec<PathBuf>, String>,
    receipts: Result<Vec<Receipt>, String>,
    maker: fn(&Path, &CancellationToken) -> Option<String>,
}

pub(crate) fn find(cancellation: &CancellationToken) -> DustResult<LeftoverReport> {
    let environment = Environment::current().ok_or_else(|| {
        DustError::Preferences("the home directory could not be determined".to_owned())
    })?;
    if environment.system != System::MacOs {
        return Ok(LeftoverReport::default());
    }
    let (indexed, receipts) = rayon::join(
        || owners::indexed(cancellation),
        || receipts::read(cancellation),
    );
    find_in(
        &environment,
        Sources {
            shared_library: PathBuf::from("/Library"),
            application_folders: vec![
                PathBuf::from("/Applications"),
                PathBuf::from("/System/Applications"),
                environment.home.join("Applications"),
            ],
            indexed,
            receipts,
            maker: integrity::maker,
        },
        cancellation,
    )
}

fn find_in(
    environment: &Environment,
    sources: Sources,
    cancellation: &CancellationToken,
) -> DustResult<LeftoverReport> {
    if environment.system != System::MacOs {
        return Ok(LeftoverReport::default());
    }
    let mut report = LeftoverReport {
        supported: true,
        ..LeftoverReport::default()
    };
    let owners = Owners::read(&sources.application_folders, sources.indexed);
    if !owners.complete {
        report.warnings.push(
            "Applications outside the Applications folders could not be looked for, so DustFril does not know whether an owner is still installed."
                .to_owned(),
        );
    }
    let receipts = sources.receipts.unwrap_or_else(|_| {
        report.warnings.push(
            "The records of the macOS installer could not be read, so install dates are missing."
                .to_owned(),
        );
        Vec::new()
    });

    let library = environment.home.join("Library");
    for (library, administrator) in [(&library, false), (&sources.shared_library, true)] {
        for folder in ["LaunchAgents", "LaunchDaemons"] {
            background_items(&mut report, &library.join(folder), &owners, administrator);
        }
        support_folders(
            &mut report,
            &library.join("Application Support"),
            &owners,
            administrator,
        );
    }
    for location in LOCATIONS {
        identified_items(&mut report, &library, location, &owners);
    }
    if cancellation.is_cancelled() {
        return Err(DustError::Cancelled);
    }

    let mut records = receipts::attribute(
        &receipts,
        report.items.iter().map(|item| item.path.as_path()),
    );
    for item in &mut report.items {
        item.records = records.remove(&item.path).unwrap_or_default();
    }
    let maker = sources.maker;
    report.items.par_iter_mut().for_each(|item| {
        if item.kind == LeftoverKind::Support && !cancellation.is_cancelled() {
            item.program = program_in(&item.path);
            item.maker = item
                .program
                .as_deref()
                .and_then(|program| maker(program, cancellation));
        }
    });
    if cancellation.is_cancelled() {
        return Err(DustError::Cancelled);
    }
    report
        .items
        .sort_by(|left, right| left.path.cmp(&right.path));
    report.unreadable.sort();
    report.unreadable.dedup();
    Ok(report)
}

/// Entries of a folder with their names. A folder that is missing is empty; one
/// that cannot be read is reported.
fn entries(report: &mut LeftoverReport, folder: &Path) -> Vec<(PathBuf, String)> {
    match fs::read_dir(folder) {
        Ok(entries) => entries
            .flatten()
            .filter_map(|entry| Some((entry.path(), entry.file_name().into_string().ok()?)))
            .collect(),
        Err(error) => {
            if error.kind() != io::ErrorKind::NotFound {
                report.unreadable.push(folder.to_path_buf());
            }
            Vec::new()
        }
    }
}

fn background_items(
    report: &mut LeftoverReport,
    folder: &Path,
    owners: &Owners,
    needs_administrator: bool,
) {
    for (path, name) in entries(report, folder) {
        let Some(label) = name.strip_suffix(".plist") else {
            continue;
        };
        if is_from_apple(label) {
            continue;
        }
        let Some(broken) = launch::broken(&path) else {
            continue;
        };
        let (kind, target) = match broken {
            Broken::Link(target) => (LeftoverKind::BrokenLink, target),
            Broken::Program(target) => (LeftoverKind::MissingProgram, target),
        };
        let identifier = is_identifier(label).then(|| label.to_owned());
        report.items.push(Leftover {
            owner: identifier.as_deref().map_or(OwnerState::Unknown, |label| {
                if owners.claims(&path, label) {
                    OwnerState::MakerInstalled
                } else {
                    owners.state(&path, label)
                }
            }),
            identifier,
            target: Some(target),
            ..leftover(path, name, kind, needs_administrator)
        });
    }
}

/// Folders that applications and their makers name themselves.
fn support_folders(
    report: &mut LeftoverReport,
    folder: &Path,
    owners: &Owners,
    needs_administrator: bool,
) {
    for (path, name) in entries(report, folder) {
        if name.starts_with('.')
            || !is_directory(&path)
            || is_from_apple(&name)
            || SYSTEM_FOLDERS.contains(&name.to_lowercase().as_str())
            || owners.may_use(&path, &name)
        {
            continue;
        }
        let Some(kind) = content_kind(report, &path, LeftoverKind::Support) else {
            continue;
        };
        let identifier = is_identifier(&name).then(|| name.clone());
        report.items.push(Leftover {
            owner: identifier
                .as_deref()
                .map_or(OwnerState::Unknown, |name| owners.state(&path, name)),
            identifier,
            ..leftover(path, name, kind, needs_administrator)
        });
    }
}

/// Entries that macOS names after the identifier of their application.
fn identified_items(
    report: &mut LeftoverReport,
    library: &Path,
    location: &Location,
    owners: &Owners,
) {
    for (path, name) in entries(report, &library.join(location.folder)) {
        let Some(identifier) = name.strip_suffix(location.suffix) else {
            continue;
        };
        if !is_identifier(identifier)
            || is_from_apple(identifier)
            || is_directory(&path) != location.directory
            || owners.claims(&path, identifier)
        {
            continue;
        }
        let kind = if location.directory {
            match content_kind(report, &path, location.kind) {
                Some(kind) => kind,
                None => continue,
            }
        } else {
            location.kind
        };
        report.items.push(Leftover {
            identifier: Some(identifier.to_owned()),
            owner: owners.state(&path, identifier),
            ..leftover(path, name, kind, false)
        });
    }
}

fn leftover(
    path: PathBuf,
    name: String,
    kind: LeftoverKind,
    needs_administrator: bool,
) -> Leftover {
    Leftover {
        path,
        name,
        kind,
        identifier: None,
        owner: OwnerState::Unknown,
        maker: None,
        program: None,
        records: Vec::new(),
        target: None,
        needs_administrator,
    }
}

/// `EmptyFolder` for a folder without files, `other` for one with files, and
/// `None` with a note when that cannot be told.
fn content_kind(
    report: &mut LeftoverReport,
    path: &Path,
    other: LeftoverKind,
) -> Option<LeftoverKind> {
    match is_empty(path) {
        Some(true) => Some(LeftoverKind::EmptyFolder),
        Some(false) => Some(other),
        None => {
            report.unreadable.push(path.to_path_buf());
            None
        }
    }
}

/// Whether a folder holds nothing but folders, or `None` when a part of it
/// cannot be read. Finder's own view settings do not count.
fn is_empty(folder: &Path) -> Option<bool> {
    let mut complete = true;
    for entry in WalkDir::new(folder).follow_links(false) {
        match entry {
            Ok(entry) if entry.file_type().is_dir() || entry.file_name() == ".DS_Store" => {}
            Ok(_) => return Some(false),
            Err(_) => complete = false,
        }
    }
    complete.then_some(true)
}

/// The first application or library in a folder.
fn program_in(folder: &Path) -> Option<PathBuf> {
    WalkDir::new(folder)
        .max_depth(4)
        .follow_links(false)
        .sort_by_file_name()
        .into_iter()
        .flatten()
        .take(2_000)
        .find(|entry| {
            let extension = entry.path().extension().and_then(|text| text.to_str());
            if entry.file_type().is_dir() {
                extension == Some("app")
            } else {
                entry.file_type().is_file() && extension == Some("dylib")
            }
        })
        .map(walkdir::DirEntry::into_path)
}

fn is_directory(path: &Path) -> bool {
    fs::symlink_metadata(path).is_ok_and(|metadata| metadata.is_dir())
}

fn is_from_apple(name: &str) -> bool {
    let name = name.to_lowercase();
    name == "com.apple" || name.starts_with("com.apple.") || name.starts_with("group.com.apple.")
}

/// A reverse-DNS name, such as `com.example.app`.
fn is_identifier(name: &str) -> bool {
    let mut parts = name.split('.');
    parts
        .next()
        .is_some_and(|domain| DOMAINS.contains(&domain.to_lowercase().as_str()))
        && name.contains('.')
        && parts.all(|part| {
            !part.is_empty()
                && part
                    .chars()
                    .all(|character| character.is_ascii_alphanumeric() || "-_".contains(character))
        })
}
