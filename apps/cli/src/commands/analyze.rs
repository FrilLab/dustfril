use dustfril_core::api;
use dustfril_core::models::{AnalysisResult, CleanupRecommendation};

use crate::cli::AnalyzeArgs;
use crate::shared::path::{resolve_path, validate_path};
use crate::{format, history};

fn print_summary(analysis: &AnalysisResult) {
    let mut keep = 0;
    let mut review = 0;
    let mut safe_to_clean = 0;
    let mut review_size = 0_u64;
    let mut safe_size = 0_u64;

    for artifact in &analysis.artifacts {
        match artifact.recommendation {
            CleanupRecommendation::Keep => {
                keep += 1;
            }

            CleanupRecommendation::NeedsReview => {
                review += 1;
                review_size += artifact.size_bytes;
            }

            CleanupRecommendation::SafeToClean => {
                safe_to_clean += 1;
                safe_size += artifact.size_bytes;
            }
        }
    }

    println!("----------------------------------------\n");

    println!("DustFril Analysis Summary\n");

    println!("Artifacts: {}", analysis.artifacts.len());

    println!(
        "Total Size: {}\n",
        format::format_size(analysis.total_size_bytes)
    );

    println!("Keep: {}", keep);
    println!(
        "Review: {}, Size: {}",
        review,
        format::format_size(review_size)
    );
    println!(
        "Safe To Clean: {}, Size: {}",
        safe_to_clean,
        format::format_size(safe_size)
    );

    println!("\n----------------------------------------\n");
}

pub fn execute(args: AnalyzeArgs) -> bool {
    let path = match resolve_path(&args.path_args.path) {
        Ok(path) => path,
        Err(error) => {
            eprintln!("Failed to resolve path: {error}");
            return false;
        }
    };

    if !validate_path(&path) {
        return false;
    }

    let ecosystems = args.path_args.ecosystems();

    let (scan_result, analysis_result) = match api::workspaces::scan_folder(&path, &ecosystems) {
        Ok(res) => res,
        Err(e) => {
            let history_result = match e.scan_access_summary() {
                Some(summary) => {
                    history::record_scan_failure_with_summary(&path, &e.to_string(), summary)
                }
                None => history::record_scan_failure(&path, &e.to_string()),
            };
            if let Err(history_error) = history_result {
                eprintln!("Failed to record scan failure history: {history_error}");
            }
            if let Some(summary) = e.scan_access_summary() {
                format::print_scan_access_summary(summary);
            }
            eprintln!("Scan failed: {}", e);
            return false;
        }
    };

    if let Err(error) =
        api::history::record_scan(&path, &scan_result, analysis_result.total_size_bytes)
    {
        eprintln!("Failed to record scan history: {error}");
    }

    if let Some(file) = &args.export.json
        && let Err(error) =
            api::export::write_json(file, &analysis_result, args.export.include_paths)
    {
        eprintln!("The report was not written: {error}");
        return false;
    }

    format::print_scan_access_summary(&scan_result.access_summary);

    if analysis_result.artifacts.is_empty() {
        if scan_result.projects.is_empty() {
            println!("No artifacts found.");
        } else {
            println!("No artifacts found. Detected project(s):\n");
            for project in scan_result.projects {
                println!(
                    "  [{}] {}",
                    project.technology.display_label, project.display_name
                );
                println!("      Root: {}", project.root.display());
            }
        }
        return true;
    }

    println!("Found {} artifact(s)\n", analysis_result.artifacts.len());

    for artifact in &analysis_result.artifacts {
        let age_display = artifact
            .age_days
            .map(|d| format!("{d} days"))
            .unwrap_or_else(|| "Unknown".to_string());
        println!("----------------------------------------");
        println!("[{}]", artifact.artifact.project.technology.display_label);
        println!(
            "  Project:        {}",
            artifact.artifact.project.display_name
        );
        println!(
            "  Project root:   {}",
            artifact.artifact.project.root.display()
        );
        println!("  Path:           {}", artifact.artifact.path.display());
        println!(
            "  Size:           {}{}",
            format::format_size(artifact.size_bytes),
            if artifact.footprint.partial {
                " or more (some of it could not be read)"
            } else {
                ""
            }
        );
        if let Some(allocated) = artifact.footprint.allocated_bytes {
            println!("  On disk:        {}", format::format_size(allocated));
        }
        println!(
            "  Modified:       {}",
            format::format_modified(artifact.last_modified)
        );
        println!("  Age:            {}", age_display);
        println!("  Recommendation: {}", artifact.recommendation);
    }

    print_summary(&analysis_result);

    true
}
