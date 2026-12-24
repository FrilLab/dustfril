use std::collections::HashMap;

use tempfile::TempDir;

use super::*;
use crate::models::InstallRecord;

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
            application_folders: vec![self.path("Applications")],
            indexed: Ok(Vec::new()),
            receipts: Ok(Vec::new()),
            maker: |_, _| None,
        }
    }

    fn find(&self) -> LeftoverReport {
        self.find_with(self.sources())
    }

    fn find_with(&self, sources: Sources) -> LeftoverReport {
        find_in(&self.environment, sources, &CancellationToken::default()).unwrap()
    }
}

fn plist(content: &str) -> String {
    format!(
        r#"<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict>{content}</dict></plist>"#
    )
}

fn found(report: &LeftoverReport) -> Vec<(LeftoverKind, PathBuf)> {
    report
        .items
        .iter()
        .map(|item| (item.kind, item.path.clone()))
        .collect()
}

fn at<'a>(report: &'a LeftoverReport, path: &Path) -> &'a Leftover {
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

    assert!(report.supported && report.unreadable.is_empty());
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
        indexed: Ok(vec![elsewhere]),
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
        indexed: Ok(vec![agent.clone(), trashed]),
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
        indexed: Err("off".to_owned()),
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
        find_in(&fixture.environment, fixture.sources(), &cancelled),
        Err(DustError::Cancelled)
    ));

    fixture.environment.system = System::Linux;
    let report = fixture.find();
    assert!(!report.supported && report.items.is_empty());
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
