/// Formats a byte count in decimal units, which is how Finder shows sizes.
pub fn format_size(bytes: u64) -> String {
    const UNITS: [&str; 4] = ["TB", "GB", "MB", "KB"];

    let mut size = 1_000_u64.pow(4);
    for unit in UNITS {
        if bytes >= size {
            return format!("{:.2} {unit}", bytes as f64 / size as f64);
        }
        size /= 1_000;
    }
    format!("{bytes} B")
}

#[test]
fn sizes_use_decimal_units() {
    for (bytes, expected) in [
        (0, "0 B"),
        (999, "999 B"),
        (1_000, "1.00 KB"),
        (1_500_000, "1.50 MB"),
        (1_000_000_000, "1.00 GB"),
        (1 << 30, "1.07 GB"),
        (1_000_000_000_000, "1.00 TB"),
    ] {
        assert_eq!(format_size(bytes), expected);
    }
}
