//! macOS applications and the files named after their exact bundle identifier
//! or, as weaker evidence, after their exact name.

use std::{
    fs,
    path::{Path, PathBuf},
    slice,
    sync::Arc,
};

use super::{Resolved, changed, exists, primary, same_owner, website};
use crate::{
    caches::{Environment, System},
    dictionary,
    models::{
        ActionPolicy, CandidateCategory, CleanupFailureReason, Confidence, Consequence, Evidence,
        EvidenceKind, StorageFootprint, TargetKind,
    },
    operation::CancellationToken,
    review::{APPLICATION_COOKIES, CandidateDraft},
};

const MAX_METADATA_BYTES: u64 = 4 * 1024 * 1024;

/// Where applications built on Chromium, such as Electron ones, keep cookies
/// inside their own folder.
const EMBEDDED_COOKIES: &[&str] = &[
    "Cookies",
    "Network/Cookies",
    "Default/Cookies",
    "Default/Network/Cookies",
];

/// Shorter names are likely to be shared by unrelated products.
const MIN_NAME_CHARACTERS: usize = 3;

/// Folder names in the Library that say nothing about one application: common
/// words, vendors that keep several products together, and parts of macOS.
/// Compared without case.
const AMBIGUOUS_NAMES: &[&str] = &[
    "addressbook",
    "adobe",
    "app",
    "apple",
    "application",
    "applications",
    "apps",
    "backup",
    "backups",
    "browser",
    "cache",
    "caches",
    "clouddocs",
    "common",
    "core",
    "crashreporter",
    "data",
    "default",
    "desktop",
    "diagnosticreports",
    "diskimages",
    "dock",
    "documents",
    "downloads",
    "editor",
    "electron",
    "fileprovider",
    "finder",
    "google",
    "helper",
    "icloud",
    "installer",
    "java",
    "jetbrains",
    "knowledge",
    "launcher",
    "library",
    "local",
    "logs",
    "macos",
    "microsoft",
    "mobilesync",
    "mozilla",
    "music",
    "networkservice",
    "node",
    "photos",
    "player",
    "plugins",
    "preferences",
    "python",
    "server",
    "service",
    "services",
    "settings",
    "shared",
    "support",
    "syncservices",
    "system",
    "temp",
    "terminal",
    "test",
    "tools",
    "update",
    "updater",
    "updates",
    "user",
    "users",
    "utilities",
];

/// How an entry in a Library folder is named after the bundle identifier.
enum Naming {
    /// The identifier followed by exactly this text.
    Exact(&'static str),
    /// `<identifier>.<host>.plist`. A further dot means that the entry belongs
    /// to a longer identifier, such as `com.example.app.beta`.
    PerHost,
    /// `<identifier>.plist` or `<identifier>.<anything>.plist`.
    Agent,
}

struct Location {
    /// Below the user's Library.
    folder: &'static str,
    naming: Naming,
    provider: &'static str,
    name: &'static str,
    category: CandidateCategory,
    impact: &'static str,
    consequences: &'static [Consequence],
    recommended: bool,
    /// macOS guards the location, so DustFril only reports that it exists.
    guarded: bool,
}

impl Location {
    const DEFAULT: Self = Self {
        folder: "",
        naming: Naming::Exact(""),
        provider: "applicationFiles",
        name: "",
        category: CandidateCategory::Cache,
        impact: "",
        consequences: &[],
        recommended: false,
        guarded: false,
    };
}

const LOCATIONS: &[Location] = &[
    Location {
        folder: "Caches",
        name: "Cache",
        impact: "The application creates its cache again. It may start more slowly once.",
        recommended: true,
        ..Location::DEFAULT
    },
    Location {
        folder: "HTTPStorages",
        name: "Network cache",
        impact: "The application creates its network cache again.",
        recommended: true,
        ..Location::DEFAULT
    },
    // Holds local storage and databases of web content next to its caches, so
    // it is never preselected.
    Location {
        folder: "WebKit",
        name: "Web content data",
        impact: "Removes data that web content saved in the application. You may be signed out, and content saved only here is lost.",
        consequences: &[Consequence::SignsOut, Consequence::LosesContent],
        ..Location::DEFAULT
    },
    Location {
        folder: "Logs",
        name: "Logs",
        impact: "Removes past log files. They can help to explain earlier problems.",
        recommended: true,
        ..Location::DEFAULT
    },
    Location {
        folder: "Preferences",
        naming: Naming::Exact(".plist"),
        name: "Settings",
        category: CandidateCategory::Configuration,
        impact: "Resets the application's settings.",
        consequences: &[Consequence::ResetsSettings],
        ..Location::DEFAULT
    },
    Location {
        folder: "Preferences/ByHost",
        naming: Naming::PerHost,
        name: "Settings for this Mac",
        category: CandidateCategory::Configuration,
        impact: "Resets the settings the application keeps only for this Mac.",
        consequences: &[Consequence::ResetsSettings],
        ..Location::DEFAULT
    },
    // Current versions of macOS keep cookies next to the network cache, older
    // ones in a folder of their own.
    Location {
        folder: "HTTPStorages",
        naming: Naming::Exact(".binarycookies"),
        provider: APPLICATION_COOKIES,
        name: "Cookies",
        category: CandidateCategory::Configuration,
        impact: "Removes the sign-ins and site settings that the application saved. It creates new cookies the next time you use it.",
        consequences: &[Consequence::SignsOut],
        ..Location::DEFAULT
    },
    Location {
        folder: "Cookies",
        naming: Naming::Exact(".binarycookies"),
        provider: APPLICATION_COOKIES,
        name: "Cookies",
        category: CandidateCategory::Configuration,
        impact: "Removes the sign-ins and site settings that the application saved. It creates new cookies the next time you use it.",
        consequences: &[Consequence::SignsOut],
        ..Location::DEFAULT
    },
    Location {
        folder: "LaunchAgents",
        naming: Naming::Agent,
        provider: "applicationLaunchAgents",
        name: "LaunchAgent",
        category: CandidateCategory::Configuration,
        impact: "A LaunchAgent, which runs automatically in the background. Removing it stops what the application does at login and in the background.",
        consequences: &[Consequence::StopsBackgroundWork],
        ..Location::DEFAULT
    },
    Location {
        folder: "Saved Application State",
        naming: Naming::Exact(".savedState"),
        name: "Saved windows",
        category: CandidateCategory::ApplicationSupport,
        impact: "The application no longer reopens its last windows.",
        ..Location::DEFAULT
    },
    Location {
        folder: "Application Scripts",
        name: "Application scripts",
        category: CandidateCategory::ApplicationSupport,
        impact: "Removes scripts the application may run, including any you added.",
        consequences: &[Consequence::LosesContent],
        ..Location::DEFAULT
    },
    Location {
        folder: "Application Support",
        name: "Application support",
        category: CandidateCategory::ApplicationSupport,
        impact: "May contain content you created in the application.",
        consequences: &[Consequence::LosesContent],
        ..Location::DEFAULT
    },
    Location {
        folder: "Containers",
        name: "Sandbox container",
        category: CandidateCategory::UserData,
        impact: "Holds the application's documents, settings, and caches together.",
        guarded: true,
        ..Location::DEFAULT
    },
];

/// Profiles that are named after neither the identifier nor the application.
/// They hold too much to be removed as a whole, so they are only explained.
const BROWSER_PROFILES: &[(&str, Location)] = &[(
    "com.google.Chrome",
    Location {
        folder: "Application Support/Google/Chrome",
        name: "Browser profile",
        category: CandidateCategory::UserData,
        impact: "Holds your sign-ins, cookies, history, bookmarks, and extensions together.",
        consequences: &[Consequence::SignsOut, Consequence::LosesContent],
        guarded: true,
        ..Location::DEFAULT
    },
)];

/// Folders that applications also name after themselves. Another product can
/// use the same name, so these are weaker evidence and never recommended.
const NAMED_LOCATIONS: &[Location] = &[
    Location {
        folder: "Application Support",
        name: "Application support",
        category: CandidateCategory::ApplicationSupport,
        impact: "Matches only the application's name. Check that it is not data of another application. May contain content you created.",
        consequences: &[Consequence::LosesContent],
        ..Location::DEFAULT
    },
    Location {
        folder: "Caches",
        name: "Cache",
        impact: "Matches only the application's name. Check that it is not data of another application.",
        ..Location::DEFAULT
    },
    Location {
        folder: "Logs",
        name: "Logs",
        impact: "Matches only the application's name. Check that it is not data of another application.",
        ..Location::DEFAULT
    },
];

/// Identity read from the bundle. The application is never started.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct Bundle {
    pub(crate) identifier: String,
    /// The display name, then the short name when it differs.
    pub(super) names: Vec<String>,
    pub(super) version: Option<String>,
    /// Where Sparkle, a common updater, looks for new versions.
    pub(super) update_feed: Option<String>,
}

impl Bundle {
    pub(crate) fn names(&self) -> &[String] {
        &self.names
    }

    pub(super) fn name(&self) -> Option<&str> {
        self.names.first().map(String::as_str)
    }

    pub(super) fn is_from_apple(&self) -> bool {
        self.identifier.to_lowercase().starts_with("com.apple.")
    }
}

pub(super) fn resolve(
    environment: &Environment,
    path: &Path,
    cancellation: &CancellationToken,
) -> Resolved {
    if environment.system != System::MacOs {
        return Resolved::unsupported(
            "Applications can only be reviewed on macOS. This does not mean that nothing is left behind.",
        );
    }
    let bundle = match read(path) {
        Ok(bundle) => bundle,
        Err(reason) => return Resolved::unsupported(reason),
    };
    if bundle.is_from_apple() {
        return Resolved::unsupported("Applications from Apple are not reviewed.");
    }

    let owned = {
        let (path, identifier) = (path.to_path_buf(), bundle.identifier.clone());
        move || {
            read(&path)
                .is_ok_and(|bundle| bundle.identifier == identifier)
                .then_some(())
                .ok_or_else(|| changed("the application changed after the review"))
        }
    };
    let app_ownership = owned.clone();
    let mut app = CandidateDraft {
        ownership: Arc::new(move |_| app_ownership()),
        explanations: dictionary::explain(path, slice::from_ref(&bundle.identifier), &[]),
        ..primary(
            path,
            "Removes the application. Its settings and data stay unless you select them too.",
            cancellation,
        )
    };
    app.evidence.push(Evidence::new(
        EvidenceKind::BundleIdentifierMatch,
        format!("Its metadata names it {}", bundle.identifier),
    ));
    if !same_owner(path, &environment.home) {
        app.action = ActionPolicy::ReviewOnly;
        app.manual_action =
            Some("Finder, which asks for an administrator when one is needed".to_owned());
    }

    let mut drafts = vec![app];
    let owner = bundle.name().unwrap_or(&bundle.identifier).to_owned();
    let library = environment.home.join("Library");
    for location in LOCATIONS {
        for expected in entries(&library.join(location.folder), location, &bundle.identifier) {
            let named = expected
                .file_name()
                .unwrap_or_default()
                .to_string_lossy()
                .into_owned();
            let detail = if exact_name(location, &bundle.identifier) == Some(named.clone()) {
                format!("Named exactly {}", bundle.identifier)
            } else {
                format!("Its name {named} starts with {}.", bundle.identifier)
            };
            let owned = owned.clone();
            drafts.push(CandidateDraft {
                evidence: vec![Evidence::new(EvidenceKind::BundleIdentifierMatch, detail)],
                recommended: location.recommended,
                ..item(&expected, location, &owner, path, owned, cancellation)
            });
        }
    }
    for (identifier, location) in BROWSER_PROFILES {
        let expected = library.join(location.folder);
        if bundle.identifier == *identifier && exists(&expected) {
            drafts.push(CandidateDraft {
                evidence: vec![Evidence::new(
                    EvidenceKind::DefaultLocation,
                    "The browser keeps its profile here",
                )],
                manual_action: None,
                ..item(
                    &expected,
                    location,
                    &owner,
                    path,
                    owned.clone(),
                    cancellation,
                )
            });
        }
    }
    for name in bundle.names.iter().filter(|name| is_distinctive(name)) {
        for location in NAMED_LOCATIONS {
            let expected = library.join(location.folder).join(name);
            if !has_exact_name(&expected) || drafts.iter().any(|draft| draft.path == expected) {
                continue;
            }
            let (app, identifier, name) =
                (path.to_path_buf(), bundle.identifier.clone(), name.clone());
            let evidence = Evidence::new(
                EvidenceKind::ApplicationNameMatch,
                format!("Named exactly like the application, {name}"),
            );
            let owned = move || {
                read(&app)
                    .is_ok_and(|bundle| {
                        bundle.identifier == identifier && bundle.names.contains(&name)
                    })
                    .then_some(())
                    .ok_or_else(|| changed("the application changed after the review"))
            };
            drafts.push(CandidateDraft {
                evidence: vec![evidence],
                confidence: Confidence::Medium,
                recommended: false,
                ..item(&expected, location, &owner, path, owned, cancellation)
            });
        }
    }

    Resolved {
        kind: TargetKind::Application,
        detail: "Only items named after the exact bundle identifier or the exact application name are listed. Shared group containers, login items, and Keychain entries are not looked at."
            .to_owned(),
        name: bundle.name().map(str::to_owned),
        website: website::own_site(&bundle),
        store_page: website::store_page(path),
        bundle_identifier: Some(bundle.identifier),
        version: bundle.version,
        drafts,
    }
}

/// One item in the Library. `owned` confirms that the application is still
/// the reviewed one.
fn item(
    expected: &Path,
    location: &Location,
    owner: &str,
    app: &Path,
    owned: impl Fn() -> Result<(), CleanupFailureReason> + Send + Sync + 'static,
    cancellation: &CancellationToken,
) -> CandidateDraft {
    let mut draft = if location.guarded {
        CandidateDraft {
            action: ActionPolicy::ReviewOnly,
            manual_action: Some("Finder, after you checked its contents".to_owned()),
            footprint: StorageFootprint {
                partial: true,
                ..StorageFootprint::default()
            },
            last_modified: None,
            ..primary(Path::new(""), location.impact, cancellation)
        }
    } else {
        primary(expected, location.impact, cancellation)
    };
    draft.provider = location.provider;
    draft.name = location.name.to_owned();
    draft.path = expected.to_path_buf();
    draft.owner = owner.to_owned();
    draft.category = location.category;
    draft.consequences = location.consequences.to_vec();
    if !location.guarded
        && !draft.consequences.contains(&Consequence::SignsOut)
        && holds_cookies(expected)
    {
        draft.consequences.insert(0, Consequence::SignsOut);
    }
    draft.used_by = Some(app.to_path_buf());
    let expected = expected.to_path_buf();
    draft.ownership = Arc::new(move |_| {
        if has_exact_name(&expected) {
            owned()
        } else {
            Err(changed("its name no longer matches the application"))
        }
    });
    draft
}

/// Whether the folder has a cookie file in a known place. Its content is not
/// read. Finding none does not prove that the folder holds no sign-ins.
pub(crate) fn holds_cookies(folder: &Path) -> bool {
    EMBEDDED_COOKIES.iter().any(|cookies| {
        fs::symlink_metadata(folder.join(cookies)).is_ok_and(|metadata| metadata.is_file())
    })
}

/// The one name an entry must have, for locations that allow only one.
fn exact_name(location: &Location, identifier: &str) -> Option<String> {
    match location.naming {
        Naming::Exact(suffix) => Some(format!("{identifier}{suffix}")),
        Naming::Agent => Some(format!("{identifier}.plist")),
        Naming::PerHost => None,
    }
}

/// Existing entries of `folder` that the location's naming rule allows.
fn entries(folder: &Path, location: &Location, identifier: &str) -> Vec<PathBuf> {
    if let (Naming::Exact(_), Some(name)) = (&location.naming, exact_name(location, identifier)) {
        let path = folder.join(name);
        return if has_exact_name(&path) {
            vec![path]
        } else {
            Vec::new()
        };
    }
    let mut found = fs::read_dir(folder)
        .into_iter()
        .flatten()
        .flatten()
        .filter(|entry| {
            let name = entry.file_name();
            let Some(rest) = name
                .to_str()
                .and_then(|name| name.strip_prefix(identifier)?.strip_suffix(".plist"))
            else {
                return false;
            };
            match (rest.strip_prefix('.'), &location.naming) {
                (Some(middle), Naming::PerHost) => !middle.is_empty() && !middle.contains('.'),
                (Some(middle), _) => !middle.is_empty(),
                (None, naming) => rest.is_empty() && matches!(naming, Naming::Agent),
            }
        })
        .map(|entry| entry.path())
        .collect::<Vec<_>>();
    found.sort();
    found
}

/// Whether a folder with this name can be taken as a sign of one application.
fn is_distinctive(name: &str) -> bool {
    name.chars().count() >= MIN_NAME_CHARACTERS
        && !name.starts_with('.')
        && !name.contains("..")
        && !name
            .chars()
            .any(|character| "/\\:".contains(character) || character.is_control())
        && name.chars().any(char::is_alphabetic)
        && !name.to_lowercase().starts_with("com.apple.")
        && !AMBIGUOUS_NAMES.contains(&name.to_lowercase().as_str())
}

pub(crate) fn read(path: &Path) -> Result<Bundle, String> {
    let file = path.join("Contents/Info.plist");
    let metadata = fs::symlink_metadata(&file)
        .map_err(|_| "It has no application metadata (Contents/Info.plist).".to_owned())?;
    if !metadata.is_file() || metadata.len() > MAX_METADATA_BYTES {
        return Err("Its application metadata is not a regular file.".to_owned());
    }
    let value = plist::Value::from_file(&file)
        .map_err(|_| "Its application metadata cannot be read.".to_owned())?;
    let text = |key: &str| {
        value
            .as_dictionary()?
            .get(key)?
            .as_string()
            .map(str::trim)
            .filter(|text| !text.is_empty())
            .map(str::to_owned)
    };
    if text("CFBundlePackageType").is_some_and(|kind| kind != "APPL") {
        return Err("Its metadata does not describe an application.".to_owned());
    }
    let identifier =
        text("CFBundleIdentifier").ok_or("Its metadata has no bundle identifier.".to_owned())?;
    if !is_identifier(&identifier) {
        return Err("Its bundle identifier is not valid.".to_owned());
    }
    let mut names = Vec::new();
    for name in [text("CFBundleDisplayName"), text("CFBundleName")]
        .into_iter()
        .flatten()
    {
        if !names.contains(&name) {
            names.push(name);
        }
    }
    Ok(Bundle {
        identifier,
        names,
        version: text("CFBundleShortVersionString"),
        update_feed: text("SUFeedURL"),
    })
}

/// Reverse-DNS names only. The identifier becomes part of a path.
fn is_identifier(identifier: &str) -> bool {
    identifier.contains('.')
        && identifier.split('.').all(|part| {
            !part.is_empty()
                && part
                    .chars()
                    .all(|character| character.is_ascii_alphanumeric() || "-_".contains(character))
        })
}

/// Whether the entry exists under exactly this name. The volume may ignore
/// case, but identifiers that differ in case belong to different owners.
fn has_exact_name(path: &Path) -> bool {
    let (Some(parent), Some(name)) = (path.parent(), path.file_name()) else {
        return false;
    };
    exists(path)
        && fs::read_dir(parent)
            .is_ok_and(|entries| entries.flatten().any(|entry| entry.file_name() == name))
}
