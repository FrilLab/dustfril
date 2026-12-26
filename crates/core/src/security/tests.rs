use std::{fs, path::Path};

use tempfile::TempDir;

use super::*;
use crate::{models::effective_security_ecosystems, operation::CancellationToken};

const EMPTY_LOCK: &str = r#"{"lockfileVersion":3,"packages":{}}"#;

fn scan_excluding(root: &Path, exclusions: &[PathBuf]) -> DustResult<SecurityReport> {
    scan(&Scope {
        root,
        ecosystems: effective_security_ecosystems(&[]),
        exclusions,
        cancellation: &CancellationToken::default(),
        environment: Some(&Environment::isolated()),
    })
}

fn write(root: &Path, path: &str, content: &str) {
    let path = root.join(path);
    fs::create_dir_all(path.parent().unwrap()).unwrap();
    fs::write(path, content).unwrap();
}

fn relative<'a>(root: &Path, paths: impl IntoIterator<Item = &'a PathBuf>) -> Vec<&'a str> {
    paths
        .into_iter()
        .map(|path| path.strip_prefix(root).unwrap().to_str().unwrap())
        .collect()
}

fn missing(root: &Path, report: &SecurityReport) -> Vec<String> {
    let paths = report
        .findings
        .iter()
        .filter(|finding| finding.kind == SecurityFindingKind::MissingLockfile)
        .map(|finding| &finding.path);
    relative(root, paths)
        .into_iter()
        .map(str::to_owned)
        .collect()
}

#[test]
fn every_project_below_the_root_is_inspected() {
    let temp = TempDir::new().unwrap();
    let root = temp.path();
    write(
        root,
        "web/package.json",
        r#"{"dependencies":{"event-stream":"3.3.6"}}"#,
    );
    write(
        root,
        "web/package-lock.json",
        r#"{"lockfileVersion":3,"packages":{"node_modules/lodash":{"version":"4.17.15"}}}"#,
    );
    write(
        root,
        "group/tool/Cargo.toml",
        "[package]\nname = \"tool\"\n[dependencies]\nfork = { git = \"https://example.com/f\" }\n",
    );

    let report = scan_excluding(root, &[]).unwrap();

    assert_eq!(
        relative(root, &report.manifests),
        ["group/tool/Cargo.toml", "web/package.json"]
    );
    assert_eq!(missing(root, &report), ["group/tool/Cargo.lock"]);
    for kind in [
        SecurityFindingKind::KnownMaliciousPackage,
        SecurityFindingKind::UntrustedDependency,
    ] {
        assert!(report.findings.iter().any(|finding| finding.kind == kind));
    }
    assert_eq!(
        report.packages,
        [ResolvedPackage {
            ecosystem: PackageEcosystem::Npm,
            name: "lodash".to_owned(),
            version: "4.17.15".to_owned(),
            lockfiles: vec![root.join("web/package-lock.json")],
        }]
    );
    assert!(!report.is_partial());
}

#[test]
fn installed_generated_hidden_and_excluded_folders_hold_no_projects() {
    let temp = TempDir::new().unwrap();
    let root = temp.path();
    for folder in [
        "app/node_modules/dep",
        "app/target/package/copy",
        "app/build",
        "app/dist",
        "app/.venv/lib",
        ".cargo/registry/src/crate",
        "excluded/app",
    ] {
        write(root, &format!("{folder}/package.json"), "{}");
        write(root, &format!("{folder}/Cargo.toml"), "");
    }
    write(root, "app/package.json", "{}");
    write(root, "app/package-lock.json", EMPTY_LOCK);
    let excluded = fs::canonicalize(root).unwrap().join("excluded");

    let report = scan_excluding(root, &[excluded]).unwrap();

    assert_eq!(relative(root, &report.manifests), ["app/package.json"]);
    assert!(report.findings.is_empty(), "{:?}", report.findings);
}

#[test]
fn a_broken_project_becomes_a_notice_and_hides_no_other_project() {
    let temp = TempDir::new().unwrap();
    let root = temp.path();
    write(root, "bad-manifest/package.json", "{");
    write(
        root,
        "bad-manifest/package-lock.json",
        r#"{"lockfileVersion":3,"packages":{"node_modules/coa":{"version":"1.0.0"}}}"#,
    );
    write(root, "bad-manifest/node_modules/dep/package.json", "{}");
    write(root, "bad-lock/package.json", "{}");
    write(root, "bad-lock/package-lock.json", "{");
    write(root, "good/Cargo.toml", "[package]\nname = \"good\"\n");

    let report = scan_excluding(root, &[]).unwrap();

    let notices: Vec<_> = report.notices.iter().map(|notice| &notice.path).collect();
    assert_eq!(
        relative(root, notices),
        ["bad-manifest/package.json", "bad-lock/package-lock.json"]
    );
    assert!(report.is_partial());
    assert_eq!(missing(root, &report), ["good/Cargo.lock"]);
    // The lockfile next to the broken manifest was still inspected.
    assert!(
        report
            .findings
            .iter()
            .any(|finding| finding.package.as_deref() == Some("coa"))
    );
}

#[test]
fn a_broken_input_in_the_root_still_fails_the_scan() {
    for (file, content) in [
        ("package.json", "{"),
        ("Cargo.toml", "["),
        ("Cargo.lock", "["),
    ] {
        let temp = TempDir::new().unwrap();
        write(temp.path(), file, content);
        write(temp.path(), "child/package.json", "{}");

        let result = scan_excluding(temp.path(), &[]);

        assert!(
            matches!(result, Err(DustError::Manifest(message)) if message.contains(file)),
            "{file}"
        );
    }
}

#[test]
fn workspace_members_do_not_need_their_own_lockfile() {
    let temp = TempDir::new().unwrap();
    let root = temp.path();
    write(root, "npm/package.json", r#"{"workspaces":["packages/*"]}"#);
    write(
        root,
        "npm/package-lock.json",
        r#"{"lockfileVersion":3,"packages":{"packages/a":{"version":"1.0.0"}}}"#,
    );
    write(root, "npm/packages/a/package.json", "{}");
    write(root, "npm/examples/alone/package.json", "{}");
    write(
        root,
        "cargo/Cargo.toml",
        "[workspace]\nmembers = [\"member\"]\n",
    );
    write(
        root,
        "cargo/Cargo.lock",
        "version = 4\n[[package]]\nname = \"member\"\nversion = \"0.1.0\"\n",
    );
    write(
        root,
        "cargo/member/Cargo.toml",
        "[package]\nname = \"member\"\n",
    );
    write(
        root,
        "cargo/fuzz/Cargo.toml",
        "[package]\nname = \"fuzz\"\n",
    );
    // Only the workspace is reported when it has no lockfile at all.
    write(root, "pnpm/package.json", r#"{"packageManager":"pnpm@9"}"#);
    write(root, "pnpm/pnpm-workspace.yaml", "packages: ['*']\n");
    write(root, "pnpm/a/package.json", "{}");

    let report = scan_excluding(root, &[]).unwrap();

    assert_eq!(
        missing(root, &report),
        [
            "cargo/fuzz/Cargo.lock",
            "npm/examples/alone/package-lock.json",
            "pnpm/pnpm-lock.yaml",
        ]
    );
}

#[cfg(unix)]
#[test]
fn links_below_the_root_are_not_followed() {
    use std::os::unix::fs::symlink;

    let temp = TempDir::new().unwrap();
    let outside = TempDir::new().unwrap();
    let root = temp.path();
    write(outside.path(), "Cargo.toml", "[package]\nname = \"x\"\n");
    symlink(outside.path(), root.join("linked-folder")).unwrap();
    fs::create_dir(root.join("app")).unwrap();
    symlink(
        outside.path().join("Cargo.toml"),
        root.join("app/Cargo.toml"),
    )
    .unwrap();

    let report = scan_excluding(root, &[]).unwrap();

    assert!(report.manifests.is_empty());
    let notices: Vec<_> = report.notices.iter().map(|notice| &notice.path).collect();
    assert_eq!(relative(root, notices), ["app/Cargo.toml"]);
}

#[test]
fn a_cancelled_scan_stops() {
    let temp = TempDir::new().unwrap();
    let cancellation = CancellationToken::default();
    cancellation.cancel();
    let scope = Scope {
        root: temp.path(),
        ecosystems: vec![Ecosystem::Node],
        exclusions: &[],
        cancellation: &cancellation,
        environment: None,
    };
    assert!(matches!(scan(&scope), Err(DustError::Cancelled)));
    assert!(matches!(
        locked_inventory(&scope),
        Err(DustError::Cancelled)
    ));
}

#[test]
fn every_project_with_an_unsupported_lockfile_is_listed() {
    let temp = TempDir::new().unwrap();
    let root = temp.path();
    for project in ["a", "b"] {
        write(root, &format!("{project}/package.json"), "{}");
        write(root, &format!("{project}/yarn.lock"), "");
    }

    let report = scan_excluding(root, &[]).unwrap();

    let notices: Vec<_> = report.notices.iter().map(|notice| &notice.path).collect();
    assert_eq!(relative(root, notices), ["a/yarn.lock", "b/yarn.lock"]);
}
