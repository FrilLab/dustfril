use std::time::SystemTime;

use dustfril_core::models::Timestamp;

/// Formats a filesystem timestamp for display in the local timezone.
pub fn format_modified(modified: Option<SystemTime>) -> String {
    modified.and_then(Timestamp::from_system_time).map_or_else(
        || "Unknown".to_owned(),
        |modified| modified.format_local("%Y-%m-%d %H:%M:%S"),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn format_modified_returns_unknown_for_missing_timestamp() {
        assert_eq!(format_modified(None), "Unknown");
    }

    #[test]
    fn format_modified_returns_timestamp_string() {
        let formatted = format_modified(Some(SystemTime::UNIX_EPOCH));

        assert_eq!(formatted.len(), 19);
        assert_eq!(&formatted[4..5], "-");
        assert_eq!(&formatted[7..8], "-");
        assert_eq!(&formatted[10..11], " ");
        assert_eq!(&formatted[13..14], ":");
        assert_eq!(&formatted[16..17], ":");
    }
}
