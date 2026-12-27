use std::path::PathBuf;

use serde::{Deserialize, Serialize};

/// What a scan covers: what every project of this user shares, what lies
/// inside the projects of the workspaces, or both.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ScanScope {
    #[default]
    All,
    Shared,
    Projects,
}

impl ScanScope {
    pub fn includes_shared(self) -> bool {
        self != Self::Projects
    }

    pub fn includes_projects(self) -> bool {
        self != Self::Shared
    }
}

/// Where to look for caches, dependencies, or old files.
#[derive(Debug, Clone, Default)]
pub struct CacheScanRequest {
    /// Folders whose projects are checked.
    pub workspaces: Vec<PathBuf>,
    pub exclusions: Vec<PathBuf>,
    /// Followed by the cache and the dependency scan.
    pub scope: ScanScope,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CacheScanProgress {
    pub measured: usize,
    pub total: usize,
    pub tool: String,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum CacheProviderState {
    Found,
    /// The expected location does not exist or is empty.
    NotFound,
    /// The location could not be resolved or recognised, so nothing is known
    /// about its size.
    Unsupported,
}

/// What a tool's provider found, so that a missing or unsupported tool is not
/// mistaken for an empty cache.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct CacheProvider {
    pub tool: String,
    pub state: CacheProviderState,
    pub detail: String,
}
