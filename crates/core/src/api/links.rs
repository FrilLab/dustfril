//! Web pages DustFril may open in the browser. A page comes from a fixed list,
//! so an answer from a service or a name on the disk can never choose one.

use url::Url;

use crate::dictionary;

const HOSTS: &[&str] = &[
    // Search
    "duckduckgo.com",
    "www.google.com",
    "www.bing.com",
    "search.naver.com",
    // Advisories
    "github.com",
    "nvd.nist.gov",
    "osv.dev",
    "rustsec.org",
    // Applications
    "apps.apple.com",
    // Packages
    "crates.io",
    "www.npmjs.com",
    // Official documentation of tools
    "bun.com",
    "developer.android.com",
    "developer.apple.com",
    "doc.rust-lang.org",
    "docs.astral.sh",
    "docs.brew.sh",
    "docs.docker.com",
    "docs.gradle.org",
    "docs.npmjs.com",
    "docs.ollama.com",
    "docs.python.org",
    "huggingface.co",
    "knip.dev",
    "maven.apache.org",
    "pip.pypa.io",
    "playwright.dev",
    "pnpm.io",
    "rust-lang.github.io",
    "support.apple.com",
    "yarnpkg.com",
];

/// Returns the address to open, or `None` when DustFril does not know the site.
pub fn known_page(address: &str) -> Option<String> {
    let url = Url::parse(address).ok()?;
    let host = url.host_str()?;
    let is_plain = url.scheme() == "https"
        && url.port().is_none()
        && url.username().is_empty()
        && url.password().is_none();
    let is_known = HOSTS.contains(&host)
        || dictionary::sources().any(|source| source.host_str() == Some(host));
    (is_plain && is_known).then(|| url.into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_known_sites_open_and_only_over_https() {
        for address in [
            "https://duckduckgo.com/?q=cargo%20cache",
            "https://osv.dev/vulnerability/MAL-1",
            "https://github.com/advisories/GHSA-p6mc-m468-83gw",
        ] {
            assert_eq!(known_page(address).as_deref(), Some(address));
        }
        for address in [
            "http://github.com/",
            "https://github.com.evil.example/",
            "https://user@github.com/",
            "https://github.com:8443/",
            "https://example.com/",
            "file:///etc/passwd",
            "javascript:alert(1)",
            "/Applications",
            "",
        ] {
            assert_eq!(known_page(address), None, "{address}");
        }
    }

    #[test]
    fn sources_of_explanations_can_be_opened() {
        assert!(dictionary::sources().count() > 10);
        for source in dictionary::sources() {
            assert!(known_page(source.as_str()).is_some(), "{source}");
        }
    }
}
