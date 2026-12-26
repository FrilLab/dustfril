use std::io::IsTerminal;

use dustfril_core::{
    api,
    models::{
        LeftOutPackage, VulnerabilityLookupConsent, VulnerabilityLookupPreview,
        VulnerabilityReport, VulnerabilityScanPhase, WithheldReason,
    },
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
    let ecosystems = args.path_args.ecosystems();
    let preview = |exclusions: &[std::path::PathBuf]| {
        api::vulnerability::preview(
            &path,
            &ecosystems,
            exclusions,
            &CancellationToken::default(),
        )
    };
    if args.list {
        return match api::workspaces::load()
            .and_then(|preferences| preview(&preferences.exclusions))
        {
            Ok(preview) => {
                print_lookup_preview(&preview, &args.leave_out);
                true
            }
            Err(error) => {
                eprintln!("{error}");
                false
            }
        };
    }
    if !args.online {
        eprintln!(
            "This lookup sends the ecosystem, name, and exact version of locked packages from the public npm and crates.io registries to OSV.dev. It never sends code, paths, or environment variables."
        );
        eprintln!("Nothing was sent. Add --list to see the packages, or --online to look them up.");
        return false;
    }

    let terminal = std::io::stderr().is_terminal();
    let report = api::workspaces::load().and_then(|preferences| {
        let consent = VulnerabilityLookupConsent {
            fingerprint: preview(&preferences.exclusions)?.fingerprint,
            leave_out: args
                .leave_out
                .iter()
                .map(|name| LeftOutPackage {
                    ecosystem: None,
                    name: name.clone(),
                })
                .collect(),
        };
        api::vulnerability::scan_agreed(
            &path,
            &ecosystems,
            &preferences.exclusions,
            &consent,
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

fn print_lookup_preview(preview: &VulnerabilityLookupPreview, leave_out: &[String]) {
    let (left_out, sent): (Vec<_>, Vec<_>) = preview
        .packages
        .iter()
        .partition(|package| leave_out.contains(&package.name));
    println!("{} packages would be sent to OSV.dev:", sent.len());
    for package in sent {
        println!(
            "  {} {} {}",
            package.ecosystem, package.name, package.version
        );
    }
    println!(
        "\n{} packages would not be sent:",
        preview.withheld.len() + left_out.len()
    );
    for package in left_out {
        println!("  {} {}  left out", package.name, package.version);
    }
    for package in &preview.withheld {
        let reason = match package.reason {
            WithheldReason::OtherSource => "from Git, a URL, or another registry",
            WithheldReason::PrivateRegistry => "your settings name another registry",
            WithheldReason::UnknownRegistry => "the registry in your settings is not known",
            WithheldReason::OwnScope => "same scope as the project, so possibly private",
        };
        println!("  {} {}  {reason}", package.name, package.version);
    }
    for notice in &preview.unchecked {
        println!("  {}: {}", notice.path.display(), notice.reason);
    }
    println!("\nNothing was sent.");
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
            "{} packages were not sent and are not checked. Use --list to see them.",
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

    let report = api::workspaces::load().and_then(|preferences| {
        api::workflow_security_scan_repositories(
            &path,
            &preferences.exclusions,
            &CancellationToken::default(),
        )
    });
    let report = match report {
        Ok(report) => report,
        Err(error) => {
            eprintln!("Workflow security scan failed: {error}");
            return false;
        }
    };

    format::print_workflow_security_scan_report(&report);
    true
}
