use std::path::PathBuf;

use serde::{Deserialize, Serialize};

use super::{
    CacheProvider, CleanupResult, DeleteMode, Judgement, RelatedTarget, StorageFootprint, Verdict,
};

/// What a candidate is, independently of whether removing it is wise.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Hash)]
#[serde(rename_all = "camelCase")]
pub enum CandidateCategory {
    /// The item the user chose to inspect.
    Primary,
    GeneratedArtifact,
    Cache,
    Configuration,
    ApplicationSupport,
    DeveloperState,
    /// Comparison state DustFril derived for one exact workspace.
    DustFrilState,
    UserData,
    /// Something without use or content, such as an empty folder. It can only
    /// be moved to the Trash.
    Leftover,
}

impl CandidateCategory {
    /// Whether removing the item can lose something a tool cannot recreate.
    pub fn needs_acknowledgement(self) -> bool {
        !matches!(self, Self::GeneratedArtifact | Self::Cache | Self::Leftover)
    }
}

/// What the user notices after an item is gone, beyond a slower start. An item
/// with a consequence is never preselected and always needs a confirmation.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum Consequence {
    /// It holds cookies or other sign-in data.
    SignsOut,
    /// It may hold content that exists nowhere else.
    LosesContent,
    ResetsSettings,
    StopsBackgroundWork,
}

/// Strength of the evidence for a relationship. It says nothing about whether
/// removal is harmless.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, PartialOrd, Ord)]
#[serde(rename_all = "camelCase")]
pub enum Confidence {
    Low,
    Medium,
    High,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum EvidenceKind {
    /// The scanner matched project metadata next to the artifact.
    ProjectArtifact,
    /// A tool's documented default location.
    DefaultLocation,
    /// A location read from the tool's own environment or configuration.
    ConfiguredLocation,
    /// The exact bundle identifier in the application's metadata.
    BundleIdentifierMatch,
    /// The exact application name. Another product may use the same name.
    ApplicationNameMatch,
    /// DustFril state keyed by the exact canonical workspace path.
    WorkspaceIdentityMatch,
    /// A documented companion file next to the primary file.
    SupportedSidecarConvention,
    /// The user picked this exact item.
    UserSelection,
    /// Git's view of the item.
    GitStatus,
    /// What this Mac still knows about an item without an application.
    LeftoverTrace,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Evidence {
    pub kind: EvidenceKind,
    pub detail: String,
}

impl Evidence {
    pub(crate) fn new(kind: EvidenceKind, detail: impl Into<String>) -> Self {
        Self {
            kind,
            detail: detail.into(),
        }
    }
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum TargetType {
    File,
    Directory,
}

/// Which cleanup actions policy allows for a candidate.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum ActionPolicy {
    TrashOrPermanent,
    /// Shown for review only. DustFril never removes it.
    ReviewOnly,
}

/// Whether something is using a candidate right now.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(tag = "state", content = "detail", rename_all = "camelCase")]
pub enum UseState {
    /// Use was confirmed. Cleanup is refused.
    Active(String),
    /// Nothing was observed. This does not prove the item is unused.
    NotObserved,
    /// The check could not run.
    Unknown(String),
}

/// One item Core offers for review.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ReviewCandidate {
    /// Opaque identity, meaningful only within its review.
    pub id: String,
    /// The provider that found the item.
    pub provider: String,
    pub name: String,
    pub path: PathBuf,
    /// Project or tool that owns the item.
    pub owner: String,
    pub target_type: TargetType,
    pub category: CandidateCategory,
    pub confidence: Confidence,
    pub evidence: Vec<Evidence>,
    pub impact: String,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub consequences: Vec<Consequence>,
    /// Whether other projects or tools may rely on the item.
    pub shared: bool,
    pub action: ActionPolicy,
    /// The tool's own command or screen for managing the item.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub manual_action: Option<String>,
    pub selected_by_default: bool,
    pub footprint: StorageFootprint,
    /// Defensible reclaim estimate, or `None` when unknown.
    pub reclaimable_bytes: Option<u64>,
    pub last_modified_ms: Option<u64>,
    /// Identities of candidates whose folder includes this one, so that totals
    /// count nested items once.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub contained_in: Vec<String>,
    /// Why the item cannot be selected, when it cannot.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub blocked: Option<String>,
    /// Whether it can be removed, for a leftover of an application.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub judgement: Option<Judgement>,
    /// What the item is, when DustFril knows it. It says nothing about whether
    /// removal is safe.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub explanations: Vec<Explanation>,
    /// Selecting many items at once leaves this one out. The user decides
    /// about it alone, because something can be lost or its owner is a guess.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub individual_only: bool,
}

impl ReviewCandidate {
    pub(crate) fn needs_own_decision(&self) -> bool {
        let has = |kind| self.evidence.iter().any(|evidence| evidence.kind == kind);
        self.category.needs_acknowledgement()
            || !self.consequences.is_empty()
            || self.confidence == Confidence::Low
            || (has(EvidenceKind::ApplicationNameMatch)
                && !has(EvidenceKind::BundleIdentifierMatch))
            || self
                .judgement
                .as_ref()
                .is_some_and(|judgement| judgement.verdict != Verdict::Safe)
    }
}

/// An entry of the offline dictionary that fits an item.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Explanation {
    pub name: String,
    pub maker: String,
    pub what: String,
    pub used_for: String,
    pub after_removal: String,
    pub how_to_remove: String,
    /// Page that confirms what the program does, and the day it was read.
    pub source: String,
    pub checked: String,
    /// Only a name matches, so the item could be something else.
    #[serde(default)]
    pub name_only: bool,
}

/// Candidates offered together. The identity is process-local and expires.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Review {
    pub id: String,
    /// Canonical scope the candidates were resolved in.
    pub scope: PathBuf,
    pub candidates: Vec<ReviewCandidate>,
    pub warnings: Vec<String>,
    /// State of each cache provider, for a review of developer caches.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub providers: Vec<CacheProvider>,
    /// The inspected item, for a review of related files.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub target: Option<RelatedTarget>,
    /// The review this one brings up to date after a cleanup or a restore. It
    /// is not a new scan, so nothing in it is a new recommendation.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub continues: Option<String>,
}

/// One selected item of a plan.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct PlanItem {
    pub candidate: ReviewCandidate,
    pub use_state: UseState,
    /// Why this item will be refused, when a check already failed.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub refused: Option<String>,
    /// Selected ancestor that already includes this item.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub covered_by: Option<PathBuf>,
}

/// An exact, expiring cleanup plan. Only its token can be executed, once.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ReviewPlan {
    pub token: String,
    pub mode: DeleteMode,
    pub scope: PathBuf,
    pub items: Vec<PlanItem>,
    /// Logical bytes of actionable items, without counting nested items twice.
    pub selected_bytes: u64,
    /// Expected reclaim after permanent removal or after emptying the Trash.
    /// `None` when any actionable item has no defensible estimate.
    pub reclaimable_bytes: Option<u64>,
    /// Items without a reclaim estimate.
    pub unknown_estimates: usize,
    /// Categories the user must acknowledge before execution.
    pub acknowledge: Vec<CandidateCategory>,
    /// Consequences of the whole plan, which need the same acknowledgement.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub consequences: Vec<Consequence>,
    pub warnings: Vec<String>,
    pub expires_in_seconds: u64,
}

impl ReviewPlan {
    /// Whether execution is refused until the user acknowledged the plan.
    pub fn needs_acknowledgement(&self) -> bool {
        !self.acknowledge.is_empty() || !self.consequences.is_empty()
    }
}

/// Result of one executed plan.
#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReviewExecution {
    pub mode: DeleteMode,
    pub result: CleanupResult,
    pub cancelled: bool,
    /// Set when the files were processed but the activity was not recorded.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub history_warning: Option<String>,
    /// The activity record, from which items can be put back.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub history_id: Option<String>,
}

/// A suggestion for reaching a number of bytes. Nothing is selected or changed
/// by it.
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct GoalSelection {
    pub candidate_ids: Vec<String>,
    /// Sum of the reclaim estimates of the suggested items.
    pub expected_bytes: u64,
    /// What the suggested items cannot reach, or zero.
    pub missing_bytes: u64,
}

/// What several reviews found together, grouped by whether it can go.
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct CleanupSummary {
    pub groups: Vec<CleanupGroup>,
    /// Reviews that are not kept anymore. Their items are missing here.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub expired: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct CleanupGroup {
    pub verdict: Verdict,
    pub bytes: u64,
    pub items: usize,
    /// Items that could not be measured completely.
    pub incomplete: usize,
    pub parts: Vec<CleanupPart>,
    /// The largest items, in this order. The rest is only counted.
    #[serde(default)]
    pub largest: Vec<CleanupItem>,
}

/// One item of a group, for a list that only names it.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct CleanupItem {
    pub review_id: String,
    pub provider: String,
    pub owner: String,
    pub name: String,
    pub path: PathBuf,
    /// Without what it holds that is an item itself.
    pub bytes: u64,
    /// It could not be measured completely.
    pub partial: bool,
}

/// The share of one review in a group.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct CleanupPart {
    pub review_id: String,
    pub bytes: u64,
    pub items: usize,
}
