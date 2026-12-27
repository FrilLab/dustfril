//! Repositories, linked worktrees, archives, and installers in folders the
//! user chose. Only Git metadata and file metadata are read.

use std::{
    collections::BTreeMap,
    fs,
    path::{Path, PathBuf},
    sync::atomic::{AtomicUsize, Ordering},
};

use git2::Repository;
use rayon::prelude::*;

use super::{modified_ms, quoted};
use crate::{
    error::DustError,
    explorer::archive_label,
    fs::{WalkOptions, is_cloud_placeholder, measure_directory_with, visit_dirs},
    models::{
        CacheScanProgress, CacheScanRequest, LargeArchive, NativeCommand, OldFiles,
        RepositoryReview, ScanAccessSummary,
    },
    operation::CancellationToken,
    review::git,
    workspace_scan::scannable_roots,
};

/// Smaller archives are rarely worth a decision.
const MIN_ARCHIVE_BYTES: u64 = 20 * 1000 * 1000;
const MAX_ARCHIVES: usize = 200;

pub(crate) fn report(
    request: &CacheScanRequest,
    cancellation: &CancellationToken,
    on_progress: &(dyn Fn(CacheScanProgress) + Sync),
) -> OldFiles {
    let mut report = OldFiles::default();
    let options = WalkOptions {
        excluded: request.exclusions.iter().cloned().collect(),
        cancellation: cancellation.clone(),
        tolerant: true,
    };
    let roots = scannable_roots(
        &request.workspaces,
        &request.exclusions,
        &mut report.warnings,
    );
    let mut found = BTreeMap::<PathBuf, Found>::new();
    for root in roots {
        let mut summary = ScanAccessSummary::new(&root);
        let walked = visit_dirs(&root, &options, &mut summary, |directory, _| {
            if let Ok(metadata) = fs::symlink_metadata(directory.join(".git")) {
                add_repository(directory, metadata.is_dir(), &mut found);
            }
            if directory
                .file_name()
                .is_some_and(|name| name == "node_modules")
                || directory.join("CACHEDIR.TAG").is_file()
            {
                return false;
            }
            add_archives(directory, &mut report.archives);
            true
        });
        match walked {
            Ok(()) | Err(DustError::Cancelled) => {}
            Err(error) => report
                .warnings
                .push(format!("{} was not scanned: {error}", root.display())),
        }
        if summary.is_incomplete() {
            report.warnings.push(format!(
                "Some folders in {} could not be read.",
                root.display()
            ));
        }
    }
    found.retain(|path, _| !options.excluded.iter().any(|kept| path.starts_with(kept)));

    let total = found.len();
    let measured = AtomicUsize::new(0);
    report.repositories = found
        .into_par_iter()
        .filter_map(|(path, found)| {
            let reviewed = review(path, found, &options);
            on_progress(CacheScanProgress {
                measured: measured.fetch_add(1, Ordering::Relaxed) + 1,
                total,
                tool: "Git".to_owned(),
            });
            reviewed
        })
        .collect();
    let bytes = |repository: &RepositoryReview| {
        repository
            .footprint
            .as_ref()
            .map(|footprint| footprint.logical_bytes)
    };
    report.repositories.sort_by(|left, right| {
        bytes(right)
            .cmp(&bytes(left))
            .then_with(|| left.path.cmp(&right.path))
    });
    report.archives.sort_by(|left, right| {
        right
            .bytes
            .cmp(&left.bytes)
            .then_with(|| left.path.cmp(&right.path))
    });
    report.archives_omitted = report.archives.len().saturating_sub(MAX_ARCHIVES);
    report.archives.truncate(MAX_ARCHIVES);
    report.cancelled = cancellation.is_cancelled();
    report
}

enum Found {
    Clone,
    Worktree {
        repository: PathBuf,
        lock: Option<String>,
    },
}

/// Adds a repository and every worktree Git has registered for it, also those
/// in other folders. Submodules belong to their repository.
fn add_repository(directory: &Path, has_git_folder: bool, found: &mut BTreeMap<PathBuf, Found>) {
    let Ok(repository) = Repository::open(directory) else {
        if has_git_folder {
            found.entry(directory.to_path_buf()).or_insert(Found::Clone);
        }
        return;
    };
    let main = if repository.is_worktree() {
        let Some(main) = repository
            .commondir()
            .parent()
            .and_then(|main| fs::canonicalize(main).ok())
        else {
            return;
        };
        main
    } else if has_git_folder {
        found.insert(directory.to_path_buf(), Found::Clone);
        directory.to_path_buf()
    } else {
        return;
    };
    let names = repository.worktrees();
    for name in names.iter().flatten().flatten() {
        let Ok(worktree) = repository.find_worktree(name) else {
            continue;
        };
        let path = fs::canonicalize(worktree.path()).unwrap_or(worktree.path().to_path_buf());
        found.entry(path).or_insert_with(|| Found::Worktree {
            repository: main.clone(),
            lock: match worktree.is_locked() {
                Ok(git2::WorktreeLockStatus::Locked(reason)) => Some(reason.unwrap_or_default()),
                _ => None,
            },
        });
    }
}

fn review(path: PathBuf, found: Found, options: &WalkOptions) -> Option<RepositoryReview> {
    if options.cancellation.is_cancelled() {
        return None;
    }
    let repository = Repository::open(&path).ok();
    let branch = repository.as_ref().and_then(|repository| {
        let head = repository.head().ok()?;
        if head.is_branch() {
            head.shorthand().ok().map(str::to_owned)
        } else {
            None
        }
    });
    let last_activity_ms = repository.as_ref().and_then(|repository| {
        let git = repository.path();
        modified_ms(&git.join("logs/HEAD")).or_else(|| modified_ms(&git.join("HEAD")))
    });
    let exists = path.is_dir();
    let footprint = exists.then(|| {
        measure_directory_with(&path, &options.cancellation, &options.excluded).footprint()
    });
    let (worktree_of, concerns, remove) = match found {
        Found::Clone => (None, git::concerns(&path), None),
        Found::Worktree { repository, lock } => {
            let mut concerns = if exists {
                git::worktree_concerns(&path)
            } else {
                vec![
                    "The folder is gone, but Git still lists the worktree. It may be on a disk that is not connected."
                        .to_owned(),
                ]
            };
            if let Some(reason) = &lock {
                concerns.push(if reason.is_empty() {
                    "Git keeps this worktree locked.".to_owned()
                } else {
                    format!("Git keeps this worktree locked: {}", reason.trim())
                });
            }
            let git = format!("git -C {} worktree", quoted(&repository.to_string_lossy()));
            let remove = if exists {
                NativeCommand {
                    command: format!("{git} remove {}", quoted(&path.to_string_lossy())),
                    effect: "Removes the folder and keeps the branch. Git refuses when files are changed or untracked."
                        .to_owned(),
                }
            } else {
                NativeCommand {
                    command: format!("{git} prune --dry-run --verbose"),
                    effect: "Shows which entries Git would forget. Run it without --dry-run to forget them."
                        .to_owned(),
                }
            };
            (Some(repository), concerns, lock.is_none().then_some(remove))
        }
    };
    Some(RepositoryReview {
        path,
        worktree_of,
        branch,
        footprint,
        last_activity_ms,
        concerns,
        remove,
    })
}

fn add_archives(directory: &Path, archives: &mut Vec<LargeArchive>) {
    for entry in fs::read_dir(directory).into_iter().flatten().flatten() {
        let Some(kind) = archive_label(&entry.file_name().to_string_lossy()) else {
            continue;
        };
        // This is the metadata of the entry itself, so links are left out.
        let Ok(metadata) = entry.metadata() else {
            continue;
        };
        if metadata.is_file()
            && metadata.len() >= MIN_ARCHIVE_BYTES
            && !is_cloud_placeholder(&metadata)
        {
            archives.push(LargeArchive {
                path: entry.path(),
                kind,
                bytes: metadata.len(),
                modified_ms: metadata.modified().ok().and_then(super::milliseconds),
            });
        }
    }
}

#[cfg(test)]
mod tests {
    use git2::{Signature, WorktreeLockStatus};

    use super::*;
    use crate::models::ExplorerLabel;

    fn repository(path: &Path) -> Repository {
        fs::create_dir_all(path).unwrap();
        let repository = Repository::init(path).unwrap();
        fs::write(path.join("file"), "x").unwrap();
        {
            let mut index = repository.index().unwrap();
            index.add_path(Path::new("file")).unwrap();
            index.write().unwrap();
            let tree = repository.find_tree(index.write_tree().unwrap()).unwrap();
            let author = Signature::now("Test", "test@example.invalid").unwrap();
            repository
                .commit(Some("HEAD"), &author, &author, "first", &tree, &[])
                .unwrap();
        }
        repository
    }

    fn scan(workspaces: &[&Path], exclusions: &[&Path]) -> OldFiles {
        let owned = |paths: &[&Path]| paths.iter().map(|path| path.to_path_buf()).collect();
        report(
            &CacheScanRequest {
                workspaces: owned(workspaces),
                exclusions: owned(exclusions),
                ..CacheScanRequest::default()
            },
            &CancellationToken::default(),
            &|_| {},
        )
    }

    fn find<'a>(report: &'a OldFiles, path: &Path) -> &'a RepositoryReview {
        report
            .repositories
            .iter()
            .find(|repository| repository.path == path)
            .unwrap()
    }

    #[test]
    fn a_chosen_folder_inside_an_excluded_one_is_not_scanned() {
        let root = tempfile::tempdir().unwrap();
        let root = fs::canonicalize(root.path()).unwrap();
        repository(&root.join("kept/deep/clone"));
        let archive = fs::File::create(root.join("kept/deep/old.dmg")).unwrap();
        archive.set_len(MIN_ARCHIVE_BYTES + 1).unwrap();

        for chosen in ["kept", "kept/deep"] {
            let report = scan(&[&root.join(chosen)], &[&root.join("kept")]);

            assert!(report.repositories.is_empty() && report.archives.is_empty());
            assert!(report.warnings[0].contains("excluded"));
        }
        assert_eq!(scan(&[&root.join("kept")], &[]).archives.len(), 1);
    }

    #[test]
    fn worktrees_are_listed_from_git_with_what_would_be_lost() {
        let root = tempfile::tempdir().unwrap();
        let root = fs::canonicalize(root.path()).unwrap();
        let main = root.join("scope/main repo");
        let repository = repository(&main);
        // Registered worktrees outside the chosen folder are found, too.
        for name in ["clean", "changed", "gone", "locked"] {
            fs::create_dir_all(root.join("elsewhere")).unwrap();
            let worktree = repository
                .worktree(name, &root.join("elsewhere").join(name), None)
                .unwrap();
            if name == "locked" {
                worktree.lock(Some("in use")).unwrap();
                assert!(matches!(
                    worktree.is_locked().unwrap(),
                    WorktreeLockStatus::Locked(_)
                ));
            }
        }
        fs::write(root.join("elsewhere/changed/new"), "x").unwrap();
        fs::remove_dir_all(root.join("elsewhere/gone")).unwrap();

        let report = scan(&[&root.join("scope")], &[]);

        assert_eq!(report.repositories.len(), 5);
        let clone = find(&report, &main);
        assert!(clone.worktree_of.is_none() && clone.remove.is_none());
        assert!(clone.last_activity_ms.is_some());
        assert!(clone.concerns.iter().any(|item| item.contains("no remote")));

        let clean = find(&report, &root.join("elsewhere/clean"));
        assert_eq!(clean.worktree_of.as_deref(), Some(main.as_path()));
        assert_eq!(clean.branch.as_deref(), Some("clean"));
        assert_eq!(clean.concerns.len(), 1, "{:?}", clean.concerns);
        let command = &clean.remove.as_ref().unwrap().command;
        assert!(command.starts_with("git -C '") && command.contains("worktree remove"));
        assert!(!command.contains("--force"));

        let changed = find(&report, &root.join("elsewhere/changed"));
        assert!(changed.concerns[0].contains("not in Git at all"));
        let gone = find(&report, &root.join("elsewhere/gone"));
        assert!(gone.footprint.is_none());
        assert!(gone.remove.as_ref().unwrap().command.contains("--dry-run"));
        let locked = find(&report, &root.join("elsewhere/locked"));
        assert!(locked.remove.is_none());
        assert!(locked.concerns.iter().any(|item| item.contains("in use")));
    }

    #[test]
    fn a_detached_worktree_reports_commits_without_a_branch() {
        let root = tempfile::tempdir().unwrap();
        let root = fs::canonicalize(root.path()).unwrap();
        let repository = repository(&root.join("main"));
        repository
            .worktree("side", &root.join("side"), None)
            .unwrap();
        let side = Repository::open(root.join("side")).unwrap();
        let head = side.head().unwrap().peel_to_commit().unwrap();
        side.set_head_detached(head.id()).unwrap();
        let concern = "on no branch";
        let concerns = || {
            find(&scan(&[&root], &[]), &root.join("side"))
                .concerns
                .join(" ")
        };
        assert!(!concerns().contains(concern));

        let author = Signature::now("Test", "test@example.invalid").unwrap();
        side.commit(
            Some("HEAD"),
            &author,
            &author,
            "second",
            &head.tree().unwrap(),
            &[&head],
        )
        .unwrap();
        assert!(concerns().contains("1 commit is on no branch"));
    }

    #[test]
    fn archives_are_large_files_outside_generated_folders() {
        let root = tempfile::tempdir().unwrap();
        let root = fs::canonicalize(root.path()).unwrap();
        let big = |path: &str, bytes: u64| {
            let path = root.join(path);
            fs::create_dir_all(path.parent().unwrap()).unwrap();
            fs::File::create(&path).unwrap().set_len(bytes).unwrap();
        };
        big("old.dmg", MIN_ARCHIVE_BYTES + 1);
        big("sub/backup.tar.gz", MIN_ARCHIVE_BYTES);
        big("small.zip", 100);
        big("video.mov", MIN_ARCHIVE_BYTES);
        big("node_modules/x/prebuilt.zip", MIN_ARCHIVE_BYTES);
        big("kept/private.zip", MIN_ARCHIVE_BYTES);

        // A nested root is not walked twice.
        let report = scan(&[&root, &root.join("sub")], &[&root.join("kept")]);
        let archives: Vec<_> = report
            .archives
            .iter()
            .map(|archive| (archive.path.clone(), archive.kind))
            .collect();
        assert_eq!(
            archives,
            [
                (root.join("old.dmg"), ExplorerLabel::Installer),
                (root.join("sub/backup.tar.gz"), ExplorerLabel::Archive)
            ]
        );
        assert!(report.warnings.is_empty());

        let missing = scan(&[&root.join("missing")], &[]);
        assert_eq!(missing.warnings.len(), 1);
    }
}
