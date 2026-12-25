use std::io::IsTerminal;

use chrono::Local;
use dustfril_core::{
    api,
    error::DustError,
    models::{ActivityKind, ActivityRecord},
};
use serde_json::Value;

use crate::{cli::HistoryArgs, format::format_size};

/// Loads and prints the same unified activity records used by the desktop app.
pub fn execute(args: &HistoryArgs) -> bool {
    if args.recover {
        return recover();
    }
    let records = match api::history::load_all() {
        Ok(records) => records,
        Err(error @ DustError::DamagedHistory { .. }) => {
            eprintln!("{error}");
            eprintln!("Run `dfr history --recover` to keep this file and start a new history.");
            return false;
        }
        Err(error) => {
            eprintln!("Failed to load activity history: {error}");
            return false;
        }
    };

    // Scripts that read the records keep getting JSON.
    if args.table || (!args.json && std::io::stdout().is_terminal()) {
        print_table(&records);
        return true;
    }

    match serde_json::to_string_pretty(&records) {
        Ok(json) => {
            println!("{json}");
            true
        }
        Err(error) => {
            eprintln!("Failed to format activity history: {error}");
            false
        }
    }
}

fn recover() -> bool {
    match api::history::set_aside_damaged() {
        Ok(kept) => {
            println!("The damaged history was kept as {}.", kept.display());
            println!("New activity is recorded again.");
            true
        }
        Err(error) => {
            eprintln!("The history was not set aside: {error}");
            false
        }
    }
}

fn print_table(records: &[ActivityRecord]) {
    if records.is_empty() {
        println!("No activity yet.");
        return;
    }
    for record in records {
        println!(
            "{}  {:<8}  {}",
            record
                .timestamp
                .with_timezone(&Local)
                .format("%Y-%m-%d %H:%M"),
            record.kind.as_str(),
            describe(record)
        );
    }
}

/// One line about a record. Details that an older version did not save are
/// left out.
fn describe(record: &ActivityRecord) -> String {
    let details = &record.result.details;
    let text = |name: &str| details.get(name).and_then(Value::as_str);
    let count = |name: &str| match details.get(name) {
        Some(Value::Array(items)) => Some(items.len() as u64),
        Some(value) => value.as_u64(),
        None => None,
    };
    let size = |name: &str| count(name).filter(|bytes| *bytes > 0).map(format_size);
    let mut parts = Vec::new();
    match record.kind {
        ActivityKind::Scan => {
            parts.extend(count("artifacts").map(|count| format!("{count} artifacts")));
            parts.extend(count("size").map(format_size));
        }
        ActivityKind::Cleanup => {
            parts.extend(count("deleted").map(|count| format!("{count} removed")));
            parts.extend(
                count("failed")
                    .filter(|count| *count > 0)
                    .map(|count| format!("{count} failed")),
            );
            parts.extend(size("trashed").map(|size| format!("{size} moved to Trash")));
            parts.extend(size("freed").map(|size| format!("{size} freed")));
        }
        ActivityKind::Security => {
            parts.extend(count("findingCount").map(|count| format!("{count} findings")));
        }
    }
    if !record.result.success {
        parts.insert(0, "not completed".to_owned());
    }
    parts.extend(text("reason").map(str::to_owned));
    parts.extend(text("path").or_else(|| text("target")).map(str::to_owned));
    parts.join(", ")
}

#[cfg(test)]
mod tests {
    use dustfril_core::models::ActivityResult;
    use serde_json::json;

    use super::*;

    #[test]
    fn a_record_is_described_in_one_line() {
        let line = |kind, success, details| {
            describe(&ActivityRecord::new(
                kind,
                ActivityResult::new(success, details),
            ))
        };

        assert_eq!(
            line(
                ActivityKind::Scan,
                true,
                json!({"path": "~/a", "artifacts": 2, "size": 3_000_000})
            ),
            "2 artifacts, 3.00 MB, ~/a"
        );
        assert_eq!(
            line(
                ActivityKind::Cleanup,
                false,
                json!({"deleted": ["a"], "failed": [{"path": "b"}], "trashed": 5000, "freed": 0, "target": "~/a"})
            ),
            "not completed, 1 removed, 1 failed, 5.00 KB moved to Trash, ~/a"
        );
        // Written by another version.
        assert_eq!(line(ActivityKind::Cleanup, true, json!({})), "");
    }
}
