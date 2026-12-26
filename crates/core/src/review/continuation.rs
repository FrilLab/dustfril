//! Brings a review up to date after a cleanup or a restore, without a new scan.

use std::{collections::HashSet, path::PathBuf, sync::Arc};

use super::{
    CandidateDraft, ChangeMark, ContentSummary, Engine, Entry, Policy, identity::PathIdentity,
};
use crate::{
    error::{DustError, DustResult},
    fs::measure_directory_with,
    models::{CandidateCategory, CleanupItemStatus, CleanupResult, Review, ReviewPlan},
    operation::CancellationToken,
};

/// Something a cleanup tried to remove, or that was put back.
#[derive(Clone)]
pub(super) struct Change {
    path: PathBuf,
    /// Name of the saved DustFril state that was deleted. It is part of a file,
    /// so the disk does not tell that it is gone.
    record: Option<String>,
}

impl Engine {
    pub(super) fn note_cleanup(&self, plan: &ReviewPlan, result: &CleanupResult) {
        let changes = result
            .items
            .iter()
            .zip(&plan.items)
            .filter(|(outcome, _)| outcome.status != CleanupItemStatus::Cancelled)
            .filter_map(|(outcome, item)| {
                let is_record = item.candidate.category == CandidateCategory::DustFrilState;
                let removed = outcome.status == CleanupItemStatus::Removed;
                (!is_record || removed).then(|| Change {
                    path: outcome.path.clone(),
                    record: is_record.then(|| item.candidate.name.clone()),
                })
            })
            .collect::<Vec<_>>();
        self.lock().changes.extend(changes);
    }

    /// Tells the reviews that something is at `path` again.
    pub(crate) fn note_restored(&self, path: PathBuf) {
        self.lock().changes.push(Change { path, record: None });
    }

    /// Paths that changed since the review was made, and the mark up to which
    /// they are listed. Saved DustFril state is not a path on the disk and is
    /// left out.
    pub(crate) fn changed_since(&self, review_id: &str) -> DustResult<(Vec<PathBuf>, ChangeMark)> {
        let registry = self.lock();
        let seen = registry
            .reviews
            .iter()
            .find(|stored| {
                stored.review.id == review_id && stored.created.elapsed() < self.review_lifetime
            })
            .ok_or_else(|| DustError::StaleReview("this review is no longer available".to_owned()))?
            .seen;
        let changed = registry.changes[seen..]
            .iter()
            .filter(|change| change.record.is_none())
            .map(|change| change.path.clone())
            .collect();
        Ok((changed, ChangeMark(registry.changes.len())))
    }

    /// A review with new identities that leaves out what is gone, offers again
    /// what was put back, and measures what a change touched. Everything else
    /// keeps its measurement. `None` when no change concerns the review, which
    /// then stays valid.
    pub(crate) fn bring_up_to_date(
        &self,
        review_id: &str,
        cancellation: &CancellationToken,
    ) -> DustResult<Option<Review>> {
        let (review, entries, gone, changes, seen) = {
            let registry = self.lock();
            let stored = registry
                .reviews
                .iter()
                .find(|stored| {
                    stored.review.id == review_id && stored.created.elapsed() < self.review_lifetime
                })
                .ok_or_else(|| {
                    DustError::StaleReview("this review is no longer available".to_owned())
                })?;
            (
                stored.review.clone(),
                stored.entries.clone(),
                stored.gone.clone(),
                registry.changes[stored.seen..].to_vec(),
                registry.changes.len(),
            )
        };
        let concerned = entries
            .iter()
            .chain(&gone)
            .any(|entry| changes.iter().any(|change| entry.is_touched_by(change)));
        if !concerned {
            return Ok(None);
        }

        let policy = (self.policy)()?;
        let (mut present, mut missing) = (Vec::new(), Vec::new());
        for entry in entries.into_iter().chain(gone) {
            if cancellation.is_cancelled() {
                return Err(DustError::Cancelled);
            }
            let touching = changes
                .iter()
                .filter(|change| entry.is_touched_by(change))
                .collect::<Vec<_>>();
            if touching.is_empty() {
                if entry.is_gone() {
                    missing.push(entry);
                } else {
                    present.push(entry);
                }
            } else if entry.record.is_some() {
                // The state was deleted. It cannot be put back.
            } else if entry.is_gone() {
                missing.push(entry);
            } else {
                let emptied = touching
                    .iter()
                    .any(|change| change.path != entry.path() && change.is_gone());
                present.push(entry.again(&policy, emptied, cancellation)?);
            }
        }

        let mut updated = self.store(
            Review {
                continues: Some(review.id.clone()),
                ..review
            },
            present,
            missing,
            seen,
        );
        // The chosen item can have another number now, or be gone.
        if let Some(target) = &mut updated.target {
            target.candidate_id = updated
                .candidates
                .iter()
                .find(|item| item.path == target.path)
                .map(|item| item.id.clone());
            self.describe(&updated);
        }
        Ok(Some(updated))
    }
}

impl Change {
    fn is_gone(&self) -> bool {
        !crate::related::exists(&self.path)
    }
}

impl Entry {
    fn is_touched_by(&self, change: &Change) -> bool {
        if self.record.is_some() || change.record.is_some() {
            return self.record.is_some()
                && change.path == self.candidate.path
                && change.record.as_ref() == Some(&self.candidate.name);
        }
        let paths = [self.path(), self.candidate.path.as_path()];
        paths
            .iter()
            .any(|path| change.path.starts_with(path) || path.starts_with(&change.path))
    }

    fn is_gone(&self) -> bool {
        self.record.is_none() && !crate::related::exists(self.path())
    }

    /// Reviews the item as it is now. It stays recommended only when nothing
    /// but a removal inside it can explain what is different.
    fn again(
        &self,
        policy: &Policy,
        emptied: bool,
        cancellation: &CancellationToken,
    ) -> DustResult<Self> {
        let measurement = measure_directory_with(self.path(), cancellation, &HashSet::new());
        if measurement.cancelled {
            return Err(DustError::Cancelled);
        }
        let footprint = measurement.footprint();
        let is_same_item = match (&self.identity, PathIdentity::capture(self.path())) {
            (Ok(before), Ok(now)) => before.target == now.target,
            _ => false,
        };
        let is_explained = emptied || ContentSummary::new(&footprint) == self.content;
        let draft = Arc::unwrap_or_clone(self.draft.clone());
        Ok(Self::review(
            CandidateDraft {
                recommended: draft.recommended && is_same_item && is_explained,
                footprint,
                last_modified: measurement.latest_modified,
                ..draft
            },
            policy,
        ))
    }
}
