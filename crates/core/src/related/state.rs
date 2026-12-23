//! State DustFril saved about one exact workspace path.

use std::{
    fs,
    path::{Path, PathBuf},
    sync::Arc,
};

use serde::Serialize;

use super::primary;
use crate::{
    artifact_snapshot::{self, ArtifactSnapshotStore},
    dependency_baseline::{self, DependencyBaselineStore},
    error::DustResult,
    models::{CandidateCategory, Evidence, EvidenceKind, StorageFootprint},
    operation::CancellationToken,
    review::{CandidateDraft, StateRecord},
};

pub(super) struct StateFiles {
    pub baselines: PathBuf,
    pub snapshots: PathBuf,
}

impl StateFiles {
    pub(super) fn current() -> DustResult<Self> {
        Ok(Self {
            baselines: dependency_baseline::default_state_path()?,
            snapshots: artifact_snapshot::default_state_path()?,
        })
    }

    /// Activity History is a record of past cleanups and is never offered.
    pub(super) fn drafts(
        &self,
        workspace: &Path,
        warnings: &mut Vec<String>,
    ) -> Vec<CandidateDraft> {
        let id = workspace.display().to_string();
        let mut drafts = Vec::new();

        let baselines = DependencyBaselineStore::new(&self.baselines);
        match baselines.load() {
            Ok(mut state) => {
                if let Some(baseline) = state.projects.remove(&id) {
                    drafts.push(record(
                        &self.baselines,
                        workspace,
                        "Dependency baseline",
                        "The next dependency comparison starts from a new baseline.",
                        &baseline.clone(),
                        move || baselines.forget(&baseline),
                    ));
                }
            }
            Err(error) => warnings.push(format!("Dependency baselines were not read: {error}")),
        }

        let snapshots = ArtifactSnapshotStore::new(&self.snapshots);
        match snapshots.load_workspace(workspace) {
            Ok(saved) if !saved.is_empty() => drafts.push(record(
                &self.snapshots,
                workspace,
                "Artifact snapshots",
                "The artifact history of this project starts again.",
                &saved.clone(),
                move || snapshots.forget(&id, &saved),
            )),
            Ok(_) => {}
            Err(error) => warnings.push(format!("Artifact snapshots were not read: {error}")),
        }
        drafts
    }
}

fn record(
    file: &Path,
    workspace: &Path,
    name: &str,
    impact: &str,
    value: &impl Serialize,
    forget: impl Fn() -> DustResult<bool> + Send + Sync + 'static,
) -> CandidateDraft {
    let bytes = serde_json::to_vec(value).map_or(0, |json| json.len() as u64);
    CandidateDraft {
        provider: "dustFrilState",
        name: name.to_owned(),
        // Shown to the user. The state file holds other workspaces as well.
        path: PathBuf::from(format!(
            "{} (entry for {})",
            file.display(),
            workspace.display()
        )),
        owner: "DustFril".to_owned(),
        category: CandidateCategory::DustFrilState,
        evidence: vec![Evidence::new(
            EvidenceKind::WorkspaceIdentityMatch,
            format!("Saved for exactly {}", workspace.display()),
        )],
        footprint: StorageFootprint {
            logical_bytes: bytes,
            // The state file stays, so no block is known to become free.
            allocated_bytes: Some(0),
            ..StorageFootprint::default()
        },
        last_modified: fs::metadata(file)
            .and_then(|metadata| metadata.modified())
            .ok(),
        record: Some(StateRecord {
            forget: Arc::new(forget),
        }),
        ..primary(
            Path::new(""),
            &format!("{impact} This is deleted at once and does not go to the Trash."),
            &CancellationToken::default(),
        )
    }
}
