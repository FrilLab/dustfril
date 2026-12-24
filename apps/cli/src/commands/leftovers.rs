use chrono::{DateTime, Local};
use dustfril_core::{
    api,
    models::{InstallRecord, Leftover, LeftoverKind, LeftoverReport, OwnerState},
    operation::CancellationToken,
};

pub fn execute() -> bool {
    match api::leftovers::find(&CancellationToken::default()) {
        Ok(report) => {
            print_report(&report);
            true
        }
        Err(error) => {
            eprintln!("{error}");
            false
        }
    }
}

fn print_report(report: &LeftoverReport) {
    if !report.supported {
        println!("Leftovers can only be looked for on macOS.");
        return;
    }
    for warning in &report.warnings {
        println!("{warning}");
    }
    println!(
        "{} items that no installed application claims. Nothing was changed.",
        report.items.len()
    );
    for item in &report.items {
        print_item(item);
    }
    if !report.unreadable.is_empty() {
        println!("\nNot checked, because they could not be read:");
        for path in &report.unreadable {
            println!("  {}", path.display());
        }
    }
}

fn print_item(item: &Leftover) {
    println!("\n{}  {}", kind(item.kind), item.path.display());
    if let Some(maker) = &item.maker {
        println!("  Signed by {maker}");
    }
    if let Some(program) = &item.program {
        println!("  Contains {}", program.display());
    }
    for record in &item.records {
        println!("  {}", describe(record));
    }
    if let Some(target) = &item.target {
        println!("  Points to {}, which is gone", target.display());
    }
    println!(
        "  {}",
        match item.owner {
            OwnerState::NotFound => "No installed application has this identifier",
            OwnerState::MakerInstalled => "Another application of the same maker is installed",
            OwnerState::Unknown => "Its owner is not known",
        }
    );
    if item.needs_administrator {
        println!("  Only an administrator can remove it");
    }
}

fn describe(record: &InstallRecord) -> String {
    let date = record
        .installed_ms
        .and_then(|time| DateTime::from_timestamp_millis(i64::try_from(time).ok()?))
        .map(|time| format!(" on {}", time.with_timezone(&Local).format("%Y-%m-%d")))
        .unwrap_or_default();
    format!(
        "Installed by {}{date}, {} of {} files left",
        record.package, record.present, record.files
    )
}

fn kind(kind: LeftoverKind) -> &'static str {
    match kind {
        LeftoverKind::EmptyFolder => "Empty folder",
        LeftoverKind::BrokenLink => "Broken link",
        LeftoverKind::MissingProgram => "Background item without its program",
        LeftoverKind::Cache => "Cache",
        LeftoverKind::Log => "Logs",
        LeftoverKind::SavedState => "Saved windows",
        LeftoverKind::Cookies => "Cookies",
        LeftoverKind::WebData => "Web content data",
        LeftoverKind::Settings => "Settings",
        LeftoverKind::Support => "Application support",
    }
}
