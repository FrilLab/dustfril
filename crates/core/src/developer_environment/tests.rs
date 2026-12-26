use std::{collections::HashMap, ffi::OsString};

use super::*;
use crate::{
    caches::System,
    models::{EnvironmentCheck, RiskLevel},
};

struct Fixture {
    _temp: tempfile::TempDir,
    root: PathBuf,
}

impl Fixture {
    fn new() -> Self {
        let temp = tempfile::tempdir().unwrap();
        let root = fs::canonicalize(temp.path()).unwrap();
        fs::create_dir_all(root.join("home")).unwrap();
        Self { _temp: temp, root }
    }

    fn write(&self, path: &str, content: &str) -> PathBuf {
        let path = self.root.join(path);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(&path, content).unwrap();
        path
    }

    fn environment(&self, path: OsString) -> Environment {
        Environment {
            home: self.root.join("home"),
            system: System::Other,
            variables: HashMap::from([("PATH".to_owned(), path)]),
        }
    }

    fn check(&self) -> EnvironmentReport {
        check(
            &[self.root.join("work")],
            &[self.root.join("work/excluded")],
            Some(&self.environment(OsString::new())),
            &CancellationToken::default(),
        )
        .unwrap()
    }
}

fn secret() -> String {
    format!("ghp_{}", "aB3dE5fG7hJ9kL2mN4pQ6rS8tU1vW0xYzZ99")
}

fn of(report: &EnvironmentReport, check: EnvironmentCheck) -> Vec<&EnvironmentFinding> {
    report
        .findings
        .iter()
        .filter(|finding| finding.check == check)
        .collect()
}

#[cfg(unix)]
fn permit(path: &Path, mode: u32) {
    use std::os::unix::fs::PermissionsExt;
    fs::set_permissions(path, fs::Permissions::from_mode(mode)).unwrap();
}

#[test]
fn a_secret_is_judged_by_who_can_get_it_and_never_repeated() {
    let fixture = Fixture::new();
    let content = format!("\nTOKEN={}\n", secret());
    let repository = git2::Repository::init(fixture.root.join("work/app")).unwrap();
    fixture.write("work/app/.gitignore", "local.txt\n");
    let tracked = fixture.write("work/app/config.txt", &content);
    let open = fixture.write("work/app/new.txt", &content);
    let ignored = fixture.write("work/app/local.txt", &content);
    fixture.write("work/app/node_modules/a/index.js", &content);
    fixture.write("work/excluded/config.txt", &content);
    let mut index = repository.index().unwrap();
    index.add_path(Path::new("config.txt")).unwrap();
    index.write().unwrap();

    let report = fixture.check();

    let found = of(&report, EnvironmentCheck::Secrets)
        .into_iter()
        .map(|finding| (finding.path.clone(), finding.risk_level, finding.line))
        .collect::<Vec<_>>();
    assert_eq!(
        found,
        [
            (tracked, RiskLevel::High, Some(2)),
            (open, RiskLevel::Medium, Some(2)),
            (ignored, RiskLevel::Low, Some(2)),
        ]
    );
    assert_eq!(report.repositories, 1);
    let everything = serde_json::to_string(&report).unwrap();
    assert!(!everything.contains(&secret()[4..12]), "{everything}");
}

#[test]
fn an_environment_file_in_the_repository_is_reported_but_not_its_example() {
    let fixture = Fixture::new();
    let repository = git2::Repository::init(fixture.root.join("work/app")).unwrap();
    let mut index = repository.index().unwrap();
    for name in [".env", ".env.example"] {
        fixture.write(&format!("work/app/{name}"), "PORT=80\n");
        index.add_path(Path::new(name)).unwrap();
    }
    index.write().unwrap();

    let report = fixture.check();

    let found = of(&report, EnvironmentCheck::Secrets);
    assert_eq!(found.len(), 1);
    assert_eq!(found[0].subject, ".env");
}

#[cfg(unix)]
#[test]
fn settings_and_hooks_are_read_without_starting_them() {
    let fixture = Fixture::new();
    let folder = fixture.root.join("work/app");
    let repository = git2::Repository::init(&folder).unwrap();
    let proof = fixture.root.join("started");
    let script = fixture.write(
        "work/app/.git/hooks/pre-commit",
        &format!("#!/bin/sh\ntouch {}\n", proof.display()),
    );
    permit(&script, 0o755);
    // Not executable, so Git ignores it.
    let idle = fixture.write("work/app/.git/hooks/pre-push", "#!/bin/sh\n");
    permit(&idle, 0o644);
    let mut config = repository.config().unwrap();
    config
        .set_str("core.fsmonitor", &script.display().to_string())
        .unwrap();
    config
        .set_str(
            "remote.origin.url",
            "https://me:hunter2hunter2@git.test/a.git",
        )
        .unwrap();

    let report = fixture.check();

    let settings = of(&report, EnvironmentCheck::GitSettings);
    assert_eq!(settings.len(), 2, "{settings:?}");
    assert!(
        settings
            .iter()
            .all(|finding| finding.risk_level == RiskLevel::High)
    );
    let hooks = of(&report, EnvironmentCheck::GitHooks);
    assert_eq!(hooks.len(), 1);
    assert_eq!(hooks[0].subject, "pre-commit");
    assert!(!proof.exists());
    assert!(!serde_json::to_string(&report).unwrap().contains("hunter2"));
}

#[cfg(unix)]
#[test]
fn unsafe_search_folders_and_hidden_programs_are_reported() {
    let fixture = Fixture::new();
    let first = fixture.write("first/node", "#!/bin/sh\n");
    let second = fixture.write("second/node", "#!/bin/sh\n");
    for program in [&first, &second] {
        permit(program, 0o755);
    }
    // A link to the same program is not another one.
    fs::create_dir_all(fixture.root.join("third")).unwrap();
    std::os::unix::fs::symlink(&first, fixture.root.join("third/node")).unwrap();
    permit(&fixture.root.join("second"), 0o777);
    let path = std::env::join_paths([
        fixture.root.join("first"),
        fixture.root.join("second"),
        fixture.root.join("third"),
        PathBuf::from("bin"),
        PathBuf::new(),
    ])
    .unwrap();

    let report = check(
        &[],
        &[],
        Some(&fixture.environment(path)),
        &CancellationToken::default(),
    )
    .unwrap();

    let folders = of(&report, EnvironmentCheck::SearchPath)
        .into_iter()
        .map(|finding| finding.path.clone())
        .collect::<Vec<_>>();
    assert_eq!(
        folders,
        [
            PathBuf::new(),
            fixture.root.join("second"),
            PathBuf::from("bin")
        ]
    );
    let hidden = of(&report, EnvironmentCheck::DuplicatePrograms);
    let node = hidden
        .iter()
        .find(|finding| finding.subject == "node")
        .unwrap();
    assert_eq!((&node.path, &node.others), (&first, &vec![second]));
}

#[cfg(unix)]
#[test]
fn sign_in_files_are_reported_only_when_others_can_read_them() {
    let fixture = Fixture::new();
    let key = fixture.write("home/.ssh/id_ed25519", "private");
    let public = fixture.write("home/.ssh/id_ed25519.pub", "public");
    let npm = fixture.write("home/.npmrc", "registry=https://npm.test/");
    permit(&key, 0o644);
    permit(&public, 0o644);
    permit(&npm, 0o600);

    let report = fixture_without_projects(&fixture);

    let found = of(&report, EnvironmentCheck::CredentialFiles);
    assert_eq!(found.len(), 1);
    assert_eq!(found[0].path, key);
}

#[cfg(unix)]
fn fixture_without_projects(fixture: &Fixture) -> EnvironmentReport {
    check(
        &[],
        &[],
        Some(&fixture.environment(OsString::new())),
        &CancellationToken::default(),
    )
    .unwrap()
}

#[test]
fn a_stopped_check_is_not_a_clean_result() {
    let fixture = Fixture::new();
    fixture.write("work/a.txt", "text");
    let stopped = CancellationToken::default();
    stopped.cancel();

    assert!(matches!(
        check(&[fixture.root.join("work")], &[], None, &stopped),
        Err(DustError::Cancelled)
    ));
}

#[test]
fn a_missing_folder_makes_the_result_partial() {
    let fixture = Fixture::new();

    let report = check(
        &[fixture.root.join("gone")],
        &[],
        None,
        &CancellationToken::default(),
    )
    .unwrap();

    assert!(report.findings.is_empty());
    assert_eq!(report.notices.len(), 1);
}
