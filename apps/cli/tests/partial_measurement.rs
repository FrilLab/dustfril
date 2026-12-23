//! Runs the real program against a folder it cannot read completely.
#![cfg(unix)]

use std::{
    fs,
    os::unix::fs::PermissionsExt,
    path::Path,
    process::Command,
    time::{Duration, SystemTime},
};

fn dfr(home: &Path, arguments: &[&str]) -> String {
    let mut command = Command::new(env!("CARGO_BIN_EXE_dfr"));
    command.env_clear().env("HOME", home).args(arguments);
    // Without it a coverage run writes its data into the source folder.
    if let Some(profile) = std::env::var_os("LLVM_PROFILE_FILE") {
        command.env("LLVM_PROFILE_FILE", profile);
    }
    let output = command.output().unwrap();
    format!(
        "{}{}",
        String::from_utf8_lossy(&output.stdout),
        String::from_utf8_lossy(&output.stderr)
    )
}

#[test]
fn an_unreadable_folder_is_reported_and_not_selected() {
    let root = tempfile::tempdir().unwrap();
    let home = root.path().join("home");
    let project = root.path().join("app");
    let debug = project.join("target/debug");
    fs::create_dir_all(&debug).unwrap();
    fs::create_dir_all(project.join("src")).unwrap();
    fs::create_dir_all(&home).unwrap();
    fs::write(
        project.join("Cargo.toml"),
        "[package]\nname = \"app\"\nversion = \"0.1.0\"\n",
    )
    .unwrap();
    fs::write(project.join("src/main.rs"), "fn main() {}").unwrap();
    fs::write(
        project.join("target/CACHEDIR.TAG"),
        "Signature: 8a477f597d28d172789f06886806bc55",
    )
    .unwrap();
    fs::write(debug.join("lib.a"), vec![1; 4096]).unwrap();
    let old = SystemTime::now() - Duration::from_secs(400 * 24 * 60 * 60);
    for path in [
        debug.join("lib.a"),
        debug.clone(),
        project.join("target/CACHEDIR.TAG"),
        project.join("target"),
    ] {
        fs::File::open(path).unwrap().set_modified(old).unwrap();
    }
    fs::set_permissions(&debug, fs::Permissions::from_mode(0o000)).unwrap();

    let path = project.to_str().unwrap();
    let analysis = dfr(&home, &["analyze", path]);
    let cleanup = dfr(&home, &["clean", path, "--dry-run"]);
    // The temporary folder can only be removed when it is readable again.
    fs::set_permissions(&debug, fs::Permissions::from_mode(0o755)).unwrap();

    assert!(
        analysis.contains("or more (some of it could not be read)"),
        "{analysis}"
    );
    assert!(cleanup.contains("Not selected:"), "{cleanup}");
    assert!(
        cleanup.contains("some of it could not be read"),
        "{cleanup}"
    );
    assert!(debug.join("lib.a").exists());
}
