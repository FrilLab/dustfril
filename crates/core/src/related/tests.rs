use std::collections::HashMap;

use tempfile::TempDir;

use super::*;
use crate::{
    active_use::ProcessSnapshot,
    artifact_snapshot::ArtifactSnapshotStore,
    caches::System,
    dependency_baseline::DependencyBaselineStore,
    models::{
        AnalysisResult, CleanupItemStatus, Consequence, DeleteMode, DependencyBaseline,
        DependencyBaselineState, ReviewCandidate, ReviewExecution, ReviewPlan,
    },
    review::{test_engine, test_engine_in},
};

const APP_ID: &str = "com.example.demo";

struct Fixture {
    _root: TempDir,
    environment: Environment,
    state: StateFiles,
    engine: Engine,
}

impl Fixture {
    fn new() -> Self {
        Self::with_processes(ProcessSnapshot::empty)
    }

    fn with_processes(processes: fn() -> ProcessSnapshot) -> Self {
        let root = TempDir::new().unwrap();
        let home = fs::canonicalize(root.path()).unwrap().join("home");
        fs::create_dir(&home).unwrap();
        Self {
            engine: test_engine_in(&home, processes),
            state: StateFiles {
                baselines: home.join("state/baselines.json"),
                snapshots: home.join("state/snapshots.json"),
            },
            environment: Environment {
                home,
                system: System::MacOs,
                variables: HashMap::new(),
            },
            _root: root,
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

    /// Recently changed output is not recommended, so this one is old.
    fn old_output(&self, relative: &str) {
        let file = self.file(relative, "output");
        let old = std::time::SystemTime::now() - std::time::Duration::from_secs(400 * 86_400);
        for path in [file.as_path(), file.parent().unwrap()] {
            fs::File::open(path).unwrap().set_modified(old).unwrap();
        }
    }

    fn app(&self, relative: &str, identifier: &str) -> PathBuf {
        self.named_app(relative, identifier, "Demo", None)
    }

    fn named_app(
        &self,
        relative: &str,
        identifier: &str,
        name: &str,
        display_name: Option<&str>,
    ) -> PathBuf {
        let display_name = display_name
            .map(|name| format!("<key>CFBundleDisplayName</key><string>{name}</string>"))
            .unwrap_or_default();
        self.file(&format!("{relative}/Contents/MacOS/demo"), "binary");
        self.file(
            &format!("{relative}/Contents/Info.plist"),
            &format!(
                r#"<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>{identifier}</string>
<key>CFBundleName</key><string>{name}</string>{display_name}
<key>CFBundleShortVersionString</key><string>1.2</string>
<key>CFBundlePackageType</key><string>APPL</string>
</dict></plist>"#
            ),
        );
        self.path(relative)
    }

    fn try_review(&self, target: &Path) -> DustResult<Review> {
        review_in(
            &self.engine,
            &self.environment,
            &self.state,
            target,
            &[],
            &CancellationToken::default(),
        )
    }

    fn review(&self, target: &Path) -> Review {
        self.try_review(target).unwrap()
    }

    fn plan(&self, review: &Review, paths: &[&Path], mode: DeleteMode) -> ReviewPlan {
        let ids = paths
            .iter()
            .map(|path| at(review, path).id.clone())
            .collect::<Vec<_>>();
        self.engine.prepare(&review.id, &ids, mode).unwrap()
    }

    fn run(&self, plan: &ReviewPlan) -> ReviewExecution {
        self.engine
            .execute(&plan.token, true, &CancellationToken::default(), &|_| {})
            .unwrap()
    }

    fn save_state(&self, workspaces: &[&Path]) {
        let id = |path: &Path| path.display().to_string();
        DependencyBaselineStore::new(&self.state.baselines)
            .save(&DependencyBaselineState {
                projects: workspaces
                    .iter()
                    .map(|path| {
                        let baseline = DependencyBaseline {
                            workspace_id: id(path),
                            inventories: Default::default(),
                        };
                        (id(path), baseline)
                    })
                    .collect(),
                ..DependencyBaselineState::default()
            })
            .unwrap();
        for path in workspaces {
            ArtifactSnapshotStore::new(&self.state.snapshots)
                .record(path, &AnalysisResult::default())
                .unwrap();
        }
    }
}

fn at<'a>(review: &'a Review, path: &Path) -> &'a ReviewCandidate {
    review
        .candidates
        .iter()
        .find(|candidate| candidate.path == path)
        .unwrap_or_else(|| panic!("{} is not listed", path.display()))
}

fn paths(review: &Review) -> Vec<&Path> {
    review
        .candidates
        .iter()
        .map(|candidate| candidate.path.as_path())
        .collect()
}

fn preselected(review: &Review) -> Vec<&Path> {
    review
        .candidates
        .iter()
        .filter(|candidate| candidate.selected_by_default)
        .map(|candidate| candidate.path.as_path())
        .collect()
}

fn kind(review: &Review) -> TargetKind {
    review.target.as_ref().unwrap().kind
}

fn statuses(execution: &ReviewExecution) -> Vec<CleanupItemStatus> {
    execution
        .result
        .items
        .iter()
        .map(|item| item.status)
        .collect()
}

#[test]
fn projects_list_only_output_their_metadata_proves() {
    for (metadata, content, artifact) in [
        ("Cargo.toml", "[package]\nname = \"a\"", "target"),
        ("package.json", "{}", "node_modules"),
        ("build.gradle", "", "build"),
    ] {
        let fixture = Fixture::new();
        let project = fixture.path("work/app");
        fixture.file(&format!("work/app/{metadata}"), content);
        fixture.old_output(&format!("work/app/{artifact}/out"));
        fixture.file("work/app/src/target/kept", "source");
        fixture.file(&format!("work/{artifact}/kept"), "sibling");

        let review = fixture.review(&project);

        assert_eq!(kind(&review), TargetKind::ProjectDirectory);
        assert_eq!(paths(&review), [project.as_path(), &project.join(artifact)]);
        assert_eq!(preselected(&review), [project.join(artifact)]);
        let target = review.target.as_ref().unwrap();
        assert_eq!(target.candidate_id, Some(at(&review, &project).id.clone()));
        assert_eq!(at(&review, &project).category, CandidateCategory::Primary);
    }
}

#[test]
fn keeping_the_project_removes_only_its_output() {
    let fixture = Fixture::new();
    let project = fixture.path("work/app");
    let manifest = fixture.file("work/app/Cargo.toml", "");
    fixture.file("work/app/target/out", "output");

    let review = fixture.review(&project);
    let plan = fixture.plan(&review, &[&project.join("target")], DeleteMode::Trash);
    assert_eq!(
        statuses(&fixture.run(&plan)),
        [CleanupItemStatus::MovedToTrash]
    );
    assert!(manifest.exists() && !project.join("target").exists());
}

#[test]
fn removing_the_project_covers_its_output_once() {
    let fixture = Fixture::new();
    let project = fixture.path("work/app");
    fixture.file("work/app/Cargo.toml", "x");
    fixture.file("work/app/target/out", "output");
    let neighbour = fixture.file("work/other/Cargo.toml", "x");

    let review = fixture.review(&project);
    assert_eq!(
        at(&review, &project.join("target")).contained_in,
        [at(&review, &project).id.clone()]
    );
    let plan = fixture.plan(
        &review,
        &[&project.join("target"), &project],
        DeleteMode::Permanent,
    );

    assert_eq!(
        plan.selected_bytes,
        at(&review, &project).footprint.logical_bytes
    );
    assert_eq!(plan.acknowledge, [CandidateCategory::Primary]);
    assert!(
        plan.warnings
            .iter()
            .any(|warning| warning.contains("not in a Git repository"))
    );
    let execution = fixture.run(&plan);
    assert_eq!(
        statuses(&execution),
        [
            CleanupItemStatus::Removed,
            CleanupItemStatus::CoveredByParent
        ]
    );
    assert_eq!(execution.result.freed_size_bytes, plan.selected_bytes);
    assert!(!project.exists() && neighbour.exists());
}

#[test]
fn saved_state_belongs_to_one_exact_workspace() {
    let fixture = Fixture::new();
    let project = fixture.path("one/app");
    let namesake = fixture.path("two/app");
    fixture.file("one/app/Cargo.toml", "");
    fixture.file("two/app/Cargo.toml", "");
    fixture.save_state(&[&project, &namesake]);

    let review = fixture.review(&project);
    let state = review
        .candidates
        .iter()
        .filter(|candidate| candidate.category == CandidateCategory::DustFrilState)
        .collect::<Vec<_>>();
    assert_eq!(state.len(), 2);
    assert!(state.iter().all(|candidate| {
        !candidate.selected_by_default
            && candidate.blocked.is_none()
            && !candidate.path.to_string_lossy().contains("two/app")
    }));

    let everything = paths(&review);
    let plan = fixture.plan(&review, &everything, DeleteMode::Trash);
    assert!(
        plan.warnings
            .iter()
            .any(|warning| warning.contains("does not go to the Trash"))
    );
    assert_eq!(
        statuses(&fixture.run(&plan)),
        [
            CleanupItemStatus::Removed,
            CleanupItemStatus::Removed,
            CleanupItemStatus::MovedToTrash
        ]
    );

    let baselines = DependencyBaselineStore::new(&fixture.state.baselines)
        .load()
        .unwrap();
    assert_eq!(
        baselines.projects.keys().collect::<Vec<_>>(),
        [&namesake.display().to_string()]
    );
    let snapshots = ArtifactSnapshotStore::new(&fixture.state.snapshots);
    assert_eq!(snapshots.load_workspace(&namesake).unwrap().len(), 1);
    assert_eq!(snapshots.load_all().unwrap().len(), 1);
}

#[test]
fn state_saved_after_the_review_is_kept() {
    let fixture = Fixture::new();
    let project = fixture.path("app");
    fixture.file("app/Cargo.toml", "");
    fixture.save_state(&[&project]);
    let review = fixture.review(&project);
    let snapshots = review
        .candidates
        .iter()
        .find(|candidate| candidate.name == "Artifact snapshots")
        .unwrap();
    let plan = fixture.plan(&review, &[&snapshots.path], DeleteMode::Trash);

    let store = ArtifactSnapshotStore::new(&fixture.state.snapshots);
    store.record(&project, &AnalysisResult::default()).unwrap();

    assert_eq!(statuses(&fixture.run(&plan)), [CleanupItemStatus::Changed]);
    assert_eq!(store.load_workspace(&project).unwrap().len(), 2);
}

#[test]
fn unreadable_state_is_reported_and_hides_nothing_else() {
    let fixture = Fixture::new();
    fixture.file("app/Cargo.toml", "");
    fixture.old_output("app/target/out");
    fixture.file("state/baselines.json", "not json");

    let review = fixture.review(&fixture.path("app"));

    assert!(review.warnings[0].contains("Dependency baselines were not read"));
    assert_eq!(preselected(&review), [fixture.path("app/target")]);
}

#[test]
fn files_have_only_companions_that_name_them() {
    let fixture = Fixture::new();
    let script = fixture.file("web/app.js", "run()\n//# sourceMappingURL=app.js.map\n");
    let map = fixture.file("web/app.js.map", "{}");
    for lookalike in [
        "web/app.css",
        "web/app.js.map.old",
        "web/app.ts",
        "app.js.map",
    ] {
        fixture.file(lookalike, "x");
    }

    let review = fixture.review(&script);
    assert_eq!(kind(&review), TargetKind::OrdinaryFile);
    assert_eq!(paths(&review), [script.as_path(), &map]);
    assert!(preselected(&review).is_empty());

    let plan = fixture.plan(&review, &[&script, &map], DeleteMode::Trash);
    assert_eq!(
        statuses(&fixture.run(&plan)),
        [CleanupItemStatus::MovedToTrash; 2]
    );
    assert!(fixture.path("web/app.css").exists() && fixture.path("app.js.map").exists());

    // The same names without a reference are unrelated.
    let script = fixture.file("web/lib.js", "run()\n");
    fixture.file("web/lib.js.map", "{}");
    assert_eq!(paths(&fixture.review(&script)), [script.as_path()]);
}

#[test]
fn debug_symbols_must_contain_the_binary() {
    let fixture = Fixture::new();
    let binary = fixture.file("bin/tool", "binary");
    fixture.file("bin/tool.dSYM/Contents/Resources/DWARF/other", "symbols");
    assert_eq!(paths(&fixture.review(&binary)), [binary.as_path()]);

    fixture.file("bin/tool.dSYM/Contents/Resources/DWARF/tool", "symbols");
    assert_eq!(
        paths(&fixture.review(&binary)),
        [binary.as_path(), &fixture.path("bin/tool.dSYM")]
    );
}

#[test]
fn applications_own_only_exact_identifiers() {
    let fixture = Fixture::new();
    let app = fixture.app("Applications/Demo App é.app", APP_ID);
    let cache = "Library/Caches/com.example.demo";
    let settings = "Library/Preferences/com.example.demo.plist";
    let windows = "Library/Saved Application State/com.example.demo.savedState";
    let support = "Library/Application Support/com.example.demo";
    let container = "Library/Containers/com.example.demo";
    for directory in [cache, windows, support, container] {
        fixture.file(&format!("{directory}/data"), "x");
    }
    fixture.file(settings, "x");
    for lookalike in [
        "Library/Caches/com.example.demo.fake/data",
        "Library/Caches/Demo Helper/data",
        "Library/Application Support/demo/data",
        "Library/Preferences/com.example.demo.helper.plist",
        "Library/Group Containers/com.example.demo/data",
        "Library/Keychains/com.example.demo/data",
    ] {
        fixture.file(lookalike, "x");
    }

    let review = fixture.review(&app);

    let target = review.target.as_ref().unwrap();
    assert_eq!(target.kind, TargetKind::Application);
    assert_eq!(target.name, "Demo");
    assert_eq!(target.bundle_identifier.as_deref(), Some(APP_ID));
    assert_eq!(target.version.as_deref(), Some("1.2"));
    let mut expected = vec![app.clone()];
    expected.extend(
        [cache, settings, windows, support, container].map(|relative| fixture.path(relative)),
    );
    assert_eq!(paths(&review), expected);
    assert_eq!(preselected(&review), [fixture.path(cache)]);
    let container = at(&review, &fixture.path(container));
    assert_eq!(container.action, ActionPolicy::ReviewOnly);
    assert!(container.footprint.partial);
}

#[test]
fn an_application_is_removed_with_what_was_selected() {
    let fixture = Fixture::new();
    let app = fixture.app("Applications/Demo.app", APP_ID);
    fixture.file("Library/Caches/com.example.demo/data", "x");
    let settings = fixture.file("Library/Preferences/com.example.demo.plist", "x");
    let lookalike = fixture.file("Library/Caches/com.example.demo.fake/data", "x");
    let cache = fixture.path("Library/Caches/com.example.demo");

    let review = fixture.review(&app);
    let plan = fixture.plan(&review, &[&cache], DeleteMode::Trash);
    fixture.run(&plan);
    assert!(app.exists() && !cache.exists());

    fixture.file("Library/Caches/com.example.demo/data", "x");
    let review = fixture.review(&app);
    let plan = fixture.plan(&review, &[&app, &cache], DeleteMode::Trash);
    assert_eq!(
        statuses(&fixture.run(&plan)),
        [CleanupItemStatus::MovedToTrash; 2]
    );
    assert!(!app.exists() && !cache.exists());
    assert!(settings.exists() && lookalike.exists());
}

#[test]
fn another_application_in_the_same_place_ends_the_review() {
    let fixture = Fixture::new();
    let app = fixture.app("Applications/Demo.app", APP_ID);
    fixture.file("Library/Caches/com.example.demo/data", "x");
    let cache = fixture.path("Library/Caches/com.example.demo");
    let review = fixture.review(&app);
    let plan = fixture.plan(&review, &[&app, &cache], DeleteMode::Trash);

    fixture.app("Applications/Demo.app", "com.example.other");

    assert_eq!(
        statuses(&fixture.run(&plan)),
        [CleanupItemStatus::Changed; 2]
    );
    assert!(app.exists() && cache.exists());
}

#[test]
fn a_running_application_protects_its_files() {
    // The process table is a plain function, so the fixture path is fixed by
    // a relative match on the bundle that the review resolves.
    thread_local! {
        static BUNDLE: std::cell::RefCell<PathBuf> = std::cell::RefCell::default();
    }
    let fixture = Fixture::with_processes(|| {
        BUNDLE.with_borrow(|bundle| ProcessSnapshot::running(&bundle.join("Contents/MacOS/demo")))
    });
    let app = fixture.app("Applications/Demo.app", APP_ID);
    BUNDLE.with_borrow_mut(|bundle| bundle.clone_from(&app));
    fixture.file("Library/Caches/com.example.demo/data", "x");
    let cache = fixture.path("Library/Caches/com.example.demo");

    let review = fixture.review(&app);
    let plan = fixture.plan(&review, &[&app, &cache], DeleteMode::Trash);

    assert!(plan.items.iter().all(|item| item.refused.is_some()));
    fixture.run(&plan);
    assert!(app.exists() && cache.exists());
}

#[test]
fn invalid_or_foreign_applications_are_unsupported() {
    let mut fixture = Fixture::new();
    let unsupported = |fixture: &Fixture, app: &Path, reason: &str| {
        let review = fixture.review(app);
        let target = review.target.unwrap();
        assert_eq!(target.kind, TargetKind::Unsupported);
        assert!(target.detail.contains(reason), "{}", target.detail);
        assert!(review.candidates.is_empty());
    };

    fixture.file("a/Fake.app/readme", "x");
    unsupported(
        &fixture,
        &fixture.path("a/Fake.app"),
        "no application metadata",
    );
    fixture.file("b/Bad.app/Contents/Info.plist", "not a plist");
    unsupported(&fixture, &fixture.path("b/Bad.app"), "cannot be read");
    for identifier in ["", "demo", "../../Documents", "com..demo", "com.a/b"] {
        let app = fixture.app("c/Odd.app", identifier);
        unsupported(&fixture, &app, "bundle identifier");
    }
    let app = fixture.app("d/Apple.app", "com.apple.Notes");
    unsupported(&fixture, &app, "Apple");

    let app = fixture.app("e/Demo.app", APP_ID);
    fixture.environment.system = System::Linux;
    unsupported(&fixture, &app, "only be reviewed on macOS");
}

#[test]
fn a_known_cache_is_its_own_target() {
    let fixture = Fixture::new();
    fixture.file(".cargo/registry/cache/index/a.crate", "x");
    let cache = fixture.path(".cargo/registry/cache");
    let lookalike = fixture.path("elsewhere/registry/cache");
    fixture.file("elsewhere/registry/cache/index/a.crate", "x");

    let review = fixture.review(&cache);
    assert_eq!(kind(&review), TargetKind::DeveloperCache);
    assert!(at(&review, &cache).shared);
    assert!(preselected(&review).is_empty());
    assert_eq!(
        kind(&fixture.review(&lookalike)),
        TargetKind::OrdinaryDirectory
    );
}

#[test]
fn links_and_missing_items_are_not_targets() {
    let fixture = Fixture::new();
    assert!(matches!(
        fixture.try_review(&fixture.path("missing")),
        Err(DustError::Io(error)) if error.kind() == io::ErrorKind::NotFound
    ));

    #[cfg(unix)]
    {
        fixture.file("app/Cargo.toml", "");
        for (link, destination) in [("link", "app"), ("broken", "gone"), ("loop", "loop")] {
            let link = fixture.path(link);
            std::os::unix::fs::symlink(fixture.path(destination), &link).unwrap();
            let review = fixture.review(&link);
            assert_eq!(kind(&review), TargetKind::Unsupported);
            assert!(review.candidates.is_empty());
        }
    }
}

#[cfg(unix)]
#[test]
fn a_target_replaced_by_a_link_after_the_review_is_kept() {
    let fixture = Fixture::new();
    let outside = fixture.file("outside/precious", "x");
    let project = fixture.path("app");
    fixture.file("app/Cargo.toml", "");
    fixture.file("app/target/out", "x");
    let review = fixture.review(&project);
    let target = project.join("target");
    let plan = fixture.plan(&review, &[&target], DeleteMode::Trash);

    fs::remove_dir_all(&target).unwrap();
    std::os::unix::fs::symlink(fixture.path("outside"), &target).unwrap();

    assert_eq!(statuses(&fixture.run(&plan)), [CleanupItemStatus::Blocked]);
    assert!(outside.exists());
}

#[test]
fn sensitive_files_cannot_be_selected() {
    let fixture = Fixture::new();
    for name in [".ssh/id_ed25519", "app/.env", "certs/server.pem"] {
        let file = fixture.file(name, "fake");
        assert!(at(&fixture.review(&file), &file).blocked.is_some());
    }
}

#[test]
fn a_location_found_twice_keeps_all_evidence() {
    let cancellation = CancellationToken::default();
    let mut first = primary(Path::new("/fixture"), "first", &cancellation);
    first.recommended = true;
    let mut second = primary(Path::new("/fixture"), "second", &cancellation);
    second.shared = true;
    second.evidence = vec![Evidence::new(EvidenceKind::DefaultLocation, "Default")];

    let merged = merge(vec![first, second]);

    assert_eq!(merged.len(), 1);
    assert_eq!(merged[0].impact, "first");
    assert_eq!(merged[0].evidence.len(), 2);
    assert!(merged[0].shared && !merged[0].recommended);
}

#[test]
fn applications_own_every_documented_location() {
    let fixture = Fixture::new();
    let app = fixture.app("Applications/Demo.app", APP_ID);
    // Location, category, provider, and whether it is selected by default.
    let owned = [
        (
            "HTTPStorages/com.example.demo",
            CandidateCategory::Cache,
            true,
        ),
        ("WebKit/com.example.demo", CandidateCategory::Cache, false),
        ("Logs/com.example.demo", CandidateCategory::Cache, true),
        (
            "Application Scripts/com.example.demo",
            CandidateCategory::ApplicationSupport,
            false,
        ),
        (
            "Cookies/com.example.demo.binarycookies",
            CandidateCategory::Configuration,
            false,
        ),
        (
            "HTTPStorages/com.example.demo.binarycookies",
            CandidateCategory::Configuration,
            false,
        ),
        (
            "Preferences/ByHost/com.example.demo.0F1E2D3C.plist",
            CandidateCategory::Configuration,
            false,
        ),
        (
            "LaunchAgents/com.example.demo.plist",
            CandidateCategory::Configuration,
            false,
        ),
        (
            "LaunchAgents/com.example.demo.updater.plist",
            CandidateCategory::Configuration,
            false,
        ),
    ];
    let is_file = |path: &str| path.ends_with(".plist") || path.ends_with(".binarycookies");
    for (path, _, _) in owned {
        let inside = if is_file(path) { "" } else { "/data" };
        fixture.file(&format!("Library/{path}{inside}"), "x");
    }
    for lookalike in [
        "HTTPStorages/com.example.demo.beta.binarycookies",
        "HTTPStorages/com.example.demo2.binarycookies",
        "HTTPStorages/com.example.demo2/data",
        "WebKit/com.example.dem/data",
        "WebKit/COM.example.demo.other/data",
        "Logs/com.example.demo-old/data",
        "Cookies/com.example.demo.beta.binarycookies",
        "Application Scripts/group.com.example.demo/data",
        "Preferences/ByHost/com.example.demo.plist",
        "Preferences/ByHost/com.example.demo..plist",
        "Preferences/ByHost/com.example.demo.beta.0F1E2D3C.plist",
        "Preferences/ByHost/com.example.demo2.0F1E2D3C.plist",
        "Preferences/ByHost/com.example.demo.0F1E2D3C.plist.lockfile",
        "LaunchAgents/com.example.demo2.plist",
        "LaunchAgents/com.example.demo-helper.plist",
        "LaunchAgents/com.example.demo.updater.plist.bak",
        "LaunchAgents/org.com.example.demo.plist",
    ] {
        fixture.file(&format!("Library/{lookalike}"), "x");
    }

    let review = fixture.review(&app);

    assert_eq!(review.candidates.len(), owned.len() + 1);
    for (path, category, selected) in owned {
        let candidate = at(&review, &fixture.path(&format!("Library/{path}")));
        assert_eq!(candidate.category, category, "{path}");
        assert_eq!(candidate.selected_by_default, selected, "{path}");
        assert_eq!(candidate.confidence, Confidence::High, "{path}");
        assert_eq!(
            candidate.evidence[0].kind,
            EvidenceKind::BundleIdentifierMatch
        );
        assert_eq!(candidate.blocked, None, "{path}");
        assert!(!selected || candidate.consequences.is_empty(), "{path}");
        assert_eq!(
            candidate.consequences.contains(&Consequence::SignsOut),
            path.ends_with(".binarycookies") || path.starts_with("WebKit"),
            "{path}"
        );
        assert_eq!(
            candidate.provider == "applicationLaunchAgents",
            path.starts_with("LaunchAgents")
        );
        if path.starts_with("LaunchAgents") {
            assert!(candidate.impact.contains("in the background"));
        }
    }
}

#[test]
fn cookies_are_removed_only_when_chosen_and_acknowledged() {
    for folder in ["HTTPStorages", "Cookies"] {
        let fixture = Fixture::new();
        let app = fixture.app("Applications/Demo.app", APP_ID);
        let other = fixture.file(
            &format!("Library/{folder}/com.example.other.binarycookies"),
            "x",
        );
        let cookies = fixture.file(
            &format!("Library/{folder}/com.example.demo.binarycookies"),
            "x",
        );
        let review = fixture.review(&app);
        assert!(!at(&review, &cookies).selected_by_default);

        // A sign-in is never destroyed without a way back.
        let permanent = fixture.plan(&review, &[&cookies], DeleteMode::Permanent);
        assert!(permanent.items[0].refused.is_some());

        let plan = fixture.plan(&review, &[&cookies], DeleteMode::Trash);
        assert_eq!(plan.consequences, [Consequence::SignsOut]);
        assert!(matches!(
            fixture
                .engine
                .execute(&plan.token, false, &CancellationToken::default(), &|_| {}),
            Err(DustError::InvalidCleanupSelection(_))
        ));
        assert!(cookies.exists());
        assert_eq!(
            statuses(&fixture.run(&plan)),
            [CleanupItemStatus::MovedToTrash]
        );
        assert!(!cookies.exists() && other.exists() && app.exists());
    }
}

#[test]
fn a_cookie_file_cannot_be_chosen_without_its_application() {
    let fixture = Fixture::new();
    for folder in ["HTTPStorages", "Cookies"] {
        let cookies = fixture.file(
            &format!("Library/{folder}/com.example.demo.binarycookies"),
            "x",
        );
        let review = fixture.review(&cookies);
        assert!(
            review
                .candidates
                .iter()
                .all(|candidate| candidate.blocked.is_some())
        );
    }
}

#[test]
fn folders_with_embedded_cookies_warn_about_signing_out() {
    let fixture = Fixture::new();
    let app = fixture.app("Applications/Demo.app", APP_ID);
    fixture.file("Library/Application Support/Demo/Network/Cookies", "x");
    fixture.file("Library/Application Support/com.example.demo/data", "x");
    // A folder of this name is not a cookie file.
    fixture.file("Library/Logs/com.example.demo/Cookies/data", "x");
    fixture.file("Library/Caches/com.example.demo/Default/Cookies", "x");

    let review = fixture.review(&app);
    let consequences = |path: &str| {
        at(&review, &fixture.path(&format!("Library/{path}")))
            .consequences
            .clone()
    };

    assert_eq!(
        consequences("Application Support/Demo"),
        [Consequence::SignsOut, Consequence::LosesContent]
    );
    assert_eq!(
        consequences("Application Support/com.example.demo"),
        [Consequence::LosesContent]
    );
    assert!(consequences("Logs/com.example.demo").is_empty());
    // Caches are recommended, but not when that would sign the user out.
    let cache = fixture.path("Library/Caches/com.example.demo");
    assert_eq!(
        consequences("Caches/com.example.demo"),
        [Consequence::SignsOut]
    );
    assert_eq!(
        preselected(&review),
        [fixture.path("Library/Logs/com.example.demo")]
    );
    let plan = fixture.plan(&review, &[&cache], DeleteMode::Trash);
    assert!(plan.acknowledge.is_empty() && plan.needs_acknowledgement());
}

#[test]
fn an_application_name_is_weaker_evidence() {
    let fixture = Fixture::new();
    let app = fixture.named_app(
        "Applications/Editor.app",
        "com.example.editor",
        "Codex",
        Some("Example Codex"),
    );
    let named = [
        "Library/Application Support/Example Codex",
        "Library/Application Support/Codex",
        "Library/Caches/Codex",
        "Library/Logs/Codex",
    ];
    for path in named {
        fixture.file(&format!("{path}/data"), "x");
    }
    for lookalike in [
        "Library/Application Support/codex/other",
        "Library/Application Support/Codex - Insiders/data",
        "Library/Caches/CodexHelper/data",
        "Library/Logs/My Codex/data",
        "Library/WebKit/Codex/data",
        "Library/Preferences/Codex.plist",
        "Library/LaunchAgents/Codex.plist",
    ] {
        // On a volume that ignores case, the first one is the folder itself.
        fixture.file(lookalike, "x");
    }

    let review = fixture.review(&app);

    let mut expected = vec![app.clone()];
    expected.extend(named.map(|path| fixture.path(path)));
    assert_eq!(paths(&review), expected);
    assert!(preselected(&review).is_empty());
    for path in named {
        let candidate = at(&review, &fixture.path(path));
        assert_eq!(candidate.confidence, Confidence::Medium);
        assert_eq!(
            candidate.evidence[0].kind,
            EvidenceKind::ApplicationNameMatch
        );
        assert!(candidate.impact.contains("another application"));
    }

    // Weak evidence allows the Trash only, and the plan repeats the warning.
    let cache = fixture.path("Library/Caches/Codex");
    let permanent = fixture.plan(&review, &[&cache], DeleteMode::Permanent);
    assert!(permanent.items[0].refused.is_some());
    let plan = fixture.plan(&review, &[&cache], DeleteMode::Trash);
    assert!(
        plan.warnings
            .iter()
            .any(|warning| warning.contains("match only the application's name"))
    );
    assert_eq!(
        statuses(&fixture.run(&plan)),
        [CleanupItemStatus::MovedToTrash]
    );
    assert!(app.exists() && fixture.path("Library/Logs/Codex").exists());
}

#[test]
fn a_renamed_application_ends_the_review_of_its_named_folders() {
    let fixture = Fixture::new();
    let app = fixture.app("Applications/Demo.app", APP_ID);
    fixture.file("Library/Caches/Demo/data", "x");
    let cache = fixture.path("Library/Caches/Demo");
    let review = fixture.review(&app);
    let plan = fixture.plan(&review, &[&cache], DeleteMode::Trash);

    fixture.named_app("Applications/Demo.app", APP_ID, "Other", None);

    assert_eq!(statuses(&fixture.run(&plan)), [CleanupItemStatus::Changed]);
    assert!(cache.exists());
}

#[test]
fn short_common_and_unsafe_names_are_not_matched() {
    let fixture = Fixture::new();
    for name in [
        "Go",
        "ab",
        "123",
        "Apple",
        "system",
        "Library",
        "CORE",
        "Google",
        "..",
        "../Demo",
        "Demo/Data",
        "a..b",
        ".hidden",
        "De:mo",
        "com.apple.Notes",
    ] {
        // Whatever the name would lead to exists.
        for folder in ["Application Support", "Caches", "Logs"] {
            if !name.contains("..") {
                fixture.file(&format!("Library/{folder}/{name}/data"), "x");
            }
        }
        fixture.file("Library/Demo/data", "x");
        let app = fixture.named_app("Applications/Odd.app", APP_ID, name, None);
        assert_eq!(paths(&fixture.review(&app)), [app.as_path()], "{name}");
    }
}

#[test]
fn an_identifier_used_as_the_name_is_listed_once() {
    let fixture = Fixture::new();
    let app = fixture.named_app("Applications/Demo.app", APP_ID, APP_ID, None);
    fixture.file("Library/Caches/com.example.demo/data", "x");
    let cache = fixture.path("Library/Caches/com.example.demo");

    let review = fixture.review(&app);

    assert_eq!(paths(&review), [app.as_path(), &cache]);
    assert_eq!(at(&review, &cache).confidence, Confidence::High);
    assert_eq!(at(&review, &cache).evidence.len(), 1);
}

#[test]
fn a_running_application_protects_every_kind_of_related_item() {
    thread_local! {
        static BUNDLE: std::cell::RefCell<PathBuf> = std::cell::RefCell::default();
    }
    let fixture = Fixture::with_processes(|| {
        BUNDLE.with_borrow(|bundle| {
            ProcessSnapshot::running(&bundle.join("Contents/Frameworks/Helper.app/helper"))
        })
    });
    let app = fixture.app("Applications/Demo.app", APP_ID);
    BUNDLE.with_borrow_mut(|bundle| bundle.clone_from(&app));
    fixture.file("Library/Application Support/Demo/data", "x");
    fixture.file("Library/LaunchAgents/com.example.demo.agent.plist", "x");
    let review = fixture.review(&app);
    let everything = paths(&review);
    assert_eq!(everything.len(), 3);

    let plan = fixture.plan(&review, &everything, DeleteMode::Trash);

    assert!(plan.items.iter().all(|item| {
        item.refused
            .as_ref()
            .is_some_and(|reason| reason.contains("in use"))
    }));
    fixture.run(&plan);
    assert!(everything.iter().all(|path| path.exists()));
}

#[cfg(unix)]
#[test]
fn linked_library_items_are_refused() {
    let fixture = Fixture::new();
    let app = fixture.app("Applications/Demo.app", APP_ID);
    let precious = fixture.file("precious/data", "x");
    let links = [
        "Library/Caches/com.example.demo",
        "Library/Application Support/Demo",
    ];
    for link in links {
        let link = fixture.path(link);
        fs::create_dir_all(link.parent().unwrap()).unwrap();
        std::os::unix::fs::symlink(fixture.path("precious"), &link).unwrap();
    }

    let review = fixture.review(&app);

    assert!(preselected(&review).is_empty());
    let links = links.map(|link| fixture.path(link));
    for link in &links {
        assert!(
            at(&review, link)
                .blocked
                .as_ref()
                .unwrap()
                .contains("symbolic link")
        );
    }
    let plan = fixture.plan(&review, &[&links[0], &links[1]], DeleteMode::Trash);
    assert_eq!(
        statuses(&fixture.run(&plan)),
        [CleanupItemStatus::Blocked; 2]
    );
    assert!(precious.exists() && links.iter().all(|link| exists(link)));
}

#[test]
fn an_ordinary_folder_is_removed_only_when_selected() {
    let fixture = Fixture::new();
    fixture.file("Documents/old/a/notes.txt", "x");
    let neighbour = fixture.file("Documents/older/notes.txt", "x");
    let folder = fixture.path("Documents/old");

    let review = fixture.review(&folder);

    assert_eq!(kind(&review), TargetKind::OrdinaryDirectory);
    assert_eq!(paths(&review), [folder.as_path()]);
    assert!(preselected(&review).is_empty());
    let candidate = at(&review, &folder);
    assert_eq!(candidate.category, CandidateCategory::Primary);
    assert!(candidate.blocked.is_none());
    for mode in [DeleteMode::Trash, DeleteMode::Permanent] {
        fixture.file("Documents/old/a/notes.txt", "x");
        let review = fixture.review(&folder);
        let plan = fixture.plan(&review, &[&folder], mode);
        assert_eq!(plan.acknowledge, [CandidateCategory::Primary]);
        let refused =
            fixture
                .engine
                .execute(&plan.token, false, &CancellationToken::default(), &|_| {});
        assert!(refused.is_err() && folder.exists());
        assert_eq!(
            statuses(&fixture.run(&plan)),
            [match mode {
                DeleteMode::Trash => CleanupItemStatus::MovedToTrash,
                DeleteMode::Permanent => CleanupItemStatus::Removed,
            }]
        );
        assert!(!folder.exists() && neighbour.exists());
    }
}

#[test]
fn an_ordinary_folder_that_changed_is_kept() {
    let fixture = Fixture::new();
    fixture.file("stuff/a/one", "x");
    let folder = fixture.path("stuff");
    let review = fixture.review(&folder);
    let plan = fixture.plan(&review, &[&folder], DeleteMode::Trash);

    fixture.file("stuff/a/two", "new work");

    assert_eq!(statuses(&fixture.run(&plan)), [CleanupItemStatus::Changed]);
    assert!(folder.join("a/two").exists());
}

#[test]
fn a_failed_move_to_the_trash_deletes_nothing() {
    let mut fixture = Fixture::new();
    fixture.engine = test_engine();
    fixture.file("stuff/one", "x");
    let app = fixture.app("Applications/Demo.app", APP_ID);
    fixture.file("Library/Caches/com.example.demo/data", "x");
    let cache = fixture.path("Library/Caches/com.example.demo");
    let folder = fixture.path("stuff");

    for (target, selected) in [
        (&folder, vec![folder.as_path()]),
        (&app, vec![&app, &cache]),
    ] {
        let review = fixture.review(target);
        let plan = fixture.plan(&review, &selected, DeleteMode::Trash);
        let execution = fixture.run(&plan);
        assert!(
            statuses(&execution)
                .iter()
                .all(|status| *status == CleanupItemStatus::Failed)
        );
        assert!(selected.iter().all(|path| path.exists()));
    }
}

#[test]
fn home_and_standard_folders_are_never_offered() {
    let fixture = Fixture::new();
    for folder in [
        "Desktop",
        "Documents",
        "Downloads",
        "Movies",
        "Music",
        "Pictures",
        "Applications",
        "Library",
        "Library/Caches",
        "Library/Application Support",
        "Library/HTTPStorages",
        "Library/WebKit",
        "Library/LaunchAgents",
        "Library/Fonts",
        "Library/Preferences/ByHost",
        "Library/Containers/com.example.demo",
        "Library/Keychains",
        ".ssh",
        ".config",
    ] {
        fixture.file(&format!("{folder}/keep"), "x");
        let review = fixture.review(&fixture.path(folder));
        assert_eq!(kind(&review), TargetKind::Unsupported, "{folder}");
        assert!(review.candidates.is_empty(), "{folder}");
    }
    #[cfg(target_os = "macos")]
    for folder in [
        "/",
        "/Users",
        "/Applications",
        "/Library",
        "/System",
        "/usr",
    ] {
        let review = fixture.review(Path::new(folder));
        assert_eq!(kind(&review), TargetKind::Unsupported, "{folder}");
        assert!(review.candidates.is_empty(), "{folder}");
    }
}

#[test]
fn an_ordinary_folder_names_the_repositories_inside() {
    let fixture = Fixture::new();
    git2::Repository::init(fixture.path("clients/one")).unwrap();
    let folder = fixture.path("clients");
    let review = fixture.review(&folder);

    let plan = fixture.plan(&review, &[&folder], DeleteMode::Trash);

    assert!(plan.warnings.iter().any(|warning| {
        warning.contains("1 Git repository") && warning.contains("clients/one")
    }));
}

#[test]
fn installed_applications_are_listed_from_their_metadata() {
    let mut fixture = Fixture::new();
    let folders = [fixture.path("System Apps"), fixture.path("Applications")];
    let zed = fixture.named_app("System Apps/Zed.app", "dev.example.zed", "zed", None);
    let demo = fixture.app("Applications/Demo.app", APP_ID);
    fixture.app("System Apps/Notes.app", "com.apple.Notes");
    fixture.app("System Apps/Folder/Nested.app", "com.example.nested");
    fixture.app("System Apps/Plain", "com.example.plain");
    fixture.file("System Apps/File.app", "x");
    fixture.file("System Apps/Broken.app/readme", "x");
    #[cfg(unix)]
    std::os::unix::fs::symlink(&zed, fixture.path("Applications/Linked.app")).unwrap();

    let list = installed::list_in(&fixture.environment, &folders);

    assert!(list.supported && list.unreadable_folders.is_empty());
    assert_eq!(list.unreadable, 1);
    let found = list
        .applications
        .iter()
        .map(|app| (app.name.as_str(), app.bundle_identifier.as_str(), &app.path))
        .collect::<Vec<_>>();
    assert_eq!(
        found,
        [("Demo", APP_ID, &demo), ("zed", "dev.example.zed", &zed)]
    );
    assert_eq!(list.applications[0].version.as_deref(), Some("1.2"));

    // An application that updates itself in place keeps an old folder date.
    let at = |seconds| std::time::UNIX_EPOCH + std::time::Duration::from_secs(seconds);
    let info = fs::File::options()
        .write(true)
        .open(demo.join("Contents/Info.plist"))
        .unwrap();
    info.set_modified(at(4_000_000_000)).unwrap();
    let list = installed::list_in(&fixture.environment, &folders);
    assert_eq!(
        list.applications[0].last_modified_ms,
        Some(4_000_000_000_000)
    );

    let sizes = std::cell::RefCell::new(Vec::new());
    let cancellation = CancellationToken::default();
    let measure = |fixture: &Fixture, cancellation: &CancellationToken| {
        installed::measure_in(&fixture.environment, &folders, cancellation, &|size| {
            sizes.borrow_mut().push(size);
        });
        sizes.take()
    };
    let measured = measure(&fixture, &cancellation);
    assert_eq!(
        measured.iter().map(|size| &size.path).collect::<Vec<_>>(),
        [&demo, &zed]
    );
    assert!(
        measured
            .iter()
            .all(|size| size.logical_bytes > 0 && !size.partial)
    );
    cancellation.cancel();
    assert!(measure(&fixture, &cancellation).is_empty());

    // Another platform is not the same as no applications.
    fixture.environment.system = System::Linux;
    assert!(!installed::list_in(&fixture.environment, &folders).supported);
}

#[test]
fn the_profile_of_a_browser_is_explained_but_never_removed() {
    let fixture = Fixture::new();
    fixture.file(
        "Library/Application Support/Google/Chrome/Default/Cookies",
        "x",
    );
    let profile = fixture.path("Library/Application Support/Google/Chrome");
    let browser = fixture.app("Applications/Google Chrome.app", "com.google.Chrome");
    let other = fixture.app("Applications/Other.app", "com.google.Chrome.canary");

    let review = fixture.review(&browser);

    let candidate = at(&review, &profile);
    assert_eq!(candidate.action, ActionPolicy::ReviewOnly);
    assert!(candidate.consequences.contains(&Consequence::SignsOut));
    assert_eq!(candidate.explanations[0].name, "Google Chrome profile");
    assert!(!candidate.explanations[0].name_only);
    assert!(
        fixture
            .review(&other)
            .candidates
            .iter()
            .all(|candidate| candidate.path != profile)
    );
}
