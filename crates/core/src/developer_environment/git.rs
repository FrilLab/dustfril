//! Settings and hooks that make Git start programs or trust too much.

use std::{
    fs,
    path::{Path, PathBuf},
};

use git2::{Config, Repository};
use url::Url;

use super::Text;
use crate::models::{EnvironmentCheck, EnvironmentFinding, RiskLevel};

const STARTS_PROGRAM: Text = Text {
    reason: "This repository setting makes Git start a program. A setting of a repository that you copied or unpacked can come from someone else.",
    advice: "Read the setting with git config --local --list, and remove it if you did not set it.",
};
const FILE_MONITOR: Text = Text {
    reason: "This repository setting makes Git start a program on almost every command, even on git status.",
    advice: STARTS_PROGRAM.advice,
};
const NO_CERTIFICATE_CHECK: Text = Text {
    reason: "Git does not check the certificate of the server, so someone in the network can read and change what is transferred.",
    advice: "Remove the setting. For a server with its own certificate, set http.sslCAInfo instead.",
};
const PASSWORD_IN_ADDRESS: Text = Text {
    reason: "The address of a remote contains sign-in data. It is stored as plain text and appears in the output of Git.",
    advice: "Replace the token or password at the service, and set the address again without it.",
};
const PLAIN_CREDENTIALS: Text = Text {
    reason: "Git stores passwords and tokens in a plain text file.",
    advice: "Use the keychain of the system, such as the helper osxkeychain on macOS.",
};
const OTHER_ADDRESS: Text = Text {
    reason: "This repository setting replaces addresses, so Git can contact another server than the one that is shown.",
    advice: STARTS_PROGRAM.advice,
};
const HOOKS: Text = Text {
    reason: "Git starts these programs by itself, for example on a commit. Git does not copy hooks with a repository, so a tool or a person put them there.",
    advice: "Read the files if you do not know which tool installed them.",
};
const HOOKS_ELSEWHERE: Text = Text {
    reason: "Git starts hooks from a folder outside of this repository.",
    advice: "Check that the folder belongs to you or to a tool that you know.",
};

pub(super) fn check_repository(
    folder: &Path,
    repository: &Repository,
    findings: &mut Vec<EnvironmentFinding>,
) {
    let file = repository.commondir().join("config");
    // Only this file. The settings of the account are checked once.
    let config = Config::open(&file).ok();
    if let Some(config) = &config {
        check_settings(config, &file, true, findings);
    }

    let chosen = config.and_then(|config| config.get_path("core.hookspath").ok());
    let hooks = match &chosen {
        Some(path) => folder.join(path),
        None => repository.commondir().join("hooks"),
    };
    let names = active_hooks(&hooks);
    if names.is_empty() {
        return;
    }
    let is_elsewhere = chosen.is_some() && !is_inside(&hooks, folder);
    findings.push(if is_elsewhere {
        HOOKS_ELSEWHERE.finding(
            EnvironmentCheck::GitHooks,
            RiskLevel::Medium,
            &hooks,
            names.join(", "),
        )
    } else {
        HOOKS.finding(
            EnvironmentCheck::GitHooks,
            RiskLevel::Low,
            &hooks,
            names.join(", "),
        )
    });
}

/// Checks the settings for all repositories. The user made them, so programs
/// are expected there.
pub(super) fn check_account(home: &Path, findings: &mut Vec<EnvironmentFinding>) {
    for file in [home.join(".gitconfig"), home.join(".config/git/config")] {
        if file.is_file()
            && let Ok(config) = Config::open(&file)
        {
            check_settings(&config, &file, false, findings);
        }
    }
}

fn check_settings(
    config: &Config,
    file: &Path,
    of_repository: bool,
    findings: &mut Vec<EnvironmentFinding>,
) {
    let Ok(entries) = config.entries(None) else {
        return;
    };
    let mut seen = std::collections::HashSet::new();
    let _ = entries.for_each(|entry| {
        let (Ok(name), Ok(value)) = (entry.name(), entry.value()) else {
            return;
        };
        let Some((risk, text)) = judge(name, value, of_repository) else {
            return;
        };
        // The value is never shown. It can hold a password.
        if seen.insert(name.to_owned()) {
            findings.push(text.finding(EnvironmentCheck::GitSettings, risk, file, name));
        }
    });
}

fn judge(name: &str, value: &str, of_repository: bool) -> Option<(RiskLevel, &'static Text)> {
    let name = name.to_ascii_lowercase();
    let (section, key) = (name.split('.').next()?, name.rsplit('.').next()?);
    match (section, key) {
        ("http", "sslverify") if is_no(value) => Some((RiskLevel::High, &NO_CERTIFICATE_CHECK)),
        ("remote", "url" | "pushurl") if has_credentials(value) => {
            Some((RiskLevel::High, &PASSWORD_IN_ADDRESS))
        }
        ("url", _) if has_credentials(&name) => Some((RiskLevel::High, &PASSWORD_IN_ADDRESS)),
        ("credential", "helper") if value.split_whitespace().next() == Some("store") => {
            Some((RiskLevel::Medium, &PLAIN_CREDENTIALS))
        }
        _ if !of_repository => None,
        ("core", "fsmonitor") if !is_yes(value) && !is_no(value) => {
            Some((RiskLevel::High, &FILE_MONITOR))
        }
        ("url", "insteadof" | "pushinsteadof") => Some((RiskLevel::Medium, &OTHER_ADDRESS)),
        ("core", "sshcommand" | "pager" | "editor" | "askpass" | "gitproxy")
        | ("sequence", "editor")
        | ("gpg", "program")
        | ("diff", "external" | "command" | "textconv")
        | ("merge", "driver")
        | ("difftool" | "mergetool", "cmd") => Some((RiskLevel::Medium, &STARTS_PROGRAM)),
        // Git LFS writes the same three settings into every repository.
        ("filter", "clean" | "smudge" | "process") if !value.starts_with("git-lfs ") => {
            Some((RiskLevel::Medium, &STARTS_PROGRAM))
        }
        ("credential", "helper") if value.starts_with('!') || value.contains('/') => {
            Some((RiskLevel::Medium, &STARTS_PROGRAM))
        }
        ("alias", _) if value.starts_with('!') => Some((RiskLevel::Medium, &STARTS_PROGRAM)),
        _ => None,
    }
}

fn is_yes(value: &str) -> bool {
    ["true", "yes", "on", "1", ""].contains(&value.to_ascii_lowercase().as_str())
}

fn is_no(value: &str) -> bool {
    ["false", "no", "off", "0"].contains(&value.to_ascii_lowercase().as_str())
}

/// Whether a web address holds a password, or a token instead of a user name.
fn has_credentials(address: &str) -> bool {
    let address = address.strip_prefix("url.").unwrap_or(address);
    Url::parse(address).is_ok_and(|url| {
        matches!(url.scheme(), "http" | "https")
            && (url.password().is_some_and(|password| !password.is_empty())
                || url.username().len() >= 20)
    })
}

/// Hooks that Git would start. The samples of Git are never started.
fn active_hooks(folder: &Path) -> Vec<String> {
    let mut names = fs::read_dir(folder)
        .into_iter()
        .flatten()
        .flatten()
        .filter(|entry| is_program(&entry.path()))
        .filter_map(|entry| entry.file_name().into_string().ok())
        .filter(|name| HOOK_NAMES.contains(&name.as_str()))
        .collect::<Vec<_>>();
    names.sort();
    names
}

const HOOK_NAMES: &[&str] = &[
    "applypatch-msg",
    "commit-msg",
    "fsmonitor-watchman",
    "post-applypatch",
    "post-checkout",
    "post-commit",
    "post-merge",
    "post-rewrite",
    "pre-applypatch",
    "pre-auto-gc",
    "pre-commit",
    "pre-merge-commit",
    "pre-push",
    "pre-rebase",
    "prepare-commit-msg",
    "reference-transaction",
];

#[cfg(unix)]
fn is_program(path: &Path) -> bool {
    use std::os::unix::fs::PermissionsExt;

    fs::metadata(path)
        .is_ok_and(|metadata| metadata.is_file() && metadata.permissions().mode() & 0o111 != 0)
}

#[cfg(not(unix))]
fn is_program(path: &Path) -> bool {
    path.is_file()
}

fn is_inside(path: &Path, folder: &Path) -> bool {
    let canonical = |path: &Path| fs::canonicalize(path).unwrap_or_else(|_| PathBuf::from(path));
    canonical(path).starts_with(canonical(folder))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn settings_are_judged_by_what_they_can_do() {
        use RiskLevel::{High, Medium};
        let risk = |name: &str, value: &str| judge(name, value, true).map(|(risk, _)| risk);

        assert_eq!(risk("core.fsmonitor", "./x.sh"), Some(High));
        for usual in ["true", "false", "1"] {
            assert_eq!(risk("core.fsmonitor", usual), None);
        }
        assert_eq!(risk("http.https://a.test/.sslVerify", "false"), Some(High));
        assert_eq!(risk("http.sslverify", "true"), None);
        assert_eq!(risk("filter.lfs.process", "git-lfs filter-process"), None);
        assert_eq!(risk("filter.x.clean", "./run"), Some(Medium));
        assert_eq!(risk("alias.st", "status"), None);
        assert_eq!(risk("alias.st", "!sh -c x"), Some(Medium));
        assert_eq!(risk("credential.helper", "osxkeychain"), None);
        assert_eq!(risk("credential.helper", "store"), Some(Medium));
        // The user's own settings are expected to name programs.
        assert!(judge("core.editor", "vim", false).is_none());
    }

    #[test]
    fn only_addresses_with_sign_in_data_are_reported() {
        for address in [
            "https://user:secret@git.test/a.git",
            "https://0123456789abcdef0123456789@git.test/a.git",
        ] {
            assert!(has_credentials(address), "{address}");
        }
        for address in [
            "https://git.test/a.git",
            "https://user@git.test/a.git",
            "git@github.com:a/b.git",
            "ssh://git@git.test/a.git",
        ] {
            assert!(!has_credentials(address), "{address}");
        }
    }
}
