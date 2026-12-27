//! Where an application says it comes from. Both answers rest on files of the
//! application. Nothing is looked up.

use std::path::Path;

use url::Url;

use super::application::{self, Bundle};

/// Labels that a country puts below its own domain, as in `co.uk`, and hosts
/// that many authors share. Neither is the site of one application.
const SHARED_LABELS: &[&str] = &[
    "ac", "co", "com", "edu", "go", "gov", "ne", "net", "or", "org",
];
const SHARED_DOMAINS: &[&str] = &["github.com", "github.io", "gitlab.com", "gitlab.io"];

/// The website of the application at `path`, or `None` when it names none.
pub(crate) fn of(path: &Path) -> Option<String> {
    own_site(&application::read(path).ok()?)
}

/// The start page of the domain that the bundle identifier names backwards.
/// Anyone can write any identifier, so the address of the updates has to be on
/// the same domain.
pub(super) fn own_site(bundle: &Bundle) -> Option<String> {
    let mut labels = bundle.identifier.split('.');
    let (top, name) = (labels.next()?, labels.next()?);
    let domain = format!("{name}.{top}").to_lowercase();
    if SHARED_LABELS.contains(&name.to_lowercase().as_str())
        || SHARED_DOMAINS.contains(&domain.as_str())
    {
        return None;
    }
    let feed = Url::parse(bundle.update_feed.as_deref()?).ok()?;
    let host = feed.host_str()?;
    if feed.scheme() != "https" || !(host == domain || host.ends_with(&format!(".{domain}"))) {
        return None;
    }
    let www = format!("www.{domain}");
    let start = if host == www { www } else { domain };
    Some(format!("https://{start}/"))
}

/// The page of an application that came from the App Store.
#[cfg(target_os = "macos")]
pub(super) fn store_page(path: &Path) -> Option<String> {
    let mut content = vec![0; 256 * 1024];
    let length =
        rustix::fs::getxattr(path, "com.apple.appstore.metadata", content.as_mut_slice()).ok()?;
    store_address(&content[..length])
}

#[cfg(not(target_os = "macos"))]
pub(super) fn store_page(_path: &Path) -> Option<String> {
    None
}

/// Takes only the number of the application from the record of the store.
#[cfg(any(target_os = "macos", test))]
fn store_address(record: &[u8]) -> Option<String> {
    let value = plist::Value::from_reader(std::io::Cursor::new(record)).ok()?;
    let item = value
        .as_dictionary()?
        .get("iTunesMetadata")?
        .as_dictionary()?
        .get("itemId")?
        .as_unsigned_integer()?;
    Some(format!("https://apps.apple.com/app/id{item}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn site(identifier: &str, feed: &str) -> Option<String> {
        own_site(&Bundle {
            identifier: identifier.to_owned(),
            names: Vec::new(),
            version: None,
            update_feed: Some(feed.to_owned()),
        })
    }

    #[test]
    fn a_website_needs_the_identifier_and_the_updates_to_agree() {
        for (identifier, feed, expected) in [
            (
                "net.demo.App",
                "https://demo.net/app/updates.xml",
                "https://demo.net/",
            ),
            (
                "org.demo.App",
                "https://www.demo.org/feed?os=mac",
                "https://www.demo.org/",
            ),
            (
                "com.Demo.app",
                "https://updates.demo.com/feed",
                "https://demo.com/",
            ),
        ] {
            assert_eq!(site(identifier, feed).as_deref(), Some(expected));
        }
        for (identifier, feed) in [
            ("com.demo.app", "https://example.com/feed"),
            ("com.demo.app", "https://notdemo.com/feed"),
            ("com.demo.app", "https://demo.com.example.org/feed"),
            ("com.demo.app", "http://demo.com/feed"),
            ("com.demo.app", "demo.com"),
            ("com.demo.app", ""),
            ("io.github.someone.app", "https://someone.github.io/feed"),
            ("uk.co.demo.app", "https://demo.co.uk/feed"),
        ] {
            assert_eq!(site(identifier, feed), None, "{identifier} {feed}");
        }
    }

    #[test]
    fn only_the_number_is_taken_from_the_record_of_the_store() {
        let record = |id: &str| {
            format!(
                r#"<plist version="1.0"><dict><key>iTunesMetadata</key><dict><key>itemId</key>{id}</dict></dict></plist>"#
            )
        };
        let page = store_address(record("<integer>42</integer>").as_bytes()).unwrap();
        assert_eq!(page, "https://apps.apple.com/app/id42");
        assert_eq!(crate::api::links::known_page(&page), Some(page));
        for id in ["<string>42/../x</string>", "<integer>-1</integer>"] {
            assert_eq!(store_address(record(id).as_bytes()), None);
        }
        assert_eq!(store_address(b"not a plist"), None);
    }
}
