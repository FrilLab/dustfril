use std::path::PathBuf;

use serde::{Deserialize, Serialize};

use super::{RiskLevel, SecurityNotice};

/// What a finding about the developer environment is about.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum EnvironmentCheck {
    /// Settings of a repository that start programs or weaken Git.
    GitSettings,
    /// Programs that Git starts by itself.
    GitHooks,
    /// Folders in which a shell looks for programs.
    SearchPath,
    /// Several programs with one name, of which only the first is started.
    DuplicatePrograms,
    /// Something that looks like a password, token, or private key in a file.
    Secrets,
    /// Files with sign-in data that other accounts can read.
    CredentialFiles,
}

/// One observation. It never holds a secret or the value of a setting.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EnvironmentFinding {
    pub check: EnvironmentCheck,
    pub risk_level: RiskLevel,
    pub path: PathBuf,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub line: Option<usize>,
    /// Name of the setting, hooks, program, or kind of secret.
    pub subject: String,
    /// Why it is reported.
    pub reason: String,
    /// What the user can do about it. DustFril changes nothing.
    pub advice: String,
    /// Programs with the same name that are not started.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub others: Vec<PathBuf>,
}

/// Result of one explicit, local, read-only check.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EnvironmentReport {
    /// Highest risk first.
    pub findings: Vec<EnvironmentFinding>,
    /// Findings beyond the limit of the list.
    pub omitted: usize,
    pub repositories: usize,
    pub files: usize,
    /// Folders in which programs are looked for, in their order.
    pub search_path: Vec<PathBuf>,
    /// Places that were not checked. Any entry makes the result partial.
    pub notices: Vec<SecurityNotice>,
}
