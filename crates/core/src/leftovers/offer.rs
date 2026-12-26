//! Turns a judged leftover into an item of the shared cleanup review.

use std::{fs, path::Path, sync::Arc};

use chrono::{DateTime, Local};

use super::{
    InstallRecord, Leftover, OwnerState, is_empty,
    launch::{self, Broken},
    owners::Installed,
};
use crate::{
    dictionary,
    models::{
        ActionPolicy, CandidateCategory, CleanupFailureReason, Confidence, Consequence, Evidence,
        EvidenceKind, Explanation, LeftoverKind, Verdict,
    },
    related::application::holds_cookies,
    review::{APPLICATION_COOKIES, CandidateDraft},
};

const ADMINISTRATOR: &str = "Show it in Finder and move it to the Trash there. macOS asks for an administrator. If its maker offers an uninstaller, use that instead.";
const CONTAINER: &str = "Show it in Finder and look inside first. Then move it to the Trash there.";
const LINK: &str = "Show its folder in Finder and move it to the Trash there.";

pub(super) fn draft(item: Leftover, installed: &Installed, home: &Path) -> CandidateDraft {
    let (category, impact) = describe(item.kind);
    let verdict = item.judgement.verdict;
    let manual_action = if verdict == Verdict::Keep {
        None
    } else if item.needs_administrator {
        Some(ADMINISTRATOR)
    } else {
        // The engine removes no links, because what they point to may matter.
        match item.kind {
            LeftoverKind::BrokenLink => Some(LINK),
            LeftoverKind::Container => Some(CONTAINER),
            _ => None,
        }
    };
    let action = if verdict == Verdict::Keep || manual_action.is_some() {
        ActionPolicy::ReviewOnly
    } else {
        ActionPolicy::TrashOrPermanent
    };
    CandidateDraft {
        provider: if item.kind == LeftoverKind::Cookies {
            APPLICATION_COOKIES
        } else {
            "leftovers"
        },
        name: item.name.clone(),
        path: item.path.clone(),
        owner: item.maker.clone().unwrap_or_else(|| item.name.clone()),
        category,
        confidence: match (verdict, item.owner) {
            (Verdict::Safe, _) | (_, OwnerState::NotFound) => Confidence::High,
            (_, OwnerState::MakerInstalled) => Confidence::Medium,
            (_, OwnerState::Unknown) => Confidence::Low,
        },
        evidence: evidence(&item)
            .into_iter()
            .map(|detail| Evidence::new(EvidenceKind::LeftoverTrace, detail))
            .collect(),
        impact: impact.to_owned(),
        consequences: consequences(&item),
        shared: false,
        action,
        manual_action: manual_action.map(str::to_owned),
        recommended: verdict == Verdict::Safe,
        footprint: item.footprint.clone(),
        last_modified: item.last_modified,
        project: None,
        tools: &[],
        used_by: None,
        record: None,
        judgement: Some(item.judgement.clone()),
        explanations: explain(&item),
        ownership: {
            let installed = installed.clone();
            let home = (!item.needs_administrator).then(|| home.to_path_buf());
            Arc::new(move |path| still_true(&item, path, &installed, home.as_deref()))
        },
    }
}

/// Uses the packages that put files into the item and what is directly in it,
/// because the folder of a maker says less than that of its product.
fn explain(item: &Leftover) -> Vec<Explanation> {
    let identifiers = item
        .records
        .iter()
        .map(|record| record.package.clone())
        .chain(item.identifier.clone())
        .collect::<Vec<_>>();
    // What is inside a container is not read.
    let readable = item.kind != LeftoverKind::Container;
    let inside = readable
        .then(|| fs::read_dir(&item.path).ok())
        .flatten()
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|entry| entry.file_name().into_string().ok())
        .collect::<Vec<_>>();
    dictionary::explain(&item.path, &identifiers, &inside)
}

fn describe(kind: LeftoverKind) -> (CandidateCategory, &'static str) {
    match kind {
        LeftoverKind::EmptyFolder => (
            CandidateCategory::Leftover,
            "Removes an empty folder. Nothing is lost.",
        ),
        LeftoverKind::BrokenLink | LeftoverKind::MissingProgram => (
            CandidateCategory::Leftover,
            "Removes a background item that no longer works. Nothing else changes.",
        ),
        LeftoverKind::Cache => (
            CandidateCategory::Cache,
            "Removes temporary files. A program that needs them creates them again.",
        ),
        LeftoverKind::Log => (
            CandidateCategory::Cache,
            "Removes past log files. They can help to explain earlier problems.",
        ),
        LeftoverKind::SavedState => (
            CandidateCategory::Leftover,
            "The application no longer reopens its last windows.",
        ),
        LeftoverKind::Cookies => (
            CandidateCategory::Configuration,
            "Removes the sign-ins and site settings that the application saved. It creates new cookies the next time you use it.",
        ),
        LeftoverKind::WebData => (
            CandidateCategory::UserData,
            "Removes data that web content saved in the application. You may be signed out, and content saved only here is lost.",
        ),
        LeftoverKind::Settings => (
            CandidateCategory::Configuration,
            "Resets the application's settings.",
        ),
        LeftoverKind::Support => (
            CandidateCategory::ApplicationSupport,
            "May contain content you created in the application.",
        ),
        LeftoverKind::Container => (
            CandidateCategory::UserData,
            "Holds the application's documents, settings, and caches together.",
        ),
    }
}

fn consequences(item: &Leftover) -> Vec<Consequence> {
    match item.kind {
        LeftoverKind::Cookies => vec![Consequence::SignsOut],
        LeftoverKind::WebData => vec![Consequence::SignsOut, Consequence::LosesContent],
        LeftoverKind::Settings => vec![Consequence::ResetsSettings],
        LeftoverKind::Support if holds_cookies(&item.path) => {
            vec![Consequence::SignsOut, Consequence::LosesContent]
        }
        LeftoverKind::Container => vec![Consequence::SignsOut, Consequence::LosesContent],
        LeftoverKind::Support => vec![Consequence::LosesContent],
        LeftoverKind::Cache | LeftoverKind::Log | LeftoverKind::SavedState
            if holds_cookies(&item.path) =>
        {
            vec![Consequence::SignsOut]
        }
        _ => Vec::new(),
    }
}

fn evidence(item: &Leftover) -> Vec<String> {
    let mut evidence = vec![
        match item.owner {
            OwnerState::NotFound => "No installed application has this identifier",
            OwnerState::MakerInstalled => "Another application of the same maker is installed",
            OwnerState::Unknown => "Its owner is not known",
        }
        .to_owned(),
    ];
    if let Some(maker) = &item.maker {
        evidence.push(format!("Signed by {maker}"));
    }
    if let Some(program) = &item.program {
        evidence.push(format!("Contains the program {}", program.display()));
    }
    if let Some(target) = &item.target {
        evidence.push(format!("Points to {}, which is gone", target.display()));
    }
    evidence.extend(item.records.iter().map(installation));
    evidence
}

fn installation(record: &InstallRecord) -> String {
    let InstallRecord {
        package,
        files,
        present,
        ..
    } = record;
    let date = record
        .installed_ms
        .and_then(|time| DateTime::from_timestamp_millis(i64::try_from(time).ok()?))
        .map(|time| time.with_timezone(&Local).format("%Y-%m-%d"));
    match date {
        Some(date) => {
            format!("Installed by {package} on {date}, {present} of {files} files left")
        }
        None => format!("Installed by {package}, {present} of {files} files left"),
    }
}

/// Checks what the verdict rests on again. The engine itself notices when the
/// content changed or something started to use it.
fn still_true(
    item: &Leftover,
    path: &Path,
    installed: &Installed,
    home: Option<&Path>,
) -> Result<(), CleanupFailureReason> {
    let changed = |reason: &str| Err(CleanupFailureReason::Other(reason.to_owned()));
    match item.kind {
        LeftoverKind::EmptyFolder if is_empty(path) != Some(true) => {
            return changed("it is no longer empty");
        }
        LeftoverKind::BrokenLink | LeftoverKind::MissingProgram => {
            let gone = match launch::broken(path, home) {
                Some(Broken::Link(target) | Broken::Program(target)) => Some(target),
                None => None,
            };
            if gone.is_none() || gone != item.target {
                return changed("what it starts is there again");
            }
        }
        _ => {}
    }
    let owners = installed.owners();
    let name = item.identifier.as_deref().unwrap_or(&item.name);
    let state = match &item.identifier {
        Some(identifier) => owners.state(&item.path, identifier),
        None => OwnerState::Unknown,
    };
    // A background item is listed although its application is installed.
    let claimed = item.target.is_none() && owners.may_use(&item.path, name);
    if claimed || state != item.owner {
        return changed("an application that may use it is installed now");
    }
    Ok(())
}
