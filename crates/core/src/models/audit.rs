use serde::{Deserialize, Serialize};
use std::{fmt, path::PathBuf};

use super::{LockfileCheck, ResolvedPackage, SecurityNotice};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct LifecycleScript {
    pub package: String,
    pub manifest_path: PathBuf,
    pub package_manager: PackageManager,
    pub script_type: ScriptType,
    pub command: String,
    pub risk_level: RiskLevel,
}

/// A lifecycle script finding produced by the security rule engine.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct SecurityWarning {
    pub package: String,
    pub script_type: String,
    pub command: String,
    pub risk_level: RiskLevel,
    pub reason: String,
}

/// The type of supply-chain issue reported by the security scanner.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Hash)]
pub enum SecurityFindingKind {
    SuspiciousScript,
    UntrustedDependency,
    KnownMaliciousPackage,
    MissingLockfile,
    ModifiedLockfile,
    UntrackedLockfile,
}

impl fmt::Display for SecurityFindingKind {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let value = match self {
            Self::SuspiciousScript => "Suspicious script",
            Self::UntrustedDependency => "Untrusted dependency",
            Self::KnownMaliciousPackage => "Known malicious package",
            Self::MissingLockfile => "Missing lockfile",
            Self::ModifiedLockfile => "Modified lockfile",
            Self::UntrackedLockfile => "Untracked lockfile",
        };

        f.write_str(value)
    }
}

impl SecurityFindingKind {
    /// Returns the stable identifier persisted in activity history.
    pub fn rule_id(self) -> &'static str {
        match self {
            Self::SuspiciousScript => "suspicious-script",
            Self::UntrustedDependency => "untrusted-dependency",
            Self::KnownMaliciousPackage => "known-malicious-package",
            Self::MissingLockfile => "missing-lockfile",
            Self::ModifiedLockfile => "modified-lockfile",
            Self::UntrackedLockfile => "untracked-lockfile",
        }
    }
}

/// A normalized supply-chain security finding.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct SecurityFinding {
    /// Manifest or lockfile that produced the finding.
    pub path: PathBuf,
    /// Broad category of the finding.
    pub kind: SecurityFindingKind,
    /// Package name when the finding concerns a dependency.
    pub package: Option<String>,
    /// Severity assigned by the offline rule set.
    pub risk_level: RiskLevel,
    /// Optional command, dependency source, or lockfile status that supports the finding.
    pub evidence: Option<String>,
    /// Human-readable explanation and remediation context.
    pub reason: String,
}

impl SecurityFinding {
    /// Creates a normalized security finding.
    pub fn new(
        path: PathBuf,
        kind: SecurityFindingKind,
        package: Option<String>,
        risk_level: RiskLevel,
        evidence: Option<String>,
        reason: impl Into<String>,
    ) -> Self {
        Self {
            path,
            kind,
            package,
            risk_level,
            evidence,
            reason: reason.into(),
        }
    }
}

/// Complete result of a read-only supply-chain security scan.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Default)]
pub struct SecurityReport {
    /// All findings, including lifecycle warnings and lockfile issues.
    pub findings: Vec<SecurityFinding>,
    /// All lifecycle scripts discovered during the security scan.
    pub lifecycle_scripts: Vec<LifecycleScript>,
    /// Lifecycle warnings retained for callers using the original audit model.
    pub lifecycle_warnings: Vec<SecurityWarning>,
    /// Lockfiles inspected while building the report.
    pub lockfiles: Vec<LockfileCheck>,
    /// Manifests successfully inspected by the report.
    pub manifests: Vec<PathBuf>,
    /// Exact versions that the inspected lockfiles resolve from the public
    /// registries, without duplicates.
    #[serde(default)]
    pub packages: Vec<ResolvedPackage>,
    /// Inputs that were not inspected. Any entry makes the report partial.
    #[serde(default)]
    pub notices: Vec<SecurityNotice>,
}

impl SecurityReport {
    /// Whether a report without findings would still not be a clean result.
    pub fn is_partial(&self) -> bool {
        !self.notices.is_empty()
    }
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
pub enum PackageManager {
    Npm,
    Pnpm,
    Yarn,
    Bun,
    Unknown,
}

impl fmt::Display for PackageManager {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let value = match self {
            Self::Npm => "npm",
            Self::Pnpm => "pnpm",
            Self::Yarn => "yarn",
            Self::Bun => "bun",
            Self::Unknown => "unknown",
        };

        write!(f, "{value}")
    }
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
pub enum ScriptType {
    Preinstall,
    Install,
    Postinstall,
    Prepare,
    Prepublish,
    PrepublishOnly,
}

impl ScriptType {
    pub fn from_script_name(name: &str) -> Option<Self> {
        match name {
            "preinstall" => Some(Self::Preinstall),
            "install" => Some(Self::Install),
            "postinstall" => Some(Self::Postinstall),
            "prepare" => Some(Self::Prepare),
            "prepublish" => Some(Self::Prepublish),
            "prepublishOnly" => Some(Self::PrepublishOnly),
            _ => None,
        }
    }
}

impl fmt::Display for ScriptType {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let value = match self {
            Self::Preinstall => "preinstall",
            Self::Install => "install",
            Self::Postinstall => "postinstall",
            Self::Prepare => "prepare",
            Self::Prepublish => "prepublish",
            Self::PrepublishOnly => "prepublishOnly",
        };

        write!(f, "{value}")
    }
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
pub enum RiskLevel {
    None,
    Low,
    Medium,
    High,
    Critical,
}

impl fmt::Display for RiskLevel {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let value = match self {
            Self::None => "None",
            Self::Low => "Low",
            Self::Medium => "Medium",
            Self::High => "High",
            Self::Critical => "Critical",
        };

        write!(f, "{value}")
    }
}

impl RiskLevel {
    /// Returns the severity ordering used when summarising a security scan.
    pub fn highest(self, other: Self) -> Self {
        if self.rank() >= other.rank() {
            self
        } else {
            other
        }
    }

    fn rank(self) -> u8 {
        match self {
            Self::None => 0,
            Self::Low => 1,
            Self::Medium => 2,
            Self::High => 3,
            Self::Critical => 4,
        }
    }
}
