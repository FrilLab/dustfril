use std::path::PathBuf;

use serde::{Deserialize, Serialize};

/// Which caches to look for. Global caches are always included.
#[derive(Debug, Clone, Default)]
pub struct CacheScanRequest {
    /// Folders whose projects are checked for project-local caches.
    pub workspaces: Vec<PathBuf>,
    pub exclusions: Vec<PathBuf>,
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
