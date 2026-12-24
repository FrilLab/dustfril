use dustfril_core::{
    api,
    error::{DustError, DustResult},
    models::{ActionPolicy, Confidence, DeleteMode, Review, ReviewCandidate, TargetKind},
    operation::CancellationToken,
};

use crate::{cli::RelatedArgs, commands::clean, format};

pub fn execute(args: &RelatedArgs) -> bool {
    match run(args) {
        Ok(succeeded) => succeeded,
        Err(error) => {
            eprintln!("{error}");
            false
        }
    }
}

fn run(args: &RelatedArgs) -> DustResult<bool> {
    let exclusions = api::workspaces::load()?.exclusions;
    let review =
        api::review::review_related(&args.target, &exclusions, &CancellationToken::default())?;
    if args.clean.is_empty() {
        print_review(&review);
        return Ok(true);
    }

    let selected = args
        .clean
        .iter()
        .map(|number| {
            number
                .checked_sub(1)
                .and_then(|index| review.candidates.get(index))
                .map(|candidate| candidate.id.clone())
                .ok_or_else(|| {
                    DustError::InvalidCleanupSelection(format!("{number} is not in the list"))
                })
        })
        .collect::<DustResult<Vec<_>>>()?;
    let mode = if args.permanent {
        DeleteMode::Permanent
    } else {
        DeleteMode::Trash
    };
    let plan = api::review::prepare(&review.id, &selected, mode)?;
    Ok(if args.dry_run {
        clean::preview(&plan)
    } else {
        clean::confirm_and_execute(&plan)
    })
}

fn print_review(review: &Review) {
    if let Some(target) = &review.target {
        let kind = match target.kind {
            TargetKind::ProjectDirectory => "Project",
            TargetKind::OrdinaryFile => "File",
            TargetKind::OrdinaryDirectory => "Folder",
            TargetKind::DeveloperCache => "Developer cache",
            TargetKind::Application => "Application",
            TargetKind::Unsupported => "Not supported",
        };
        println!("{kind}: {}  {}", target.name, target.path.display());
        if let Some(identifier) = &target.bundle_identifier {
            println!(
                "{identifier} {}",
                target.version.as_deref().unwrap_or_default()
            );
        }
        println!("{}", target.detail);
    }
    for warning in &review.warnings {
        println!("{warning}");
    }
    for (index, candidate) in review.candidates.iter().enumerate() {
        print_candidate(index + 1, candidate);
    }
}

fn print_candidate(number: usize, candidate: &ReviewCandidate) {
    let size = if candidate.footprint.partial && candidate.footprint.logical_bytes == 0 {
        "unknown".to_owned()
    } else {
        format::format_size(candidate.footprint.logical_bytes)
    };
    println!(
        "\n{number:>3}. {size:>10}  {}{}",
        candidate.name,
        if candidate.selected_by_default {
            "  (recommended)"
        } else {
            ""
        }
    );
    println!("     {}", candidate.path.display());
    println!("     {}", candidate.impact);
    for consequence in &candidate.consequences {
        println!("     ! {}", clean::describe(*consequence));
    }
    let confidence = match candidate.confidence {
        Confidence::High => "high",
        Confidence::Medium => "medium",
        Confidence::Low => "low",
    };
    println!("     Evidence ({confidence} confidence):");
    for evidence in &candidate.evidence {
        println!("       - {}", evidence.detail);
    }
    if let Some(action) = &candidate.manual_action {
        println!("     Review only. Use {action}");
    } else if candidate.action == ActionPolicy::ReviewOnly {
        println!("     Review only");
    } else if let Some(reason) = &candidate.blocked {
        println!("     Protected: {reason}");
    }
}
