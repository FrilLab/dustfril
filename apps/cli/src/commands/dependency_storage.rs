use std::{
    io::{self, IsTerminal, Write},
    path::Path,
};

use dustfril_core::{
    api,
    error::DustResult,
    models::{
        CacheScanRequest, CrateReference, DependencyScope, DependencyStorage, InstalledPackage,
        LockfileComparison,
    },
    operation::CancellationToken,
};

use crate::{
    cli::{DependencyArgs, UnusedArgs},
    format::format_size,
    shared::path::resolve_path,
};

const LISTED: usize = 15;

/// Measures dependencies of the given folder, or of every saved workspace.
pub fn storage(args: &DependencyArgs) -> bool {
    match scan(args) {
        Ok(()) => true,
        Err(error) => {
            eprintln!("{error}");
            false
        }
    }
}

fn scan(args: &DependencyArgs) -> DustResult<()> {
    let preferences = api::workspaces::load()?;
    let workspaces = if args.path_args.path.is_none() && !preferences.workspaces.is_empty() {
        preferences
            .workspaces
            .into_iter()
            .map(|workspace| workspace.path)
            .collect()
    } else {
        vec![resolve_path(&args.path_args.path)?]
    };
    let terminal = io::stderr().is_terminal();
    let storage = api::dependency_storage::scan(
        &CacheScanRequest {
            workspaces,
            exclusions: preferences.exclusions,
            ..CacheScanRequest::default()
        },
        &CancellationToken::default(),
        &|step| {
            if terminal {
                eprint!(
                    "\r\x1b[KMeasured {} of {} packages",
                    step.measured, step.total
                );
            }
        },
    );
    if terminal {
        eprint!("\r\x1b[K");
    }
    let storage = storage?;
    print_storage(&storage);
    if let Some(file) = &args.json {
        api::export::write_json(file, &storage, args.include_paths)?;
        println!("\nReport written to {}", file.display());
    }
    Ok(())
}

fn print_storage(storage: &DependencyStorage) {
    for installation in &storage.installations {
        println!(
            "\n{}  {} in {} packages",
            installation.project,
            format_size(installation.footprint.logical_bytes),
            installation.package_count
        );
        println!("  {}", installation.path.display());
        match &installation.lockfile {
            LockfileComparison::Compared {
                kind,
                not_in_lockfile,
                not_installed,
            } => println!(
                "  {}: {not_in_lockfile} installed but not recorded, {not_installed} recorded but not installed",
                kind.filename()
            ),
            LockfileComparison::Unavailable(reason) => println!("  Lockfile: {reason}"),
        }
        if installation.footprint.externally_linked_bytes > 0 {
            println!(
                "  {} is shared with files outside this folder",
                format_size(installation.footprint.externally_linked_bytes)
            );
        }
        print_packages(&installation.packages);
        for duplicate in installation.duplicates.iter().take(5) {
            println!(
                "  Duplicate: {} {} ({} copies, {})",
                duplicate.name,
                duplicate.versions.join(", "),
                duplicate.copies,
                format_size(duplicate.logical_bytes)
            );
        }
        if installation.partial {
            println!("  Some packages could not be read. Sizes are minimums.");
        }
    }

    let crates = &storage.crates;
    if crates.crate_count > 0 {
        println!(
            "\nDownloaded crates, shared by every project  {} in {} crates",
            format_size(crates.logical_bytes),
            crates.crate_count
        );
        match crates.not_observed_bytes {
            Some(bytes) => println!(
                "  {} is not recorded in the {} lockfiles of the scanned folders. Other projects may still need it.",
                format_size(bytes),
                crates.lockfiles_read
            ),
            None => {
                println!("  Use is unknown, because not every project has a readable lockfile.")
            }
        }
        for item in crates.crates.iter().take(LISTED) {
            println!(
                "{:>10}  {} {}{}",
                format_size(item.archive_bytes + item.unpacked_bytes),
                item.name,
                item.version,
                match item.reference {
                    CrateReference::Referenced => "",
                    CrateReference::NotObserved => "  [not observed]",
                    CrateReference::Unknown => "  [unknown]",
                }
            );
        }
    }
    for globals in &storage.globals {
        println!(
            "\nGlobal {} packages. Remove one with: {}",
            globals.manager, globals.remove_command
        );
        print_packages(&globals.packages);
    }
    for warning in &storage.warnings {
        println!("{warning}");
    }
}

fn print_packages(packages: &[InstalledPackage]) {
    for package in packages.iter().take(LISTED) {
        println!(
            "{:>10}  {} {}{}{}",
            format_size(package.footprint.logical_bytes),
            package.name,
            package.version,
            if package.scope == DependencyScope::Transitive {
                "  [transitive]"
            } else {
                ""
            },
            if package.in_lockfile == Some(false) {
                "  [not in lockfile]"
            } else {
                ""
            }
        );
    }
}

/// Lists analyzers for declared dependencies and runs one after confirmation.
pub fn unused(args: &UnusedArgs) -> bool {
    let result = resolve_path(&args.path)
        .map_err(Into::into)
        .and_then(|root| analyze(&root, args.run.as_deref()));
    match result {
        Ok(succeeded) => succeeded,
        Err(error) => {
            eprintln!("{error}");
            false
        }
    }
}

fn analyze(root: &Path, run: Option<&str>) -> DustResult<bool> {
    let options = api::dependency_storage::analyzers(root)?;
    if options.is_empty() {
        println!("No analyzer supports this folder. It needs a package.json or a Cargo.toml.");
        return Ok(run.is_none());
    }
    for option in &options {
        match &option.plan {
            Some(plan) => {
                println!("{}: installed", option.name);
                println!("  Folder:  {}", plan.directory.display());
                println!("  Command: {:?}", plan.command);
                if !plan.restricted {
                    println!(
                        "  DustFril does not run it here, because this system cannot keep it from the network and your files. Run it yourself: {}",
                        option.manual_command
                    );
                }
            }
            None => println!(
                "{}: not installed. See {}, or run it yourself: {}",
                option.name, option.documentation, option.manual_command
            ),
        }
    }
    let Some(name) = run else {
        return Ok(true);
    };
    let Some(plan) = options
        .iter()
        .find(|option| option.name.eq_ignore_ascii_case(name))
        .and_then(|option| option.plan.as_ref())
    else {
        eprintln!("{name} is not available for this folder.");
        return Ok(false);
    };

    if !plan.restricted {
        eprintln!("{name} is not run on this system.");
        return Ok(false);
    }

    println!("\n{name} may run code from this project. Continue only if you trust it.");
    print!("Run the command above? (y/N): ");
    io::stdout().flush()?;
    let mut answer = String::new();
    io::stdin().read_line(&mut answer)?;
    if !matches!(answer.trim(), "y" | "Y") {
        println!("Nothing was run.");
        return Ok(true);
    }
    let report =
        api::dependency_storage::run_analyzer(&plan.token, true, &CancellationToken::default())?;
    if report.findings.is_empty() {
        println!("No possibly unused dependency was reported.");
    } else {
        println!("Possibly unused. Check each one before you remove it:");
    }
    for finding in &report.findings {
        println!(
            "  {}  ({}, {})",
            finding.package, finding.manifest, finding.table
        );
    }
    for warning in &report.warnings {
        println!("{warning}");
    }
    Ok(true)
}
