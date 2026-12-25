//! Caches that build tools keep inside a project.

use std::{
    fs,
    path::{Path, PathBuf},
};

use super::{
    Action, Cache, Findings,
    environment::{settings, toml_setting},
    global::cargo_profiles,
};
use crate::models::{CandidateCategory, Ecosystem, Evidence, EvidenceKind, ProjectIdentity};

/// A cache one Node.js tool documents, relative to the project.
struct NodeCache {
    path: &'static str,
    name: &'static str,
    /// Dependency that must be declared, or `None` for a shared convention.
    package: Option<&'static str>,
    impact: &'static str,
}

const NODE_CACHES: &[NodeCache] = &[
    NodeCache {
        path: ".next/cache",
        name: "Next.js build cache",
        package: Some("next"),
        impact: "The next build takes longer. The last build output is kept.",
    },
    NodeCache {
        // `.turbo/config.json` beside it links the project to a remote cache.
        path: ".turbo/cache",
        name: "Turborepo cache",
        package: Some("turbo"),
        impact: "Turborepo runs every task again once.",
    },
    NodeCache {
        path: "node_modules/.vite",
        name: "Vite dependency cache",
        package: Some("vite"),
        impact: "Vite prepares dependencies again at the next start.",
    },
    NodeCache {
        path: "node_modules/.cache",
        name: "Build tool caches",
        package: None,
        impact: "Tools such as Babel, ESLint, and webpack process files again once.",
    },
    NodeCache {
        path: ".parcel-cache",
        name: "Parcel cache",
        package: Some("parcel"),
        impact: "The next build takes longer.",
    },
    NodeCache {
        path: ".angular/cache",
        name: "Angular build cache",
        package: Some("@angular/cli"),
        impact: "The next build takes longer.",
    },
    NodeCache {
        path: ".nuxt",
        name: "Nuxt generated files",
        package: Some("nuxt"),
        impact: "Nuxt creates the folder again at the next start or build.",
    },
    NodeCache {
        path: ".svelte-kit",
        name: "SvelteKit generated files",
        package: Some("@sveltejs/kit"),
        impact: "SvelteKit creates the folder again at the next start or build.",
    },
    NodeCache {
        path: "node_modules/.astro",
        name: "Astro build cache",
        package: Some("astro"),
        impact: "The next build takes longer.",
    },
];

pub(super) fn find(project: &ProjectIdentity, findings: &mut Findings) {
    match project.ecosystem {
        Ecosystem::Node => node(project, findings),
        Ecosystem::Rust => rust(project, findings),
        Ecosystem::Java | Ecosystem::Kotlin => gradle(project, findings),
        _ => {}
    }
}

fn project_cache(project: &ProjectIdentity, tool: &'static str) -> Cache {
    Cache {
        owner: project.display_name.clone(),
        category: CandidateCategory::GeneratedArtifact,
        shared: false,
        project: Some(project.root.clone()),
        ..Cache::shared(tool)
    }
}

fn node(project: &ProjectIdentity, findings: &mut Findings) {
    let Some(manifest) = settings(&project.root.join("package.json"))
        .and_then(|content| serde_json::from_str::<serde_json::Value>(&content).ok())
    else {
        return;
    };
    let declares = |package: &str| {
        ["dependencies", "devDependencies", "optionalDependencies"]
            .iter()
            .any(|section| {
                manifest
                    .get(section)
                    .is_some_and(|list| list.get(package).is_some())
            })
    };
    for cache in NODE_CACHES {
        if cache.package.is_some_and(|package| !declares(package)) {
            continue;
        }
        findings.add(Cache {
            name: cache.name.to_owned(),
            path: project.root.join(cache.path),
            evidence: Evidence::new(
                EvidenceKind::ProjectArtifact,
                match cache.package {
                    Some(package) => format!("package.json declares {package}"),
                    None => "Shared cache location for Node.js tools".to_owned(),
                },
            ),
            impact: cache.impact.to_owned(),
            is_expected: |_| true,
            ..project_cache(project, "Node.js")
        });
    }
    findings.add(Cache {
        name: "Yarn project cache".to_owned(),
        path: project.root.join(".yarn/cache"),
        evidence: Evidence::new(EvidenceKind::ProjectArtifact, "Yarn project directory"),
        impact: "Projects can commit this folder so that installs work without a network."
            .to_owned(),
        action: Action::Native("yarn cache clean".to_owned()),
        is_expected: |_| true,
        ..project_cache(project, "Yarn")
    });
}

/// Build output the project's own Cargo configuration moves elsewhere.
fn rust(project: &ProjectIdentity, findings: &mut Findings) {
    let (file, configured) = toml_setting(
        project.root.join(".cargo/config.toml"),
        &["build", "target-dir"],
    );
    let Some(configured) = configured else {
        return;
    };
    let configured = PathBuf::from(configured);
    // Cargo resolves the value relative to the directory holding `.cargo`.
    // The scanner already reports a plain `target`.
    if configured == Path::new("target") {
        return;
    }
    let target = project.root.join(configured);
    let inside = fs::canonicalize(&target)
        .ok()
        .zip(fs::canonicalize(&project.root).ok())
        .is_some_and(|(target, root)| target.starts_with(root));
    cargo_profiles(
        &target,
        &Evidence::new(
            EvidenceKind::ConfiguredLocation,
            format!("Set in {}", file.display()),
        ),
        // Output outside the project may be shared by several projects.
        inside.then_some(project.root.as_path()),
        &project.display_name,
        findings,
    );
}

fn gradle(project: &ProjectIdentity, findings: &mut Findings) {
    findings.add(Cache {
        name: "Gradle project cache".to_owned(),
        path: project.root.join(".gradle"),
        evidence: Evidence::new(
            EvidenceKind::ProjectArtifact,
            "Gradle settings are next to it",
        ),
        impact: "Gradle checks every task again once.".to_owned(),
        is_expected: |path| {
            path.join("buildOutputCleanup").is_dir()
                && !path.join("init.d").exists()
                && !path.join("gradle.properties").exists()
        },
        tools: &["gradle", "java"],
        ..project_cache(project, "Gradle")
    });
}
