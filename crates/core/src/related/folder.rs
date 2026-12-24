//! Ordinary folders. DustFril cannot tell what is inside, so the folder is
//! offered alone, without a recommendation, and only outside shared locations.

use std::{
    fs,
    path::{Path, PathBuf},
};

use walkdir::WalkDir;

use super::{Resolved, primary, same_owner};
use crate::{
    caches::{Environment, System},
    error::DustResult,
    models::{ActionPolicy, Evidence, EvidenceKind, TargetKind},
    operation::CancellationToken,
    review::{
        CandidateDraft, Engine,
        git::{self, GitView},
    },
};

/// How deep repositories inside the folder are looked for.
const REPOSITORY_DEPTH: usize = 4;

pub(super) fn resolve(
    engine: &Engine,
    environment: &Environment,
    path: &Path,
    cancellation: &CancellationToken,
) -> DustResult<Resolved> {
    // Checked before anything inside is read or measured.
    if let Some(reason) = engine.location_refusal(path)? {
        return Ok(Resolved::unsupported(format!(
            "DustFril does not remove this folder: {reason}."
        )));
    }
    if environment.system == System::MacOs && is_library_folder(&environment.home, path) {
        return Ok(Resolved::unsupported(
            "macOS and other applications share this folder. Choose the application instead.",
        ));
    }

    let mut draft = primary(
        path,
        "Removes this folder and everything in it. DustFril does not know whether another copy exists.",
        cancellation,
    );
    draft.evidence.extend(
        concerns(path, cancellation)
            .into_iter()
            .map(|concern| Evidence::new(EvidenceKind::GitStatus, concern)),
    );
    if !same_owner(path, &environment.home) {
        draft = CandidateDraft {
            action: ActionPolicy::ReviewOnly,
            manual_action: Some("Finder, because the folder belongs to another user".to_owned()),
            ..draft
        };
    }
    Ok(Resolved {
        kind: TargetKind::OrdinaryDirectory,
        detail: "DustFril does not know what this folder is for. Nothing outside it is listed."
            .to_owned(),
        drafts: vec![draft],
        ..Resolved::default()
    })
}

/// The direct folders of the user's Library, and sandbox containers.
fn is_library_folder(home: &Path, path: &Path) -> bool {
    let library = fs::canonicalize(home)
        .unwrap_or_else(|_| home.to_path_buf())
        .join("Library");
    path.parent() == Some(&library) || path.starts_with(library.join("Containers"))
}

/// Work that Git knows about and that would go with the folder.
fn concerns(path: &Path, cancellation: &CancellationToken) -> Vec<String> {
    let mut concerns = match git::view(path) {
        GitView::Tracked | GitView::Untracked => git::concerns(path),
        GitView::NoRepository | GitView::Ignored | GitView::Unknown => Vec::new(),
    };
    let repositories = repositories(path, cancellation);
    if let Some(first) = repositories.first() {
        concerns.push(format!(
            "It contains {} Git {}, such as {}. Their uncommitted work goes with the folder.",
            repositories.len(),
            if repositories.len() == 1 {
                "repository"
            } else {
                "repositories"
            },
            first.display()
        ));
    }
    concerns
}

fn repositories(path: &Path, cancellation: &CancellationToken) -> Vec<PathBuf> {
    WalkDir::new(path)
        .min_depth(1)
        .max_depth(REPOSITORY_DEPTH)
        .follow_links(false)
        .sort_by_file_name()
        .into_iter()
        .take_while(|_| !cancellation.is_cancelled())
        .flatten()
        .filter(|entry| entry.file_name() == ".git")
        .filter_map(|entry| entry.path().parent().map(Path::to_path_buf))
        .collect()
}
