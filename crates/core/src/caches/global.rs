//! Per-user caches and stores of development tools.

use std::{
    fs,
    path::{Path, PathBuf},
};

use super::{
    Action, Cache, Findings,
    environment::{
        Environment, System, ini_setting, json_setting, settings, toml_setting, yaml_paths,
        yaml_setting, yarnrc_setting,
    },
};
use crate::models::{CacheProviderState, CandidateCategory, Evidence, EvidenceKind};

type Provider = (&'static str, fn(&Environment, &mut Findings));

const PROVIDERS: &[Provider] = &[
    ("Cargo", cargo),
    ("Rust toolchains", rustup),
    ("npm", npm),
    ("pnpm", pnpm),
    ("Yarn", yarn),
    ("Bun", bun),
    ("Gradle", gradle),
    ("Maven", maven),
    ("pip", pip),
    ("uv", uv),
    ("Xcode", xcode),
    ("Homebrew", homebrew),
    ("Go", go),
    ("CocoaPods", cocoapods),
    ("Swift packages", swift_packages),
    ("Dart and Flutter", pub_cache),
    ("NuGet", nuget),
    ("Composer", composer),
    ("Deno", deno),
    ("conda", conda),
    ("Android", android),
];

pub(super) fn find(environment: &Environment, findings: &mut Findings) {
    for (tool, provider) in PROVIDERS {
        if environment.system == System::Other && *tool != "Cargo" {
            findings.report(
                tool,
                CacheProviderState::Unsupported,
                "Not supported on this operating system",
            );
            continue;
        }
        findings.begin(tool);
        provider(environment, findings);
        findings.finish();
    }
}

fn cargo(environment: &Environment, findings: &mut Findings) {
    let home = environment.resolve(&["CARGO_HOME"], Vec::new(), environment.home.join(".cargo"));
    let Some((home, evidence)) = findings.resolved(home) else {
        return;
    };
    for (directory, name, impact) in [
        (
            "registry/cache",
            "Downloaded crates",
            "Cargo downloads crates again when a build needs them. Offline builds fail until then.",
        ),
        (
            "registry/src",
            "Unpacked crate sources",
            "Cargo unpacks sources again from the downloaded crates.",
        ),
        (
            "registry/index",
            "Registry index",
            "Cargo fetches index entries again. Resolving dependencies offline can fail until then.",
        ),
        (
            "git/db",
            "Git dependency repositories",
            "Cargo clones Git dependencies again. Offline builds that use them fail until then.",
        ),
        (
            "git/checkouts",
            "Git dependency checkouts",
            "Cargo checks out Git dependencies again from its local repositories.",
        ),
    ] {
        findings.add(Cache {
            name: name.to_owned(),
            path: home.join(directory),
            evidence: evidence.clone(),
            impact: format!(
                "{impact} Cargo 1.88 and later also removes files it has not used for a while."
            ),
            is_expected: |_| true,
            tools: &["cargo", "rustc"],
            ..Cache::shared("Cargo")
        });
    }

    let shared_target = environment.resolve(
        &["CARGO_TARGET_DIR", "CARGO_BUILD_TARGET_DIR"],
        vec![toml_setting(
            home.join("config.toml"),
            &["build", "target-dir"],
        )],
        PathBuf::new(),
    );
    match shared_target {
        Ok((path, _)) if path.as_os_str().is_empty() => {}
        Ok((path, evidence)) => cargo_profiles(&path, &evidence, None, "Cargo", findings),
        Err(reason) => findings.warn(format!("Cargo build output was skipped: {reason}")),
    }
}

/// Offers profile directories below a configured target directory. The
/// configured directory itself can hold anything, so it is never offered.
pub(super) fn cargo_profiles(
    target: &Path,
    evidence: &Evidence,
    project: Option<&Path>,
    owner: &str,
    findings: &mut Findings,
) {
    let directories = |path: &Path| -> Vec<PathBuf> {
        fs::read_dir(path)
            .into_iter()
            .flatten()
            .flatten()
            .filter(|entry| entry.file_type().is_ok_and(|kind| kind.is_dir()))
            .map(|entry| entry.path())
            .collect()
    };
    let mut profiles = Vec::new();
    for child in directories(target) {
        if is_cargo_profile(&child) {
            profiles.push(child);
        } else {
            // Builds for another platform use `<triple>/<profile>`.
            profiles.extend(
                directories(&child)
                    .into_iter()
                    .filter(|path| is_cargo_profile(path)),
            );
        }
    }
    profiles.sort();
    for path in profiles {
        let profile = path.strip_prefix(target).unwrap_or(&path).display();
        findings.add(Cache {
            name: format!("Build output: {profile}"),
            owner: owner.to_owned(),
            evidence: evidence.clone(),
            impact: "The next build with this profile starts from scratch and takes longer."
                .to_owned(),
            category: CandidateCategory::GeneratedArtifact,
            shared: project.is_none(),
            project: project.map(Path::to_path_buf),
            is_expected: is_cargo_profile,
            tools: if project.is_none() {
                &["cargo", "rustc"]
            } else {
                &[]
            },
            path: path.clone(),
            ..Cache::shared("Cargo")
        });
    }
}

fn is_cargo_profile(path: &Path) -> bool {
    path.join(".fingerprint").is_dir() && path.join("deps").is_dir()
}

fn rustup(environment: &Environment, findings: &mut Findings) {
    let home = environment.resolve(
        &["RUSTUP_HOME"],
        Vec::new(),
        environment.home.join(".rustup"),
    );
    let Some((home, evidence)) = findings.resolved(home) else {
        return;
    };
    let mut toolchains = fs::read_dir(home.join("toolchains"))
        .into_iter()
        .flatten()
        .flatten()
        .map(|entry| entry.path())
        .collect::<Vec<_>>();
    toolchains.sort();
    findings.expect(home.join("toolchains"));
    for path in toolchains {
        let name = path
            .file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .into_owned();
        findings.add(Cache {
            action: Action::Native(format!("rustup toolchain uninstall {name}")),
            name,
            path,
            evidence: evidence.clone(),
            impact: "Projects that use this toolchain stop building until it is installed again."
                .to_owned(),
            category: CandidateCategory::DeveloperState,
            is_expected: |path| path.join("bin").is_dir(),
            ..Cache::shared("Rust toolchains")
        });
    }
}

fn npm(environment: &Environment, findings: &mut Findings) {
    let cache = environment.resolve(
        &["npm_config_cache", "NPM_CONFIG_CACHE"],
        vec![ini_setting(environment.home.join(".npmrc"), "cache")],
        environment.home.join(".npm"),
    );
    let Some((cache, evidence)) = findings.resolved(cache) else {
        return;
    };
    findings.add(Cache {
        name: "Package cache".to_owned(),
        path: cache.join("_cacache"),
        evidence: evidence.clone(),
        impact: "npm downloads packages again. Offline installs fail until then. Installed projects keep working."
            .to_owned(),
        // npm documents the content as opaque, so it is only offered whole.
        is_expected: |path| path.join("content-v2").is_dir() || path.join("index-v5").is_dir(),
        tools: &["npm", "npx"],
        ..Cache::shared("npm")
    });
    findings.add(Cache {
        name: "npx packages".to_owned(),
        path: cache.join("_npx"),
        evidence,
        impact: "npx downloads a tool again the next time you run it.".to_owned(),
        is_expected: |path| {
            fs::read_dir(path).is_ok_and(|entries| {
                entries.flatten().any(|entry| {
                    entry.path().join("package.json").is_file()
                        || entry.path().join("node_modules").is_dir()
                })
            })
        },
        tools: &["npm", "npx"],
        ..Cache::shared("npm")
    });
}

fn pnpm(environment: &Environment, findings: &mut Findings) {
    let (settings_directory, data) = match environment.system {
        System::MacOs => (
            environment.home.join("Library/Preferences/pnpm"),
            environment.home.join("Library/pnpm"),
        ),
        _ => (
            environment
                .variable("XDG_CONFIG_HOME")
                .unwrap_or_else(|| environment.home.join(".config"))
                .join("pnpm"),
            environment
                .variable("XDG_DATA_HOME")
                .unwrap_or_else(|| environment.home.join(".local/share"))
                .join("pnpm"),
        ),
    };
    let files = |ini: &str, yaml: &str| {
        vec![
            yaml_setting(settings_directory.join("config.yaml"), yaml),
            ini_setting(settings_directory.join("rc"), ini),
            ini_setting(environment.home.join(".npmrc"), ini),
        ]
    };
    let store = environment.resolve(
        &["npm_config_store_dir", "pnpm_config_store_dir"],
        files("store-dir", "storeDir"),
        environment
            .variable("PNPM_HOME")
            .unwrap_or(data)
            .join("store"),
    );
    if let Some((path, evidence)) = findings.resolved(store) {
        findings.add(Cache {
            name: "Package store".to_owned(),
            path,
            evidence,
            impact: "Installed projects share files with the store, so its size is not what removing it would free."
                .to_owned(),
            action: Action::Native("pnpm store prune".to_owned()),
            is_expected: |path| {
                fs::read_dir(path).is_ok_and(|entries| {
                    entries
                        .flatten()
                        .any(|entry| entry.path().join("files").is_dir())
                }) || path.join("files").is_dir()
            },
            ..Cache::shared("pnpm")
        });
    }
    let cache = environment.resolve(
        &["npm_config_cache_dir", "pnpm_config_cache_dir"],
        files("cache-dir", "cacheDir"),
        environment.caches().join("pnpm"),
    );
    if let Some((path, evidence)) = findings.resolved(cache) {
        findings.add(Cache {
            name: "Metadata and dlx cache".to_owned(),
            path,
            evidence,
            impact: "pnpm downloads package metadata and dlx tools again.".to_owned(),
            is_expected: |path| {
                fs::read_dir(path).is_ok_and(|entries| {
                    entries.flatten().any(|entry| {
                        let name = entry.file_name();
                        let name = name.to_string_lossy();
                        name == "dlx"
                            || name.starts_with("metadata")
                            || name.strip_prefix('v').is_some_and(|version| {
                                !version.is_empty()
                                    && version.bytes().all(|byte| byte.is_ascii_digit())
                            })
                    })
                })
            },
            tools: &["pnpm"],
            ..Cache::shared("pnpm")
        });
    }
}

fn yarn(environment: &Environment, findings: &mut Findings) {
    let default = match environment.system {
        System::MacOs => environment.home.join("Library/Caches/Yarn"),
        _ => environment.xdg_cache().join("yarn"),
    };
    let classic = environment.resolve(
        &["YARN_CACHE_FOLDER"],
        vec![yarnrc_setting(
            environment.home.join(".yarnrc"),
            "cache-folder",
        )],
        default,
    );
    if let Some((folder, evidence)) = findings.resolved(classic) {
        // Yarn Classic adds one versioned directory below the folder.
        for version in ["v6", "v5", "v4"] {
            findings.add(Cache {
                name: format!("Classic package cache ({version})"),
                path: folder.join(version),
                evidence: evidence.clone(),
                impact: "Yarn downloads packages again. Offline installs fail until then."
                    .to_owned(),
                is_expected: |path| {
                    fs::read_dir(path).is_ok_and(|entries| {
                        entries.flatten().take(64).any(|entry| {
                            entry.file_name().to_string_lossy().starts_with("npm-")
                                || entry.file_name() == ".tmp"
                        })
                    })
                },
                tools: &["yarn"],
                ..Cache::shared("Yarn")
            });
        }
    }
    let berry = environment.resolve(
        &["YARN_GLOBAL_FOLDER"],
        vec![yaml_setting(
            environment.home.join(".yarnrc.yml"),
            "globalFolder",
        )],
        environment.home.join(".yarn/berry"),
    );
    if let Some((folder, evidence)) = findings.resolved(berry) {
        findings.add(Cache {
            name: "Global package cache".to_owned(),
            path: folder.join("cache"),
            evidence,
            impact: "Yarn downloads packages again. Projects that load packages from this cache do not start until you run an install."
                .to_owned(),
            is_expected: |path| {
                fs::read_dir(path).is_ok_and(|entries| {
                    entries.flatten().take(64).any(|entry| {
                        entry.path().extension().is_some_and(|kind| kind == "zip")
                    })
                })
            },
            tools: &["yarn"],
            ..Cache::shared("Yarn")
        });
    }
}

fn bun(environment: &Environment, findings: &mut Findings) {
    let default = environment
        .variable("BUN_INSTALL")
        .unwrap_or_else(|| environment.home.join(".bun"))
        .join("install/cache");
    let cache = environment.resolve(
        &["BUN_INSTALL_CACHE_DIR"],
        vec![toml_setting(
            environment.home.join(".bunfig.toml"),
            &["install", "cache", "dir"],
        )],
        default,
    );
    if let Some((path, evidence)) = findings.resolved(cache) {
        findings.add(Cache {
            name: "Package cache".to_owned(),
            path,
            evidence,
            impact: "Bun downloads packages again. Installed projects keep their files.".to_owned(),
            is_expected: |path| {
                fs::read_dir(path).is_ok_and(|entries| {
                    entries.flatten().any(|entry| {
                        let name = entry.file_name();
                        let name = name.to_string_lossy();
                        name.ends_with(".npm") || name.contains("@@@")
                    })
                })
            },
            tools: &["bun", "bunx"],
            ..Cache::shared("Bun")
        });
    }
}

fn gradle(environment: &Environment, findings: &mut Findings) {
    let home = environment.resolve(
        &["GRADLE_USER_HOME"],
        Vec::new(),
        environment.home.join(".gradle"),
    );
    let Some((home, evidence)) = findings.resolved(home) else {
        return;
    };
    findings.add(Cache {
        name: "Dependency and build caches".to_owned(),
        path: home.join("caches"),
        evidence: evidence.clone(),
        impact:
            "Gradle downloads dependencies and rebuilds its caches. Offline builds fail until then."
                .to_owned(),
        is_expected: |path| {
            path.join("modules-2").is_dir()
                || path.join("journal-1").is_dir()
                || path.join("jars-9").is_dir()
        },
        // The Gradle daemon is a Java process and can hold these files open.
        tools: &["gradle", "java"],
        ..Cache::shared("Gradle")
    });
    findings.add(Cache {
        name: "Wrapper distributions".to_owned(),
        path: home.join("wrapper/dists"),
        evidence,
        impact: "Projects download their Gradle version again before the next build.".to_owned(),
        is_expected: |path| {
            fs::read_dir(path).is_ok_and(|entries| {
                entries
                    .flatten()
                    .any(|entry| entry.file_name().to_string_lossy().starts_with("gradle-"))
            })
        },
        tools: &["gradle", "java"],
        ..Cache::shared("Gradle")
    });
}

fn maven(environment: &Environment, findings: &mut Findings) {
    let configuration = environment.home.join(".m2/settings.xml");
    if settings(&configuration).is_some_and(|content| content.contains("<localRepository>")) {
        findings.unresolved(format!(
            "{} moves the repository, and DustFril does not read that setting",
            configuration.display()
        ));
        return;
    }
    findings.add(Cache {
        name: "Local repository".to_owned(),
        path: environment.home.join(".m2/repository"),
        evidence: Evidence::new(EvidenceKind::DefaultLocation, "Documented default location"),
        impact: "It can hold artifacts you installed locally, which cannot be downloaded again."
            .to_owned(),
        action: Action::Native("mvn dependency:purge-local-repository".to_owned()),
        category: CandidateCategory::DeveloperState,
        is_expected: |_| true,
        ..Cache::shared("Maven")
    });
}

fn pip(environment: &Environment, findings: &mut Findings) {
    let mut files = vec![
        environment.home.join(".config/pip/pip.conf"),
        environment.home.join(".pip/pip.conf"),
    ];
    if environment.system == System::MacOs {
        files.insert(
            0,
            environment
                .home
                .join("Library/Application Support/pip/pip.conf"),
        );
    }
    let cache = environment.resolve(
        &["PIP_CACHE_DIR"],
        files
            .into_iter()
            .map(|file| ini_setting(file, "cache-dir"))
            .collect(),
        environment.caches().join("pip"),
    );
    if let Some((path, evidence)) = findings.resolved(cache) {
        findings.add(Cache {
            name: "Package cache".to_owned(),
            path,
            evidence,
            impact: "pip downloads packages and builds wheels again. Installed environments keep working."
                .to_owned(),
            is_expected: |path| {
                ["http", "http-v2", "wheels", "selfcheck"]
                    .iter()
                    .any(|name| path.join(name).is_dir())
            },
            tools: &["pip", "pip3"],
            ..Cache::shared("pip")
        });
    }
}

fn uv(environment: &Environment, findings: &mut Findings) {
    let cache = environment.resolve(
        &["UV_CACHE_DIR"],
        vec![toml_setting(
            environment.home.join(".config/uv/uv.toml"),
            &["cache-dir"],
        )],
        environment.xdg_cache().join("uv"),
    );
    if let Some((path, evidence)) = findings.resolved(cache) {
        findings.add(Cache {
            name: "Package cache".to_owned(),
            path,
            evidence,
            impact:
                "uv asks not to change its cache directly. Its own commands remove entries safely."
                    .to_owned(),
            action: Action::Native("uv cache prune".to_owned()),
            is_expected: |path| path.join("CACHEDIR.TAG").is_file(),
            ..Cache::shared("uv")
        });
    }
}

const XCODE_TOOLS: &[&str] = &["Xcode", "xcodebuild", "SWBBuildService", "XCBBuildService"];

fn xcode(environment: &Environment, findings: &mut Findings) {
    if environment.system != System::MacOs {
        findings.unresolved("Xcode is available only on macOS".to_owned());
        return;
    }
    let developer = environment.home.join("Library/Developer");
    let preferences = environment
        .home
        .join("Library/Preferences/com.apple.dt.Xcode.plist");
    let configured = plist::Value::from_file(&preferences)
        .ok()
        .and_then(|value| {
            Some(
                value
                    .as_dictionary()?
                    .get("IDECustomDerivedDataLocation")?
                    .as_string()?
                    .to_owned(),
            )
        });
    let derived_data = environment.resolve(
        &[],
        vec![(preferences, configured)],
        developer.join("Xcode/DerivedData"),
    );
    if let Some((derived_data, evidence)) = findings.resolved(derived_data) {
        derived_data_entries(&derived_data, &evidence, findings);
    }
    for (path, name, action, impact) in [
        (
            "Xcode/Archives",
            "Archives",
            "Xcode > Window > Organizer",
            "Archives hold builds and symbols of released versions. They cannot be recreated exactly.",
        ),
        (
            "Xcode/iOS DeviceSupport",
            "Device support files",
            "Xcode copies these files again when you connect the device",
            "Debugging on a device needs the files for its system version.",
        ),
        (
            "CoreSimulator/Devices",
            "Simulators",
            "xcrun simctl delete unavailable",
            "Simulators hold the apps and data you installed in them.",
        ),
    ] {
        findings.add(Cache {
            name: name.to_owned(),
            path: developer.join(path),
            evidence: Evidence::new(EvidenceKind::DefaultLocation, "Documented default location"),
            impact: impact.to_owned(),
            action: Action::Native(action.to_owned()),
            category: CandidateCategory::DeveloperState,
            is_expected: |_| true,
            ..Cache::shared("Xcode")
        });
    }
}

fn derived_data_entries(root: &Path, evidence: &Evidence, findings: &mut Findings) {
    findings.expect(root.to_path_buf());
    let mut entries = fs::read_dir(root)
        .into_iter()
        .flatten()
        .flatten()
        .map(|entry| entry.path())
        .collect::<Vec<_>>();
    entries.sort();
    for path in entries {
        let name = path
            .file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .into_owned();
        if is_xcode_shared_cache(&path) {
            findings.add(Cache {
                name: format!("Shared build cache: {name}"),
                path,
                evidence: evidence.clone(),
                impact: "The next builds compile system modules again and take longer.".to_owned(),
                is_expected: is_xcode_shared_cache,
                tools: XCODE_TOOLS,
                ..Cache::shared("Xcode")
            });
        } else if let Some(workspace) = derived_data_workspace(&path) {
            findings.add(Cache {
                name: format!(
                    "Build and index data: {}",
                    workspace
                        .file_stem()
                        .unwrap_or(workspace.as_os_str())
                        .to_string_lossy()
                ),
                path,
                evidence: Evidence::new(
                    EvidenceKind::WorkspaceIdentityMatch,
                    format!("Xcode created it for {}", workspace.display()),
                ),
                impact: "Xcode builds and indexes the project again.".to_owned(),
                shared: false,
                project: workspace.parent().map(Path::to_path_buf),
                is_expected: |path| derived_data_workspace(path).is_some(),
                tools: XCODE_TOOLS,
                ..Cache::shared("Xcode")
            });
        }
    }
}

fn is_xcode_shared_cache(path: &Path) -> bool {
    path.is_dir()
        && path.file_name().is_some_and(|name| {
            [
                "ModuleCache.noindex",
                "SDKStatCaches.noindex",
                "CompilationCache.noindex",
                "SymbolCache.noindex",
            ]
            .iter()
            .any(|known| name == *known)
        })
}

/// The project Xcode recorded when it created a build directory.
fn derived_data_workspace(path: &Path) -> Option<PathBuf> {
    let file = path.join("info.plist");
    let value = plist::Value::from_file(file).ok()?;
    let workspace = value.as_dictionary()?.get("WorkspacePath")?.as_string()?;
    Some(PathBuf::from(workspace))
}

fn homebrew(environment: &Environment, findings: &mut Findings) {
    let default = environment.caches().join("Homebrew");
    if let Some((path, evidence)) =
        findings.resolved(environment.resolve(&["HOMEBREW_CACHE"], Vec::new(), default))
    {
        findings.add(Cache {
            name: "Downloads".to_owned(),
            path,
            evidence,
            impact: "Homebrew downloads files again when you reinstall a package.".to_owned(),
            action: Action::Native("brew cleanup --dry-run".to_owned()),
            is_expected: |path| {
                ["downloads", "api", "Cask"]
                    .iter()
                    .any(|name| path.join(name).is_dir())
            },
            ..Cache::shared("Homebrew")
        });
    }
}

/// Whether a folder directly in `path` fits.
fn has_folder(path: &Path, fits: impl Fn(&Path) -> bool) -> bool {
    fs::read_dir(path).is_ok_and(|entries| {
        entries.flatten().take(256).any(|entry| {
            let path = entry.path();
            path.is_dir() && fits(&path)
        })
    })
}

fn go(environment: &Environment, findings: &mut Findings) {
    // `go env -w` keeps its settings in this file.
    let file = environment
        .variable("GOENV")
        .unwrap_or_else(|| match environment.system {
            System::MacOs => environment.home.join("Library/Application Support/go/env"),
            _ => environment
                .variable("XDG_CONFIG_HOME")
                .unwrap_or_else(|| environment.home.join(".config"))
                .join("go/env"),
        });
    let build = environment.resolve(
        &["GOCACHE"],
        vec![ini_setting(file.clone(), "GOCACHE")],
        environment.caches().join("go-build"),
    );
    if let Some((path, evidence)) = findings.resolved(build) {
        findings.add(Cache {
            name: "Go build cache".to_owned(),
            path,
            evidence,
            impact: "The next Go builds and tests start from scratch and take longer.".to_owned(),
            is_expected: |path| path.join("README").is_file() && path.join("00").is_dir(),
            tools: &["go", "gopls"],
            ..Cache::shared("Go")
        });
    }

    let configured = environment.resolve(
        &["GOMODCACHE"],
        vec![ini_setting(file.clone(), "GOMODCACHE")],
        PathBuf::new(),
    );
    let modules = match configured {
        Ok((path, _)) if path.as_os_str().is_empty() => environment
            .resolve(
                &["GOPATH"],
                vec![ini_setting(file, "GOPATH")],
                environment.home.join("go"),
            )
            // GOPATH can be a list. Go downloads modules to its first folder.
            .map(|(path, evidence)| {
                let first = std::env::split_paths(&path).next().unwrap_or_default();
                (first.join("pkg/mod"), evidence)
            }),
        configured => configured,
    };
    if let Some((path, evidence)) = findings.resolved(modules) {
        findings.add(Cache {
            name: "Go module cache".to_owned(),
            path,
            evidence,
            impact: "Go downloads modules again. Offline builds fail until then.".to_owned(),
            // Go makes the module folders read-only, so removing them directly
            // can stop halfway.
            action: Action::Native("go clean -modcache".to_owned()),
            is_expected: |path| path.join("cache/download").is_dir(),
            ..Cache::shared("Go")
        });
    }
}

fn cocoapods(environment: &Environment, findings: &mut Findings) {
    if environment.system != System::MacOs {
        findings.unresolved("CocoaPods is available only on macOS".to_owned());
        return;
    }
    let own_home = environment.variable("CP_HOME_DIR");
    let default = own_home.as_ref().map_or_else(
        || environment.caches().join("CocoaPods"),
        |home| home.join("cache"),
    );
    let settings = own_home
        .unwrap_or_else(|| environment.home.join(".cocoapods"))
        .join("config.yaml");
    let cache = environment.resolve(
        &["CP_CACHE_DIR"],
        vec![yaml_setting(settings, "cache_root")],
        default,
    );
    if let Some((path, evidence)) = findings.resolved(cache) {
        findings.add(Cache {
            name: "Downloaded pods".to_owned(),
            path: path.join("Pods"),
            evidence,
            impact: "CocoaPods downloads pods again at the next install. Installed projects keep their files."
                .to_owned(),
            is_expected: |path| {
                path.join("VERSION").is_file()
                    && ["Release", "External", "Specs"]
                        .iter()
                        .any(|name| path.join(name).is_dir())
            },
            // CocoaPods runs as a Ruby program.
            tools: &["pod", "ruby"],
            ..Cache::shared("CocoaPods")
        });
    }
}

fn swift_packages(environment: &Environment, findings: &mut Findings) {
    let path = match environment.system {
        System::MacOs => environment.caches().join("org.swift.swiftpm"),
        _ => environment.home.join(".swiftpm/cache"),
    };
    findings.add(Cache {
        name: "Swift package cache".to_owned(),
        path,
        evidence: Evidence::new(EvidenceKind::DefaultLocation, "Documented default location"),
        impact: "Swift and Xcode download packages again. Offline builds can fail until then."
            .to_owned(),
        is_expected: |path| {
            path.join("repositories").is_dir() || path.join("manifests/manifest.db").is_file()
        },
        tools: &[
            "Xcode",
            "xcodebuild",
            "swift",
            "swift-build",
            "swift-package",
            "swift-run",
            "swift-test",
        ],
        ..Cache::shared("Swift packages")
    });
}

/// Only the downloaded packages are offered. The folder also holds programs
/// that `dart pub global activate` installed.
fn pub_cache(environment: &Environment, findings: &mut Findings) {
    let cache = environment.resolve(
        &["PUB_CACHE"],
        Vec::new(),
        environment.home.join(".pub-cache"),
    );
    if let Some((path, evidence)) = findings.resolved(cache) {
        findings.add(Cache {
            name: "Downloaded Dart packages".to_owned(),
            path: path.join("hosted"),
            evidence,
            impact: "Dart and Flutter projects do not build until you run pub get again, which downloads the packages."
                .to_owned(),
            is_expected: |path| {
                has_folder(path, |host| {
                    has_folder(host, |package| package.join("pubspec.yaml").is_file())
                })
            },
            tools: &["dart", "dartvm", "dartaotruntime", "flutter"],
            ..Cache::shared("Dart and Flutter")
        });
    }
}

fn nuget(environment: &Environment, findings: &mut Findings) {
    let configuration = environment.home.join(".nuget/NuGet/NuGet.Config");
    let moved = environment.variable("NUGET_PACKAGES").is_none()
        && settings(&configuration).is_some_and(|content| content.contains("globalPackagesFolder"));
    let packages = if moved {
        Err(format!(
            "{} moves the packages, and DustFril does not read that setting",
            configuration.display()
        ))
    } else {
        environment.resolve(
            &["NUGET_PACKAGES"],
            Vec::new(),
            environment.home.join(".nuget/packages"),
        )
    };
    if let Some((path, evidence)) = findings.resolved(packages) {
        findings.add(Cache {
            name: "NuGet packages".to_owned(),
            path,
            evidence,
            impact: ".NET projects do not build until you restore them again, which downloads the packages."
                .to_owned(),
            is_expected: |path| {
                has_folder(path, |package| {
                    has_folder(package, |version| version.join(".nupkg.metadata").is_file())
                })
            },
            tools: &["dotnet"],
            ..Cache::shared("NuGet")
        });
    }
    let data = environment.home.join(".local/share/NuGet");
    // The documentation names `v3-cache`. Current versions use `http-cache`.
    for folder in ["http-cache", "v3-cache"] {
        let cache = environment.resolve(&["NUGET_HTTP_CACHE_PATH"], Vec::new(), data.join(folder));
        if let Some((path, evidence)) = findings.resolved(cache) {
            findings.add(Cache {
                name: "NuGet download cache".to_owned(),
                path,
                evidence,
                impact: "NuGet downloads package lists again.".to_owned(),
                is_expected: |path| {
                    has_folder(path, |source| {
                        source
                            .file_name()
                            .is_some_and(|name| name.to_string_lossy().contains("$ps:"))
                    })
                },
                tools: &["dotnet"],
                ..Cache::shared("NuGet")
            });
        }
    }
}

fn composer(environment: &Environment, findings: &mut Findings) {
    let own_home = environment.variable("COMPOSER_HOME");
    let default = own_home.as_ref().map_or_else(
        || environment.caches().join("composer"),
        |home| home.join("cache"),
    );
    let settings = own_home
        .unwrap_or_else(|| environment.home.join(".composer"))
        .join("config.json");
    let cache = environment.resolve(
        &["COMPOSER_CACHE_DIR"],
        vec![json_setting(settings, &["config", "cache-dir"])],
        default,
    );
    if let Some((path, evidence)) = findings.resolved(cache) {
        findings.add(Cache {
            name: "Composer cache".to_owned(),
            path,
            evidence,
            impact: "Composer downloads packages again. Installed projects keep their files."
                .to_owned(),
            is_expected: |path| {
                path.join("repo").is_dir()
                    && ["files", "vcs"].iter().any(|name| path.join(name).is_dir())
            },
            tools: &["composer", "php"],
            ..Cache::shared("Composer")
        });
    }
}

/// Only downloads are offered. The folder also holds data that programs saved
/// with `localStorage`, and the history of the interactive prompt.
fn deno(environment: &Environment, findings: &mut Findings) {
    let default = environment
        .variable("XDG_CACHE_HOME")
        .unwrap_or_else(|| environment.caches())
        .join("deno");
    let cache = environment.resolve(&["DENO_DIR"], Vec::new(), default);
    let Some((root, evidence)) = findings.resolved(cache) else {
        return;
    };
    let impact = "Deno downloads modules again. Offline runs fail until then.";
    findings.add(Cache {
        name: "Downloaded Deno modules".to_owned(),
        path: root.join("remote"),
        evidence: evidence.clone(),
        impact: impact.to_owned(),
        is_expected: |path| path.join("https").is_dir() || path.join("http").is_dir(),
        tools: &["deno"],
        ..Cache::shared("Deno")
    });
    findings.add(Cache {
        name: "npm packages for Deno".to_owned(),
        path: root.join("npm"),
        evidence,
        impact: impact.to_owned(),
        is_expected: |path| path.join("registry.npmjs.org").is_dir(),
        tools: &["deno"],
        ..Cache::shared("Deno")
    });
}

/// Environments can link to the packages, so only conda knows what is unused.
fn conda(environment: &Environment, findings: &mut Findings) {
    let settings = environment.home.join(".condarc");
    let (configured, detail) = match environment.variable("CONDA_PKGS_DIRS") {
        Some(list) => (
            list.to_string_lossy()
                .split(',')
                .map(str::to_owned)
                .collect(),
            "Set by CONDA_PKGS_DIRS".to_owned(),
        ),
        None => (
            yaml_paths(&settings, "pkgs_dirs"),
            format!("Set in {}", settings.display()),
        ),
    };
    let mut folders = Vec::new();
    for value in &configured {
        match environment.expand(value.trim()) {
            Some(path) => folders.push(path),
            None => findings.unresolved(format!(
                "conda uses the location {value}, which DustFril cannot resolve"
            )),
        }
    }
    let evidence = if configured.is_empty() {
        // An installation keeps its packages beside its programs.
        let installed = environment
            .search_path()
            .into_iter()
            .filter_map(|folder| fs::canonicalize(folder.join("conda")).ok())
            .filter_map(|program| Some(program.parent()?.parent()?.to_path_buf()));
        let usual = [
            "miniconda3",
            "miniforge3",
            "anaconda3",
            "miniconda",
            ".conda",
        ]
        .map(|name| environment.home.join(name));
        folders.extend(installed.chain(usual).map(|root| root.join("pkgs")));
        Evidence::new(EvidenceKind::DefaultLocation, "Beside an installed conda")
    } else {
        Evidence::new(EvidenceKind::ConfiguredLocation, detail)
    };
    for path in folders {
        findings.add(Cache {
            name: "conda packages".to_owned(),
            path,
            evidence: evidence.clone(),
            impact: "conda downloads packages again when you create an environment. Environments can link to these files."
                .to_owned(),
            action: Action::Native("conda clean --packages --tarballs".to_owned()),
            // conda recognizes its own package folders by this file.
            is_expected: |path| path.join("urls.txt").is_file(),
            ..Cache::shared("conda")
        });
    }
}

fn android(environment: &Environment, findings: &mut Findings) {
    let user = environment.variable("ANDROID_USER_HOME");
    let devices = environment.resolve(
        &["ANDROID_AVD_HOME"],
        Vec::new(),
        user.unwrap_or_else(|| environment.home.join(".android"))
            .join("avd"),
    );
    if let Some((path, evidence)) = findings.resolved(devices) {
        findings.add(Cache {
            name: "Virtual devices".to_owned(),
            path,
            evidence,
            impact: "Virtual devices hold the apps and data you installed in them.".to_owned(),
            action: Action::Native("Android Studio > Device Manager".to_owned()),
            category: CandidateCategory::DeveloperState,
            is_expected: |path| {
                has_folder(path, |device| {
                    device
                        .extension()
                        .is_some_and(|extension| extension == "avd")
                })
            },
            ..Cache::shared("Android")
        });
    }

    let sdk = environment.resolve(
        &["ANDROID_HOME"],
        Vec::new(),
        environment.home.join(match environment.system {
            System::MacOs => "Library/Android/sdk",
            _ => "Android/Sdk",
        }),
    );
    if let Some((path, evidence)) = findings.resolved(sdk) {
        findings.add(Cache {
            name: "System images of virtual devices".to_owned(),
            path: path.join("system-images"),
            evidence,
            impact: "A virtual device does not start without its system image.".to_owned(),
            action: Action::Native("sdkmanager --uninstall".to_owned()),
            category: CandidateCategory::DeveloperState,
            is_expected: |path| {
                has_folder(path, |version| {
                    version
                        .file_name()
                        .is_some_and(|name| name.to_string_lossy().starts_with("android-"))
                })
            },
            ..Cache::shared("Android")
        });
    }

    if environment.system != System::MacOs {
        return;
    }
    let mut versions = fs::read_dir(environment.caches().join("Google"))
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|entry| Some((entry.path(), entry.file_name().into_string().ok()?)))
        .filter(|(_, name)| name.starts_with("AndroidStudio"))
        .collect::<Vec<_>>();
    versions.sort();
    for (path, name) in versions {
        findings.add(Cache {
            name,
            path,
            evidence: Evidence::new(EvidenceKind::DefaultLocation, "Documented default location"),
            impact: "Android Studio indexes projects again. The folder also holds Local History, which can bring back changes that are not in Git."
                .to_owned(),
            action: Action::Native("Android Studio > File > Invalidate Caches".to_owned()),
            is_expected: |path| ["caches", "index"].iter().any(|name| path.join(name).is_dir()),
            ..Cache::shared("Android")
        });
    }
}
