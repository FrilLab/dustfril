//! Locations DustFril refuses to remove, whatever evidence a provider has.

use std::path::{Component, Path, PathBuf};

use directories::BaseDirs;

/// System trees that are never cleanup targets.
const SYSTEM_TREES: &[&str] = &[
    "/bin",
    "/boot",
    "/dev",
    "/etc",
    "/lib",
    "/lib64",
    "/library",
    "/opt/homebrew",
    "/private/etc",
    "/private/var/db",
    "/private/var/root",
    "/private/var/vm",
    "/proc",
    "/root",
    "/sbin",
    "/sys",
    "/system",
    "/usr",
];

/// Shared parents in the home directory. They cannot be removed themselves,
/// although a provider may own something inside them.
const HOME_PARENTS: &[&str] = &[
    ".bun",
    ".bun/install",
    ".cache",
    ".cargo",
    ".config",
    ".gradle",
    ".local",
    ".local/share",
    ".m2",
    ".npm",
    ".yarn",
    "applications",
    "desktop",
    "documents",
    "downloads",
    "library",
    "library/application scripts",
    "library/application support",
    "library/caches",
    "library/containers",
    "library/developer",
    "library/developer/xcode",
    "library/httpstorages",
    "library/launchagents",
    "library/logs",
    "library/preferences",
    "library/preferences/byhost",
    "library/saved application state",
    "library/webkit",
    "movies",
    "music",
    "pictures",
    "public",
];

/// Credentials, secrets, backups, synchronised data, and installed tools.
const HOME_TREES: &[&str] = &[
    ".aws",
    ".azure",
    ".cargo/bin",
    ".cargo/config.toml",
    ".cargo/credentials",
    ".cargo/credentials.toml",
    ".config/gcloud",
    ".config/gh",
    ".docker",
    ".gnupg",
    ".gradle/gradle.properties",
    ".gradle/init.d",
    ".kube",
    ".m2/settings-security.xml",
    ".m2/settings.xml",
    ".password-store",
    ".rustup",
    ".ssh",
    ".trash",
    "library/accounts",
    "library/application support/addressbook",
    "library/application support/bravesoftware",
    "library/application support/com.apple.tcc",
    "library/application support/firefox",
    "library/application support/google",
    "library/application support/mobilesync",
    "library/calendars",
    "library/cloudstorage",
    "library/cookies",
    "library/developer/coresimulator",
    "library/developer/xcode/archives",
    "library/developer/xcode/userdata",
    "library/group containers",
    "library/keychains",
    "library/mail",
    "library/messages",
    "library/mobile documents",
    "library/mobiledevice",
    "library/safari",
];

const SENSITIVE_NAMES: &[&str] = &[
    ".git-credentials",
    ".htpasswd",
    ".netrc",
    ".npmrc",
    ".pypirc",
    "credentials",
    "credentials.json",
    "id_dsa",
    "id_ecdsa",
    "id_ed25519",
    "id_rsa",
];

const SENSITIVE_EXTENSIONS: &[&str] = &[
    "gpg",
    "jks",
    "kdbx",
    "key",
    "keychain",
    "keychain-db",
    "keystore",
    "mobileprovision",
    "p12",
    "pem",
    "pfx",
    "ppk",
];

const BACKUP_EXTENSIONS: &[&str] = &["backupdb", "photoslibrary", "sparsebundle", "tmbackup"];

/// Location rules evaluated against canonical paths. Comparisons ignore case
/// so that a case-insensitive volume cannot be used to step around them.
#[derive(Debug, Clone, Default)]
pub(crate) struct Policy {
    home: Option<PathBuf>,
    working_directory: Option<PathBuf>,
    state_directory: Option<PathBuf>,
    /// Paths the user marked as Keep.
    kept: Vec<PathBuf>,
    /// Paths the user excluded from scanning.
    excluded: Vec<PathBuf>,
}

impl Policy {
    /// Loads the rules that apply to the current user right now.
    pub(crate) fn current(kept: Vec<PathBuf>) -> Self {
        let canonical = |path: PathBuf| std::fs::canonicalize(&path).unwrap_or(path);
        Self {
            home: BaseDirs::new().map(|dirs| canonical(dirs.home_dir().to_path_buf())),
            working_directory: std::env::current_dir().ok().map(canonical),
            state_directory: crate::persist::data_directory().ok().map(canonical),
            kept: kept.into_iter().map(canonical).collect(),
            excluded: Vec::new(),
        }
    }

    /// Protects excluded paths too. A single-folder scan can still reach them.
    pub(crate) fn excluding(mut self, excluded: Vec<PathBuf>) -> Self {
        self.excluded = excluded;
        self
    }

    #[cfg(test)]
    pub(crate) fn for_home(home: &Path, kept: Vec<PathBuf>) -> Self {
        Self {
            home: Some(home.to_path_buf()),
            kept,
            ..Self::default()
        }
    }

    /// Explains why `path` must not be removed, or returns `None`.
    pub(crate) fn refusal(&self, path: &Path) -> Option<String> {
        self.check(path, false)
    }

    /// The same rules for a cookie file that a review attributed to one
    /// application. Only the protection of cookie files itself is lifted.
    pub(crate) fn application_cookies_refusal(&self, path: &Path) -> Option<String> {
        self.check(path, true)
    }

    fn check(&self, path: &Path, attributed_cookies: bool) -> Option<String> {
        let parts = parts(path);
        if !path.is_absolute() || path.components().any(|part| part == Component::ParentDir) {
            return Some("the location is not an absolute path".to_owned());
        }
        if parts.len() <= 1 {
            return Some("it is at the top level of the filesystem".to_owned());
        }
        if parts.len() == 2 && matches!(parts[0].as_str(), "users" | "home" | "volumes") {
            return Some("it is a home directory or a volume".to_owned());
        }
        if parts.iter().any(|part| part == ".git") {
            return Some("it is Git repository data".to_owned());
        }
        if parts
            .iter()
            .any(|part| has_extension(part, BACKUP_EXTENSIONS))
        {
            return Some("it belongs to a backup or a media library".to_owned());
        }
        if let Some(name) = parts.last()
            && (SENSITIVE_NAMES.contains(&name.as_str())
                || has_extension(name, SENSITIVE_EXTENSIONS)
                || name == ".env"
                || name.starts_with(".env."))
        {
            return Some("it may contain credentials or keys".to_owned());
        }
        if SYSTEM_TREES
            .iter()
            .any(|tree| overlaps(&parts, &self::parts(Path::new(tree))))
        {
            return Some("it is a system location".to_owned());
        }

        if let Some(home) = &self.home {
            let home = self::parts(home);
            if home.starts_with(&parts) {
                return Some("it contains your home directory".to_owned());
            }
            if let Some(relative) = parts.strip_prefix(home.as_slice()) {
                let listed = |entries: &[&str], matches: fn(&[String], &[String]) -> bool| {
                    entries
                        .iter()
                        .any(|entry| matches(relative, &self::parts(&Path::new("/").join(entry))))
                };
                let cookies = cookie_file(relative);
                if let Some(name) = cookies
                    && (!attributed_cookies || name.starts_with("com.apple."))
                {
                    return Some(
                        "it holds sign-in data. Review the application it belongs to instead"
                            .to_owned(),
                    );
                }
                if cookies.is_none() && listed(HOME_TREES, overlaps) {
                    return Some(
                        "it holds credentials, backups, synchronised data, or installed tools"
                            .to_owned(),
                    );
                }
                if listed(HOME_PARENTS, |path, parent| parent.starts_with(path)) {
                    return Some("it is a shared parent directory".to_owned());
                }
            } else if matches!(parts[0].as_str(), "users" | "home")
                && parts[1] != "shared"
                && home.first() == parts.first()
            {
                return Some("it belongs to another user".to_owned());
            }
        }

        if let Some(directory) = &self.working_directory
            && self::parts(directory).starts_with(&parts)
        {
            return Some("DustFril is running from it".to_owned());
        }
        if let Some(directory) = &self.state_directory
            && overlaps(&parts, &self::parts(directory))
        {
            return Some("it is DustFril's own data".to_owned());
        }
        let overlapping = |paths: &[PathBuf]| {
            paths
                .iter()
                .find(|path| overlaps(&parts, &self::parts(path)))
                .map(|path| path.display().to_string())
        };
        overlapping(&self.kept)
            .map(|path| format!("you marked {path} as Keep"))
            .or_else(|| overlapping(&self.excluded).map(|path| format!("you excluded {path}")))
    }
}

fn parts(path: &Path) -> Vec<String> {
    path.components()
        .filter_map(|part| match part {
            Component::Normal(name) => Some(name.to_string_lossy().to_lowercase()),
            _ => None,
        })
        .collect()
}

/// Whether one path contains the other.
fn overlaps(left: &[String], right: &[String]) -> bool {
    left.starts_with(right) || right.starts_with(left)
}

/// Name of a file in which macOS keeps the cookies of one application, for a
/// path relative to the home directory.
fn cookie_file(relative: &[String]) -> Option<&str> {
    match relative {
        [library, folder, name]
            if library == "library"
                && matches!(folder.as_str(), "cookies" | "httpstorages")
                && has_extension(name, &["binarycookies"]) =>
        {
            Some(name)
        }
        _ => None,
    }
}

fn has_extension(name: &str, extensions: &[&str]) -> bool {
    name.rsplit_once('.')
        .is_some_and(|(_, extension)| extensions.contains(&extension))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn policy() -> Policy {
        Policy {
            home: Some(PathBuf::from("/Users/me")),
            working_directory: Some(PathBuf::from("/Users/me/work/app/src")),
            state_directory: Some(PathBuf::from(
                "/Users/me/Library/Application Support/dev.FrilLab.DustFril",
            )),
            kept: vec![PathBuf::from("/Users/me/work/pinned")],
            excluded: Vec::new(),
        }
    }

    #[test]
    fn protected_locations_are_refused() {
        for path in [
            "/",
            "/Applications",
            "/Users",
            "/Users/me",
            "/Users/ME",
            "/Users/other",
            "/Users/other/work/target",
            "/Volumes/Backup",
            "/System/Library/Caches/x",
            "/usr/local/lib/node_modules",
            "/opt/homebrew/Cellar/node",
            "/Users/me/Library",
            "/Users/me/library/caches",
            "/Users/me/Library/HTTPStorages",
            "/Users/me/Library/WebKit",
            "/Users/me/Library/Application Scripts",
            "/Users/me/Library/LaunchAgents",
            "/Users/me/Library/Preferences/ByHost",
            "/Users/me/Library/Cookies/com.example.demo.binarycookies",
            "/Users/me/Desktop",
            "/Users/me/Documents",
            "/Users/me/Downloads",
            "/Users/me/Library/Keychains/login.keychain-db",
            "/Users/me/Library/Mobile Documents/notes",
            "/Users/me/Library/Developer/Xcode/Archives",
            "/Users/me/.ssh",
            "/Users/me/.SSH/config",
            "/Users/me/.cargo",
            "/Users/me/.cargo/bin/cargo",
            "/Users/me/.rustup/toolchains",
            "/Users/me/.m2/settings.xml",
            "/Users/me/work/app/.git",
            "/Users/me/work/app/.git/objects",
            "/Users/me/work/app/.env",
            "/Users/me/work/app/.env.production",
            "/Users/me/work/app/server.pem",
            "/Users/me/work/app",
            "/Users/me/work/pinned/target",
            "/Users/me/work",
            "/Users/me/Library/Application Support/dev.FrilLab.DustFril/history.json",
            "/Volumes/Disk/Backups.backupdb/mac",
            "relative/target",
            "/Users/me/work/../.ssh",
        ] {
            assert!(policy().refusal(Path::new(path)).is_some(), "{path}");
        }
    }

    #[test]
    fn owned_generated_locations_and_lookalikes_are_allowed() {
        for path in [
            "/Users/me/code/app/target",
            "/Users/me/.cargo/registry",
            "/Users/me/.npm/_cacache",
            "/Users/me/Library/Caches/com.example.demo",
            "/Users/me/Library/LaunchAgents/com.example.demo.plist",
            "/Users/me/Documents/notes",
            "/Users/me/Library/Developer/Xcode/DerivedData/App-abc",
            "/Applications/Example.app",
            "/Users/me/code/app/.github",
            "/Users/me/code/.environment",
            "/Users/me/.sshd-notes",
            "/private/var/folders/aa/bb/T/fixture/target",
            "/Volumes/Disk/project/target",
        ] {
            assert_eq!(policy().refusal(Path::new(path)), None, "{path}");
        }
    }

    #[test]
    fn only_attributed_cookies_of_other_vendors_are_allowed() {
        let mut policy = policy();
        for folder in ["Cookies", "HTTPStorages"] {
            let library = Path::new("/Users/me/Library").join(folder);
            let cookies = library.join("com.example.demo.binarycookies");
            assert!(policy.refusal(&cookies).unwrap().contains("sign-in data"));
            assert_eq!(policy.application_cookies_refusal(&cookies), None);
            for other in [
                library.clone(),
                library.join("com.apple.Safari.binarycookies"),
                library.join("nested/.ssh/id_rsa"),
            ] {
                assert!(
                    policy.application_cookies_refusal(&other).is_some(),
                    "{}",
                    other.display()
                );
            }
            // What the user protected stays protected.
            policy.kept.push(cookies.clone());
            assert!(policy.application_cookies_refusal(&cookies).is_some());
        }
        for path in [
            "/Users/me/Library/Cookies/HSTS.plist",
            "/Users/me/Library/Keychains/com.example.demo.binarycookies",
            "/Users/other/Library/Cookies/com.example.demo.binarycookies",
        ] {
            assert!(
                policy
                    .application_cookies_refusal(Path::new(path))
                    .is_some(),
                "{path}"
            );
        }
    }

    #[test]
    fn excluded_folders_are_protected_with_their_parents_and_contents() {
        let policy = Policy::default().excluding(vec![PathBuf::from("/work/app/target")]);

        for path in ["/work/app/target", "/work/app/target/debug", "/work/app"] {
            assert!(
                policy
                    .refusal(Path::new(path))
                    .unwrap()
                    .contains("excluded")
            );
        }
        assert!(policy.refusal(Path::new("/work/other/target")).is_none());
    }
}
