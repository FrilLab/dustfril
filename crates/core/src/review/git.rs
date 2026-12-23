//! Git's view of a path that a scanner classified as generated.

use std::path::Path;

use git2::Repository;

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

#[cfg(test)]
mod tests {
    use std::fs;

    use super::*;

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
