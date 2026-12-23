//! Read-only detection of tools that are using a cleanup candidate.
//!
//! A positive answer blocks cleanup. The absence of evidence is reported as
//! "not observed", never as proof that nothing uses the item.

use std::{
    fs::File,
    path::{Path, PathBuf},
    process::{Command, Stdio},
    sync::mpsc,
    time::Duration,
};

use fs2::FileExt;
use walkdir::WalkDir;

use crate::models::UseState;

const INSPECTION_TIMEOUT: Duration = Duration::from_secs(8);

/// Tools whose presence in a project directory means its generated output is
/// in use. Shells and editors are deliberately absent.
const PROJECT_TOOLS: &[&str] = &[
    "beam.smp",
    "bun",
    "cargo",
    "cmake",
    "dart",
    "deno",
    "dotnet",
    "esbuild",
    "flutter",
    "go",
    "gradle",
    "java",
    "make",
    "mix",
    "mvn",
    "next-server",
    "ninja",
    "node",
    "npm",
    "php",
    "pnpm",
    "pytest",
    "python",
    "python3",
    "rustc",
    "swift",
    "swift-build",
    "turbo",
    "uv",
    "vite",
    "xcodebuild",
    "yarn",
    "zig",
];

#[derive(Debug, Clone, Default, PartialEq, Eq)]
struct ObservedProcess {
    pid: u32,
    command: String,
    directory: Option<PathBuf>,
    executables: Vec<PathBuf>,
}

/// One snapshot of the current user's processes.
#[derive(Debug, Clone)]
pub(crate) struct ProcessSnapshot(Result<Vec<ObservedProcess>, String>);

impl ProcessSnapshot {
    pub(crate) fn capture() -> Self {
        Self(capture_processes())
    }

    #[cfg(test)]
    pub(crate) fn empty() -> Self {
        Self(Ok(Vec::new()))
    }

    /// One program running from `executable`.
    #[cfg(test)]
    pub(crate) fn running(executable: &Path) -> Self {
        Self(Ok(vec![ObservedProcess {
            pid: 1,
            command: "fixture".to_owned(),
            directory: None,
            executables: vec![executable.to_path_buf()],
        }]))
    }

    #[cfg(test)]
    pub(crate) fn failed(reason: &str) -> Self {
        Self(Err(reason.to_owned()))
    }

    /// Checks whether anything is using `path`. `project` widens the check to
    /// development tools working anywhere in the owning project, and `tools`
    /// names programs that use a shared cache from any directory.
    pub(crate) fn use_of(&self, path: &Path, project: Option<&Path>, tools: &[&str]) -> UseState {
        if let Some(lock) = held_build_lock(path) {
            return UseState::Active(format!("a build holds {}", lock.display()));
        }
        let processes = match &self.0 {
            Ok(processes) => processes,
            Err(reason) => return UseState::Unknown(reason.clone()),
        };
        let own = std::process::id();

        for process in processes.iter().filter(|process| process.pid != own) {
            let describe = |what: &str| {
                UseState::Active(format!("{} (pid {}) {what}", process.command, process.pid))
            };
            if process
                .executables
                .iter()
                .any(|file| file.starts_with(path))
            {
                return describe("is running from it");
            }
            if let Some(directory) = &process.directory {
                if directory.starts_with(path) {
                    return describe("is working inside it");
                }
                if project.is_some_and(|project| directory.starts_with(project))
                    && matches_tool(&process.command, PROJECT_TOOLS)
                {
                    return describe("is running in the project");
                }
            }
            if matches_tool(&process.command, tools) {
                return describe("is running and may use this cache");
            }
        }

        UseState::NotObserved
    }
}

fn matches_tool(command: &str, tools: &[&str]) -> bool {
    tools.iter().any(|tool| command.eq_ignore_ascii_case(tool))
}

/// Cargo holds an advisory lock on these files for the whole build.
fn held_build_lock(path: &Path) -> Option<PathBuf> {
    WalkDir::new(path)
        .max_depth(3)
        .follow_links(false)
        .into_iter()
        // Lock files sit beside profile output, never inside these trees.
        .filter_entry(|entry| {
            !matches!(
                entry.file_name().to_str(),
                Some("deps" | "build" | "incremental" | ".fingerprint" | "node_modules")
            )
        })
        .flatten()
        .filter(|entry| {
            entry.file_type().is_file()
                && matches!(
                    entry.file_name().to_str(),
                    Some(".cargo-lock" | ".cargo-build-lock" | ".cargo-artifact-lock")
                )
        })
        .find(|entry| {
            File::open(entry.path()).is_ok_and(|file| match file.try_lock_exclusive() {
                Ok(()) => {
                    let _ = FileExt::unlock(&file);
                    false
                }
                Err(error) => error.kind() == fs2::lock_contended_error().kind(),
            })
        })
        .map(|entry| entry.into_path())
}

#[cfg(target_os = "macos")]
fn capture_processes() -> Result<Vec<ObservedProcess>, String> {
    let user = rustix_user_id();
    let output = run_bounded(
        Command::new("/usr/sbin/lsof").args(["-nP", "-w", "-u", &user, "-d", "cwd,txt", "-Fpcfn"]),
    )?;
    // `lsof` exits with 1 when any process vanished, even with useful output.
    let processes = parse_lsof(&output);
    if processes.is_empty() {
        return Err("running processes could not be listed".to_owned());
    }
    Ok(processes)
}

#[cfg(target_os = "macos")]
fn rustix_user_id() -> String {
    // SAFETY: `getuid` has no preconditions and cannot fail.
    unsafe { libc::getuid() }.to_string()
}

#[cfg(target_os = "linux")]
fn capture_processes() -> Result<Vec<ObservedProcess>, String> {
    let entries = std::fs::read_dir("/proc")
        .map_err(|error| format!("running processes could not be listed: {error}"))?;
    Ok(entries
        .flatten()
        .filter_map(|entry| {
            let pid = entry.file_name().to_str()?.parse().ok()?;
            let root = entry.path();
            Some(ObservedProcess {
                pid,
                command: std::fs::read_to_string(root.join("comm"))
                    .ok()?
                    .trim()
                    .to_owned(),
                // Unreadable for other users' processes, which is expected.
                directory: std::fs::read_link(root.join("cwd")).ok(),
                executables: std::fs::read_link(root.join("exe")).into_iter().collect(),
            })
        })
        .collect())
}

#[cfg(not(any(target_os = "macos", target_os = "linux")))]
fn capture_processes() -> Result<Vec<ObservedProcess>, String> {
    Err("active-use detection is not supported on this platform".to_owned())
}

#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
fn parse_lsof(output: &str) -> Vec<ObservedProcess> {
    let mut processes = Vec::<ObservedProcess>::new();
    let mut is_directory = false;
    for line in output.lines() {
        let Some((field, value)) = line.split_at_checked(1) else {
            continue;
        };
        if field == "p" {
            processes.push(ObservedProcess {
                pid: value.parse().unwrap_or_default(),
                ..ObservedProcess::default()
            });
            continue;
        }
        let Some(process) = processes.last_mut() else {
            continue;
        };
        match field {
            "c" => process.command = value.to_owned(),
            "f" => is_directory = value == "cwd",
            "n" if is_directory => process.directory = Some(PathBuf::from(value)),
            "n" => process.executables.push(PathBuf::from(value)),
            _ => {}
        }
    }
    processes
}

/// Runs a fixed system tool without a shell and gives up after a deadline.
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
fn run_bounded(command: &mut Command) -> Result<String, String> {
    let program = command.get_program().to_string_lossy().into_owned();
    let mut child = command
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|error| format!("{program} could not start: {error}"))?;
    let mut stdout = child.stdout.take().expect("stdout is piped");
    let (sender, receiver) = mpsc::channel();
    std::thread::spawn(move || {
        let mut bytes = Vec::new();
        let read = std::io::Read::read_to_end(&mut stdout, &mut bytes).map(|_| bytes);
        let _ = sender.send(read);
    });
    let outcome = receiver.recv_timeout(INSPECTION_TIMEOUT);
    if outcome.is_err() {
        let _ = child.kill();
    }
    let _ = child.wait();
    match outcome {
        Ok(Ok(bytes)) => Ok(String::from_utf8_lossy(&bytes).into_owned()),
        Ok(Err(error)) => Err(format!("{program} output could not be read: {error}")),
        Err(_) => Err(format!("{program} did not finish in time")),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const SAMPLE: &str = "p10\ncnode\nfcwd\nn/work/app\nftxt\nn/opt/bin/node\n\
                          p11\nczsh\nfcwd\nn/work/other\n\
                          p12\ncdemo\nfcwd\nn/\nftxt\nn/work/rust/target/debug/demo\n";

    fn snapshot() -> ProcessSnapshot {
        ProcessSnapshot(Ok(parse_lsof(SAMPLE)))
    }

    fn is_active(state: &UseState) -> bool {
        matches!(state, UseState::Active(_))
    }

    #[test]
    fn a_dev_server_in_the_project_blocks_its_artifacts() {
        let state = snapshot().use_of(
            Path::new("/work/app/node_modules"),
            Some(Path::new("/work/app")),
            &[],
        );
        assert_eq!(
            state,
            UseState::Active("node (pid 10) is running in the project".to_owned())
        );
    }

    #[test]
    fn a_shell_in_the_project_does_not_block_it() {
        let state = snapshot().use_of(
            Path::new("/work/other/target"),
            Some(Path::new("/work/other")),
            &[],
        );
        assert_eq!(state, UseState::NotObserved);
    }

    #[test]
    fn a_program_running_from_the_artifact_blocks_it() {
        assert!(is_active(&snapshot().use_of(
            Path::new("/work/rust/target"),
            None,
            &[]
        )));
        // A sibling with a shared name prefix is a different path.
        assert_eq!(
            snapshot().use_of(Path::new("/work/rust/targ"), None, &[]),
            UseState::NotObserved
        );
    }

    #[test]
    fn a_running_tool_blocks_its_shared_cache() {
        assert!(is_active(&snapshot().use_of(
            Path::new("/cache"),
            None,
            &["node"]
        )));
    }

    #[test]
    fn a_failed_inspection_is_unknown_rather_than_inactive() {
        let state =
            ProcessSnapshot(Err("denied".to_owned())).use_of(Path::new("/cache"), None, &[]);
        assert_eq!(state, UseState::Unknown("denied".to_owned()));
    }

    #[test]
    fn a_held_cargo_lock_is_active_and_a_released_one_is_not() {
        let root = tempfile::tempdir().unwrap();
        let debug = root.path().join("debug");
        std::fs::create_dir(&debug).unwrap();
        let lock = File::create(debug.join(".cargo-lock")).unwrap();
        lock.lock_exclusive().unwrap();

        assert!(is_active(&ProcessSnapshot::empty().use_of(
            root.path(),
            None,
            &[]
        )));
        FileExt::unlock(&lock).unwrap();
        assert_eq!(
            ProcessSnapshot::empty().use_of(root.path(), None, &[]),
            UseState::NotObserved
        );
    }

    #[cfg(any(target_os = "macos", target_os = "linux"))]
    #[test]
    fn the_platform_snapshot_sees_a_real_child_process() {
        let root = tempfile::tempdir().unwrap();
        let directory = std::fs::canonicalize(root.path()).unwrap();
        let mut child = Command::new("/bin/sleep")
            .arg("30")
            .current_dir(&directory)
            .spawn()
            .unwrap();

        let state = ProcessSnapshot::capture().use_of(&directory, None, &[]);
        child.kill().unwrap();
        child.wait().unwrap();

        assert!(is_active(&state), "{state:?}");
    }
}
