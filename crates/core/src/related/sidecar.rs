//! Ordinary files and the companion files that name them.

use std::{
    ffi::OsString,
    fs::File,
    io::{Read, Seek, SeekFrom},
    path::{Path, PathBuf},
    sync::Arc,
};

use super::{Resolved, changed, exists, file_name, primary};
use crate::{
    models::{CandidateCategory, Evidence, EvidenceKind, TargetKind},
    operation::CancellationToken,
    review::CandidateDraft,
};

/// A source map reference is the last line of the generated file.
const REFERENCE_BYTES: u64 = 4096;

type Rule = (fn(&Path) -> Option<PathBuf>, &'static str, &'static str);

const RULES: &[Rule] = &[
    (
        source_map,
        "The file names this source map in its last line",
        "Debuggers show the generated code instead of the original source.",
    ),
    (
        debug_symbols,
        "The bundle holds debug symbols for a binary with this exact name",
        "Crash reports and debuggers lose function names until the next build.",
    ),
];

pub(super) fn resolve(path: &Path, cancellation: &CancellationToken) -> Resolved {
    let mut drafts = vec![primary(
        path,
        "Removes this file. DustFril does not know whether another copy exists.",
        cancellation,
    )];
    for (find, evidence, impact) in RULES {
        let Some(companion) = find(path).filter(|companion| exists(companion)) else {
            continue;
        };
        let (file, find) = (path.to_path_buf(), *find);
        drafts.push(CandidateDraft {
            provider: "companionFiles",
            category: CandidateCategory::GeneratedArtifact,
            owner: file_name(path),
            evidence: vec![Evidence::new(
                EvidenceKind::SupportedSidecarConvention,
                *evidence,
            )],
            ownership: Arc::new(move |companion| {
                (find(&file).as_deref() == Some(companion))
                    .then_some(())
                    .ok_or_else(|| changed("the file no longer names it as its companion"))
            }),
            ..primary(&companion, impact, cancellation)
        });
    }

    Resolved {
        kind: TargetKind::OrdinaryFile,
        detail: "Only source maps and debug symbols that name this exact file are looked for."
            .to_owned(),
        drafts,
        ..Resolved::default()
    }
}

/// `app.js` whose last line is `//# sourceMappingURL=app.js.map`.
fn source_map(path: &Path) -> Option<PathBuf> {
    if !["js", "mjs", "cjs", "css"].contains(&path.extension()?.to_str()?) {
        return None;
    }
    let map = with_suffix(path, ".map");
    let mut file = File::open(path).ok()?;
    let length = file.metadata().ok()?.len();
    file.seek(SeekFrom::Start(length.saturating_sub(REFERENCE_BYTES)))
        .ok()?;
    let mut tail = Vec::new();
    file.take(REFERENCE_BYTES).read_to_end(&mut tail).ok()?;
    let tail = String::from_utf8_lossy(&tail);
    let reference = tail.lines().rev().find(|line| !line.trim().is_empty())?;
    let (_, name) = reference.split_once("sourceMappingURL=")?;
    let name = name.trim_end_matches("*/").trim();
    (name.trim_start_matches("./") == map.file_name()?.to_str()?).then_some(map)
}

/// `tool.dSYM` that contains symbols for exactly `tool`.
fn debug_symbols(path: &Path) -> Option<PathBuf> {
    let bundle = with_suffix(path, ".dSYM");
    bundle
        .join("Contents/Resources/DWARF")
        .join(path.file_name()?)
        .is_file()
        .then_some(bundle)
}

fn with_suffix(path: &Path, suffix: &str) -> PathBuf {
    let mut name = OsString::from(path);
    name.push(suffix);
    PathBuf::from(name)
}
