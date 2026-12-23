//! Writes a report to a file the user chose. Nothing is sent anywhere.

use std::path::Path;

use directories::BaseDirs;
use serde::Serialize;
use serde_json::Value;

use crate::{
    error::{DustError, DustResult},
    persist,
};

/// Writes `report` as JSON. Locations are shortened to their last part unless
/// `include_locations` is set, so a shared report does not describe the disk.
pub fn write_json(path: &Path, report: &impl Serialize, include_locations: bool) -> DustResult<()> {
    let mut report = serde_json::to_value(report)
        .map_err(|error| DustError::Io(std::io::Error::other(error)))?;
    if !include_locations {
        let home = BaseDirs::new().map(|dirs| dirs.home_dir().display().to_string());
        shorten(&mut report, home.as_deref());
    }
    let mut content = serde_json::to_vec_pretty(&report)
        .map_err(|error| DustError::Io(std::io::Error::other(error)))?;
    content.push(b'\n');
    persist::write_atomic(path, &content)?;
    Ok(())
}

fn shorten(value: &mut Value, home: Option<&str>) {
    match value {
        Value::String(text) => {
            let path = Path::new(text.as_str());
            if path.is_absolute() {
                *text = path.file_name().map_or_else(
                    || "/".to_owned(),
                    |name| name.to_string_lossy().into_owned(),
                );
            } else if let Some(home) = home {
                *text = text.replace(home, "~");
            }
        }
        Value::Array(items) => items.iter_mut().for_each(|item| shorten(item, home)),
        Value::Object(fields) => {
            // Some reports are keyed by location.
            let entries = std::mem::take(fields);
            for (key, mut item) in entries {
                shorten(&mut item, home);
                let mut name = Value::String(key);
                shorten(&mut name, home);
                if let Value::String(name) = name {
                    fields.insert(name, item);
                }
            }
        }
        _ => {}
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn locations_are_written_only_on_request() {
        let root = tempfile::tempdir().unwrap();
        let file = root.path().join("report.json");
        let home = BaseDirs::new().unwrap().home_dir().display().to_string();
        let location = root.path().join("private/app").display().to_string();
        let report = json!({
            "path": location,
            "note": format!("Set in {home}/settings"),
            "bytes": 5,
            "by": { location.clone(): [location] },
        });

        write_json(&file, &report, false).unwrap();
        let written = std::fs::read_to_string(&file).unwrap();
        assert!(
            !written.contains("private") && !written.contains(&home),
            "{written}"
        );
        assert_eq!(
            serde_json::from_str::<Value>(&written).unwrap(),
            json!({"path": "app", "note": "Set in ~/settings", "bytes": 5, "by": {"app": ["app"]}})
        );

        write_json(&file, &report, true).unwrap();
        let written = std::fs::read_to_string(&file).unwrap();
        assert_eq!(serde_json::from_str::<Value>(&written).unwrap(), report);
    }
}
