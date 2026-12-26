//! Runs the real program with an excluded folder in its scope.

use std::{fs, path::Path, process::Command};

fn dfr(home: &Path, arguments: &[&str]) -> (bool, String) {
    let mut command = Command::new(env!("CARGO_BIN_EXE_dfr"));
    command.env_clear().env("HOME", home).args(arguments);
    // Without it a coverage run writes its data into the source folder.
    if let Some(profile) = std::env::var_os("LLVM_PROFILE_FILE") {
        command.env("LLVM_PROFILE_FILE", profile);
    }
    let output = command.output().unwrap();
    (
        output.status.success(),
        format!(
            "{}{}",
            String::from_utf8_lossy(&output.stdout),
            String::from_utf8_lossy(&output.stderr)
        ),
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
fn excluded_folders_are_not_scanned_by_any_command() {
    let temp = tempfile::tempdir().unwrap();
    let home = temp.path().join("home");
    let work = temp.path().join("work");
    fs::create_dir_all(&home).unwrap();
    project(&work, "visible");
    project(&work, "private");
    let private = work.join("private");
    let (root, private) = (work.to_str().unwrap(), private.to_str().unwrap());
    let commands: [&[&str]; 4] = [
        &["scan"],
        &["analyze"],
        &["snapshot"],
        &["clean", "--dry-run"],
    ];

    let (_, before) = dfr(&home, &["analyze", root]);
    assert!(before.contains("private"), "{before}");
    assert!(dfr(&home, &["workspaces", "exclude", private]).0);

    for command in commands {
        let (succeeded, output) = dfr(&home, &[command, &[root]].concat());
        assert!(succeeded, "{command:?}: {output}");
        assert!(!output.contains("private/target"), "{command:?}: {output}");

        let (succeeded, output) = dfr(&home, &[command, &[private]].concat());
        assert!(!succeeded, "{command:?}: {output}");
        assert!(output.contains("is excluded from scans"), "{output}");
    }
}

#[test]
fn unreadable_exclusions_stop_a_scan() {
    let temp = tempfile::tempdir().unwrap();
    let home = temp.path().join("home");
    let work = temp.path().join("work");
    fs::create_dir_all(&home).unwrap();
    project(&work, "app");
    let root = work.to_str().unwrap();
    assert!(dfr(&home, &["workspaces", "exclude", root]).0);
    let state = find(&home, "workspaces.json").unwrap();
    fs::write(state, "not json").unwrap();

    for command in ["scan", "analyze", "snapshot", "clean"] {
        let (succeeded, output) = dfr(&home, &[command, root]);
        assert!(!succeeded, "{command}: {output}");
        assert!(!output.contains("target"), "{command}: {output}");
    }
}

/// The data folder of DustFril depends on the platform.
fn find(directory: &Path, name: &str) -> Option<std::path::PathBuf> {
    fs::read_dir(directory).ok()?.flatten().find_map(|entry| {
        if entry.file_name() == name {
            return Some(entry.path());
        }
        find(&entry.path(), name)
    })
}

#[test]
fn local_checks_leave_out_excluded_folders_and_never_print_a_secret() {
    let temp = tempfile::tempdir().unwrap();
    let home = temp.path().join("home");
    let work = temp.path().join("work");
    fs::create_dir_all(&home).unwrap();
    project(&work, "visible");
    project(&work, "private");
    // Put together here, so that this file holds nothing like a token.
    let secret = ["aB3dE5fG7hJ9", "kL2mN4pQ6rS8", "tU1vW0xYzZ99"].concat();
    for name in ["visible", "private"] {
        let workflows = work.join(name).join(".github/workflows");
        fs::create_dir_all(&workflows).unwrap();
        fs::create_dir(work.join(name).join(".git")).unwrap();
        fs::write(
            workflows.join("ci.yml"),
            "on: push\npermissions: write-all\njobs: {}\n",
        )
        .unwrap();
        fs::write(
            work.join(name).join("notes.txt"),
            format!("\nghp_{secret}\n"),
        )
        .unwrap();
    }
    let private = work.join("private");
    let (root, private) = (work.to_str().unwrap(), private.to_str().unwrap());
    assert!(dfr(&home, &["workspaces", "exclude", private]).0);

    let (succeeded, output) = dfr(&home, &["security", "environment", root]);
    assert!(succeeded, "{output}");
    assert!(output.contains("visible/notes.txt:2"), "{output}");
    assert!(!output.contains("private/notes.txt"), "{output}");
    assert!(!output.contains(&secret[..8]), "{output}");

    let (succeeded, output) = dfr(&home, &["security", "workflows", root]);
    assert!(succeeded, "{output}");
    assert!(
        output.contains("visible/.github/workflows/ci.yml"),
        "{output}"
    );
    assert!(!output.contains("private/.github"), "{output}");

    let visible = work.join("visible");
    let (succeeded, output) = dfr(&home, &["project", visible.to_str().unwrap()]);
    assert!(succeeded, "{output}");
    assert!(output.contains("no lockfile"), "{output}");
    assert!(!dfr(&home, &["project", private]).0);
}
