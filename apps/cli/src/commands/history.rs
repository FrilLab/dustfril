use dustfril_core::{api, error::DustError};

use crate::cli::HistoryArgs;

/// Loads and prints the same unified activity records used by the desktop app.
pub fn execute(args: &HistoryArgs) -> bool {
    if args.recover {
        return recover();
    }
    let records = match api::history::load_all() {
        Ok(records) => records,
        Err(error @ DustError::DamagedHistory { .. }) => {
            eprintln!("{error}");
            eprintln!("Run `dfr history --recover` to keep this file and start a new history.");
            return false;
        }
        Err(error) => {
            eprintln!("Failed to load activity history: {error}");
            return false;
        }
    };

    match serde_json::to_string_pretty(&records) {
        Ok(json) => {
            println!("{json}");
            true
        }
        Err(error) => {
            eprintln!("Failed to format activity history: {error}");
            false
        }
    }
}

fn recover() -> bool {
    match api::history::set_aside_damaged() {
        Ok(kept) => {
            println!("The damaged history was kept as {}.", kept.display());
            println!("New activity is recorded again.");
            true
        }
        Err(error) => {
            eprintln!("The history was not set aside: {error}");
            false
        }
    }
}
