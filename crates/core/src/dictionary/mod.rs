//! Offline explanations of items whose names say little.
//!
//! An entry describes a program. It never decides whether an item can be
//! removed. Each entry names the page that confirms it and when that was read.

use std::{path::Path, sync::LazyLock};

use serde::Deserialize;

use crate::models::Explanation;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Entry {
    #[serde(flatten)]
    explanation: Explanation,
    /// Beginnings of bundle and package identifiers.
    identifiers: Vec<String>,
    /// Exact names of files and folders. Another product may use them too.
    names: Vec<String>,
    /// Ends of paths that only this program uses.
    folders: Vec<String>,
}

static ENTRIES: LazyLock<Vec<Entry>> = LazyLock::new(|| {
    serde_json::from_str(include_str!("entries.json")).expect("the dictionary is checked by tests")
});

/// The pages that confirm the entries.
pub(crate) fn sources() -> impl Iterator<Item = url::Url> {
    ENTRIES
        .iter()
        .filter_map(|entry| url::Url::parse(&entry.explanation.source).ok())
}

/// Entries that fit an item. `identifiers` are known to belong to it, and
/// `inside` are the names directly in it. Upper and lower case are the same.
pub(crate) fn explain(path: &Path, identifiers: &[String], inside: &[String]) -> Vec<Explanation> {
    let name = path
        .file_name()
        .unwrap_or_default()
        .to_string_lossy()
        .to_lowercase();
    // `com.example.app.plist` and `Example.app` are known without their ending.
    let stem = name
        .rsplit_once('.')
        .map_or(name.as_str(), |(stem, _)| stem);
    let location = path.to_string_lossy().to_lowercase();
    ENTRIES
        .iter()
        .filter_map(|entry| {
            let identified = entry.identifiers.iter().any(|known| {
                let known = known.to_lowercase();
                name.starts_with(&known)
                    || identifiers
                        .iter()
                        .any(|identifier| identifier.to_lowercase().starts_with(&known))
            }) || entry.folders.iter().any(|folder| {
                let folder = format!("/{}", folder.to_lowercase());
                location.ends_with(&folder)
                    || inside.iter().any(|child| {
                        format!("{location}/{}", child.to_lowercase()).ends_with(&folder)
                    })
            });
            let named = || {
                entry.names.iter().any(|known| {
                    let known = known.to_lowercase();
                    name == known
                        || stem == known
                        || inside.iter().any(|child| child.to_lowercase() == known)
                })
            };
            (identified || named()).then(|| Explanation {
                name_only: !identified,
                ..entry.explanation.clone()
            })
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn names(path: &str, identifiers: &[&str], inside: &[&str]) -> Vec<(String, bool)> {
        let owned = |texts: &[&str]| {
            texts
                .iter()
                .map(|text| (*text).to_owned())
                .collect::<Vec<_>>()
        };
        explain(Path::new(path), &owned(identifiers), &owned(inside))
            .into_iter()
            .map(|explanation| (explanation.name, explanation.name_only))
            .collect()
    }

    #[test]
    fn every_entry_is_complete_and_names_its_source() {
        for entry in ENTRIES.iter() {
            let explanation = &entry.explanation;
            for text in [
                &explanation.name,
                &explanation.maker,
                &explanation.what,
                &explanation.used_for,
                &explanation.after_removal,
                &explanation.how_to_remove,
            ] {
                assert!(!text.trim().is_empty(), "{}", explanation.name);
            }
            assert!(explanation.source.starts_with("https://"));
            assert!(
                chrono::NaiveDate::parse_from_str(&explanation.checked, "%Y-%m-%d").is_ok(),
                "{}",
                explanation.name
            );
            assert!(
                entry.identifiers.len() + entry.names.len() + entry.folders.len() > 0,
                "{}",
                explanation.name
            );
        }
    }

    #[test]
    fn an_identifier_is_certain_and_a_name_is_not() {
        let folder = "/Library/Application Support/raonsecure";
        for (found, expected) in [
            (
                names("/Library/LaunchAgents/com.wizvera.veraport.plist", &[], &[]),
                vec![("Veraport".to_owned(), false)],
            ),
            (
                names(folder, &["com.raonsecure.pkg.nxkey"], &["TouchEn nxKey"]),
                vec![("TouchEn nxKey".to_owned(), false)],
            ),
            (
                names(folder, &[], &["touchen nxkey"]),
                vec![("TouchEn nxKey".to_owned(), true)],
            ),
            (
                names("/Applications/Delfino.app", &[], &[]),
                vec![("Delfino".to_owned(), true)],
            ),
        ] {
            assert_eq!(found, expected);
        }
    }

    #[test]
    fn similar_names_are_not_explained() {
        for path in [
            "/Library/Application Support/raonsecure",
            "/Library/Application Support/Delfino Tools",
            "/Library/Application Support/Chrome",
            "/work/Google/Chrome",
            "/Library/Application Support/Coder",
            "/work/Code",
            "/Library/Application Support/Microsoft",
            "/Library/Application Support/Something",
        ] {
            assert_eq!(names(path, &[], &[]), [], "{path}");
        }
    }

    #[test]
    fn a_browser_profile_is_found_by_its_place() {
        let library = "/Users/someone/Library/Application Support";
        let chrome = [("Google Chrome profile".to_owned(), false)];
        assert_eq!(names(&format!("{library}/Google/Chrome"), &[], &[]), chrome);
        assert_eq!(
            names(&format!("{library}/Google"), &[], &["Chrome"]),
            chrome
        );
    }
}
