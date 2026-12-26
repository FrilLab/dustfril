//! Runs the real program and reads what it writes.

use std::{fs, path::Path, process::Command};

use serde_json::Value;

fn dfr(home: &Path, arguments: &[&str]) -> (bool, String, String) {
    let mut command = Command::new(env!("CARGO_BIN_EXE_dfr"));
    command.env_clear().env("HOME", home).args(arguments);
    // Without it a coverage run writes its data into the source folder.
    if let Some(profile) = std::env::var_os("LLVM_PROFILE_FILE") {
        command.env("LLVM_PROFILE_FILE", profile);
    }
    let output = command.output().unwrap();
    (
        output.status.success(),
        String::from_utf8(output.stdout).unwrap(),
        String::from_utf8(output.stderr).unwrap(),
    )
}

fn project(root: &Path, name: &str) {
    let target = root.join(name).join("target");
    fs::create_dir_all(&target).unwrap();
    fs::write(
        root.join(name).join("Cargo.toml"),
        format!("[package]\nname = \"{name}\"\nversion = \"0.1.0\"\n"),
    )
    .unwrap();
    fs::write(
        target.join("CACHEDIR.TAG"),
        "Signature: 8a477f597d28d172789f06886806bc55",
    )
    .unwrap();
    fs::write(target.join("lib.a"), vec![1; 4096]).unwrap();
}

#[test]
fn reports_are_written_without_locations_unless_asked() {
    let temp = tempfile::tempdir().unwrap();
    let home = temp.path().join("home");
    let work = temp.path().join("work");
    fs::create_dir_all(&home).unwrap();
    project(&work, "app");
    let (root, file) = (work.to_str().unwrap(), temp.path().join("report.json"));
    let analyze = ["analyze", root, "--json", file.to_str().unwrap()];

    assert!(dfr(&home, &analyze).0);
    let report = fs::read_to_string(&file).unwrap();
    assert!(!report.contains(root), "{report}");
    let report: Value = serde_json::from_str(&report).unwrap();
    assert_eq!(report["artifacts"].as_array().unwrap().len(), 1);

    assert!(dfr(&home, &[&analyze[..], &["--include-paths"]].concat()).0);
    assert!(fs::read_to_string(&file).unwrap().contains("app/target"));
}

#[test]
fn the_history_stays_json_for_scripts() {
    let temp = tempfile::tempdir().unwrap();
    let home = temp.path().join("home");
    let work = temp.path().join("work");
    fs::create_dir_all(&home).unwrap();
    project(&work, "app");
    assert!(dfr(&home, &["analyze", work.to_str().unwrap()]).0);

    let (_, piped, _) = dfr(&home, &["history"]);
    let records: Value = serde_json::from_str(&piped).unwrap();
    assert_eq!(records.as_array().unwrap().len(), 1);
    assert_eq!(dfr(&home, &["history", "--json"]).1, piped);

    let (_, table, _) = dfr(&home, &["history", "--table"]);
    assert_eq!(table.lines().count(), 1);
    assert!(table.contains("1 artifacts"), "{table}");
}

#[test]
fn vulnerabilities_are_not_looked_up_without_the_option() {
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path().to_str().unwrap();

    let (succeeded, output, errors) = dfr(temp.path(), &["security", "vulnerabilities", root]);

    assert!(!succeeded && output.is_empty(), "{output}");
    assert!(errors.contains("Nothing was sent"), "{errors}");
}
