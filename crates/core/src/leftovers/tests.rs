use std::{collections::HashMap, time::Duration};

use tempfile::TempDir;

use super::*;
use crate::{
    models::{
        ActionPolicy, CandidateCategory, CleanupItemStatus, Consequence, DeleteMode,
        ReviewCandidate, ReviewExecution,
    },
    review::test_engine_in,
};

const DAY: Duration = Duration::from_secs(24 * 60 * 60);

struct Fixture {
    _root: TempDir,
    root: PathBuf,
    environment: Environment,
}

impl Fixture {
    fn new() -> Self {
        let root = TempDir::new().unwrap();
        let path = fs::canonicalize(root.path()).unwrap();
        fs::create_dir_all(path.join("home/Library")).unwrap();
        Self {
            _root: root,
            environment: Environment {
                home: path.join("home"),
                system: System::MacOs,
                variables: HashMap::new(),
            },
            root: path,
        }
    }

    fn path(&self, relative: &str) -> PathBuf {
        self.root.join(relative)
    }

    fn file(&self, relative: &str, content: &str) -> PathBuf {
        let path = self.path(relative);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(&path, content).unwrap();
        path
    }

    fn folder(&self, relative: &str) -> PathBuf {
        let path = self.path(relative);
        fs::create_dir_all(&path).unwrap();
        path
    }

    fn app(&self, relative: &str, identifier: &str, name: &str) -> PathBuf {
        self.file(
            &format!("{relative}/Contents/Info.plist"),
            &plist(&format!(
                "<key>CFBundleIdentifier</key><string>{identifier}</string><key>CFBundleName</key><string>{name}</string>"
            )),
        );
        self.path(relative)
    }

    fn agent(&self, relative: &str, program: &Path) -> PathBuf {
        self.file(
            relative,
            &plist(&format!(
                "<key>ProgramArguments</key><array><string>{}</string><string>-x</string></array>",
                program.display()
            )),
        )
    }

    fn sources(&self) -> Sources {
        Sources {
            shared_library: self.path("shared"),
            installed: self.installed(Ok(Vec::new())),
            receipts: Ok(Vec::new()),
            maker: |_, _| None,
            processes: ProcessSnapshot::empty(),
            // Everything in the fixture was left alone for a while.
            now: SystemTime::now() + 60 * DAY,
        }
    }

    fn installed(&self, indexed: Result<Vec<PathBuf>, String>) -> Installed {
        Installed::read(vec![self.path("Applications")], move || indexed.clone()).always_read()
    }

    fn find(&self) -> Report {
        self.find_with(self.sources())
    }

    fn find_with(&self, sources: Sources) -> Report {
        find(
            &self.environment,
            sources,
            &CancellationToken::default(),
            &|_| {},
        )
        .unwrap()
    }

    fn engine(&self) -> Engine {
        test_engine_in(&self.environment.home, ProcessSnapshot::empty)
    }

    fn review(&self, engine: &Engine) -> LeftoverReview {
        review_in(
            engine,
            &self.environment,
            self.sources(),
            &CancellationToken::default(),
            &|_| {},
        )
        .unwrap()
    }
}

fn plist(content: &str) -> String {
    format!(
        r#"<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict>{content}</dict></plist>"#
    )
}

fn found(report: &Report) -> Vec<(LeftoverKind, PathBuf)> {
    report
        .items
        .iter()
        .map(|item| (item.kind, item.path.clone()))
        .collect()
}

fn at<'a>(report: &'a Report, path: &Path) -> &'a Leftover {
    report.items.iter().find(|item| item.path == path).unwrap()
}

#[test]
fn items_named_after_a_missing_application_are_found_in_every_location() {
    let fixture = Fixture::new();
    let mut expected = [
        (LeftoverKind::Cache, "Caches/com.example.gone", "/data"),
        (
            LeftoverKind::Cache,
            "HTTPStorages/com.example.gone",
            "/data",
        ),
        (
            LeftoverKind::Cookies,
            "HTTPStorages/com.example.gone.binarycookies",
            "",
        ),
        (
            LeftoverKind::Cookies,
            "Cookies/com.example.gone.binarycookies",
            "",
        ),
        (LeftoverKind::Log, "Logs/com.example.gone", "/data"),
        (LeftoverKind::WebData, "WebKit/com.example.gone", "/data"),
        (
            LeftoverKind::Settings,
            "Preferences/com.example.gone.plist",
            "",
        ),
        (
            LeftoverKind::SavedState,
            "Saved Application State/com.example.gone.savedState",
            "/data",
        ),
        (
            LeftoverKind::Support,
            "Application Support/com.example.gone",
            "/data",
        ),
    ]
    .map(|(kind, path, inside)| {
        fixture.file(&format!("home/Library/{path}{inside}"), "x");
        (kind, fixture.path(&format!("home/Library/{path}")))
    });
    expected.sort_by(|left, right| left.1.cmp(&right.1));
    for other in [
        "Caches/com.apple.Safari/data",
        "Caches/Homebrew/data",
        "Preferences/loginwindow.plist",
        "Preferences/com.example.gone.plist.lockfile",
        "Application Support/AddressBook/data",
        "Application Support/.hidden/data",
    ] {
        fixture.file(&format!("home/Library/{other}"), "x");
    }

    let report = fixture.find();

    assert!(report.unreadable.is_empty());
    assert_eq!(found(&report), expected);
    for item in &report.items {
        assert_eq!(item.identifier.as_deref(), Some("com.example.gone"));
        assert_eq!(item.owner, OwnerState::NotFound);
        assert!(!item.needs_administrator);
    }
}

#[test]
fn whatever_an_installed_application_may_use_is_left_out() {
    let fixture = Fixture::new();
    fixture.app("Applications/Vendor/Demo.app", "com.example.demo", "Demo");
    let elsewhere = fixture.app("disk/Tools/Other.app", "org.sample.other", "Other Tool");
    for used in [
        "Caches/com.example.demo/data",
        "Caches/com.example.demo.helper/data",
        "Caches/COM.example.Demo/data",
        "Preferences/org.sample.other.plist",
        "Application Support/demo/data",
        "Application Support/Other Tool/data",
        "Application Support/Sample/data",
    ] {
        fixture.file(&format!("home/Library/{used}"), "x");
    }
    let lookalike = fixture.file("home/Library/Logs/com.example.demo2/data", "x");
    let stranger = fixture.file("home/Library/Application Support/Demonstration/data", "x");

    let report = fixture.find_with(Sources {
        installed: fixture.installed(Ok(vec![elsewhere])),
        ..fixture.sources()
    });

    let [stranger, lookalike] = [&stranger, &lookalike].map(|file| file.parent().unwrap());
    assert_eq!(
        found(&report),
        [
            (LeftoverKind::Support, stranger.to_path_buf()),
            (LeftoverKind::Log, lookalike.to_path_buf()),
        ]
    );
    assert_eq!(at(&report, lookalike).owner, OwnerState::MakerInstalled);
    assert_eq!(at(&report, stranger).owner, OwnerState::Unknown);
}

#[test]
fn a_program_inside_a_folder_does_not_claim_the_folder() {
    let fixture = Fixture::new();
    let agent = fixture.app(
        "shared/Application Support/maker/Product/Agent.app",
        "com.maker.agent",
        "Agent",
    );
    fixture.file("home/Library/Caches/com.maker.agent/data", "x");
    let trashed = fixture.app("home/.Trash/Old.app", "com.example.old", "Old");
    let old = fixture.file("home/Library/Caches/com.example.old/data", "x");

    let report = fixture.find_with(Sources {
        installed: fixture.installed(Ok(vec![agent.clone(), trashed])),
        ..fixture.sources()
    });

    // The program still claims its own cache elsewhere.
    let folder = fixture.path("shared/Application Support/maker");
    assert_eq!(report.items.len(), 2);
    assert_eq!(at(&report, &folder).program, Some(agent));
    assert_eq!(
        at(&report, old.parent().unwrap()).owner,
        OwnerState::NotFound
    );
}

#[test]
fn an_owner_is_unknown_without_the_index() {
    let fixture = Fixture::new();
    let cache = fixture.file("home/Library/Caches/com.example.gone/data", "x");

    let report = fixture.find_with(Sources {
        installed: fixture.installed(Err("off".to_owned())),
        receipts: Err("off".to_owned()),
        ..fixture.sources()
    });

    assert_eq!(
        at(&report, cache.parent().unwrap()).owner,
        OwnerState::Unknown
    );
    assert_eq!(report.warnings.len(), 2);
}

#[test]
fn only_folders_without_any_file_are_empty() {
    let fixture = Fixture::new();
    let empty = fixture.folder("shared/Application Support/maker/Product/tmp");
    fixture.file("shared/Application Support/maker/.DS_Store", "x");
    fixture.file("shared/Application Support/full/a/b/c/file", "");

    let report = fixture.find();

    let empty = empty.parent().unwrap().parent().unwrap();
    assert_eq!(at(&report, empty).kind, LeftoverKind::EmptyFolder);
    assert!(report.items.iter().all(|item| item.needs_administrator));
    assert_eq!(
        at(&report, &fixture.path("shared/Application Support/full")).kind,
        LeftoverKind::Support
    );
}

#[cfg(unix)]
#[test]
fn an_unreadable_folder_is_reported_and_not_called_empty() {
    use std::os::unix::fs::PermissionsExt;
    let fixture = Fixture::new();
    let folder = fixture.folder("home/Library/Application Support/closed");
    let inside = fixture.folder("home/Library/Application Support/closed/inside");
    fs::set_permissions(&inside, fs::Permissions::from_mode(0o000)).unwrap();
    let readable = fs::read_dir(&inside).is_ok();

    let report = fixture.find();
    fs::set_permissions(&inside, fs::Permissions::from_mode(0o755)).unwrap();

    // The administrator can read everything.
    if !readable {
        assert!(report.items.is_empty());
        assert_eq!(report.unreadable, [folder]);
    }
}

#[cfg(unix)]
#[test]
fn background_items_are_found_when_what_they_start_is_gone() {
    let fixture = Fixture::new();
    let program = fixture.file("opt/tool", "x");
    let gone = fixture.path("opt/gone");
    let missing = fixture.agent("home/Library/LaunchAgents/com.example.gone.plist", &gone);
    let link = fixture.path("shared/LaunchAgents/com.example.link.plist");
    fs::create_dir_all(link.parent().unwrap()).unwrap();
    std::os::unix::fs::symlink(&gone, &link).unwrap();
    std::os::unix::fs::symlink(
        &program,
        fixture.path("shared/LaunchAgents/com.example.good.plist"),
    )
    .unwrap();
    for (name, program) in [
        ("com.example.works", program.as_path()),
        ("com.apple.gone", &gone),
        ("com.example.search", Path::new("python3")),
        // The disk may only be disconnected.
        (
            "com.example.disk",
            Path::new("/Volumes/DustFril Not Connected/tool"),
        ),
    ] {
        fixture.agent(&format!("shared/LaunchDaemons/{name}.plist"), program);
    }
    fixture.file("shared/LaunchDaemons/com.example.broken.plist", "x");

    let report = fixture.find();

    assert_eq!(
        found(&report),
        [
            (LeftoverKind::MissingProgram, missing.clone()),
            (LeftoverKind::BrokenLink, link.clone()),
        ]
    );
    for path in [&missing, &link] {
        assert_eq!(at(&report, path).target.as_deref(), Some(gone.as_path()));
    }
    assert!(at(&report, &link).needs_administrator);
}

#[test]
fn installer_records_name_the_package_and_what_is_left() {
    let fixture = Fixture::new();
    let kept = fixture.file("shared/Application Support/maker/Product/kept", "x");
    let folder = fixture.path("shared/Application Support/maker");
    fixture.file("shared/Application Support/makers/other", "x");

    let report = fixture.find_with(Sources {
        receipts: Ok(vec![
            Receipt {
                package: "com.example.product".to_owned(),
                installed_ms: Some(1),
                files: vec![
                    kept,
                    folder.join("Product/gone"),
                    fixture.path("elsewhere/gone"),
                ],
            },
            Receipt {
                package: "com.example.unrelated".to_owned(),
                installed_ms: None,
                files: vec![fixture.path("elsewhere/other")],
            },
        ]),
        maker: |_, _| Some("Never asked without a program".to_owned()),
        ..fixture.sources()
    });

    assert_eq!(
        at(&report, &folder).records,
        [InstallRecord {
            package: "com.example.product".to_owned(),
            installed_ms: Some(1),
            files: 3,
            present: 1,
        }]
    );
    let other = at(&report, &fixture.path("shared/Application Support/makers"));
    assert!(other.records.is_empty() && other.maker.is_none());
    // A package whose files are all gone creates no item by itself.
    assert_eq!(report.items.len(), 2);
}

#[test]
fn the_maker_comes_from_a_program_inside_the_folder() {
    let fixture = Fixture::new();
    let library = fixture.file("shared/Application Support/maker/Product/a.dylib", "x");
    let report = fixture.find_with(Sources {
        maker: |path, _| Some(path.file_name()?.to_str()?.to_owned()),
        ..fixture.sources()
    });
    let folder = library.parent().unwrap().parent().unwrap();
    assert_eq!(at(&report, folder).maker.as_deref(), Some("a.dylib"));
}

#[test]
fn other_systems_are_unsupported_and_cancellation_gives_no_result() {
    let mut fixture = Fixture::new();
    fixture.file("home/Library/Caches/com.example.gone/data", "x");
    let cancelled = CancellationToken::default();
    cancelled.cancel();
    assert!(matches!(
        find(&fixture.environment, fixture.sources(), &cancelled, &|_| {}),
        Err(DustError::Cancelled)
    ));

    fixture.environment.system = System::Linux;
    let review = fixture.review(&fixture.engine());
    assert!(!review.supported && review.review.candidates.is_empty());
}

#[test]
fn identifiers_are_told_apart_from_names() {
    for name in ["com.example.app", "md.obsidian", "com.x-y.a_b"] {
        assert!(is_identifier(name), "{name}");
    }
    for name in [
        "Example",
        "example.app",
        "com",
        "com.",
        "com..a",
        "com.a b",
        "v1.2",
    ] {
        assert!(!is_identifier(name), "{name}");
    }
}

/// One item of every kind that can be safe, for an application that is gone.
fn removable(fixture: &Fixture) -> Vec<PathBuf> {
    let library = "home/Library";
    fixture.folder(&format!("{library}/Application Support/Gone/tmp"));
    fixture.agent(
        &format!("{library}/LaunchAgents/com.example.gone.plist"),
        &fixture.path("opt/gone"),
    );
    for file in [
        "Caches/com.example.gone/data",
        "Logs/com.example.gone/log",
        "Saved Application State/com.example.gone.savedState/data",
    ] {
        fixture.file(&format!("{library}/{file}"), "x");
    }
    [
        "Application Support/Gone",
        "Caches/com.example.gone",
        "LaunchAgents/com.example.gone.plist",
        "Logs/com.example.gone",
        "Saved Application State/com.example.gone.savedState",
    ]
    .map(|path| fixture.path(&format!("{library}/{path}")))
    .to_vec()
}

fn verdicts(report: &Report) -> Vec<Verdict> {
    report
        .items
        .iter()
        .map(|item| item.judgement.verdict)
        .collect()
}

fn candidate<'a>(review: &'a LeftoverReview, path: &Path) -> &'a ReviewCandidate {
    review
        .review
        .candidates
        .iter()
        .find(|candidate| candidate.path == path)
        .unwrap()
}

#[test]
fn what_is_worthless_without_its_application_is_safe() {
    let fixture = Fixture::new();
    let removable = removable(&fixture);

    let report = fixture.find();

    assert_eq!(
        report
            .items
            .iter()
            .map(|item| item.path.clone())
            .collect::<Vec<_>>(),
        removable
    );
    assert_eq!(verdicts(&report), [Verdict::Safe; 5]);
}

#[test]
fn what_may_be_of_value_is_checked_first() {
    let fixture = Fixture::new();
    let review = |path: &str| {
        let path = fixture.path(&format!("home/Library/{path}"));
        let review = fixture.review(&fixture.engine());
        let candidate = candidate(&review, &path);
        assert!(!candidate.selected_by_default);
        assert_eq!(candidate.action, ActionPolicy::TrashOrPermanent);
        (
            candidate.judgement.as_ref().unwrap().verdict,
            candidate.consequences.clone(),
        )
    };
    for (path, file, consequences) in [
        (
            "HTTPStorages/com.example.gone.binarycookies",
            "",
            vec![Consequence::SignsOut],
        ),
        (
            "Preferences/com.example.gone.plist",
            "",
            vec![Consequence::ResetsSettings],
        ),
        (
            "WebKit/com.example.gone",
            "/data",
            vec![Consequence::SignsOut, Consequence::LosesContent],
        ),
        (
            "Application Support/com.example.gone",
            "/data",
            vec![Consequence::LosesContent],
        ),
        (
            "Application Support/com.example.browser",
            "/Default/Cookies",
            vec![Consequence::SignsOut, Consequence::LosesContent],
        ),
        // Settings of the same name show that it was an application, but
        // sign-ins are never lost without a question.
        (
            "Caches/com.example.gone",
            "/Cookies",
            vec![Consequence::SignsOut],
        ),
    ] {
        fixture.file(&format!("home/Library/{path}{file}"), "x");
        assert_eq!(review(path), (Verdict::CheckFirst, consequences), "{path}");
    }
}

#[test]
fn a_cache_is_safe_only_with_a_trace_of_an_application() {
    let fixture = Fixture::new();
    let data = fixture.file("home/Library/Caches/org.example.tool/data", "x");
    fixture.file("home/Library/Logs/org.example.tool/log", "x");
    assert_eq!(verdicts(&fixture.find()), [Verdict::CheckFirst; 2]);

    let report = fixture.find_with(Sources {
        receipts: Ok(vec![Receipt {
            package: "org.example.tool.pkg".to_owned(),
            installed_ms: None,
            files: vec![data.clone()],
        }]),
        ..fixture.sources()
    });
    let cache = data.parent().unwrap();
    assert_eq!(at(&report, cache).judgement.verdict, Verdict::Safe);

    fixture.file("home/Library/Preferences/org.example.tool.plist", "x");
    let report = fixture.find();
    assert_eq!(at(&report, cache).judgement.verdict, Verdict::Safe);
}

#[test]
fn nothing_is_safe_while_the_evidence_is_incomplete() {
    let fixture = Fixture::new();
    let removable = removable(&fixture);
    let without_index = Sources {
        installed: fixture.installed(Err("off".to_owned())),
        ..fixture.sources()
    };
    let without_processes = Sources {
        processes: ProcessSnapshot::failed("off"),
        ..fixture.sources()
    };
    let recent = Sources {
        now: SystemTime::now() + 29 * DAY,
        ..fixture.sources()
    };
    let before = Sources {
        now: SystemTime::now() - DAY,
        ..fixture.sources()
    };
    for sources in [without_index, without_processes, recent, before] {
        assert_eq!(
            verdicts(&fixture.find_with(sources)),
            vec![Verdict::Unknown; removable.len()]
        );
    }

    // The maker of an installed application may use what looks like a leftover.
    fixture.app("Applications/Other.app", "com.example.other", "Other");
    let report = fixture.find();
    for path in &removable[1..] {
        assert_eq!(
            at(&report, path).judgement.verdict,
            Verdict::CheckFirst,
            "{path:?}"
        );
    }
}

#[test]
fn what_runs_or_is_started_in_the_background_is_kept() {
    let fixture = Fixture::new();
    let folder = fixture.path("home/Library/Application Support/Product");
    let program = fixture.file("home/Library/Application Support/Product/run.sh", "x");
    let similar = fixture.file("home/Library/Application Support/Product 2/file", "x");
    let shell = fixture.file("bin/sh", "x");
    let running = fixture.find_with(Sources {
        processes: ProcessSnapshot::running(&program),
        ..fixture.sources()
    });
    fixture.file(
        "home/Library/LaunchAgents/com.example.agent.plist",
        &plist(&format!(
            "<key>ProgramArguments</key><array><string>{}</string><string>-c</string><string>exec '{}'</string></array>",
            shell.display(),
            program.display()
        )),
    );
    let started = fixture.find();

    for report in [&running, &started] {
        assert_eq!(at(report, &folder).judgement.verdict, Verdict::Keep);
        assert_ne!(
            at(report, similar.parent().unwrap()).judgement.verdict,
            Verdict::Keep
        );
    }
    let review = fixture.review(&fixture.engine());
    assert_eq!(candidate(&review, &folder).action, ActionPolicy::ReviewOnly);
}

#[test]
fn a_home_folder_written_as_a_variable_is_understood() {
    let fixture = Fixture::new();
    let folder = fixture.path("home/Library/Application Support/Product");
    fixture.file("home/Library/Application Support/Product/run.sh", "x");
    let shell = fixture.file("bin/sh", "x");
    fixture.file(
        "home/Library/LaunchAgents/com.example.agent.plist",
        &plist(&format!(
            "<key>ProgramArguments</key><array><string>{}</string><string>-c</string><string>exec \"$HOME/Library/Application Support/Product/run.sh\"</string></array>",
            shell.display()
        )),
    );
    fixture.agent(
        "home/Library/LaunchAgents/com.example.works.plist",
        Path::new("~/Library/Application Support/Product/run.sh"),
    );
    let missing = fixture.agent(
        "home/Library/LaunchAgents/com.example.gone.plist",
        Path::new("$HOME/bin/gone"),
    );
    // It runs with the home folder of whoever is signed in.
    fixture.agent(
        "shared/LaunchAgents/com.example.everyone.plist",
        Path::new("$HOME/bin/gone"),
    );

    let report = fixture.find();

    assert_eq!(at(&report, &folder).judgement.verdict, Verdict::Keep);
    let broken = report
        .items
        .iter()
        .filter(|item| item.kind == LeftoverKind::MissingProgram)
        .collect::<Vec<_>>();
    assert_eq!(broken.len(), 1);
    assert_eq!(broken[0].path, missing);
    assert_eq!(broken[0].target, Some(fixture.path("home/bin/gone")));
}

#[test]
fn a_name_alone_decides_nothing() {
    let fixture = Fixture::new();
    fixture.file("home/Library/Application Support/Something/file", "x");
    assert_eq!(verdicts(&fixture.find()), [Verdict::Unknown]);
}

#[test]
fn safe_items_are_preselected_and_go_to_the_trash() {
    let fixture = Fixture::new();
    let removable = removable(&fixture);
    let engine = fixture.engine();
    let review = fixture.review(&engine);

    let selected = selected(&review);
    assert_eq!(selected.len(), removable.len());
    let plan = engine
        .prepare(&review.review.id, &selected, DeleteMode::Trash)
        .unwrap();
    assert!(!plan.needs_acknowledgement());
    assert!(plan.items.iter().all(|item| item.refused.is_none()));
    let execution = execute(&engine, &plan.token);

    assert!(
        execution
            .result
            .items
            .iter()
            .all(|item| item.status == CleanupItemStatus::MovedToTrash)
    );
    assert!(removable.iter().all(|path| !path.exists()));

    // Only a cache can be deleted at once.
    let empty = fixture.folder("home/Library/Application Support/Gone");
    let review = fixture.review(&engine);
    assert_eq!(
        candidate(&review, &empty).category,
        CandidateCategory::Leftover
    );
    if let Ok(plan) = engine.prepare(
        &review.review.id,
        &[candidate(&review, &empty).id.clone()],
        DeleteMode::Permanent,
    ) {
        assert!(plan.items[0].refused.is_some());
    }
}

fn selected(review: &LeftoverReview) -> Vec<String> {
    review
        .review
        .candidates
        .iter()
        .filter(|candidate| candidate.selected_by_default)
        .map(|candidate| candidate.id.clone())
        .collect()
}

fn execute(engine: &Engine, token: &str) -> ReviewExecution {
    engine
        .execute(token, false, &CancellationToken::default(), &|_| {})
        .unwrap()
}

#[test]
fn an_item_whose_evidence_changed_stays() {
    let fixture = Fixture::new();
    let removable = removable(&fixture);
    let engine = fixture.engine();
    let review = fixture.review(&engine);
    let plan = engine
        .prepare(&review.review.id, &selected(&review), DeleteMode::Trash)
        .unwrap();

    // The application is installed again, and the empty folder gets a file.
    fixture.file("home/Library/Application Support/Gone/tmp/new", "x");
    fixture.app("Applications/Gone.app", "com.example.gone", "Gone");
    let execution = execute(&engine, &plan.token);

    assert_eq!(execution.result.items.len(), removable.len());
    for item in &execution.result.items {
        assert_eq!(item.status, CleanupItemStatus::Changed, "{:?}", item.path);
    }
    assert!(removable.iter().all(|path| path.exists()));
}

#[cfg(unix)]
#[test]
fn shared_items_and_links_are_explained_but_not_selectable() {
    let fixture = Fixture::new();
    let shared = fixture.folder("shared/Application Support/maker");
    let link = fixture.path("home/Library/LaunchAgents/com.example.link.plist");
    fs::create_dir_all(link.parent().unwrap()).unwrap();
    std::os::unix::fs::symlink(fixture.path("gone"), &link).unwrap();
    let engine = fixture.engine();

    let review = fixture.review(&engine);

    for path in [&shared, &link] {
        let candidate = candidate(&review, path);
        assert_eq!(candidate.action, ActionPolicy::ReviewOnly);
        assert!(candidate.manual_action.is_some() && !candidate.selected_by_default);
        assert!(
            engine
                .prepare(
                    &review.review.id,
                    std::slice::from_ref(&candidate.id),
                    DeleteMode::Trash
                )
                .is_err()
        );
    }
    assert_eq!(
        candidate(&review, &shared)
            .judgement
            .as_ref()
            .unwrap()
            .verdict,
        Verdict::Safe
    );
}

#[test]
fn an_explanation_changes_no_verdict() {
    let fixture = Fixture::new();
    let known = fixture.file(
        "home/Library/Application Support/raonsecure/TouchEn nxKey/a",
        "x",
    );
    let unknown = fixture.file("home/Library/Application Support/Something/a/b", "x");
    let [known, unknown] = [&known, &unknown].map(|file| file.ancestors().nth(2).unwrap());

    let review = fixture.review(&fixture.engine());

    let explained = candidate(&review, known);
    assert_eq!(explained.explanations[0].name, "TouchEn nxKey");
    assert!(explained.explanations[0].name_only);
    let unexplained = candidate(&review, unknown);
    assert!(unexplained.explanations.is_empty());
    for candidate in [explained, unexplained] {
        assert_eq!(
            candidate.judgement.as_ref().unwrap().verdict,
            Verdict::Unknown
        );
        assert!(!candidate.selected_by_default);
    }
}

#[test]
fn suggested_words_name_neither_the_user_nor_a_path() {
    let fixture = Fixture::new();
    // The home folder of the fixture is called `home`.
    for name in ["Product", "Home Movies", "com.example.home"] {
        fixture.file(
            &format!("home/Library/Application Support/{name}/file"),
            "x",
        );
    }

    let review = fixture.review(&fixture.engine());

    let words = review
        .review
        .candidates
        .iter()
        .filter_map(|candidate| candidate.judgement.as_ref()?.search_words.as_deref())
        .collect::<Vec<_>>();
    assert_eq!(words, ["Product macOS"]);
}

#[test]
fn containers_of_missing_makers_are_listed_without_looking_inside() {
    let fixture = Fixture::new();
    fixture.app("Applications/Demo.app", "com.example.demo", "Demo");
    let expected = [
        "Containers/net.gone.app",
        "Group Containers/ABCDE12345.net.gone.shared",
        "Group Containers/group.net.gone.shared",
    ]
    .map(|name| {
        fixture.file(&format!("home/Library/{name}/Data/Documents/a.txt"), "mine");
        fixture.path(&format!("home/Library/{name}"))
    });
    for other in [
        "Containers/com.example.demo",
        // Extensions and groups of a maker that is still there.
        "Containers/com.example.widget",
        "Group Containers/group.com.example.shared",
        "Containers/com.apple.mail",
        "Group Containers/ABCDE12345.com.apple.iWork",
        "Group Containers/group.com.apple.notes",
        "Containers/0A1B2C3D-0000-0000-0000-000000000000",
        "Group Containers/ABCDE12345.Office",
    ] {
        fixture.file(&format!("home/Library/{other}/Data/a"), "x");
    }

    let review = fixture.review(&fixture.engine()).review;

    let mut listed = review
        .candidates
        .iter()
        .map(|candidate| candidate.path.clone())
        .collect::<Vec<_>>();
    listed.sort();
    assert_eq!(listed, expected);
    for candidate in &review.candidates {
        let judgement = candidate.judgement.as_ref().unwrap();
        assert_eq!(judgement.verdict, Verdict::CheckFirst);
        assert_eq!(candidate.action, ActionPolicy::ReviewOnly);
        assert!(candidate.manual_action.is_some() && !candidate.selected_by_default);
        // Not measured, which is not the same as empty.
        assert!(candidate.footprint.partial);
    }
}

#[test]
fn only_script_folders_with_scripts_are_listed() {
    let fixture = Fixture::new();
    fixture.app("Applications/Demo.app", "com.example.demo", "Demo");
    let scripts = "home/Library/Application Scripts";
    fixture.file(&format!("{scripts}/net.gone.app/export.scpt"), "x");
    fixture.file(&format!("{scripts}/com.example.demo/export.scpt"), "x");
    fixture.folder(&format!("{scripts}/net.gone.empty"));

    let report = fixture.find();

    let path = fixture.path(&format!("{scripts}/net.gone.app"));
    assert_eq!(found(&report), [(LeftoverKind::Support, path.clone())]);
    assert_eq!(at(&report, &path).judgement.verdict, Verdict::CheckFirst);
}

#[test]
fn a_container_is_not_decided_without_every_application() {
    let fixture = Fixture::new();
    fixture.folder("home/Library/Containers/net.gone.app");

    let report = fixture.find_with(Sources {
        installed: fixture.installed(Err("no index".to_owned())),
        ..fixture.sources()
    });

    assert_eq!(report.items.len(), 1);
    assert_eq!(report.items[0].judgement.verdict, Verdict::Unknown);
}

#[test]
fn an_installed_application_for_iphone_keeps_its_group() {
    let fixture = Fixture::new();
    fixture.file(
        "Applications/Phone.app/WrappedBundle/Info.plist",
        &plist("<key>CFBundleIdentifier</key><string>net.phone.app</string>"),
    );
    fixture.folder("home/Library/Group Containers/group.net.phone.shared");

    assert_eq!(found(&fixture.find()), []);
}

#[test]
fn the_search_reports_how_far_it_is() {
    let fixture = Fixture::new();
    for name in ["net.gone.one", "net.gone.two"] {
        fixture.file(&format!("home/Library/Caches/{name}/data"), "x");
    }
    let steps = std::sync::Mutex::new(Vec::new());

    find(
        &fixture.environment,
        fixture.sources(),
        &CancellationToken::default(),
        &|step| steps.lock().unwrap().push((step.measured, step.total)),
    )
    .unwrap();

    let mut steps = steps.into_inner().unwrap();
    steps.sort_unstable();
    assert_eq!(steps, [(0, 2), (1, 2), (2, 2)]);
}
