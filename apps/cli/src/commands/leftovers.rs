use std::io::IsTerminal;

use dustfril_core::{
    api,
    error::DustResult,
    models::{LeftoverKind, LeftoverReview, ReviewCandidate, Verdict},
    operation::CancellationToken,
};

use crate::{cli::LeftoverArgs, commands::clean, format::format_size};

const GROUPS: [(Verdict, &str); 4] = [
    (Verdict::Safe, "Safe to remove"),
    (Verdict::CheckFirst, "Check first"),
    (Verdict::Unknown, "Unknown"),
    (Verdict::Keep, "Keep"),
];

pub fn execute(args: &LeftoverArgs) -> bool {
    match run(args) {
        Ok(succeeded) => succeeded,
        Err(error) => {
            eprintln!("{error}");
            false
        }
    }
}

fn run(args: &LeftoverArgs) -> DustResult<bool> {
    let terminal = std::io::stderr().is_terminal();
    let result = api::leftovers::review(&CancellationToken::default(), &|step| {
        if terminal {
            eprint!("\r\x1b[KChecked {} of {} items", step.measured, step.total);
        }
    });
    if terminal {
        eprint!("\r\x1b[K");
    }
    let result = result?;
    let listed = in_order(&result.review.candidates);
    if !args.selection.clean.is_empty() {
        return clean::by_number(&result.review.id, &listed, &args.selection);
    }
    print_review(&result, &listed);
    if let Some(file) = &args.export.json {
        api::export::write_json(file, &result, args.export.include_paths)?;
    }
    Ok(true)
}

/// The order of the list, which the numbers follow.
fn in_order(candidates: &[ReviewCandidate]) -> Vec<&ReviewCandidate> {
    GROUPS
        .iter()
        .flat_map(|(verdict, _)| {
            candidates
                .iter()
                .filter(move |candidate| verdict_of(candidate) == Some(*verdict))
        })
        .collect()
}

fn verdict_of(candidate: &ReviewCandidate) -> Option<Verdict> {
    Some(candidate.judgement.as_ref()?.verdict)
}

fn print_review(result: &LeftoverReview, listed: &[&ReviewCandidate]) {
    if !result.supported {
        println!("Leftovers can only be looked for on macOS.");
        return;
    }
    for warning in &result.review.warnings {
        println!("{warning}");
    }
    println!(
        "{} items that no installed application claims. Nothing was changed.",
        listed.len()
    );
    for (verdict, title) in GROUPS {
        let group = (1..)
            .zip(listed)
            .filter(|(_, candidate)| verdict_of(candidate) == Some(verdict))
            .collect::<Vec<_>>();
        if !group.is_empty() {
            println!("\n== {title} ({}) ==", group.len());
            for (number, candidate) in group {
                print_candidate(number, candidate);
            }
        }
    }
    if !listed.is_empty() {
        println!("\nRemove items with `dfr leftovers --clean <number>`. You see the plan first.");
    }
    if !result.unreadable.is_empty() {
        println!("\nNot checked, because they could not be read:");
        for path in &result.unreadable {
            println!("  {}", path.display());
        }
    }
}

fn print_candidate(number: usize, candidate: &ReviewCandidate) {
    let Some(judgement) = &candidate.judgement else {
        return;
    };
    println!(
        "\n{number:>3}. {}  {}  {}",
        kind(judgement.kind),
        candidate.path.display(),
        if candidate.footprint.partial && candidate.footprint.logical_bytes == 0 {
            "size unknown".to_owned()
        } else {
            format_size(candidate.footprint.logical_bytes)
        }
    );
    println!("  {}", judgement.reason);
    for explanation in &candidate.explanations {
        println!(
            "  {} by {}{}: {} {}",
            explanation.name,
            explanation.maker,
            if explanation.name_only {
                " (only the name matches)"
            } else {
                ""
            },
            explanation.what,
            explanation.how_to_remove
        );
    }
    for evidence in &candidate.evidence {
        println!("  - {}", evidence.detail);
    }
    if let Some(guidance) = &candidate.manual_action {
        println!("  DustFril does not remove it. {guidance}");
    } else if let Some(blocked) = &candidate.blocked {
        println!("  DustFril does not remove it: {blocked}");
    }
}

fn kind(kind: LeftoverKind) -> &'static str {
    match kind {
        LeftoverKind::EmptyFolder => "Empty folder",
        LeftoverKind::BrokenLink => "Broken link",
        LeftoverKind::MissingProgram => "Background item without its program",
        LeftoverKind::Cache => "Cache",
        LeftoverKind::Log => "Logs",
        LeftoverKind::SavedState => "Saved windows",
        LeftoverKind::Cookies => "Cookies",
        LeftoverKind::WebData => "Web content data",
        LeftoverKind::Settings => "Settings",
        LeftoverKind::Support => "Application support",
        LeftoverKind::Container => "Sandbox container",
    }
}
