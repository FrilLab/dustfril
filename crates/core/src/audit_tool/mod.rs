pub(crate) mod command;
mod lifecycle;
mod package_manager;
mod risk;
mod rule;

use std::path::Path;

use crate::{
    error::DustResult,
    models::{
        LifecycleScript, RiskLevel, ScriptContext, SecurityFinding, SecurityFindingKind,
        SecurityWarning,
    },
};

pub fn audit_scan(root: &Path) -> DustResult<Vec<LifecycleScript>> {
    lifecycle::audit_scan(root)
}

fn rule_for(script: &LifecycleScript) -> Option<(&'static rule::SecurityRule, ScriptContext)> {
    let context = script
        .context
        .unwrap_or_else(|| ScriptContext::new(script.script_type, &script.manifest_path));
    rule::find_in_context(&script.command, context).map(|rule| (rule, context))
}

/// Reports a lifecycle hook that matches a suspicious-command rule.
pub(crate) fn lifecycle_finding(script: &LifecycleScript) -> Option<SecurityFinding> {
    let (rule, context) = rule_for(script)?;

    Some(
        SecurityFinding::new(
            script.manifest_path.clone(),
            SecurityFindingKind::SuspiciousScript,
            Some(script.package.clone()),
            rule.risk_level,
            Some(script.command.clone()),
            format!("{} Lifecycle hook: {}.", rule.reason, script.script_type),
        )
        .with_version(script.version.clone())
        .with_guidance(rule.guidance(context.condition)),
    )
}

pub fn audit_manifest(
    package_json: &Path,
    root: &Path,
    strict: bool,
) -> DustResult<Vec<LifecycleScript>> {
    lifecycle::audit_manifest(package_json, root, strict)
}

/// Returns shared suspicious-command rule metadata without exposing the
/// private rule table to integration layers.
pub(crate) fn suspicious_command_rule(
    command: &str,
) -> Option<(&'static str, RiskLevel, &'static str)> {
    rule::find(command).map(|rule| (rule.id, rule.risk_level, rule.reason))
}

pub fn security_scan(root: &Path) -> DustResult<Vec<SecurityWarning>> {
    audit_scan(root).map(|scripts| security_warnings(&scripts))
}

/// Converts an already collected lifecycle audit into suspicious-script warnings.
/// Keeping this separate lets complete security reports reuse one filesystem traversal.
pub fn security_warnings(scripts: &[LifecycleScript]) -> Vec<SecurityWarning> {
    scripts
        .iter()
        .filter_map(|script| {
            let (rule, _) = rule_for(script)?;

            Some(SecurityWarning {
                package: script.package.clone(),
                script_type: script.script_type.to_string(),
                command: script.command.clone(),
                risk_level: rule.risk_level,
                reason: rule.reason.to_string(),
            })
        })
        .collect()
}

#[cfg(test)]
mod lifecycle_tests;
#[cfg(test)]
mod tests;
