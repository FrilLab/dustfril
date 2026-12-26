use std::io::IsTerminal;

use dustfril_core::{
    api,
    models::{VulnerabilityReport, VulnerabilityScanPhase},
    operation::CancellationToken,
};

use crate::{
    cli::{PathArgs, VulnerabilityArgs, WorkflowPathArgs},
    format,
    shared::path::{resolve_path, validate_path},
};

pub fn scan(args: &PathArgs) -> bool {
    let path = match resolve_path(&args.path) {
        Ok(path) => path,
        Err(error) => {
            eprintln!("Failed to resolve path: {error}");
            return false;
        }
    };

    if !validate_path(&path) {
        return false;
    }

    let ecosystems = args.ecosystems();

    let exclusions = match api::workspaces::load() {
        Ok(preferences) => preferences.exclusions,
        Err(error) => {
            eprintln!("Security scan failed: {error}");
            return false;
        }
    };
    let report = match api::security_scan_report_excluding(&path, &ecosystems, &exclusions) {
        Ok(report) => {
            if let Err(error) = api::history::record_security_scan(&path, &ecosystems, &report) {
                eprintln!("Failed to record security scan history: {error}");
            }

            report
        }
        Err(error) => {
            if let Err(history_error) =
                api::history::record_security_failure(&path, &ecosystems, &error.to_string())
            {
                eprintln!("Failed to record security scan history: {history_error}");
            }
            eprintln!("Security scan failed: {error}");
            return false;
        }
    };

    format::print_security_scan_report(&report);

    true
}

/// Asks OSV.dev about locked packages, but only after an explicit option.
pub fn vulnerabilities(args: &VulnerabilityArgs) -> bool {
    let path = match resolve_path(&args.path_args.path) {
        Ok(path) => path,
        Err(error) => {
            eprintln!("Failed to resolve path: {error}");
            return false;
        }
    };
    if !validate_path(&path) {
        return false;
    }
    if !args.online {
        eprintln!(
            "This lookup sends the ecosystem, name, and exact version of locked packages from the public npm and crates.io registries to OSV.dev. It never sends code, paths, or environment variables."
        );
        eprintln!("Nothing was sent. Add --online to look them up.");
        return false;
    }

    let terminal = std::io::stderr().is_terminal();
    let report = api::workspaces::load().and_then(|preferences| {
        api::vulnerability::scan(
            &path,
            &args.path_args.ecosystems(),
            &preferences.exclusions,
            &CancellationToken::default(),
            &|step| {
                if terminal {
                    let what = match step.phase {
                        VulnerabilityScanPhase::ReadingLockfiles => "lockfiles",
                        VulnerabilityScanPhase::QueryingPackages => "packages",
                        VulnerabilityScanPhase::LoadingAdvisories => "advisories",
                    };
                    eprint!(
                        "\r\x1b[KChecked {} of {} {what}",
                        step.completed, step.total
                    );
                }
            },
        )
    });
    if terminal {
        eprint!("\r\x1b[K");
    }
    match report {
        Ok(report) => {
            print_vulnerabilities(&report);
            true
        }
        Err(error) => {
            eprintln!("{error}");
            false
        }
    }
}

fn print_vulnerabilities(report: &VulnerabilityReport) {
    println!(
        "Checked {} of {} packages. {} known vulnerabilities.",
        report.checked_packages,
        report.total_packages,
        report.vulnerabilities.len()
    );
    if report.unsent_packages > 0 {
        println!(
            "{} packages from Git, URLs, or other registries were not sent and are not checked.",
            report.unsent_packages
        );
    }
    for vulnerability in &report.vulnerabilities {
        println!(
            "\n[{:?}] {} {}  {}",
            vulnerability.severity,
            vulnerability.package,
            vulnerability.installed_version,
            vulnerability.id
        );
        if !vulnerability.summary.is_empty() {
            println!("  {}", vulnerability.summary);
        }
        match &vulnerability.recommended_upgrade {
            Some(version) => println!("  Fixed in {version}"),
            None if vulnerability.fixed_versions.is_empty() => println!("  No fixed version known"),
            None => println!("  Fixed in {}", vulnerability.fixed_versions.join(", ")),
        }
        println!("  {}", vulnerability.advisory_url);
        for file in &vulnerability.manifest_or_lockfile_paths {
            println!("  in {}", file.display());
        }
    }
    if !report.unchecked.is_empty() || !report.errors.is_empty() {
        println!("\nNot everything was checked:");
        for notice in &report.unchecked {
            println!("  {}: {}", notice.path.display(), notice.reason);
        }
        for error in &report.errors {
            println!("  {error}");
        }
    }
}

/// Runs the local, read-only GitHub Actions workflow security scan.
pub fn workflows(args: &WorkflowPathArgs) -> bool {
    let path = match resolve_path(&args.path) {
        Ok(path) => path,
        Err(error) => {
            eprintln!("Failed to resolve path: {error}");
            return false;
        }
    };

    if !validate_path(&path) {
        return false;
    }

    let report = match api::workflow_security_scan(&path) {
        Ok(report) => report,
        Err(error) => {
            eprintln!("Workflow security scan failed: {error}");
            return false;
        }
    };

    format::print_workflow_security_scan_report(&report);
    true
}
