//! Finds caches of development tools and offers them for review.

mod environment;
mod global;
mod projects;
#[cfg(test)]
mod tests;

use std::{
    collections::HashSet,
    fs, io,
    path::{Path, PathBuf},
    sync::{
        Arc,
        atomic::{AtomicUsize, Ordering},
    },
};

use rayon::prelude::*;

use self::environment::Resolved;
pub(crate) use self::environment::{Environment, System};
use crate::{
    error::{DustError, DustResult},
    fs::{WalkOptions, measure_directory_with},
    models::{
        ActionPolicy, CacheProvider, CacheProviderState, CacheScanProgress, CacheScanRequest,
        CandidateCategory, CleanupFailureReason, Confidence, Ecosystem, Evidence, EvidenceKind,
        Review, ScanAccessSummary, ScanResult,
    },
    operation::CancellationToken,
    review::{CandidateDraft, Engine},
    scanner,
    workspace_scan::scannable_roots,
};

/// How a located cache can be cleaned.
#[derive(Debug, Clone)]
enum Action {
    /// DustFril can remove the directory.
    Remove,
    /// The tool's own command or screen is the supported way.
    Native(String),
}

/// One location a provider expects.
#[derive(Debug, Clone)]
struct Cache {
    tool: &'static str,
    owner: String,
    name: String,
    path: PathBuf,
    evidence: Evidence,
    impact: String,
    action: Action,
    category: CandidateCategory,
    shared: bool,
    project: Option<PathBuf>,
    /// Recognises the tool's own layout. A location alone is not proof.
    is_expected: fn(&Path) -> bool,
    tools: &'static [&'static str],
}

impl Cache {
    fn shared(tool: &'static str) -> Self {
        Self {
            tool,
            owner: tool.to_owned(),
            name: String::new(),
            path: PathBuf::new(),
            evidence: Evidence::new(EvidenceKind::DefaultLocation, String::new()),
            impact: String::new(),
            action: Action::Remove,
            category: CandidateCategory::Cache,
            shared: true,
            project: None,
            is_expected: |_| false,
            tools: &[],
        }
    }
}

/// Collects what the providers found and why others found nothing.
#[derive(Default)]
struct Findings {
    caches: Vec<Cache>,
    providers: Vec<CacheProvider>,
    warnings: Vec<String>,
    seen: HashSet<PathBuf>,
    tool: &'static str,
    first_cache: usize,
    looked_at: Vec<PathBuf>,
    problem: Option<String>,
}

impl Findings {
    fn begin(&mut self, tool: &'static str) {
        self.tool = tool;
        self.first_cache = self.caches.len();
        self.looked_at.clear();
        self.problem = None;
    }

    fn finish(&mut self) {
        let found = self.caches.len() - self.first_cache;
        let (state, detail) = match (found, self.problem.take()) {
            (0, Some(problem)) => (CacheProviderState::Unsupported, problem),
            (0, None) => (
                CacheProviderState::NotFound,
                self.looked_at
                    .first()
                    .map(|path| format!("Nothing at {}", path.display()))
                    .unwrap_or_default(),
            ),
            (found, problem) => (
                CacheProviderState::Found,
                problem.unwrap_or_else(|| {
                    format!("{found} location{}", if found == 1 { "" } else { "s" })
                }),
            ),
        };
        self.report(self.tool, state, detail);
    }

    fn report(&mut self, tool: &str, state: CacheProviderState, detail: impl Into<String>) {
        self.providers.push(CacheProvider {
            tool: tool.to_owned(),
            state,
            detail: detail.into(),
        });
    }

    fn resolved(&mut self, resolved: Resolved) -> Option<(PathBuf, Evidence)> {
        resolved.map_err(|reason| self.unresolved(reason)).ok()
    }

    fn unresolved(&mut self, reason: String) {
        self.problem.get_or_insert(reason);
    }

    fn warn(&mut self, warning: String) {
        self.warnings.push(warning);
    }

    fn expect(&mut self, path: PathBuf) {
        self.looked_at.push(path);
    }

    /// Keeps a cache when its directory exists and has the tool's layout.
    fn add(&mut self, cache: Cache) {
        self.looked_at.push(cache.path.clone());
        match fs::symlink_metadata(&cache.path) {
            Ok(metadata) if metadata.file_type().is_symlink() => {
                self.unresolved(format!("{} is a symbolic link", cache.path.display()));
            }
            Ok(metadata) if !metadata.is_dir() => {
                self.unresolved(format!("{} is not a folder", cache.path.display()));
            }
            Ok(_) if !(cache.is_expected)(&cache.path) => {
                // An empty directory is what a cleaned cache looks like.
                if fs::read_dir(&cache.path).is_ok_and(|mut entries| entries.next().is_some()) {
                    self.unresolved(format!(
                        "{} does not look like a {} cache",
                        cache.path.display(),
                        cache.tool
                    ));
                }
            }
            Ok(_) => {
                let identity = fs::canonicalize(&cache.path).unwrap_or_else(|_| cache.path.clone());
                if self.seen.insert(identity) {
                    self.caches.push(cache);
                }
            }
            Err(error) if error.kind() == io::ErrorKind::NotFound => {}
            Err(error) => self.unresolved(format!("{}: {error}", cache.path.display())),
        }
    }
}

/// Locates and measures caches, then registers them for review. Stopping keeps
/// what was measured until then.
pub(crate) fn review(
    engine: &Engine,
    request: &CacheScanRequest,
    cancellation: &CancellationToken,
    on_progress: &(dyn Fn(CacheScanProgress) + Sync),
) -> DustResult<Review> {
    let environment = Environment::current().ok_or_else(|| {
        DustError::Preferences("the home directory could not be determined".to_owned())
    })?;
    review_in(engine, &environment, request, cancellation, on_progress)
}

fn review_in(
    engine: &Engine,
    environment: &Environment,
    request: &CacheScanRequest,
    cancellation: &CancellationToken,
    on_progress: &(dyn Fn(CacheScanProgress) + Sync),
) -> DustResult<Review> {
    let mut findings = Findings::default();
    if request.scope.includes_shared() {
        global::find(environment, &mut findings);
    }
    if request.scope.includes_projects() {
        for project in projects_in(request, cancellation, &mut findings.warnings) {
            projects::find(&project, &mut findings);
            // Problems of a single project are not provider states.
            findings.problem = None;
        }
    }

    let total = findings.caches.len();
    let done = AtomicUsize::new(0);
    let report = |tool: &str| {
        on_progress(CacheScanProgress {
            measured: done.load(Ordering::Relaxed),
            total,
            tool: tool.to_owned(),
        });
    };
    report("");
    let removable = environment.system == System::MacOs;
    let drafts = findings
        .caches
        .into_par_iter()
        .filter_map(|cache| {
            let measurement = measure_directory_with(&cache.path, cancellation, &HashSet::new());
            if measurement.cancelled {
                return None;
            }
            done.fetch_add(1, Ordering::Relaxed);
            report(cache.tool);
            Some(draft(cache, &measurement, removable))
        })
        .collect::<Vec<_>>();
    if cancellation.is_cancelled() {
        findings.warnings.push(
            "The scan was stopped. Only the caches measured until then are shown.".to_owned(),
        );
    }

    let mut review = engine.register(&environment.home, drafts, findings.warnings)?;
    review.providers = findings.providers;
    engine.describe(&review);
    Ok(review)
}

/// Measures the tool cache at exactly `path`, when a provider owns it.
pub(crate) fn at(
    environment: &Environment,
    path: &Path,
    cancellation: &CancellationToken,
) -> Option<CandidateDraft> {
    let mut findings = Findings::default();
    global::find(environment, &mut findings);
    findings
        .caches
        .into_iter()
        .find(|cache| fs::canonicalize(&cache.path).is_ok_and(|cache| cache == path))
        .map(|cache| measured(environment, cache, cancellation))
}

/// Measures the caches that build tools keep inside `projects`.
pub(crate) fn of_projects(
    environment: &Environment,
    projects: &[crate::models::ProjectIdentity],
    cancellation: &CancellationToken,
) -> Vec<CandidateDraft> {
    let mut findings = Findings::default();
    for project in projects {
        projects::find(project, &mut findings);
    }
    findings
        .caches
        .into_iter()
        .map(|cache| measured(environment, cache, cancellation))
        .collect()
}

fn measured(
    environment: &Environment,
    cache: Cache,
    cancellation: &CancellationToken,
) -> CandidateDraft {
    let measurement = measure_directory_with(&cache.path, cancellation, &HashSet::new());
    draft(cache, &measurement, environment.system == System::MacOs)
}

/// Finds the projects of the saved workspaces without measuring anything.
fn projects_in(
    request: &CacheScanRequest,
    cancellation: &CancellationToken,
    warnings: &mut Vec<String>,
) -> Vec<crate::models::ProjectIdentity> {
    let options = WalkOptions {
        excluded: request.exclusions.iter().cloned().collect(),
        cancellation: cancellation.clone(),
        tolerant: true,
    };
    let mut projects = Vec::new();
    for root in &scannable_roots(&request.workspaces, &request.exclusions, warnings) {
        let mut result = ScanResult {
            access_summary: ScanAccessSummary::new(root),
            ..ScanResult::default()
        };
        let walked = scanner::discover(
            root,
            &[
                Ecosystem::Node,
                Ecosystem::Rust,
                Ecosystem::Java,
                Ecosystem::Kotlin,
            ],
            &options,
            &mut result,
            |_| {},
        );
        match walked {
            Ok(()) | Err(DustError::Cancelled) => projects.extend(result.projects),
            Err(error) => warnings.push(format!("{} was not scanned: {error}", root.display())),
        }
    }
    projects
}

fn draft(
    cache: Cache,
    measurement: &crate::fs::DirectoryMeasurement,
    removable: bool,
) -> CandidateDraft {
    let (expected, is_expected) = (cache.path.clone(), cache.is_expected);
    let (action, manual_action) = match cache.action {
        // Cargo's cleanup was already supported everywhere.
        Action::Remove if removable || cache.tool == "Cargo" => {
            (ActionPolicy::TrashOrPermanent, None)
        }
        Action::Remove => (ActionPolicy::ReviewOnly, None),
        Action::Native(action) => (ActionPolicy::ReviewOnly, Some(action)),
    };
    CandidateDraft {
        provider: "developerCaches",
        name: cache.name,
        path: cache.path,
        owner: cache.owner,
        category: cache.category,
        confidence: Confidence::High,
        evidence: vec![cache.evidence],
        impact: cache.impact,
        consequences: Vec::new(),
        shared: cache.shared,
        action,
        manual_action,
        recommended: false,
        footprint: measurement.footprint(),
        last_modified: measurement.latest_modified,
        ownership: Arc::new(move |path| {
            let unchanged = fs::canonicalize(&expected).is_ok_and(|expected| expected == path)
                && is_expected(path);
            unchanged.then_some(()).ok_or_else(|| {
                CleanupFailureReason::Other("it no longer looks like the reviewed cache".to_owned())
            })
        }),
        project: cache.project,
        tools: cache.tools,
        used_by: None,
        record: None,
        judgement: None,
        explanations: Vec::new(),
    }
}
