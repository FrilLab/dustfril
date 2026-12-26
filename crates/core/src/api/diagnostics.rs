//! Facts for a problem report. Nothing in them names a file, a folder, a
//! project, or the user, and nothing is sent anywhere.

use std::collections::BTreeMap;

use serde::Serialize;

use crate::{
    history,
    models::{ActivityRecord, Preferences},
    persist, workspaces,
};

/// State files of DustFril, which are named here because a listing could hold
/// other names.
const STATE_FILES: &[&str] = &[
    "history.json",
    "workspaces.json",
    "artifact-snapshots.json",
    "dependency-baseline.json",
    "integrity-baseline.json",
];

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Diagnostics {
    pub version: &'static str,
    pub os: &'static str,
    pub arch: &'static str,
    pub preferences: Option<PreferenceCounts>,
    /// Activities by kind and outcome, or `None` when the history is damaged.
    pub activities: Option<BTreeMap<String, u64>>,
    /// Bytes of each state file that exists.
    pub state_bytes: BTreeMap<&'static str, u64>,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct PreferenceCounts {
    pub workspaces: usize,
    pub exclusions: usize,
    pub kept: usize,
    pub thresholds: usize,
    pub history_days: Option<u32>,
}

pub fn collect() -> Diagnostics {
    let directory = persist::data_directory().ok();
    describe(
        workspaces::load().ok(),
        history::load_all().ok().as_deref(),
        STATE_FILES
            .iter()
            .filter_map(|name| {
                let size = directory.as_ref()?.join(name).metadata().ok()?.len();
                Some((*name, size))
            })
            .collect(),
    )
}

fn describe(
    preferences: Option<Preferences>,
    activities: Option<&[ActivityRecord]>,
    state_bytes: BTreeMap<&'static str, u64>,
) -> Diagnostics {
    Diagnostics {
        version: env!("CARGO_PKG_VERSION"),
        os: std::env::consts::OS,
        arch: std::env::consts::ARCH,
        preferences: preferences.map(|preferences| PreferenceCounts {
            workspaces: preferences.workspaces.len(),
            exclusions: preferences.exclusions.len(),
            kept: preferences.kept.len(),
            thresholds: preferences.thresholds.len(),
            history_days: preferences.history_days,
        }),
        activities: activities.map(count),
        state_bytes,
    }
}

fn count(records: &[ActivityRecord]) -> BTreeMap<String, u64> {
    let mut counts = BTreeMap::new();
    for record in records {
        let outcome = if record.result.success {
            "ok"
        } else {
            "failed"
        };
        *counts
            .entry(format!("{} {outcome}", record.kind.as_str()))
            .or_default() += 1;
    }
    counts
}

#[cfg(test)]
mod tests {
    use std::path::Path;

    use super::*;

    #[test]
    fn a_report_counts_things_without_naming_them() {
        let secret = Path::new("/Users/someone/secret");
        let preferences = Preferences {
            exclusions: vec![secret.to_path_buf()],
            kept: vec![secret.to_path_buf()],
            ..Preferences::default()
        };
        let records = [
            ActivityRecord::scan_failure(secret, "No access"),
            ActivityRecord::scan_failure(secret, "No access"),
        ];

        let diagnostics = describe(
            Some(preferences),
            Some(&records),
            BTreeMap::from([("history.json", 10)]),
        );

        let counted = diagnostics.preferences.as_ref().unwrap();
        assert_eq!((counted.exclusions, counted.kept), (1, 1));
        assert_eq!(
            diagnostics.activities,
            Some(BTreeMap::from([("scan failed".to_owned(), 2)]))
        );
        let report = serde_json::to_string(&diagnostics).unwrap();
        for private in ["someone", "secret", "/"] {
            assert!(!report.contains(private), "{report}");
        }
    }

    #[test]
    fn damaged_state_is_not_reported_as_empty() {
        let diagnostics = describe(None, None, BTreeMap::new());

        assert_eq!(diagnostics.preferences, None);
        assert_eq!(diagnostics.activities, None);
    }
}
