use std::{collections::HashMap, ffi::OsString, path::PathBuf};

use tempfile::TempDir;

use super::*;
use crate::{
    caches::System,
    models::{
        Analyzer, AnalyzerOption, CachedCrate, CrateReference, CrateSources, DependencyScope,
        InstalledPackage, LockfileComparison, LockfileKind, NodeInstallation,
    },
};

struct Fixture {
    _root: TempDir,
    environment: Environment,
}

impl Fixture {
    fn new() -> Self {
        let root = TempDir::new().unwrap();
        let home = fs::canonicalize(root.path()).unwrap();
        Self {
            _root: root,
            environment: Environment {
                home,
                system: System::MacOs,
                variables: HashMap::new(),
            },
        }
    }

    fn path(&self, relative: &str) -> PathBuf {
        self.environment.home.join(relative)
    }

    fn file(&self, relative: &str, content: &str) -> PathBuf {
        let path = self.path(relative);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(&path, content).unwrap();
        path
    }

    /// An installed package with `bytes` of code.
    fn package(&self, folder: &str, name: &str, version: &str, bytes: usize) {
        self.file(
            &format!("{folder}/package.json"),
            &format!(r#"{{"name":"{name}","version":"{version}"}}"#),
        );
        self.file(&format!("{folder}/index.js"), &"x".repeat(bytes));
    }

    #[cfg(unix)]
    fn link(&self, link: &str, target: &str) {
        let link = self.path(link);
        fs::create_dir_all(link.parent().unwrap()).unwrap();
        std::os::unix::fs::symlink(self.path(target), link).unwrap();
    }

    fn scan(&self, workspaces: &[&str]) -> DependencyStorage {
        self.scan_of(workspaces, ScanScope::All)
    }

    fn scan_of(&self, workspaces: &[&str], scope: ScanScope) -> DependencyStorage {
        scan_in(
            &self.environment,
            &CacheScanRequest {
                workspaces: workspaces.iter().map(|path| self.path(path)).collect(),
                exclusions: Vec::new(),
                scope,
            },
            &CancellationToken::default(),
            &|_| {},
        )
    }
}

fn package<'a>(
    installation: &'a NodeInstallation,
    name: &str,
    version: &str,
) -> &'a InstalledPackage {
    installation
        .packages
        .iter()
        .find(|package| package.name == name && package.version == version)
        .unwrap_or_else(|| panic!("{name}@{version} is not listed"))
}

#[test]
fn npm_packages_are_compared_with_the_lockfile() {
    let fixture = Fixture::new();
    fixture.file(
        "app/package.json",
        r#"{"name":"app","dependencies":{"direct":"1","renamed":"npm:original@2"},
            "optionalDependencies":{"other-platform":"1"}}"#,
    );
    fixture.file(
        "app/package-lock.json",
        r#"{"lockfileVersion":3,"packages":{
            "":{"name":"app"},
            "node_modules/direct":{"version":"1.0.0","resolved":"https://user:secret@npm.private.example/team/direct.tgz?token=abc"},
            "node_modules/renamed":{"name":"original","version":"2.0.0"},
            "node_modules/@scope/dep":{"version":"1.0.0"},
            "node_modules/direct/node_modules/@scope/dep":{"version":"0.9.0"},
            "node_modules/other-platform":{"version":"1.0.0","optional":true}}}"#,
    );
    let modules = "app/node_modules";
    fixture.package(&format!("{modules}/direct"), "direct", "1.0.0", 5000);
    fixture.package(&format!("{modules}/renamed"), "original", "2.0.0", 10);
    fixture.package(&format!("{modules}/@scope/dep"), "@scope/dep", "1.0.0", 300);
    fixture.package(
        &format!("{modules}/direct/node_modules/@scope/dep"),
        "@scope/dep",
        "0.9.0",
        200,
    );
    fixture.package(&format!("{modules}/stale"), "stale", "3.0.0", 10);
    fixture.file(&format!("{modules}/broken/index.js"), "x");
    fixture.file(&format!("{modules}/.bin/tool"), "x");

    let storage = fixture.scan(&["app"]);

    let [installation] = storage.installations.as_slice() else {
        panic!("one installation expected");
    };
    assert_eq!(
        installation.lockfile,
        LockfileComparison::Compared {
            kind: LockfileKind::PackageLockJson,
            not_in_lockfile: 1,
            not_installed: 1,
        }
    );
    assert_eq!(installation.package_count, 5);
    assert_eq!(installation.unidentified, 1);
    let direct = package(installation, "direct", "1.0.0");
    assert_eq!(installation.packages[0].name, "direct");
    assert_eq!(direct.scope, DependencyScope::Direct);
    assert_eq!(direct.source.as_deref(), Some("npm.private.example"));
    // The nested package is listed on its own and not counted twice.
    assert!(direct.footprint.logical_bytes < 5100);
    let original = package(installation, "original", "2.0.0");
    assert_eq!(original.alias.as_deref(), Some("renamed"));
    assert_eq!(original.scope, DependencyScope::Direct);
    assert_eq!(
        package(installation, "@scope/dep", "0.9.0").scope,
        DependencyScope::Transitive
    );
    assert_eq!(
        package(installation, "stale", "3.0.0").in_lockfile,
        Some(false)
    );
    let [duplicate] = installation.duplicates.as_slice() else {
        panic!("one duplicate expected");
    };
    assert_eq!(duplicate.versions, ["0.9.0", "1.0.0"]);
    assert_eq!(duplicate.copies, 2);

    let json = serde_json::to_string(&storage).unwrap();
    assert!(!json.contains("secret") && !json.contains("token"));
}

#[cfg(unix)]
#[test]
fn pnpm_links_and_shared_files_are_counted_once() {
    let fixture = Fixture::new();
    fixture.file(
        "work/package.json",
        r#"{"name":"root","devDependencies":{"tool":"1"}}"#,
    );
    fixture.file(
        "work/packages/lib/package.json",
        r#"{"name":"lib","peerDependencies":{"peer":"1"}}"#,
    );
    fixture.file(
        "work/pnpm-lock.yaml",
        "lockfileVersion: '9.0'\npackages:\n  tool@1.0.0:\n    resolution: {integrity: sha512-a}\n  dep@1.0.0:\n    resolution: {integrity: sha512-b}\n",
    );
    let store = "work/node_modules/.pnpm";
    fixture.package(
        &format!("{store}/tool@1.0.0/node_modules/tool"),
        "tool",
        "1.0.0",
        4000,
    );
    fixture.package(
        &format!("{store}/dep@1.0.0/node_modules/dep"),
        "dep",
        "1.0.0",
        100,
    );
    fixture.link(
        &format!("{store}/tool@1.0.0/node_modules/dep"),
        &format!("{store}/dep@1.0.0/node_modules/dep"),
    );
    fixture.link(
        "work/node_modules/tool",
        &format!("{store}/tool@1.0.0/node_modules/tool"),
    );
    fixture.link("work/node_modules/lib", "work/packages/lib");
    // The global store holds the same physical file.
    fs::create_dir(fixture.path("store")).unwrap();
    fs::hard_link(
        fixture.path(&format!("{store}/tool@1.0.0/node_modules/tool/index.js")),
        fixture.path("store/blob"),
    )
    .unwrap();

    let storage = fixture.scan(&["work"]);

    let installation = &storage.installations[0];
    assert_eq!(installation.package_count, 2);
    assert_eq!(installation.external_links, 1);
    let tool = package(installation, "tool", "1.0.0");
    assert_eq!(tool.scope, DependencyScope::Direct);
    assert_eq!(tool.footprint.externally_linked_bytes, 4000);
    assert_eq!(tool.footprint.reclaimable_estimate(), None);
    assert_eq!(
        package(installation, "dep", "1.0.0").scope,
        DependencyScope::Transitive
    );
    assert!(matches!(
        installation.lockfile,
        LockfileComparison::Compared {
            kind: LockfileKind::PnpmLockYaml,
            not_in_lockfile: 0,
            not_installed: 0,
        }
    ));
}

#[test]
fn missing_and_broken_lockfiles_are_not_treated_as_empty() {
    let fixture = Fixture::new();
    for (project, lockfile) in [
        ("none", None),
        ("yarn", Some("yarn.lock")),
        ("bad", Some("package-lock.json")),
    ] {
        fixture.file(&format!("{project}/package.json"), r#"{"name":"a"}"#);
        fixture.package(&format!("{project}/node_modules/x"), "x", "1.0.0", 10);
        if let Some(lockfile) = lockfile {
            fixture.file(&format!("{project}/{lockfile}"), "broken");
        }
        let storage = fixture.scan(&[project]);
        let installation = &storage.installations[0];
        assert!(matches!(
            installation.lockfile,
            LockfileComparison::Unavailable(_)
        ));
        assert_eq!(installation.packages[0].in_lockfile, None);
    }
}

fn cached<'a>(storage: &'a DependencyStorage, name: &str, version: &str) -> &'a CachedCrate {
    storage
        .crates
        .crates
        .iter()
        .find(|item| item.name == name && item.version == version)
        .unwrap()
}

#[test]
fn crates_are_compared_only_with_lockfiles_that_were_read() {
    let fixture = Fixture::new();
    let index = "index.crates.io-1949cf8c6b5b557f";
    for file in ["serde-1.0.1", "serde-1.0.2", "sha-1-0.10.0", "x-1.0.0-rc.1"] {
        fixture.file(
            &format!(".cargo/registry/cache/{index}/{file}.crate"),
            "archive",
        );
        fixture.file(
            &format!(".cargo/registry/src/{index}/{file}/lib.rs"),
            "source",
        );
    }
    fixture.file(
        ".cargo/registry/cache/private.example-0123456789abcdef/own-1.0.0.crate",
        "x",
    );
    // Two workspace members share the lockfile of their parent.
    fixture.file("work/Cargo.toml", "[workspace]\nmembers = [\"a\"]");
    fixture.file("work/a/Cargo.toml", "[package]\nname = \"a\"");
    fixture.file(
        "work/Cargo.lock",
        "version = 4\n[[package]]\nname = \"a\"\nversion = \"0.1.0\"\n[[package]]\nname = \"serde\"\nversion = \"1.0.2\"\n[[package]]\nname = \"sha-1\"\nversion = \"0.10.0\"\n",
    );

    let storage = fixture.scan(&["work"]);
    assert_eq!(storage.crates.crate_count, 5);
    assert_eq!(storage.crates.lockfiles_read, 1);
    assert_eq!(
        cached(&storage, "serde", "1.0.2").reference,
        CrateReference::Referenced
    );
    assert_eq!(
        cached(&storage, "sha-1", "0.10.0").reference,
        CrateReference::Referenced
    );
    let old = cached(&storage, "serde", "1.0.1");
    assert_eq!(old.reference, CrateReference::NotObserved);
    assert_eq!((old.archive_bytes, old.unpacked_bytes), (7, 6));
    assert_eq!(old.source, "crates.io");
    assert_eq!(cached(&storage, "own", "1.0.0").source, "private.example");
    assert_eq!(storage.crates.not_observed_bytes, Some(13 + 13 + 1));

    // One unreadable lockfile makes every absence meaningless.
    fixture.file("other/Cargo.toml", "[package]\nname = \"b\"");
    fixture.file("other/Cargo.lock", "not toml [");
    let storage = fixture.scan(&["work", "other"]);
    assert_eq!(
        cached(&storage, "serde", "1.0.1").reference,
        CrateReference::Unknown
    );
    assert_eq!(
        cached(&storage, "serde", "1.0.2").reference,
        CrateReference::Referenced
    );
    assert_eq!(storage.crates.not_observed_bytes, None);
    assert_eq!(storage.warnings.len(), 1);

    let storage = fixture.scan(&[]);
    assert_eq!(storage.crates.not_observed_bytes, None);
}

#[test]
fn a_member_scanned_alone_uses_the_lockfile_of_its_workspace() {
    let fixture = Fixture::new();
    let index = "index.crates.io-1949cf8c6b5b557f";
    for file in ["serde-1.0.1", "serde-1.0.2"] {
        fixture.file(&format!(".cargo/registry/cache/{index}/{file}.crate"), "x");
    }
    fixture.file("work/Cargo.toml", "[workspace]\nmembers = [\"a\"]");
    fixture.file("work/a/Cargo.toml", "[package]\nname = \"a\"");
    fixture.file("work/other/Cargo.toml", "[package]\nname = \"other\"");
    fixture.file(
        "work/Cargo.lock",
        "version = 4\n[[package]]\nname = \"a\"\nversion = \"0.1.0\"\n[[package]]\nname = \"serde\"\nversion = \"1.0.2\"\n",
    );

    let storage = fixture.scan(&["work/a"]);
    assert_eq!(storage.crates.lockfiles_read, 1);
    let reference = |version| cached(&storage, "serde", version).reference;
    assert_eq!(reference("1.0.2"), CrateReference::Referenced);
    assert_eq!(reference("1.0.1"), CrateReference::NotObserved);

    // The lockfile above does not record what this package uses.
    let storage = fixture.scan(&["work/other"]);
    let reference = |version| cached(&storage, "serde", version).reference;
    assert_eq!(reference("1.0.2"), CrateReference::Referenced);
    assert_eq!(reference("1.0.1"), CrateReference::Unknown);
    assert_eq!(storage.crates.not_observed_bytes, None);
}

#[test]
fn an_excluded_workspace_leaves_crate_usage_unknown() {
    let fixture = Fixture::new();
    fixture.file(
        ".cargo/registry/cache/index.crates.io-1949cf8c6b5b557f/serde-1.0.1.crate",
        "x",
    );
    for project in ["a", "b"] {
        fixture.file(
            &format!("{project}/Cargo.toml"),
            &format!("[package]\nname = \"{project}\""),
        );
        fixture.file(&format!("{project}/Cargo.lock"), "version = 4\n");
    }

    let storage = scan_in(
        &fixture.environment,
        &CacheScanRequest {
            workspaces: vec![fixture.path("a"), fixture.path("b")],
            exclusions: vec![fs::canonicalize(fixture.path("b")).unwrap()],
            ..CacheScanRequest::default()
        },
        &CancellationToken::default(),
        &|_| {},
    );

    assert_eq!(storage.crates.lockfiles_read, 1);
    assert_eq!(
        cached(&storage, "serde", "1.0.1").reference,
        CrateReference::Unknown
    );
    assert!(storage.warnings[0].contains("excluded"));
}

#[test]
fn copies_of_one_crate_in_several_registry_folders_are_added_up() {
    let fixture = Fixture::new();
    for index in [
        "github.com-1ecc6299db9ec823",
        "index.crates.io-1949cf8c6b5b557f",
    ] {
        fixture.file(
            &format!(".cargo/registry/cache/{index}/serde-1.0.1.crate"),
            "archive",
        );
        fixture.file(
            &format!(".cargo/registry/src/{index}/serde-1.0.1/lib.rs"),
            "source",
        );
    }

    let storage = fixture.scan(&[]);

    assert_eq!(storage.crates.crate_count, 1);
    let serde = cached(&storage, "serde", "1.0.1");
    assert_eq!((serde.archive_bytes, serde.unpacked_bytes), (14, 12));
    assert_eq!(storage.crates.logical_bytes, 26);
}

#[test]
fn global_packages_are_listed_with_their_own_removal_command() {
    let mut fixture = Fixture::new();
    fixture.file("node/bin/npm", "");
    fixture.package(
        "node/lib/node_modules/typescript",
        "typescript",
        "5.0.0",
        900,
    );
    fixture.package(
        "node/lib/node_modules/typescript/node_modules/x",
        "x",
        "1.0.0",
        100,
    );
    fixture.package(".bun/install/global/node_modules/@a/b", "@a/b", "1.0.0", 10);
    fixture
        .environment
        .variables
        .insert("PATH".to_owned(), OsString::from(fixture.path("node/bin")));

    let globals = fixture.scan(&[]).globals;

    assert_eq!(globals.len(), 2);
    assert_eq!(globals[0].remove_command, "npm uninstall --global <name>");
    let [package] = globals[0].packages.as_slice() else {
        panic!("only the global package itself is listed");
    };
    assert_eq!(package.name, "typescript");
    assert!(package.footprint.logical_bytes > 1000);
    assert_eq!(globals[1].packages[0].name, "@a/b");
}

#[test]
fn a_scope_separates_shared_downloads_from_installed_packages() {
    let fixture = Fixture::new();
    fixture.file(
        ".cargo/registry/cache/index.crates.io-1949cf8c6b5b557f/serde-1.0.1.crate",
        "x",
    );
    fixture.file("work/tool/Cargo.toml", "[package]\nname = \"tool\"");
    fixture.file("work/tool/Cargo.lock", "version = 4\n");
    fixture.file("work/web/package.json", r#"{"name":"web"}"#);
    fixture.package("work/web/node_modules/a", "a", "1.0.0", 10);
    fixture.package(".bun/install/global/node_modules/b", "b", "1.0.0", 10);

    let shared = fixture.scan_of(&["work"], ScanScope::Shared);
    assert!(shared.installations.is_empty());
    assert_eq!(shared.globals.len(), 1);
    // The projects are still read to tell which crates a lockfile records.
    assert_eq!(shared.crates.lockfiles_read, 1);
    assert_eq!(
        cached(&shared, "serde", "1.0.1").reference,
        CrateReference::NotObserved
    );

    let projects = fixture.scan_of(&["work"], ScanScope::Projects);
    assert_eq!(projects.installations.len(), 1);
    assert_eq!(projects.crates, CrateSources::default());
    assert!(projects.globals.is_empty());
}

#[test]
fn a_stopped_scan_claims_nothing() {
    let fixture = Fixture::new();
    fixture.file("a/Cargo.toml", "");
    fixture.file(".cargo/registry/cache/index.crates.io-1/a-1.0.0.crate", "x");
    let cancellation = CancellationToken::default();
    cancellation.cancel();
    let storage = scan_in(
        &fixture.environment,
        &CacheScanRequest {
            workspaces: vec![fixture.path("a")],
            exclusions: Vec::new(),
            ..CacheScanRequest::default()
        },
        &cancellation,
        &|_| {},
    );
    assert!(storage.cancelled);
    assert_eq!(storage.crates.not_observed_bytes, None);
}

#[test]
fn sources_are_reduced_to_a_host() {
    for (source, host) in [
        (
            "registry+https://github.com/rust-lang/crates.io-index",
            Some("crates.io"),
        ),
        (
            "git+ssh://git@git.example/team/private.git?rev=1",
            Some("git.example"),
        ),
        (
            "https://user:token@registry.example/x.tgz",
            Some("registry.example"),
        ),
        ("file:../local", None),
    ] {
        assert_eq!(source_host(source).as_deref(), host);
    }
}

#[cfg(unix)]
mod analyzer {
    use std::os::unix::fs::PermissionsExt;

    use super::*;
    use crate::error::DustError;

    /// Installs a fake analyzer in the fixture home.
    fn install(fixture: &Fixture, program: &str, script: &str) -> PathBuf {
        let path = fixture.file(
            &format!(".cargo/bin/{program}"),
            &format!("#!/bin/sh\n{script}\n"),
        );
        fs::set_permissions(&path, fs::Permissions::from_mode(0o755)).unwrap();
        path
    }

    fn option(fixture: &Fixture, analyzer: Analyzer) -> AnalyzerOption {
        analyzers::options_in(&fixture.environment, &fixture.path("app"))
            .unwrap()
            .into_iter()
            .find(|option| option.analyzer == analyzer)
            .unwrap()
    }

    fn run(option: &AnalyzerOption) -> DustResult<crate::models::AnalyzerReport> {
        let token = &option.plan.as_ref().unwrap().token;
        analyzers::run(token, true, &CancellationToken::default())
    }

    fn fixture() -> Fixture {
        let fixture = Fixture::new();
        fixture.file("app/Cargo.toml", "[package]\nname = \"app\"");
        fixture.file("app/package.json", "{}");
        fixture
    }

    #[test]
    fn a_missing_analyzer_offers_only_a_manual_command() {
        let option = option(&fixture(), Analyzer::Knip);
        assert!(option.plan.is_none());
        assert!(!option.manual_command.contains("npx"));
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn findings_are_read_from_the_reports() {
        let fixture = fixture();
        install(
            &fixture,
            "cargo-machete",
            r#"echo '{"crates":[{"package_name":"app","manifest_path":"./Cargo.toml","unused":["log"],"unused_build":["cc"],"ignored_used":[]}]}'; exit 1"#,
        );
        install(
            &fixture,
            "knip",
            r#"echo 'config says hello'; echo '{"issues":[{"file":"package.json","dependencies":[{"name":"lodash","line":3}],"devDependencies":[{"name":"jest"}]}],"suppressed":[]}'"#,
        );

        let report = run(&option(&fixture, Analyzer::CargoMachete)).unwrap();
        let found = |report: &crate::models::AnalyzerReport| {
            report
                .findings
                .iter()
                .map(|item| format!("{} {} {}", item.manifest, item.table, item.package))
                .collect::<Vec<_>>()
        };
        assert_eq!(
            found(&report),
            [
                "Cargo.toml dependencies log",
                "Cargo.toml build-dependencies cc"
            ]
        );
        let report = run(&option(&fixture, Analyzer::Knip)).unwrap();
        assert_eq!(
            found(&report),
            [
                "package.json dependencies lodash",
                "package.json devDependencies jest"
            ]
        );
        assert!(
            !report
                .command
                .iter()
                .any(|argument| argument.contains("fix"))
        );

        install(&fixture, "cargo-machete", "echo '{}'");
        let report = run(&option(&fixture, Analyzer::CargoMachete)).unwrap();
        assert!(report.findings.is_empty());
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn a_command_runs_once_and_only_as_it_was_shown() {
        let fixture = fixture();
        let program = install(&fixture, "cargo-machete", "echo '{}'");

        let shown = option(&fixture, Analyzer::CargoMachete);
        let token = &shown.plan.as_ref().unwrap().token;
        assert!(analyzers::run(token, false, &CancellationToken::default()).is_err());
        run(&shown).unwrap();
        assert!(matches!(run(&shown), Err(DustError::StaleReview(_))));

        let shown = option(&fixture, Analyzer::CargoMachete);
        fs::write(&program, "#!/bin/sh\necho replaced").unwrap();
        assert!(matches!(run(&shown), Err(DustError::StaleReview(_))));
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn failures_and_unknown_reports_are_errors() {
        let fixture = fixture();
        for (script, expected) in [
            (
                "echo 'Unrecognized argument: --json' >&2; exit 1",
                "Unrecognized argument",
            ),
            ("echo broken >&2; exit 2", "failed: broken"),
            ("echo 'found: log'", "understands"),
        ] {
            install(&fixture, "cargo-machete", script);
            let error = run(&option(&fixture, Analyzer::CargoMachete)).unwrap_err();
            assert!(error.to_string().contains(expected), "{error}");
        }
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn the_program_gets_no_secrets_and_leaves_nothing_behind() {
        let fixture = fixture();
        install(
            &fixture,
            "cargo-machete",
            r#"echo x > "$TMPDIR/file"; printf '{"crates":[{"manifest_path":"./%s","unused":["%s"]}]}' "$HOME" "$(/usr/bin/env | /usr/bin/grep -c CARGO)""#,
        );
        let report = run(&option(&fixture, Analyzer::CargoMachete)).unwrap();
        assert_eq!(report.findings[0].package, "0");
        let home = PathBuf::from("/").join(&report.findings[0].manifest);
        assert!(
            home.file_name()
                .unwrap()
                .to_string_lossy()
                .starts_with("dustfril-")
        );
        assert!(!home.exists());
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn the_program_cannot_read_keys_or_tokens() {
        let fixture = fixture();
        fixture.file(".ssh/id_test", "private");
        fixture.file(".npmrc", "//registry/:_authToken=private");
        fixture.file("app/notes", "public");
        let home = fixture.environment.home.display().to_string();
        install(
            &fixture,
            "cargo-machete",
            &format!(
                "for file in .ssh/id_test .npmrc app/notes; do read=\"$read$(/bin/cat '{home}'/$file 2>/dev/null)\"; done\nprintf '{{\"crates\":[{{\"manifest_path\":\"x\",\"unused\":[\"%s\"]}}]}}' \"$read\""
            ),
        );
        let report = run(&option(&fixture, Analyzer::CargoMachete)).unwrap();
        assert_eq!(report.findings[0].package, "public");
    }

    #[cfg(not(target_os = "macos"))]
    #[test]
    fn nothing_runs_where_the_system_cannot_restrict_it() {
        let fixture = fixture();
        install(&fixture, "cargo-machete", "echo x > ran; echo '{}'");
        let shown = option(&fixture, Analyzer::CargoMachete);
        assert!(!shown.plan.as_ref().unwrap().restricted);
        assert!(matches!(run(&shown), Err(DustError::Analyzer(_))));
        assert!(!fixture.path("app/ran").exists());
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn the_system_stops_file_changes_and_network_use() {
        let fixture = fixture();
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let port = listener.local_addr().unwrap().port();
        let script = format!(
            "echo x > changed\n/usr/bin/nc -z -w 2 127.0.0.1 {port} && exit 2\necho '{{}}'"
        );
        let program = install(&fixture, "cargo-machete", &script);
        // Without the restriction the same program does both.
        let status = std::process::Command::new(program)
            .current_dir(fixture.path("app"))
            .status()
            .unwrap();
        assert_eq!(status.code(), Some(2));
        fs::remove_file(fixture.path("app/changed")).unwrap();

        let shown = option(&fixture, Analyzer::CargoMachete);
        assert!(shown.plan.as_ref().unwrap().restricted);
        run(&shown).unwrap();
        assert!(!fixture.path("app/changed").exists());
    }
}
