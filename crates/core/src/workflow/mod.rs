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

use std::{
    fs,
    path::{Path, PathBuf},
};

use crate::{
    error::{DustError, DustResult},
    fs::{WalkOptions, visit_dirs},
    models::{ScanAccessSummary, WorkflowScanNotice, WorkflowScanReport},
    operation::CancellationToken,
    security::is_project_location,
    workspace_scan::exclusions_within,
};

/// Discovers and parses only .github/workflows/*.yml and *.yaml files.
pub fn parse(root: &Path) -> DustResult<Vec<crate::models::Workflow>> {
    parser::discover_and_parse(root)
}

/// Runs all workflow checks supported by this offline analyzer.
/// Stopping it is an error, so a part never looks like the whole result.
pub fn scan(root: &Path, cancellation: &CancellationToken) -> DustResult<WorkflowScanReport> {
    let workflows = parse(root)?;
    let mut report = WorkflowScanReport {
        workflows,
        ..WorkflowScanReport::default()
    };

    analyze(&mut report, 0, cancellation)?;
    Ok(report)
}

/// Runs the checks for the root and for every repository below it. GitHub reads
/// workflows only at the top of a repository. The root is strict. In a repository
/// below it, a broken file is a notice, so that it does not hide the others.
pub(crate) fn scan_repositories(
    root: &Path,
    exclusions: &[PathBuf],
    cancellation: &CancellationToken,
) -> DustResult<WorkflowScanReport> {
    // Excluded folders are saved without links.
    let root = &fs::canonicalize(root)?;
    if let Some(excluded) = exclusions.iter().find(|path| root.starts_with(path)) {
        return Err(DustError::Excluded(excluded.clone()));
    }
    let mut report = scan(root, cancellation)?;
    let options = WalkOptions {
        excluded: exclusions_within(root, exclusions),
        cancellation: cancellation.clone(),
        tolerant: true,
    };
    let mut summary = ScanAccessSummary::new(root);
    let mut repositories = Vec::new();
    visit_dirs(root, &options, &mut summary, |directory, _| {
        if !is_project_location(root, directory) {
            return false;
        }
        if directory != root && fs::symlink_metadata(directory.join(".git")).is_ok() {
            repositories.push(directory.to_path_buf());
        }
        true
    })?;
    repositories.sort();

    let mut notice = |path: PathBuf, reason: String| {
        report.notices.push(WorkflowScanNotice {
            workflow_path: path,
            job_id: None,
            reason,
        });
    };
    if summary.failures > 0 {
        notice(
            root.to_path_buf(),
            format!("{} folders could not be opened.", summary.failures),
        );
    }
    let mut found = Vec::new();
    for repository in repositories {
        match parse(&repository) {
            Ok(workflows) => found.extend(workflows),
            Err(error) => notice(repository.join(".github/workflows"), error.to_string()),
        }
    }
    let first = report.workflows.len();
    report.workflows.extend(found);
    analyze(&mut report, first, cancellation)?;
    Ok(report)
}

/// Checks the workflows from `first` on.
fn analyze(
    report: &mut WorkflowScanReport,
    first: usize,
    cancellation: &CancellationToken,
) -> DustResult<()> {
    for workflow in &report.workflows[first..] {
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
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    const RISKY: &str =
        "on: push\npermissions: write-all\njobs:\n  a:\n    steps:\n      - run: echo\n";

    fn workflow(project: &Path, is_repository: bool, content: &str) {
        let folder = project.join(".github/workflows");
        fs::create_dir_all(&folder).unwrap();
        fs::write(folder.join("ci.yml"), content).unwrap();
        if is_repository {
            fs::create_dir(project.join(".git")).unwrap();
        }
    }

    #[test]
    fn repositories_below_the_root_are_checked_and_a_broken_one_hides_nothing() {
        let temp = tempfile::tempdir().unwrap();
        let root = &fs::canonicalize(temp.path()).unwrap();
        workflow(&root.join("web"), true, RISKY);
        workflow(&root.join("group/api"), true, RISKY);
        workflow(&root.join("broken"), true, "jobs: [");
        workflow(&root.join("private"), true, RISKY);
        // GitHub does not run either of these.
        workflow(&root.join("web/examples/copy"), false, RISKY);
        workflow(&root.join("web/node_modules/package"), true, RISKY);

        // The folder as the user may write it, with links in it.
        let report = scan_repositories(
            temp.path(),
            &[root.join("private")],
            &CancellationToken::default(),
        )
        .unwrap();

        let paths = report
            .workflows
            .iter()
            .map(|workflow| workflow.path.strip_prefix(root).unwrap().to_owned())
            .collect::<Vec<_>>();
        assert_eq!(
            paths,
            ["group/api", "web"].map(|project| Path::new(project).join(".github/workflows/ci.yml"))
        );
        assert_eq!(report.findings.len(), 2);
        assert!(
            report
                .notices
                .iter()
                .any(|notice| notice.workflow_path.starts_with(root.join("broken")))
        );
    }

    #[test]
    fn a_broken_file_in_the_root_and_an_excluded_root_are_errors() {
        let temp = tempfile::tempdir().unwrap();
        let root = &fs::canonicalize(temp.path()).unwrap();
        workflow(root, true, "jobs: [");
        let scan = |exclusions: &[PathBuf]| {
            scan_repositories(root, exclusions, &CancellationToken::default())
        };
        assert!(matches!(scan(&[]), Err(DustError::Workflow(_))));
        assert!(matches!(
            scan(std::slice::from_ref(root)),
            Err(DustError::Excluded(_))
        ));
    }
}
