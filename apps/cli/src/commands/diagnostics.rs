use dustfril_core::api;

pub fn execute() -> bool {
    match serde_json::to_string_pretty(&api::diagnostics::collect()) {
        Ok(report) => {
            println!("{report}");
            true
        }
        Err(error) => {
            eprintln!("{error}");
            false
        }
    }
}
