//! Models and test browsers, listed from the metadata of their own tools.

use std::{
    collections::{HashMap, HashSet},
    fs,
    path::{Path, PathBuf},
};

use serde_json::Value;

use super::{modified_ms, quoted, read_text};
use crate::{
    caches::{Environment, System},
    fs::{MAX_OPEN_DIRECTORIES, measure_directory_with},
    models::{NativeCommand, StoredItem, ToolStore, ToolStores},
    operation::CancellationToken,
};

pub(crate) fn report(environment: &Environment, cancellation: &CancellationToken) -> ToolStores {
    let mut stores = ToolStores::default();
    for (tool, location, read) in [
        (
            "Hugging Face",
            hugging_face_location(environment),
            hugging_face as fn(&Path, &CancellationToken) -> ToolStore,
        ),
        ("Ollama", ollama_location(environment), ollama),
        ("Playwright", playwright_location(environment), playwright),
    ] {
        if cancellation.is_cancelled() {
            break;
        }
        match location {
            Ok(path) if path.is_dir() => {
                let mut store = read(&path, cancellation);
                store.items.sort_by(|left, right| {
                    right
                        .bytes
                        .cmp(&left.bytes)
                        .then_with(|| left.name.cmp(&right.name))
                });
                stores.stores.push(store);
            }
            Ok(path) => stores
                .not_found
                .push(format!("{tool}: nothing at {}", path.display())),
            Err(reason) => stores.not_found.push(format!("{tool}: {reason}")),
        }
    }
    stores.cancelled = cancellation.is_cancelled();
    stores
}

fn configured(environment: &Environment, name: &str) -> Option<Result<PathBuf, String>> {
    environment.variable(name).map(|path| {
        if path.is_absolute() {
            Ok(path)
        } else {
            Err(format!("{name} is not an absolute path"))
        }
    })
}

fn store(
    tool: &str,
    path: &Path,
    impact: &str,
    documentation: &str,
    cancellation: &CancellationToken,
) -> ToolStore {
    ToolStore {
        tool: tool.to_owned(),
        path: path.to_path_buf(),
        footprint: measure_directory_with(path, cancellation, &HashSet::new()).footprint(),
        items: Vec::new(),
        impact: impact.to_owned(),
        documentation: documentation.to_owned(),
        notes: Vec::new(),
    }
}

fn names(directory: &Path) -> Vec<(String, PathBuf)> {
    fs::read_dir(directory)
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|entry| Some((entry.file_name().into_string().ok()?, entry.path())))
        .collect()
}

fn plural(count: usize, noun: &str) -> String {
    format!("{count} {noun}{}", if count == 1 { "" } else { "s" })
}

fn hugging_face_location(environment: &Environment) -> Result<PathBuf, String> {
    if let Some(path) = configured(environment, "HF_HUB_CACHE") {
        return path;
    }
    if let Some(home) = configured(environment, "HF_HOME") {
        return home.map(|home| home.join("hub"));
    }
    Ok(environment.xdg_cache().join("huggingface/hub"))
}

/// Repositories are folders such as `models--owner--name` that hold `blobs`
/// and one folder of links per downloaded revision.
fn hugging_face(path: &Path, cancellation: &CancellationToken) -> ToolStore {
    let mut store = store(
        "Hugging Face",
        path,
        "Removed models and datasets are downloaded again when a program needs them. Without a network connection, or after the owner removes them, they are gone.",
        "https://huggingface.co/docs/huggingface_hub/guides/manage-cache",
        cancellation,
    );
    for (folder, repository) in names(path) {
        let Some((kind, name)) = [
            ("models--", "model"),
            ("datasets--", "dataset"),
            ("spaces--", "space"),
        ]
        .iter()
        .find_map(|(prefix, kind)| Some((*kind, folder.strip_prefix(prefix)?)))
        .filter(|_| repository.join("snapshots").is_dir()) else {
            continue;
        };
        let name = name.replace("--", "/");
        let measured = measure_directory_with(&repository, cancellation, &HashSet::new());
        let linked = names(&repository.join("blobs"))
            .iter()
            .any(|(_, blob)| blob.is_symlink());
        let revisions = plural(names(&repository.join("snapshots")).len(), "revision");
        store.items.push(StoredItem {
            remove: NativeCommand {
                command: format!(
                    "hf cache rm {} --dry-run",
                    quoted(&format!("{kind}/{name}"))
                ),
                effect: "Shows what would be removed. Run it without --dry-run to remove it."
                    .to_owned(),
            },
            detail: if linked {
                format!(
                    "{kind}, {revisions}. Some files are in a shared store and not counted here"
                )
            } else {
                format!("{kind}, {revisions}")
            },
            name,
            bytes: measured.size_bytes,
            shared_bytes: None,
            modified_ms: measured.latest_modified.and_then(super::milliseconds),
            path: repository,
        });
    }
    store
}

fn playwright_location(environment: &Environment) -> Result<PathBuf, String> {
    match environment.variables.get("PLAYWRIGHT_BROWSERS_PATH") {
        // Playwright's own meaning of 0.
        Some(value) if value == "0" => {
            return Err("browsers are kept inside each project".to_owned());
        }
        _ => {}
    }
    configured(environment, "PLAYWRIGHT_BROWSERS_PATH")
        .unwrap_or_else(|| Ok(environment.caches().join("ms-playwright")))
}

/// Playwright writes one file per installation to `.links`. The installation's
/// `browsers.json` names the browser folders it uses.
fn playwright(path: &Path, cancellation: &CancellationToken) -> ToolStore {
    const BROWSERS: &[&str] = &[
        "android",
        "chromium",
        "chromium_headless_shell",
        "chromium_tip_of_tree",
        "chromium_tip_of_tree_headless_shell",
        "ffmpeg",
        "firefox",
        "firefox_beta",
        "webkit",
        "winldd",
    ];
    let mut store = store(
        "Playwright",
        path,
        "Tests that need a removed browser fail until it is downloaded again.",
        "https://playwright.dev/docs/browsers",
        cancellation,
    );
    let links = path.join(".links");
    let mut users = HashMap::<String, usize>::new();
    for (_, link) in names(&links) {
        let folders = read_text(&link)
            .and_then(|target| read_text(&PathBuf::from(target.trim()).join("browsers.json")))
            .map(|content| browser_folders(&content))
            .unwrap_or_default();
        for folder in folders {
            *users.entry(folder).or_default() += 1;
        }
    }
    let knows_users = links.is_dir();
    for (folder, browser) in names(path) {
        // Other folders here can be browser profiles, which are user data.
        let is_browser = folder.rsplit_once('-').is_some_and(|(name, revision)| {
            revision.parse::<u32>().is_ok()
                && BROWSERS
                    .iter()
                    .any(|known| name == *known || name.starts_with(&format!("{known}_")))
        });
        if !is_browser || browser.is_symlink() || !browser.is_dir() {
            continue;
        }
        let measured = measure_directory_with(&browser, cancellation, &HashSet::new());
        store.items.push(StoredItem {
            detail: match users.get(&folder) {
                Some(count) => format!("Used by {}", plural(*count, "Playwright installation")),
                None if knows_users => "No known Playwright installation uses it".to_owned(),
                None => "Use is not known".to_owned(),
            },
            remove: NativeCommand {
                command: "npx playwright uninstall --all".to_owned(),
                effect: "Removes the browsers of every Playwright installation. Installing browsers with Playwright also removes the ones no installation uses."
                    .to_owned(),
            },
            name: folder,
            bytes: measured.size_bytes,
            shared_bytes: None,
            modified_ms: modified_ms(&browser),
            path: browser,
        });
    }
    store
}

/// Folder names an installation uses, on any platform it supports.
fn browser_folders(browsers_json: &str) -> HashSet<String> {
    let content: Value = serde_json::from_str(browsers_json).unwrap_or_default();
    let mut folders = HashSet::new();
    for browser in content["browsers"].as_array().into_iter().flatten() {
        let (Some(name), Some(revision)) = (browser["name"].as_str(), browser["revision"].as_str())
        else {
            continue;
        };
        let name = name.replace('-', "_");
        folders.insert(format!("{name}-{revision}"));
        for (system, revision) in browser["revisionOverrides"]
            .as_object()
            .into_iter()
            .flatten()
        {
            if let Some(revision) = revision.as_str() {
                let system = system.replace('-', "_");
                folders.insert(format!("{name}_{system}_special-{revision}"));
            }
        }
    }
    folders
}

fn ollama_location(environment: &Environment) -> Result<PathBuf, String> {
    if let Some(path) = configured(environment, "OLLAMA_MODELS") {
        return path;
    }
    let own = environment.home.join(".ollama/models");
    let service = Path::new("/usr/share/ollama/.ollama/models");
    Ok(
        if environment.system == System::Linux && !own.is_dir() && service.is_dir() {
            service.to_path_buf()
        } else {
            own
        },
    )
}

/// Every model has a manifest that names its blobs. Models can share blobs.
fn ollama(path: &Path, cancellation: &CancellationToken) -> ToolStore {
    let mut store = store(
        "Ollama",
        path,
        "Removed models are downloaded again when you run them. Models you created yourself are gone.",
        "https://docs.ollama.com/cli",
        cancellation,
    );
    let blobs = path.join("blobs");
    let mut models = HashMap::<String, (PathBuf, HashSet<String>)>::new();
    let mut complete = true;
    for folder in ["manifests", "manifests-v2"] {
        let manifests = path.join(folder);
        for entry in walkdir::WalkDir::new(&manifests)
            .min_depth(1)
            .max_open(MAX_OPEN_DIRECTORIES)
            .into_iter()
            .filter_entry(|entry| !entry.file_name().to_string_lossy().starts_with('.'))
        {
            let Ok(entry) = entry else {
                complete &= !manifests.is_dir();
                continue;
            };
            if entry.file_type().is_dir() {
                continue;
            }
            let digests = read_text(entry.path())
                .and_then(|content| serde_json::from_str::<Value>(&content).ok())
                .map(|manifest| {
                    let mut digests = HashSet::new();
                    collect_digests(&manifest, &mut digests);
                    digests
                })
                .filter(|digests| !digests.is_empty());
            let name = entry
                .path()
                .strip_prefix(&manifests)
                .ok()
                .and_then(model_name);
            let (Some(digests), Some(name)) = (digests, name) else {
                complete = false;
                continue;
            };
            models
                .entry(name)
                .or_insert_with(|| (entry.path().to_path_buf(), HashSet::new()))
                .1
                .extend(digests);
        }
    }

    let mut uses = HashMap::<&str, usize>::new();
    for digest in models.values().flat_map(|(_, digests)| digests) {
        *uses.entry(digest).or_default() += 1;
    }
    let size = |digest: &str| {
        fs::metadata(blobs.join(digest.replace(':', "-"))).map_or(0, |metadata| metadata.len())
    };
    let sum = |digests: &mut dyn Iterator<Item = &String>| -> u64 {
        digests.map(|digest| size(digest)).sum()
    };
    for (name, (manifest, digests)) in &models {
        store.items.push(StoredItem {
            name: name.clone(),
            bytes: sum(&mut digests.iter()),
            shared_bytes: complete
                .then(|| sum(&mut digests.iter().filter(|digest| uses[digest.as_str()] > 1))),
            modified_ms: modified_ms(manifest),
            detail: "model".to_owned(),
            remove: NativeCommand {
                command: format!("ollama rm {}", quoted(name)),
                effect: "Removes the model. Files that other models use are kept.".to_owned(),
            },
            path: manifest.clone(),
        });
    }
    if complete {
        let unused: u64 = names(&blobs)
            .into_iter()
            .filter(|(name, _)| !uses.contains_key(name.replacen('-', ":", 1).as_str()))
            .filter_map(|(_, blob)| Some(fs::symlink_metadata(blob).ok()?.len()))
            .sum();
        if unused > 0 {
            store.notes.push(format!(
                "{:.1} MB belongs to no model, such as unfinished downloads. Ollama removes such files itself when it starts.",
                unused as f64 / 1_000_000.0
            ));
        }
    } else {
        store
            .notes
            .push("Some models could not be read, so shared files are not known.".to_owned());
    }
    store
}

fn collect_digests(manifest: &Value, digests: &mut HashSet<String>) {
    let layers = manifest["layers"].as_array().into_iter().flatten();
    for layer in layers.chain([&manifest["config"]]) {
        if let Some(digest) = layer["digest"].as_str().filter(|digest| is_digest(digest)) {
            digests.insert(digest.to_owned());
        }
    }
    for nested in manifest["manifests"].as_array().into_iter().flatten() {
        collect_digests(nested, digests);
    }
}

fn is_digest(text: &str) -> bool {
    text.strip_prefix("sha256:").is_some_and(|digest| {
        digest.len() == 64 && digest.bytes().all(|byte| byte.is_ascii_hexdigit())
    })
}

/// `registry.ollama.ai/library/llama3/8b` is `llama3:8b` on the command line.
fn model_name(manifest: &Path) -> Option<String> {
    let parts: Vec<_> = manifest
        .iter()
        .map(|part| part.to_str())
        .collect::<Option<_>>()?;
    let [host, namespace, model, tag] = parts.as_slice() else {
        return None;
    };
    let mut name = String::new();
    if !["registry.ollama.ai", "ollama.com"].contains(host) {
        name = format!("{host}/{namespace}/");
    } else if *namespace != "library" {
        name = format!("{namespace}/");
    }
    Some(format!("{name}{model}:{tag}"))
}

#[cfg(test)]
mod tests {
    use tempfile::TempDir;

    use super::*;

    fn fixture() -> (TempDir, Environment) {
        let root = tempfile::tempdir().unwrap();
        let environment = Environment {
            home: fs::canonicalize(root.path()).unwrap(),
            system: System::MacOs,
            variables: HashMap::new(),
        };
        (root, environment)
    }

    fn write(environment: &Environment, path: &str, content: &str) -> PathBuf {
        let path = environment.home.join(path);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(&path, content).unwrap();
        path
    }

    fn only_store(environment: &Environment) -> ToolStore {
        let mut report = report(environment, &CancellationToken::default());
        assert_eq!(report.stores.len(), 1, "{:?}", report.not_found);
        assert_eq!(report.not_found.len(), 2);
        report.stores.remove(0)
    }

    #[cfg(unix)]
    #[test]
    fn hugging_face_revisions_do_not_count_files_twice() {
        let (_root, environment) = fixture();
        let repository = ".cache/huggingface/hub/models--org--name";
        let blob = write(
            &environment,
            &format!("{repository}/blobs/abc"),
            &"x".repeat(500),
        );
        for revision in ["one", "two"] {
            let link = environment
                .home
                .join(format!("{repository}/snapshots/{revision}/model.bin"));
            fs::create_dir_all(link.parent().unwrap()).unwrap();
            std::os::unix::fs::symlink(&blob, link).unwrap();
        }
        write(&environment, ".cache/huggingface/hub/version.txt", "1");
        write(
            &environment,
            ".cache/huggingface/hub/models--not-a-repository/x",
            "1",
        );

        let store = only_store(&environment);
        let [item] = store.items.as_slice() else {
            panic!("one repository expected");
        };
        assert_eq!((item.name.as_str(), item.bytes), ("org/name", 500));
        assert_eq!(item.detail, "model, 2 revisions");
        assert_eq!(item.remove.command, "hf cache rm model/org/name --dry-run");
    }

    #[test]
    fn playwright_browsers_name_the_installations_that_use_them() {
        let (_root, environment) = fixture();
        let store_path = "Library/Caches/ms-playwright";
        for folder in [
            "chromium-1100",
            "chromium-1000",
            "webkit_mac14_arm64_special-2000",
            "mcp-chrome-1234",
        ] {
            write(
                &environment,
                &format!("{store_path}/{folder}/file"),
                "browser",
            );
        }
        write(
            &environment,
            "app/node_modules/playwright-core/browsers.json",
            r#"{"browsers":[{"name":"chromium","revision":"1100"},
                {"name":"webkit","revision":"2100","revisionOverrides":{"mac14-arm64":"2000"}}]}"#,
        );
        let installation = environment.home.join("app/node_modules/playwright-core");
        write(
            &environment,
            &format!("{store_path}/.links/a"),
            installation.to_str().unwrap(),
        );
        write(
            &environment,
            &format!("{store_path}/.links/b"),
            "/removed/project",
        );

        let store = only_store(&environment);
        let detail = |name: &str| {
            let item = store.items.iter().find(|item| item.name == name)?;
            Some(item.detail.as_str())
        };
        assert_eq!(
            detail("chromium-1100"),
            Some("Used by 1 Playwright installation")
        );
        assert_eq!(
            detail("webkit_mac14_arm64_special-2000"),
            Some("Used by 1 Playwright installation")
        );
        assert_eq!(
            detail("chromium-1000"),
            Some("No known Playwright installation uses it")
        );
        // A browser profile is user data and not a downloaded browser.
        assert_eq!(detail("mcp-chrome-1234"), None);
    }

    #[test]
    fn ollama_models_report_shared_files() {
        let (_root, environment) = fixture();
        let digest = |letter: &str| format!("sha256:{}", letter.repeat(64));
        for (letter, size) in [("a", 1000), ("b", 10), ("c", 20), ("d", 5)] {
            let name = digest(letter).replace(':', "-");
            write(
                &environment,
                &format!(".ollama/models/blobs/{name}"),
                &"x".repeat(size),
            );
        }
        for (model, own) in [("library/llama/8b", "b"), ("me/tuned/latest", "c")] {
            write(
                &environment,
                &format!(".ollama/models/manifests/registry.ollama.ai/{model}"),
                &format!(
                    r#"{{"config":{{"digest":"{}"}},"layers":[{{"digest":"{}"}}]}}"#,
                    digest(own),
                    digest("a")
                ),
            );
        }

        let store = only_store(&environment);
        let items: Vec<_> = store
            .items
            .iter()
            .map(|item| (item.name.as_str(), item.bytes, item.shared_bytes))
            .collect();
        assert_eq!(
            items,
            [
                ("me/tuned:latest", 1020, Some(1000)),
                ("llama:8b", 1010, Some(1000))
            ]
        );
        assert!(store.footprint.logical_bytes < 1600);
        assert!(store.notes[0].contains("belongs to no model"));

        write(
            &environment,
            ".ollama/models/manifests/registry.ollama.ai/library/broken/latest",
            "{",
        );
        let store = only_store(&environment);
        assert!(store.items.iter().all(|item| item.shared_bytes.is_none()));
        assert!(store.notes[0].contains("could not be read"));
    }

    #[test]
    fn configured_locations_are_used_or_explained() {
        let (_root, mut environment) = fixture();
        let models = environment.home.join("disk/models");
        fs::create_dir_all(&models).unwrap();
        environment
            .variables
            .insert("OLLAMA_MODELS".to_owned(), models.clone().into());
        environment
            .variables
            .insert("PLAYWRIGHT_BROWSERS_PATH".to_owned(), "0".into());
        environment
            .variables
            .insert("HF_HOME".to_owned(), "relative".into());
        let report = report(&environment, &CancellationToken::default());
        assert_eq!(report.stores[0].path, models);
        assert!(report.not_found[0].contains("HF_HOME is not an absolute path"));
        assert!(report.not_found[1].contains("inside each project"));
    }
}
