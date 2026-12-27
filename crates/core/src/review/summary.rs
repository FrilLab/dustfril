//! Answers in one place what several reviews found.

use std::{collections::BTreeMap, path::PathBuf};

use super::{Engine, Entry, Policy, identity::Mismatch, location_refusal};
use crate::{
    active_use::ProcessSnapshot,
    error::DustResult,
    models::{
        ActionPolicy, CandidateCategory, CleanupGroup, CleanupItem, CleanupPart, CleanupSummary,
        Confidence, UseState, Verdict,
    },
};

/// Groups that are shown, from the clearest to the least clear.
const SHOWN: [Verdict; 3] = [Verdict::Safe, Verdict::CheckFirst, Verdict::Unknown];

/// Items that a group names.
const NAMED: usize = 5;

struct Counted<'a> {
    verdict: Verdict,
    /// Position of the review that found it first.
    review: usize,
    entry: &'a Entry,
    bytes: u64,
}

impl Engine {
    /// Groups what the reviews hold by whether it can go. A path that two
    /// reviews found counts once, and so does an item inside another one.
    /// Items that are gone by now are left out.
    pub(crate) fn summarize(&self, review_ids: &[String]) -> DustResult<CleanupSummary> {
        let mut summary = CleanupSummary::default();
        let mut found = Vec::new();
        {
            let registry = self.lock();
            for id in review_ids {
                match registry.reviews.iter().find(|stored| {
                    stored.review.id == *id && stored.created.elapsed() < self.review_lifetime
                }) {
                    Some(stored) => found.push((id, stored.entries.clone())),
                    None => summary.expired.push(id.clone()),
                }
            }
        }

        let policy = (self.policy)()?;
        let processes = (self.processes)();
        let mut items = BTreeMap::<PathBuf, Counted<'_>>::new();
        for (review, (_, entries)) in found.iter().enumerate() {
            for entry in entries.iter().filter(|entry| entry.record.is_none()) {
                let Some(verdict) = entry.verdict(&policy, &processes) else {
                    continue;
                };
                items
                    .entry(entry.path().to_path_buf())
                    // The more careful of two opinions counts.
                    .and_modify(|item| item.verdict = item.verdict.max(verdict))
                    .or_insert(Counted {
                        verdict,
                        review,
                        entry,
                        bytes: entry.candidate.footprint.logical_bytes,
                    });
            }
        }
        // What an item holds that is listed itself is not counted with it.
        let inside = items
            .iter()
            .filter_map(|(path, item)| {
                let outer = path
                    .ancestors()
                    .skip(1)
                    .find(|path| items.contains_key(*path))?;
                Some((outer.to_path_buf(), item.bytes))
            })
            .collect::<Vec<_>>();
        for (outer, bytes) in inside {
            if let Some(outer) = items.get_mut(&outer) {
                outer.bytes = outer.bytes.saturating_sub(bytes);
            }
        }

        summary.groups = SHOWN
            .into_iter()
            .map(|verdict| {
                let mut group = CleanupGroup {
                    verdict,
                    bytes: 0,
                    items: 0,
                    incomplete: 0,
                    parts: Vec::new(),
                    largest: Vec::new(),
                };
                for (review, (id, _)) in found.iter().enumerate() {
                    let mut part = CleanupPart {
                        review_id: (*id).clone(),
                        bytes: 0,
                        items: 0,
                    };
                    for item in items
                        .values()
                        .filter(|item| item.verdict == verdict && item.review == review)
                    {
                        part.bytes = part.bytes.saturating_add(item.bytes);
                        part.items += 1;
                        group.incomplete += usize::from(item.entry.candidate.footprint.partial);
                    }
                    if part.items > 0 {
                        group.bytes = group.bytes.saturating_add(part.bytes);
                        group.items += part.items;
                        group.parts.push(part);
                    }
                }
                let mut named = items
                    .iter()
                    .filter(|(_, item)| item.verdict == verdict)
                    .collect::<Vec<_>>();
                named.sort_by(|(left_path, left), (right_path, right)| {
                    (right.bytes.cmp(&left.bytes)).then_with(|| left_path.cmp(right_path))
                });
                group.largest = named
                    .into_iter()
                    .take(NAMED)
                    .map(|(path, item)| {
                        let candidate = &item.entry.candidate;
                        CleanupItem {
                            review_id: found[item.review].0.clone(),
                            provider: candidate.provider.clone(),
                            owner: candidate.owner.clone(),
                            name: candidate.name.clone(),
                            path: path.clone(),
                            bytes: item.bytes,
                            partial: candidate.footprint.partial,
                        }
                    })
                    .collect();
                group
            })
            .collect();
        Ok(summary)
    }
}

impl Entry {
    /// Whether the item can go, from evidence that the review already has.
    /// `None` when it is gone.
    fn verdict(&self, policy: &Policy, processes: &ProcessSnapshot) -> Option<Verdict> {
        let candidate = &self.candidate;
        let identity = match &self.identity {
            Ok(identity) => identity,
            Err(Mismatch::Missing) => return None,
            // A broken link has a verdict of its own.
            Err(_) => {
                return Some(
                    candidate
                        .judgement
                        .as_ref()
                        .map_or(Verdict::Keep, |j| j.verdict),
                );
            }
        };
        match identity.verify() {
            Ok(()) => {}
            Err(Mismatch::Missing) => return None,
            Err(_) => return Some(Verdict::Unknown),
        }
        if candidate.blocked.is_some()
            || location_refusal(policy, &candidate.provider, &identity.path).is_some()
        {
            // The leftovers name what to do where DustFril may not remove.
            return Some(match &candidate.judgement {
                Some(judgement) if candidate.manual_action.is_some() => judgement.verdict,
                _ => Verdict::Keep,
            });
        }
        if let Some(judgement) = &candidate.judgement {
            return Some(judgement.verdict);
        }
        if candidate.action == ActionPolicy::ReviewOnly && candidate.manual_action.is_none() {
            return Some(Verdict::Keep);
        }
        let recreated = match candidate.category {
            // Its age and Git decide whether output is suggested.
            CandidateCategory::GeneratedArtifact => {
                candidate.selected_by_default || candidate.provider == "developerCaches"
            }
            CandidateCategory::Cache => true,
            _ => false,
        };
        let safe = recreated
            && !candidate.shared
            && candidate.confidence == Confidence::High
            && candidate.action == ActionPolicy::TrashOrPermanent
            && candidate.consequences.is_empty()
            && matches!(self.use_state(processes), UseState::NotObserved);
        Some(if safe {
            Verdict::Safe
        } else {
            Verdict::CheckFirst
        })
    }
}

#[cfg(test)]
mod tests {
    use std::fs;

    use super::*;
    use crate::{
        models::{Judgement, LeftoverKind},
        review::tests::Fixture,
    };

    fn group(summary: &CleanupSummary, verdict: Verdict) -> (usize, u64) {
        summary
            .groups
            .iter()
            .find(|group| group.verdict == verdict)
            .map(|group| (group.items, group.bytes))
            .unwrap()
    }

    #[test]
    fn existing_evidence_decides_the_group() {
        let fixture = Fixture::new();
        let draft = |name: &str| fixture.draft(&fixture.directory(name));
        let judged = |name: &str, verdict| {
            let mut draft = draft(name);
            draft.category = CandidateCategory::Leftover;
            draft.judgement = Some(Judgement {
                kind: LeftoverKind::Support,
                verdict,
                reason: String::new(),
                search_words: None,
            });
            draft
        };
        let project_cache = draft("project-cache");
        let mut old_output = draft("old-output");
        old_output.category = CandidateCategory::GeneratedArtifact;
        let mut new_output = old_output.clone();
        new_output.path = fixture.directory("new-output");
        new_output.recommended = false;
        let mut shared = draft("shared");
        shared.shared = true;
        let mut by_command = draft("by-command");
        by_command.action = ActionPolicy::ReviewOnly;
        by_command.manual_action = Some("tool clean".to_owned());
        let mut unsupported = draft("unsupported");
        unsupported.action = ActionPolicy::ReviewOnly;
        let review = fixture.review(vec![
            project_cache,
            old_output,
            new_output,
            shared,
            by_command,
            unsupported,
            judged("leftover", Verdict::Unknown),
            judged("used", Verdict::Keep),
            // Outside of what may be removed at all.
            fixture.draft(&fixture.home),
        ]);

        let summary = fixture.engine.summarize(&[review.id]).unwrap();

        assert_eq!(group(&summary, Verdict::Safe), (2, 2 * 4096));
        assert_eq!(group(&summary, Verdict::CheckFirst), (3, 3 * 4096));
        assert_eq!(group(&summary, Verdict::Unknown), (1, 4096));
        assert_eq!(summary.groups.len(), 3);
    }

    #[test]
    fn nothing_counts_twice() {
        let fixture = Fixture::new();
        let outer = fixture.directory("modules");
        let inner = fixture.directory("modules/.cache");
        let mut modules = fixture.draft(&outer);
        modules.shared = true;
        let first = fixture.review(vec![modules, fixture.draft(&inner)]);
        let mut again = fixture.draft(&inner);
        again.shared = true;
        let second = fixture.review(vec![again]);
        let ids = [first.id.clone(), second.id];

        let one = fixture.engine.summarize(&ids[..1]).unwrap();
        assert_eq!(group(&one, Verdict::Safe), (1, 4096));
        assert_eq!(group(&one, Verdict::CheckFirst), (1, 4096));

        // The second review is more careful about the same folder.
        let both = fixture.engine.summarize(&ids).unwrap();
        assert_eq!(group(&both, Verdict::Safe), (0, 0));
        assert_eq!(group(&both, Verdict::CheckFirst), (2, 2 * 4096));
        let parts = &both.groups[1].parts;
        assert_eq!((parts.len(), &parts[0].review_id), (1, &first.id));
    }

    #[test]
    fn each_group_names_its_largest_items() {
        let fixture = Fixture::new();
        let drafts = (0..NAMED + 2)
            .map(|index| {
                let path = fixture.directory(&format!("cache-{index}"));
                fs::write(path.join("more"), vec![0; 100 * (index + 1)]).unwrap();
                fixture.draft(&path)
            })
            .collect();
        let review = fixture.review(drafts);

        let summary = fixture
            .engine
            .summarize(std::slice::from_ref(&review.id))
            .unwrap();

        let safe = &summary.groups[0];
        assert_eq!((safe.items, safe.largest.len()), (NAMED + 2, NAMED));
        assert!(
            safe.largest
                .is_sorted_by(|one, next| one.bytes >= next.bytes)
        );
        assert!(safe.largest.iter().all(|item| item.review_id == review.id));
        assert!(summary.groups[1].largest.is_empty());
    }

    #[test]
    fn removed_items_and_expired_reviews_are_left_out() {
        let fixture = Fixture::new();
        let (kept, gone) = (fixture.directory("kept"), fixture.directory("gone"));
        let review = fixture.review_paths(&[&kept, &gone]);
        fs::remove_dir_all(gone).unwrap();

        let summary = fixture
            .engine
            .summarize(&[review.id, "old".to_owned()])
            .unwrap();

        assert_eq!(group(&summary, Verdict::Safe), (1, 4096));
        assert_eq!(summary.expired, ["old"]);
    }

    #[test]
    fn an_item_whose_use_is_not_known_is_checked_first() {
        let mut fixture = Fixture::new();
        fixture.engine.processes = || ProcessSnapshot::failed("no list");
        let cache = fixture.directory("cache");
        let review = fixture.review_paths(&[&cache]);

        let summary = fixture.engine.summarize(&[review.id]).unwrap();

        assert_eq!(group(&summary, Verdict::CheckFirst), (1, 4096));
    }
}
