use std::path::Path;

use dustfril_core::{
    api,
    error::DustError,
    models::{ActivityKind, ActivityRecord, ActivityResult, Ecosystem, ScanResult, SecurityReport},
};
use serde::Serialize;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ActivityRecordDto {
    pub id: String,
    pub timestamp_ms: u64,
    pub kind: String,
    pub result: ActivityResult,
}

/// Records a completed scan for the desktop activity log.
pub fn record_scan(
    target_path: &Path,
    result: &ScanResult,
    total_size_bytes: u64,
) -> Result<(), String> {
    api::history::record_scan(target_path, result, total_size_bytes)
        .map_err(|error| error.to_string())
}

/// Records a scan that failed before producing a scan result.
pub fn record_scan_failure(target_path: &Path, reason: &str) -> Result<(), String> {
    api::history::record_scan_failure(target_path, reason).map_err(|error| error.to_string())
}

/// Records a cleanup that failed before producing a cleanup result.
/// Records one explicit security scan for the desktop activity log.
pub fn record_security_scan(
    target_path: &Path,
    ecosystems: &[Ecosystem],
    report: &SecurityReport,
) -> Result<(), String> {
    api::history::record_security_scan(target_path, ecosystems, report)
        .map_err(|error| error.to_string())
}

/// Records a failed explicit security scan for the desktop activity log.
pub fn record_security_failure(
    target_path: &Path,
    ecosystems: &[Ecosystem],
    reason: &str,
) -> Result<(), String> {
    api::history::record_security_failure(target_path, ecosystems, reason)
        .map_err(|error| error.to_string())
}

pub fn load_entries() -> Result<Vec<ActivityRecordDto>, String> {
    api::history::load_all()
        .map_err(|error| error.to_string())?
        .into_iter()
        .rev()
        .map(activity_record_to_dto)
        .collect()
}

/// Why the history cannot be understood. Other errors are not damage, because
/// moving the file would not solve them.
pub fn damage() -> Option<String> {
    match api::history::load_all() {
        Err(error @ DustError::DamagedHistory { .. }) => Some(error.to_string()),
        _ => None,
    }
}

pub fn clear() -> Result<(), String> {
    api::history::clear().map_err(|error| error.to_string())
}

fn activity_record_to_dto(entry: ActivityRecord) -> Result<ActivityRecordDto, String> {
    let timestamp_ms = entry
        .timestamp
        .timestamp_millis()
        .try_into()
        .map_err(|error| format!("Invalid timestamp: {error}"))?;

    let result = ActivityResult::new(entry.result.success, entry.shown_details());

    Ok(ActivityRecordDto {
        id: entry.id,
        timestamp_ms,
        kind: activity_kind_to_string(entry.kind),
        result,
    })
}

fn activity_kind_to_string(kind: ActivityKind) -> String {
    match kind {
        ActivityKind::Scan => "Scan".to_string(),
        ActivityKind::Cleanup => "Cleanup".to_string(),
        ActivityKind::Security => "Security".to_string(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn activity_record_conversion_preserves_kind_and_result() {
        let entry = ActivityRecord::new(
            ActivityKind::Security,
            ActivityResult::new(true, json!({"warnings": 0})),
        );

        let dto = activity_record_to_dto(entry).unwrap();

        assert_eq!(dto.kind, "Security");
        assert!(dto.timestamp_ms > 0);
        assert_eq!(dto.result.details["warnings"], 0);
    }
}
