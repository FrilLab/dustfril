use std::path::PathBuf;

use dustfril_core::{
    api,
    models::{IntegrityReport, IntegrityStatus, ToolSpec},
};

use crate::{
    cli::{IntegrityAcceptArgs, IntegrityScanArgs},
    format,
};

pub fn scan(args: &IntegrityScanArgs) -> bool {
    inspect(&args.tools()).is_some()
}

/// Shows the named tools and accepts the state of the changed ones.
pub fn accept(args: &IntegrityAcceptArgs) -> bool {
    let tools: Vec<ToolSpec> = args.tools.iter().cloned().map(Into::into).collect();
    let Some((report, state_path)) = inspect(&tools) else {
        return false;
    };

    let mut succeeded = true;
    for check in &report.checks {
        let changed = matches!(
            check.status,
            IntegrityStatus::ContentChanged | IntegrityStatus::ResolvedPathChanged
        );
        let Some(observation) = check.observation.as_ref().filter(|_| changed) else {
            println!(
                "{}: nothing to accept ({})",
                check.requested_tool, check.status
            );
            continue;
        };
        match api::integrity::accept(
            &ToolSpec::new(&check.requested_tool),
            &observation.resolved_path,
            &observation.sha256,
            &state_path,
        ) {
            Ok(()) => println!("{}: accepted as the new baseline", check.requested_tool),
            Err(error) => {
                eprintln!("{}: not accepted: {error}", check.requested_tool);
                succeeded = false;
            }
        }
    }
    succeeded
}

fn inspect(tools: &[ToolSpec]) -> Option<(IntegrityReport, PathBuf)> {
    let state_path = match api::integrity::state_path() {
        Ok(path) => path,
        Err(error) => {
            eprintln!("Failed to determine executable-integrity state path: {error}");
            return None;
        }
    };
    match api::integrity::scan(tools, &state_path) {
        Ok(report) => {
            format::print_integrity_report(&report);
            Some((report, state_path))
        }
        Err(error) => {
            eprintln!("Executable integrity scan failed: {error}");
            None
        }
    }
}
