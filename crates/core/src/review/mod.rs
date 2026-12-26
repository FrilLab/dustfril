//! The single engine behind every DustFril cleanup.
//!
//! Providers describe what they found. The engine captures the identity of
//! each item, applies the location policy, and hands out opaque identities.
//! A caller can only turn those into a plan, and only the plan's one-time
//! token can be executed. Paths never travel back in.

mod continuation;
pub(crate) mod git;
mod identity;
mod policy;
pub(crate) mod providers;
mod remove;
pub(crate) mod restore;
mod summary;

#[cfg(test)]
mod tests;

use std::{
    collections::{HashMap, VecDeque},
    hash::{BuildHasher, Hasher, RandomState},
    path::{Path, PathBuf},
    sync::{Arc, Mutex, MutexGuard, OnceLock},
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};

use crate::{
    active_use::ProcessSnapshot,
    dictionary,
    error::{DustError, DustResult},
    models::{
        ActionPolicy, ActivityRecord, CandidateCategory, CleanupFailure, CleanupFailureReason,
        CleanupItemOutcome, CleanupItemStatus, CleanupResult, Confidence, Consequence, DeleteMode,
        Evidence, EvidenceKind, Explanation, GoalSelection, Judgement, PlanItem, Review,
        ReviewCandidate, ReviewExecution, ReviewPlan, StorageFootprint, TargetType, UseState,
        VolumeObservation,
    },
    operation::CancellationToken,
};

use identity::{ContentSummary, Mismatch, PathIdentity};
pub(crate) use policy::Policy;
use remove::RemovalError;

/// Reviews kept in memory. Older ones must be resolved again.
const MAX_REVIEWS: usize = 32;
const REVIEW_LIFETIME: Duration = Duration::from_secs(12 * 60 * 60);
const COMMITTED: &str = "it contains files committed to Git";
/// Provider of cookie files attributed to one application by its identifier.
pub(crate) const APPLICATION_COOKIES: &str = "applicationCookies";
const PLAN_LIFETIME: Duration = Duration::from_secs(10 * 60);

/// Confirms that a provider still owns a path. Runs again at execution.
pub(crate) type Ownership = Arc<dyn Fn(&Path) -> Result<(), CleanupFailureReason> + Send + Sync>;

/// Saved DustFril state about one workspace. It is part of a state file, so it
/// has no path of its own and cannot be moved to the Trash.
#[derive(Clone)]
pub(crate) struct StateRecord {
    /// Forgets the state if it is still what was reviewed. Returns whether it
    /// was.
    pub forget: Arc<dyn Fn() -> DustResult<bool> + Send + Sync>,
}

/// What a provider knows about one item before the engine reviews it.
#[derive(Clone)]
pub(crate) struct CandidateDraft {
    pub provider: &'static str,
    pub name: String,
    pub path: PathBuf,
    pub owner: String,
    pub category: CandidateCategory,
    pub confidence: Confidence,
    pub evidence: Vec<Evidence>,
    pub impact: String,
    pub consequences: Vec<Consequence>,
    pub shared: bool,
    pub action: ActionPolicy,
    pub manual_action: Option<String>,
    /// Provider advice. The engine still withholds unsafe defaults.
    pub recommended: bool,
    pub footprint: StorageFootprint,
    pub last_modified: Option<SystemTime>,
    pub ownership: Ownership,
    /// Project whose running tools count as using the item.
    pub project: Option<PathBuf>,
    /// Programs that may use the item from any directory.
    pub tools: &'static [&'static str],
    /// Application bundle whose running programs count as using the item.
    pub used_by: Option<PathBuf>,
    /// Set when the item is saved DustFril state instead of a path.
    pub record: Option<StateRecord>,
    /// Set for a leftover of an application.
    pub judgement: Option<Judgement>,
    /// What the item is, when the provider knows more than its location. The
    /// engine looks up the location otherwise.
    pub explanations: Vec<Explanation>,
}

#[derive(Clone)]
struct Entry {
    candidate: ReviewCandidate,
    identity: Result<PathIdentity, Mismatch>,
    content: ContentSummary,
    ownership: Ownership,
    project: Option<PathBuf>,
    tools: &'static [&'static str],
    used_by: Option<PathBuf>,
    record: Option<StateRecord>,
    /// What the provider said, to review the item again when it changed.
    draft: Arc<CandidateDraft>,
}

struct StoredReview {
    review: Review,
    entries: Vec<Entry>,
    /// Items that are gone. One that is put back is offered again.
    gone: Vec<Entry>,
    /// How many of the registry's changes the entries already reflect.
    seen: usize,
    created: Instant,
}

struct StoredPlan {
    plan: ReviewPlan,
    entries: Vec<Entry>,
    created: Instant,
}

/// A point in the changes that this program made. What a caller measured before
/// taking it cannot miss a later change.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct ChangeMark(usize);

#[derive(Default)]
struct Registry {
    reviews: VecDeque<StoredReview>,
    plans: HashMap<String, StoredPlan>,
    /// What cleanups and restores touched since the program started.
    changes: Vec<continuation::Change>,
}

/// Progress reported between items, where cancellation is safe.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CleanupProgress {
    pub completed: usize,
    pub total: usize,
}

type TrashFn = fn(&PathIdentity) -> Result<Option<PathBuf>, RemovalError>;
type RecordFn = Box<dyn Fn(ActivityRecord) -> DustResult<()> + Send + Sync>;

pub(crate) struct Engine {
    registry: Mutex<Registry>,
    policy: Box<dyn Fn() -> DustResult<Policy> + Send + Sync>,
    processes: fn() -> ProcessSnapshot,
    trash: TrashFn,
    record: RecordFn,
    review_lifetime: Duration,
    plan_lifetime: Duration,
}

pub(crate) fn engine() -> &'static Engine {
    static ENGINE: OnceLock<Engine> = OnceLock::new();
    ENGINE.get_or_init(|| Engine {
        registry: Mutex::default(),
        // Without readable preferences the protections are unknown, so cleanup
        // stops instead of ignoring them.
        policy: Box::new(|| {
            let preferences = crate::workspaces::load()?;
            Ok(Policy::current(preferences.kept).excluding(preferences.exclusions))
        }),
        processes: ProcessSnapshot::capture,
        trash: remove::move_to_trash,
        record: Box::new(crate::history::record),
        review_lifetime: REVIEW_LIFETIME,
        plan_lifetime: PLAN_LIFETIME,
    })
}

/// An engine for unit tests: no real Trash, history, or process table.
#[cfg(test)]
pub(crate) fn test_engine() -> Engine {
    Engine {
        registry: Mutex::default(),
        policy: Box::new(|| Ok(Policy::current(Vec::new()))),
        processes: ProcessSnapshot::empty,
        trash: |_| {
            Err(RemovalError::Failed(std::io::Error::other(
                "no Trash in unit tests",
            )))
        },
        record: Box::new(|_| Ok(())),
        review_lifetime: REVIEW_LIFETIME,
        plan_lifetime: PLAN_LIFETIME,
    }
}

/// A test engine whose Trash is `<home>/fake-trash`.
#[cfg(test)]
pub(crate) fn test_engine_in(home: &Path, processes: fn() -> ProcessSnapshot) -> Engine {
    std::fs::create_dir_all(home.join("fake-trash")).unwrap();
    let home = home.to_path_buf();
    Engine {
        policy: Box::new(move || Ok(Policy::for_home(&home, Vec::new()))),
        processes,
        trash: tests::fake_trash,
        ..test_engine()
    }
}

/// An unpredictable identifier for reviews, plans, and temporary names.
pub(crate) fn random_token() -> String {
    // Each `RandomState` is seeded from operating-system randomness.
    let part = || RandomState::new().build_hasher().finish();
    format!("{:016x}{:016x}", part(), part())
}

impl Engine {
    /// Why the location policy refuses `path` right now, when it does.
    pub(crate) fn location_refusal(&self, path: &Path) -> DustResult<Option<String>> {
        Ok((self.policy)()?.refusal(path))
    }

    /// Where the changes of this program stand now.
    pub(crate) fn mark(&self) -> ChangeMark {
        ChangeMark(self.lock().changes.len())
    }

    /// Captures the identity of every draft and stores the review.
    pub(crate) fn register(
        &self,
        scope: &Path,
        drafts: Vec<CandidateDraft>,
        warnings: Vec<String>,
    ) -> DustResult<Review> {
        // Taken first: a change during the review is looked at again.
        self.register_measured(scope, drafts, warnings, self.mark())
    }

    /// Like [`Self::register`], for drafts that were measured after `measured`.
    /// Every change since then is looked at again.
    pub(crate) fn register_measured(
        &self,
        scope: &Path,
        drafts: Vec<CandidateDraft>,
        warnings: Vec<String>,
        ChangeMark(seen): ChangeMark,
    ) -> DustResult<Review> {
        let policy = (self.policy)()?;
        let entries = drafts
            .into_iter()
            .map(|draft| Entry::review(draft, &policy))
            .collect::<Vec<_>>();
        let review = Review {
            id: String::new(),
            scope: std::fs::canonicalize(scope).unwrap_or_else(|_| scope.to_path_buf()),
            candidates: Vec::new(),
            warnings,
            providers: Vec::new(),
            target: None,
            continues: None,
        };
        Ok(self.store(review, entries, Vec::new(), seen))
    }

    /// Gives a review and its entries new identities and keeps them.
    fn store(
        &self,
        review: Review,
        mut entries: Vec<Entry>,
        gone: Vec<Entry>,
        seen: usize,
    ) -> Review {
        for (index, entry) in entries.iter_mut().enumerate() {
            entry.candidate.id = format!("item-{index}");
        }
        let ids = entries
            .iter()
            .map(|entry| (entry.path().to_path_buf(), entry.candidate.id.clone()))
            .collect::<HashMap<_, _>>();
        for entry in &mut entries {
            entry.candidate.contained_in = entry
                .path()
                .ancestors()
                .skip(1)
                .filter_map(|ancestor| ids.get(ancestor).cloned())
                .collect();
        }

        let review = Review {
            id: random_token(),
            candidates: entries
                .iter()
                .map(|entry| entry.candidate.clone())
                .collect(),
            ..review
        };
        let mut registry = self.lock();
        registry
            .reviews
            .retain(|stored| stored.created.elapsed() < self.review_lifetime);
        while registry.reviews.len() >= MAX_REVIEWS {
            registry.reviews.pop_front();
        }
        registry.reviews.push_back(StoredReview {
            review: review.clone(),
            entries,
            gone,
            seen,
            created: Instant::now(),
        });
        review
    }

    /// Keeps what a provider added to its review after registering it.
    pub(crate) fn describe(&self, review: &Review) {
        if let Some(stored) = self
            .lock()
            .reviews
            .iter_mut()
            .find(|stored| stored.review.id == review.id)
        {
            stored.review = review.clone();
        }
    }

    /// Suggests the fewest items that free `goal_bytes`. Only recommended
    /// generated items with strong evidence, one owner, a known estimate, and
    /// no sign of use are suggested, also when they are not enough.
    pub(crate) fn suggest(&self, review_id: &str, goal_bytes: u64) -> DustResult<GoalSelection> {
        let mut entries = {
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
            stored.entries.clone()
        };
        let policy = (self.policy)()?;
        let processes = (self.processes)();
        entries.retain(|entry| {
            let candidate = &entry.candidate;
            candidate.selected_by_default
                && candidate.action != ActionPolicy::ReviewOnly
                && candidate.confidence == Confidence::High
                && !candidate.shared
                && candidate.contained_in.is_empty()
                && !candidate.footprint.partial
                && matches!(
                    candidate.category,
                    CandidateCategory::GeneratedArtifact | CandidateCategory::Cache
                )
                && candidate.reclaimable_bytes.is_some_and(|bytes| bytes > 0)
                && entry.refusal(&policy, DeleteMode::Trash).is_none()
                && matches!(entry.use_state(&processes), UseState::NotObserved)
        });
        entries.sort_by_key(|entry| {
            std::cmp::Reverse(entry.candidate.reclaimable_bytes.unwrap_or_default())
        });
        let mut selection = GoalSelection::default();
        for entry in entries {
            if selection.expected_bytes >= goal_bytes {
                break;
            }
            selection.expected_bytes = selection
                .expected_bytes
                .saturating_add(entry.candidate.reclaimable_bytes.unwrap_or_default());
            selection.candidate_ids.push(entry.candidate.id);
        }
        selection.missing_bytes = goal_bytes.saturating_sub(selection.expected_bytes);
        Ok(selection)
    }

    /// Turns reviewed identities into an exact plan with a one-time token.
    pub(crate) fn prepare(
        &self,
        review_id: &str,
        selected: &[String],
        mode: DeleteMode,
    ) -> DustResult<ReviewPlan> {
        if mode == DeleteMode::Permanent && !remove::PERMANENT_SUPPORTED {
            return Err(DustError::InvalidCleanupSelection(
                "permanent removal cannot be verified on this platform".to_owned(),
            ));
        }
        let (scope, mut entries) = {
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
            let mut entries = Vec::<Entry>::new();
            for id in selected {
                let entry = stored
                    .entries
                    .iter()
                    .find(|entry| entry.candidate.id == *id)
                    .ok_or_else(|| {
                        DustError::InvalidCleanupSelection("unknown reviewed item".to_owned())
                    })?;
                if entry.candidate.action == ActionPolicy::ReviewOnly {
                    return Err(DustError::InvalidCleanupSelection(format!(
                        "{} is shown for review only",
                        entry.candidate.path.display()
                    )));
                }
                if !entries.iter().any(|known| known.candidate.id == *id) {
                    entries.push(entry.clone());
                }
            }
            (stored.review.scope.clone(), entries)
        };
        if entries.is_empty() {
            return Err(DustError::InvalidCleanupSelection(
                "nothing is selected".to_owned(),
            ));
        }

        // Ancestors first, so that an item processed as part of its parent is
        // known to be covered before it is reached. Items beside the primary
        // target go before it, because it is the evidence that they belong.
        let primary = entries
            .iter()
            .find(|entry| entry.candidate.category == CandidateCategory::Primary)
            .map(|entry| entry.path().to_path_buf());
        entries.sort_by_key(|entry| {
            let within_primary = primary
                .as_ref()
                .is_some_and(|primary| entry.path().starts_with(primary));
            (within_primary, entry.path().components().count())
        });
        let policy = (self.policy)()?;
        let processes = (self.processes)();
        let mut items = Vec::<PlanItem>::with_capacity(entries.len());
        for entry in &entries {
            let use_state = entry.use_state(&processes);
            let refused = entry
                .refusal(&policy, mode)
                .map(|failure| failure.reason.to_string())
                .or_else(|| match &use_state {
                    UseState::Active(reason) => Some(format!("it is in use: {reason}")),
                    _ => None,
                });
            let covered_by = entries
                .iter()
                .zip(&items)
                .find(|(parent, item)| {
                    item.refused.is_none()
                        && item.covered_by.is_none()
                        && entry.path() != parent.path()
                        && entry.path().starts_with(parent.path())
                })
                .map(|(parent, _)| parent.candidate.path.clone());
            items.push(PlanItem {
                candidate: entry.candidate.clone(),
                use_state,
                refused,
                covered_by,
            });
        }

        let actionable = || {
            items
                .iter()
                .filter(|item| item.refused.is_none() && item.covered_by.is_none())
        };
        let mut acknowledge = Vec::new();
        let mut consequences = Vec::new();
        for item in items.iter().filter(|item| item.refused.is_none()) {
            let category = item.candidate.category;
            if category.needs_acknowledgement() && !acknowledge.contains(&category) {
                acknowledge.push(category);
            }
            for consequence in &item.candidate.consequences {
                if !consequences.contains(consequence) {
                    consequences.push(*consequence);
                }
            }
        }
        let plan = ReviewPlan {
            token: random_token(),
            mode,
            scope,
            selected_bytes: actionable()
                .map(|item| item.candidate.footprint.logical_bytes)
                .fold(0, u64::saturating_add),
            reclaimable_bytes: actionable()
                .map(|item| item.candidate.reclaimable_bytes)
                .try_fold(0_u64, |total, bytes| Some(total.saturating_add(bytes?))),
            unknown_estimates: actionable()
                .filter(|item| item.candidate.reclaimable_bytes.is_none())
                .count(),
            warnings: plan_warnings(&items),
            acknowledge,
            consequences,
            items,
            expires_in_seconds: self.plan_lifetime.as_secs(),
        };

        let mut registry = self.lock();
        registry
            .plans
            .retain(|_, stored| stored.created.elapsed() < self.plan_lifetime);
        registry.plans.insert(
            plan.token.clone(),
            StoredPlan {
                plan: plan.clone(),
                entries,
                created: Instant::now(),
            },
        );
        Ok(plan)
    }

    /// Executes a plan once and records one activity.
    pub(crate) fn execute(
        &self,
        token: &str,
        acknowledged: bool,
        cancellation: &CancellationToken,
        progress: &dyn Fn(CleanupProgress),
    ) -> DustResult<ReviewExecution> {
        let (plan, mut execution) = self.run(token, acknowledged, cancellation, progress)?;
        self.note_cleanup(&plan, &execution.result);
        let mut activity =
            ActivityRecord::reviewed_cleanup(&plan, &execution.result, execution.cancelled);
        let origins = restore::origins(&execution.result.items);
        let remembered = activity.remember_origins(&origins);
        let id = activity.id.clone();
        match (self.record)(activity) {
            Ok(()) => {
                execution.history_id = Some(id);
                for item in remembered {
                    execution.result.items[item].can_put_back = true;
                }
            }
            Err(error) => {
                execution.history_warning = Some(format!(
                    "The cleanup finished but was not added to History: {error}"
                ));
            }
        }
        Ok(execution)
    }

    fn run(
        &self,
        token: &str,
        acknowledged: bool,
        cancellation: &CancellationToken,
        progress: &dyn Fn(CleanupProgress),
    ) -> DustResult<(ReviewPlan, ReviewExecution)> {
        let stored = {
            let mut registry = self.lock();
            if registry
                .plans
                .get(token)
                .is_some_and(|stored| stored.plan.needs_acknowledgement())
                && !acknowledged
            {
                return Err(DustError::InvalidCleanupSelection(
                    "the selection includes items that must be acknowledged".to_owned(),
                ));
            }
            // Removing the plan before any work makes a second call fail.
            registry
                .plans
                .remove(token)
                .filter(|stored| stored.created.elapsed() < self.plan_lifetime)
                .ok_or_else(|| {
                    DustError::StaleReview(
                        "this cleanup plan expired or was already used".to_owned(),
                    )
                })?
        };
        let policy = (self.policy)()?;
        let processes = (self.processes)();
        let mode = stored.plan.mode;
        let probe = VolumeProbe::before(stored.entries.iter().map(Entry::path));
        let mut result = CleanupResult::default();
        let mut processed = Vec::<PathBuf>::new();
        let total = stored.entries.len();
        let mut cancelled = false;

        for (index, (entry, item)) in stored.entries.iter().zip(&stored.plan.items).enumerate() {
            progress(CleanupProgress {
                completed: index,
                total,
            });
            let within =
                |roots: &[PathBuf]| roots.iter().any(|root| entry.path().starts_with(root));
            if within(&processed) {
                result.push(entry, CleanupItemStatus::CoveredByParent, None, None);
                continue;
            }
            if cancellation.is_cancelled() {
                cancelled = true;
                let reason = CleanupFailureReason::Other("the operation was cancelled".to_owned());
                result.fail(entry, CleanupItemStatus::Cancelled, reason);
                continue;
            }
            if item.covered_by.is_some() {
                // It was reviewed as part of a parent that stayed in place.
                let failure = Failure::blocked("a selected parent directory was not removed");
                result.fail(entry, failure.status, failure.reason);
                continue;
            }

            // What the plan said would be skipped stays skipped, even if the
            // reason is gone by now: nobody confirmed removing it.
            let outcome = match &item.refused {
                Some(reason) => Err(entry
                    .revalidate(&policy, &processes, mode)
                    .err()
                    .unwrap_or_else(|| Failure::blocked(reason.clone()))),
                None => entry.process(&policy, &processes, mode, self.trash),
            };
            match outcome {
                Ok((status, trash_path)) => {
                    result.push(entry, status, None, trash_path);
                    processed.push(entry.path().to_path_buf());
                }
                Err(failure) => result.fail(entry, failure.status, failure.reason),
            }
        }
        progress(CleanupProgress {
            completed: total,
            total,
        });
        result.volumes = probe.after();

        let execution = ReviewExecution {
            mode,
            result,
            cancelled,
            history_id: None,
            history_warning: None,
        };
        Ok((stored.plan, execution))
    }

    fn lock(&self) -> MutexGuard<'_, Registry> {
        self.registry
            .lock()
            .unwrap_or_else(|error| error.into_inner())
    }
}

struct Failure {
    status: CleanupItemStatus,
    reason: CleanupFailureReason,
}

impl Failure {
    fn blocked(reason: impl Into<String>) -> Self {
        Self {
            status: CleanupItemStatus::Blocked,
            reason: CleanupFailureReason::Other(reason.into()),
        }
    }
}

impl From<RemovalError> for Failure {
    fn from(error: RemovalError) -> Self {
        match error {
            RemovalError::Refused(mismatch) => mismatch.into(),
            RemovalError::Failed(error) => Self {
                status: CleanupItemStatus::Failed,
                reason: match error.kind() {
                    std::io::ErrorKind::PermissionDenied => CleanupFailureReason::PermissionDenied,
                    _ => CleanupFailureReason::Other(error.to_string()),
                },
            },
            RemovalError::Partial(error) => Self {
                status: CleanupItemStatus::PartiallyRemoved,
                reason: CleanupFailureReason::Other(format!(
                    "only part of it was removed: {error}"
                )),
            },
        }
    }
}

impl From<Mismatch> for Failure {
    fn from(mismatch: Mismatch) -> Self {
        use CleanupFailureReason::{NotFound, Other, SymbolicLink};
        let (status, reason) = match mismatch {
            Mismatch::Missing => (CleanupItemStatus::Missing, NotFound),
            Mismatch::SymbolicLink => (CleanupItemStatus::Blocked, SymbolicLink),
            Mismatch::Changed(reason) => (CleanupItemStatus::Changed, Other(reason)),
            Mismatch::Failed(reason) => (CleanupItemStatus::Failed, Other(reason)),
        };
        Self { status, reason }
    }
}

/// Cookies can be removed only as part of the application they belong to, where
/// the review explains that they sign the user out.
fn location_refusal(policy: &Policy, provider: &str, path: &Path) -> Option<String> {
    if provider == APPLICATION_COOKIES {
        policy.application_cookies_refusal(path)
    } else {
        policy.refusal(path)
    }
}

impl Entry {
    /// Captures what the item is now and why it may not be removable.
    fn review(draft: CandidateDraft, policy: &Policy) -> Self {
        let original = Arc::new(draft.clone());
        let identity = PathIdentity::capture(&draft.path);
        let mut evidence = draft.evidence;
        let mut recommended = draft.recommended;
        let mut may_hold_work = false;
        let mut blocked = match &identity {
            _ if draft.record.is_some() => None,
            Ok(identity) => location_refusal(policy, draft.provider, &identity.path),
            Err(Mismatch::SymbolicLink) => Some("it is a symbolic link".to_owned()),
            Err(Mismatch::Failed(reason) | Mismatch::Changed(reason)) => Some(reason.clone()),
            Err(Mismatch::Missing) => Some("it no longer exists".to_owned()),
        };
        if draft.footprint.cloud_placeholders > 0 {
            blocked.get_or_insert("some of its content is stored in the cloud".to_owned());
        }
        if draft.footprint.mounts_skipped > 0 {
            blocked.get_or_insert("another volume is mounted inside it".to_owned());
        }
        if draft.category == CandidateCategory::GeneratedArtifact {
            match git::view(&draft.path) {
                git::GitView::Tracked => {
                    blocked.get_or_insert(COMMITTED.to_owned());
                }
                git::GitView::Untracked => {
                    recommended = false;
                    may_hold_work = true;
                    evidence.push(Evidence::new(
                        EvidenceKind::GitStatus,
                        "Git does not ignore this location, so it may hold work you created",
                    ));
                }
                git::GitView::Ignored => evidence.push(Evidence::new(
                    EvidenceKind::GitStatus,
                    "Ignored by the repository",
                )),
                git::GitView::NoRepository | git::GitView::Unknown => {}
            }
        }

        let selected_by_default = recommended
            && blocked.is_none()
            && !draft.shared
            && !draft.footprint.partial
            && draft.action == ActionPolicy::TrashOrPermanent
            && draft.confidence == Confidence::High
            && !draft.category.needs_acknowledgement()
            && draft.consequences.is_empty();
        let content = ContentSummary::new(&draft.footprint);
        let explanations = if draft.explanations.is_empty() && draft.record.is_none() {
            dictionary::explain(&draft.path, &[], &[])
        } else {
            draft.explanations
        };
        let mut candidate = ReviewCandidate {
            // Numbered when the review is stored.
            id: String::new(),
            provider: draft.provider.to_owned(),
            name: draft.name,
            path: draft.path,
            owner: draft.owner,
            target_type: match &identity {
                _ if draft.record.is_some() => TargetType::File,
                Ok(identity) => identity.target_type,
                Err(_) => TargetType::Directory,
            },
            category: draft.category,
            confidence: draft.confidence,
            evidence,
            impact: draft.impact,
            consequences: draft.consequences,
            shared: draft.shared,
            action: draft.action,
            manual_action: draft.manual_action,
            selected_by_default,
            reclaimable_bytes: draft.footprint.reclaimable_estimate(),
            footprint: draft.footprint,
            last_modified_ms: draft
                .last_modified
                .and_then(|time| time.duration_since(UNIX_EPOCH).ok())
                .and_then(|elapsed| u64::try_from(elapsed.as_millis()).ok()),
            contained_in: Vec::new(),
            blocked,
            judgement: draft.judgement,
            explanations,
            individual_only: false,
        };
        candidate.individual_only = may_hold_work || candidate.needs_own_decision();
        Self {
            candidate,
            identity,
            content,
            ownership: draft.ownership,
            project: draft
                .project
                .map(|path| std::fs::canonicalize(&path).unwrap_or(path)),
            tools: draft.tools,
            used_by: draft
                .used_by
                .map(|path| std::fs::canonicalize(&path).unwrap_or(path)),
            record: draft.record,
            draft: original,
        }
    }

    fn path(&self) -> &Path {
        self.identity
            .as_ref()
            .map_or(&self.candidate.path, |identity| &identity.path)
    }

    fn use_state(&self, processes: &ProcessSnapshot) -> UseState {
        if self.record.is_some() {
            return UseState::NotObserved;
        }
        match (
            processes.use_of(self.path(), self.project.as_deref(), self.tools),
            &self.used_by,
        ) {
            (UseState::NotObserved, Some(bundle)) => processes.use_of(bundle, None, &[]),
            (state, _) => state,
        }
    }

    /// Checks that need no content measurement.
    fn refusal(&self, policy: &Policy, mode: DeleteMode) -> Option<Failure> {
        if self.record.is_some() {
            return None;
        }
        let identity = match &self.identity {
            Ok(identity) => identity,
            Err(mismatch) => return Some(mismatch.clone().into()),
        };
        if let Some(reason) = &self.candidate.blocked {
            return Some(Failure::blocked(reason));
        }
        if let Some(reason) = location_refusal(policy, &self.candidate.provider, &identity.path) {
            return Some(Failure::blocked(reason));
        }
        let generated = !self.candidate.category.needs_acknowledgement()
            && self.candidate.category != CandidateCategory::Leftover
            && self.candidate.confidence == Confidence::High;
        if mode == DeleteMode::Permanent
            && !generated
            && self.candidate.category != CandidateCategory::Primary
        {
            return Some(Failure::blocked(
                "this kind of item can only be moved to the Trash",
            ));
        }
        if let Err(mismatch) = identity.verify() {
            return Some(mismatch.into());
        }
        // Adding files to Git changes nothing in the folder itself.
        if self.candidate.category == CandidateCategory::GeneratedArtifact
            && git::view(&identity.path) == git::GitView::Tracked
        {
            return Some(Failure::blocked(COMMITTED));
        }
        if let Err(reason) = (self.ownership)(&identity.path) {
            return Some(Failure {
                status: match reason {
                    CleanupFailureReason::UnsafePath => CleanupItemStatus::Blocked,
                    _ => CleanupItemStatus::Changed,
                },
                reason,
            });
        }
        None
    }

    /// Checks the item again and removes it.
    fn process(
        &self,
        policy: &Policy,
        processes: &ProcessSnapshot,
        mode: DeleteMode,
        trash: TrashFn,
    ) -> Result<(CleanupItemStatus, Option<PathBuf>), Failure> {
        if let Some(record) = &self.record {
            return match (record.forget)() {
                Ok(true) => Ok((CleanupItemStatus::Removed, None)),
                Ok(false) => Err(Failure {
                    status: CleanupItemStatus::Changed,
                    reason: CleanupFailureReason::Other(
                        "the saved state changed after the review".to_owned(),
                    ),
                }),
                Err(error) => Err(Failure {
                    status: CleanupItemStatus::Failed,
                    reason: CleanupFailureReason::Other(error.to_string()),
                }),
            };
        }
        let identity = self.revalidate(policy, processes, mode)?;
        Ok(match mode {
            DeleteMode::Trash => (CleanupItemStatus::MovedToTrash, trash(identity)?),
            DeleteMode::Permanent => {
                remove::remove_permanently(identity)?;
                (CleanupItemStatus::Removed, None)
            }
        })
    }

    /// Repeats every check immediately before the item is processed.
    fn revalidate(
        &self,
        policy: &Policy,
        processes: &ProcessSnapshot,
        mode: DeleteMode,
    ) -> Result<&PathIdentity, Failure> {
        if let Some(failure) = self.refusal(policy, mode) {
            return Err(failure);
        }
        if let UseState::Active(reason) = self.use_state(processes) {
            return Err(Failure::blocked(format!("it is in use: {reason}")));
        }
        let identity = self.identity.as_ref().map_err(|error| error.clone())?;
        let (content, footprint) = ContentSummary::measure(&identity.path);
        if footprint.mounts_skipped > 0 || footprint.cloud_placeholders > 0 {
            return Err(Failure::blocked(
                "it contains a mounted volume or content stored in the cloud",
            ));
        }
        if content != self.content {
            return Err(Failure {
                status: CleanupItemStatus::Changed,
                reason: CleanupFailureReason::Other(
                    "its content changed after the review".to_owned(),
                ),
            });
        }
        Ok(identity)
    }
}

impl CleanupResult {
    fn push(
        &mut self,
        entry: &Entry,
        status: CleanupItemStatus,
        reason: Option<String>,
        trash_path: Option<PathBuf>,
    ) {
        let planned_bytes = entry.candidate.footprint.logical_bytes;
        let path = entry.candidate.path.clone();
        match status {
            CleanupItemStatus::MovedToTrash => {
                self.trashed_size_bytes = self.trashed_size_bytes.saturating_add(planned_bytes);
                self.deleted_paths.push(path.clone());
            }
            CleanupItemStatus::Removed => {
                self.freed_size_bytes = self.freed_size_bytes.saturating_add(planned_bytes);
                self.deleted_paths.push(path.clone());
            }
            _ => {}
        }
        self.items.push(CleanupItemOutcome {
            path,
            status,
            planned_bytes,
            reason,
            trash_path,
            can_put_back: false,
        });
    }

    fn fail(&mut self, entry: &Entry, status: CleanupItemStatus, reason: CleanupFailureReason) {
        self.push(entry, status, Some(reason.to_string()), None);
        self.failed_paths.push(CleanupFailure {
            path: entry.candidate.path.clone(),
            reason,
        });
    }
}

fn plan_warnings(items: &[PlanItem]) -> Vec<String> {
    let mut warnings = Vec::new();
    if let Some(reason) = items.iter().find_map(|item| match &item.use_state {
        UseState::Unknown(reason) => Some(reason),
        _ => None,
    }) {
        warnings.push(format!(
            "DustFril could not check whether these items are in use: {reason}"
        ));
    }
    if items.iter().any(|item| item.candidate.shared) {
        warnings.push("Other projects may rely on some of these items.".to_owned());
    }
    if items
        .iter()
        .any(|item| item.candidate.confidence != Confidence::High)
    {
        warnings.push(
            "Some items match only the application's name. Check that they are not data of another application."
                .to_owned(),
        );
    }
    if items
        .iter()
        .any(|item| item.candidate.category == CandidateCategory::DustFrilState)
    {
        warnings.push(
            "DustFril's saved state is deleted immediately. It does not go to the Trash."
                .to_owned(),
        );
    }
    for item in items
        .iter()
        .filter(|item| item.candidate.category == CandidateCategory::Primary)
    {
        warnings.extend(
            item.candidate
                .evidence
                .iter()
                .filter(|evidence| evidence.kind == EvidenceKind::GitStatus)
                .map(|evidence| evidence.detail.clone()),
        );
    }
    warnings
}

/// Available capacity of every distinct volume holding a set of paths, sampled
/// through a surviving parent directory.
struct VolumeProbe(Vec<(PathBuf, u64)>);

impl VolumeProbe {
    fn before<'a>(paths: impl IntoIterator<Item = &'a Path>) -> Self {
        let mut devices = Vec::new();
        let mut volumes = Vec::new();
        for path in paths {
            let device = |path: &Path| {
                std::fs::symlink_metadata(path)
                    .ok()
                    .and_then(|metadata| crate::fs::file_id(&metadata))
                    .map(|(device, _)| device)
            };
            let Some(id) = device(path)
                .map(Some)
                .or_else(|| cfg!(not(unix)).then_some(None))
            else {
                continue;
            };
            if devices.contains(&id) {
                continue;
            }
            // The highest directory on the same volume outlives the cleanup.
            let survivor = path
                .ancestors()
                .skip(1)
                .take_while(|ancestor| device(ancestor) == id)
                .last();
            if let Some(survivor) = survivor
                && let Ok(available) = fs2::available_space(survivor)
            {
                devices.push(id);
                volumes.push((survivor.to_path_buf(), available));
            }
        }
        Self(volumes)
    }

    fn after(self) -> Vec<VolumeObservation> {
        self.0
            .into_iter()
            .filter_map(|(path, available_before_bytes)| {
                Some(VolumeObservation {
                    available_after_bytes: fs2::available_space(&path).ok()?,
                    path,
                    available_before_bytes,
                })
            })
            .collect()
    }
}
