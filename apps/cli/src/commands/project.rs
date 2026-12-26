use dustfril_core::{
    api,
    error::DustResult,
    models::{LockfileStatus, ProjectReport},
    operation::CancellationToken,
};

use crate::{
    cli::ProjectArgs,
    format::format_size,
    shared::path::{resolve_path, validate_path},
};

/// Prints facts about one project. Nothing is changed or sent.
pub fn execute(args: &ProjectArgs) -> bool {
    match run(args) {
        Ok(succeeded) => succeeded,
        Err(error) => {
            eprintln!("{error}");
            false
        }
    }
}

fn run(args: &ProjectArgs) -> DustResult<bool> {
    let path = resolve_path(&args.path)?;
    if !validate_path(&path) {
        return Ok(false);
    }
    let exclusions = api::workspaces::load()?.exclusions;
    let report = api::project::inspect(&path, &exclusions, &CancellationToken::default())?;
    print(&report);
    if let Some(file) = &args.export.json {
        api::export::write_json(file, &report, args.export.include_paths)?;
        println!("\nReport written to {}", file.display());
    }
    Ok(true)
}

fn print(report: &ProjectReport) {
    println!("{}", report.path.display());
    println!(
        "  Size                 {}",
        format_size(report.footprint.logical_bytes)
    );
    println!(
        "  Build artifacts      {} in {}",
        format_size(report.artifact_bytes),
        report.artifacts
    );
    println!(
        "  Installed packages   {}",
        format_size(report.dependency_bytes)
    );
    println!(
        "  Recommended cleanup  {}",
        format_size(report.recommended_bytes)
    );
    for manager in &report.package_managers {
        let state = match (&manager.lockfile, manager.status) {
            (None, _) | (_, Some(LockfileStatus::Missing)) => "no lockfile".to_owned(),
            (Some(_), Some(status)) => format!("lockfile {}", status.to_string().to_lowercase()),
            (Some(_), None) => "has a lockfile, which is not checked".to_owned(),
        };
        println!("  {:<20} {state}", manager.name);
    }
    match report.highest_risk {
        Some(risk) => println!(
            "  Supply chain         {} findings, highest risk {risk}",
            report.supply_chain_findings
        ),
        None => println!(
            "  Supply chain         {} findings",
            report.supply_chain_findings
        ),
    }
    if report.partial {
        println!("  Something could not be read, so this is incomplete.");
    }
}
