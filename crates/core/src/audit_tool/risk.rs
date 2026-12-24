use crate::{
    audit_tool::{command, rule},
    models::{RiskLevel, ScriptContext},
};

/// Estimates the risk level of a lifecycle script command.
pub fn classify(command: &str) -> RiskLevel {
    if let Some(rule) = rule::find(command) {
        return rule.risk_level;
    }

    if command::parse(command).iter().any(is_known_runtime_command) {
        return RiskLevel::Medium;
    }

    RiskLevel::Low
}

/// Estimates the risk level of a lifecycle hook that was found in `context`.
pub fn classify_in_context(command: &str, context: ScriptContext) -> RiskLevel {
    if !context.is_dormant() {
        return classify(command);
    }
    rule::find_in_context(command, context).map_or(RiskLevel::Low, |rule| rule.risk_level)
}

fn is_known_runtime_command(segment: &command::Segment) -> bool {
    matches!(
        command::executable(&segment.tokens),
        Some("node" | "tsx" | "ts-node" | "python" | "python3" | "npm" | "pnpm" | "yarn" | "bun")
    )
}
