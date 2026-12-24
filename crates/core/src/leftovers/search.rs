//! Words for looking an item up on the web. DustFril itself never sends them.
//! The app shows them first, and the user can change them.

use std::path::Path;

use super::Leftover;

/// A user name this short appears in ordinary words, so only whole words count.
const SHORT: usize = 3;

/// The product and its maker, or `None` when the name may tell something about
/// the user or says nothing. A path is never part of it.
pub(super) fn words(item: &Leftover, home: &Path) -> Option<String> {
    let user = home.file_name()?.to_string_lossy().to_lowercase();
    let product = item.identifier.as_deref().unwrap_or(&item.name);
    if !is_public(product, &user) {
        return None;
    }
    let maker = item.maker.as_deref().filter(|maker| {
        is_public(maker, &user) && !product.to_lowercase().contains(&maker.to_lowercase())
    });
    Some(
        [Some(product), maker, Some("macOS")]
            .into_iter()
            .flatten()
            .collect::<Vec<_>>()
            .join(" "),
    )
}

/// Whether a name can be shown to others: no user name, no address, no part of
/// a path, and more than a number or a random identifier.
fn is_public(name: &str, user: &str) -> bool {
    let name = name.to_lowercase();
    let mut words = name.split(|character: char| !character.is_alphanumeric());
    let names_user = if user.chars().count() <= SHORT {
        words.any(|word| word == user)
    } else {
        name.contains(user)
    };
    let is_random = name
        .chars()
        .all(|character| character.is_ascii_hexdigit() || "-_{}. ".contains(character));
    !names_user && !is_random && !name.contains(['@', '/', '\\', '~'])
}

#[cfg(test)]
mod tests {
    use std::path::PathBuf;

    use super::*;
    use crate::{leftovers::leftover, models::LeftoverKind};

    fn suggested(name: &str, identifier: Option<&str>, maker: Option<&str>) -> Option<String> {
        let item = Leftover {
            identifier: identifier.map(str::to_owned),
            maker: maker.map(str::to_owned),
            ..leftover(
                PathBuf::from("/Users/someone/Library/Application Support").join(name),
                name.to_owned(),
                LeftoverKind::Support,
                false,
            )
        };
        words(&item, Path::new("/Users/someone"))
    }

    #[test]
    fn only_the_product_and_its_maker_are_suggested() {
        for (name, identifier, maker, expected) in [
            ("Categories", None, None, "Categories macOS"),
            (
                "Tool",
                None,
                Some("Example Inc."),
                "Tool Example Inc. macOS",
            ),
            ("Example Tool", None, Some("Example"), "Example Tool macOS"),
            (
                "com.example.app.plist",
                Some("com.example.app"),
                None,
                "com.example.app macOS",
            ),
        ] {
            assert_eq!(
                suggested(name, identifier, maker).as_deref(),
                Some(expected)
            );
        }
    }

    #[test]
    fn the_user_name_and_personal_details_are_never_suggested() {
        for name in [
            "someone",
            "Someone's Notes",
            "backup-SOMEONE-2024",
            "someone@example.com",
            "friend@example.com",
            "Users/other/file",
            "~backup",
            "359289",
            "0D02314D-EC55-4D53-95FD-41183118B518",
        ] {
            assert_eq!(suggested(name, None, None), None, "{name}");
        }
        assert_eq!(
            suggested("com.someone.app", Some("com.someone.app"), None),
            None
        );
        assert_eq!(
            suggested("Tool", None, Some("Someone Else")).as_deref(),
            Some("Tool macOS")
        );
    }

    #[test]
    fn a_short_user_name_hides_only_whole_words() {
        assert!(is_public("Homebrew", "me"));
        assert!(!is_public("me.notes", "me"));
    }
}
