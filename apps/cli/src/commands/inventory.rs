use std::io::IsTerminal;

use dustfril_core::{
    api,
    error::DustResult,
    models::{
        CacheScanRequest, DockerKind, DockerReport, ExplorerLabel, NativeCommand, OldFiles,
        Timestamp, ToolStores,
    },
    operation::CancellationToken,
};
use serde::Serialize;

use crate::{
    cli::{ExportArgs, InventoryCommands},
    format::format_size,
};

const LISTED: usize = 30;

/// Prints one read-only inventory. Nothing is removed and no tool is started,
/// except for two read-only questions to Docker.
pub fn execute(command: &InventoryCommands) -> bool {
    match run(command) {
        Ok(succeeded) => succeeded,
        Err(error) => {
            eprintln!("{error}");
            false
        }
    }
}

fn run(command: &InventoryCommands) -> DustResult<bool> {
    let cancellation = CancellationToken::default();
    match command {
        InventoryCommands::Docker { context, export } => {
            let report = api::inventory::docker(context.as_deref(), &cancellation)?;
            print_docker(&report);
            write(&report, export)?;
            Ok(report.usage.is_some())
        }
        InventoryCommands::Models { export } => {
            let report = api::inventory::tool_stores(&cancellation)?;
            print_stores(&report);
            write(&report, export)?;
            Ok(true)
        }
        InventoryCommands::Files { paths, export } => {
            let preferences = api::workspaces::load()?;
            let request = CacheScanRequest {
                workspaces: if paths.is_empty() {
                    preferences
                        .workspaces
                        .into_iter()
                        .map(|workspace| workspace.path)
                        .collect()
                } else {
                    paths.clone()
                },
                exclusions: preferences.exclusions,
                ..CacheScanRequest::default()
            };
            if request.workspaces.is_empty() {
                println!("Name a folder, or save a workspace first.");
                return Ok(false);
            }
            let terminal = std::io::stderr().is_terminal();
            let report = api::inventory::old_files(&request, &cancellation, &|step| {
                if terminal {
                    eprint!(
                        "\r\x1b[KChecked {} of {} repositories",
                        step.measured, step.total
                    );
                }
            });
            if terminal {
                eprint!("\r\x1b[K");
            }
            print_files(&report);
            write(&report, export)?;
            Ok(true)
        }
    }
}

fn write(report: &impl Serialize, export: &ExportArgs) -> DustResult<()> {
    if let Some(file) = &export.json {
        api::export::write_json(file, report, export.include_paths)?;
        println!("\nReport written to {}", file.display());
    }
    Ok(())
}

fn size(bytes: Option<u64>) -> String {
    bytes.map_or_else(|| "unknown".to_owned(), format_size)
}

fn date(milliseconds: Option<u64>) -> String {
    milliseconds
        .and_then(|value| i64::try_from(value).ok())
        .and_then(Timestamp::from_unix_millis)
        .map_or_else(|| "unknown".to_owned(), |date| date.format_utc("%Y-%m-%d"))
}

fn print_command(command: &NativeCommand) {
    println!("              {}", command.command);
}

fn print_docker(report: &DockerReport) {
    println!("Docker contexts");
    for context in &report.contexts {
        println!(
            "  {}{}{}",
            context.name,
            if context.current { "  [current]" } else { "" },
            if context.local {
                ""
            } else {
                "  [not on this computer]"
            }
        );
    }
    if let Some(problem) = &report.problem {
        println!("{problem}");
    }
    if let Some(usage) = &report.usage {
        println!("\nUsage inside {}, as Docker reports it", usage.context);
        for total in &usage.totals {
            println!(
                "{:>12}  {} ({} in use, Docker calls {} reclaimable)",
                size(total.bytes),
                kind(total.kind),
                total.active,
                size(total.reclaimable_bytes)
            );
        }
        println!();
        for item in usage.items.iter().take(LISTED) {
            println!(
                "{:>12}  {}  [{}{}]  {}",
                size(item.bytes),
                item.name,
                kind(item.kind),
                if item.in_use { ", in use" } else { "" },
                item.detail
            );
        }
        println!("\nCommands to run yourself:");
        for command in &report.commands {
            println!("  {}\n    {}", command.command, command.effect);
        }
    }
    for disk in &report.disks {
        println!(
            "\n{} uses {} on this Mac. Space freed inside Docker is not always given back to macOS.\n  {}",
            disk.name,
            size(disk.footprint.allocated_bytes),
            disk.path.display()
        );
    }
}

fn kind(kind: DockerKind) -> &'static str {
    match kind {
        DockerKind::Image => "images",
        DockerKind::Container => "containers",
        DockerKind::Volume => "volumes",
        DockerKind::BuildCache => "build cache",
    }
}

fn print_stores(report: &ToolStores) {
    for store in &report.stores {
        println!(
            "{}  {}\n  {}\n  {}",
            store.tool,
            format_size(store.footprint.logical_bytes),
            store.path.display(),
            store.impact
        );
        for item in store.items.iter().take(LISTED) {
            println!(
                "{:>12}  {}  {}",
                format_size(item.bytes),
                item.name,
                item.detail
            );
            print_command(&item.remove);
        }
        for note in &store.notes {
            println!("  {note}");
        }
        println!();
    }
    for missing in &report.not_found {
        println!("{missing}");
    }
}

fn print_files(report: &OldFiles) {
    println!("Repositories. Sizes include everything in the folder.");
    for repository in &report.repositories {
        println!(
            "{:>12}  {}{}",
            repository.footprint.as_ref().map_or_else(
                || "missing".to_owned(),
                |footprint| format_size(footprint.logical_bytes)
            ),
            repository.path.display(),
            repository
                .branch
                .as_ref()
                .map(|branch| format!("  [{branch}]"))
                .unwrap_or_default()
        );
        println!(
            "              Last Git activity: {}",
            date(repository.last_activity_ms)
        );
        if let Some(main) = &repository.worktree_of {
            println!("              Worktree of {}", main.display());
        }
        for concern in &repository.concerns {
            println!("              {concern}");
        }
        if let Some(command) = &repository.remove {
            print_command(command);
        }
    }
    println!("\nLarge archives and installers");
    for archive in &report.archives {
        println!(
            "{:>12}  {}  {}{}",
            format_size(archive.bytes),
            date(archive.modified_ms),
            archive.path.display(),
            if archive.kind == ExplorerLabel::Installer {
                "  [installer]"
            } else {
                ""
            }
        );
    }
    if report.archives_omitted > 0 {
        println!("{} smaller ones are not listed.", report.archives_omitted);
    }
    for warning in &report.warnings {
        println!("{warning}");
    }
}
