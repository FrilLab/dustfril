use std::path::Path;

use crate::{
    error::{DustError, DustResult},
    history,
    models::{
        ActivityRecord, DeleteMode, Ecosystem, PutBackChoice, PutBackOutcome, ScanAccessSummary,
        ScanResult, SecurityReport,
    },
    review,
};

pub use crate::history::MAX_HISTORY_RECORDS;

/// Records any activity type in the local, versioned history file.
pub fn record_activity(activity: ActivityRecord) -> DustResult<()> {
    history::record(activity)
}

/// Records a scan operation and its detected artifact summary.
pub fn record_scan(
    target_path: &Path,
    result: &ScanResult,
    total_size_bytes: u64,
) -> DustResult<()> {
    history::record_scan(target_path, result, total_size_bytes)
}

/// Records a scan that failed before producing a scan result.
pub fn record_scan_failure(target_path: &Path, reason: &str) -> DustResult<()> {
    history::record_scan_failure(target_path, reason)
}

/// Records a failed scan together with its bounded partial access summary.
pub fn record_scan_failure_with_summary(
    target_path: &Path,
    reason: &str,
    access_summary: &ScanAccessSummary,
) -> DustResult<()> {
    history::record_scan_failure_with_summary(target_path, reason, access_summary)
}

/// Records a cleanup that failed before producing a cleanup result.
pub fn record_cleanup_failure(mode: DeleteMode, reason: &str) -> DustResult<()> {
    history::record_cleanup_failure(mode, reason)
}

/// Records one explicit security scan in the unified activity history.
pub fn record_security_scan(
    target_path: &Path,
    ecosystems: &[Ecosystem],
    report: &SecurityReport,
) -> DustResult<()> {
    history::record_security_scan(target_path, ecosystems, report)
}

/// Records a failed explicit security scan in the unified activity history.
pub fn record_security_failure(
    target_path: &Path,
    ecosystems: &[Ecosystem],
    reason: &str,
) -> DustResult<()> {
    history::record_security_failure(target_path, ecosystems, reason)
}

pub fn load_all() -> DustResult<Vec<ActivityRecord>> {
    history::load_all()
}

/// Clears the unified activity history without touching other persisted
/// comparison or baseline stores.
pub fn clear() -> DustResult<()> {
    history::clear()
}

/// Moves an item of a recorded cleanup from the Trash to its old place.
/// `item` is its position in the record. Nothing at the old place is replaced.
pub fn put_back(record_id: &str, item: usize) -> DustResult<()> {
    match put_back_as(record_id, item, PutBackChoice::OldPlace)? {
        PutBackOutcome::Restored(_) => Ok(()),
        PutBackOutcome::Occupied(_) => Err(DustError::PutBack(
            "Something else is at its old place now. Nothing was replaced".to_owned(),
        )),
        PutBackOutcome::FolderMissing(folder) => Err(DustError::PutBack(format!(
            "Its old folder {} does not exist anymore",
            folder.display()
        ))),
    }
}

/// Like [`put_back`], but reports an occupied place or a missing folder as an
/// outcome, so that the user can choose what to do instead.
pub fn put_back_as(
    record_id: &str,
    item: usize,
    choice: PutBackChoice,
) -> DustResult<PutBackOutcome> {
    let outcome = history::put_back(record_id, item, choice)?;
    if let PutBackOutcome::Restored(place) = &outcome {
        review::engine().note_restored(place.clone());
    }
    Ok(outcome)
}

/// Moves a damaged history aside, so that recording works again, and returns
/// where the old file is now. Fails when the history is readable.
pub fn set_aside_damaged() -> DustResult<std::path::PathBuf> {
    history::set_aside_damaged()
}
