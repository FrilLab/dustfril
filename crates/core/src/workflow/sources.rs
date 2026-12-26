//! Code from others that a workflow runs: actions that can change after a
//! review, and pull requests that run with the rights of the repository.

use crate::models::{RiskLevel, Workflow, WorkflowFinding, WorkflowFindingCategory};

const UNPINNED_RULE: &str = "workflow-unpinned-action";
const TARGET_RULE: &str = "workflow-pull-request-target";
const UNTRUSTED_CHECKOUT_RULE: &str = "workflow-untrusted-checkout";

/// Triggers that run with the secrets of the repository although someone else
/// can cause them.
const TRUSTED_TRIGGERS: &[&str] = &["pull_request_target", "workflow_run"];

/// Names for the code of the pull request in expressions.
const PULL_REQUEST_CODE: &[&str] = &[
    "github.event.pull_request.head",
    "github.event.workflow_run.head",
    "github.head_ref",
    "refs/pull/",
];

pub fn analyze(workflow: &Workflow, findings: &mut Vec<WorkflowFinding>) {
    let trigger = TRUSTED_TRIGGERS
        .iter()
        .copied()
        .find(|name| workflow.triggers.contains(*name));
    let mut takes_code = false;

    for (job_id, job) in &workflow.jobs {
        let finding = |step: Option<usize>| {
            WorkflowFinding {
            workflow_path: workflow.path.clone(),
            job_id: Some(job_id.clone()),
            step_index: step,
            step_name: step.and_then(|step| job.steps[step].name.clone()),
            rule_id: UNPINNED_RULE.to_owned(),
            category: WorkflowFindingCategory::UnpinnedAction,
            risk_level: RiskLevel::Medium,
            evidence: None,
            reason: "This action is named by a tag or branch, which its owner can move to other code. The new code then runs with the token and secrets of this job. Name the full commit instead.".to_owned(),
            secret_reference: None,
            exposure_sink: None,
        }
        };
        // A reusable workflow is named by the job itself.
        let uses = job.uses.iter().map(|uses| (None, uses)).chain(
            job.steps
                .iter()
                .enumerate()
                .filter_map(|(index, step)| Some((Some(index), step.uses.as_ref()?))),
        );
        for (step, uses) in uses {
            if is_unpinned(uses) {
                findings.push(WorkflowFinding {
                    evidence: Some(uses.clone()),
                    ..finding(step)
                });
            }
        }
        let Some(trigger) = trigger else { continue };
        for (index, step) in job.steps.iter().enumerate() {
            let is_checkout = step
                .uses
                .as_deref()
                .is_some_and(|uses| uses.starts_with("actions/checkout@"));
            let source = ["ref", "repository"]
                .iter()
                .filter_map(|name| step.with.get(*name)?.as_str())
                .find(|value| PULL_REQUEST_CODE.iter().any(|name| value.contains(name)));
            if let (true, Some(source)) = (is_checkout, source) {
                takes_code = true;
                findings.push(WorkflowFinding {
                    rule_id: UNTRUSTED_CHECKOUT_RULE.to_owned(),
                    category: WorkflowFindingCategory::UntrustedCode,
                    risk_level: RiskLevel::High,
                    evidence: Some(format!("{trigger}: {source}")),
                    reason: "The workflow runs with the secrets of the repository and checks out the code of a pull request, so anyone who opens one can run code with them. Use the trigger pull_request, or do not run that code.".to_owned(),
                    ..finding(Some(index))
                });
            }
        }
    }

    if !takes_code && workflow.triggers.contains(TRUSTED_TRIGGERS[0]) {
        findings.push(WorkflowFinding {
            workflow_path: workflow.path.clone(),
            job_id: None,
            step_index: None,
            step_name: None,
            rule_id: TARGET_RULE.to_owned(),
            category: WorkflowFindingCategory::UntrustedCode,
            risk_level: RiskLevel::Medium,
            evidence: Some(TRUSTED_TRIGGERS[0].to_owned()),
            reason: "This trigger gives a pull request from anyone the secrets and the write token of the repository. It is safe only as long as no step uses the code or the text of the pull request.".to_owned(),
            secret_reference: None,
            exposure_sink: None,
        });
    }
}

/// Whether the owner of an action can change what a name stands for. Local
/// actions are part of the repository, and those of GitHub are run by the
/// service that runs the workflow anyway.
fn is_unpinned(uses: &str) -> bool {
    if uses.starts_with("./") {
        return false;
    }
    if let Some(image) = uses.strip_prefix("docker://") {
        return !image.contains("@sha256:");
    }
    let Some((action, version)) = uses.split_once('@') else {
        return false;
    };
    let is_of_github = ["actions/", "github/"]
        .iter()
        .any(|owner| action.starts_with(owner));
    let is_commit = version.len() == 40 && version.bytes().all(|byte| byte.is_ascii_hexdigit());
    !is_of_github && !is_commit
}

#[cfg(test)]
mod tests {
    use tempfile::TempDir;

    use super::*;

    fn rules(content: &str) -> Vec<(String, RiskLevel)> {
        let root = TempDir::new().unwrap();
        let folder = root.path().join(".github/workflows");
        std::fs::create_dir_all(&folder).unwrap();
        std::fs::write(folder.join("test.yml"), content).unwrap();
        let mut findings = Vec::new();
        for workflow in crate::workflow::parse(root.path()).unwrap() {
            analyze(&workflow, &mut findings);
        }
        findings
            .into_iter()
            .map(|finding| (finding.rule_id, finding.risk_level))
            .collect()
    }

    #[test]
    fn only_names_that_others_can_move_are_unpinned() {
        let commit = "a".repeat(40);
        for uses in [
            "owner/action@v1",
            "owner/action@main",
            "owner/action/path@1234567",
            "docker://alpine:3",
        ] {
            assert!(is_unpinned(uses), "{uses}");
        }
        for uses in [
            "./.github/actions/local",
            "actions/checkout@v7",
            "github/codeql-action/init@v4",
            &format!("owner/action@{commit}"),
            "docker://alpine@sha256:0123",
        ] {
            assert!(!is_unpinned(uses), "{uses}");
        }
    }

    #[test]
    fn a_reusable_workflow_counts_as_an_action() {
        assert_eq!(
            rules("on: push\njobs:\n  a:\n    uses: owner/repo/.github/workflows/x.yml@main\n"),
            [(UNPINNED_RULE.to_owned(), RiskLevel::Medium)]
        );
    }

    #[test]
    fn every_way_to_write_the_trigger_is_understood() {
        for on in [
            "on: pull_request_target",
            "on: [push, pull_request_target]",
            "on:\n  pull_request_target:\n    types: [opened]",
        ] {
            assert_eq!(
                rules(&format!(
                    "{on}\njobs:\n  a:\n    steps:\n      - run: echo\n"
                )),
                [(TARGET_RULE.to_owned(), RiskLevel::Medium)],
                "{on}"
            );
        }
        assert!(rules("on: pull_request\njobs:\n  a:\n    steps:\n      - run: echo\n").is_empty());
    }

    #[test]
    fn code_of_a_pull_request_with_secrets_is_a_high_risk() {
        let job = "jobs:\n  a:\n    steps:\n      - uses: actions/checkout@v7\n        with:\n          ref: ${{ github.event.pull_request.head.sha }}\n";
        assert_eq!(
            rules(&format!("on: pull_request_target\n{job}")),
            [(UNTRUSTED_CHECKOUT_RULE.to_owned(), RiskLevel::High)]
        );
        // Without the secrets this is the usual way to test a pull request.
        assert!(rules(&format!("on: pull_request\n{job}")).is_empty());
    }
}
