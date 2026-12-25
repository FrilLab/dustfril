use dustfril_core::{
    api,
    models::{LeftoverKind, LeftoverReview, ReviewCandidate, Verdict},
    operation::CancellationToken,
};

use crate::format::format_size;

const GROUPS: [(Verdict, &str); 4] = [
    (Verdict::Safe, "Safe to remove"),
    (Verdict::CheckFirst, "Check first"),
    (Verdict::Unknown, "Unknown"),
    (Verdict::Keep, "Keep"),
];

pub fn execute() -> bool {
    match api::leftovers::review(&CancellationToken::default()) {
        Ok(review) => {
            print_review(&review);
            true
        }
        Err(error) => {
            eprintln!("{error}");
            false
        }
    }
}

fn print_review(result: &LeftoverReview) {
    if !result.supported {
        println!("Leftovers can only be looked for on macOS.");
        return;
    }
    let candidates = &result.review.candidates;
    for warning in &result.review.warnings {
        println!("{warning}");
    }
    println!(
        "{} items that no installed application claims. Nothing was changed.",
        candidates.len()
    );
    for (verdict, title) in GROUPS {
        let group = candidates
            .iter()
            .filter(|candidate| {
                candidate
                    .judgement
                    .as_ref()
                    .is_some_and(|judgement| judgement.verdict == verdict)
            })
            .collect::<Vec<_>>();
        if !group.is_empty() {
            println!("\n== {title} ({}) ==", group.len());
            group.into_iter().for_each(print_candidate);
        }
    }
    if !result.unreadable.is_empty() {
        println!("\nNot checked, because they could not be read:");
        for path in &result.unreadable {
            println!("  {}", path.display());
        }
    }
}

fn print_candidate(candidate: &ReviewCandidate) {
    let Some(judgement) = &candidate.judgement else {
        return;
    };
    println!(
        "\n{}  {}  {}",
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
