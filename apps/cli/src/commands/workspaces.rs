use std::{
    io::{IsTerminal, Write},
    path::PathBuf,
};

use dustfril_core::{
    api::{self, workspaces::PreferenceChange},
    error::DustResult,
    models::{Preferences, ScanProgress, WorkspaceScan, WorkspaceScanRequest},
    operation::CancellationToken,
};

use crate::{
    cli::{WorkspaceCommands, WorkspaceScanArgs},
    format,
};

pub fn execute(command: WorkspaceCommands) -> bool {
    let result = match command {
        WorkspaceCommands::List => api::workspaces::load().map(|preferences| {
            print_preferences(&preferences);
            true
        }),
        WorkspaceCommands::Add { path } => change(PreferenceChange::AddWorkspace { path }),
        WorkspaceCommands::Remove { path } => change(PreferenceChange::RemoveWorkspace { path }),
        WorkspaceCommands::Exclude { path } => change(PreferenceChange::AddExclusion { path }),
        WorkspaceCommands::Include { path } => change(PreferenceChange::RemoveExclusion { path }),
        WorkspaceCommands::Keep { path } => change(PreferenceChange::Keep { path }),
        WorkspaceCommands::Unkeep { path } => change(PreferenceChange::StopKeeping { path }),
        WorkspaceCommands::KeepHistory { days } => change(PreferenceChange::KeepHistory { days }),
        WorkspaceCommands::Scan(args) => scan(args),
    };
    result.unwrap_or_else(|error| {
        eprintln!("{error}");
        false
    })
}

fn change(change: PreferenceChange) -> DustResult<bool> {
    print_preferences(&api::workspaces::apply(change)?);
    Ok(true)
}

fn scan(args: WorkspaceScanArgs) -> DustResult<bool> {
    let preferences = api::workspaces::load()?;
    let roots = if args.paths.is_empty() {
        preferences
            .workspaces
            .iter()
            .map(|workspace| workspace.path.clone())
            .collect()
    } else {
        args.paths
    };
    if roots.is_empty() {
        println!("No saved workspaces. Add one with `dfr workspaces add <folder>`.");
        return Ok(true);
    }

    let request = WorkspaceScanRequest {
        roots,
        exclusions: preferences.exclusions,
        ..WorkspaceScanRequest::default()
    };
    let terminal = std::io::stderr().is_terminal();
    let result = api::workspaces::scan(&request, &CancellationToken::default(), &|progress| {
        if terminal {
            print_progress(&progress);
        }
    });
    if terminal {
        eprint!("\r\x1b[K");
    }
    let result = result?;

    print_scan(&result);
    for root in &result.roots {
        let analysis = result.analysis_within(&root.path);
        if let Err(error) =
            api::history::record_scan(&root.path, &root.scan, analysis.total_size_bytes)
        {
            eprintln!("Failed to record scan history: {error}");
        }
        if let Err(error) = api::workspaces::record_scan(root, &analysis) {
            eprintln!("Failed to save the last scan: {error}");
        }
    }
    Ok(result.skipped.iter().all(|root| root.covered))
}

fn print_progress(progress: &ScanProgress) {
    eprint!(
        "\r\x1b[K{} folders, {} of {} artifacts measured, {}",
        progress.directories,
        progress.artifacts_measured,
        progress.artifacts_found,
        format::format_size(progress.measured_bytes)
    );
    let _ = std::io::stderr().flush();
}

fn print_scan(scan: &WorkspaceScan) {
    let mut artifacts = scan.analysis.artifacts.iter().collect::<Vec<_>>();
    artifacts.sort_by_key(|artifact| std::cmp::Reverse(artifact.size_bytes));
    for artifact in artifacts {
        println!(
            "{:>10}  {}",
            format::format_size(artifact.size_bytes),
            artifact.artifact.path.display()
        );
    }
    println!(
        "\n{} artifact(s), {} in {} workspace(s), {:.1} s",
        scan.analysis.artifacts.len(),
        format::format_size(scan.analysis.total_size_bytes),
        scan.roots.len(),
        scan.elapsed_ms as f64 / 1000.0
    );
    for root in &scan.skipped {
        println!("Skipped {}: {}", root.path.display(), root.reason);
    }
    if scan.is_partial() {
        println!("Some folders were not measured, so the sizes are minimums.");
    }
}

fn print_preferences(preferences: &Preferences) {
    println!("Workspaces");
    for workspace in &preferences.workspaces {
        match &workspace.last_scan {
            Some(scan) => println!(
                "  {}  ({}{} in {} artifact(s) at the last scan)",
                workspace.path.display(),
                format::format_size(scan.logical_bytes),
                if scan.partial { " or more" } else { "" },
                scan.artifacts
            ),
            None => println!("  {}  (never scanned)", workspace.path.display()),
        }
    }
    print_paths("Kept (never cleaned)", &preferences.kept);
    print_paths("Excluded (never scanned)", &preferences.exclusions);
    if let Some(days) = preferences.history_days {
        println!("Activity is kept for {days} day(s)");
    }
}

fn print_paths(title: &str, paths: &[PathBuf]) {
    println!("{title}");
    for path in paths {
        println!("  {}", path.display());
    }
}
