use std::{
    fs, io,
    path::{Path, PathBuf},
};

use serde_json::Value;

use crate::{
    error::{DustError, DustResult},
    models::{INTEGRITY_STATE_VERSION, IntegrityBaseline},
    persist,
};

/// Access to the versioned local executable-integrity baseline file.
#[derive(Debug, Clone)]
pub struct BaselineStore {
    path: PathBuf,
}

impl BaselineStore {
    pub fn new(path: impl Into<PathBuf>) -> Self {
        Self { path: path.into() }
    }

    pub fn path(&self) -> &Path {
        &self.path
    }

    /// Loads the baseline, returning an explicit error for malformed or old
    /// state instead of silently starting over.
    pub fn load(&self) -> DustResult<IntegrityBaseline> {
        persist::with_lock(&self.path, || load_unlocked(&self.path))
    }

    /// Atomically replaces the baseline file with a validated v1 state.
    pub fn save(&self, baseline: &IntegrityBaseline) -> DustResult<()> {
        persist::with_lock(&self.path, || save_unlocked(&self.path, baseline))
    }

    pub(crate) fn update<F, T>(&self, update: F) -> DustResult<T>
    where
        F: FnOnce(&mut IntegrityBaseline) -> DustResult<T>,
    {
        persist::with_lock(&self.path, || {
            let mut baseline = load_unlocked(&self.path)?;
            let original = baseline.clone();
            let result = update(&mut baseline)?;

            if baseline != original {
                save_unlocked(&self.path, &baseline)?;
            }

            Ok(result)
        })
    }
}

pub fn default_state_path() -> io::Result<PathBuf> {
    persist::state_path("integrity-baseline.json")
}

fn load_unlocked(path: &Path) -> DustResult<IntegrityBaseline> {
    if !path.exists() {
        return Ok(IntegrityBaseline::default());
    }

    let json = fs::read_to_string(path)?;
    let value: Value = serde_json::from_str(&json).map_err(state_error)?;
    let baseline: IntegrityBaseline = serde_json::from_value(value).map_err(state_error)?;

    if baseline.version != INTEGRITY_STATE_VERSION {
        return Err(DustError::IntegrityState(format!(
            "unsupported executable-integrity state version: {}",
            baseline.version
        )));
    }

    Ok(baseline)
}

fn save_unlocked(path: &Path, baseline: &IntegrityBaseline) -> DustResult<()> {
    if baseline.version != INTEGRITY_STATE_VERSION {
        return Err(DustError::IntegrityState(format!(
            "unsupported executable-integrity state version: {}",
            baseline.version
        )));
    }

    let json = serde_json::to_string_pretty(baseline).map_err(state_error)?;
    persist::write_atomic(path, json.as_bytes())?;
    Ok(())
}

fn state_error(error: serde_json::Error) -> DustError {
    DustError::IntegrityState(error.to_string())
}
