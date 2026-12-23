use std::io::{IsTerminal, Write};

use dustfril_core::{
    api,
    error::DustResult,
    models::{ExplorerEntry, ExplorerFilter, ExplorerLabel, ExplorerQuery},
    operation::CancellationToken,
};

use crate::{cli::ExploreArgs, format, shared::path::resolve_path};

const BYTES_PER_MB: u64 = 1024 * 1024;

pub fn execute(args: &ExploreArgs) -> bool {
    match explore(args) {
        Ok(()) => true,
        Err(error) => {
            eprintln!("{error}");
            false
        }
    }
}

fn explore(args: &ExploreArgs) -> DustResult<()> {
    let root = resolve_path(&args.path)?;
    let exclusions = api::workspaces::load()?.exclusions;
    let terminal = std::io::stderr().is_terminal();
    let result = api::explorer::explore(
        &root,
        &exclusions,
        &CancellationToken::default(),
        &|progress| {
            if terminal {
                eprint!(
                    "\r\x1b[K{} files, {}",
                    progress.files,
                    format::format_size(progress.logical_bytes)
                );
                let _ = std::io::stderr().flush();
            }
        },
    );
    if terminal {
        eprint!("\r\x1b[K");
    }
    let result = result?;

    println!(
        "{}  {} in {} files",
        result.root.path.display(),
        format::format_size(result.root.logical_bytes),
        result.root.files
    );
    println!("\nLargest entries");
    let listing = api::explorer::list(&result.id, &result.root.path)?;
    print_entries(listing.entries.iter().take(args.top), false);

    let filter = if args.installers {
        ExplorerFilter::Installers
    } else if args.artifacts {
        ExplorerFilter::Artifacts
    } else {
        ExplorerFilter::Files
    };
    println!(
        "\n{}",
        match filter {
            ExplorerFilter::Installers => "Installers and archives (review only)",
            ExplorerFilter::Artifacts => "Project artifacts",
            _ => "Largest files",
        }
    );
    let found = api::explorer::search(
        &result.id,
        &ExplorerQuery {
            filter,
            text: args.search.clone().unwrap_or_default(),
            minimum_bytes: args.min_mb.unwrap_or(0).saturating_mul(BYTES_PER_MB),
            unchanged_for_days: args.older_than_days,
        },
    )?;
    print_entries(found.iter().take(args.top), true);

    let gaps = &result.gaps;
    for (count, reason) in [
        (gaps.unreadable, "could not be read"),
        (gaps.other_volumes, "on other volumes were not entered"),
        (gaps.in_cloud, "stored in the cloud were not measured"),
        (gaps.excluded, "were excluded"),
    ] {
        if count > 0 {
            println!("{count} item(s) {reason}");
        }
    }
    Ok(())
}

fn print_entries<'a>(entries: impl Iterator<Item = &'a ExplorerEntry>, full_path: bool) {
    for entry in entries {
        let label = match entry.label {
            Some(ExplorerLabel::ProjectArtifact) => "  [project artifact]",
            Some(ExplorerLabel::CargoProfile) => "  [Cargo profile]",
            Some(ExplorerLabel::CargoIncremental) => "  [incremental build data]",
            Some(ExplorerLabel::GitData) => "  [Git data]",
            Some(ExplorerLabel::Installer) => "  [installer]",
            Some(ExplorerLabel::Archive) => "  [archive]",
            None => "",
        };
        let name = if full_path {
            entry.path.display().to_string()
        } else {
            entry.name.clone()
        };
        println!(
            "{:>10}  {name}{label}",
            format::format_size(entry.logical_bytes)
        );
    }
}
