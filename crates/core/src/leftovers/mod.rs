//! Finds what applications left behind on macOS and collects what is known
//! about it. Nothing is started, changed, or sent anywhere.
//!
//! Only fixed folders are looked at. An item that an installed application may
//! use is left out, so a wrong answer is a leftover that is missed.

mod judge;
mod launch;
mod offer;
mod owners;
mod receipts;
mod search;
#[cfg(test)]
mod tests;

use std::{
    collections::HashSet,
    fs, io,
    path::{Path, PathBuf},
    sync::atomic::{AtomicUsize, Ordering},
    time::SystemTime,
};

use rayon::prelude::*;
use walkdir::WalkDir;

use self::{
    launch::{Broken, Working},
    owners::{Installed, Owners},
    receipts::Receipt,
};
use crate::{
    active_use::ProcessSnapshot,
    caches::{Environment, System},
    error::{DustError, DustResult},
    fs::{MAX_OPEN_DIRECTORIES, measure_directory_with},
    integrity,
    models::{
        CacheScanProgress, Judgement, LeftoverKind, LeftoverReview, StorageFootprint, Verdict,
    },
    operation::CancellationToken,
    review::{self, Engine},
};

/// Whether the application that an item is named after was found.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum OwnerState {
    /// No installed application has the identifier.
    NotFound,
    /// Not installed, but another application of the same maker is.
    MakerInstalled,
    /// The name is no identifier, or the applications could not be listed.
    Unknown,
}

/// An installer's own record of a package that put files into an item.
#[derive(Debug, Clone, PartialEq, Eq)]
struct InstallRecord {
    package: String,
    installed_ms: Option<u64>,
    /// Files of the whole package.
    files: u64,
    /// Files that are still where they were installed. Applications that were
    /// moved or updated leave none, so a low number alone proves nothing.
    present: u64,
}

/// One item that no installed application claims, with what is known of it.
#[derive(Debug, Clone, PartialEq, Eq)]
struct Leftover {
    path: PathBuf,
    name: String,
    kind: LeftoverKind,
    identifier: Option<String>,
    owner: OwnerState,
    /// Maker named by a signature that macOS accepts.
    maker: Option<String>,
    /// An application or library inside the folder, which may still be used.
    program: Option<PathBuf>,
    records: Vec<InstallRecord>,
    /// The missing destination or program.
    target: Option<PathBuf>,
    /// Outside the home folder, where only an administrator can remove it.
    needs_administrator: bool,
    footprint: StorageFootprint,
    last_modified: Option<SystemTime>,
    judgement: Judgement,
}

/// Everything found by one read-only search.
#[derive(Debug, Default)]
struct Report {
    items: Vec<Leftover>,
    /// Folders that could not be read. They are not known to be empty.
    unreadable: Vec<PathBuf>,
    warnings: Vec<String>,
}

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
    "appplaceholdersyncd",
    "assistant",
    "backgroundtaskmanagement",
    "btserver",
    "caches",
    "callhistorydb",
    "callhistorytransactions",
    "clouddocs",
    "contactsd",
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
    "icloudmailagent",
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

/// Identifier of DustFril's own application.
const OWN_IDENTIFIER: &str = "com.frillab.dustfril";

/// Where to look. Tests replace everything that is not the home folder.
struct Sources {
    /// `/Library`.
    shared_library: PathBuf,
    installed: Installed,
    receipts: Result<Vec<Receipt>, String>,
    maker: fn(&Path, &CancellationToken) -> Option<String>,
    processes: ProcessSnapshot,
    now: SystemTime,
}

/// Looks for leftovers, judges them, and offers them for review.
pub(crate) fn review(
    cancellation: &CancellationToken,
    on_progress: &(dyn Fn(CacheScanProgress) + Sync),
) -> DustResult<LeftoverReview> {
    let environment = Environment::current().ok_or_else(|| {
        DustError::Preferences("the home directory could not be determined".to_owned())
    })?;
    let folders = vec![
        PathBuf::from("/Applications"),
        PathBuf::from("/System/Applications"),
        environment.home.join("Applications"),
    ];
    let (installed, (receipts, processes)) = rayon::join(
        || {
            let index = cancellation.clone();
            Installed::read(folders, move || owners::indexed(&index))
        },
        || rayon::join(|| receipts::read(cancellation), ProcessSnapshot::capture),
    );
    review_in(
        review::engine(),
        &environment,
        Sources {
            shared_library: PathBuf::from("/Library"),
            installed,
            receipts,
            maker: integrity::maker,
            processes,
            now: SystemTime::now(),
        },
        cancellation,
        on_progress,
    )
}

fn review_in(
    engine: &Engine,
    environment: &Environment,
    sources: Sources,
    cancellation: &CancellationToken,
    on_progress: &(dyn Fn(CacheScanProgress) + Sync),
) -> DustResult<LeftoverReview> {
    if environment.system != System::MacOs {
        return Ok(LeftoverReview {
            supported: false,
            review: engine.register(&environment.home, Vec::new(), Vec::new())?,
            unreadable: Vec::new(),
        });
    }
    let installed = sources.installed.clone();
    let report = find(environment, sources, cancellation, on_progress)?;
    let drafts = report
        .items
        .into_iter()
        .map(|item| offer::draft(item, &installed, &environment.home))
        .collect();
    Ok(LeftoverReview {
        supported: true,
        review: engine.register(&environment.home, drafts, report.warnings)?,
        unreadable: report.unreadable,
    })
}

fn find(
    environment: &Environment,
    sources: Sources,
    cancellation: &CancellationToken,
    on_progress: &(dyn Fn(CacheScanProgress) + Sync),
) -> DustResult<Report> {
    let mut report = Report::default();
    let owners = sources.installed.owners();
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
    let mut background = Vec::new();
    for (library, administrator) in [(&library, false), (&sources.shared_library, true)] {
        for folder in ["LaunchAgents", "LaunchDaemons"] {
            background.extend(background_items(
                &mut report,
                &library.join(folder),
                &owners,
                &environment.home,
                administrator,
            ));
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
    script_folders(&mut report, &library.join("Application Scripts"), &owners);
    for folder in ["Containers", "Group Containers"] {
        containers(&mut report, &library.join(folder), &owners);
    }
    // What this copy of DustFril saved is in use, wherever it was started from.
    if let Ok(own) = crate::persist::data_directory() {
        report.items.retain(|item| !own.starts_with(&item.path));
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
    let (total, done) = (report.items.len(), AtomicUsize::new(0));
    let measured = |measured| {
        on_progress(CacheScanProgress {
            measured,
            total,
            tool: String::new(),
        });
    };
    measured(0);
    report.items.par_iter_mut().for_each(|item| {
        if cancellation.is_cancelled() {
            return;
        }
        inspect(item, maker, cancellation);
        measured(done.fetch_add(1, Ordering::Relaxed) + 1);
    });
    if cancellation.is_cancelled() {
        return Err(DustError::Cancelled);
    }
    let applications = judge::applications(&report.items);
    let evidence = judge::Evidence {
        complete: owners.complete,
        applications: &applications,
        background: &background,
        processes: &sources.processes,
        now: sources.now,
    };
    for item in &mut report.items {
        item.judgement = Judgement {
            search_words: search::words(item, &environment.home),
            ..evidence.judge(item)
        };
    }
    report
        .items
        .sort_by(|left, right| left.path.cmp(&right.path));
    report.unreadable.sort();
    report.unreadable.dedup();
    Ok(report)
}

/// Measures one item and looks for what else is known of it.
fn inspect(
    item: &mut Leftover,
    maker: fn(&Path, &CancellationToken) -> Option<String>,
    cancellation: &CancellationToken,
) {
    if item.kind == LeftoverKind::Container {
        // Reading inside makes macOS ask for access to other applications.
        item.footprint.partial = true;
        item.last_modified = fs::symlink_metadata(&item.path)
            .and_then(|metadata| metadata.modified())
            .ok();
        return;
    }
    if item.kind == LeftoverKind::Support {
        item.program = program_in(&item.path);
        item.maker = item
            .program
            .as_deref()
            .and_then(|program| maker(program, cancellation));
    }
    let measurement = measure_directory_with(&item.path, cancellation, &HashSet::new());
    item.footprint = measurement.footprint();
    item.last_modified = measurement.latest_modified;
}

/// Entries of a folder with their names. A folder that is missing is empty; one
/// that cannot be read is reported.
fn entries(report: &mut Report, folder: &Path) -> Vec<(PathBuf, String)> {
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

/// Reports background items that cannot work, and returns the
/// others.
fn background_items(
    report: &mut Report,
    folder: &Path,
    owners: &Owners,
    home: &Path,
    needs_administrator: bool,
) -> Vec<Working> {
    let mut working = Vec::new();
    for (path, name) in entries(report, folder) {
        let Some(label) = name.strip_suffix(".plist") else {
            continue;
        };
        if is_reserved(label) {
            continue;
        }
        // Items for everyone run with the home folder of whoever is signed in.
        let own_home = (!needs_administrator).then_some(home);
        let Some(broken) = launch::broken(&path, own_home) else {
            working.push(Working {
                texts: launch::texts(&path, home),
                path,
            });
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
    working
}

/// Folders that applications and their makers name themselves.
fn support_folders(report: &mut Report, folder: &Path, owners: &Owners, needs_administrator: bool) {
    for (path, name) in entries(report, folder) {
        if name.starts_with('.')
            || !is_directory(&path)
            || is_reserved(&name)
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
fn identified_items(report: &mut Report, library: &Path, location: &Location, owners: &Owners) {
    for (path, name) in entries(report, &library.join(location.folder)) {
        let Some(identifier) = name.strip_suffix(location.suffix) else {
            continue;
        };
        if !is_identifier(identifier)
            || is_reserved(identifier)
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

/// Folders for scripts that a sandboxed application may run. macOS creates an
/// empty one for each application, which says and frees nothing.
fn script_folders(report: &mut Report, folder: &Path, owners: &Owners) {
    for (path, name) in entries(report, folder) {
        let Some(identifier) = container_identifier(&name) else {
            continue;
        };
        if !is_directory(&path) || owners.has_maker(&path, identifier) {
            continue;
        }
        if content_kind(report, &path, LeftoverKind::Support) == Some(LeftoverKind::Support) {
            report.items.push(Leftover {
                identifier: Some(identifier.to_owned()),
                owner: owners.state(&path, identifier),
                ..leftover(path, name, LeftoverKind::Support, false)
            });
        }
    }
}

/// Folders in which macOS keeps everything of sandboxed applications. Those of
/// a maker with another installed application are left out, because extensions
/// and groups do not have to be named after the application that uses them.
fn containers(report: &mut Report, folder: &Path, owners: &Owners) {
    for (path, name) in entries(report, folder) {
        let Some(identifier) = container_identifier(&name) else {
            continue;
        };
        if is_directory(&path) && !owners.has_maker(&path, identifier) {
            report.items.push(Leftover {
                identifier: Some(identifier.to_owned()),
                owner: owners.state(&path, identifier),
                ..leftover(path, name, LeftoverKind::Container, false)
            });
        }
    }
}

/// The identifier in the name of a container. Groups carry `group.` or the
/// ten characters of a developer team in front of it.
fn container_identifier(name: &str) -> Option<&str> {
    let is_team = |part: &str| {
        part.len() == 10
            && part
                .chars()
                .all(|character| character.is_ascii_uppercase() || character.is_ascii_digit())
    };
    let identifier = match name.split_once('.') {
        Some((first, rest)) if first == "group" || is_team(first) => {
            rest.strip_prefix("group.").unwrap_or(rest)
        }
        _ => name,
    };
    (is_identifier(identifier) && !is_reserved(identifier)).then_some(identifier)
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
        footprint: StorageFootprint::default(),
        last_modified: None,
        judgement: Judgement {
            kind,
            verdict: Verdict::Unknown,
            reason: String::new(),
            search_words: None,
        },
    }
}

/// `EmptyFolder` for a folder without files, `other` for one with files, and
/// `None` with a note when that cannot be told.
fn content_kind(report: &mut Report, path: &Path, other: LeftoverKind) -> Option<LeftoverKind> {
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
    for entry in WalkDir::new(folder)
        .follow_links(false)
        .max_open(MAX_OPEN_DIRECTORIES)
    {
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

/// Whether macOS or DustFril itself uses the name.
fn is_reserved(name: &str) -> bool {
    let name = name.to_lowercase();
    name == OWN_IDENTIFIER
        || name == "com.apple"
        || name.starts_with("com.apple.")
        || name.starts_with("group.com.apple.")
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
