//! Decides which locked npm packages are known to come from the public
//! registry. Lockfiles often leave the registry out, and then only the settings
//! of the package managers tell where a name belongs. Settings are read for
//! this decision only: their values, which can hold tokens, are never kept.

use std::{
    collections::{BTreeMap, BTreeSet},
    fs, io,
    path::{Path, PathBuf},
};

use serde_json::Value;
use url::Url;

use crate::{
    caches::{Environment, System},
    models::WithheldReason,
    yaml,
};

const MAX_SETTINGS_BYTES: u64 = 1024 * 1024;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Registry {
    Public,
    Other,
    /// The setting depends on something that is not known here.
    Unknown,
}

/// Settings of equal importance. One that points elsewhere wins, because
/// several package managers can be in use.
#[derive(Default)]
struct Level {
    default: Option<Registry>,
    scopes: BTreeMap<String, Registry>,
    unreadable: bool,
}

/// The registries in effect for one project, most important settings first.
pub(super) struct Registries(Vec<Level>);

impl Registries {
    pub fn of_project(project: &Path, environment: Option<&Environment>) -> Self {
        let Some(environment) = environment else {
            return Self(vec![Level {
                unreadable: true,
                ..Level::default()
            }]);
        };
        let home = &environment.home;
        let configuration = environment
            .variable("XDG_CONFIG_HOME")
            .unwrap_or_else(|| home.join(".config"));
        let user_npmrc = variable(environment, "npm_config_userconfig")
            .map_or_else(|| home.join(".npmrc"), PathBuf::from);
        let global_npmrc = variable(environment, "npm_config_globalconfig").map(PathBuf::from);
        let prefix = variable(environment, "npm_config_prefix").map(PathBuf::from);
        let system: &[&str] = match environment.system {
            System::Other => &[],
            _ => &[
                "/usr/local/etc/npmrc",
                "/opt/homebrew/etc/npmrc",
                "/etc/npmrc",
            ],
        };

        let mut variables = Level::default();
        variables.read_variables(environment);
        let mut levels = vec![variables];
        for files in [
            vec![
                project.join(".npmrc"),
                project.join("bunfig.toml"),
                project.join(".yarnrc.yml"),
                project.join("pnpm-workspace.yaml"),
            ],
            vec![
                user_npmrc,
                home.join(".bunfig.toml"),
                configuration.join(".bunfig.toml"),
                home.join(".yarnrc.yml"),
                configuration.join("pnpm/rc"),
                home.join("Library/Preferences/pnpm/rc"),
                configuration.join("pnpm/config.yaml"),
                home.join("Library/Preferences/pnpm/config.yaml"),
            ],
            global_npmrc
                .into_iter()
                .chain(prefix.map(|prefix| prefix.join("etc/npmrc")))
                .chain(system.iter().map(PathBuf::from))
                .collect(),
        ] {
            let mut level = Level::default();
            for file in files {
                level.read(&file, environment);
            }
            levels.push(level);
        }
        Self(levels)
    }

    /// Why a package must not be sent, if there is a reason. `stated` tells
    /// that the lockfile itself names the public registry.
    pub fn withhold(&self, name: &str, stated: bool) -> Option<WithheldReason> {
        let scope = name.split_once('/').map(|(scope, _)| scope);
        let configured = scope
            .and_then(|scope| self.find(|level| level.scopes.get(scope).copied()))
            .or_else(|| {
                (!stated)
                    .then(|| self.find(|level| level.default))
                    .flatten()
            });
        match configured {
            None | Some(Registry::Public) => None,
            Some(Registry::Other) => Some(WithheldReason::PrivateRegistry),
            Some(Registry::Unknown) => Some(WithheldReason::UnknownRegistry),
        }
    }

    fn find(&self, setting: impl Fn(&Level) -> Option<Registry>) -> Option<Registry> {
        self.0.iter().find_map(|level| {
            setting(level).or_else(|| level.unreadable.then_some(Registry::Unknown))
        })
    }
}

impl Level {
    fn set_default(&mut self, value: &str, environment: &Environment) {
        let registry = classify(value, environment);
        self.default = Some(
            self.default
                .map_or(registry, |known| stricter(known, registry)),
        );
    }

    fn set_scope(&mut self, scope: &str, value: &str, environment: &Environment) {
        let registry = classify(value, environment);
        self.scopes
            .entry(format!("@{}", scope.trim_start_matches('@')))
            .and_modify(|known| *known = stricter(*known, registry))
            .or_insert(registry);
    }

    fn read_variables(&mut self, environment: &Environment) {
        for (name, value) in &environment.variables {
            let name = name.to_ascii_lowercase();
            let Some(value) = value.to_str().filter(|value| !value.is_empty()) else {
                continue;
            };
            match name.as_str() {
                "npm_config_registry"
                | "pnpm_config_registry"
                | "bun_config_registry"
                | "yarn_npm_registry_server" => self.set_default(value, environment),
                _ => {
                    if let Some(scope) = name
                        .strip_prefix("npm_config_")
                        .and_then(|key| key.strip_suffix(":registry"))
                    {
                        self.set_scope(scope, value, environment);
                    }
                }
            }
        }
    }

    fn read(&mut self, path: &Path, environment: &Environment) {
        let content = match read_settings(path) {
            Ok(Some(content)) => content,
            Ok(None) => return,
            Err(_) => {
                self.unreadable = true;
                return;
            }
        };
        let document = match path.extension().and_then(|extension| extension.to_str()) {
            Some("toml") => toml::from_str::<Value>(&content).ok(),
            Some("yml" | "yaml") => yaml::from_str_without_custom_tags::<Value>(&content).ok(),
            _ => {
                self.read_npmrc(&content, environment);
                return;
            }
        };
        match document {
            Some(document) => self.read_document(&document, environment),
            None => self.unreadable = true,
        }
    }

    fn read_npmrc(&mut self, content: &str, environment: &Environment) {
        for line in content.lines().map(str::trim) {
            if line.starts_with(['#', ';']) {
                continue;
            }
            let Some((key, value)) = line.split_once('=') else {
                continue;
            };
            let key = unquote(key);
            if key == "registry" {
                self.set_default(unquote(value), environment);
            } else if let Some(scope) = key.strip_suffix(":registry") {
                self.set_scope(scope, unquote(value), environment);
            }
        }
    }

    /// Bun, Yarn, and pnpm name the same two settings differently.
    fn read_document(&mut self, document: &Value, environment: &Environment) {
        let install = document.get("install");
        for value in [
            install.and_then(|install| install.get("registry")),
            document.get("npmRegistryServer"),
            document.get("registry"),
        ]
        .into_iter()
        .flatten()
        {
            self.set_default(address(value), environment);
        }
        for scopes in [
            install.and_then(|install| install.get("scopes")),
            document.get("npmScopes"),
            document.get("registries"),
        ]
        .into_iter()
        .flatten()
        .filter_map(Value::as_object)
        {
            for (scope, value) in scopes {
                if scope == "default" {
                    self.set_default(address(value), environment);
                } else if document.get("npmScopes").is_none()
                    || value.get("npmRegistryServer").is_some()
                {
                    self.set_scope(scope, address(value), environment);
                }
            }
        }
    }
}

/// The address in a setting. Anything else is an address nobody can check.
fn address(value: &Value) -> &str {
    value
        .as_str()
        .or_else(|| value.get("url")?.as_str())
        .or_else(|| value.get("npmRegistryServer")?.as_str())
        .unwrap_or_default()
}

fn stricter(left: Registry, right: Registry) -> Registry {
    match (left, right) {
        (Registry::Other, _) | (_, Registry::Other) => Registry::Other,
        (Registry::Unknown, _) | (_, Registry::Unknown) => Registry::Unknown,
        _ => Registry::Public,
    }
}

fn classify(value: &str, environment: &Environment) -> Registry {
    let Some(value) = expand(value, environment) else {
        return Registry::Unknown;
    };
    match Url::parse(&value) {
        Ok(url)
            if url.scheme() == "https"
                && url.port().is_none()
                && url.path().trim_matches('/').is_empty()
                && matches!(
                    url.host_str(),
                    Some("registry.npmjs.org" | "registry.yarnpkg.com")
                ) =>
        {
            Registry::Public
        }
        Ok(_) => Registry::Other,
        Err(_) => Registry::Unknown,
    }
}

/// Replaces `${NAME}` as npm does. An application started from the Finder does
/// not see the variables of a shell, so a missing one is not an empty one.
fn expand(value: &str, environment: &Environment) -> Option<String> {
    let mut expanded = String::new();
    let mut rest = value;
    while let Some(start) = rest.find("${") {
        let end = start + rest[start..].find('}')?;
        expanded.push_str(&rest[..start]);
        expanded.push_str(environment.variables.get(&rest[start + 2..end])?.to_str()?);
        rest = &rest[end + 1..];
    }
    if rest.contains('$') {
        return None;
    }
    Some(expanded + rest)
}

/// npm reads its variables in any case.
fn variable<'a>(environment: &'a Environment, name: &str) -> Option<&'a str> {
    environment
        .variables
        .iter()
        .find(|(key, _)| key.eq_ignore_ascii_case(name))
        .and_then(|(_, value)| value.to_str())
        .filter(|value| !value.is_empty())
}

fn unquote(value: &str) -> &str {
    value.trim().trim_matches(['"', '\''])
}

/// `None` when there is no such file.
fn read_settings(path: &Path) -> io::Result<Option<String>> {
    match fs::metadata(path) {
        Err(error)
            if matches!(
                error.kind(),
                io::ErrorKind::NotFound | io::ErrorKind::NotADirectory
            ) =>
        {
            Ok(None)
        }
        Err(error) => Err(error),
        Ok(metadata) if !metadata.is_file() || metadata.len() > MAX_SETTINGS_BYTES => {
            Err(io::Error::other("not a settings file"))
        }
        Ok(_) => fs::read_to_string(path).map(Some),
    }
}

/// Scopes of the projects themselves. Their other packages are probably from
/// the same owner, and private packages at npmjs.com cannot be told apart from
/// public ones. A project that is published for everyone makes its scope public.
pub(super) fn own_scopes(projects: &[PathBuf]) -> BTreeSet<String> {
    let mut own = BTreeSet::new();
    let mut public = BTreeSet::new();
    for project in projects {
        let Some(manifest) = fs::read_to_string(project.join("package.json"))
            .ok()
            .and_then(|content| serde_json::from_str::<Value>(&content).ok())
        else {
            continue;
        };
        let Some((scope, _)) = manifest
            .get("name")
            .and_then(Value::as_str)
            .filter(|name| name.starts_with('@'))
            .and_then(|name| name.split_once('/'))
        else {
            continue;
        };
        own.insert(scope.to_owned());
        let is_public = manifest.get("private").and_then(Value::as_bool) != Some(true)
            && manifest
                .pointer("/publishConfig/access")
                .and_then(Value::as_str)
                == Some("public");
        if is_public {
            public.insert(scope.to_owned());
        }
    }
    own.retain(|scope| !public.contains(scope));
    own
}

#[cfg(test)]
mod tests {
    use tempfile::TempDir;

    use super::*;

    struct Fixture {
        _temp: TempDir,
        project: PathBuf,
        environment: Environment,
    }

    impl Fixture {
        fn new() -> Self {
            let temp = TempDir::new().unwrap();
            let project = temp.path().join("project");
            let home = temp.path().join("home");
            fs::create_dir_all(&project).unwrap();
            fs::create_dir_all(&home).unwrap();
            Self {
                project,
                environment: Environment {
                    home,
                    ..Environment::isolated()
                },
                _temp: temp,
            }
        }

        fn project(self, file: &str, content: &str) -> Self {
            fs::write(self.project.join(file), content).unwrap();
            self
        }

        fn home(self, file: &str, content: &str) -> Self {
            let path = self.environment.home.join(file);
            fs::create_dir_all(path.parent().unwrap()).unwrap();
            fs::write(path, content).unwrap();
            self
        }

        fn variable(mut self, name: &str, value: &str) -> Self {
            self.environment.variables.insert(name.into(), value.into());
            self
        }

        fn withhold(&self, name: &str, stated: bool) -> Option<WithheldReason> {
            Registries::of_project(&self.project, Some(&self.environment)).withhold(name, stated)
        }
    }

    const PRIVATE: Option<WithheldReason> = Some(WithheldReason::PrivateRegistry);
    const UNKNOWN: Option<WithheldReason> = Some(WithheldReason::UnknownRegistry);

    #[test]
    fn without_settings_packages_come_from_the_public_registry() {
        let fixture = Fixture::new();
        assert_eq!(fixture.withhold("lodash", false), None);
        assert_eq!(fixture.withhold("@types/node", false), None);
    }

    #[test]
    fn a_private_default_registry_withholds_what_the_lockfile_does_not_state() {
        for fixture in [
            Fixture::new().project(".npmrc", "registry=https://npm.internal/\n"),
            Fixture::new().home(".npmrc", "registry = \"https://npm.internal/\"\n"),
            Fixture::new().home(
                ".bunfig.toml",
                "[install]\nregistry = \"https://npm.internal\"",
            ),
            Fixture::new().project(
                "bunfig.toml",
                "[install]\nregistry = { url = \"https://npm.internal\", token = \"$TOKEN\" }",
            ),
            Fixture::new().project(".yarnrc.yml", "npmRegistryServer: https://npm.internal"),
            Fixture::new().project(
                "pnpm-workspace.yaml",
                "registries:\n  default: https://npm.internal\n",
            ),
            Fixture::new().home(".config/pnpm/rc", "registry=https://npm.internal/"),
            Fixture::new().variable("NPM_CONFIG_REGISTRY", "https://npm.internal/"),
            // The same host, but a private path behind it.
            Fixture::new().project(".npmrc", "registry=https://registry.npmjs.org/private/"),
        ] {
            assert_eq!(fixture.withhold("lodash", false), PRIVATE);
            assert_eq!(fixture.withhold("@s/a", false), PRIVATE);
            assert_eq!(fixture.withhold("lodash", true), None);
        }
    }

    #[test]
    fn a_scope_with_its_own_registry_is_withheld_even_with_a_public_address() {
        for fixture in [
            Fixture::new().home(".npmrc", "@acme:registry=https://npm.internal/"),
            Fixture::new().project(
                "bunfig.toml",
                "[install.scopes]\nacme = { url = \"https://npm.internal\" }",
            ),
            Fixture::new().project(
                ".yarnrc.yml",
                "npmScopes:\n  acme:\n    npmRegistryServer: https://npm.internal\n  other:\n    npmAlwaysAuth: true\n",
            ),
        ] {
            assert_eq!(fixture.withhold("@acme/tool", true), PRIVATE);
            assert_eq!(fixture.withhold("@acme/tool", false), PRIVATE);
            assert_eq!(fixture.withhold("@other/tool", false), None);
            assert_eq!(fixture.withhold("acme", false), None);
        }
    }

    #[test]
    fn project_settings_come_before_those_of_the_user() {
        let fixture = Fixture::new()
            .project(".npmrc", "registry=https://registry.npmjs.org/")
            .home(".npmrc", "registry=https://npm.internal/");
        assert_eq!(fixture.withhold("lodash", false), None);
    }

    #[test]
    fn settings_that_cannot_be_read_are_never_taken_for_public() {
        for fixture in [
            Fixture::new().project(".npmrc", "registry=${COMPANY_REGISTRY}"),
            Fixture::new().project("bunfig.toml", "[install"),
            Fixture::new().project(".yarnrc.yml", "npmRegistryServer: ["),
            Fixture::new().project(
                ".yarnrc.yml",
                "npmRegistryServer: !other https://registry.npmjs.org\n",
            ),
        ] {
            assert_eq!(fixture.withhold("lodash", false), UNKNOWN);
        }
        let directory = Fixture::new();
        fs::create_dir(directory.project.join(".npmrc")).unwrap();
        assert_eq!(directory.withhold("lodash", false), UNKNOWN);
        assert_eq!(
            Registries::of_project(&directory.project, None).withhold("lodash", false),
            UNKNOWN
        );

        let known = Fixture::new()
            .project(".npmrc", "registry=${COMPANY_REGISTRY}")
            .variable("COMPANY_REGISTRY", "https://registry.npmjs.org");
        assert_eq!(known.withhold("lodash", false), None);
    }

    #[test]
    fn the_scope_of_the_project_is_private_until_it_is_published() {
        let temp = TempDir::new().unwrap();
        let projects = ["a", "b", "c"].map(|name| temp.path().join(name));
        for (project, manifest) in projects.iter().zip([
            r#"{"name":"@acme/app"}"#,
            r#"{"name":"@open/app","publishConfig":{"access":"public"}}"#,
            r#"{"name":"plain"}"#,
        ]) {
            fs::create_dir(project).unwrap();
            fs::write(project.join("package.json"), manifest).unwrap();
        }
        assert_eq!(own_scopes(&projects), BTreeSet::from(["@acme".to_owned()]));
    }
}
