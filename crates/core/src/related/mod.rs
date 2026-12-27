//! Resolves what belongs to one item the user picked.
//!
//! Every rule looks at a fixed set of locations and needs evidence stronger
//! than a similar name. Something that is missed can be reviewed by hand;
//! something offered by mistake could be deleted.

pub(crate) mod application;
mod folder;
pub(crate) mod installed;
mod sidecar;
mod state;
#[cfg(test)]
mod tests;
pub(crate) mod website;

use std::{
    collections::HashSet,
    fs, io,
    path::{Path, PathBuf},
    sync::Arc,
};

use crate::{
    caches::{self, Environment},
    error::{DustError, DustResult},
    fs::measure_directory_with,
    models::{
        ActionPolicy, CandidateCategory, CleanupFailureReason, Confidence, Evidence, EvidenceKind,
        RelatedTarget, Review, ScanAccessSummary, TargetKind, WorkspaceScanRequest,
    },
    operation::CancellationToken,
    review::{self, CandidateDraft, Engine},
    scanner::DETECTORS,
    workspace_scan,
};

use self::state::StateFiles;

/// Classifies the target, collects its related items, and registers them.
pub(crate) fn review(
    engine: &Engine,
    target: &Path,
    exclusions: &[PathBuf],
    cancellation: &CancellationToken,
) -> DustResult<Review> {
    let environment = Environment::current().ok_or_else(|| {
        DustError::Preferences("the home directory could not be determined".to_owned())
    })?;
    review_in(
        engine,
        &environment,
        &StateFiles::current()?,
        target,
        exclusions,
        cancellation,
    )
}

fn review_in(
    engine: &Engine,
    environment: &Environment,
    state: &StateFiles,
    target: &Path,
    exclusions: &[PathBuf],
    cancellation: &CancellationToken,
) -> DustResult<Review> {
    // The link itself was picked, so what it points to is not the target.
    let metadata = fs::symlink_metadata(target)?;
    let path = if metadata.is_symlink() {
        target.to_path_buf()
    } else {
        fs::canonicalize(target)?
    };

    let mut warnings = Vec::new();
    let resolved = if metadata.is_symlink() {
        Resolved::unsupported("It is a symbolic link. Choose the item it points to.")
    } else if metadata.is_file() {
        sidecar::resolve(&path, cancellation)
    } else if !metadata.is_dir() {
        Resolved::unsupported("It is neither a file nor a folder.")
    } else if environment.home.starts_with(&path) {
        Resolved::unsupported("It contains your home folder.")
    } else if let Some(cache) = caches::at(environment, &path, cancellation) {
        Resolved {
            kind: TargetKind::DeveloperCache,
            detail: "Only this cache is listed. It is shared by every project.".to_owned(),
            drafts: vec![cache],
            ..Resolved::default()
        }
    } else if path
        .extension()
        .is_some_and(|extension| extension.eq_ignore_ascii_case("app"))
    {
        application::resolve(environment, &path, cancellation)
    } else if is_project(&path) {
        project(
            environment,
            state,
            &path,
            exclusions,
            cancellation,
            &mut warnings,
        )?
    } else {
        folder::resolve(engine, environment, &path, cancellation)?
    };
    if cancellation.is_cancelled() {
        return Err(DustError::Cancelled);
    }

    let has_primary = !resolved.drafts.is_empty();
    let mut review = engine.register(&path, merge(resolved.drafts), warnings)?;
    review.target = Some(RelatedTarget {
        kind: resolved.kind,
        name: resolved.name.unwrap_or_else(|| file_name(&path)),
        path,
        detail: resolved.detail,
        candidate_id: has_primary.then(|| review.candidates[0].id.clone()),
        bundle_identifier: resolved.bundle_identifier,
        version: resolved.version,
        website: resolved.website,
        store_page: resolved.store_page,
    });
    engine.describe(&review);
    Ok(review)
}

/// What a rule found. The first draft stands for the target itself.
struct Resolved {
    kind: TargetKind,
    detail: String,
    name: Option<String>,
    bundle_identifier: Option<String>,
    version: Option<String>,
    website: Option<String>,
    store_page: Option<String>,
    drafts: Vec<CandidateDraft>,
}

impl Default for Resolved {
    fn default() -> Self {
        Self {
            kind: TargetKind::Unsupported,
            detail: String::new(),
            name: None,
            bundle_identifier: None,
            version: None,
            website: None,
            store_page: None,
            drafts: Vec::new(),
        }
    }
}

impl Resolved {
    fn unsupported(detail: impl Into<String>) -> Self {
        Self {
            detail: detail.into(),
            ..Self::default()
        }
    }
}

fn is_project(path: &Path) -> bool {
    let mut summary = ScanAccessSummary::default();
    path.join(".git").exists()
        || DETECTORS
            .iter()
            .any(|detector| detector.matches_with_summary(path, &mut summary))
}

/// The project, its generated files and tool caches, and DustFril's own state
/// about exactly this folder.
fn project(
    environment: &Environment,
    state: &StateFiles,
    path: &Path,
    exclusions: &[PathBuf],
    cancellation: &CancellationToken,
    warnings: &mut Vec<String>,
) -> DustResult<Resolved> {
    let scan = workspace_scan::scan(
        &WorkspaceScanRequest {
            roots: vec![path.to_path_buf()],
            exclusions: exclusions.to_vec(),
            ..WorkspaceScanRequest::default()
        },
        cancellation,
        &|_| {},
    )?;
    if scan.is_partial() {
        warnings.push("Some folders could not be read, so this list may be incomplete.".to_owned());
    }

    let mut drafts = vec![CandidateDraft {
        project: Some(path.to_path_buf()),
        evidence: std::iter::once(picked())
            .chain(
                review::git::concerns(path)
                    .into_iter()
                    .map(|concern| Evidence::new(EvidenceKind::GitStatus, concern)),
            )
            .collect(),
        ..primary(
            path,
            "Removes the whole project, including source files that may exist nowhere else.",
            cancellation,
        )
    }];
    drafts.extend(review::providers::artifacts(&scan.analysis));
    let projects = scan
        .roots
        .iter()
        .flat_map(|root| root.scan.projects.iter().cloned())
        .collect::<Vec<_>>();
    drafts.extend(caches::of_projects(environment, &projects, cancellation));
    drafts.extend(state.drafts(path, warnings));

    Ok(Resolved {
        kind: TargetKind::ProjectDirectory,
        detail: "Caches that other projects share are not listed. They are on the Caches tab."
            .to_owned(),
        drafts,
        ..Resolved::default()
    })
}

fn picked() -> Evidence {
    Evidence::new(EvidenceKind::UserSelection, "You picked this item")
}

/// The target itself. It is never preselected.
fn primary(path: &Path, impact: &str, cancellation: &CancellationToken) -> CandidateDraft {
    let measurement = measure_directory_with(path, cancellation, &HashSet::new());
    CandidateDraft {
        provider: "userSelection",
        name: file_name(path),
        path: path.to_path_buf(),
        owner: file_name(path),
        category: CandidateCategory::Primary,
        confidence: Confidence::High,
        evidence: vec![picked()],
        impact: impact.to_owned(),
        consequences: Vec::new(),
        shared: false,
        action: ActionPolicy::TrashOrPermanent,
        manual_action: None,
        recommended: false,
        footprint: measurement.footprint(),
        last_modified: measurement.latest_modified,
        ownership: Arc::new(|_| Ok(())),
        project: None,
        tools: &[],
        used_by: None,
        record: None,
        judgement: None,
        explanations: Vec::new(),
    }
}

/// Keeps one candidate per location, with the evidence of every rule that
/// found it. The first rule decides what it is.
fn merge(drafts: Vec<CandidateDraft>) -> Vec<CandidateDraft> {
    let mut merged = Vec::<CandidateDraft>::with_capacity(drafts.len());
    for draft in drafts {
        match merged.iter_mut().find(|known| known.path == draft.path) {
            Some(known) => {
                for evidence in draft.evidence {
                    if !known.evidence.contains(&evidence) {
                        known.evidence.push(evidence);
                    }
                }
                for consequence in draft.consequences {
                    if !known.consequences.contains(&consequence) {
                        known.consequences.push(consequence);
                    }
                }
                known.shared |= draft.shared;
                known.recommended &= draft.recommended;
            }
            None => merged.push(draft),
        }
    }
    merged
}

fn file_name(path: &Path) -> String {
    path.file_name()
        .unwrap_or(path.as_os_str())
        .to_string_lossy()
        .into_owned()
}

fn changed(reason: &str) -> CleanupFailureReason {
    CleanupFailureReason::Other(reason.to_owned())
}

/// Whether an entry exists, without following a link.
pub(crate) fn exists(path: &Path) -> bool {
    !matches!(fs::symlink_metadata(path), Err(error) if error.kind() == io::ErrorKind::NotFound)
}

/// Whether the item belongs to the owner of the home folder.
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
