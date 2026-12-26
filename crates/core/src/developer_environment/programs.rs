//! The folders in which programs are looked for, and programs that hide others.

use std::{
    env, fs,
    path::{Path, PathBuf},
};

use super::Text;
use crate::{
    caches::Environment,
    integrity::{ToolResolver, default_tools},
    models::{EnvironmentCheck, EnvironmentReport, RiskLevel, ToolSpec},
};

const WRITABLE: Text = Text {
    reason: "Every account and program on this computer can put a program into this folder, and you would start it by its name.",
    advice: "Take the permission away with chmod o-w, or remove the folder from PATH.",
};
const RELATIVE: Text = Text {
    reason: "PATH names a folder without its full path. Programs are then looked for in the folder that is open, which can belong to a downloaded project.",
    advice: "Write the full path into PATH, and remove empty entries.",
};
const HIDDEN: Text = Text {
    reason: "Several programs have this name. The first one is started, and the others are hidden.",
    advice: "That is common with a version manager. Check the order in PATH if you expect another version.",
};

/// Tools beside those of the integrity check that are often installed twice.
const MORE_TOOLS: &[&str] = &[
    "npm", "pnpm", "yarn", "python3", "pip3", "ruby", "go", "docker",
];

pub(super) fn check(environment: &Environment, report: &mut EnvironmentReport) {
    // `search_path` completes what an application started from the Dock lacks.
    report.search_path = environment.search_path();
    if let Some(path) = environment.variables.get("PATH") {
        for entry in env::split_paths(path).filter(|entry| !entry.is_absolute()) {
            let subject = if entry.as_os_str().is_empty() {
                ".".to_owned()
            } else {
                entry.display().to_string()
            };
            report.findings.push(RELATIVE.finding(
                EnvironmentCheck::SearchPath,
                RiskLevel::High,
                &entry,
                subject,
            ));
        }
    }
    for folder in &report.search_path {
        if is_writable_by_everyone(folder) {
            report.findings.push(WRITABLE.finding(
                EnvironmentCheck::SearchPath,
                RiskLevel::High,
                folder,
                "PATH",
            ));
        }
    }
    let tools = default_tools()
        .into_iter()
        .chain(MORE_TOOLS.iter().map(|name| ToolSpec::from(*name)));
    for tool in tools {
        let mut found = programs_named(&tool, &report.search_path);
        if found.len() > 1 {
            let mut finding = HIDDEN.finding(
                EnvironmentCheck::DuplicatePrograms,
                RiskLevel::Low,
                &found.remove(0),
                tool.name,
            );
            finding.others = found;
            report.findings.push(finding);
        }
    }
}

/// Different programs with one name, in the order in which they are found.
/// Several links to the same file are one program.
fn programs_named(tool: &ToolSpec, folders: &[PathBuf]) -> Vec<PathBuf> {
    let mut files = Vec::new();
    folders
        .iter()
        .filter_map(|folder| {
            let program = ToolResolver::from_paths([folder.clone()])
                .resolve(tool)
                .ok()?;
            (!files.contains(&program.canonical_path)).then(|| {
                files.push(program.canonical_path);
                program.resolved_path
            })
        })
        .collect()
}

#[cfg(unix)]
fn is_writable_by_everyone(folder: &Path) -> bool {
    use std::os::unix::fs::PermissionsExt;

    // The sticky bit only protects existing files. New ones can still be added.
    fs::metadata(folder)
        .is_ok_and(|metadata| metadata.is_dir() && metadata.permissions().mode() & 0o002 != 0)
}

#[cfg(not(unix))]
fn is_writable_by_everyone(_folder: &Path) -> bool {
    false
}
