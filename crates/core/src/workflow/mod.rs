//! Local, read-only GitHub Actions workflow security analysis.
//!
//! Parsing is kept separate from the command and permission rules so later
//! workflow checks, including secret-flow analysis, can consume the same
//! parsed model without reparsing YAML.

mod commands;
mod parser;
mod permissions;
mod secrets;
mod sources;

use crate::{
    error::{DustError, DustResult},
    models::WorkflowScanReport,
    operation::CancellationToken,
};

/// Discovers and parses only .github/workflows/*.yml and *.yaml files.
pub fn parse(root: &std::path::Path) -> DustResult<Vec<crate::models::Workflow>> {
    parser::discover_and_parse(root)
}

/// Runs all workflow checks supported by this offline analyzer.
/// Stopping it is an error, so a part never looks like the whole result.
pub fn scan(
    root: &std::path::Path,
    cancellation: &CancellationToken,
) -> DustResult<WorkflowScanReport> {
    let workflows = parse(root)?;
    let mut report = WorkflowScanReport {
        workflows,
        ..WorkflowScanReport::default()
    };

    for workflow in &report.workflows {
        if cancellation.is_cancelled() {
            return Err(DustError::Cancelled);
        }
        commands::analyze(workflow, &mut report.findings);
        permissions::analyze(workflow, &mut report.findings, &mut report.notices);
        secrets::analyze(workflow, &mut report.findings, &mut report.notices);
        sources::analyze(workflow, &mut report.findings);
    }

    if cancellation.is_cancelled() {
        return Err(DustError::Cancelled);
    }
    Ok(report)
}
