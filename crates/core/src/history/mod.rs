use std::{
    fs, io,
    path::{Path, PathBuf},
};

use chrono::{DateTime, TimeDelta, Utc};
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::{
    error::{DustError, DustResult},
    models::{
        ActivityRecord, CleanupHistoryEntry, DeleteMode, Ecosystem, PutBackChoice, PutBackOutcome,
        ScanAccessSummary, ScanResult, SecurityReport,
    },
    persist,
    review::restore,
    workspaces,
};

const HISTORY_VERSION: u32 = 1;

/// Maximum number of complete activity records retained on disk.
pub const MAX_HISTORY_RECORDS: usize = 500;

#[derive(Debug, Serialize, Deserialize)]
struct ActivityHistoryFile {
    version: u32,
    records: Vec<ActivityRecord>,
}

/// Appends a unified activity record to the local history.
pub fn record(activity: ActivityRecord) -> DustResult<()> {
    let path = history_path()?;
    let oldest = oldest_kept();

    persist::with_lock(&path, || append_record(&path, activity, oldest))
}

/// Records a scan operation in the unified activity history.
pub fn record_scan(
    target_path: &Path,
    result: &ScanResult,
    total_size_bytes: u64,
) -> DustResult<()> {
    record(ActivityRecord::scan(target_path, result, total_size_bytes))
}

/// Records a scan that failed before producing a scan result.
pub fn record_scan_failure(target_path: &Path, reason: &str) -> DustResult<()> {
    record(ActivityRecord::scan_failure(target_path, reason))
}

/// Records a failed scan together with the bounded summary collected before
/// traversal stopped.
pub fn record_scan_failure_with_summary(
    target_path: &Path,
    reason: &str,
    access_summary: &ScanAccessSummary,
) -> DustResult<()> {
    record(ActivityRecord::scan_failure_with_summary(
        target_path,
        reason,
        access_summary,
    ))
}

/// Records a cleanup that failed before producing a cleanup result.
pub fn record_cleanup_failure(mode: DeleteMode, reason: &str) -> DustResult<()> {
    record(ActivityRecord::cleanup_failure(mode, reason))
}

/// Records one explicit security scan in the unified activity history.
pub fn record_security_scan(
    target_path: &Path,
    ecosystems: &[Ecosystem],
    report: &SecurityReport,
) -> DustResult<()> {
    record(ActivityRecord::security(target_path, ecosystems, report))
}

/// Records a failed explicit security scan in the unified activity history.
pub fn record_security_failure(
    target_path: &Path,
    ecosystems: &[Ecosystem],
    reason: &str,
) -> DustResult<()> {
    record(ActivityRecord::security_failure(
        target_path,
        ecosystems,
        reason,
    ))
}

/// Loads all activity records, migrating a legacy cleanup history when needed.
pub fn load_all() -> DustResult<Vec<ActivityRecord>> {
    let path = history_path()?;
    let oldest = oldest_kept();

    persist::with_lock(&path, || load_kept(&path, oldest))
}

/// Clears only the unified activity history.
///
/// The same process-wide lock used by reads and appends protects the
/// read-before-remove sequence. A missing history file is already an empty
/// history and therefore succeeds.
pub fn clear() -> DustResult<()> {
    let path = history_path()?;

    persist::with_lock(&path, || clear_file(&path))
}

/// Moves a damaged history aside so that recording works again, and returns
/// where it is now. A readable history is left alone.
pub fn set_aside_damaged() -> DustResult<PathBuf> {
    let path = history_path()?;

    persist::with_lock(&path, || set_aside_file(&path))
}

/// Puts an item of a recorded cleanup back from the Trash.
pub fn put_back(record_id: &str, item: usize, choice: PutBackChoice) -> DustResult<PutBackOutcome> {
    let path = history_path()?;

    persist::with_lock(&path, || put_back_from(&path, record_id, item, choice))
}

pub fn history_path() -> io::Result<PathBuf> {
    persist::state_path("history.json")
}

/// Read before the history is locked, because one lock covers both files.
/// Nothing is forgotten when the preferences cannot be read.
fn oldest_kept() -> Option<DateTime<Utc>> {
    let days = workspaces::load().ok()?.history_days?;
    Utc::now().checked_sub_signed(TimeDelta::days(days.into()))
}

fn load_kept(path: &Path, oldest: Option<DateTime<Utc>>) -> DustResult<Vec<ActivityRecord>> {
    let mut records = load_unlocked(path)?;
    let known = records.len();
    forget_before(&mut records, oldest);
    if records.len() < known {
        save(path, &records)?;
    }
    Ok(records)
}

fn load_unlocked(path: &Path) -> DustResult<Vec<ActivityRecord>> {
    if !path.exists() {
        return Ok(Vec::new());
    }

    let (mut records, was_legacy) =
        decode(&fs::read(path)?).map_err(|reason| DustError::DamagedHistory {
            path: path.to_path_buf(),
            reason,
        })?;

    if was_legacy || records.len() > MAX_HISTORY_RECORDS {
        retain_latest(&mut records);
        save(path, &records)?;
    }

    Ok(records)
}

fn append_record(
    path: &Path,
    activity: ActivityRecord,
    oldest: Option<DateTime<Utc>>,
) -> DustResult<()> {
    let mut records = load_unlocked(path)?;
    forget_before(&mut records, oldest);
    records.push(activity);
    retain_latest(&mut records);
    save(path, &records)
}

fn forget_before(records: &mut Vec<ActivityRecord>, oldest: Option<DateTime<Utc>>) {
    if let Some(oldest) = oldest {
        records.retain(|record| record.timestamp >= oldest);
    }
}

fn retain_latest(records: &mut Vec<ActivityRecord>) {
    let excess = records.len().saturating_sub(MAX_HISTORY_RECORDS);
    if excess > 0 {
        records.drain(..excess);
    }
}

fn put_back_from(
    path: &Path,
    record_id: &str,
    item: usize,
    choice: PutBackChoice,
) -> DustResult<PutBackOutcome> {
    let mut records = load_unlocked(path)?;
    let record = records
        .iter_mut()
        .find(|record| record.id == record_id)
        .ok_or_else(|| DustError::PutBack("This cleanup is no longer in the history".to_owned()))?;
    if let Some(place) = record.was_put_back(item) {
        return Ok(PutBackOutcome::Restored(place));
    }
    let origin = record.origin(item).ok_or_else(|| {
        DustError::PutBack("DustFril does not know where this item was".to_owned())
    })?;
    let outcome = restore::put_back(&origin, choice).map_err(DustError::PutBack)?;
    if let PutBackOutcome::Restored(place) = &outcome {
        record.mark_put_back(item, place);
        // The item is back even when this cannot be noted.
        let _ = save(path, &records);
    }
    Ok(outcome)
}

fn clear_file(path: &Path) -> DustResult<()> {
    if !path.exists() {
        return Ok(());
    }

    // Validate the persisted document before removing it so malformed or
    // unsupported state remains an explicit error rather than being hidden by
    // the clear action.
    load_unlocked(path)?;

    match fs::remove_file(path) {
        Ok(()) => Ok(()),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(()),
        Err(error) => Err(error.into()),
    }
}

fn set_aside_file(path: &Path) -> DustResult<PathBuf> {
    match load_unlocked(path) {
        Err(DustError::DamagedHistory { .. }) => Ok(persist::set_aside(path)?),
        Err(error) => Err(error),
        Ok(_) => Err(DustError::Io(io::Error::other(
            "The activity history is readable, so it was not set aside",
        ))),
    }
}

fn decode(json: &[u8]) -> Result<(Vec<ActivityRecord>, bool), String> {
    let json_error = |error: serde_json::Error| error.to_string();
    let value: Value = serde_json::from_slice(json).map_err(json_error)?;

    if value.is_array() {
        let legacy_entries: Vec<CleanupHistoryEntry> =
            serde_json::from_value(value).map_err(json_error)?;
        let records = legacy_entries
            .into_iter()
            .enumerate()
            .map(|(index, entry)| entry.into_activity_record(format!("legacy-cleanup-{index}")))
            .collect();

        return Ok((records, true));
    }

    let history: ActivityHistoryFile = serde_json::from_value(value).map_err(json_error)?;

    if history.version != HISTORY_VERSION {
        return Err(format!(
            "Unsupported activity history version: {}",
            history.version
        ));
    }

    Ok((history.records, false))
}

fn save(path: &Path, records: &[ActivityRecord]) -> DustResult<()> {
    let history = ActivityHistoryFile {
        version: HISTORY_VERSION,
        records: records.to_vec(),
    };
    let json = serde_json::to_string_pretty(&history).map_err(json_error)?;
    persist::write_atomic(path, json.as_bytes())?;
    Ok(())
}

fn json_error(error: serde_json::Error) -> DustError {
    DustError::Io(io::Error::other(error))
}

#[cfg(test)]
mod tests {
    use fs2::FileExt;
    use serde_json::json;
    use tempfile::TempDir;

    use super::*;
    use crate::models::{
        ActivityKind, ActivityResult, Artifact, CleanupFailure, CleanupFailureReason,
        CleanupResult, Ecosystem, RiskLevel, ScanAccessSummary, SecurityFinding,
        SecurityFindingKind, SecurityReport,
    };

    fn activity(id: &str) -> ActivityRecord {
        ActivityRecord {
            id: id.to_owned(),
            timestamp: Utc::now(),
            kind: ActivityKind::Scan,
            result: ActivityResult::new(true, json!({"id": id})),
        }
    }

    fn cleanup_result() -> CleanupResult {
        CleanupResult {
            deleted_paths: vec!["target".into()],
            failed_paths: vec![CleanupFailure {
                path: "node_modules".into(),
                reason: CleanupFailureReason::NotFound,
            }],
            freed_size_bytes: 1024,
            ..CleanupResult::default()
        }
    }

    #[test]
    fn record_appends_versioned_activity_history() {
        let temp = TempDir::new().unwrap();
        let path = temp.path().join("history.json");
        let activity = ActivityRecord::cleanup(DeleteMode::Trash, &cleanup_result());

        record_to(&path, activity.clone()).unwrap();

        let history = load_unlocked(&path).unwrap();

        assert_eq!(history, vec![activity]);
        let file: Value = serde_json::from_str(&std::fs::read_to_string(path).unwrap()).unwrap();
        assert_eq!(file["version"], 1);
        assert_eq!(file["records"].as_array().unwrap().len(), 1);
    }

    #[test]
    fn activity_older_than_the_chosen_age_is_forgotten() {
        let temp = TempDir::new().unwrap();
        let path = temp.path().join("history.json");
        let aged = |id: &str, days| ActivityRecord {
            timestamp: Utc::now() - TimeDelta::days(days),
            ..activity(id)
        };
        let oldest = |days| Some(Utc::now() - TimeDelta::days(days));
        let ids = |records: Vec<ActivityRecord>| {
            records
                .into_iter()
                .map(|record| record.id)
                .collect::<Vec<_>>()
        };
        for record in [aged("old", 100), aged("recent", 40), aged("new", 1)] {
            append_record(&path, record, None).unwrap();
        }

        assert_eq!(
            ids(load_kept(&path, None).unwrap()),
            ["old", "recent", "new"]
        );
        assert_eq!(
            ids(load_kept(&path, oldest(90)).unwrap()),
            ["recent", "new"]
        );
        append_record(&path, activity("last"), oldest(30)).unwrap();
        assert_eq!(ids(load_unlocked(&path).unwrap()), ["new", "last"]);
    }

    #[test]
    fn clear_existing_history_removes_only_the_history_file() {
        let temp = TempDir::new().unwrap();
        let path = temp.path().join("history.json");
        let other_state = temp.path().join("artifact-snapshot.json");

        record_to(&path, activity("before-clear")).unwrap();
        fs::write(&other_state, "comparison state").unwrap();
        clear_file(&path).unwrap();

        assert!(!path.exists());
        assert_eq!(fs::read_to_string(other_state).unwrap(), "comparison state");
        assert!(load_unlocked(&path).unwrap().is_empty());
    }

    #[test]
    fn clear_missing_history_succeeds() {
        let temp = TempDir::new().unwrap();

        clear_file(&temp.path().join("history.json")).unwrap();
    }

    #[test]
    fn recording_after_clear_creates_new_history() {
        let temp = TempDir::new().unwrap();
        let path = temp.path().join("history.json");

        record_to(&path, activity("before-clear")).unwrap();
        clear_file(&path).unwrap();
        record_to(&path, activity("after-clear")).unwrap();

        let records = load_unlocked(&path).unwrap();
        assert_eq!(records.len(), 1);
        assert_eq!(records[0].id, "after-clear");
    }

    #[test]
    fn a_damaged_history_is_set_aside_and_recording_works_again() {
        let temp = TempDir::new().unwrap();
        let path = temp.path().join("history.json");
        let newer = br#"{"version": 99, "records": []}"#;

        for damaged in [b"".as_slice(), b"not json", b"\xff\xfe", newer] {
            fs::write(&path, damaged).unwrap();
            assert!(matches!(
                record_to(&path, activity("lost")),
                Err(DustError::DamagedHistory { .. })
            ));

            let kept = set_aside_file(&path).unwrap();

            assert_eq!(fs::read(kept).unwrap(), damaged);
            record_to(&path, activity("new")).unwrap();
            assert_eq!(load_unlocked(&path).unwrap().len(), 1);
        }
    }

    #[cfg(unix)]
    #[test]
    fn an_item_is_put_back_from_its_record() {
        let temp = TempDir::new().unwrap();
        let root = fs::canonicalize(temp.path()).unwrap();
        let path = root.join("history.json");
        // The shown path is redacted, so it cannot be used to find the item.
        let (old, trashed) = (root.join("token=abc"), root.join("trash"));
        fs::write(&trashed, "x").unwrap();
        let outcome = crate::models::CleanupItemOutcome {
            path: old.clone(),
            status: crate::models::CleanupItemStatus::MovedToTrash,
            planned_bytes: 1,
            reason: None,
            trash_path: Some(trashed.clone()),
            can_put_back: false,
        };
        let mut record = ActivityRecord::new(
            ActivityKind::Cleanup,
            ActivityResult::new(true, json!({"items": [{"path": "token=[REDACTED]"}]})),
        );
        record.remember_origins(&restore::origins(&[outcome]));
        let id = record.id.clone();
        record_to(&path, record).unwrap();
        let shown = || load_unlocked(&path).unwrap()[0].shown_details();
        assert_eq!(shown()["items"][0]["canPutBack"], true);
        assert!(!shown().to_string().contains("abc"));

        let put_back = |id: &str, item| put_back_from(&path, id, item, PutBackChoice::OldPlace);
        assert!(put_back("unknown", 0).is_err());
        assert!(put_back(&id, 1).is_err());
        assert!(trashed.exists());
        let outcome = put_back(&id, 0).unwrap();
        assert!(matches!(outcome, PutBackOutcome::Restored(_)));

        assert!(old.exists() && !trashed.exists());
        assert_eq!(shown()["items"][0]["putBack"], true);
        assert!(shown()["items"][0].get("canPutBack").is_none());
        // A list that is not up to date can ask again.
        let outcome = put_back(&id, 0).unwrap();
        assert!(matches!(outcome, PutBackOutcome::Restored(_)));
    }

    #[cfg(unix)]
    #[test]
    fn another_place_is_kept_exactly_but_shown_without_secrets() {
        let temp = TempDir::new().unwrap();
        let path = temp.path().join("history.json");
        let place = temp.path().join("token=abc (restored)");
        fs::write(temp.path().join("trash"), "x").unwrap();
        let mut record = ActivityRecord::new(
            ActivityKind::Cleanup,
            ActivityResult::new(true, json!({"items": [{"path": "token=[REDACTED]"}]})),
        );
        record.remember_origins(&restore::origins(&[crate::models::CleanupItemOutcome {
            path: temp.path().join("token=abc"),
            status: crate::models::CleanupItemStatus::MovedToTrash,
            planned_bytes: 1,
            reason: None,
            trash_path: Some(temp.path().join("trash")),
            can_put_back: false,
        }]));
        record.mark_put_back(0, &place);
        record_to(&path, record).unwrap();

        let record = &load_unlocked(&path).unwrap()[0];
        assert_eq!(record.was_put_back(0), Some(place));
        let shown = record.shown_details();
        assert!(shown["items"][0]["putBackAt"].is_string());
        assert!(!shown.to_string().contains("abc"), "{shown}");
    }

    #[test]
    fn records_from_before_items_could_be_put_back_are_read() {
        let temp = TempDir::new().unwrap();
        let path = temp.path().join("history.json");
        let old = ActivityRecord::cleanup(DeleteMode::Trash, &cleanup_result());
        record_to(&path, old.clone()).unwrap();

        assert_eq!(
            load_unlocked(&path).unwrap()[0].shown_details(),
            old.result.details
        );
        let error = put_back_from(&path, &old.id, 0, PutBackChoice::OldPlace).unwrap_err();
        assert!(error.to_string().contains("does not know"));
    }

    #[test]
    fn a_readable_or_missing_history_is_not_set_aside() {
        let temp = TempDir::new().unwrap();
        let path = temp.path().join("history.json");
        assert!(set_aside_file(&path).is_err());

        record_to(&path, activity("kept")).unwrap();
        assert!(set_aside_file(&path).is_err());

        assert_eq!(load_unlocked(&path).unwrap()[0].id, "kept");
    }

    #[test]
    fn clearing_malformed_history_reports_an_explicit_error() {
        let temp = TempDir::new().unwrap();
        let path = temp.path().join("history.json");

        fs::write(&path, "not valid json").unwrap();

        let error = clear_file(&path).unwrap_err().to_string();
        assert!(error.contains("expected") || error.contains("JSON"));
        assert!(path.exists());
    }

    #[test]
    fn retention_keeps_the_newest_records_and_preserves_order() {
        let temp = TempDir::new().unwrap();
        let path = temp.path().join("history.json");
        let records = (0..=MAX_HISTORY_RECORDS)
            .map(|index| activity(&format!("record-{index:03}")))
            .collect::<Vec<_>>();

        save(&path, &records).unwrap();
        record_to(&path, activity("newest")).unwrap();

        let records = load_unlocked(&path).unwrap();
        assert_eq!(records.len(), MAX_HISTORY_RECORDS);
        assert_eq!(records.first().unwrap().id, "record-002");
        assert_eq!(records.last().unwrap().id, "newest");
        assert!(
            records
                .windows(2)
                .all(|pair| pair[0].id < pair[1].id || pair[1].id == "newest")
        );
    }

    #[test]
    fn legacy_cleanup_history_is_loaded_and_migrated() {
        let temp = TempDir::new().unwrap();
        let path = temp.path().join("history.json");
        let executed_at: DateTime<Utc> = "2026-01-02T03:04:05Z".parse().unwrap();
        let legacy = vec![CleanupHistoryEntry {
            executed_at,
            mode: DeleteMode::Permanent,
            freed_size_bytes: 2048,
            deleted_paths: vec!["build".into()],
            failed_paths: vec!["target".into()],
        }];
        std::fs::write(&path, serde_json::to_string(&legacy).unwrap()).unwrap();

        let history = load_unlocked(&path).unwrap();

        assert_eq!(history.len(), 1);
        assert_eq!(history[0].id, "legacy-cleanup-0");
        assert_eq!(history[0].timestamp, executed_at);
        assert_eq!(history[0].kind, crate::models::ActivityKind::Cleanup);
        assert!(!history[0].result.success);
        assert_eq!(history[0].result.details["freed"], 2048);
        assert_eq!(history[0].result.details["mode"], "permanent");
        assert_eq!(history[0].result.details["deleted"][0], "build");
        assert_eq!(history[0].result.details["failed"][0]["path"], "target");

        let migrated: Value =
            serde_json::from_str(&std::fs::read_to_string(path).unwrap()).unwrap();
        assert_eq!(migrated["version"], 1);
        assert!(migrated["records"].is_array());
    }

    #[test]
    fn recording_after_migration_preserves_legacy_entries() {
        let temp = TempDir::new().unwrap();
        let path = temp.path().join("history.json");
        let legacy = vec![CleanupHistoryEntry {
            executed_at: Utc::now(),
            mode: DeleteMode::Trash,
            freed_size_bytes: 1,
            deleted_paths: vec![],
            failed_paths: vec![],
        }];
        std::fs::write(&path, serde_json::to_string(&legacy).unwrap()).unwrap();

        record_to(
            &path,
            ActivityRecord::new(
                ActivityKind::Scan,
                ActivityResult::new(
                    true,
                    json!({"path": "/workspace", "artifacts": 0, "size": 0}),
                ),
            ),
        )
        .unwrap();

        assert_eq!(load_unlocked(&path).unwrap().len(), 2);
    }

    #[test]
    fn corrupted_history_is_reported_without_overwriting_the_file() {
        let temp = TempDir::new().unwrap();
        let path = temp.path().join("history.json");
        let original = "{not valid json";
        std::fs::write(&path, original).unwrap();

        let result = load_unlocked(&path);

        assert!(matches!(result, Err(DustError::DamagedHistory { .. })));
        assert_eq!(std::fs::read_to_string(path).unwrap(), original);
    }

    #[test]
    fn unsupported_history_version_is_rejected() {
        let temp = TempDir::new().unwrap();
        let path = temp.path().join("history.json");
        std::fs::write(&path, r#"{"version":2,"records":[]}"#).unwrap();

        let result = load_unlocked(&path);

        assert!(
            matches!(result, Err(DustError::DamagedHistory { reason, .. }) if reason.contains("Unsupported activity history version: 2"))
        );
    }

    #[test]
    fn save_replaces_history_without_leaving_a_temporary_file() {
        let temp = TempDir::new().unwrap();
        let path = temp.path().join("history.json");
        let activity = ActivityRecord::new(
            ActivityKind::Scan,
            ActivityResult::new(true, json!({"artifacts": 0})),
        );

        record_to(&path, activity).unwrap();

        let files = std::fs::read_dir(temp.path())
            .unwrap()
            .map(|entry| entry.unwrap().file_name())
            .collect::<Vec<_>>();
        assert!(files.iter().any(|file| file == "history.json"));
        assert!(
            files
                .iter()
                .all(|file| file == "history.json" || file == ".history.json.lock")
        );
    }

    #[test]
    fn scan_activity_contains_target_summary() {
        let scan = ScanResult {
            artifacts: vec![Artifact::new("target".into(), Ecosystem::Rust)],
            ..ScanResult::default()
        };

        let activity = ActivityRecord::scan(Path::new("/workspace"), &scan, 4096);

        assert_eq!(activity.kind, ActivityKind::Scan);
        assert_eq!(activity.result.details["path"], "/workspace");
        assert_eq!(activity.result.details["artifacts"], 1);
        assert_eq!(activity.result.details["size"], 4096);
    }

    #[test]
    fn scan_access_summary_survives_history_reload() {
        let temp = TempDir::new().unwrap();
        let path = temp.path().join("history.json");
        let mut access_summary = ScanAccessSummary::new("/workspace");
        access_summary.directories_visited = 2;
        access_summary.files_inspected = 1;
        access_summary.metadata_files_inspected = 1;
        access_summary.artifact_candidates = 1;

        let scan = ScanResult {
            artifacts: vec![Artifact::new("/workspace/target".into(), Ecosystem::Rust)],
            projects: vec![],
            access_summary,
        };
        record_to(
            &path,
            ActivityRecord::scan(Path::new("/workspace"), &scan, 1024),
        )
        .unwrap();

        let records = load_unlocked(&path).unwrap();

        assert_eq!(records.len(), 1);
        assert_eq!(
            records[0].result.details["accessSummary"]["directoriesVisited"],
            2
        );
        assert_eq!(
            records[0].result.details["accessSummary"]["artifactCandidates"],
            1
        );
    }

    #[test]
    fn failed_scan_access_summary_survives_history_reload() {
        let temp = TempDir::new().unwrap();
        let path = temp.path().join("history.json");
        let mut access_summary = ScanAccessSummary::new("/workspace");
        access_summary.record_failure(Path::new("/workspace/restricted"), "permission denied");

        record_to(
            &path,
            ActivityRecord::scan_failure_with_summary(
                Path::new("/workspace"),
                "I/O error: permission denied",
                &access_summary,
            ),
        )
        .unwrap();

        let records = load_unlocked(&path).unwrap();

        assert_eq!(records.len(), 1);
        assert!(!records[0].result.success);
        assert_eq!(records[0].result.details["accessSummary"]["failures"], 1);
        assert_eq!(
            records[0].result.details["accessSummary"]["failureSamples"][0]["path"],
            "restricted"
        );
    }

    #[test]
    fn scan_history_does_not_persist_unrelated_source_contents() {
        let workspace = TempDir::new().unwrap();
        let source_contents = "unique source contents must stay out of history";
        std::fs::write(workspace.path().join("source.rs"), source_contents).unwrap();
        let scan = crate::api::scan(workspace.path(), &[]).unwrap();
        let activity = ActivityRecord::scan(workspace.path(), &scan, 0);

        let serialized = serde_json::to_string(&activity).unwrap();

        assert!(!serialized.contains(source_contents));
        assert!(!serialized.contains("source.rs"));
    }

    #[test]
    fn cleanup_activity_marks_partial_failure() {
        let activity = ActivityRecord::cleanup(DeleteMode::Trash, &cleanup_result());

        assert!(!activity.result.success);
        assert_eq!(activity.result.details["deleted"][0], "target");
        assert_eq!(activity.result.details["failed"][0]["path"], "node_modules");
    }

    #[test]
    fn cleanup_activity_records_success_without_items() {
        let activity = ActivityRecord::cleanup(DeleteMode::Trash, &CleanupResult::default());

        assert!(activity.result.success);
        assert!(
            activity.result.details["deleted"]
                .as_array()
                .unwrap()
                .is_empty()
        );
        assert!(
            activity.result.details["failed"]
                .as_array()
                .unwrap()
                .is_empty()
        );
        assert_eq!(activity.result.details["freed"], 0);
    }

    #[test]
    fn failed_operations_are_reloadable_activity_records() {
        let temp = TempDir::new().unwrap();
        let path = temp.path().join("history.json");

        record_to(
            &path,
            ActivityRecord::scan_failure(Path::new("/workspace"), "scan failed"),
        )
        .unwrap();
        record_to(
            &path,
            ActivityRecord::cleanup_failure(DeleteMode::Permanent, "cleanup failed"),
        )
        .unwrap();

        let records = load_unlocked(&path).unwrap();

        assert_eq!(records.len(), 2);
        assert!(!records[0].result.success);
        assert!(!records[1].result.success);
        assert_eq!(records[0].kind, ActivityKind::Scan);
        assert_eq!(records[1].kind, ActivityKind::Cleanup);
    }

    #[cfg(unix)]
    #[test]
    fn replacement_failure_keeps_existing_valid_history() {
        use std::os::unix::fs::PermissionsExt;

        let temp = TempDir::new().unwrap();
        let path = temp.path().join("history.json");
        let activity = ActivityRecord::new(
            ActivityKind::Scan,
            ActivityResult::new(true, json!({"artifacts": 0})),
        );
        record_to(&path, activity.clone()).unwrap();
        let original = std::fs::read_to_string(&path).unwrap();

        let set_mode = |mode| {
            std::fs::set_permissions(temp.path(), std::fs::Permissions::from_mode(mode)).unwrap();
        };
        set_mode(0o500);
        let result = save(&path, &[]);
        set_mode(0o700);

        // Root ignores directory permissions, so the write can succeed there.
        if result.is_err() {
            assert_eq!(std::fs::read_to_string(path).unwrap(), original);
        }
    }

    #[test]
    fn failed_save_cleans_temporary_file_without_touching_destination() {
        let temp = TempDir::new().unwrap();
        let destination = temp.path().join("history-directory");
        std::fs::create_dir(&destination).unwrap();
        let activity = ActivityRecord::new(
            ActivityKind::Scan,
            ActivityResult::new(true, json!({"artifacts": 0})),
        );

        let result = save(&destination, &[activity]);

        assert!(result.is_err());
        assert!(destination.is_dir());
        assert_eq!(
            std::fs::read_dir(temp.path())
                .unwrap()
                .filter_map(Result::ok)
                .filter(|entry| entry.file_name().to_string_lossy().contains(".tmp"))
                .count(),
            0
        );
    }

    #[test]
    fn concurrent_appends_remain_parseable_and_lossless() {
        let temp = TempDir::new().unwrap();
        let path = std::sync::Arc::new(temp.path().join("history.json"));
        let workers = 12;

        let handles = (0..workers)
            .map(|index| {
                let path = std::sync::Arc::clone(&path);
                std::thread::spawn(move || {
                    record_to(
                        &path,
                        ActivityRecord::new(
                            ActivityKind::Scan,
                            ActivityResult::new(true, json!({"worker": index})),
                        ),
                    )
                    .unwrap();
                })
            })
            .collect::<Vec<_>>();

        for handle in handles {
            handle.join().unwrap();
        }

        let records = load_unlocked(&path).unwrap();
        assert_eq!(records.len(), workers);
        assert!(records.iter().all(|record| record.result.success));
    }

    #[test]
    fn history_file_lock_serializes_clear_and_append_across_processes() {
        let temp = TempDir::new().unwrap();
        let path = temp.path().join("history.json");
        record_to(&path, activity("before-clear")).unwrap();

        let ready_path = temp.path().join("child-ready");
        let child_done_path = temp.path().join("child-done");
        let parent_lock = persist::open_lock(&path).unwrap();
        parent_lock.lock_exclusive().unwrap();

        let mut child = std::process::Command::new(std::env::current_exe().unwrap())
            .args([
                "--exact",
                "history::tests::history_lock_child_appends",
                "--nocapture",
            ])
            .env("DUSTFRIL_HISTORY_LOCK_PATH", &path)
            .env("DUSTFRIL_HISTORY_LOCK_READY", &ready_path)
            .env("DUSTFRIL_HISTORY_LOCK_DONE", &child_done_path)
            .spawn()
            .unwrap();

        for _ in 0..200 {
            if ready_path.exists() {
                break;
            }
            std::thread::sleep(std::time::Duration::from_millis(10));
        }
        if !ready_path.exists() {
            parent_lock.unlock().unwrap();
            child.kill().unwrap();
            child.wait().unwrap();
            panic!("child process did not start");
        }
        if child_done_path.exists() {
            parent_lock.unlock().unwrap();
            child.wait().unwrap();
            panic!("child process acquired the history lock too early");
        }

        clear_file(&path).unwrap();
        parent_lock.unlock().unwrap();

        let status = child.wait().unwrap();
        assert!(status.success());
        assert!(child_done_path.exists());

        let records = load_unlocked(&path).unwrap();
        assert_eq!(records.len(), 1);
        assert_eq!(records[0].id, "after-clear");
    }

    #[test]
    fn history_lock_child_appends() {
        let Some(path) = std::env::var_os("DUSTFRIL_HISTORY_LOCK_PATH") else {
            return;
        };
        let ready_path = std::env::var_os("DUSTFRIL_HISTORY_LOCK_READY").unwrap();
        let done_path = std::env::var_os("DUSTFRIL_HISTORY_LOCK_DONE").unwrap();
        let path = PathBuf::from(path);

        fs::write(ready_path, "ready").unwrap();
        persist::with_lock(&path, || {
            append_record(&path, activity("after-clear"), None)
        })
        .unwrap();
        fs::write(done_path, "done").unwrap();
    }

    #[test]
    fn security_activity_is_persisted_as_one_reloadable_unified_record() {
        let temp = TempDir::new().unwrap();
        let path = temp.path().join("history.json");
        let report = SecurityReport {
            findings: vec![SecurityFinding::new(
                temp.path().join("package.json"),
                SecurityFindingKind::MissingLockfile,
                None,
                RiskLevel::High,
                None,
                "Expected lockfile is missing.",
            )],
            ..SecurityReport::default()
        };

        record_to(
            &path,
            ActivityRecord::security(temp.path(), &[Ecosystem::Node], &report),
        )
        .unwrap();

        let records = load_unlocked(&path).unwrap();

        assert_eq!(records.len(), 1);
        assert_eq!(records[0].kind, ActivityKind::Security);
        assert_eq!(records[0].result.details["findingCount"], 1);
        assert_eq!(records[0].result.details["highestRisk"], "High");
        assert_eq!(
            records[0].result.details["findings"][0]["source"],
            "package.json"
        );
    }

    fn record_to(path: &Path, activity: ActivityRecord) -> DustResult<()> {
        persist::with_lock(path, || append_record(path, activity, None))
    }
}
