//! Looks for a name or a text in everything below one folder.
//!
//! What a project can create again and Git's own data are listed but not looked
//! into, like in the search tools that developers use. Files that are only in
//! the cloud stay there, because reading one would download it.

use std::{
    fs,
    path::{Path, PathBuf},
    sync::{
        Mutex, PoisonError,
        atomic::{AtomicBool, AtomicU64, Ordering},
    },
};

use rayon::prelude::*;

use super::{device, entry};
use crate::{
    error::{DustError, DustResult},
    models::{
        ExplorerLabel, FolderEntry, FolderEntryKind, FolderMatch, FolderSearch, FolderSearchQuery,
        FolderSearchTarget, MatchedLine, UnmeasuredReason, path_contains,
    },
    operation::CancellationToken,
};

const MAX_MATCHES: usize = 500;
/// Larger files are data rather than text that someone wrote.
const MAX_FILE_BYTES: u64 = 10 * 1000 * 1000;
/// A file with a zero byte in its beginning is not text.
const PROBE_BYTES: usize = 8 * 1024;
const EXCERPT_CHARS: usize = 160;
const EXCERPT_BEFORE: usize = 40;

pub(crate) fn search(
    folder: &Path,
    query: &FolderSearchQuery,
    exclusions: &[PathBuf],
    cancellation: &CancellationToken,
) -> DustResult<FolderSearch> {
    let metadata =
        fs::symlink_metadata(folder).map_err(|_| DustError::InvalidPath(folder.to_path_buf()))?;
    if !metadata.is_dir() {
        return Err(DustError::InvalidPath(folder.to_path_buf()));
    }
    // Fail clearly when the chosen folder itself cannot be read.
    fs::read_dir(folder)?;
    let folder = fs::canonicalize(folder)?;
    let walk = Walk {
        texts: query
            .texts
            .iter()
            .map(|text| text.trim().to_lowercase())
            .filter(|text| !text.is_empty())
            .collect(),
        target: query.target,
        device: device(&metadata),
        exclusions,
        cancellation,
        matches: Mutex::default(),
        limited: AtomicBool::new(false),
        unreadable: AtomicU64::new(0),
        large: AtomicU64::new(0),
        in_cloud: AtomicU64::new(0),
        left_out: AtomicU64::new(0),
    };
    if exclusions
        .iter()
        .any(|excluded| path_contains(excluded, &folder))
    {
        count(&walk.left_out);
    } else if !walk.texts.is_empty() {
        walk.folder(&folder);
    }
    let mut matches = walk
        .matches
        .into_inner()
        .unwrap_or_else(PoisonError::into_inner);
    matches.sort_by(|left, right| left.entry.path.cmp(&right.entry.path));
    Ok(FolderSearch {
        path: folder,
        matches,
        limited: walk.limited.into_inner(),
        unreadable: walk.unreadable.into_inner(),
        large: walk.large.into_inner(),
        in_cloud: walk.in_cloud.into_inner(),
        left_out: walk.left_out.into_inner(),
        cancelled: cancellation.is_cancelled(),
    })
}

struct Walk<'a> {
    /// Lowercase spellings, of which one has to match.
    texts: Vec<String>,
    target: FolderSearchTarget,
    device: Option<u64>,
    exclusions: &'a [PathBuf],
    cancellation: &'a CancellationToken,
    matches: Mutex<Vec<FolderMatch>>,
    limited: AtomicBool,
    unreadable: AtomicU64,
    large: AtomicU64,
    in_cloud: AtomicU64,
    left_out: AtomicU64,
}

impl Walk<'_> {
    fn folder(&self, folder: &Path) {
        if self.is_done() {
            return;
        }
        let Ok(children) = fs::read_dir(folder) else {
            count(&self.unreadable);
            return;
        };
        let children: Vec<_> = children.collect();
        children.into_par_iter().for_each(|child| {
            if self.is_done() {
                return;
            }
            let Ok(child) = child else {
                count(&self.unreadable);
                return;
            };
            let by_name = self.target == FolderSearchTarget::Names
                && self.matches(&child.file_name().to_string_lossy());
            // Most names do not match, and asking for metadata takes time.
            if self.target == FolderSearchTarget::Names
                && !by_name
                && child.file_type().is_ok_and(|kind| !kind.is_dir())
            {
                return;
            }
            // `DirEntry::metadata` does not follow links.
            let Ok(metadata) = child.metadata() else {
                count(&self.unreadable);
                return;
            };
            let entry = entry(child.path(), &metadata, self.device, self.exclusions);
            match entry.kind {
                FolderEntryKind::Directory => self.child_folder(entry, by_name),
                FolderEntryKind::File if self.target == FolderSearchTarget::Contents => {
                    self.file(entry);
                }
                _ if by_name => self.add(entry, None),
                _ => {}
            }
        });
    }

    fn child_folder(&self, entry: FolderEntry, by_name: bool) {
        let path = entry.path.clone();
        let generated = matches!(
            entry.label,
            Some(ExplorerLabel::ProjectArtifact | ExplorerLabel::GitData)
        );
        let unmeasured = entry.unmeasured;
        if by_name {
            self.add(entry, None);
        }
        match unmeasured {
            None if !generated => self.folder(&path),
            None => {}
            Some(UnmeasuredReason::InCloud) => count(&self.in_cloud),
            Some(_) => count(&self.left_out),
        }
    }

    fn file(&self, entry: FolderEntry) {
        if entry.unmeasured == Some(UnmeasuredReason::InCloud) {
            count(&self.in_cloud);
            return;
        }
        if entry.size_bytes.is_some_and(|size| size > MAX_FILE_BYTES) {
            count(&self.large);
            return;
        }
        let Ok(bytes) = fs::read(&entry.path) else {
            count(&self.unreadable);
            return;
        };
        if bytes[..bytes.len().min(PROBE_BYTES)].contains(&0) {
            return;
        }
        let text = String::from_utf8_lossy(&bytes);
        if !self.matches(&text) {
            return;
        }
        let mut lines = text
            .lines()
            .enumerate()
            .filter(|(_, line)| self.matches(line));
        // A text that spans lines cannot be typed, so one of them matches.
        if let Some((index, line)) = lines.next() {
            let line = MatchedLine {
                number: index as u64 + 1,
                text: self.excerpt(line),
                count: lines.count() as u64 + 1,
            };
            self.add(entry, Some(line));
        }
    }

    fn matches(&self, text: &str) -> bool {
        let text = text.to_lowercase();
        self.texts.iter().any(|wanted| text.contains(wanted))
    }

    /// The part of a line around the match. Generated files have very long ones.
    fn excerpt(&self, line: &str) -> String {
        let line = line.trim();
        let lower = line.to_lowercase();
        let at = self
            .texts
            .iter()
            .filter_map(|wanted| lower.find(wanted.as_str()))
            .min()
            .map_or(0, |byte| lower[..byte].chars().count());
        let start = if line.chars().count() <= EXCERPT_CHARS {
            0
        } else {
            at.saturating_sub(EXCERPT_BEFORE)
        };
        let mut rest = line.chars().skip(start);
        let mut excerpt: String = rest.by_ref().take(EXCERPT_CHARS).collect();
        if start > 0 {
            excerpt.insert(0, '…');
        }
        if rest.next().is_some() {
            excerpt.push('…');
        }
        excerpt
    }

    fn add(&self, entry: FolderEntry, line: Option<MatchedLine>) {
        let mut matches = self.matches.lock().unwrap_or_else(PoisonError::into_inner);
        if matches.len() < MAX_MATCHES {
            matches.push(FolderMatch { entry, line });
        } else {
            self.limited.store(true, Ordering::Relaxed);
        }
    }

    fn is_done(&self) -> bool {
        self.cancellation.is_cancelled() || self.limited.load(Ordering::Relaxed)
    }
}

fn count(counter: &AtomicU64) {
    counter.fetch_add(1, Ordering::Relaxed);
}

#[cfg(test)]
mod tests {
    use tempfile::TempDir;

    use super::*;

    fn fixture(files: &[(&str, &str)]) -> (TempDir, PathBuf) {
        let temp = TempDir::new().unwrap();
        let root = fs::canonicalize(temp.path()).unwrap();
        for (relative, content) in files {
            let path = root.join(relative);
            fs::create_dir_all(path.parent().unwrap()).unwrap();
            fs::write(path, content).unwrap();
        }
        (temp, root)
    }

    fn run(root: &Path, target: FolderSearchTarget, text: &str) -> FolderSearch {
        let query = FolderSearchQuery {
            target,
            texts: vec![text.to_owned()],
        };
        search(root, &query, &[], &CancellationToken::default()).unwrap()
    }

    fn found(result: &FolderSearch) -> Vec<String> {
        result
            .matches
            .iter()
            .map(|found| {
                let relative = found.entry.path.strip_prefix(&result.path).unwrap();
                relative.to_string_lossy().replace('\\', "/")
            })
            .collect()
    }

    #[test]
    fn names_are_found_at_any_depth_without_looking_into_generated_folders() {
        let (_temp, root) = fixture(&[
            ("package.json", "{}"),
            ("src/deep/Config.ts", ""),
            ("config/readme.md", ""),
            ("node_modules/config/index.js", ""),
            (".git/config", ""),
        ]);

        let result = run(&root, FolderSearchTarget::Names, " config ");

        assert_eq!(found(&result), ["config", "src/deep/Config.ts"]);
        assert!(result.matches.iter().all(|found| found.line.is_none()));
        // The generated folder itself is a name like any other.
        assert_eq!(
            found(&run(&root, FolderSearchTarget::Names, "node_mod")),
            ["node_modules"]
        );
    }

    #[test]
    fn contents_name_the_first_line_and_how_many_match() {
        let (_temp, root) = fixture(&[
            ("a.rs", "fn main() {\n    Hello();\n}\n// hello again\n"),
            ("b.txt", "nothing"),
            ("hello.txt", "only the name matches"),
            ("image.bin", "\0hello"),
        ]);

        let result = run(&root, FolderSearchTarget::Contents, "HELLO");

        assert_eq!(found(&result), ["a.rs"]);
        assert_eq!(
            result.matches[0].line,
            Some(MatchedLine {
                number: 2,
                text: "Hello();".to_owned(),
                count: 2,
            })
        );
    }

    #[test]
    fn a_long_line_is_cut_around_the_match() {
        let long = format!("{}needle{}", "가".repeat(900), "b".repeat(900));
        let (_temp, root) = fixture(&[("min.js", &long)]);

        let result = run(&root, FolderSearchTarget::Contents, "needle");

        let text = &result.matches[0].line.as_ref().unwrap().text;
        assert!(text.contains("needle") && text.starts_with('…') && text.ends_with('…'));
        assert_eq!(text.chars().count(), EXCERPT_CHARS + 2);
    }

    #[test]
    fn any_spelling_matches_and_an_empty_text_finds_nothing() {
        let (_temp, root) = fixture(&[("보고서.txt", "")]);
        let query = |texts: &[&str]| FolderSearchQuery {
            target: FolderSearchTarget::Names,
            texts: texts.iter().map(|text| (*text).to_owned()).collect(),
        };
        let count = |query| {
            search(&root, &query, &[], &CancellationToken::default())
                .unwrap()
                .matches
                .len()
        };

        assert_eq!(count(query(&["없음", "보고"])), 1);
        assert_eq!(count(query(&["  "])), 0);
        assert_eq!(count(query(&[])), 0);
    }

    #[test]
    fn what_was_not_read_is_counted() {
        let (_temp, root) = fixture(&[("private/a.txt", "needle"), ("b.txt", "needle")]);
        fs::File::create(root.join("large.log"))
            .unwrap()
            .set_len(MAX_FILE_BYTES + 1)
            .unwrap();
        let query = FolderSearchQuery {
            target: FolderSearchTarget::Contents,
            texts: vec!["needle".to_owned()],
        };

        let result = search(
            &root,
            &query,
            &[root.join("private")],
            &CancellationToken::default(),
        )
        .unwrap();

        assert_eq!(found(&result), ["b.txt"]);
        assert_eq!((result.large, result.left_out), (1, 1));
    }

    #[test]
    fn an_excluded_folder_is_not_searched_when_it_is_the_open_one() {
        let (_temp, root) = fixture(&[("private/a.txt", "needle"), ("private/in/b.txt", "needle")]);
        let exclusions = [root.join("private")];

        for folder in ["private", "private/in"] {
            for target in [FolderSearchTarget::Contents, FolderSearchTarget::Names] {
                let query = FolderSearchQuery {
                    target,
                    texts: vec!["needle".to_owned(), "txt".to_owned()],
                };
                let folder = root.join(folder);
                let result =
                    search(&folder, &query, &exclusions, &CancellationToken::default()).unwrap();
                assert!(result.matches.is_empty());
                assert_eq!(result.left_out, 1);
            }
        }
    }

    #[cfg(unix)]
    #[test]
    fn links_are_not_followed() {
        let (_temp, root) = fixture(&[("real/a.txt", "needle")]);
        std::os::unix::fs::symlink(root.join("real"), root.join("link")).unwrap();
        std::os::unix::fs::symlink(root.join("real/a.txt"), root.join("link.txt")).unwrap();

        assert_eq!(
            found(&run(&root, FolderSearchTarget::Contents, "needle")),
            ["real/a.txt"]
        );
        assert_eq!(
            found(&run(&root, FolderSearchTarget::Names, "link")),
            ["link", "link.txt"]
        );
    }

    #[test]
    fn a_full_list_and_a_stopped_search_say_so() {
        let (_temp, root) = fixture(&[]);
        for index in 0..=MAX_MATCHES {
            fs::write(root.join(format!("note-{index}")), "").unwrap();
        }

        let full = run(&root, FolderSearchTarget::Names, "note");
        assert_eq!((full.matches.len(), full.limited), (MAX_MATCHES, true));

        let cancellation = CancellationToken::default();
        cancellation.cancel();
        let query = FolderSearchQuery {
            target: FolderSearchTarget::Names,
            texts: vec!["note".to_owned()],
        };
        let stopped = search(&root, &query, &[], &cancellation).unwrap();
        assert!(stopped.cancelled && stopped.matches.is_empty());
    }

    #[test]
    fn only_a_real_folder_can_be_searched() {
        let (_temp, root) = fixture(&[("file", "")]);
        let query = FolderSearchQuery {
            target: FolderSearchTarget::Names,
            texts: vec!["file".to_owned()],
        };

        for path in ["missing", "file"] {
            assert!(search(&root.join(path), &query, &[], &CancellationToken::default()).is_err());
        }
    }
}
