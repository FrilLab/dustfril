use std::io::{self, Write};

use dustfril_core::{
    api,
    error::{DustError, DustResult},
    models::{
        CleanupItemStatus, CleanupResult, Consequence, DeleteMode, ReviewCandidate, ReviewPlan,
        UseState,
    },
    operation::CancellationToken,
};

use crate::{
    cli::{CleanArgs, SelectionArgs},
    format, history,
    shared::path::{resolve_path, validate_path},
};

pub fn dry_run(args: &CleanArgs) -> bool {
    match prepare(args, mode(args)) {
        Ok(Some(plan)) => preview(&plan),
        Ok(None) => {
            println!("No cleanup candidates found.");
            true
        }
        Err(error) => {
            eprintln!("Cleanup preview failed: {error}");
            false
        }
    }
}

pub fn execute(args: &CleanArgs) -> bool {
    let mode = mode(args);
    let plan = match prepare(args, mode) {
        Ok(Some(plan)) => plan,
        Ok(None) => {
            println!("No cleanup candidates found.");
            return true;
        }
        Err(error) => {
            if let Err(history_error) = history::record_cleanup_failure(mode, &error.to_string()) {
                eprintln!("Failed to record cleanup failure history: {history_error}");
            }
            eprintln!("Cleanup preparation failed: {error}");
            return false;
        }
    };

    confirm_and_execute(&plan)
}

/// Cleans the items with the chosen numbers of a list that starts at one.
pub fn by_number(
    review_id: &str,
    listed: &[&ReviewCandidate],
    selection: &SelectionArgs,
) -> DustResult<bool> {
    let selected = selection
        .clean
        .iter()
        .map(|number| {
            number
                .checked_sub(1)
                .and_then(|index| listed.get(index))
                .map(|candidate| candidate.id.clone())
                .ok_or_else(|| {
                    DustError::InvalidCleanupSelection(format!("{number} is not in the list"))
                })
        })
        .collect::<DustResult<Vec<_>>>()?;
    let mode = if selection.permanent {
        DeleteMode::Permanent
    } else {
        DeleteMode::Trash
    };
    let plan = api::review::prepare(review_id, &selected, mode)?;
    Ok(if selection.dry_run {
        preview(&plan)
    } else {
        confirm_and_execute(&plan)
    })
}

/// Shows a plan without executing it.
pub fn preview(plan: &ReviewPlan) -> bool {
    print_plan(plan);
    println!("No files were deleted.");
    true
}

/// Shows a plan, asks for confirmation, and executes it once.
pub fn confirm_and_execute(plan: &ReviewPlan) -> bool {
    print_plan(plan);
    if plan.items.iter().all(|item| item.refused.is_some()) {
        println!("Nothing can be cleaned right now.");
        return false;
    }

    match confirm_cleanup(plan.needs_acknowledgement()) {
        Ok(true) => {}
        Ok(false) => {
            println!("Cleanup cancelled.");
            return true;
        }
        Err(error) => {
            eprintln!("Could not read cleanup confirmation: {error}");
            return false;
        }
    }

    let execution =
        match api::review::execute(&plan.token, true, &CancellationToken::default(), &|_| {}) {
            Ok(execution) => execution,
            Err(error) => {
                eprintln!("Cleanup failed: {error}");
                return false;
            }
        };
    if let Some(warning) = &execution.history_warning {
        eprintln!("{warning}");
    }
    print_cleanup_result(&execution.result);

    cleanup_succeeded(&execution.result)
}

fn mode(args: &CleanArgs) -> DeleteMode {
    if args.permanent {
        DeleteMode::Permanent
    } else {
        DeleteMode::default()
    }
}

/// Reviews the workspace and plans its default selection. Returns `None` when
/// nothing is recommended.
fn prepare(args: &CleanArgs, mode: DeleteMode) -> Result<Option<ReviewPlan>, DustError> {
    let path = resolve_path(&args.path_args.path)?;

    if !validate_path(&path) {
        return Err(DustError::InvalidPath(path));
    }

    let (_, analysis) = api::workspaces::scan_folder(&path, &args.ecosystems())?;
    let review = api::review::review_artifacts(&path, &analysis)?;
    let selected = if let Some(goal) = args.free {
        let suggestion = api::review::suggest_for_goal(&review.id, goal)?;
        if suggestion.missing_bytes > 0 {
            println!(
                "The goal of {} cannot be reached. Recommended items free about {}.",
                format::format_size(goal),
                format::format_size(suggestion.expected_bytes)
            );
        }
        suggestion.candidate_ids
    } else {
        review
            .candidates
            .iter()
            .filter(|candidate| candidate.selected_by_default)
            .map(|candidate| candidate.id.clone())
            .collect::<Vec<_>>()
    };
    for candidate in &review.candidates {
        if let Some(reason) = held_back(candidate) {
            println!("Not selected: {} ({reason})", candidate.path.display());
        }
    }
    if selected.is_empty() {
        return Ok(None);
    }

    api::review::prepare(&review.id, &selected, mode).map(Some)
}

/// Why an item stays out of the selection for a reason other than its age.
fn held_back(candidate: &ReviewCandidate) -> Option<&str> {
    match &candidate.blocked {
        Some(reason) => Some(reason),
        None if candidate.footprint.partial => Some("some of it could not be read"),
        None => None,
    }
}

fn cleanup_succeeded(result: &CleanupResult) -> bool {
    result.failed_paths.is_empty()
}

/// Items that a tool cannot recreate need more than a single key press.
fn confirm_cleanup(irreplaceable: bool) -> io::Result<bool> {
    if irreplaceable {
        print!("The plan includes items that need your attention. Type \"remove\" to continue: ");
    } else {
        print!("Continue? (y/N): ");
    }
    io::stdout().flush()?;

    let mut input = String::new();

    io::stdin().read_line(&mut input)?;

    Ok(match input.trim() {
        "remove" => irreplaceable,
        "y" | "Y" => !irreplaceable,
        _ => false,
    })
}

/// What the user notices after the item is gone.
pub fn describe(consequence: Consequence) -> &'static str {
    match consequence {
        Consequence::SignsOut => {
            "You may have to sign in again. Have your password and two-step verification ready."
        }
        Consequence::LosesContent => {
            "Content saved only here is gone. Back up what you need first."
        }
        Consequence::ResetsSettings => "The application starts with its default settings again.",
        Consequence::StopsBackgroundWork => {
            "What the application does at login and in the background no longer runs."
        }
    }
}

fn print_plan(plan: &ReviewPlan) {
    println!("Cleanup Preview\n");

    for item in &plan.items {
        let candidate = &item.candidate;
        println!("[{}] {}", candidate.owner, candidate.name);
        println!("  Path:   {}", candidate.path.display());
        println!(
            "  Size:   {}",
            format::format_size(candidate.footprint.logical_bytes)
        );
        println!("  Impact: {}", candidate.impact);
        for consequence in &candidate.consequences {
            println!("  ! {}", describe(*consequence));
        }
        if let Some(reason) = &item.refused {
            println!("  Skipped: {reason}");
        } else if let UseState::Unknown(reason) = &item.use_state {
            println!("  Use:    could not be checked ({reason})");
        }
        println!();
    }

    println!("Total Selected Size");
    println!("  {}", format::format_size(plan.selected_bytes));
    println!("Expected To Free");
    println!(
        "  {}\n",
        plan.reclaimable_bytes
            .map_or_else(|| "Unknown".to_owned(), format::format_size)
    );
    for warning in &plan.warnings {
        println!("Note: {warning}");
    }
    if !plan.warnings.is_empty() {
        println!();
    }
}

fn print_cleanup_result(result: &CleanupResult) {
    println!("Cleanup completed.");
    println!("Deleted: {}", result.deleted_paths.len());
    println!("Failed: {}", result.failed_paths.len());
    if result.trashed_size_bytes > 0 {
        println!(
            "Moved to Trash: {} (disk space is released after you empty the Trash)",
            format::format_size(result.trashed_size_bytes)
        );
    } else {
        println!(
            "Permanently deleted: {}",
            format::format_size(result.freed_size_bytes)
        );
    }
    for volume in &result.volumes {
        println!(
            "Available on this volume: {} before, {} after",
            format::format_size(volume.available_before_bytes),
            format::format_size(volume.available_after_bytes)
        );
    }

    if !result.deleted_paths.is_empty() {
        println!("\nDeleted");

        for path in &result.deleted_paths {
            println!("  {}", path.display());
        }
    }

    if !result.failed_paths.is_empty() {
        println!("\nFailed");

        for item in result.items.iter().filter(|item| !item.status.succeeded()) {
            println!(
                "  {} ({}: {})",
                item.path.display(),
                status_label(item.status),
                item.reason.as_deref().unwrap_or("no reason reported")
            );
        }
    }
}

fn status_label(status: CleanupItemStatus) -> &'static str {
    match status {
        CleanupItemStatus::MovedToTrash => "moved to Trash",
        CleanupItemStatus::Removed => "deleted",
        CleanupItemStatus::PartiallyRemoved => "partly deleted",
        CleanupItemStatus::CoveredByParent => "included in its parent",
        CleanupItemStatus::Missing => "missing",
        CleanupItemStatus::Changed => "changed since the review",
        CleanupItemStatus::Blocked => "blocked",
        CleanupItemStatus::Cancelled => "cancelled",
        CleanupItemStatus::Failed => "failed",
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use dustfril_core::models::{CleanupFailure, CleanupFailureReason};

    #[test]
    fn incomplete_cleanup_is_reported_as_a_command_failure() {
        let result = CleanupResult {
            failed_paths: vec![CleanupFailure {
                path: "target".into(),
                reason: CleanupFailureReason::PermissionDenied,
            }],
            ..CleanupResult::default()
        };

        assert!(!cleanup_succeeded(&result));
    }

    #[test]
    fn complete_cleanup_is_reported_as_a_command_success() {
        assert!(cleanup_succeeded(&CleanupResult::default()));
    }
}
