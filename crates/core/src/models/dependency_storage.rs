use std::path::PathBuf;

use serde::{Deserialize, Serialize};

use super::{DependencyScope, LockfileKind, StorageFootprint};

/// Installed packages, cached sources, and global packages, measured on disk.
/// Nothing here is a cleanup candidate.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DependencyStorage {
    pub installations: Vec<NodeInstallation>,
    pub crates: CrateSources,
    pub globals: Vec<GlobalPackages>,
    pub warnings: Vec<String>,
    pub cancelled: bool,
    pub elapsed_ms: u64,
}

/// How the installed packages compare to the project's lockfile.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(
    tag = "state",
    content = "detail",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum LockfileComparison {
    Compared {
        kind: LockfileKind,
        /// Installed, but not recorded. Usually left from before an update.
        not_in_lockfile: usize,
        /// Recorded, but not installed. Normal for other platforms and
        /// optional packages.
        not_installed: usize,
    },
    /// The lockfile is missing, unsupported, or unreadable.
    Unavailable(String),
}

/// One `node_modules` folder of a project.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct NodeInstallation {
    pub project: String,
    pub path: PathBuf,
    pub lockfile: LockfileComparison,
    /// Every package folder, counting hard-linked files once.
    pub footprint: StorageFootprint,
    pub package_count: usize,
    /// Links to packages that live outside this folder, such as workspace
    /// members. Their size is not included.
    pub external_links: usize,
    /// Largest packages first.
    pub packages: Vec<InstalledPackage>,
    /// Packages left out of `packages`, and their size.
    pub omitted: usize,
    pub omitted_bytes: u64,
    /// Packages present more than once, largest first.
    pub duplicates: Vec<DuplicatePackage>,
    /// Folders without readable package metadata.
    pub unidentified: usize,
    /// Whether something could not be read, so totals are minimums.
    pub partial: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct InstalledPackage {
    pub name: String,
    pub version: String,
    /// Folder name, when the project installed it under another name.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub alias: Option<String>,
    pub path: PathBuf,
    pub scope: DependencyScope,
    /// Host the lockfile records. Paths, tokens, and user names are dropped.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub source: Option<String>,
    /// `None` when there is no lockfile to compare with.
    pub in_lockfile: Option<bool>,
    /// Without packages nested inside it.
    pub footprint: StorageFootprint,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DuplicatePackage {
    pub name: String,
    pub versions: Vec<String>,
    pub copies: usize,
    pub logical_bytes: u64,
}

/// Whether a saved workspace refers to a cached crate.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, PartialOrd, Ord)]
#[serde(rename_all = "camelCase")]
pub enum CrateReference {
    /// A lockfile in the scanned folders records this exact version.
    Referenced,
    /// No lockfile in the scanned folders does. Projects elsewhere, installed
    /// tools, and offline builds may still need it.
    NotObserved,
    /// Some lockfile could not be read, so absence proves nothing.
    Unknown,
}

/// Sources Cargo downloaded for every project of this user.
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct CrateSources {
    pub path: Option<PathBuf>,
    pub crate_count: usize,
    pub logical_bytes: u64,
    pub lockfiles_read: usize,
    /// Bytes of crates that no readable lockfile records, or `None` when that
    /// cannot be decided.
    pub not_observed_bytes: Option<u64>,
    pub crates: Vec<CachedCrate>,
    pub omitted: usize,
    pub omitted_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct CachedCrate {
    pub name: String,
    pub version: String,
    /// Registry host.
    pub source: String,
    pub archive_bytes: u64,
    pub unpacked_bytes: u64,
    pub reference: CrateReference,
}

/// Packages installed for the whole user account. Listed only.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct GlobalPackages {
    pub manager: String,
    pub path: PathBuf,
    /// Command that removes one package, with `<name>` as a placeholder.
    pub remove_command: String,
    pub packages: Vec<InstalledPackage>,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Hash)]
#[serde(rename_all = "camelCase")]
pub enum Analyzer {
    Knip,
    CargoMachete,
}

/// An analyzer that applies to a project, and whether it can run.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AnalyzerOption {
    pub analyzer: Analyzer,
    pub name: String,
    /// What the user can run themselves.
    pub manual_command: String,
    pub documentation: String,
    /// Set when the user installed the analyzer.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub plan: Option<AnalyzerPlan>,
}

/// The exact program run the user is asked to allow. Its token works once.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AnalyzerPlan {
    pub token: String,
    /// Program and arguments. No shell is involved.
    pub command: Vec<String>,
    pub directory: PathBuf,
    /// Whether the system stops the program from using the network and from
    /// changing files.
    pub restricted: bool,
    /// Whether the program or its settings come from the project folder.
    pub runs_project_code: bool,
    pub timeout_seconds: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct PossiblyUnused {
    pub package: String,
    /// Manifest that declares it, relative to the project.
    pub manifest: String,
    /// Dependency table, as the analyzer names it.
    pub table: String,
}

/// Findings of one analyzer run. They are advice, not proof.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AnalyzerReport {
    pub analyzer: Analyzer,
    pub command: Vec<String>,
    pub findings: Vec<PossiblyUnused>,
    pub warnings: Vec<String>,
    pub elapsed_ms: u64,
}
