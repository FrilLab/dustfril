//! Asks a local Docker daemon for its own disk usage.
//!
//! Only the read-only commands `docker context ls` and `docker system df` are
//! run. Docker is never started, and nothing in it is changed.

use std::{
    collections::HashSet,
    path::{Path, PathBuf},
    process::Command,
    time::Duration,
};

use serde_json::Value;

use crate::{
    caches::{Environment, System},
    fs::measure_directory_with,
    models::{
        DockerContext, DockerItem, DockerKind, DockerReport, DockerTotal, DockerUsage, HostDisk,
        NativeCommand,
    },
    operation::CancellationToken,
    process::{self, Limits},
};

const MAX_ITEMS: usize = 200;
/// Measuring volumes can take Docker a while.
const USAGE_LIMITS: Limits = Limits {
    timeout: Duration::from_secs(120),
    output_bytes: 16 * 1024 * 1024,
};
const CONTEXT_LIMITS: Limits = Limits {
    timeout: Duration::from_secs(10),
    output_bytes: 1024 * 1024,
};
const FORMAT: &str = "{{json .}}";

/// Reports the usage of `context`, or of the current one when it is `None`.
pub(crate) fn report(
    environment: &Environment,
    context: Option<&str>,
    cancellation: &CancellationToken,
) -> DockerReport {
    let mut report = DockerReport {
        disks: disks(environment, cancellation),
        ..DockerReport::default()
    };
    let Some(program) = environment
        .search_path()
        .into_iter()
        .map(|directory| directory.join("docker"))
        .find(|path| path.is_file())
    else {
        report.problem = Some("The docker command was not found.".to_owned());
        return report;
    };

    let contexts = match contexts(environment, &program, cancellation) {
        Ok(contexts) => contexts,
        Err(problem) => {
            report.problem = Some(problem);
            return report;
        }
    };
    let chosen = contexts.iter().find(|(known, _)| match context {
        Some(name) => known.name == name,
        None => known.current,
    });
    match chosen {
        None => report.problem = Some("Docker has no such context.".to_owned()),
        Some((context, None)) => {
            report.problem = Some(format!(
                "The context {} is not a socket on this computer, so its storage is not counted here.",
                context.name
            ));
        }
        // The checked socket itself is used. A context could change meanwhile.
        Some((context, Some(socket))) => match usage(environment, &program, socket, cancellation) {
            Ok(mut usage) => {
                usage.context.clone_from(&context.name);
                report.usage = Some(usage);
                report.commands = commands(&context.name);
            }
            Err(problem) => report.problem = Some(problem),
        },
    }
    report.contexts = contexts.into_iter().map(|(context, _)| context).collect();
    report
}

/// Docker gets the home folder, for its contexts, and no other secrets.
fn command(environment: &Environment, program: &Path, variables: &[&str]) -> Command {
    let mut command = Command::new(program);
    command.env_clear().env("HOME", &environment.home);
    if let Ok(path) = std::env::join_paths(environment.search_path()) {
        command.env("PATH", path);
    }
    for name in variables {
        if let Some(value) = environment.variables.get(*name) {
            command.env(name, value);
        }
    }
    command
}

/// Contexts with their socket when it is on this computer.
fn contexts(
    environment: &Environment,
    program: &Path,
    cancellation: &CancellationToken,
) -> Result<Vec<(DockerContext, Option<String>)>, String> {
    let variables = ["DOCKER_CONFIG", "DOCKER_CONTEXT", "DOCKER_HOST"];
    let output = run(
        command(environment, program, &variables).args(["context", "ls", "--format", FORMAT]),
        &CONTEXT_LIMITS,
        cancellation,
    )?;
    Ok(output
        .lines()
        .filter_map(|line| serde_json::from_str::<Value>(line).ok())
        .filter_map(|line| {
            let socket =
                text(&line, "DockerEndpoint").filter(|endpoint| endpoint.starts_with("unix:///"));
            Some((
                DockerContext {
                    name: text(&line, "Name")?,
                    current: text(&line, "Current").as_deref() == Some("true"),
                    local: socket.is_some(),
                },
                socket,
            ))
        })
        .collect())
}

fn usage(
    environment: &Environment,
    program: &Path,
    socket: &str,
    cancellation: &CancellationToken,
) -> Result<DockerUsage, String> {
    let ask = |verbose: bool| {
        let mut command = command(environment, program, &["DOCKER_CONFIG"]);
        command.args(["--host", socket, "system", "df", "--format", FORMAT]);
        if verbose {
            command.arg("--verbose");
        }
        run(&mut command, &USAGE_LIMITS, cancellation)
    };
    const UNKNOWN: &str = "Docker answered in a form that DustFril does not understand.";

    // Docker refuses a second question while it measures.
    let totals: Vec<_> = ask(false)?
        .lines()
        .filter_map(|line| serde_json::from_str::<Value>(line).ok())
        .filter_map(|line| total(&line))
        .collect();
    if totals.is_empty() {
        return Err(UNKNOWN.to_owned());
    }
    let details: Value = serde_json::from_str(ask(true)?.trim()).map_err(|_| UNKNOWN.to_owned())?;
    let mut items: Vec<_> = [
        ("Images", DockerKind::Image),
        ("Containers", DockerKind::Container),
        ("Volumes", DockerKind::Volume),
        ("BuildCache", DockerKind::BuildCache),
    ]
    .into_iter()
    .flat_map(|(field, kind)| {
        details[field]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(move |entry| item(kind, entry))
    })
    .collect();
    items.sort_by(|left, right| {
        right
            .bytes
            .cmp(&left.bytes)
            .then_with(|| left.name.cmp(&right.name))
    });
    let omitted = items.len().saturating_sub(MAX_ITEMS);
    items.truncate(MAX_ITEMS);
    Ok(DockerUsage {
        context: String::new(),
        totals,
        items,
        omitted,
    })
}

fn run(
    command: &mut Command,
    limits: &Limits,
    cancellation: &CancellationToken,
) -> Result<String, String> {
    let finished = process::run(command, limits, cancellation)?;
    if finished.status.success() {
        return Ok(finished.stdout);
    }
    let reason = finished.stderr.lines().next().unwrap_or_default().trim();
    Err(
        if [
            "Cannot connect",
            "failed to connect",
            "Is the docker daemon running",
        ]
        .iter()
        .any(|known| finished.stderr.contains(known))
        {
            "Docker is not running in this context. DustFril does not start it.".to_owned()
        } else {
            format!("Docker reported an error: {reason}")
        },
    )
}

/// Docker prints numbers and booleans as text in most versions.
fn text(value: &Value, field: &str) -> Option<String> {
    match value.get(field)? {
        Value::String(text) => Some(text.clone()),
        Value::Bool(flag) => Some(flag.to_string()),
        Value::Number(number) => Some(number.to_string()),
        _ => None,
    }
}

fn total(line: &Value) -> Option<DockerTotal> {
    let number = |field| text(line, field).and_then(|text| text.parse().ok());
    Some(DockerTotal {
        kind: match text(line, "Type")?.as_str() {
            "Images" => DockerKind::Image,
            "Containers" => DockerKind::Container,
            "Local Volumes" => DockerKind::Volume,
            "Build Cache" => DockerKind::BuildCache,
            _ => return None,
        },
        count: number("TotalCount")?,
        active: number("Active")?,
        bytes: size(line, "Size"),
        reclaimable_bytes: size(line, "Reclaimable"),
    })
}

fn item(kind: DockerKind, entry: &Value) -> Option<DockerItem> {
    let field = |name| text(entry, name).filter(|text| !text.is_empty());
    // An unknown count is treated as use.
    let used = |name| field(name).as_deref() != Some("0");
    let (name, in_use, detail) = match kind {
        DockerKind::Image => {
            let id = field("ID")?;
            let name = match (field("Repository"), field("Tag")) {
                (Some(repository), Some(tag)) if repository != "<none>" => {
                    format!("{repository}:{tag}")
                }
                _ => format!("Untagged {id}"),
            };
            (name, used("Containers"), field("CreatedSince"))
        }
        DockerKind::Container => (
            field("Names").or_else(|| field("ID"))?,
            field("State").is_none_or(|state| state != "exited" && state != "created"),
            Some(
                [field("Image"), field("Status")]
                    .into_iter()
                    .flatten()
                    .collect::<Vec<_>>()
                    .join(", "),
            ),
        ),
        DockerKind::Volume => (field("Name")?, used("Links"), None),
        DockerKind::BuildCache => (
            field("Description").or_else(|| field("ID"))?,
            field("InUse").as_deref() != Some("false"),
            field("LastUsedSince").map(|since| format!("Last used {since}")),
        ),
    };
    Some(DockerItem {
        kind,
        name,
        bytes: size(entry, "Size"),
        shared_bytes: size(entry, "SharedSize"),
        in_use,
        detail: detail.unwrap_or_default(),
    })
}

/// Reads sizes such as `1.23GB (45%)`. Docker counts in steps of 1000.
fn size(value: &Value, field: &str) -> Option<u64> {
    let text = text(value, field)?;
    let text = text.split_whitespace().next()?;
    let digits = text.find(|character: char| !character.is_ascii_digit() && character != '.')?;
    let (number, unit) = text.split_at(digits);
    let power = ["B", "kB", "MB", "GB", "TB", "PB"]
        .iter()
        .position(|known| *known == unit)?;
    let bytes = number.parse::<f64>().ok()? * 1000_f64.powi(i32::try_from(power).ok()?);
    Some(bytes.round() as u64)
}

fn commands(context: &str) -> Vec<NativeCommand> {
    let docker = format!("docker --context {}", super::quoted(context));
    [
        (
            "builder prune",
            "Removes build cache that no build uses. The next builds take longer.",
        ),
        (
            "image prune",
            "Removes untagged images that no container uses.",
        ),
        (
            "container ls --all --size",
            "Lists containers with the size of their own changes. Removing a container loses them.",
        ),
        (
            "volume ls",
            "Lists volumes. They can hold databases, also when no container uses them.",
        ),
    ]
    .map(|(command, effect)| NativeCommand {
        command: format!("{docker} {command}"),
        effect: effect.to_owned(),
    })
    .to_vec()
}

/// Disks of the virtual machines that hold Docker's data on macOS.
fn disks(environment: &Environment, cancellation: &CancellationToken) -> Vec<HostDisk> {
    if environment.system != System::MacOs {
        return Vec::new();
    }
    [
        (
            "Docker Desktop",
            "Library/Containers/com.docker.docker/Data/vms",
        ),
        ("Colima", ".colima"),
    ]
    .into_iter()
    .map(|(name, path)| (name, environment.home.join(path)))
    .filter(|(_, path): &(_, PathBuf)| path.is_dir())
    .map(|(name, path)| HostDisk {
        name: name.to_owned(),
        footprint: measure_directory_with(&path, cancellation, &HashSet::new()).footprint(),
        path,
    })
    .collect()
}

#[cfg(all(test, unix))]
mod tests {
    use std::{collections::HashMap, fs, os::unix::fs::PermissionsExt};

    use tempfile::TempDir;

    use super::*;

    /// A stand-in for `docker` that records every call.
    const DOCKER: &str = r#"#!/bin/sh
echo "$*" >> "$HOME/calls"
/usr/bin/env >> "$HOME/environment"
case "$*" in
  "context ls"*)
    echo '{"Current":true,"DockerEndpoint":"unix:///run/local.sock","Name":"local"}'
    echo '{"Current":false,"DockerEndpoint":"unix:///run/stopped.sock","Name":"stopped"}'
    echo '{"Current":false,"DockerEndpoint":"ssh://me@server.example","Name":"remote"}' ;;
  *stopped.sock*)
    echo 'Cannot connect to the Docker daemon at unix:///run/stopped.sock.' >&2; exit 1 ;;
  *--verbose)
    /bin/cat "$HOME/verbose.json" ;;
  *)
    echo '{"Active":"1","Reclaimable":"1.5GB (75%)","Size":"2GB","TotalCount":"2","Type":"Images"}'
    echo '{"Active":"0","Reclaimable":"12.5kB (100%)","Size":"12.5kB","TotalCount":"1","Type":"Containers"}'
    echo '{"Active":"0","Reclaimable":"3MB (100%)","Size":"3MB","TotalCount":"1","Type":"Local Volumes"}'
    echo '{"Active":"0","Reclaimable":"0B","Size":"0B","TotalCount":"1","Type":"Build Cache"}' ;;
esac
"#;
    const VERBOSE: &str = r#"{
        "Images":[
            {"Containers":"1","CreatedSince":"3 days ago","ID":"aaa","Repository":"app","Tag":"latest","Size":"1.9GB","SharedSize":"1.4GB","UniqueSize":"500MB"},
            {"Containers":"0","ID":"bbb","Repository":"<none>","Tag":"<none>","Size":"1.5GB","SharedSize":"N/A"}],
        "Containers":[{"ID":"ccc","Names":"db","Image":"postgres","State":"exited","Status":"Exited (0) 2 days ago","Size":"12.5kB"}],
        "Volumes":[{"Name":"db-data","Links":"0","Size":"3MB"}],
        "BuildCache":[{"ID":"ddd","CacheType":"regular","Description":"RUN cargo build","InUse":"false","Shared":"true","Size":"0B","LastUsedSince":"4 weeks ago"}]}"#;

    fn fixture() -> (TempDir, Environment) {
        let root = tempfile::tempdir().unwrap();
        let home = fs::canonicalize(root.path()).unwrap();
        let program = home.join(".cargo/bin/docker");
        fs::create_dir_all(program.parent().unwrap()).unwrap();
        fs::write(&program, DOCKER).unwrap();
        fs::set_permissions(&program, fs::Permissions::from_mode(0o755)).unwrap();
        fs::write(home.join("verbose.json"), VERBOSE).unwrap();
        let environment = Environment {
            home,
            system: System::MacOs,
            // Without PATH only the stand-in is found, never an installed Docker.
            variables: HashMap::from([("REGISTRY_TOKEN".to_owned(), "secret".into())]),
        };
        (root, environment)
    }

    fn calls(environment: &Environment) -> String {
        fs::read_to_string(environment.home.join("calls")).unwrap()
    }

    #[test]
    fn usage_is_read_from_the_checked_socket() {
        let (_root, environment) = fixture();
        let report = report(&environment, None, &CancellationToken::default());

        let usage = report.usage.unwrap();
        assert_eq!(usage.context, "local");
        assert_eq!(usage.totals.len(), 4);
        assert_eq!(usage.totals[0].bytes, Some(2_000_000_000));
        assert_eq!(usage.totals[0].reclaimable_bytes, Some(1_500_000_000));
        let names: Vec<_> = usage.items.iter().map(|item| item.name.as_str()).collect();
        assert_eq!(
            names,
            [
                "app:latest",
                "Untagged bbb",
                "db-data",
                "db",
                "RUN cargo build"
            ]
        );
        assert_eq!(usage.items[0].shared_bytes, Some(1_400_000_000));
        assert_eq!(usage.items[1].shared_bytes, None);
        assert!(usage.items[0].in_use && !usage.items[2].in_use);
        assert_eq!(usage.items[3].bytes, Some(12_500));

        let calls = calls(&environment);
        for call in calls.lines() {
            assert!(
                call.starts_with("context ls")
                    || call.starts_with("--host unix:///run/local.sock system df"),
                "{call}"
            );
        }
        let passed = fs::read_to_string(environment.home.join("environment")).unwrap();
        assert!(!passed.contains("REGISTRY_TOKEN"));
        assert!(report.commands.iter().all(|command| {
            command.command.starts_with("docker --context local")
                && !command.command.contains("system prune")
                && !command.command.contains("volume prune")
        }));
    }

    #[test]
    fn remote_and_stopped_contexts_are_not_counted() {
        let (_root, environment) = fixture();
        let remote = report(&environment, Some("remote"), &CancellationToken::default());
        assert!(remote.usage.is_none());
        assert!(
            remote
                .problem
                .unwrap()
                .contains("not a socket on this computer")
        );
        assert_eq!(calls(&environment).lines().count(), 1);
        let json = serde_json::to_string(&remote.contexts).unwrap();
        assert!(!json.contains("server.example"));

        let stopped = report(&environment, Some("stopped"), &CancellationToken::default());
        assert!(stopped.problem.unwrap().contains("is not running"));
        let unknown = report(&environment, Some("x"), &CancellationToken::default());
        assert!(unknown.problem.unwrap().contains("no such context"));
    }

    #[test]
    fn an_unknown_answer_is_not_an_empty_one() {
        let (_root, environment) = fixture();
        fs::write(environment.home.join("verbose.json"), "TYPE  TOTAL").unwrap();
        let report = report(&environment, None, &CancellationToken::default());
        assert!(report.usage.is_none());
        assert!(report.problem.unwrap().contains("does not understand"));
    }

    #[test]
    fn a_sparse_machine_disk_is_measured_without_docker() {
        let (_root, environment) = fixture();
        fs::remove_file(environment.home.join(".cargo/bin/docker")).unwrap();
        let disk = environment
            .home
            .join("Library/Containers/com.docker.docker/Data/vms/0/data/Docker.raw");
        fs::create_dir_all(disk.parent().unwrap()).unwrap();
        fs::File::create(&disk).unwrap().set_len(1 << 30).unwrap();

        let report = report(&environment, None, &CancellationToken::default());
        assert!(report.problem.unwrap().contains("not found"));
        assert_eq!(report.disks[0].footprint.logical_bytes, 1 << 30);
        assert!(report.disks[0].footprint.allocated_bytes.unwrap() < 1 << 20);
    }
}
