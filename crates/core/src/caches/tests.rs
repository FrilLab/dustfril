use std::{collections::HashMap, ffi::OsString};

use tempfile::TempDir;

use super::*;
use crate::{
    models::{DeleteMode, ReviewCandidate, ScanScope},
    review::test_engine,
};

struct Fixture {
    _root: TempDir,
    environment: Environment,
}

impl Fixture {
    fn new() -> Self {
        let root = TempDir::new().unwrap();
        let home = fs::canonicalize(root.path()).unwrap().join("home");
        fs::create_dir(&home).unwrap();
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

    /// Creates a file and its parents, relative to the home directory.
    fn file(&self, relative: &str, content: &str) -> PathBuf {
        let path = self.path(relative);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(&path, content).unwrap();
        path
    }

    fn set(&mut self, name: &str, value: impl Into<OsString>) {
        self.environment
            .variables
            .insert(name.to_owned(), value.into());
    }

    fn review_with(&self, engine: &Engine, workspaces: &[&str]) -> Review {
        self.review_of(engine, workspaces, ScanScope::All)
    }

    fn review_of(&self, engine: &Engine, workspaces: &[&str], scope: ScanScope) -> Review {
        let request = CacheScanRequest {
            workspaces: workspaces.iter().map(|path| self.path(path)).collect(),
            exclusions: Vec::new(),
            scope,
        };
        review_in(
            engine,
            &self.environment,
            &request,
            &CancellationToken::default(),
            &|_| {},
        )
        .unwrap()
    }

    fn review(&self) -> Review {
        self.review_with(&test_engine(), &[])
    }
}

fn state(review: &Review, tool: &str) -> CacheProviderState {
    review
        .providers
        .iter()
        .find(|provider| provider.tool == tool)
        .unwrap()
        .state
}

fn at<'a>(review: &'a Review, path: &Path) -> Option<&'a ReviewCandidate> {
    review
        .candidates
        .iter()
        .find(|candidate| candidate.path == path)
}

/// Tool, files that identify its cache, the cache, and whether DustFril can
/// remove it.
const GLOBAL: &[(&str, &str, &str, bool)] = &[
    (
        "Cargo",
        ".cargo/registry/cache/index/a.crate",
        ".cargo/registry/cache",
        true,
    ),
    (
        "Cargo",
        ".cargo/registry/src/index/a/lib.rs",
        ".cargo/registry/src",
        true,
    ),
    (
        "Cargo",
        ".cargo/registry/index/a/config.json",
        ".cargo/registry/index",
        true,
    ),
    ("Cargo", ".cargo/git/db/a/HEAD", ".cargo/git/db", true),
    (
        "Cargo",
        ".cargo/git/checkouts/a/b/lib.rs",
        ".cargo/git/checkouts",
        true,
    ),
    (
        "Rust toolchains",
        ".rustup/toolchains/stable/bin/rustc",
        ".rustup/toolchains/stable",
        false,
    ),
    (
        "npm",
        ".npm/_cacache/content-v2/sha512/a",
        ".npm/_cacache",
        true,
    ),
    ("npm", ".npm/_npx/0a/package.json", ".npm/_npx", true),
    (
        "pnpm",
        "Library/pnpm/store/v11/files/00/a",
        "Library/pnpm/store",
        false,
    ),
    (
        "pnpm",
        "Library/Caches/pnpm/dlx/a",
        "Library/Caches/pnpm",
        true,
    ),
    (
        "Yarn",
        "Library/Caches/Yarn/v6/npm-a-1/package.json",
        "Library/Caches/Yarn/v6",
        true,
    ),
    ("Yarn", ".yarn/berry/cache/a.zip", ".yarn/berry/cache", true),
    (
        "Bun",
        ".bun/install/cache/a@1.0.0@@@1/package.json",
        ".bun/install/cache",
        true,
    ),
    (
        "Gradle",
        ".gradle/caches/modules-2/a",
        ".gradle/caches",
        true,
    ),
    (
        "Gradle",
        ".gradle/wrapper/dists/gradle-8.0-bin/a",
        ".gradle/wrapper/dists",
        true,
    ),
    ("Maven", ".m2/repository/a/a.jar", ".m2/repository", false),
    (
        "pip",
        "Library/Caches/pip/http-v2/a",
        "Library/Caches/pip",
        true,
    ),
    ("uv", ".cache/uv/CACHEDIR.TAG", ".cache/uv", false),
    (
        "Xcode",
        "Library/Developer/Xcode/Archives/a",
        "Library/Developer/Xcode/Archives",
        false,
    ),
    (
        "Xcode",
        "Library/Developer/CoreSimulator/Devices/a",
        "Library/Developer/CoreSimulator/Devices",
        false,
    ),
    (
        "Homebrew",
        "Library/Caches/Homebrew/downloads/a",
        "Library/Caches/Homebrew",
        false,
    ),
    (
        "Go",
        "go/pkg/mod/cache/download/a/@v/list",
        "go/pkg/mod",
        false,
    ),
    (
        "Swift packages",
        "Library/Caches/org.swift.swiftpm/repositories/a/HEAD",
        "Library/Caches/org.swift.swiftpm",
        true,
    ),
    (
        "Swift packages",
        "Library/Caches/org.swift.swiftpm/manifests/manifest.db",
        "Library/Caches/org.swift.swiftpm",
        true,
    ),
    (
        "Dart and Flutter",
        ".pub-cache/hosted/pub.dev/path-1.9.0/pubspec.yaml",
        ".pub-cache/hosted",
        true,
    ),
    (
        "NuGet",
        ".nuget/packages/a/1.0.0/.nupkg.metadata",
        ".nuget/packages",
        true,
    ),
    (
        "NuGet",
        ".local/share/NuGet/http-cache/67$ps:_api.nuget.org_v3_index.json/a.dat",
        ".local/share/NuGet/http-cache",
        true,
    ),
    (
        "Deno",
        "Library/Caches/deno/remote/https/deno.land/a",
        "Library/Caches/deno/remote",
        true,
    ),
    (
        "Deno",
        "Library/Caches/deno/npm/registry.npmjs.org/a/registry.json",
        "Library/Caches/deno/npm",
        true,
    ),
    (
        "conda",
        "miniconda3/pkgs/urls.txt",
        "miniconda3/pkgs",
        false,
    ),
    (
        "Android",
        ".android/avd/Pixel_9.avd/config.ini",
        ".android/avd",
        false,
    ),
    (
        "Android",
        "Library/Android/sdk/system-images/android-36/a",
        "Library/Android/sdk/system-images",
        false,
    ),
    (
        "Android",
        "Library/Caches/Google/AndroidStudio2026.1/caches/a",
        "Library/Caches/Google/AndroidStudio2026.1",
        false,
    ),
];

#[test]
fn every_provider_finds_its_documented_location() {
    for (tool, file, cache, removable) in GLOBAL {
        let fixture = Fixture::new();
        fixture.file(file, "12345");

        let review = fixture.review();

        assert_eq!(state(&review, tool), CacheProviderState::Found, "{cache}");
        assert_eq!(review.candidates.len(), 1, "{cache}");
        let candidate = at(&review, &fixture.path(cache)).expect(cache);
        assert_eq!(candidate.footprint.logical_bytes, 5, "{cache}");
        assert_eq!(
            candidate.action == ActionPolicy::TrashOrPermanent,
            *removable,
            "{cache}"
        );
        assert_ne!(candidate.manual_action.is_some(), *removable, "{cache}");
        assert!(!candidate.selected_by_default, "{cache}");
        assert!(!candidate.impact.is_empty() && !candidate.evidence.is_empty());
    }
}

/// Folders at the expected location that hold something else.
#[test]
fn a_folder_without_the_tools_layout_is_not_offered() {
    for (tool, file) in [
        ("Rust toolchains", ".rustup/toolchains/notes/readme"),
        ("npm", ".npm/_cacache/my-notes.txt"),
        ("npm", ".npm/_npx/my-notes.txt"),
        ("pnpm", "Library/pnpm/store/my-notes.txt"),
        ("pnpm", "Library/Caches/pnpm/my-notes.txt"),
        ("Yarn", "Library/Caches/Yarn/v6/my-notes.txt"),
        ("Yarn", ".yarn/berry/cache/my-notes.txt"),
        ("Bun", ".bun/install/cache/my-notes.txt"),
        ("Gradle", ".gradle/caches/my-notes.txt"),
        ("Gradle", ".gradle/wrapper/dists/my-notes.txt"),
        ("pip", "Library/Caches/pip/my-notes.txt"),
        ("uv", ".cache/uv/my-notes.txt"),
        ("Homebrew", "Library/Caches/Homebrew/my-notes.txt"),
        ("Go", "go/pkg/mod/my-notes.txt"),
        ("Go", "Library/Caches/go-build/README"),
        ("CocoaPods", "Library/Caches/CocoaPods/Pods/VERSION"),
        (
            "Swift packages",
            "Library/Caches/org.swift.swiftpm/manifests/notes.txt",
        ),
        ("Dart and Flutter", ".pub-cache/hosted/mine/notes/a.txt"),
        ("NuGet", ".nuget/packages/a/1.0.0/notes.txt"),
        ("NuGet", ".local/share/NuGet/http-cache/mine/a.dat"),
        ("Composer", "Library/Caches/composer/files/notes.txt"),
        ("Deno", "Library/Caches/deno/remote/notes.txt"),
        ("Deno", "Library/Caches/deno/npm/mine/a"),
        ("conda", "miniconda3/pkgs/notes.txt"),
        ("Android", ".android/avd/notes/a.txt"),
        ("Android", "Library/Android/sdk/system-images/mine/a"),
        ("Android", "Library/Caches/Google/AndroidStudioNotes/a"),
    ] {
        let fixture = Fixture::new();
        fixture.file(file, "mine");

        let review = fixture.review();

        assert!(review.candidates.is_empty(), "{file}");
        assert_eq!(
            state(&review, tool),
            CacheProviderState::Unsupported,
            "{file}"
        );
    }
}

#[test]
fn a_missing_tool_is_reported_as_not_found_rather_than_empty() {
    let review = Fixture::new().review();

    assert!(review.candidates.is_empty());
    assert_eq!(review.providers.len(), 21);
    assert!(
        review
            .providers
            .iter()
            .all(|provider| provider.state == CacheProviderState::NotFound)
    );
}

/// Caches that only several files together identify.
#[test]
fn caches_with_a_marker_and_a_folder_are_found() {
    let fixture = Fixture::new();
    for file in [
        "Library/Caches/go-build/README",
        "Library/Caches/go-build/00/a-d",
        "Library/Caches/CocoaPods/Pods/VERSION",
        "Library/Caches/CocoaPods/Pods/Release/A/1.0/a.m",
        "Library/Caches/composer/repo/a.json",
        "Library/Caches/composer/files/a.zip",
    ] {
        fixture.file(file, "x");
    }

    let review = fixture.review();

    assert_eq!(review.candidates.len(), 3);
    for path in [
        "Library/Caches/go-build",
        "Library/Caches/CocoaPods/Pods",
        "Library/Caches/composer",
    ] {
        let candidate = at(&review, &fixture.path(path)).expect(path);
        assert_eq!(candidate.action, ActionPolicy::TrashOrPermanent, "{path}");
    }
}

/// These folders mix downloads with things that cannot be downloaded again.
#[test]
fn saved_data_and_installed_programs_beside_a_cache_are_not_offered() {
    let fixture = Fixture::new();
    for file in [
        ".pub-cache/hosted/pub.dev/a-1.0.0/pubspec.yaml",
        ".pub-cache/bin/my-tool",
        ".pub-cache/global_packages/my_tool/pubspec.lock",
        "Library/Caches/deno/remote/https/deno.land/a",
        "Library/Caches/deno/location_data/a/local_storage",
        "Library/Caches/deno/deno_history.txt",
    ] {
        fixture.file(file, "x");
    }

    let review = fixture.review();

    let mut paths = review
        .candidates
        .iter()
        .map(|candidate| candidate.path.clone())
        .collect::<Vec<_>>();
    paths.sort();
    assert_eq!(
        paths,
        [
            fixture.path(".pub-cache/hosted"),
            fixture.path("Library/Caches/deno/remote"),
        ]
    );
}

#[test]
fn go_uses_its_own_settings_and_the_first_gopath() {
    let mut fixture = Fixture::new();
    let list = std::env::join_paths([fixture.path("first"), fixture.path("second")]).unwrap();
    fixture.set("GOPATH", list);
    fixture.file("first/pkg/mod/cache/download/a", "x");
    fixture.file("second/pkg/mod/cache/download/a", "x");
    fixture.file("go/pkg/mod/cache/download/a", "x");
    let cache = fixture.path("disk/go");
    fixture.file(
        "Library/Application Support/go/env",
        &format!("GOCACHE={}\n", cache.display()),
    );
    fixture.file("disk/go/README", "x");
    fixture.file("disk/go/00/a", "x");

    let review = fixture.review();

    assert_eq!(review.candidates.len(), 2);
    assert!(at(&review, &cache).is_some());
    assert!(at(&review, &fixture.path("first/pkg/mod")).is_some());
}

#[test]
fn conda_uses_every_configured_folder_or_the_one_beside_its_program() {
    let mut fixture = Fixture::new();
    for folder in ["miniconda3/pkgs", "first", "second", "third", "opt/pkgs"] {
        fixture.file(&format!("{folder}/urls.txt"), "x");
    }
    let found = |fixture: &Fixture| {
        let mut paths = fixture
            .review()
            .candidates
            .into_iter()
            .filter(|candidate| candidate.owner == "conda")
            .map(|candidate| candidate.path)
            .collect::<Vec<_>>();
        paths.sort();
        paths
    };

    fixture.file("opt/bin/conda", "");
    fixture.set("PATH", fixture.path("opt/bin"));
    let beside = [fixture.path("miniconda3/pkgs"), fixture.path("opt/pkgs")];
    assert_eq!(found(&fixture), beside);

    fixture.file(
        ".condarc",
        "pkgs_dirs:\n  - ~/first\n  - path: ~/second\n    read_only: true\n",
    );
    let configured = [fixture.path("first"), fixture.path("second")];
    assert_eq!(found(&fixture), configured);

    fixture.set("CONDA_PKGS_DIRS", fixture.path("third"));
    assert_eq!(found(&fixture), [fixture.path("third")]);
}

#[test]
fn locations_from_variables_and_settings_replace_the_default() {
    let mut fixture = Fixture::new();
    let custom = fixture.path("disk/npm");
    fixture.set("npm_config_cache", custom.clone());
    fixture.file("disk/npm/_cacache/index-v5/a", "x");
    fixture.file(".npm/_cacache/index-v5/a", "old");
    fixture.file(
        ".bunfig.toml",
        "[install.cache]\ndir = \"~/disk/bun\"\n[install.scopes]\nx = { token = \"secret\" }",
    );
    fixture.file("disk/bun/a@1@@@1/package.json", "{}");
    fixture.file(".yarnrc", "cache-folder \"~/disk/yarn\"");
    fixture.file("disk/yarn/v6/npm-a/package.json", "{}");
    fixture.file(".config/pip/pip.conf", "[global]\ncache-dir = ~/disk/pip");
    fixture.file("disk/pip/wheels/a", "x");
    fixture.file(
        "Library/Preferences/pnpm/config.yaml",
        "storeDir: ~/disk/pnpm",
    );
    fixture.file("disk/pnpm/v11/files/a", "x");
    fixture.set("GRADLE_USER_HOME", fixture.path("disk/gradle"));
    fixture.file("disk/gradle/caches/modules-2/a", "x");
    fixture.file(
        ".composer/config.json",
        r#"{"config":{"cache-dir":"~/disk/composer","github-oauth":{"github.com":"secret"}}}"#,
    );
    fixture.file("disk/composer/repo/a", "x");
    fixture.file("disk/composer/files/a", "x");
    fixture.file(".cocoapods/config.yaml", "cache_root: ~/disk/pods");
    fixture.file("disk/pods/Pods/VERSION", "1.16.2");
    fixture.file("disk/pods/Pods/Specs/a", "x");
    fixture.set("PUB_CACHE", fixture.path("disk/pub"));
    fixture.file("disk/pub/hosted/pub.dev/a-1/pubspec.yaml", "x");
    fixture.set("NUGET_PACKAGES", fixture.path("disk/nuget"));
    fixture.file("disk/nuget/a/1/.nupkg.metadata", "x");
    fixture.set("DENO_DIR", fixture.path("disk/deno"));
    fixture.file("disk/deno/remote/https/a", "x");

    let review = fixture.review();

    for path in [
        "disk/composer",
        "disk/pods/Pods",
        "disk/pub/hosted",
        "disk/nuget",
        "disk/deno/remote",
        "disk/npm/_cacache",
        "disk/bun",
        "disk/yarn/v6",
        "disk/pip",
        "disk/pnpm",
        "disk/gradle/caches",
    ] {
        let candidate = at(&review, &fixture.path(path)).expect(path);
        assert_eq!(
            candidate.evidence[0].kind,
            EvidenceKind::ConfiguredLocation,
            "{path}"
        );
    }
    assert!(at(&review, &fixture.path(".npm/_cacache")).is_none());
    assert!(!serde_json::to_string(&review).unwrap().contains("secret"));
}

#[test]
fn locations_that_cannot_be_resolved_are_reported_and_not_guessed() {
    let mut fixture = Fixture::new();
    fixture.file(".npmrc", "cache=${WORK}/npm\n//registry/:_authToken=secret");
    fixture.file(".npm/_cacache/content-v2/a", "x");
    fixture.set("PIP_CACHE_DIR", "relative/pip");
    fixture.file("Library/Caches/pip/http/a", "x");
    fixture.file(
        ".m2/settings.xml",
        "<settings><localRepository>/disk</localRepository></settings>",
    );
    fixture.file(".m2/repository/a.jar", "x");
    fixture.file(
        ".nuget/NuGet/NuGet.Config",
        r#"<configuration><config><add key="globalPackagesFolder" value="/disk"/></config></configuration>"#,
    );
    fixture.file(".nuget/packages/a/1/.nupkg.metadata", "x");

    let review = fixture.review();

    assert!(review.candidates.is_empty());
    for tool in ["npm", "pip", "Maven", "NuGet"] {
        assert_eq!(
            state(&review, tool),
            CacheProviderState::Unsupported,
            "{tool}"
        );
    }
    assert!(!serde_json::to_string(&review).unwrap().contains("secret"));
}

#[cfg(unix)]
#[test]
fn a_linked_cache_is_never_offered() {
    let fixture = Fixture::new();
    fixture.file("elsewhere/content-v2/a", "x");
    fs::create_dir(fixture.path(".npm")).unwrap();
    std::os::unix::fs::symlink(fixture.path("elsewhere"), fixture.path(".npm/_cacache")).unwrap();

    let review = fixture.review();

    assert!(review.candidates.is_empty());
    assert_eq!(state(&review, "npm"), CacheProviderState::Unsupported);
}

#[test]
fn xcode_build_data_is_offered_per_project() {
    let fixture = Fixture::new();
    let data = "Library/Developer/Xcode/DerivedData";
    fixture.file(
        &format!("{data}/App-abc/info.plist"),
        r#"<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict><key>WorkspacePath</key><string>/work/App/App.xcodeproj</string></dict></plist>"#,
    );
    fixture.file(&format!("{data}/ModuleCache.noindex/a.pcm"), "x");
    fixture.file(&format!("{data}/mine/notes.txt"), "keep");

    let review = fixture.review();

    assert_eq!(review.candidates.len(), 2);
    let app = at(&review, &fixture.path(&format!("{data}/App-abc"))).unwrap();
    assert_eq!(app.name, "Build and index data: App");
    assert!(app.evidence[0].detail.contains("/work/App/App.xcodeproj"));
    assert!(!app.shared);
}

#[test]
fn a_configured_cargo_target_offers_only_recognised_profiles() {
    let mut fixture = Fixture::new();
    fixture.set("CARGO_TARGET_DIR", fixture.path("shared"));
    for profile in ["debug", "wasm32-unknown-unknown/release"] {
        fixture.file(&format!("shared/{profile}/.fingerprint/a"), "x");
        fixture.file(&format!("shared/{profile}/deps/a"), "x");
    }
    fixture.file("shared/documents/thesis.txt", "keep");

    let review = fixture.review();

    let mut paths = review
        .candidates
        .iter()
        .map(|candidate| candidate.path.clone())
        .collect::<Vec<_>>();
    paths.sort();
    assert_eq!(
        paths,
        [
            fixture.path("shared/debug"),
            fixture.path("shared/wasm32-unknown-unknown/release")
        ]
    );
    assert!(review.candidates.iter().all(|candidate| candidate.shared));
}

#[test]
fn project_caches_need_the_tool_to_be_declared() {
    let fixture = Fixture::new();
    fixture.file(
        "work/web/package.json",
        r#"{"dependencies":{"next":"15"},"devDependencies":{"vite":"6"}}"#,
    );
    fixture.file("work/web/.next/cache/a", "x");
    fixture.file("work/web/.next/server/page.js", "keep");
    fixture.file("work/web/node_modules/.vite/a", "x");
    fixture.file("work/web/node_modules/.cache/babel/a", "x");
    fixture.file("work/web/.turbo/cache/a", "turbo is not declared");
    for folder in [".nuxt", ".svelte-kit", "node_modules/.astro"] {
        fixture.file(&format!("work/web/{folder}/a"), "not declared");
        fixture.file(&format!("work/site/{folder}/a"), "x");
    }
    fixture.file(
        "work/site/package.json",
        r#"{"dependencies":{"nuxt":"4","astro":"5"},"devDependencies":{"@sveltejs/kit":"2"}}"#,
    );
    fixture.file(
        "work/mono/package.json",
        r#"{"devDependencies":{"turbo":"2"}}"#,
    );
    fixture.file("work/mono/.turbo/cache/a", "x");
    fixture.file("work/mono/.turbo/config.json", "keep");
    fixture.file("work/web/.yarn/cache/a.zip", "x");
    fixture.file("work/other/.next/cache/a", "no manifest");
    fixture.file("work/app/settings.gradle", "");
    fixture.file("work/app/.gradle/buildOutputCleanup/a", "x");
    fixture.file("work/configured/settings.gradle", "");
    fixture.file("work/configured/.gradle/buildOutputCleanup/a", "x");
    fixture.file("work/configured/.gradle/init.d/mine.gradle", "keep");
    fixture.file("work/tool/Cargo.toml", "[package]");
    fixture.file(
        "work/tool/.cargo/config.toml",
        "[build]\ntarget-dir = \"out\"",
    );
    fixture.file("work/tool/out/debug/.fingerprint/a", "x");
    fixture.file("work/tool/out/debug/deps/a", "x");

    let review = fixture.review_with(&test_engine(), &["work"]);

    let mut found = review
        .candidates
        .iter()
        .map(|candidate| {
            (
                candidate
                    .path
                    .strip_prefix(fixture.path("work"))
                    .unwrap()
                    .display()
                    .to_string(),
                candidate.action == ActionPolicy::TrashOrPermanent,
            )
        })
        .collect::<Vec<_>>();
    found.sort();
    assert_eq!(
        found,
        [
            ("app/.gradle", true),
            ("mono/.turbo/cache", true),
            ("site/.nuxt", true),
            ("site/.svelte-kit", true),
            ("site/node_modules/.astro", true),
            ("tool/out/debug", true),
            ("web/.next/cache", true),
            ("web/.yarn/cache", false),
            ("web/node_modules/.cache", true),
            ("web/node_modules/.vite", true),
        ]
        .map(|(path, removable)| (path.to_owned(), removable))
    );
}

#[test]
fn projects_of_an_excluded_workspace_are_not_searched() {
    let fixture = Fixture::new();
    fixture.file("work/web/package.json", r#"{"dependencies":{"next":"15"}}"#);
    fixture.file("work/web/.next/cache/a", "x");
    let mut warnings = Vec::new();
    let mut request = CacheScanRequest {
        workspaces: vec![fixture.path("work/web")],
        exclusions: Vec::new(),
        ..CacheScanRequest::default()
    };
    let token = CancellationToken::default();
    assert_eq!(projects_in(&request, &token, &mut warnings).len(), 1);

    request.exclusions = vec![fs::canonicalize(fixture.path("work")).unwrap()];
    assert!(projects_in(&request, &token, &mut warnings).is_empty());
    assert!(warnings[0].contains("excluded"));
}

#[test]
fn a_scope_separates_shared_caches_from_those_of_projects() {
    let fixture = Fixture::new();
    fixture.file(".npm/_cacache/content-v2/a", "shared");
    fixture.file("work/web/package.json", r#"{"dependencies":{"next":"15"}}"#);
    fixture.file("work/web/.next/cache/a", "x");
    let shared = fixture.path(".npm/_cacache");
    let own = fixture.path("work/web/.next/cache");
    let paths = |scope| {
        let review = fixture.review_of(&test_engine(), &["work"], scope);
        let paths = review
            .candidates
            .iter()
            .map(|candidate| candidate.path.clone())
            .collect::<HashSet<_>>();
        (paths, review.providers.is_empty())
    };

    assert_eq!(
        paths(ScanScope::All),
        (HashSet::from([shared.clone(), own.clone()]), false)
    );
    assert_eq!(paths(ScanScope::Shared), (HashSet::from([shared]), false));
    assert_eq!(paths(ScanScope::Projects), (HashSet::from([own]), true));
}

#[test]
fn reviewed_caches_are_removed_and_everything_else_stays() {
    let fixture = Fixture::new();
    fixture.file(".npm/_cacache/content-v2/a", "12345");
    let logs = fixture.file(".npm/_logs/a.log", "keep");
    let configuration = fixture.file(".gradle/gradle.properties", "keep");
    fixture.file(".gradle/caches/modules-2/a", "123");
    let engine = test_engine();
    let review = fixture.review_with(&engine, &[]);
    let ids = review
        .candidates
        .iter()
        .map(|candidate| candidate.id.clone())
        .collect::<Vec<_>>();

    let plan = engine
        .prepare(&review.id, &ids, DeleteMode::Permanent)
        .unwrap();
    let execution = engine
        .execute(&plan.token, false, &CancellationToken::default(), &|_| {})
        .unwrap();

    assert_eq!(execution.result.deleted_paths.len(), 2);
    assert_eq!(execution.result.freed_size_bytes, 8);
    assert!(logs.exists() && configuration.exists());
    assert!(!fixture.path(".npm/_cacache").exists());
}

#[test]
fn a_cache_replaced_after_the_review_is_not_removed() {
    let fixture = Fixture::new();
    fixture.file(".npm/_cacache/content-v2/a", "12345");
    let engine = test_engine();
    let review = fixture.review_with(&engine, &[]);
    fs::rename(fixture.path(".npm/_cacache"), fixture.path("moved")).unwrap();
    let replacement = fixture.file(".npm/_cacache/thesis.txt", "keep");

    let plan = engine
        .prepare(
            &review.id,
            &[review.candidates[0].id.clone()],
            DeleteMode::Permanent,
        )
        .unwrap();

    assert!(plan.items[0].refused.is_some());
    assert!(replacement.exists());
}

#[test]
fn review_only_stores_cannot_be_planned() {
    let fixture = Fixture::new();
    let file = fixture.file("Library/pnpm/store/v11/files/a", "x");
    let engine = test_engine();
    let review = fixture.review_with(&engine, &[]);

    let plan = engine.prepare(
        &review.id,
        &[review.candidates[0].id.clone()],
        DeleteMode::Trash,
    );

    assert!(plan.is_err());
    assert_eq!(
        review.candidates[0].manual_action.as_deref(),
        Some("pnpm store prune")
    );
    assert!(file.exists());
}

#[test]
fn stopping_keeps_only_complete_measurements_and_says_so() {
    let fixture = Fixture::new();
    fixture.file(".npm/_cacache/content-v2/a", "x");
    let cancellation = CancellationToken::new();
    cancellation.cancel();

    let review = review_in(
        &test_engine(),
        &fixture.environment,
        &CacheScanRequest::default(),
        &cancellation,
        &|_| {},
    )
    .unwrap();

    assert!(review.candidates.is_empty());
    assert!(review.warnings[0].contains("stopped"));
}

#[test]
fn other_systems_do_not_offer_unverified_removal() {
    let mut fixture = Fixture::new();
    fixture.environment.system = System::Linux;
    fixture.file(".npm/_cacache/content-v2/a", "x");
    fixture.file(".cache/pip/http/a", "x");

    let review = fixture.review();

    assert_eq!(review.candidates.len(), 2);
    assert!(
        review
            .candidates
            .iter()
            .all(|candidate| candidate.action == ActionPolicy::ReviewOnly)
    );

    fixture.environment.system = System::Other;
    assert_eq!(
        state(&fixture.review(), "npm"),
        CacheProviderState::Unsupported
    );
}
