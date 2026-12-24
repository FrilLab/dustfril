//! Folder paths the user types, and the folder the app opens on.

use std::{
    fs,
    io::ErrorKind,
    path::{is_separator, Path, PathBuf},
};

use directories::BaseDirs;
use icu_normalizer::DecomposingNormalizerBorrowed;

const MAX_SUGGESTIONS: usize = 20;

/// The folder the app opens on when no workspace is saved. Nothing is scanned.
#[tauri::command]
pub(crate) async fn default_root() -> Result<Option<String>, String> {
    tokio::task::spawn_blocking(|| home_directory().map(|path| path.display().to_string()))
        .await
        .map_err(|error| error.to_string())
}

/// Turns typed text into the resolved path of an existing folder. Saved
/// workspaces are stored in the same form, so both can be compared directly.
#[tauri::command]
pub(crate) async fn resolve_workspace_path(path: String) -> Result<String, String> {
    tokio::task::spawn_blocking(move || {
        resolve_typed_path(&path, home_directory().as_deref())
            .map(|path| path.display().to_string())
    })
    .await
    .map_err(|error| error.to_string())?
}

/// Lists folders that complete the typed text. Text that leads nowhere has no
/// suggestions; it is reported only when the user opens it.
#[tauri::command]
pub(crate) async fn suggest_directories(input: String) -> Result<Vec<String>, String> {
    tokio::task::spawn_blocking(move || suggestions(&input, home_directory().as_deref()))
        .await
        .map_err(|error| error.to_string())
}

pub(crate) fn resolve_root(root: Option<String>) -> Result<PathBuf, String> {
    match root.as_deref().map(str::trim) {
        Some(path) if !path.is_empty() => existing_directory(Path::new(path)),
        // A missing root must never turn into a scan of the home folder.
        _ => Err("Choose a workspace folder first.".to_owned()),
    }
}

/// Accepts only a real folder, never a file or a symbolic link.
fn existing_directory(path: &Path) -> Result<PathBuf, String> {
    // With a trailing separator the system would report the target of a link.
    let path: PathBuf = path.components().collect();
    match fs::symlink_metadata(&path) {
        Ok(metadata) if metadata.file_type().is_symlink() => Err(format!(
            "Path must not be a symbolic link: {}",
            path.display()
        )),
        Ok(metadata) if metadata.is_dir() => Ok(path),
        Ok(_) => Err(format!("Path is not a directory: {}", path.display())),
        Err(error) if error.kind() == ErrorKind::NotFound => {
            Err(format!("Path does not exist: {}", path.display()))
        }
        Err(error) => Err(format!("Cannot access path {}: {error}", path.display())),
    }
}

fn home_directory() -> Option<PathBuf> {
    fs::canonicalize(BaseDirs::new()?.home_dir()).ok()
}

fn resolve_typed_path(input: &str, home: Option<&Path>) -> Result<PathBuf, String> {
    let input = input.trim();
    if input.is_empty() {
        return Err("Choose a workspace folder first.".to_owned());
    }
    let path = existing_directory(&expand_home(input, home)?)?;
    fs::canonicalize(&path)
        .map_err(|error| format!("Cannot access path {}: {error}", path.display()))
}

/// Expands a leading `~`. A relative path is refused, because the folder the
/// app was started in means nothing to the user.
fn expand_home(input: &str, home: Option<&Path>) -> Result<PathBuf, String> {
    if let Some(rest) = input.strip_prefix('~') {
        if rest.is_empty() || rest.starts_with(is_separator) {
            let home = home.ok_or("The home folder could not be found.")?;
            return Ok(home.join(rest.trim_start_matches(is_separator)));
        }
    }
    let path = PathBuf::from(input);
    if path.is_absolute() {
        Ok(path)
    } else {
        Err(format!(
            "Enter a full path or one that starts with ~: {input}"
        ))
    }
}

fn suggestions(input: &str, home: Option<&Path>) -> Vec<String> {
    let input = input.trim_start();
    let (parent, prefix) = match input.rfind(is_separator) {
        // Separators are one byte long on every platform.
        Some(index) => input.split_at(index + 1),
        None if input == "~" => (input, ""),
        None => return Vec::new(),
    };
    let Some(entries) = expand_home(parent, home)
        .and_then(|parent| existing_directory(&parent))
        .ok()
        .and_then(|parent| fs::read_dir(parent).ok())
    else {
        return Vec::new();
    };

    let prefix = comparable(prefix);
    let mut found: Vec<(String, String)> = entries
        .filter_map(Result::ok)
        .filter_map(|entry| {
            let name = comparable(entry.file_name().to_str()?);
            let wanted = name.starts_with(&prefix)
                // Hidden folders are offered only when asked for, as in a shell.
                && (prefix.starts_with('.') || !name.starts_with('.'));
            // Does not follow links.
            if !wanted || !is_readable_directory(&entry.metadata().ok()?) {
                return None;
            }
            Some((name, entry.path().to_str()?.to_owned()))
        })
        .collect();
    found.sort();
    found.truncate(MAX_SUGGESTIONS);
    found.into_iter().map(|(_, path)| path).collect()
}

/// Ignores case and how accents and Hangul are composed. Finder stores them
/// decomposed, while keyboards enter them composed.
fn comparable(name: &str) -> String {
    DecomposingNormalizerBorrowed::new_nfd()
        .normalize(name)
        .to_lowercase()
}

/// Decides from metadata alone. Opening each folder would make macOS ask for
/// access to Desktop, Documents, and Downloads while the user is typing.
#[cfg(unix)]
fn is_readable_directory(metadata: &fs::Metadata) -> bool {
    use std::os::unix::fs::MetadataExt;

    let user = rustix::process::geteuid().as_raw();
    let readable_by = if metadata.uid() == user { 0o400 } else { 0o044 };
    metadata.is_dir() && (user == 0 || metadata.mode() & readable_by != 0)
}

#[cfg(not(unix))]
fn is_readable_directory(metadata: &fs::Metadata) -> bool {
    metadata.is_dir()
}

#[cfg(test)]
mod tests {
    use tempfile::TempDir;

    use super::*;

    /// A home folder in resolved form, as `home_directory` returns it.
    fn home() -> (TempDir, PathBuf) {
        let temp = TempDir::new().unwrap();
        let path = fs::canonicalize(temp.path()).unwrap();
        (temp, path)
    }

    fn names(input: &str, home: &Path) -> Vec<String> {
        suggestions(input, Some(home))
            .iter()
            .map(|path| {
                let name = Path::new(path).file_name().unwrap();
                name.to_str().unwrap().to_owned()
            })
            .collect()
    }

    #[test]
    fn a_leading_tilde_means_the_home_folder() {
        let (_temp, home) = home();
        let nested = home.join("code").join("app");
        fs::create_dir_all(&nested).unwrap();

        for (input, expected) in [
            ("~", &home),
            ("~/", &home),
            (" ~/code/app ", &nested),
            ("~//code/app/", &nested),
            ("~/code/../code/app", &nested),
        ] {
            assert_eq!(
                resolve_typed_path(input, Some(&home)).as_ref(),
                Ok(expected),
                "{input}"
            );
        }
        assert_eq!(
            resolve_typed_path(nested.to_str().unwrap(), None),
            Ok(nested)
        );
        assert!(resolve_typed_path("~", None).is_err());
    }

    #[test]
    fn typed_paths_must_name_an_existing_folder() {
        let (_temp, home) = home();
        fs::write(home.join("notes.txt"), "").unwrap();

        for (input, reason) in [
            ("~/missing", "Path does not exist"),
            ("~/notes.txt", "Path is not a directory"),
            ("code/app", "Enter a full path"),
            ("~someone", "Enter a full path"),
            ("  ", "Choose a workspace folder first"),
        ] {
            let error = resolve_typed_path(input, Some(&home)).unwrap_err();
            assert!(error.starts_with(reason), "{input}: {error}");
        }
    }

    #[test]
    fn a_missing_root_is_an_error_instead_of_the_home_folder() {
        assert!(resolve_root(None).is_err());
        assert!(resolve_root(Some(" ".to_owned())).is_err());
    }

    #[cfg(unix)]
    #[test]
    fn links_are_refused_even_with_a_trailing_separator() {
        let (_temp, home) = home();
        fs::create_dir_all(home.join("real/inside")).unwrap();
        std::os::unix::fs::symlink(home.join("real"), home.join("link")).unwrap();

        for input in ["~/link", "~/link/"] {
            let error = resolve_typed_path(input, Some(&home)).unwrap_err();
            assert!(error.starts_with("Path must not be a symbolic link"));
        }
        let link = format!("{}/", home.join("link").display());
        assert!(resolve_root(Some(link)).is_err());

        assert_eq!(names("~/", &home), ["real"]);
        assert!(names("~/link/", &home).is_empty());
    }

    #[test]
    fn suggests_only_matching_folders_directly_below_the_typed_one() {
        let (_temp, home) = home();
        for folder in ["Code/app", "code-old", "music", ".config"] {
            fs::create_dir_all(home.join(folder)).unwrap();
        }
        fs::write(home.join("code.txt"), "").unwrap();

        assert_eq!(names("~", &home), ["Code", "code-old", "music"]);
        assert_eq!(names("~/CO", &home), ["Code", "code-old"]);
        assert_eq!(names("~/Code/", &home), ["app"]);
        assert_eq!(names("~/.c", &home), [".config"]);
        assert_eq!(names(&format!("{}/mu", home.display()), &home), ["music"]);
        for input in ["", "co", "~/missing/a", "~/code.txt/"] {
            assert!(names(input, &home).is_empty(), "{input}");
        }
    }

    #[test]
    fn suggestions_match_hangul_however_it_is_composed() {
        let (_temp, home) = home();
        let decomposed = DecomposingNormalizerBorrowed::new_nfd().normalize("작업 공간");
        fs::create_dir(home.join(decomposed.as_ref())).unwrap();

        assert_eq!(names("~/작업", &home).len(), 1);
    }

    #[test]
    fn suggestions_are_limited() {
        let (_temp, home) = home();
        for index in 0..MAX_SUGGESTIONS + 5 {
            fs::create_dir(home.join(format!("project-{index:02}"))).unwrap();
        }

        let found = names("~/", &home);

        assert_eq!(found.len(), MAX_SUGGESTIONS);
        assert_eq!(found[0], "project-00");
    }

    #[cfg(unix)]
    #[test]
    fn unreadable_folders_are_skipped() {
        use std::os::unix::fs::PermissionsExt;

        if rustix::process::geteuid().is_root() {
            return;
        }
        let (_temp, home) = home();
        let locked = home.join("locked");
        fs::create_dir(&locked).unwrap();
        fs::create_dir(home.join("open")).unwrap();
        fs::set_permissions(&locked, fs::Permissions::from_mode(0o000)).unwrap();

        let siblings = names("~/", &home);
        let inside = names("~/locked/", &home);
        // Lets the temporary folder be removed.
        fs::set_permissions(&locked, fs::Permissions::from_mode(0o700)).unwrap();

        assert_eq!(siblings, ["open"]);
        assert!(inside.is_empty());
    }
}
