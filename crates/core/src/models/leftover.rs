use std::path::PathBuf;

use serde::{Deserialize, Serialize};

use super::Review;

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
    /// Everything of a sandboxed application together. It is never read.
    Container,
}

/// Whether an item can be removed, as far as this Mac can tell. Later ones ask
/// for more care.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Hash, PartialOrd, Ord)]
#[serde(rename_all = "camelCase")]
pub enum Verdict {
    /// Nothing uses it and nothing of value is lost.
    Safe,
    /// It belongs to something that is gone, but may hold something of value.
    CheckFirst,
    /// There is not enough evidence, or the evidence disagrees.
    Unknown,
    /// Something uses it.
    Keep,
}

/// The verdict about one leftover with the reason for it.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Judgement {
    pub kind: LeftoverKind,
    pub verdict: Verdict,
    pub reason: String,
    /// Suggested words for a web search: the product and its maker, never a
    /// path or the name of the user.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub search_words: Option<String>,
}

/// Everything found by one read-only search, offered for review.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct LeftoverReview {
    /// False where leftovers cannot be looked for. An empty list then does not
    /// mean that there are none.
    pub supported: bool,
    /// Every candidate has a judgement.
    pub review: Review,
    /// Folders that could not be read. They are not known to be empty.
    pub unreadable: Vec<PathBuf>,
}
