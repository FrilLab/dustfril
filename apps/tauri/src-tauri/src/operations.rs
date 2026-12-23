//! Cancellable operations addressed by an identifier the frontend chooses.

use std::{
    collections::HashMap,
    sync::{Mutex, MutexGuard, OnceLock},
};

use dustfril_core::operation::CancellationToken;

static RUNNING: OnceLock<Mutex<HashMap<String, CancellationToken>>> = OnceLock::new();

fn running() -> MutexGuard<'static, HashMap<String, CancellationToken>> {
    RUNNING
        .get_or_init(Mutex::default)
        .lock()
        .unwrap_or_else(|error| error.into_inner())
}

/// Registers an operation for as long as the guard lives.
pub(crate) struct Operation {
    id: String,
    pub(crate) cancellation: CancellationToken,
}

impl Operation {
    pub(crate) fn start(id: String) -> Self {
        let cancellation = CancellationToken::new();
        running().insert(id.clone(), cancellation.clone());
        Self { id, cancellation }
    }
}

impl Drop for Operation {
    fn drop(&mut self) {
        running().remove(&self.id);
    }
}

/// Requests cancellation. Returns whether the operation was still running.
#[tauri::command]
pub(crate) fn cancel_operation(operation_id: String) -> bool {
    running()
        .get(&operation_id)
        .map(CancellationToken::cancel)
        .is_some()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cancellation_reaches_only_a_running_operation() {
        let operation = Operation::start("cancel-test".to_owned());
        assert!(cancel_operation("cancel-test".to_owned()));
        assert!(operation.cancellation.is_cancelled());

        drop(operation);
        assert!(!cancel_operation("cancel-test".to_owned()));
    }
}
