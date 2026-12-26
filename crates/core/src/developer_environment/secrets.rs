//! Files that hold passwords, tokens, or private keys. What was found is never
//! kept: a match consists of a place and a kind.

use std::{
    fs,
    path::{Path, PathBuf},
};

use git2::Repository;
use rayon::prelude::*;

use super::Text;
use crate::{
    error::{DustError, DustResult},
    fs::is_cloud_placeholder,
    models::{EnvironmentCheck, EnvironmentFinding, RiskLevel},
    operation::CancellationToken,
};

/// Larger files are data or generated. Settings and sources are smaller.
const MAX_BYTES: u64 = 1024 * 1024;

const TRACKED: Text = Text {
    reason: "This looks like a secret in a file that Git tracks, so everyone with a copy of the repository has it.",
    advice: "Replace it at the service first. Removing it from the file does not remove it from the history.",
};
const UNPROTECTED: Text = Text {
    reason: "This looks like a secret in a file that Git does not ignore, so the next commit can include it.",
    advice: "Add the file to .gitignore, or move the secret to the keychain or to a file outside of the project.",
};
const LOCAL: Text = Text {
    reason: "This looks like a secret in a file that stays on this computer. Every program that you start can read it.",
    advice: "Nothing needs to be done if you put it there. Do not copy the folder to others.",
};
const ENVIRONMENT_FILE: Text = Text {
    reason: "Git tracks this file, which usually holds passwords and tokens.",
    advice: "Check what is in it. Keep only an example without real values in the repository.",
};
const READABLE: Text = Text {
    reason: "Other accounts on this computer may read this file with sign-in data.",
    advice: "Take the permission away with chmod 600.",
};

/// Beginning of a token, the number of characters that must follow, and what
/// it opens. These formats are documented by the services.
const TOKENS: &[(&str, usize, &str)] = &[
    ("AKIA", 16, "AWS access key"),
    ("ghp_", 36, "GitHub token"),
    ("gho_", 36, "GitHub token"),
    ("ghs_", 36, "GitHub token"),
    ("github_pat_", 60, "GitHub token"),
    ("glpat-", 20, "GitLab token"),
    ("npm_", 36, "npm token"),
    ("xoxb-", 30, "Slack token"),
    ("xoxp-", 30, "Slack token"),
    ("sk_live_", 24, "Stripe key"),
    ("rk_live_", 24, "Stripe key"),
    ("AIza", 35, "Google API key"),
    ("sk-ant-", 40, "Anthropic API key"),
    ("sk-proj-", 40, "OpenAI API key"),
];

/// Beginnings of tokens that have a line or a dash further on.
const WITH_SEPARATORS: &[&str] = &[
    "github_pat_",
    "glpat-",
    "xoxb-",
    "xoxp-",
    "AIza",
    "sk-ant-",
    "sk-proj-",
];

pub(super) struct Secret {
    pub path: PathBuf,
    line: usize,
    kind: &'static str,
}

impl Secret {
    pub(super) fn finding(&self, repository: Option<&(PathBuf, Repository)>) -> EnvironmentFinding {
        let (risk, text) = match repository {
            Some((folder, repository)) if is_tracked(&self.path, folder, repository) => {
                (RiskLevel::High, &TRACKED)
            }
            Some((_, repository)) if !repository.is_path_ignored(&self.path).unwrap_or(false) => {
                (RiskLevel::Medium, &UNPROTECTED)
            }
            _ => (RiskLevel::Low, &LOCAL),
        };
        EnvironmentFinding {
            line: Some(self.line),
            ..text.finding(EnvironmentCheck::Secrets, risk, &self.path, self.kind)
        }
    }
}

/// Regular files in one folder that can be read without a download.
pub(super) fn readable_files(folder: &Path) -> Vec<PathBuf> {
    fs::read_dir(folder)
        .into_iter()
        .flatten()
        .flatten()
        .filter(|entry| {
            // This is the metadata of the entry itself, so links are left out.
            entry.metadata().is_ok_and(|metadata| {
                metadata.is_file()
                    && (1..=MAX_BYTES).contains(&metadata.len())
                    && !is_cloud_placeholder(&metadata)
            })
        })
        .map(|entry| entry.path())
        .collect()
}

pub(super) fn search(
    files: &[PathBuf],
    cancellation: &CancellationToken,
) -> DustResult<Vec<Secret>> {
    let found = files
        .par_iter()
        .filter(|_| !cancellation.is_cancelled())
        .flat_map_iter(|path| {
            let content = fs::read(path).unwrap_or_default();
            let in_npmrc = path.file_name().is_some_and(|name| name == ".npmrc");
            secrets_in(&content, in_npmrc)
                .into_iter()
                .map(|(line, kind)| Secret {
                    path: path.clone(),
                    line,
                    kind,
                })
                .collect::<Vec<_>>()
        })
        .collect();
    if cancellation.is_cancelled() {
        return Err(DustError::Cancelled);
    }
    Ok(found)
}

fn secrets_in(content: &[u8], in_npmrc: bool) -> Vec<(usize, &'static str)> {
    if content.iter().take(8000).any(|byte| *byte == 0) {
        return Vec::new();
    }
    let content = String::from_utf8_lossy(content);
    let mut found = Vec::new();
    let mut lines = content.lines().enumerate().peekable();
    while let Some((index, line)) = lines.next() {
        let next = lines.peek().map_or("", |(_, next)| next);
        let kind = if line.contains("-----BEGIN ") && line.contains("PRIVATE KEY-----") {
            // Code that handles keys names the header, but has no key below it.
            is_key_material(line, next).then_some("Private key")
        } else {
            token_in(line).or_else(|| (in_npmrc && has_registry_token(line)).then_some("npm token"))
        };
        found.extend(kind.map(|kind| (index + 1, kind)));
    }
    found
}

fn token_in(line: &str) -> Option<&'static str> {
    TOKENS.iter().find_map(|(start, length, kind)| {
        line.match_indices(start)
            .any(|(at, _)| {
                let is_start = !line[..at].ends_with(|before: char| before.is_ascii_alphanumeric());
                let rest = &line[at + start.len()..];
                // Most services use letters and digits only. A longer name with
                // separators is an identifier in a program.
                let separators = if WITH_SEPARATORS.contains(start) {
                    "_-"
                } else {
                    ""
                };
                let end = rest
                    .find(|part: char| !part.is_ascii_alphanumeric() && !separators.contains(part))
                    .unwrap_or(rest.len());
                is_start && end >= *length && !is_example(&rest[..end])
            })
            .then_some(*kind)
    })
}

/// Documentation and tests use made-up tokens with few different characters,
/// and random ones are never lowercase words alone.
fn is_example(token: &str) -> bool {
    let different = token
        .bytes()
        .collect::<std::collections::HashSet<_>>()
        .len();
    let is_random = token
        .bytes()
        .any(|byte| byte.is_ascii_digit() || byte.is_ascii_uppercase());
    different < 8 || !is_random || token.to_ascii_uppercase().contains("EXAMPLE")
}

fn is_key_material(line: &str, next: &str) -> bool {
    let body = line
        .rsplit("PRIVATE KEY-----")
        .next()
        .map(|rest| rest.trim_start_matches("\\n"))
        .filter(|rest| rest.len() >= 40)
        .unwrap_or(next)
        .trim();
    // An encrypted key starts with its headers.
    body.starts_with("Proc-Type:")
        || (body.len() >= 40
            && body
                .bytes()
                .take(40)
                .all(|byte| byte.is_ascii_alphanumeric() || b"+/=".contains(&byte))
            && !is_example(body))
}

/// A sign-in for a registry. A reference to a variable is not one.
fn has_registry_token(line: &str) -> bool {
    line.split_once('=').is_some_and(|(name, value)| {
        let value = value.trim().trim_matches('"');
        !line.trim_start().starts_with(['#', ';'])
            && ["_authToken", "_password", "_auth"]
                .iter()
                .any(|setting| name.trim().ends_with(setting))
            && value.len() >= 8
            && !value.contains("${")
    })
}

fn is_tracked(path: &Path, folder: &Path, repository: &Repository) -> bool {
    path.strip_prefix(folder).is_ok_and(|relative| {
        repository
            .index()
            .is_ok_and(|index| index.get_path(relative, 0).is_some())
    })
}

/// An environment file in the repository, whatever is in it.
pub(super) fn shared_environment_file(
    path: &Path,
    folder: &Path,
    repository: &Repository,
) -> Option<EnvironmentFinding> {
    let name = path.file_name()?.to_str()?;
    let is_environment = name == ".env" || name.starts_with(".env.");
    let is_template = ["example", "sample", "template", "dist", "defaults"]
        .iter()
        .any(|part| name.ends_with(part));
    (is_environment && !is_template && is_tracked(path, folder, repository))
        .then(|| ENVIRONMENT_FILE.finding(EnvironmentCheck::Secrets, RiskLevel::Medium, path, name))
}

/// Reads permissions only. The content of these files is never opened.
pub(super) fn check_credential_files(home: &Path, findings: &mut Vec<EnvironmentFinding>) {
    let keys = fs::read_dir(home.join(".ssh"))
        .into_iter()
        .flatten()
        .flatten()
        .map(|entry| entry.path())
        .filter(|path| {
            path.file_name()
                .and_then(|name| name.to_str())
                .is_some_and(|name| name.starts_with("id_") && !name.ends_with(".pub"))
        });
    let files = [
        ".aws/credentials",
        ".npmrc",
        ".netrc",
        ".git-credentials",
        ".pypirc",
        ".docker/config.json",
        ".kube/config",
        ".cargo/credentials.toml",
        ".config/gh/hosts.yml",
    ];
    for path in keys.chain(files.iter().map(|file| home.join(file))) {
        if is_readable_by_others(&path) {
            let name = path
                .strip_prefix(home)
                .unwrap_or(&path)
                .display()
                .to_string();
            findings.push(READABLE.finding(
                EnvironmentCheck::CredentialFiles,
                RiskLevel::Medium,
                &path,
                name,
            ));
        }
    }
}

#[cfg(unix)]
fn is_readable_by_others(path: &Path) -> bool {
    use std::os::unix::fs::PermissionsExt;

    fs::metadata(path)
        .is_ok_and(|metadata| metadata.is_file() && metadata.permissions().mode() & 0o044 != 0)
}

#[cfg(not(unix))]
fn is_readable_by_others(_path: &Path) -> bool {
    false
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Tests put tokens together, so that this file has none in it.
    fn token(start: &str, length: usize) -> String {
        let characters = "aB3dE5fG7hJ9kL2mN4pQ6rS8tU1vW0xY".chars().cycle();
        format!("{start}{}", characters.take(length).collect::<String>())
    }

    fn key_header(kind: &str) -> String {
        format!("-----BEGIN {kind}{}-----", "PRIVATE KEY")
    }

    #[test]
    fn finds_every_known_kind_of_token() {
        for (start, length, kind) in TOKENS {
            let line = format!("key = \"{}\"", token(start, *length));
            assert_eq!(secrets_in(line.as_bytes(), false), [(1, *kind)]);
        }
    }

    #[test]
    fn made_up_and_partial_tokens_are_not_reported() {
        for line in [
            format!("ghp_{}", "x".repeat(36)),
            format!("AKIA{}", "IOSFODNN7EXAMPLE"),
            token("ghp_", 20),
            "fn npm_packages_are_compared_with_the_lockfile_1_2() {".to_owned(),
            "let sk_live_customers_are_never_charged_twice = 1;".to_owned(),
            format!("class {}-button-with-a-long-class-name", "glpat"),
            token("wordghp_", 36),
            format!("{}\";\nlet end = 1;", key_header("")),
        ] {
            assert!(secrets_in(line.as_bytes(), false).is_empty(), "{line}");
        }
    }

    #[test]
    fn finds_a_private_key_and_names_its_line() {
        let key = format!("\n-----BEGIN OPENSSH PRIVATE KEY-----\n{}\n", token("", 70));
        assert_eq!(secrets_in(key.as_bytes(), false), [(2, "Private key")]);
    }

    #[test]
    fn a_registry_sign_in_counts_only_when_it_is_written_out() {
        let found = |line: &str| !secrets_in(line.as_bytes(), true).is_empty();
        assert!(found("//npm.test/:_authToken=0f3c-77aa-12bd"));
        assert!(!found("//npm.test/:_authToken=${NPM_TOKEN}"));
        assert!(!found("; //npm.test/:_authToken=0f3c-77aa-12bd"));
        assert!(!found("registry=https://npm.test/"));
    }

    #[test]
    fn data_files_are_not_searched() {
        let mut content = vec![0, 1, 2];
        content.extend(token("ghp_", 36).bytes());
        assert!(secrets_in(&content, false).is_empty());
    }
}
