//! Measures where dependencies take up space. It reads metadata and file sizes
//! only: no package manager is started and nothing is offered for removal.

pub(crate) mod analyzers;
mod crates;
mod node;
#[cfg(test)]
mod tests;

use std::{
    fs,
    path::Path,
    sync::atomic::{AtomicUsize, Ordering},
    time::Instant,
};

use serde_json::Value;

use crate::{
    caches::Environment,
    error::{DustError, DustResult},
    fs::WalkOptions,
    models::{
        CacheScanProgress, CacheScanRequest, DependencyStorage, Ecosystem, GlobalPackages,
        ProjectIdentity, ScanAccessSummary, ScanResult, ScanScope,
    },
    operation::CancellationToken,
    scanner,
    workspace_scan::scannable_roots,
};

const MAX_METADATA_BYTES: u64 = 4 * 1024 * 1024;
/// Entries listed per installation. The rest is summed up.
const MAX_LISTED: usize = 300;

pub(crate) fn scan(
    request: &CacheScanRequest,
    cancellation: &CancellationToken,
    on_progress: &(dyn Fn(CacheScanProgress) + Sync),
) -> DustResult<DependencyStorage> {
    let environment = Environment::current().ok_or_else(|| {
        DustError::Preferences("the home directory could not be determined".to_owned())
    })?;
    Ok(scan_in(&environment, request, cancellation, on_progress))
}

fn scan_in(
    environment: &Environment,
    request: &CacheScanRequest,
    cancellation: &CancellationToken,
    on_progress: &(dyn Fn(CacheScanProgress) + Sync),
) -> DependencyStorage {
    let started = Instant::now();
    let mut storage = DependencyStorage::default();
    let mut projects = Vec::new();
    let roots = scannable_roots(
        &request.workspaces,
        &request.exclusions,
        &mut storage.warnings,
    );
    let mut complete = storage.warnings.is_empty();
    // Shared crates are compared with the lockfiles of the Rust projects.
    let ecosystems: &[Ecosystem] = match request.scope {
        ScanScope::All => &[Ecosystem::Node, Ecosystem::Rust],
        ScanScope::Shared => &[Ecosystem::Rust],
        ScanScope::Projects => &[Ecosystem::Node],
    };
    for root in &roots {
        let mut result = ScanResult {
            access_summary: ScanAccessSummary::new(root),
            ..ScanResult::default()
        };
        let options = WalkOptions {
            excluded: request.exclusions.iter().cloned().collect(),
            cancellation: cancellation.clone(),
            tolerant: true,
        };
        let walked = scanner::discover(root, ecosystems, &options, &mut result, |_| {});
        complete &= walked.is_ok() && !result.access_summary.is_incomplete();
        match walked {
            Ok(()) | Err(DustError::Cancelled) => projects.extend(result.projects),
            Err(error) => storage
                .warnings
                .push(format!("{} was not scanned: {error}", root.display())),
        }
    }
    projects.sort_by(|left, right| left.root.cmp(&right.root));
    projects.dedup_by(|left, right| left.root == right.root && left.ecosystem == right.ecosystem);
    let of = |ecosystem: Ecosystem| {
        projects
            .iter()
            .filter(|project| project.ecosystem == ecosystem)
            .cloned()
            .collect::<Vec<ProjectIdentity>>()
    };

    let progress = Progress {
        measured: AtomicUsize::new(0),
        total: AtomicUsize::new(0),
        report: on_progress,
    };
    storage.installations = node::installations(&of(Ecosystem::Node), cancellation, &progress);
    if request.scope.includes_shared() {
        storage.crates = crates::sources(
            environment,
            &of(Ecosystem::Rust),
            complete,
            cancellation,
            &mut storage.warnings,
        );
        storage.globals = globals(environment, cancellation, &progress);
    }
    storage.cancelled = cancellation.is_cancelled();
    storage.elapsed_ms = u64::try_from(started.elapsed().as_millis()).unwrap_or(u64::MAX);
    storage
}

struct Progress<'a> {
    measured: AtomicUsize,
    total: AtomicUsize,
    report: &'a (dyn Fn(CacheScanProgress) + Sync),
}

impl Progress<'_> {
    fn expect(&self, packages: usize) {
        self.total.fetch_add(packages, Ordering::Relaxed);
    }

    /// Reports every 25th package, which keeps updates cheap.
    fn advance(&self, tool: &str) {
        let measured = self.measured.fetch_add(1, Ordering::Relaxed) + 1;
        let total = self.total.load(Ordering::Relaxed);
        if measured.is_multiple_of(25) || measured == total {
            (self.report)(CacheScanProgress {
                measured,
                total,
                tool: tool.to_owned(),
            });
        }
    }
}

/// Global packages of npm and Bun. npm keeps them next to the `npm` in PATH.
fn globals(
    environment: &Environment,
    cancellation: &CancellationToken,
    progress: &Progress<'_>,
) -> Vec<GlobalPackages> {
    let mut locations = Vec::new();
    if let Some(prefix) = environment
        .search_path()
        .into_iter()
        .filter(|directory| directory.join("npm").exists())
        .find_map(|directory| directory.parent().map(Path::to_path_buf))
    {
        locations.push((
            "npm",
            prefix.join("lib/node_modules"),
            "npm uninstall --global <name>",
        ));
    }
    locations.push((
        "Bun",
        environment
            .variable("BUN_INSTALL")
            .unwrap_or_else(|| environment.home.join(".bun"))
            .join("install/global/node_modules"),
        "bun remove --global <name>",
    ));

    locations
        .into_iter()
        .filter(|(_, path, _)| path.is_dir())
        .map(|(manager, path, remove_command)| GlobalPackages {
            manager: manager.to_owned(),
            packages: node::top_level(&path, cancellation, progress),
            path,
            remove_command: remove_command.to_owned(),
        })
        .filter(|globals| !globals.packages.is_empty())
        .collect()
}

/// Reads one small JSON file. Package code is never evaluated.
fn read_json(path: &Path) -> Option<Value> {
    let metadata = fs::metadata(path).ok()?;
    if !metadata.is_file() || metadata.len() > MAX_METADATA_BYTES {
        return None;
    }
    serde_json::from_slice(&fs::read(path).ok()?).ok()
}

/// The host of a package source. Everything else may name private projects or
/// carry credentials.
fn source_host(source: &str) -> Option<String> {
    let url = source
        .split_once('+')
        .filter(|(kind, _)| ["registry", "sparse", "git"].contains(kind))
        .map_or(source, |(_, url)| url);
    let host = url::Url::parse(url).ok()?.host_str()?.to_owned();
    Some(if url.contains("github.com/rust-lang/crates.io-index") {
        "crates.io".to_owned()
    } else {
        host
    })
}
