//! Looks for settings and files of a developer that others could misuse.
//!
//! Everything is read as data. Git is not started, because the settings that
//! are checked here are the ones that would make it start other programs.

mod git;
mod programs;
mod secrets;

use std::{
    fs,
    path::{Path, PathBuf},
};

use crate::{
    caches::Environment,
    error::{DustError, DustResult},
    fs::{WalkOptions, visit_dirs},
    models::{
        EnvironmentFinding, EnvironmentReport, ScanAccessSummary, SecurityNotice,
        SecurityNoticeKind,
    },
    operation::CancellationToken,
    workspace_scan::{exclusions_within, scannable_roots},
};

/// Enough to act on. A list of thousands hides what matters.
const MAX_FINDINGS: usize = 300;

/// Installed or generated content, which is not the user's own.
const FOREIGN_FOLDERS: &[&str] = &[
    "node_modules",
    "target",
    "build",
    "dist",
    "vendor",
    "Pods",
    "venv",
];

/// Hidden folders that belong to a project. Others hold stores of tools.
const PROJECT_FOLDERS: &[&str] = &[".github", ".gitlab", ".vscode", ".circleci", ".cargo"];

pub(crate) fn check(
    roots: &[PathBuf],
    exclusions: &[PathBuf],
    environment: Option<&Environment>,
    cancellation: &CancellationToken,
) -> DustResult<EnvironmentReport> {
    let mut report = EnvironmentReport::default();
    let mut warnings = Vec::new();
    for root in scannable_roots(roots, exclusions, &mut warnings) {
        check_folder(&root, exclusions, cancellation, &mut report)?;
    }
    report
        .notices
        .extend(warnings.into_iter().map(|reason| SecurityNotice {
            path: PathBuf::new(),
            kind: SecurityNoticeKind::Unreadable,
            reason,
        }));
    if let Some(environment) = environment {
        git::check_account(&environment.home, &mut report.findings);
        secrets::check_credential_files(&environment.home, &mut report.findings);
        programs::check(environment, &mut report);
    }
    if cancellation.is_cancelled() {
        return Err(DustError::Cancelled);
    }

    report.findings.sort_by(|left, right| {
        (right.risk_level as u8)
            .cmp(&(left.risk_level as u8))
            .then_with(|| left.check.cmp(&right.check))
            .then_with(|| left.path.cmp(&right.path))
            .then_with(|| left.line.cmp(&right.line))
    });
    report.omitted = report.findings.len().saturating_sub(MAX_FINDINGS);
    report.findings.truncate(MAX_FINDINGS);
    Ok(report)
}

/// Checks every repository and every file of the user below one folder.
fn check_folder(
    root: &Path,
    exclusions: &[PathBuf],
    cancellation: &CancellationToken,
    report: &mut EnvironmentReport,
) -> DustResult<()> {
    let options = WalkOptions {
        excluded: exclusions_within(root, exclusions),
        cancellation: cancellation.clone(),
        tolerant: true,
    };
    let mut summary = ScanAccessSummary::new(root);
    let (mut repositories, mut files) = (Vec::new(), Vec::new());
    visit_dirs(root, &options, &mut summary, |directory, _| {
        let name = directory
            .file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .into_owned();
        if directory != root
            && (FOREIGN_FOLDERS.contains(&name.as_str())
                || (name.starts_with('.') && !PROJECT_FOLDERS.contains(&name.as_str())))
        {
            return false;
        }
        if fs::symlink_metadata(directory.join(".git")).is_ok() {
            repositories.push(directory.to_path_buf());
        }
        files.extend(secrets::readable_files(directory));
        true
    })?;

    let mut opened = Vec::new();
    for path in repositories {
        // A repository of another account, or a damaged one, is not trusted.
        match git2::Repository::open(&path) {
            Ok(repository) => {
                git::check_repository(&path, &repository, &mut report.findings);
                opened.push((path, repository));
            }
            Err(error) => report.notices.push(unreadable(
                &path,
                format!("Git data could not be read: {}", error.message()),
            )),
        }
    }
    report.repositories += opened.len();
    report.files += files.len();

    let found = secrets::search(&files, cancellation)?;
    for secret in found {
        // The innermost repository decides whether the file is shared.
        let repository = opened
            .iter()
            .filter(|(path, _)| secret.path.starts_with(path))
            .max_by_key(|(path, _)| path.components().count());
        report.findings.push(secret.finding(repository));
    }
    for path in &files {
        if let Some((folder, repository)) = opened
            .iter()
            .filter(|(folder, _)| path.starts_with(folder))
            .max_by_key(|(folder, _)| folder.components().count())
            && let Some(finding) = secrets::shared_environment_file(path, folder, repository)
        {
            report.findings.push(finding);
        }
    }

    report.notices.extend(
        summary
            .failure_samples
            .iter()
            .map(|failure| unreadable(&root.join(&failure.path), failure.reason.clone())),
    );
    let more = summary.failures as usize - summary.failure_samples.len();
    for (count, reason) in [
        (more as u64, "more folders could not be opened."),
        (
            summary.cloud_skipped,
            "folder(s) stored in the cloud were not inspected.",
        ),
        (
            summary.mounts_skipped,
            "folder(s) on other volumes were not inspected.",
        ),
    ] {
        if count > 0 {
            report
                .notices
                .push(unreadable(root, format!("{count} {reason}")));
        }
    }
    Ok(())
}

fn unreadable(path: &Path, reason: String) -> SecurityNotice {
    SecurityNotice {
        path: path.to_path_buf(),
        kind: SecurityNoticeKind::Unreadable,
        reason,
    }
}

/// The fixed texts of one kind of finding.
struct Text {
    reason: &'static str,
    advice: &'static str,
}

impl Text {
    fn finding(
        &self,
        check: crate::models::EnvironmentCheck,
        risk_level: crate::models::RiskLevel,
        path: &Path,
        subject: impl Into<String>,
    ) -> EnvironmentFinding {
        EnvironmentFinding {
            check,
            risk_level,
            path: path.to_path_buf(),
            line: None,
            subject: subject.into(),
            reason: self.reason.to_owned(),
            advice: self.advice.to_owned(),
            others: Vec::new(),
        }
    }
}

#[cfg(test)]
mod tests;
