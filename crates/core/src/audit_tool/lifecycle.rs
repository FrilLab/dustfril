use std::{collections::BTreeMap, fs, path::Path};

use serde::Deserialize;

use crate::{
    audit_tool::{package_manager, risk},
    error::{DustError, DustResult},
    fs::walk_dirs,
    models::{LifecycleScript, ScriptContext, ScriptType},
};

#[derive(Debug, Deserialize)]
struct PackageJson {
    name: Option<String>,
    /// Kept as any value, so that an unusual version never fails the scan.
    version: Option<serde_json::Value>,
    scripts: Option<BTreeMap<String, String>>,
}

/// Scans package.json files under supported Node package managers and returns lifecycle scripts.
pub fn audit_scan(root: &Path) -> DustResult<Vec<LifecycleScript>> {
    let mut scripts = Vec::new();

    for dir in walk_dirs(root)? {
        let package_json = dir.join("package.json");
        if let Err(error) = fs::symlink_metadata(&package_json) {
            if error.kind() == std::io::ErrorKind::NotFound {
                continue;
            }
            return Err(DustError::Io(error));
        }
        scripts.extend(audit_manifest(&package_json, root, true)?);
    }

    Ok(scripts)
}

/// Returns the lifecycle scripts of one manifest. Unless `strict`, a broken
/// manifest in a parent folder only leaves the package manager unknown.
pub fn audit_manifest(
    package_json: &Path,
    root: &Path,
    strict: bool,
) -> DustResult<Vec<LifecycleScript>> {
    if !fs::symlink_metadata(package_json)?.is_file() {
        return Err(DustError::Manifest(format!(
            "{}: expected a regular file",
            package_json.display()
        )));
    }

    let package_manager = match package_manager::detect_for_package(package_json, root) {
        Err(error) if strict => return Err(error),
        detected => detected.unwrap_or(crate::models::PackageManager::Unknown),
    };
    audit_scan_package(package_json, package_manager)
}

fn audit_scan_package(
    path: &Path,
    package_manager: crate::models::PackageManager,
) -> DustResult<Vec<LifecycleScript>> {
    let json = fs::read_to_string(path)?;
    let package = parse_package_json(path, &json)?;

    Ok(lifecycle_scripts(path, package, package_manager))
}

fn parse_package_json(path: &Path, json: &str) -> DustResult<PackageJson> {
    let package: PackageJson = serde_json::from_str(json)
        .map_err(|error| DustError::Manifest(format!("{}: {error}", path.display())))?;

    Ok(package)
}

fn lifecycle_scripts(
    manifest_path: &Path,
    package: PackageJson,
    package_manager: crate::models::PackageManager,
) -> Vec<LifecycleScript> {
    let mut result: Vec<LifecycleScript> = Vec::new();

    let Some(scripts) = package.scripts else {
        return result;
    };

    let package_name = package.name.unwrap_or_else(|| "<unknown>".into());
    let version = package
        .version
        .as_ref()
        .and_then(serde_json::Value::as_str)
        .map(str::trim)
        .filter(|version| !version.is_empty())
        .map(str::to_owned);

    result.extend(scripts.into_iter().filter_map(|(name, command)| {
        let script_type = ScriptType::from_script_name(&name)?;
        let context = ScriptContext::new(script_type, manifest_path);

        Some(LifecycleScript {
            package: package_name.clone(),
            manifest_path: manifest_path.to_path_buf(),
            package_manager,
            script_type,
            risk_level: risk::classify_in_context(&command, context),
            command,
            version: version.clone(),
            context: Some(context),
        })
    }));

    result
}
