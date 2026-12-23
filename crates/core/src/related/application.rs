//! macOS applications and the files named after their exact bundle identifier.

use std::{fs, path::Path, sync::Arc};

use super::{Resolved, changed, exists, primary};
use crate::{
    caches::{Environment, System},
    models::{
        ActionPolicy, CandidateCategory, Evidence, EvidenceKind, StorageFootprint, TargetKind,
    },
    operation::CancellationToken,
    review::CandidateDraft,
};

const MAX_METADATA_BYTES: u64 = 4 * 1024 * 1024;

struct Location {
    /// Below the user's Library. `{}` is the bundle identifier.
    path: &'static str,
    name: &'static str,
    category: CandidateCategory,
    impact: &'static str,
    recommended: bool,
    /// macOS guards the location, so DustFril only reports that it exists.
    guarded: bool,
}

const LOCATIONS: &[Location] = &[
    Location {
        path: "Caches/{}",
        name: "Cache",
        category: CandidateCategory::Cache,
        impact: "The application creates its cache again. It may start more slowly once.",
        recommended: true,
        guarded: false,
    },
    Location {
        path: "Preferences/{}.plist",
        name: "Settings",
        category: CandidateCategory::Configuration,
        impact: "Resets the application's settings.",
        recommended: false,
        guarded: false,
    },
    Location {
        path: "Saved Application State/{}.savedState",
        name: "Saved windows",
        category: CandidateCategory::ApplicationSupport,
        impact: "The application no longer reopens its last windows.",
        recommended: false,
        guarded: false,
    },
    Location {
        path: "Application Support/{}",
        name: "Application support",
        category: CandidateCategory::ApplicationSupport,
        impact: "May contain content you created in the application.",
        recommended: false,
        guarded: false,
    },
    Location {
        path: "Containers/{}",
        name: "Sandbox container",
        category: CandidateCategory::UserData,
        impact: "Holds the application's documents, settings, and caches together.",
        recommended: false,
        guarded: true,
    },
];

/// Identity read from the bundle. The application is never started.
#[derive(Debug, Clone, PartialEq, Eq)]
struct Bundle {
    identifier: String,
    name: Option<String>,
    version: Option<String>,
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
    if bundle.identifier.to_lowercase().starts_with("com.apple.") {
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
    for location in LOCATIONS {
        let expected = environment
            .home
            .join("Library")
            .join(location.path.replace("{}", &bundle.identifier));
        if !has_exact_name(&expected) {
            continue;
        }
        let evidence = vec![Evidence::new(
            EvidenceKind::BundleIdentifierMatch,
            format!("Named exactly {}", bundle.identifier),
        )];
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
            primary(&expected, location.impact, cancellation)
        };
        let owned = owned.clone();
        draft.provider = "applicationFiles";
        draft.name = location.name.to_owned();
        draft.path.clone_from(&expected);
        draft.owner = bundle
            .name
            .clone()
            .unwrap_or_else(|| bundle.identifier.clone());
        draft.category = location.category;
        draft.evidence = evidence;
        draft.recommended = location.recommended;
        draft.used_by = Some(path.to_path_buf());
        draft.ownership = Arc::new(move |_| {
            if has_exact_name(&expected) {
                owned()
            } else {
                Err(changed("its name no longer matches the application"))
            }
        });
        drafts.push(draft);
    }

    Resolved {
        kind: TargetKind::Application,
        detail: "Only items named after the exact bundle identifier are listed. Shared group containers, login items, and Keychain entries are not looked at."
            .to_owned(),
        name: bundle.name,
        bundle_identifier: Some(bundle.identifier),
        version: bundle.version,
        drafts,
    }
}

fn read(path: &Path) -> Result<Bundle, String> {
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
    Ok(Bundle {
        identifier,
        name: text("CFBundleDisplayName").or_else(|| text("CFBundleName")),
        version: text("CFBundleShortVersionString"),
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

#[cfg(unix)]
fn same_owner(path: &Path, home: &Path) -> bool {
    use std::os::unix::fs::MetadataExt;
    let owner = |path: &Path| fs::symlink_metadata(path).map(|metadata| metadata.uid());
    matches!((owner(path), owner(home)), (Ok(left), Ok(right)) if left == right)
}

#[cfg(not(unix))]
fn same_owner(_path: &Path, _home: &Path) -> bool {
    true
}
