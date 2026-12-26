//! Decides whether a leftover can be removed.
//!
//! "Safe" needs positive evidence that nothing uses an item and that nothing
//! of value is in it. Everything else is left to the user or not decided.

use std::{
    collections::HashSet,
    time::{Duration, SystemTime},
};

use super::{Leftover, OwnerState, launch::Working};
use crate::{
    active_use::ProcessSnapshot,
    models::{Judgement, LeftoverKind, UseState, Verdict},
    related::application::holds_cookies,
};

/// Something that changed later than this may still be used by a program that
/// was not found.
const SETTLED: Duration = Duration::from_secs(30 * 24 * 60 * 60);

/// Lowercase identifiers that belonged to an application. Command-line tools
/// write caches and logs under an identifier too, but macOS saves windows, web
/// content, and settings this way only for applications.
pub(super) fn applications(items: &[Leftover]) -> HashSet<String> {
    items
        .iter()
        .filter(|item| {
            matches!(
                item.kind,
                LeftoverKind::SavedState | LeftoverKind::WebData | LeftoverKind::Settings
            )
        })
        .filter_map(|item| Some(item.identifier.as_ref()?.to_lowercase()))
        .collect()
}

pub(super) struct Evidence<'a> {
    /// Whether every installed application could be looked for.
    pub complete: bool,
    pub applications: &'a HashSet<String>,
    /// Background items that work.
    pub background: &'a [Working],
    pub processes: &'a ProcessSnapshot,
    pub now: SystemTime,
}

impl Evidence<'_> {
    pub(super) fn judge(&self, item: &Leftover) -> Judgement {
        let (verdict, reason) = self.decide(item);
        Judgement {
            kind: item.kind,
            verdict,
            reason,
            search_words: None,
        }
    }

    fn decide(&self, item: &Leftover) -> (Verdict, String) {
        let because = |verdict, reason: &str| (verdict, reason.to_owned());
        let in_use = self.processes.use_of(&item.path, None, &[]);
        if let UseState::Active(detail) = &in_use {
            return (Verdict::Keep, format!("It is in use now: {detail}."));
        }
        if let Some(user) = self.background.iter().find(|user| user.uses(&item.path)) {
            return (
                Verdict::Keep,
                format!("A background item uses it: {}.", user.path.display()),
            );
        }
        if item.footprint.partial && item.kind != LeftoverKind::Container {
            return because(
                Verdict::Unknown,
                "A part of it could not be read, so what it holds is not known.",
            );
        }
        if !self.complete {
            return because(
                Verdict::Unknown,
                "Not every installed application could be looked for, so its owner may still be there.",
            );
        }
        if !self.is_settled(item) {
            return because(
                Verdict::Unknown,
                "It changed within the last 30 days, so something may still use it.",
            );
        }
        if item.owner == OwnerState::MakerInstalled {
            return because(
                Verdict::CheckFirst,
                "Another application of the same maker is installed and may use it.",
            );
        }
        let safe = match item.kind {
            LeftoverKind::EmptyFolder => {
                "It holds no files, and no installed application has its name."
            }
            LeftoverKind::BrokenLink | LeftoverKind::MissingProgram
                if item.owner == OwnerState::NotFound =>
            {
                "What it starts is gone, so it can no longer do anything."
            }
            _ if item.owner == OwnerState::Unknown => {
                return because(
                    Verdict::Unknown,
                    "Only its name is known, and that does not tell what it belongs to.",
                );
            }
            LeftoverKind::Cache | LeftoverKind::Log | LeftoverKind::SavedState
                if holds_cookies(&item.path) =>
            {
                return because(
                    Verdict::CheckFirst,
                    "Its application is gone, but it holds sign-in data.",
                );
            }
            LeftoverKind::Cache | LeftoverKind::Log | LeftoverKind::SavedState
                if self.was_application(item) =>
            {
                "Its application is gone, and it holds only files that a program creates by itself."
            }
            LeftoverKind::Cache | LeftoverKind::Log | LeftoverKind::SavedState => {
                return because(
                    Verdict::CheckFirst,
                    "No application has its identifier, but a command-line tool may still use it.",
                );
            }
            LeftoverKind::Container => {
                return because(
                    Verdict::CheckFirst,
                    "No installed application of its maker was found. DustFril does not look inside, and it can hold documents.",
                );
            }
            _ if item.program.is_some() => {
                return because(
                    Verdict::CheckFirst,
                    "No application has its identifier, but it holds a program that may still be used.",
                );
            }
            _ => {
                return because(
                    Verdict::CheckFirst,
                    "Its application is gone, but it may hold something you want to keep.",
                );
            }
        };
        if let UseState::Unknown(_) = in_use {
            return because(
                Verdict::Unknown,
                "Whether something uses it now could not be checked.",
            );
        }
        because(Verdict::Safe, safe)
    }

    /// Whether nothing changed for a while. An unknown time is no evidence.
    fn is_settled(&self, item: &Leftover) -> bool {
        item.last_modified
            .and_then(|time| self.now.duration_since(time).ok())
            .is_some_and(|age| age >= SETTLED)
    }

    /// Whether the identifier was that of an application, or an installer put
    /// the files there.
    fn was_application(&self, item: &Leftover) -> bool {
        !item.records.is_empty()
            || item
                .identifier
                .as_ref()
                .is_some_and(|identifier| self.applications.contains(&identifier.to_lowercase()))
    }
}
