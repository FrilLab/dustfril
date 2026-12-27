use std::io::IsTerminal;

use dustfril_core::{
    api,
    error::DustResult,
    models::{ActionPolicy, CacheProviderState, CacheScanRequest, DeleteMode, Review},
    operation::CancellationToken,
};

use crate::{
    cli::{CacheCleanArgs, CacheCommands, ExportArgs},
    commands::clean,
    format,
};

pub fn execute(command: CacheCommands) -> bool {
    match command {
        CacheCommands::List(export) => match list(&export) {
            Ok(()) => true,
            Err(error) => {
                eprintln!("{error}");
                false
            }
        },
        CacheCommands::Clean(args) => clean_selected(&args),
    }
}

fn list(export: &ExportArgs) -> DustResult<()> {
    let review = review()?;
    print_review(&review);
    match &export.json {
        Some(file) => api::export::write_json(file, &review, export.include_paths),
        None => Ok(()),
    }
}

fn review() -> DustResult<Review> {
    let preferences = api::workspaces::load()?;
    let request = CacheScanRequest {
        workspaces: preferences
            .workspaces
            .into_iter()
            .map(|workspace| workspace.path)
            .collect(),
        exclusions: preferences.exclusions,
        ..CacheScanRequest::default()
    };
    let terminal = std::io::stderr().is_terminal();
    let review =
        api::review::review_developer_caches(&request, &CancellationToken::default(), &|step| {
            if terminal {
                eprint!(
                    "\r\x1b[KMeasured {} of {} caches",
                    step.measured, step.total
                );
            }
        });
    if terminal {
        eprint!("\r\x1b[K");
    }
    review
}

fn clean_selected(args: &CacheCleanArgs) -> bool {
    let mode = if args.permanent {
        DeleteMode::Permanent
    } else {
        DeleteMode::Trash
    };
    let plan = review().and_then(|review| {
        let mut selected = Vec::new();
        for path in &args.paths {
            let candidate = review
                .candidates
                .iter()
                .find(|candidate| candidate.path == *path)
                .ok_or_else(|| {
                    dustfril_core::error::DustError::InvalidCleanupSelection(format!(
                        "{} is not a listed cache",
                        path.display()
                    ))
                })?;
            selected.push(candidate.id.clone());
        }
        api::review::prepare(&review.id, &selected, mode)
    });
    match plan {
        Ok(plan) if args.dry_run => clean::preview(&plan),
        Ok(plan) => clean::confirm_and_execute(&plan),
        Err(error) => {
            eprintln!("Cleanup preparation failed: {error}");
            false
        }
    }
}

fn print_review(review: &Review) {
    let mut candidates = review.candidates.iter().collect::<Vec<_>>();
    candidates.sort_by_key(|candidate| std::cmp::Reverse(candidate.footprint.logical_bytes));
    for candidate in candidates {
        println!(
            "{:>10}  {} · {}",
            format::format_size(candidate.footprint.logical_bytes),
            candidate.owner,
            candidate.name
        );
        println!("            {}", candidate.path.display());
        if let Some(action) = &candidate.manual_action {
            println!("            Review only. Use: {action}");
        } else if candidate.action == ActionPolicy::ReviewOnly {
            println!("            Review only on this operating system");
        } else if let Some(reason) = &candidate.blocked {
            println!("            Protected: {reason}");
        }
    }
    for provider in &review.providers {
        match provider.state {
            CacheProviderState::Found => {}
            CacheProviderState::NotFound => {
                println!(" not found  {}: {}", provider.tool, provider.detail);
            }
            CacheProviderState::Unsupported => {
                println!("   unknown  {}: {}", provider.tool, provider.detail);
            }
        }
    }
    for warning in &review.warnings {
        println!("{warning}");
    }
}
