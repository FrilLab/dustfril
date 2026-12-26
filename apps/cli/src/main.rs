mod cli;
mod commands;
mod format;
mod history;
mod shared;

use clap::Parser;
use std::process::ExitCode;

use cli::{Cli, Commands};

fn main() -> ExitCode {
    let cli = Cli::parse();

    let succeeded = match cli.command {
        Commands::Scan(args) => commands::scan::execute(args),

        Commands::Analyze(args) => commands::analyze::execute(args),

        Commands::Snapshot(args) => commands::snapshot::execute(args),

        Commands::Clean(args) => {
            if args.dry_run {
                commands::clean::dry_run(&args)
            } else {
                commands::clean::execute(&args)
            }
        }

        Commands::Related(args) => commands::related::execute(&args),

        Commands::Leftovers(args) => commands::leftovers::execute(&args),

        Commands::Explore(args) => commands::explore::execute(&args),

        Commands::Caches(args) => commands::caches::execute(args.command),

        Commands::Workspaces(args) => commands::workspaces::execute(args.command),

        Commands::Diagnostics => commands::diagnostics::execute(),

        Commands::History(args) => commands::history::execute(&args),

        Commands::Audit(args) => commands::audit::execute(&args),

        Commands::Dependencies(args) if args.storage => {
            commands::dependency_storage::storage(&args)
        }

        Commands::Dependencies(args) => commands::dependency::execute(&args),

        Commands::Inventory(command) => commands::inventory::execute(&command),

        Commands::Unused(args) => commands::dependency_storage::unused(&args),

        Commands::Security(args) => match args.command {
            cli::SecurityCommands::Scan(args) => commands::security::scan(&args),
            cli::SecurityCommands::Vulnerabilities(args) => {
                commands::security::vulnerabilities(&args)
            }
            cli::SecurityCommands::Workflows(args) => commands::security::workflows(&args),
            cli::SecurityCommands::Environment(args) => commands::environment::execute(&args),
        },

        Commands::Project(args) => commands::project::execute(&args),

        Commands::Integrity(args) => match args.command {
            cli::IntegrityCommands::Scan(args) => commands::integrity::scan(&args),
            cli::IntegrityCommands::Accept(args) => commands::integrity::accept(&args),
        },
    };

    if succeeded {
        ExitCode::SUCCESS
    } else {
        ExitCode::FAILURE
    }
}
