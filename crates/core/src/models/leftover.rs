use std::path::PathBuf;

use serde::{Deserialize, Serialize};

/// What was found, decided from its location and state.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Hash)]
#[serde(rename_all = "camelCase")]
pub enum LeftoverKind {
    /// A folder without any file. Every folder inside could be read.
    EmptyFolder,
    /// A link in a folder of background items whose destination is gone.
    BrokenLink,
    /// A background item whose program is gone.
    MissingProgram,
    Cache,
    Log,
    SavedState,
    Cookies,
    /// Storage of web content, which can hold sign-ins and own content.
    WebData,
    Settings,
    Support,
}

/// Whether the application that an item is named after was found.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum OwnerState {
    /// No installed application has the identifier.
    NotFound,
    /// Not installed, but another application of the same maker is.
    MakerInstalled,
    /// The name is no identifier, or the applications could not be listed.
    Unknown,
}

/// An installer's own record of a package that put files into an item.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct InstallRecord {
    pub package: String,
    pub installed_ms: Option<u64>,
    /// Files of the whole package.
    pub files: u64,
    /// Files that are still where they were installed. Applications that were
    /// moved or updated leave none, so a low number alone proves nothing.
    pub present: u64,
}

/// One item that no installed application claims, with what is known of it.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Leftover {
    pub path: PathBuf,
    pub name: String,
    pub kind: LeftoverKind,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub identifier: Option<String>,
    pub owner: OwnerState,
    /// Maker named by a signature that macOS accepts.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub maker: Option<String>,
    /// An application or library inside the folder, which may still be used.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub program: Option<PathBuf>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub records: Vec<InstallRecord>,
    /// The missing destination or program.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub target: Option<PathBuf>,
    /// Outside the home folder, where only an administrator can remove it.
    pub needs_administrator: bool,
}

/// Everything found by one read-only search.
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct LeftoverReport {
    /// False where leftovers cannot be looked for. An empty list then does not
    /// mean that there are none.
    pub supported: bool,
    pub items: Vec<Leftover>,
    /// Folders that could not be read. They are not known to be empty.
    pub unreadable: Vec<PathBuf>,
    pub warnings: Vec<String>,
}
