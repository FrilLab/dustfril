//! Git's view of a path that a scanner classified as generated.

use std::path::Path;

use git2::Repository;

const MAX_COUNTED_COMMITS: usize = 1000;
const IGNORED: &str =
    "Files that Git ignores, such as local settings, have no copy in the repository.";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum GitView {
    /// No repository contains the path.
    NoRepository,
    /// Every rule that applies says the path is generated.
    Ignored,
    /// In a repository, but neither ignored nor committed.
    Untracked,
    /// The repository has committed files in the path.
    Tracked,
    Unknown,
}

pub(crate) fn view(path: &Path) -> GitView {
    let Some(parent) = path.parent() else {
        return GitView::Unknown;
    };
    let repository = match Repository::discover(parent) {
        Ok(repository) => repository,
        Err(error) if error.code() == git2::ErrorCode::NotFound => return GitView::NoRepository,
        Err(_) => return GitView::Unknown,
    };
    let Some(root) = repository
        .workdir()
        .and_then(|root| std::fs::canonicalize(root).ok())
    else {
        return GitView::Unknown;
    };
    let Some(relative) = std::fs::canonicalize(path)
        .ok()
        .and_then(|path| path.strip_prefix(&root).map(Path::to_path_buf).ok())
    else {
        return GitView::Unknown;
    };
    let Ok(index) = repository.index() else {
        return GitView::Unknown;
    };
    // The trailing separator keeps `target` from matching `target-notes`.
    let mut prefix = relative.to_string_lossy().replace('\\', "/");
    if index.get_path(&relative, 0).is_some() {
        return GitView::Tracked;
    }
    prefix.push('/');
    if index.find_prefix(prefix.as_str()).is_ok() {
        return GitView::Tracked;
    }
    match repository.is_path_ignored(&relative) {
        Ok(true) => GitView::Ignored,
        Ok(false) => GitView::Untracked,
        Err(_) => GitView::Unknown,
    }
}

/// What Git says would be lost if the project at `path` were removed. A clean
/// repository is not a backup, so the result is never empty.
pub(crate) fn concerns(path: &Path) -> Vec<String> {
    let mut repository = match Repository::discover(path) {
        Ok(repository) => repository,
        Err(error) if error.code() == git2::ErrorCode::NotFound => {
            return vec![
                "The project is not in a Git repository. DustFril does not know whether another copy exists."
                    .to_owned(),
            ];
        }
        Err(_) => return vec!["The Git status could not be read.".to_owned()],
    };
    inspect(&mut repository, path).map_or_else(
        |_| vec!["The Git status could not be read completely.".to_owned()],
        |mut concerns| {
            concerns.push(IGNORED.to_owned());
            concerns
        },
    )
}

/// What Git says would be lost if a linked worktree were removed. Its branch
/// and stashes stay in the repository it belongs to.
pub(crate) fn worktree_concerns(path: &Path) -> Vec<String> {
    let inspect = || -> Result<Vec<String>, git2::Error> {
        let repository = Repository::open(path)?;
        let mut options = git2::StatusOptions::new();
        options
            .include_untracked(true)
            .exclude_submodules(true)
            // Looking at a repository must not write to it.
            .update_index(false);
        let mut concerns = uncommitted(&repository, &mut options)?;
        if repository.head_detached()? {
            let mut commits = repository.revwalk()?;
            commits.push_head()?;
            for references in ["refs/heads/*", "refs/remotes/*", "refs/tags/*"] {
                commits.hide_glob(references)?;
            }
            let count = commits.take(MAX_COUNTED_COMMITS).count();
            if count > 0 {
                concerns.push(format!(
                    "{} on no branch and would be hard to find again.",
                    plural(count, "commit is", "commits are")
                ));
            }
        }
        Ok(concerns)
    };
    let mut concerns =
        inspect().unwrap_or_else(|_| vec!["The Git status could not be read.".to_owned()]);
    concerns.push(IGNORED.to_owned());
    concerns
}

fn plural(count: usize, one: &str, many: &str) -> String {
    format!("{count} {}", if count == 1 { one } else { many })
}

fn uncommitted(
    repository: &Repository,
    options: &mut git2::StatusOptions,
) -> Result<Vec<String>, git2::Error> {
    let mut concerns = Vec::new();
    let (mut untracked, mut changed) = (0, 0);
    for entry in repository.statuses(Some(options))?.iter() {
        if entry.status() == git2::Status::WT_NEW {
            untracked += 1;
        } else {
            changed += 1;
        }
    }
    if changed > 0 {
        concerns.push(format!(
            "{} not committed.",
            plural(changed, "changed file is", "changed files are")
        ));
    }
    if untracked > 0 {
        concerns.push(format!(
            "{} not in Git at all.",
            plural(untracked, "file or folder is", "files or folders are")
        ));
    }
    Ok(concerns)
}

fn inspect(repository: &mut Repository, path: &Path) -> Result<Vec<String>, git2::Error> {
    let mut concerns = Vec::new();
    let root = repository
        .workdir()
        .and_then(|root| std::fs::canonicalize(root).ok());
    let relative = std::fs::canonicalize(path).ok().and_then(|path| {
        root.as_ref()
            .and_then(|root| path.strip_prefix(root).ok().map(Path::to_path_buf))
    });
    let is_root = relative
        .as_ref()
        .is_none_or(|relative| relative.as_os_str().is_empty());

    let mut options = git2::StatusOptions::new();
    options
        .include_untracked(true)
        .include_ignored(false)
        .exclude_submodules(true)
        // Looking at a repository must not write to it.
        .update_index(false);
    if let Some(relative) = relative.filter(|_| !is_root) {
        options.disable_pathspec_match(true).pathspec(relative)?;
        if let Some(root) = &root {
            concerns.push(format!(
                "The folder is part of the Git repository {}.",
                root.display()
            ));
        }
    }
    concerns.extend(uncommitted(repository, &mut options)?);
    if !is_root {
        return Ok(concerns);
    }

    if repository.remotes()?.is_empty() {
        concerns
            .push("The repository has no remote, so its history may exist only here.".to_owned());
    } else {
        let mut commits = repository.revwalk()?;
        commits.push_glob("refs/heads/*")?;
        // A detached or unborn HEAD is not an error here.
        let _ = commits.push_head();
        commits.hide_glob("refs/remotes/*")?;
        let unpushed = commits.take(MAX_COUNTED_COMMITS).count();
        if unpushed > 0 {
            concerns.push(format!(
                "{}{} on no known remote branch.",
                if unpushed == MAX_COUNTED_COMMITS {
                    "At least "
                } else {
                    ""
                },
                plural(unpushed, "commit is", "commits are")
            ));
        }
    }
    let mut stashes = 0;
    repository.stash_foreach(|_, _, _| {
        stashes += 1;
        true
    })?;
    if stashes > 0 {
        concerns.push(format!(
            "The repository holds {}.",
            plural(stashes, "stash", "stashes")
        ));
    }
    let worktrees = repository.worktrees()?.len();
    if worktrees > 0 {
        concerns.push(format!(
            "{} on this repository and would stop working.",
            plural(
                worktrees,
                "linked worktree depends",
                "linked worktrees depend"
            )
        ));
    }
    Ok(concerns)
}

#[cfg(test)]
mod tests {
    use std::fs;

    use super::*;

    #[test]
    fn lists_what_removing_a_project_would_lose() {
        let root = tempfile::tempdir().unwrap();
        let has = |text: &str| concerns(root.path()).iter().any(|item| item.contains(text));
        assert!(has("not in a Git repository"));

        let mut repository = Repository::init(root.path()).unwrap();
        fs::write(root.path().join("notes.txt"), b"x").unwrap();
        assert!(has("1 file or folder is not in Git at all"));
        assert!(has("no remote"));

        let author = git2::Signature::now("Test", "test@example.invalid").unwrap();
        {
            let mut index = repository.index().unwrap();
            index.add_path(Path::new("notes.txt")).unwrap();
            index.write().unwrap();
            let tree = repository.find_tree(index.write_tree().unwrap()).unwrap();
            repository
                .commit(Some("HEAD"), &author, &author, "first", &tree, &[])
                .unwrap();
        }
        repository
            .remote("origin", "https://example.invalid/x.git")
            .unwrap();
        assert!(has("1 commit is on no known remote branch"));
        assert!(!has("not in Git at all"));

        fs::write(root.path().join("notes.txt"), b"changed").unwrap();
        assert!(has("1 changed file is not committed"));
        repository.stash_save(&author, "later", None).unwrap();
        assert!(has("holds 1 stash"));

        let head = repository.head().unwrap().target().unwrap();
        repository
            .reference("refs/remotes/origin/main", head, true, "test")
            .unwrap();
        assert!(!has("no known remote branch"));
        assert!(has("Files that Git ignores"));
    }

    #[test]
    fn looking_at_a_repository_does_not_write_to_it() {
        let root = tempfile::tempdir().unwrap();
        let notes = root.path().join("notes.txt");
        fs::write(&notes, b"x").unwrap();
        let repository = Repository::init(root.path()).unwrap();
        let mut index = repository.index().unwrap();
        index.add_path(Path::new("notes.txt")).unwrap();
        index.write().unwrap();
        // The same content with another time makes the index entry stale.
        fs::File::options()
            .write(true)
            .open(&notes)
            .unwrap()
            .set_modified(std::time::UNIX_EPOCH + std::time::Duration::from_secs(1_000_000_000))
            .unwrap();
        let index = root.path().join(".git/index");
        let before = fs::read(&index).unwrap();

        concerns(root.path());
        assert_eq!(fs::read(&index).unwrap(), before);
        worktree_concerns(root.path());
        assert_eq!(fs::read(&index).unwrap(), before);
    }

    #[test]
    fn distinguishes_committed_ignored_and_untracked_output() {
        let root = tempfile::tempdir().unwrap();
        let build = root.path().join("build");
        let target = root.path().join("target");
        for directory in [&build, &target, &root.path().join("target-notes")] {
            fs::create_dir(directory).unwrap();
            fs::write(directory.join("file"), b"x").unwrap();
        }
        assert_eq!(view(&target), GitView::NoRepository);

        let repository = Repository::init(root.path()).unwrap();
        let mut index = repository.index().unwrap();
        index.add_path(Path::new("build/file")).unwrap();
        index.add_path(Path::new("target-notes/file")).unwrap();
        index.write().unwrap();
        assert_eq!(view(&build), GitView::Tracked);
        assert_eq!(view(&target), GitView::Untracked);

        fs::write(root.path().join(".gitignore"), "/target\n").unwrap();
        assert_eq!(view(&target), GitView::Ignored);
    }
}
