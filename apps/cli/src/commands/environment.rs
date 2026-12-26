use dustfril_core::{
    api, error::DustResult, models::EnvironmentReport, operation::CancellationToken,
};

use crate::cli::EnvironmentArgs;

/// Prints an explicit, local check. Nothing is started, changed, or sent.
pub fn execute(args: &EnvironmentArgs) -> bool {
    match run(args) {
        Ok(()) => true,
        Err(error) => {
            eprintln!("{error}");
            false
        }
    }
}

fn run(args: &EnvironmentArgs) -> DustResult<()> {
    let preferences = api::workspaces::load()?;
    let folders = if args.paths.is_empty() {
        preferences
            .workspaces
            .into_iter()
            .map(|workspace| workspace.path)
            .collect()
    } else {
        args.paths.clone()
    };
    let report = api::developer_environment::check(
        &folders,
        &preferences.exclusions,
        &CancellationToken::default(),
    )?;
    print(&report);
    if let Some(file) = &args.export.json {
        api::export::write_json(file, &report, args.export.include_paths)?;
        println!("\nReport written to {}", file.display());
    }
    Ok(())
}

fn print(report: &EnvironmentReport) {
    println!(
        "Checked {} repositories, {} files, and {} folders with programs.",
        report.repositories,
        report.files,
        report.search_path.len()
    );
    if report.findings.is_empty() {
        println!("Nothing was found. That does not prove that there are no secrets.");
    }
    for finding in &report.findings {
        let line = finding
            .line
            .map_or_else(String::new, |line| format!(":{line}"));
        println!("\n[{}] {}", finding.risk_level, finding.subject);
        println!("  {}{line}", finding.path.display());
        for other in &finding.others {
            println!("  also {}", other.display());
        }
        println!("  {}", finding.reason);
        println!("  {}", finding.advice);
    }
    if report.omitted > 0 {
        println!("\n{} more findings are not listed.", report.omitted);
    }
    if !report.notices.is_empty() {
        println!("\nNot everything was checked:");
        for notice in &report.notices {
            println!("  {} {}", notice.path.display(), notice.reason);
        }
    }
}
