use std::{
    fs,
    sync::atomic::{AtomicUsize, Ordering},
};

use tempfile::TempDir;

use super::*;
use crate::fs::measure_directory;

/// A canonical fixture home with an engine that never touches the real Trash,
/// history, or process table.
pub(super) struct Fixture {
    _root: TempDir,
    pub(super) home: PathBuf,
    pub(super) engine: Engine,
}

pub(super) fn fake_trash(identity: &PathIdentity) -> Result<Option<PathBuf>, RemovalError> {
    identity.verify().map_err(RemovalError::Refused)?;
    let bin = identity
        .path
        .ancestors()
        .find(|path| path.join("fake-trash").is_dir())
        .expect("fixture has a Trash")
        .join("fake-trash");
    let destination = bin.join(random_token());
    fs::rename(&identity.path, &destination).map_err(RemovalError::Failed)?;
    Ok(Some(destination))
}

fn broken_trash(_: &PathIdentity) -> Result<Option<PathBuf>, RemovalError> {
    Err(RemovalError::Failed(std::io::Error::other(
        "Trash is unavailable",
    )))
}

impl Fixture {
    pub(super) fn new() -> Self {
        let root = TempDir::new().unwrap();
        let home = fs::canonicalize(root.path()).unwrap().join("home");
        fs::create_dir_all(home.join("fake-trash")).unwrap();
        let policy_home = home.clone();
        Self {
            _root: root,
            engine: Engine {
                policy: Box::new(move || Ok(Policy::for_home(&policy_home, Vec::new()))),
                trash: fake_trash,
                ..test_engine()
            },
            home,
        }
    }

    pub(super) fn directory(&self, relative: &str) -> PathBuf {
        let path = self.home.join(relative);
        fs::create_dir_all(&path).unwrap();
        fs::write(path.join("content.bin"), vec![7; 4096]).unwrap();
        path
    }

    pub(super) fn draft(&self, path: &Path) -> CandidateDraft {
        let measurement = measure_directory(path);
        CandidateDraft {
            provider: "test",
            name: "fixture".to_owned(),
            path: path.to_path_buf(),
            owner: "fixture".to_owned(),
            category: CandidateCategory::Cache,
            confidence: Confidence::High,
            evidence: Vec::new(),
            impact: String::new(),
            consequences: Vec::new(),
            shared: false,
            action: ActionPolicy::TrashOrPermanent,
            manual_action: None,
            recommended: true,
            footprint: measurement.footprint(),
            last_modified: measurement.latest_modified,
            ownership: Arc::new(|_| Ok(())),
            project: None,
            tools: &[],
            used_by: None,
            record: None,
            judgement: None,
            explanations: Vec::new(),
        }
    }

    pub(super) fn review(&self, drafts: Vec<CandidateDraft>) -> Review {
        self.engine
            .register(&self.home, drafts, Vec::new())
            .unwrap()
    }

    pub(super) fn review_paths(&self, paths: &[&Path]) -> Review {
        self.review(paths.iter().map(|path| self.draft(path)).collect())
    }

    fn plan(&self, review: &Review, mode: DeleteMode) -> ReviewPlan {
        self.engine.prepare(&review.id, &ids(review), mode).unwrap()
    }

    fn run(&self, plan: &ReviewPlan) -> ReviewExecution {
        self.engine
            .execute(&plan.token, true, &CancellationToken::default(), &|_| {})
            .unwrap()
    }
}

fn ids(review: &Review) -> Vec<String> {
    review
        .candidates
        .iter()
        .map(|candidate| candidate.id.clone())
        .collect()
}

fn statuses(execution: &ReviewExecution) -> Vec<CleanupItemStatus> {
    execution
        .result
        .items
        .iter()
        .map(|item| item.status)
        .collect()
}

const BOTH_MODES: [DeleteMode; 2] = [DeleteMode::Trash, DeleteMode::Permanent];

#[test]
fn trash_and_permanent_process_only_the_reviewed_item() {
    let fixture = Fixture::new();
    for mode in BOTH_MODES {
        let cache = fixture.directory("work/cache");
        let sentinel = fixture.directory("work/source");

        let plan = fixture.plan(&fixture.review_paths(&[&cache]), mode);
        assert_eq!(plan.selected_bytes, 4096);
        let execution = fixture.run(&plan);

        assert!(!cache.exists());
        assert_eq!(fs::read(sentinel.join("content.bin")).unwrap(), [7; 4096]);
        let (freed, trashed) = (
            execution.result.freed_size_bytes,
            execution.result.trashed_size_bytes,
        );
        match mode {
            DeleteMode::Trash => {
                assert_eq!((freed, trashed), (0, 4096));
                let moved = execution.result.items[0].trash_path.as_ref().unwrap();
                assert!(moved.join("content.bin").exists());
                assert!(execution.result.items[0].can_put_back);
                assert!(execution.history_id.is_some());
            }
            DeleteMode::Permanent => {
                assert_eq!((freed, trashed), (4096, 0));
                assert!(!execution.result.items[0].can_put_back);
            }
        }
        assert_eq!(execution.result.volumes.len(), 1);
    }
}

#[test]
fn a_plan_runs_once_and_unknown_tokens_are_refused() {
    let fixture = Fixture::new();
    let cache = fixture.directory("cache");
    let plan = fixture.plan(&fixture.review_paths(&[&cache]), DeleteMode::Permanent);
    fixture.run(&plan);
    let recreated = fixture.directory("cache");

    for token in [plan.token.as_str(), "forged"] {
        let error = fixture
            .engine
            .execute(token, true, &CancellationToken::default(), &|_| {})
            .unwrap_err();
        assert!(matches!(error, DustError::StaleReview(_)));
    }
    assert!(recreated.exists());
}

#[test]
fn expired_plans_and_reviews_are_refused() {
    let mut fixture = Fixture::new();
    let cache = fixture.directory("cache");
    let review = fixture.review_paths(&[&cache]);
    fixture.engine.plan_lifetime = Duration::ZERO;
    let plan = fixture.plan(&review, DeleteMode::Permanent);
    assert!(matches!(
        fixture
            .engine
            .execute(&plan.token, true, &CancellationToken::default(), &|_| {}),
        Err(DustError::StaleReview(_))
    ));

    fixture.engine.review_lifetime = Duration::ZERO;
    assert!(matches!(
        fixture
            .engine
            .prepare(&review.id, &ids(&review), DeleteMode::Trash),
        Err(DustError::StaleReview(_))
    ));
    assert!(cache.exists());
}

#[test]
fn a_restart_forgets_every_token() {
    let fixture = Fixture::new();
    let cache = fixture.directory("cache");
    let plan = fixture.plan(&fixture.review_paths(&[&cache]), DeleteMode::Permanent);

    let restarted = Fixture::new();
    assert!(
        restarted
            .engine
            .execute(&plan.token, true, &CancellationToken::default(), &|_| {})
            .is_err()
    );
    assert!(cache.exists());
}

#[test]
fn empty_and_forged_selections_are_refused() {
    let fixture = Fixture::new();
    let cache = fixture.directory("cache");
    let review = fixture.review_paths(&[&cache]);
    for selection in [
        vec![],
        vec!["item-9".to_owned()],
        vec![cache.display().to_string()],
    ] {
        assert!(matches!(
            fixture
                .engine
                .prepare(&review.id, &selection, DeleteMode::Trash),
            Err(DustError::InvalidCleanupSelection(_))
        ));
    }
}

#[test]
fn repeated_selection_is_processed_once() {
    let fixture = Fixture::new();
    let cache = fixture.directory("cache");
    let review = fixture.review_paths(&[&cache]);
    let twice = [ids(&review), ids(&review)].concat();

    let plan = fixture
        .engine
        .prepare(&review.id, &twice, DeleteMode::Permanent)
        .unwrap();

    assert_eq!(plan.items.len(), 1);
    assert_eq!(plan.selected_bytes, 4096);
}

#[test]
fn a_changed_item_is_refused_while_others_complete() {
    let fixture = Fixture::new();
    for mode in BOTH_MODES {
        let changed = fixture.directory("changed");
        let replaced = fixture.directory("replaced");
        let missing = fixture.directory("missing");
        let safe = fixture.directory("safe");
        fs::create_dir_all(changed.join("nested")).unwrap();
        fs::write(changed.join("nested/a"), b"a").unwrap();
        let plan = fixture.plan(
            &fixture.review_paths(&[&changed, &replaced, &missing, &safe]),
            mode,
        );

        // A nested change does not alter the top directory's own metadata.
        fs::write(changed.join("nested/a"), b"user work").unwrap();
        fs::rename(&replaced, fixture.home.join("elsewhere")).unwrap();
        fixture.directory("replaced");
        fs::remove_dir_all(&missing).unwrap();
        let execution = fixture.run(&plan);

        assert_eq!(
            statuses(&execution),
            [
                CleanupItemStatus::Changed,
                CleanupItemStatus::Changed,
                CleanupItemStatus::Missing,
                match mode {
                    DeleteMode::Trash => CleanupItemStatus::MovedToTrash,
                    DeleteMode::Permanent => CleanupItemStatus::Removed,
                },
            ]
        );
        assert_eq!(fs::read(changed.join("nested/a")).unwrap(), b"user work");
        assert!(replaced.exists());
        assert_eq!(execution.result.failed_paths.len(), 3);
        for path in [changed, replaced, fixture.home.join("elsewhere")] {
            fs::remove_dir_all(path).unwrap();
        }
    }
}

#[test]
fn a_file_that_became_a_directory_is_refused() {
    let fixture = Fixture::new();
    let file = fixture.home.join("archive.bin");
    fs::write(&file, b"content").unwrap();
    let plan = fixture.plan(&fixture.review_paths(&[&file]), DeleteMode::Permanent);
    fs::remove_file(&file).unwrap();
    fs::create_dir(&file).unwrap();

    assert_eq!(statuses(&fixture.run(&plan)), [CleanupItemStatus::Changed]);
    assert!(file.is_dir());
}

#[test]
fn a_reviewed_file_is_removed_without_touching_its_siblings() {
    let fixture = Fixture::new();
    let directory = fixture.directory("downloads-fixture");
    let file = directory.join("installer.dmg");
    fs::write(&file, b"image").unwrap();

    let execution =
        fixture.run(&fixture.plan(&fixture.review_paths(&[&file]), DeleteMode::Permanent));

    assert_eq!(statuses(&execution), [CleanupItemStatus::Removed]);
    let left: Vec<_> = fs::read_dir(&directory)
        .unwrap()
        .map(|entry| entry.unwrap().file_name())
        .collect();
    assert_eq!(left, ["content.bin"]);
}

#[test]
fn nested_selection_is_counted_and_processed_once() {
    let fixture = Fixture::new();
    let parent = fixture.directory("parent");
    let child = fixture.directory("parent/child");
    let review = fixture.review_paths(&[&child, &parent]);

    let plan = fixture.plan(&review, DeleteMode::Permanent);
    assert_eq!(plan.selected_bytes, 8192);
    assert_eq!(plan.items[1].covered_by.as_deref(), Some(parent.as_path()));
    let execution = fixture.run(&plan);

    assert_eq!(
        statuses(&execution),
        [
            CleanupItemStatus::Removed,
            CleanupItemStatus::CoveredByParent
        ]
    );
    assert_eq!(execution.result.freed_size_bytes, 8192);
    assert!(execution.result.failed_paths.is_empty());
}

#[test]
fn a_child_stays_actionable_when_only_it_is_selected() {
    let fixture = Fixture::new();
    let parent = fixture.directory("parent");
    let child = fixture.directory("parent/child");
    let review = fixture.review_paths(&[&parent, &child]);

    let plan = fixture
        .engine
        .prepare(
            &review.id,
            std::slice::from_ref(&review.candidates[1].id),
            DeleteMode::Trash,
        )
        .unwrap();
    fixture.run(&plan);

    assert!(parent.join("content.bin").exists());
    assert!(!child.exists());
}

#[test]
fn a_failed_trash_move_never_becomes_permanent() {
    let mut fixture = Fixture::new();
    fixture.engine.trash = broken_trash;
    let cache = fixture.directory("cache");
    let nested = fixture.directory("cache/nested");

    let execution =
        fixture.run(&fixture.plan(&fixture.review_paths(&[&cache, &nested]), DeleteMode::Trash));

    assert_eq!(
        statuses(&execution),
        [CleanupItemStatus::Failed, CleanupItemStatus::Blocked]
    );
    assert!(nested.join("content.bin").exists());
    assert_eq!(execution.result.trashed_size_bytes, 0);
    assert_eq!(execution.result.freed_size_bytes, 0);
}

#[test]
fn cancellation_stops_between_items_and_reports_the_rest() {
    let fixture = Fixture::new();
    let first = fixture.directory("first");
    let second = fixture.directory("second");
    let plan = fixture.plan(
        &fixture.review_paths(&[&first, &second]),
        DeleteMode::Permanent,
    );
    let cancellation = CancellationToken::new();

    let execution = fixture
        .engine
        .execute(&plan.token, true, &cancellation, &|progress| {
            if progress.completed == 1 {
                cancellation.cancel();
            }
        })
        .unwrap();

    assert!(execution.cancelled);
    assert_eq!(
        statuses(&execution),
        [CleanupItemStatus::Removed, CleanupItemStatus::Cancelled]
    );
    assert!(second.join("content.bin").exists());
}

#[test]
fn a_history_failure_keeps_the_cleanup_result() {
    let mut fixture = Fixture::new();
    fixture.engine.record = Box::new(|_| Err(std::io::Error::other("disk is full").into()));
    let cache = fixture.directory("cache");

    let trashed = fixture.directory("trashed");

    let execution =
        fixture.run(&fixture.plan(&fixture.review_paths(&[&trashed]), DeleteMode::Trash));
    // Without a record, nothing knows how to put the item back.
    assert!(!execution.result.items[0].can_put_back && execution.history_id.is_none());

    let execution =
        fixture.run(&fixture.plan(&fixture.review_paths(&[&cache]), DeleteMode::Permanent));

    assert_eq!(statuses(&execution), [CleanupItemStatus::Removed]);
    assert!(execution.history_warning.unwrap().contains("disk is full"));
}

#[test]
fn one_execution_records_one_activity() {
    static RECORDED: AtomicUsize = AtomicUsize::new(0);
    let mut fixture = Fixture::new();
    fixture.engine.record = Box::new(|record| {
        RECORDED.fetch_add(1, Ordering::Relaxed);
        assert_eq!(record.result.details["items"].as_array().unwrap().len(), 2);
        assert_eq!(record.result.details["trashed"], 8192);
        assert_eq!(record.result.details["freed"], 0);
        Ok(())
    });
    let (left, right) = (fixture.directory("left"), fixture.directory("right"));
    let review = fixture.review_paths(&[&left, &right]);
    let plan = fixture.plan(&review, DeleteMode::Trash);
    assert_eq!(RECORDED.load(Ordering::Relaxed), 0);

    fixture.run(&plan);

    assert_eq!(RECORDED.load(Ordering::Relaxed), 1);
}

#[test]
fn ownership_is_checked_again_at_execution() {
    let fixture = Fixture::new();
    let marker = fixture.home.join("owner");
    fs::write(&marker, b"yes").unwrap();
    let cache = fixture.directory("cache");
    let mut draft = fixture.draft(&cache);
    let checked = marker.clone();
    draft.ownership = Arc::new(move |_| {
        checked
            .exists()
            .then_some(())
            .ok_or_else(|| CleanupFailureReason::Other("its owner is gone".to_owned()))
    });
    let plan = fixture.plan(&fixture.review(vec![draft]), DeleteMode::Permanent);
    fs::remove_file(marker).unwrap();

    let execution = fixture.run(&plan);

    assert_eq!(statuses(&execution), [CleanupItemStatus::Changed]);
    assert!(cache.exists());
}

#[test]
fn a_pin_added_after_the_review_blocks_execution() {
    let mut fixture = Fixture::new();
    let cache = fixture.directory("work/cache");
    let plan = fixture.plan(&fixture.review_paths(&[&cache]), DeleteMode::Permanent);
    let (home, kept) = (fixture.home.clone(), fixture.home.join("work"));
    fixture.engine.policy = Box::new(move || Ok(Policy::for_home(&home, vec![kept.clone()])));

    let execution = fixture.run(&plan);

    assert_eq!(statuses(&execution), [CleanupItemStatus::Blocked]);
    assert!(cache.exists());
}

#[test]
fn an_overwritten_older_file_of_the_same_length_is_a_change() {
    let fixture = Fixture::new();
    let target = fixture.directory("target");
    let (old, newest) = (target.join("old"), target.join("newest"));
    fs::write(&old, b"generated").unwrap();
    fs::write(&newest, b"x").unwrap();
    let later = std::time::SystemTime::now() + Duration::from_secs(3600);
    let newest = fs::File::options().write(true).open(&newest).unwrap();
    newest.set_modified(later).unwrap();
    let plan = fixture.plan(&fixture.review_paths(&[&target]), DeleteMode::Trash);

    std::thread::sleep(Duration::from_millis(20));
    fs::write(&old, b"user work").unwrap();

    assert_eq!(statuses(&fixture.run(&plan)), [CleanupItemStatus::Changed]);
    assert_eq!(fs::read(&old).unwrap(), b"user work");
}

#[test]
fn output_added_to_git_after_the_review_is_kept() {
    let fixture = Fixture::new();
    let repository = git2::Repository::init(fixture.home.join("project")).unwrap();
    let target = fixture.directory("project/target");
    let generated = || CandidateDraft {
        category: CandidateCategory::GeneratedArtifact,
        ..fixture.draft(&target)
    };
    for mode in BOTH_MODES {
        let review = fixture.review(vec![generated()]);
        assert_eq!(review.candidates[0].blocked, None);
        let plan = fixture.plan(&review, mode);
        assert_eq!(plan.items[0].refused, None);

        let mut index = repository.index().unwrap();
        index.add_path(Path::new("target/content.bin")).unwrap();
        index.write().unwrap();

        // The confirmed plan and a plan made from the old review both stop.
        assert_eq!(statuses(&fixture.run(&plan)), [CleanupItemStatus::Blocked]);
        let refused = fixture.plan(&review, mode).items[0].refused.clone();
        assert!(refused.unwrap().contains("Git"));
        assert!(target.join("content.bin").exists());
        index.clear().unwrap();
        index.write().unwrap();
    }
}

#[test]
fn removing_one_hard_link_does_not_change_the_other_item() {
    let fixture = Fixture::new();
    let (left, right) = (fixture.directory("left"), fixture.directory("right"));
    fs::hard_link(left.join("content.bin"), right.join("linked")).unwrap();
    let plan = fixture.plan(&fixture.review_paths(&[&left, &right]), DeleteMode::Trash);

    let execution = fixture.run(&plan);

    assert_eq!(statuses(&execution), [CleanupItemStatus::MovedToTrash; 2]);
}

#[test]
fn confirmed_use_blocks_and_unknown_use_is_reported() {
    let mut fixture = Fixture::new();
    let target = fixture.directory("project/target");
    fs::create_dir(target.join("debug")).unwrap();
    let lock = fs::File::create(target.join("debug/.cargo-lock")).unwrap();
    let review = fixture.review_paths(&[&target]);
    fs2::FileExt::lock_exclusive(&lock).unwrap();

    let plan = fixture.plan(&review, DeleteMode::Trash);

    assert!(matches!(plan.items[0].use_state, UseState::Active(_)));
    assert!(plan.items[0].refused.is_some());
    assert_eq!(plan.selected_bytes, 0);
    assert_eq!(statuses(&fixture.run(&plan)), [CleanupItemStatus::Blocked]);

    // An item announced as skipped stays, even when it is idle by then.
    let plan = fixture.plan(&review, DeleteMode::Trash);
    fs2::FileExt::unlock(&lock).unwrap();
    assert_eq!(statuses(&fixture.run(&plan)), [CleanupItemStatus::Blocked]);
    assert!(target.exists());

    fixture.engine.processes = || ProcessSnapshot::failed("denied");
    let plan = fixture.plan(&review, DeleteMode::Trash);
    assert!(matches!(plan.items[0].use_state, UseState::Unknown(_)));
    assert!(plan.warnings[0].contains("denied"));
}

#[test]
fn consequential_categories_need_acknowledgement_and_the_trash() {
    let fixture = Fixture::new();
    let settings = fixture.directory("settings");
    let mut draft = fixture.draft(&settings);
    draft.category = CandidateCategory::Configuration;
    let review = fixture.review(vec![draft]);
    assert!(!review.candidates[0].selected_by_default);

    let plan = fixture.plan(&review, DeleteMode::Trash);
    assert_eq!(plan.acknowledge, [CandidateCategory::Configuration]);
    assert!(matches!(
        fixture
            .engine
            .execute(&plan.token, false, &CancellationToken::default(), &|_| {}),
        Err(DustError::InvalidCleanupSelection(_))
    ));
    let permanent = fixture.plan(&review, DeleteMode::Permanent);
    assert!(permanent.items[0].refused.is_some());
    assert_eq!(
        statuses(&fixture.run(&permanent)),
        [CleanupItemStatus::Blocked]
    );
    // Acknowledging the still unused Trash plan lets it proceed.
    assert_eq!(
        statuses(&fixture.run(&plan)),
        [CleanupItemStatus::MovedToTrash]
    );
}

#[test]
fn defaults_exclude_shared_uncertain_and_partial_items() {
    let fixture = Fixture::new();
    let cache = fixture.directory("cache");
    let variants: [fn(&mut CandidateDraft); 5] = [
        |_| {},
        |draft| draft.shared = true,
        |draft| draft.confidence = Confidence::Medium,
        |draft| draft.footprint.partial = true,
        |draft| draft.category = CandidateCategory::UserData,
    ];
    let review = fixture.review(
        variants
            .iter()
            .map(|change| {
                let mut draft = fixture.draft(&cache);
                change(&mut draft);
                draft
            })
            .collect(),
    );

    let defaults: Vec<_> = review
        .candidates
        .iter()
        .map(|candidate| candidate.selected_by_default)
        .collect();
    assert_eq!(defaults, [true, false, false, false, false]);
}

#[test]
fn cloud_content_and_mounted_volumes_are_blocked() {
    let fixture = Fixture::new();
    let target = fixture.directory("target");
    let mut in_cloud = fixture.draft(&target);
    in_cloud.footprint.cloud_placeholders = 1;
    let mut mounted = fixture.draft(&target);
    mounted.footprint.mounts_skipped = 1;
    let review = fixture.review(vec![in_cloud, mounted]);

    for candidate in &review.candidates {
        assert!(candidate.blocked.is_some());
        assert!(!candidate.selected_by_default);
    }
    let plan = fixture.plan(&review, DeleteMode::Permanent);
    assert!(
        fixture
            .run(&plan)
            .result
            .items
            .iter()
            .all(|item| item.status == CleanupItemStatus::Blocked)
    );
    assert!(target.exists());
}

#[test]
fn review_only_items_cannot_be_planned() {
    let fixture = Fixture::new();
    let mut draft = fixture.draft(&fixture.directory("models"));
    draft.action = ActionPolicy::ReviewOnly;
    let review = fixture.review(vec![draft]);

    assert!(matches!(
        fixture
            .engine
            .prepare(&review.id, &ids(&review), DeleteMode::Trash),
        Err(DustError::InvalidCleanupSelection(_))
    ));
}

#[test]
fn committed_output_is_blocked() {
    let fixture = Fixture::new();
    let build = fixture.directory("project/build");
    let repository = git2::Repository::init(fixture.home.join("project")).unwrap();
    let mut index = repository.index().unwrap();
    index.add_path(Path::new("build/content.bin")).unwrap();
    index.write().unwrap();
    let mut draft = fixture.draft(&build);
    draft.category = CandidateCategory::GeneratedArtifact;

    let review = fixture.review(vec![draft]);

    assert!(
        review.candidates[0]
            .blocked
            .as_deref()
            .unwrap()
            .contains("Git")
    );
    let execution = fixture.run(&fixture.plan(&review, DeleteMode::Permanent));
    assert_eq!(statuses(&execution), [CleanupItemStatus::Blocked]);
    assert!(build.join("content.bin").exists());
}

#[test]
fn unicode_and_spaces_in_paths_are_supported() {
    let fixture = Fixture::new();
    let cache = fixture.directory("작업 공간/캐시 é 🚀");

    let execution =
        fixture.run(&fixture.plan(&fixture.review_paths(&[&cache]), DeleteMode::Permanent));

    assert_eq!(statuses(&execution), [CleanupItemStatus::Removed]);
    assert!(fixture.home.join("작업 공간").exists());
}

#[cfg(unix)]
mod unix {
    use std::os::unix::fs::{PermissionsExt, symlink};

    use super::*;

    #[test]
    fn links_are_never_followed_out_of_the_reviewed_item() {
        let fixture = Fixture::new();
        for mode in BOTH_MODES {
            let outside = fixture.directory("outside");
            let cache = fixture.directory("cache");
            symlink(&outside, cache.join("escape")).unwrap();
            symlink(outside.join("content.bin"), cache.join("file-link")).unwrap();
            symlink(&cache, cache.join("loop")).unwrap();

            let execution = fixture.run(&fixture.plan(&fixture.review_paths(&[&cache]), mode));

            assert!(execution.result.failed_paths.is_empty());
            assert!(!cache.exists());
            assert!(outside.join("content.bin").exists());
        }
    }

    #[test]
    fn a_link_is_blocked_at_review() {
        let fixture = Fixture::new();
        let outside = fixture.directory("outside");
        let link = fixture.home.join("link");
        symlink(&outside, &link).unwrap();

        let review = fixture.review_paths(&[&link]);

        assert!(review.candidates[0].blocked.is_some());
        fixture.run(&fixture.plan(&review, DeleteMode::Permanent));
        assert!(outside.join("content.bin").exists());
        assert!(link.is_symlink());
    }

    #[test]
    fn an_item_replaced_by_a_link_is_refused() {
        let fixture = Fixture::new();
        for mode in BOTH_MODES {
            let outside = fixture.directory("outside");
            let cache = fixture.directory("cache");
            let plan = fixture.plan(&fixture.review_paths(&[&cache]), mode);
            fs::remove_dir_all(&cache).unwrap();
            symlink(&outside, &cache).unwrap();

            let execution = fixture.run(&plan);

            assert_eq!(statuses(&execution), [CleanupItemStatus::Blocked]);
            assert!(outside.join("content.bin").exists());
            fs::remove_file(cache).unwrap();
        }
    }

    #[test]
    fn a_parent_replaced_by_a_link_is_refused() {
        let fixture = Fixture::new();
        for mode in BOTH_MODES {
            let cache = fixture.directory("project/cache");
            let decoy = fixture.directory("decoy/cache");
            let plan = fixture.plan(&fixture.review_paths(&[&cache]), mode);
            let project = fixture.home.join("project");
            fs::rename(&project, fixture.home.join("moved")).unwrap();
            symlink(fixture.home.join("decoy"), &project).unwrap();

            let execution = fixture.run(&plan);

            assert_eq!(statuses(&execution), [CleanupItemStatus::Changed]);
            assert!(decoy.join("content.bin").exists());
            assert!(fixture.home.join("moved/cache/content.bin").exists());
            fs::remove_file(&project).unwrap();
            fs::remove_dir_all(fixture.home.join("moved")).unwrap();
        }
    }

    /// Bypasses the path checks to show that the removal itself refuses.
    #[test]
    fn handle_based_removal_refuses_a_swapped_parent_and_a_swapped_file() {
        let fixture = Fixture::new();
        let cache = fixture.directory("project/cache");
        let decoy = fixture.directory("decoy/cache");
        let identity = PathIdentity::capture(&cache).unwrap();
        let project = fixture.home.join("project");
        fs::rename(&project, fixture.home.join("moved")).unwrap();
        symlink(fixture.home.join("decoy"), &project).unwrap();
        assert!(matches!(
            remove::remove_permanently(&identity),
            Err(RemovalError::Refused(Mismatch::Changed(_)))
        ));
        assert!(decoy.join("content.bin").exists());

        let file = fixture.home.join("file");
        fs::write(&file, b"reviewed").unwrap();
        let identity = PathIdentity::capture(&file).unwrap();
        fs::rename(&file, fixture.home.join("kept")).unwrap();
        fs::write(&file, b"new work").unwrap();
        assert!(matches!(
            remove::remove_permanently(&identity),
            Err(RemovalError::Refused(Mismatch::Changed(_)))
        ));
        assert_eq!(fs::read(&file).unwrap(), b"new work");
    }

    #[test]
    fn a_partial_permanent_removal_is_reported_as_partial() {
        let fixture = Fixture::new();
        let cache = fixture.directory("cache");
        let locked = fixture.directory("cache/locked");
        let plan = fixture.plan(&fixture.review_paths(&[&cache]), DeleteMode::Permanent);
        // A directory without write permission keeps its entries. Changing the
        // mode does not alter the reviewed content or modification time.
        fs::set_permissions(&locked, fs::Permissions::from_mode(0o500)).unwrap();

        let execution = fixture.run(&plan);
        fs::set_permissions(&locked, fs::Permissions::from_mode(0o700)).unwrap();

        if statuses(&execution) == [CleanupItemStatus::Removed] {
            return; // Running as root ignores permissions.
        }
        assert_eq!(statuses(&execution), [CleanupItemStatus::PartiallyRemoved]);
        assert_eq!(execution.result.freed_size_bytes, 0);
        assert!(locked.join("content.bin").exists());
        assert_eq!(execution.result.failed_paths.len(), 1);
    }

    #[test]
    fn hard_links_outside_the_item_survive_and_leave_the_estimate_unknown() {
        let fixture = Fixture::new();
        let cache = fixture.directory("cache");
        let outside = fixture.home.join("outside.bin");
        fs::hard_link(cache.join("content.bin"), &outside).unwrap();

        let plan = fixture.plan(&fixture.review_paths(&[&cache]), DeleteMode::Permanent);
        assert_eq!(plan.reclaimable_bytes, None);
        assert_eq!(plan.unknown_estimates, 1);
        fixture.run(&plan);

        assert_eq!(fs::read(outside).unwrap(), [7; 4096]);
    }
}

#[test]
fn a_goal_never_selects_ambiguous_items() {
    let fixture = Fixture::new();
    let sized = |name: &str, bytes: u64| {
        let path = fixture.directory(name);
        let mut draft = fixture.draft(&path);
        draft.footprint.exclusive_bytes = Some(bytes);
        draft.footprint.logical_bytes = bytes;
        draft.footprint.allocated_bytes = Some(bytes);
        draft
    };
    let mut shared = sized("shared", 1000);
    shared.shared = true;
    let mut unsure = sized("unsure", 1000);
    unsure.confidence = Confidence::Medium;
    let mut recent = sized("recent", 1000);
    recent.recommended = false;
    let mut partial = sized("partial", 1000);
    partial.footprint.partial = true;
    let mut settings = sized("settings", 1000);
    settings.category = CandidateCategory::Configuration;
    let mut manual = sized("manual", 1000);
    manual.action = ActionPolicy::ReviewOnly;
    let review = fixture.review(vec![
        shared,
        unsure,
        recent,
        partial,
        settings,
        manual,
        sized("small", 100),
        sized("large", 300),
        sized("middle", 200),
    ]);
    let names = |goal: u64| {
        let selection = fixture.engine.suggest(&review.id, goal).unwrap();
        let names: Vec<_> = selection
            .candidate_ids
            .iter()
            .map(|id| {
                let candidate = review.candidates.iter().find(|item| item.id == *id);
                candidate.unwrap().path.file_name().unwrap().to_owned()
            })
            .collect();
        (names, selection.expected_bytes, selection.missing_bytes)
    };

    assert_eq!(names(250), (vec!["large".into()], 300, 0));
    assert_eq!(names(301), (vec!["large".into(), "middle".into()], 500, 0));
    let (all, expected, missing) = names(5000);
    assert_eq!((all.len(), expected, missing), (3, 600, 4400));
    assert!(fixture.engine.suggest("unknown", 1).is_err());
}

/// Artifacts found by the real detectors instead of drafts made by a test.
fn scanned(fixture: &Fixture) -> Vec<CandidateDraft> {
    let (_, analysis) =
        crate::workspace_scan::scan_folder(&fixture.home.join("work"), &[], &[]).unwrap();
    providers::artifacts(&analysis)
}

#[test]
fn a_scanned_artifact_is_measured_once_and_removed_with_what_it_contains() {
    let fixture = Fixture::new();
    let modules = fixture.directory("work/web/node_modules");
    fixture.directory("work/web/node_modules/package-a/node_modules");
    let source = fixture.directory("work/web/src");
    fs::write(fixture.home.join("work/web/package.json"), "{}").unwrap();

    let review = fixture.review(scanned(&fixture));
    assert_eq!(review.candidates.len(), 1);
    assert_eq!(review.candidates[0].owner, "web");
    let execution = fixture.run(&fixture.plan(&review, DeleteMode::Permanent));

    assert!(!modules.exists());
    assert_eq!(execution.result.deleted_paths, [modules]);
    assert_eq!(execution.result.freed_size_bytes, 2 * 4096);
    assert!(source.exists());
}

#[test]
fn a_scanned_artifact_that_is_no_longer_output_stays() {
    for mode in BOTH_MODES {
        // A folder of the user's own can take the same name later.
        let fixture = Fixture::new();
        let target = fixture.directory("work/app/target");
        let manifest = fixture.home.join("work/app/Cargo.toml");
        fs::write(&manifest, "[package]\nname = \"app\"").unwrap();
        let review = fixture.review(scanned(&fixture));
        let plan = fixture.plan(&review, mode);

        fs::remove_file(&manifest).unwrap();
        let execution = fixture.run(&plan);

        assert_eq!(statuses(&execution), [CleanupItemStatus::Changed]);
        assert!(target.join("content.bin").exists());
    }
}

#[test]
fn an_artifact_name_alone_is_never_enough() {
    let fixture = Fixture::new();
    // A file, a folder without a project, and a folder with another name.
    fixture.directory("work/app");
    fs::write(fixture.home.join("work/app/Cargo.toml"), "[package]").unwrap();
    fs::write(fixture.home.join("work/app/target"), "notes").unwrap();
    fixture.directory("work/photos/target");
    fixture.directory("work/app/my_folder");

    assert!(scanned(&fixture).is_empty());
}

/// Names of the candidates, to compare what a review offers.
fn offered(review: &Review) -> Vec<&Path> {
    review
        .candidates
        .iter()
        .map(|candidate| candidate.path.as_path())
        .collect()
}

fn update(fixture: &Fixture, review: &Review) -> Option<Review> {
    fixture
        .engine
        .bring_up_to_date(&review.id, &CancellationToken::default())
        .unwrap()
}

fn clean(fixture: &Fixture, review: &Review, path: &Path) -> ReviewExecution {
    let id = review
        .candidates
        .iter()
        .find(|candidate| candidate.path == path)
        .unwrap()
        .id
        .clone();
    let plan = fixture
        .engine
        .prepare(&review.id, &[id], DeleteMode::Trash)
        .unwrap();
    fixture.run(&plan)
}

#[test]
fn several_cleanups_follow_each_other_without_a_new_scan() {
    let fixture = Fixture::new();
    let paths = ["a", "b", "c"].map(|name| fixture.directory(name));
    let mut review = fixture.review_paths(&[&paths[0], &paths[1], &paths[2]]);
    assert_eq!(update(&fixture, &review), None);

    for removed in 0..paths.len() {
        let execution = clean(&fixture, &review, &paths[removed]);
        assert_eq!(statuses(&execution), [CleanupItemStatus::MovedToTrash]);
        let next = update(&fixture, &review).unwrap();

        assert_eq!(offered(&next), paths[removed + 1..]);
        assert_eq!(next.continues.as_ref(), Some(&review.id));
        assert_ne!(next.id, review.id);
        // Nothing else happened, so there is nothing to bring up to date.
        assert_eq!(update(&fixture, &next), None);
        review = next;
    }
}

#[test]
fn a_cleanup_during_a_measurement_is_not_taken_for_an_earlier_one() {
    let fixture = Fixture::new();
    let (first, second) = (fixture.directory("a"), fixture.directory("b"));
    let review = fixture.review_paths(&[&first, &second]);
    clean(&fixture, &review, &first);

    // While `b` is measured again, another cleanup removes it.
    let (changed, measured) = fixture.engine.changed_since(&review.id).unwrap();
    assert_eq!(changed, [first]);
    let drafts = vec![fixture.draft(&second)];
    clean(&fixture, &review, &second);
    let next = fixture
        .engine
        .register_measured(&fixture.home, drafts, Vec::new(), measured)
        .unwrap();

    let (changed, _) = fixture.engine.changed_since(&next.id).unwrap();
    assert_eq!(changed, [second]);
}

#[test]
fn an_older_review_never_removes_something_twice() {
    let fixture = Fixture::new();
    let (cache, other) = (fixture.directory("a"), fixture.directory("b"));
    let review = fixture.review_paths(&[&cache, &other]);
    clean(&fixture, &review, &cache);
    update(&fixture, &review).unwrap();

    // The page may not have replaced the review yet. Identities still hold.
    let plan = fixture.plan(&review, DeleteMode::Trash);
    assert_eq!(
        statuses(&fixture.run(&plan)),
        [CleanupItemStatus::Missing, CleanupItemStatus::MovedToTrash]
    );
}

#[test]
fn a_restored_item_is_offered_again() {
    let fixture = Fixture::new();
    let (cache, other) = (fixture.directory("a"), fixture.directory("b"));
    let review = fixture.review_paths(&[&cache, &other]);
    let execution = clean(&fixture, &review, &cache);
    let review = update(&fixture, &review).unwrap();
    assert_eq!(offered(&review), [other.as_path()]);

    let trashed = execution.result.items[0].trash_path.as_ref().unwrap();
    fs::rename(trashed, &cache).unwrap();
    fixture.engine.note_restored(cache.clone());
    let review = update(&fixture, &review).unwrap();

    assert_eq!(offered(&review), [other.as_path(), cache.as_path()]);
    assert_eq!(
        statuses(&clean(&fixture, &review, &cache)),
        [CleanupItemStatus::MovedToTrash]
    );
}

#[test]
fn only_a_folder_around_the_removed_item_is_measured_again() {
    let fixture = Fixture::new();
    let project = fixture.directory("project");
    let target = fixture.directory("project/target");
    let other = fixture.directory("other");
    let review = fixture.review_paths(&[&project, &target, &other]);
    assert_eq!(review.candidates[0].footprint.logical_bytes, 8192);
    clean(&fixture, &review, &target);
    // Nobody told DustFril about this, so the listing keeps what it measured.
    // Removing the item still finds out.
    fs::write(other.join("late.bin"), [1; 10]).unwrap();

    let review = update(&fixture, &review).unwrap();
    assert_eq!(offered(&review), [project.as_path(), other.as_path()]);
    let sizes = review.candidates.iter().map(|c| c.footprint.logical_bytes);
    assert_eq!(sizes.collect::<Vec<_>>(), [4096, 4096]);
    assert!(review.candidates[0].selected_by_default);
    assert_eq!(
        statuses(&clean(&fixture, &review, &other)),
        [CleanupItemStatus::Changed]
    );

    // Now it is known, but no longer recommended without a look at it.
    let review = update(&fixture, &review).unwrap();
    assert_eq!(review.candidates[1].footprint.logical_bytes, 4106);
    assert!(!review.candidates[1].selected_by_default);
    assert_eq!(
        statuses(&clean(&fixture, &review, &other)),
        [CleanupItemStatus::MovedToTrash]
    );
}

#[test]
fn another_review_of_the_same_item_learns_about_the_cleanup() {
    let fixture = Fixture::new();
    let (cache, other) = (fixture.directory("a"), fixture.directory("b"));
    let first = fixture.review_paths(&[&cache]);
    let second = fixture.review_paths(&[&cache, &other]);
    let unrelated = fixture.review_paths(&[&other]);
    clean(&fixture, &first, &cache);

    assert_eq!(
        offered(&update(&fixture, &first).unwrap()),
        [] as [&Path; 0]
    );
    assert_eq!(
        offered(&update(&fixture, &second).unwrap()),
        [other.as_path()]
    );
    assert_eq!(update(&fixture, &unrelated), None);
}
