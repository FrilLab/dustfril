//! Optional runs of analyzers the user installed: Knip and cargo-machete.
//!
//! DustFril never installs or updates them and never passes an option that
//! changes files. The user sees the exact command before it can run once.

use std::{
    collections::HashMap,
    fs,
    path::{Path, PathBuf},
    process::Command,
    sync::{Mutex, OnceLock},
    time::{Duration, Instant, SystemTime},
};

use serde_json::Value;

use crate::{
    caches::Environment,
    error::{DustError, DustResult},
    models::{Analyzer, AnalyzerOption, AnalyzerPlan, AnalyzerReport, PossiblyUnused},
    operation::CancellationToken,
    process::{self, Limits},
    review::random_token,
};

const TIMEOUT: Duration = Duration::from_secs(120);
const MAX_OUTPUT_BYTES: u64 = 8 * 1024 * 1024;
const PLAN_LIFETIME: Duration = Duration::from_secs(10 * 60);
const SANDBOX: &str = "/usr/bin/sandbox-exec";

struct Tool {
    analyzer: Analyzer,
    name: &'static str,
    program: &'static str,
    manifest: &'static str,
    arguments: &'static [&'static str],
    manual_command: &'static str,
    documentation: &'static str,
    parse: fn(&str, &Path) -> Option<Vec<PossiblyUnused>>,
    /// Exit codes that come with a usable report.
    success: &'static [i32],
}

const TOOLS: &[Tool] = &[
    Tool {
        analyzer: Analyzer::Knip,
        name: "Knip",
        program: "knip",
        manifest: "package.json",
        arguments: &[
            "--reporter",
            "json",
            "--no-progress",
            "--no-exit-code",
            "--include",
            "dependencies",
        ],
        manual_command: "knip --include dependencies",
        documentation: "https://knip.dev/",
        parse: parse_knip,
        success: &[0],
    },
    Tool {
        analyzer: Analyzer::CargoMachete,
        name: "cargo-machete",
        program: "cargo-machete",
        manifest: "Cargo.toml",
        arguments: &["--json", "--skip-target-dir", "."],
        manual_command: "cargo machete",
        documentation: "https://github.com/bnjbvr/cargo-machete",
        parse: parse_machete,
        // 1 means that something was found.
        success: &[0, 1],
    },
];

/// Places in the home folder that hold passwords, keys, tokens, and messages.
const PRIVATE_LOCATIONS: &[&str] = &[
    ".ssh",
    ".gnupg",
    ".password-store",
    ".aws",
    ".azure",
    ".kube",
    ".docker",
    ".config/gh",
    ".config/gcloud",
    ".git-credentials",
    ".netrc",
    ".npmrc",
    ".pypirc",
    ".cargo/credentials",
    ".cargo/credentials.toml",
    ".gem/credentials",
    ".m2/settings.xml",
    ".gradle/gradle.properties",
    "Library/Keychains",
    "Library/Cookies",
    "Library/Safari",
    "Library/Mail",
    "Library/Messages",
    "Library/Containers",
    "Library/Group Containers",
    "Library/Application Support/Google",
    "Library/Application Support/Firefox",
    "Library/Application Support/BraveSoftware",
    "Library/Application Support/Microsoft Edge",
];

struct StoredPlan {
    plan: AnalyzerPlan,
    tool: &'static Tool,
    executable: PathBuf,
    identity: Option<(u64, Option<SystemTime>)>,
    search_path: Vec<PathBuf>,
    temporary: PathBuf,
    created: Instant,
}

fn plans() -> &'static Mutex<HashMap<String, StoredPlan>> {
    static PLANS: OnceLock<Mutex<HashMap<String, StoredPlan>>> = OnceLock::new();
    PLANS.get_or_init(Mutex::default)
}

pub(crate) fn options(root: &Path) -> DustResult<Vec<AnalyzerOption>> {
    let environment = Environment::current().ok_or_else(|| {
        DustError::Preferences("the home directory could not be determined".to_owned())
    })?;
    options_in(&environment, root)
}

/// Analyzers that fit the project. Looking for them starts nothing.
pub(super) fn options_in(
    environment: &Environment,
    root: &Path,
) -> DustResult<Vec<AnalyzerOption>> {
    let root = fs::canonicalize(root)?;
    let mut stored = plans().lock().unwrap_or_else(|error| error.into_inner());
    stored.retain(|_, plan| plan.created.elapsed() < PLAN_LIFETIME);
    Ok(TOOLS
        .iter()
        .filter(|tool| root.join(tool.manifest).is_file())
        .map(|tool| {
            let plan = locate(environment, &root, tool).map(|(executable, in_project)| {
                let plan = plan(environment, &root, tool, executable, in_project);
                let shown = plan.plan.clone();
                stored.insert(shown.token.clone(), plan);
                shown
            });
            AnalyzerOption {
                analyzer: tool.analyzer,
                name: tool.name.to_owned(),
                manual_command: tool.manual_command.to_owned(),
                documentation: tool.documentation.to_owned(),
                plan,
            }
        })
        .collect())
}

/// The project's own copy first, as its package manager would choose.
fn locate(environment: &Environment, root: &Path, tool: &Tool) -> Option<(PathBuf, bool)> {
    let own = root.join("node_modules/.bin").join(tool.program);
    if tool.analyzer == Analyzer::Knip
        && fs::canonicalize(&own).is_ok_and(|path| path.starts_with(root) && path.is_file())
    {
        return Some((own, true));
    }
    environment
        .search_path()
        .into_iter()
        .map(|directory| directory.join(tool.program))
        .find(|path| path.is_file())
        .map(|path| (path, false))
}

fn plan(
    environment: &Environment,
    root: &Path,
    tool: &'static Tool,
    executable: PathBuf,
    in_project: bool,
) -> StoredPlan {
    let token = random_token();
    let temporary = std::env::temp_dir();
    let temporary = fs::canonicalize(&temporary)
        .unwrap_or(temporary)
        .join(format!("dustfril-{token}"));
    let restricted = cfg!(target_os = "macos") && Path::new(SANDBOX).is_file();
    let mut command = Vec::new();
    if restricted {
        let home = fs::canonicalize(&environment.home).unwrap_or(environment.home.clone());
        command.extend([
            SANDBOX.to_owned(),
            "-D".to_owned(),
            format!("TEMPORARY={}", temporary.display()),
            "-D".to_owned(),
            format!("HOME={}", home.display()),
            "-p".to_owned(),
            sandbox_profile(),
        ]);
    }
    command.push(executable.display().to_string());
    command.extend(tool.arguments.iter().map(|argument| (*argument).to_owned()));
    StoredPlan {
        identity: identity(&executable),
        plan: AnalyzerPlan {
            token,
            command,
            directory: root.to_path_buf(),
            restricted,
            // Knip loads configuration files that can contain code.
            runs_project_code: in_project || tool.analyzer == Analyzer::Knip,
            timeout_seconds: TIMEOUT.as_secs(),
        },
        tool,
        executable,
        search_path: environment.search_path(),
        temporary,
        created: Instant::now(),
    }
}

/// No network, no changes, no secrets, and no way to ask another program that
/// is not restricted to do any of it.
fn sandbox_profile() -> String {
    let private: String = PRIVATE_LOCATIONS
        .iter()
        .map(|path| format!("(subpath (string-append (param \"HOME\") \"/{path}\"))"))
        .collect();
    [
        "(version 1)(allow default)(deny network*)(deny lsopen)(deny appleevent-send)",
        "(deny mach-lookup (global-name \"com.apple.SecurityServer\") (global-name \"com.apple.securityd.xpc\") (global-name \"com.apple.pasteboard.1\"))",
        "(deny file-write* (require-not (require-any (subpath \"/dev\") (subpath (param \"TEMPORARY\")))))",
        &format!("(deny file-read* {private})"),
    ]
    .concat()
}

fn identity(path: &Path) -> Option<(u64, Option<SystemTime>)> {
    let metadata = fs::metadata(path).ok()?;
    Some((metadata.len(), metadata.modified().ok()))
}

/// Runs a shown command once. `trusted` is the user's statement that the
/// project may run code.
pub(crate) fn run(
    token: &str,
    trusted: bool,
    cancellation: &CancellationToken,
) -> DustResult<AnalyzerReport> {
    if !trusted {
        return Err(DustError::Analyzer(
            "the project was not confirmed as trusted".to_owned(),
        ));
    }
    let stored = plans()
        .lock()
        .unwrap_or_else(|error| error.into_inner())
        .remove(token)
        .filter(|plan| plan.created.elapsed() < PLAN_LIFETIME)
        .ok_or_else(|| {
            DustError::StaleReview("this command expired or was already used".to_owned())
        })?;
    if !stored.plan.restricted {
        return Err(DustError::Analyzer(
            "this system offers no way to keep the analyzer from the network and your files. Run the command yourself if you trust the project"
                .to_owned(),
        ));
    }
    if stored.identity.is_none() || identity(&stored.executable) != stored.identity {
        return Err(DustError::StaleReview(
            "the analyzer changed after it was shown".to_owned(),
        ));
    }

    let started = Instant::now();
    fs::create_dir(&stored.temporary)?;
    // Only what the program needs. Tokens in the user's environment stay out.
    let mut command = Command::new(&stored.plan.command[0]);
    command
        .args(&stored.plan.command[1..])
        .current_dir(&stored.plan.directory)
        .env_clear()
        .env(
            "PATH",
            std::env::join_paths(&stored.search_path).unwrap_or_default(),
        )
        .env("HOME", &stored.temporary)
        .env("TMPDIR", &stored.temporary)
        .env("LANG", "en_US.UTF-8")
        .env("NO_COLOR", "1");
    let finished = process::run(
        &mut command,
        &Limits {
            timeout: TIMEOUT,
            output_bytes: MAX_OUTPUT_BYTES,
        },
        cancellation,
    );
    let _ = fs::remove_dir_all(&stored.temporary);
    if cancellation.is_cancelled() {
        return Err(DustError::Cancelled);
    }

    let finished = finished.map_err(DustError::Analyzer)?;
    let explain = |problem: &str| {
        let detail = finished
            .stderr
            .lines()
            .map(str::trim)
            .find(|line| !line.is_empty())
            .unwrap_or("It printed no explanation.");
        DustError::Analyzer(format!(
            "{} {problem}: {}",
            stored.tool.name,
            detail.chars().take(300).collect::<String>()
        ))
    };
    if !finished
        .status
        .code()
        .is_some_and(|code| stored.tool.success.contains(&code))
    {
        return Err(explain("failed"));
    }
    let findings = (stored.tool.parse)(&finished.stdout, &stored.plan.directory)
        .ok_or_else(|| explain("did not print a report this version of DustFril understands"))?;
    let mut warnings = Vec::new();
    if !finished.stderr.trim().is_empty() {
        warnings.push(format!(
            "{} reported problems, so the result may be incomplete.",
            stored.tool.name
        ));
    }
    Ok(AnalyzerReport {
        analyzer: stored.tool.analyzer,
        command: stored.plan.command,
        findings,
        warnings,
        elapsed_ms: u64::try_from(started.elapsed().as_millis()).unwrap_or(u64::MAX),
    })
}

/// The report is the last line, after anything project code printed.
fn report_line(output: &str) -> Option<Value> {
    serde_json::from_str(output.trim())
        .ok()
        .or_else(|| serde_json::from_str(output.trim().lines().last()?).ok())
}

fn parse_knip(output: &str, _root: &Path) -> Option<Vec<PossiblyUnused>> {
    let report = report_line(output)?;
    let mut findings = Vec::new();
    for issue in report.get("issues")?.as_array()? {
        let manifest = issue.get("file")?.as_str()?;
        for table in [
            "dependencies",
            "devDependencies",
            "optionalPeerDependencies",
        ] {
            for item in issue
                .get(table)
                .and_then(Value::as_array)
                .into_iter()
                .flatten()
            {
                findings.push(PossiblyUnused {
                    package: item.get("name")?.as_str()?.to_owned(),
                    manifest: manifest.to_owned(),
                    table: table.to_owned(),
                });
            }
        }
    }
    Some(findings)
}

fn parse_machete(output: &str, root: &Path) -> Option<Vec<PossiblyUnused>> {
    let report = report_line(output)?;
    let report = report.as_object()?;
    // An empty object means that nothing was found.
    if report.is_empty() {
        return Some(Vec::new());
    }
    let mut findings = Vec::new();
    for package in report.get("crates")?.as_array()? {
        let manifest = Path::new(package.get("manifest_path")?.as_str()?);
        let manifest = manifest
            .strip_prefix(root)
            .or_else(|_| manifest.strip_prefix("."))
            .unwrap_or(manifest)
            .display()
            .to_string();
        for (field, table) in [
            ("unused", "dependencies"),
            ("unused_build", "build-dependencies"),
        ] {
            for name in package
                .get(field)
                .and_then(Value::as_array)
                .into_iter()
                .flatten()
            {
                findings.push(PossiblyUnused {
                    package: name.as_str()?.to_owned(),
                    manifest: manifest.clone(),
                    table: table.to_owned(),
                });
            }
        }
    }
    Some(findings)
}
