use std::path::PathBuf;

use clap::{
    Args, Parser, Subcommand,
    builder::{PossibleValuesParser, TypedValueParser},
};
use dustfril_core::models::Ecosystem;

/// DustFril CLI
#[derive(Parser)]
#[command(
    name = "dfr",
    version,
    about = "Development artifact analyzer and cleaner"
)]
pub struct Cli {
    #[command(subcommand)]
    pub command: Commands,
}

/// Available commands
#[derive(Subcommand)]
pub enum Commands {
    /// Scan build artifacts
    Scan(PathArgs),

    /// Analyze artifact disk usage
    Analyze(AnalyzeArgs),

    /// Create an explicit generated-artifact size snapshot
    Snapshot(PathArgs),

    /// Clean detected artifacts
    Clean(CleanArgs),

    /// List what belongs to a file, project, tool cache, or application
    Related(RelatedArgs),

    /// List what removed applications left behind on macOS, and whether it can go
    Leftovers(LeftoverArgs),

    /// Show the largest folders and files of a folder without changing it
    Explore(ExploreArgs),

    /// Measure and clean caches of development tools
    #[command(visible_alias = "cache")]
    Caches(CachesArgs),

    /// List Docker data, models, test browsers, old repositories, and archives
    #[command(subcommand)]
    Inventory(InventoryCommands),

    /// Save workspaces, protect folders, and scan several folders together
    #[command(visible_alias = "workspace")]
    Workspaces(WorkspacesArgs),

    /// Print facts for a problem report, without names or paths
    Diagnostics,

    /// Show the unified local activity history
    History(HistoryArgs),

    /// Audit lifecycle scripts
    Audit(PathArgs),

    /// Report dependency inventory and explicit baseline changes
    #[command(name = "dependencies", visible_alias = "dependency")]
    Dependencies(DependencyArgs),

    /// List or run installed analyzers that look for unused dependencies
    Unused(UnusedArgs),

    /// Scan lifecycle scripts for suspicious commands
    Security(SecurityArgs),

    /// Show storage, lockfiles, and supply-chain findings of one project
    Project(ProjectArgs),

    /// Compare selected development-tool executables with local baselines
    Integrity(IntegrityArgs),
}

#[derive(Subcommand)]
pub enum InventoryCommands {
    /// Ask a running local Docker for its disk usage
    Docker {
        /// Use this Docker context instead of the current one
        #[arg(long, value_name = "NAME")]
        context: Option<String>,
        #[command(flatten)]
        export: ExportArgs,
    },

    /// List models and test browsers of Hugging Face, Ollama, and Playwright
    Models {
        #[command(flatten)]
        export: ExportArgs,
    },

    /// List repositories, worktrees, large archives, and installers
    Files {
        /// Folders to look in. Saved workspaces are used without one
        paths: Vec<PathBuf>,
        #[command(flatten)]
        export: ExportArgs,
    },
}

#[derive(Args)]
pub struct ExportArgs {
    /// Also write the report to this file.
    #[arg(long, value_name = "FILE")]
    pub json: Option<PathBuf>,

    /// Write full paths to the report file.
    #[arg(long, requires = "json")]
    pub include_paths: bool,
}

#[derive(Args)]
pub struct RelatedArgs {
    pub target: PathBuf,

    #[command(flatten)]
    pub selection: SelectionArgs,
}

#[derive(Args)]
pub struct LeftoverArgs {
    #[command(flatten)]
    pub selection: SelectionArgs,

    #[command(flatten)]
    pub export: ExportArgs,
}

/// Picks items by the numbers that a list shows.
#[derive(Args)]
pub struct SelectionArgs {
    /// Clean the items with these numbers from the list
    #[arg(long, value_name = "NUMBER", value_delimiter = ',')]
    pub clean: Vec<usize>,

    /// Show the cleanup plan without changing anything
    #[arg(long, requires = "clean")]
    pub dry_run: bool,

    /// Delete permanently instead of moving to the Trash
    #[arg(long, requires = "clean")]
    pub permanent: bool,
}

#[derive(Args)]
pub struct ExploreArgs {
    pub path: Option<PathBuf>,

    /// Number of entries in each list
    #[arg(long, default_value_t = 20)]
    pub top: usize,

    /// List installers and archives instead of all files
    #[arg(long, conflicts_with = "artifacts")]
    pub installers: bool,

    /// List recognised project artifacts instead of files
    #[arg(long)]
    pub artifacts: bool,

    /// Only names that contain this text
    #[arg(long)]
    pub search: Option<String>,

    /// Only items of at least this size
    #[arg(long, value_name = "MB")]
    pub min_mb: Option<u64>,

    /// Only items that did not change for this long
    #[arg(long, value_name = "DAYS")]
    pub older_than_days: Option<u64>,
}

#[derive(Args)]
pub struct CachesArgs {
    #[command(subcommand)]
    pub command: CacheCommands,
}

#[derive(Subcommand)]
pub enum CacheCommands {
    /// Measure known caches and the caches of projects in saved workspaces
    List(ExportArgs),
    /// Clean listed caches after a preview and confirmation
    Clean(CacheCleanArgs),
}

#[derive(Args)]
pub struct CacheCleanArgs {
    /// Paths exactly as shown by `dfr caches list`
    #[arg(required = true)]
    pub paths: Vec<PathBuf>,

    /// Delete permanently instead of moving to the Trash
    #[arg(long)]
    pub permanent: bool,

    /// Preview without changing anything
    #[arg(long)]
    pub dry_run: bool,
}

#[derive(Args)]
pub struct WorkspacesArgs {
    #[command(subcommand)]
    pub command: WorkspaceCommands,
}

#[derive(Subcommand)]
pub enum WorkspaceCommands {
    /// Show saved workspaces, kept folders, and excluded folders
    List,
    /// Save a folder for scanning
    Add { path: PathBuf },
    /// Forget a saved folder; its content is not touched
    Remove { path: PathBuf },
    /// Never scan or clean a folder
    Exclude { path: PathBuf },
    /// Stop excluding a folder
    Include { path: PathBuf },
    /// Scan a folder but never clean it
    Keep { path: PathBuf },
    /// Allow a kept folder to be cleaned again
    Unkeep { path: PathBuf },
    /// Forget activity that is older than this many days, or keep all of it
    KeepHistory {
        #[arg(value_parser = clap::value_parser!(u32).range(1..))]
        days: Option<u32>,
    },
    /// Scan the given folders, or every saved workspace
    Scan(WorkspaceScanArgs),
}

#[derive(Args)]
pub struct WorkspaceScanArgs {
    pub paths: Vec<PathBuf>,
}

#[derive(Args)]
pub struct SecurityArgs {
    #[command(subcommand)]
    pub command: SecurityCommands,
}

#[derive(Subcommand)]
pub enum SecurityCommands {
    /// Scan Node lifecycle scripts for suspicious commands
    Scan(PathArgs),
    /// Look up known vulnerabilities of locked packages at OSV.dev
    Vulnerabilities(VulnerabilityArgs),
    /// Scan local GitHub Actions workflow files without executing them
    #[command(name = "workflows", visible_alias = "workflow")]
    Workflows(WorkflowPathArgs),
    /// Check Git settings and hooks, PATH, and files for secrets, without a network
    Environment(EnvironmentArgs),
}

#[derive(Args)]
pub struct EnvironmentArgs {
    /// Folders to check. Saved workspaces are used without one
    pub paths: Vec<PathBuf>,
    #[command(flatten)]
    pub export: ExportArgs,
}

#[derive(Args)]
pub struct ProjectArgs {
    pub path: Option<PathBuf>,
    #[command(flatten)]
    pub export: ExportArgs,
}

#[derive(Args)]
pub struct VulnerabilityArgs {
    #[command(flatten)]
    pub path_args: PathArgs,

    /// Send the ecosystem, name, and exact version of locked public packages
    /// to OSV.dev. Nothing is sent without this option.
    #[arg(long)]
    pub online: bool,

    /// List the packages that would be sent and those that would not, without
    /// using the network
    #[arg(long, conflicts_with = "online")]
    pub list: bool,

    /// Do not send this package. Can be repeated
    #[arg(long, value_name = "NAME")]
    pub leave_out: Vec<String>,
}

#[derive(Args)]
pub struct WorkflowPathArgs {
    pub path: Option<PathBuf>,
}

#[derive(Args)]
pub struct IntegrityArgs {
    #[command(subcommand)]
    pub command: IntegrityCommands,
}

#[derive(Subcommand)]
pub enum IntegrityCommands {
    /// Inspect development-tool executables without launching them
    Scan(IntegrityScanArgs),
    /// Accept the current state of changed tools as their new baseline
    Accept(IntegrityAcceptArgs),
}

#[derive(Args)]
pub struct IntegrityAcceptArgs {
    /// Tool names, as shown by the scan
    #[arg(required = true, value_name = "NAME")]
    pub tools: Vec<String>,
}

#[derive(Args)]
pub struct HistoryArgs {
    /// Set a damaged history file aside and start a new one
    #[arg(long, conflicts_with_all = ["json", "table"])]
    pub recover: bool,

    /// Print the records as JSON. This is the default when the output does not
    /// go to a terminal
    #[arg(long, conflicts_with = "table")]
    pub json: bool,

    /// Print a table. This is the default in a terminal
    #[arg(long)]
    pub table: bool,
}

#[derive(Args)]
pub struct IntegrityScanArgs {
    /// Tool name to inspect; repeat for multiple tools. Defaults to the initial tool set.
    #[arg(long = "tool", value_name = "NAME")]
    pub tools: Vec<String>,
}

impl IntegrityScanArgs {
    pub fn tools(&self) -> Vec<dustfril_core::models::ToolSpec> {
        if self.tools.is_empty() {
            return dustfril_core::api::integrity::default_tools();
        }

        self.tools.iter().cloned().map(Into::into).collect()
    }
}

#[derive(Args)]
pub struct PathArgs {
    pub path: Option<PathBuf>,

    #[arg(long)]
    pub rust: bool,

    #[arg(long)]
    pub node: bool,

    #[arg(long)]
    pub java: bool,

    /// Only this ecosystem; repeat it or separate several with commas
    #[arg(long = "ecosystem", value_name = "NAME", value_delimiter = ',', value_parser = ecosystem_names())]
    pub ecosystem: Vec<Ecosystem>,
}

/// Names for `--ecosystem`.
const ECOSYSTEMS: [(&str, Ecosystem); 15] = [
    ("rust", Ecosystem::Rust),
    ("node", Ecosystem::Node),
    ("java", Ecosystem::Java),
    ("cmake", Ecosystem::CMake),
    ("dotnet", Ecosystem::DotNet),
    ("python", Ecosystem::Python),
    ("swift", Ecosystem::Swift),
    ("dart", Ecosystem::Dart),
    ("flutter", Ecosystem::Flutter),
    ("kotlin", Ecosystem::Kotlin),
    ("php", Ecosystem::Php),
    ("elixir", Ecosystem::Elixir),
    ("zig", Ecosystem::Zig),
    ("go", Ecosystem::Go),
    ("ruby", Ecosystem::Ruby),
];

fn ecosystem_names() -> impl TypedValueParser<Value = Ecosystem> {
    PossibleValuesParser::new(ECOSYSTEMS.map(|(name, _)| name)).map(|chosen| {
        ECOSYSTEMS
            .into_iter()
            .find(|(name, _)| *name == chosen)
            .map(|(_, ecosystem)| ecosystem)
            .expect("the parser accepts only these names")
    })
}

#[derive(Args)]
pub struct AnalyzeArgs {
    #[command(flatten)]
    pub path_args: PathArgs,

    #[command(flatten)]
    pub export: ExportArgs,
}

#[derive(Args)]
pub struct DependencyArgs {
    #[command(flatten)]
    pub path_args: PathArgs,

    /// Compare the current inventory with the stored local baseline.
    #[arg(long)]
    pub compare: bool,

    /// Explicitly accept the current inventory after displaying its diff.
    #[arg(long)]
    pub accept_baseline: bool,

    /// Measure installed packages, downloaded crates, and global packages.
    #[arg(long, conflicts_with_all = ["compare", "accept_baseline"])]
    pub storage: bool,

    /// Also write the storage report to this file.
    #[arg(long, value_name = "FILE", requires = "storage")]
    pub json: Option<PathBuf>,

    /// Write full paths to the report file.
    #[arg(long, requires = "json")]
    pub include_paths: bool,
}

#[derive(Args)]
pub struct UnusedArgs {
    pub path: Option<PathBuf>,

    /// Run this analyzer after confirmation: knip or cargo-machete
    #[arg(long, value_name = "ANALYZER")]
    pub run: Option<String>,
}

impl DependencyArgs {
    pub fn ecosystems(&self) -> Vec<Ecosystem> {
        self.path_args.ecosystems()
    }
}

impl PathArgs {
    /// Returns the selected ecosystem filters in CLI flag order, then those of
    /// `--ecosystem`.
    ///
    /// An empty result means all ecosystems should be scanned.
    pub fn ecosystems(&self) -> Vec<Ecosystem> {
        let mut ecosystems = Vec::new();

        if self.rust {
            ecosystems.push(Ecosystem::Rust);
        }

        if self.node {
            ecosystems.push(Ecosystem::Node);
        }

        if self.java {
            ecosystems.push(Ecosystem::Java);
        }

        for ecosystem in &self.ecosystem {
            if !ecosystems.contains(ecosystem) {
                ecosystems.push(*ecosystem);
            }
        }

        ecosystems
    }
}

#[derive(Args)]
pub struct CleanArgs {
    #[arg(long)]
    pub permanent: bool,

    #[command(flatten)]
    pub path_args: PathArgs,

    // Preview cleanup operations without deleting files.
    #[arg(long)]
    pub dry_run: bool,

    /// Select only as many recommended items as needed to free this much, such as 10GB
    #[arg(long, value_name = "SIZE", value_parser = parse_size)]
    pub free: Option<u64>,
}

/// Reads sizes in the units DustFril prints, where 1 GB is 1,000,000,000 bytes.
/// `GiB` and the like stay binary.
fn parse_size(text: &str) -> Result<u64, String> {
    let text = text.trim().to_ascii_uppercase();
    let digits = text
        .find(|character: char| !character.is_ascii_digit() && character != '.')
        .unwrap_or(text.len());
    let (number, unit) = text.split_at(digits);
    let unit_bytes: u64 = match unit.trim() {
        "MB" | "M" => 1_000_000,
        "GB" | "G" => 1_000_000_000,
        "TB" | "T" => 1_000_000_000_000,
        "MIB" => 1 << 20,
        "GIB" => 1 << 30,
        "TIB" => 1 << 40,
        _ => return Err("use a size such as 500MB or 10GB".to_owned()),
    };
    match number.parse::<f64>() {
        Ok(number) if number > 0.0 => Ok((number * unit_bytes as f64) as u64),
        _ => Err("use a size such as 500MB or 10GB".to_owned()),
    }
}

impl CleanArgs {
    /// Returns the selected cleanup ecosystem filters.
    pub fn ecosystems(&self) -> Vec<Ecosystem> {
        self.path_args.ecosystems()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn path_args_ecosystems_returns_empty_when_no_flags_are_set() {
        let args = PathArgs {
            path: None,
            rust: false,
            node: false,
            java: false,
            ecosystem: Vec::new(),
        };

        assert!(args.ecosystems().is_empty());
    }

    #[test]
    fn path_args_ecosystems_preserves_flag_order() {
        let args = PathArgs {
            path: None,
            rust: true,
            node: true,
            java: true,
            ecosystem: Vec::new(),
        };

        assert_eq!(
            args.ecosystems(),
            vec![Ecosystem::Rust, Ecosystem::Node, Ecosystem::Java]
        );
    }

    #[test]
    fn clean_args_ecosystems_delegates_to_path_args() {
        let args = CleanArgs {
            free: None,
            path_args: PathArgs {
                path: None,
                rust: false,
                node: true,
                java: true,
                ecosystem: Vec::new(),
            },
            dry_run: true,
            permanent: false,
        };

        assert_eq!(args.ecosystems(), vec![Ecosystem::Node, Ecosystem::Java]);
    }

    #[test]
    fn cache_cleanup_needs_explicit_paths() {
        assert!(Cli::try_parse_from(["dfr", "caches", "clean"]).is_err());
        let cli = Cli::try_parse_from(["dfr", "caches", "clean", "/a", "--dry-run"]).unwrap();
        assert!(matches!(
            cli.command,
            Commands::Caches(CachesArgs { command: CacheCommands::Clean(args) })
                if args.dry_run && !args.permanent && args.paths.len() == 1
        ));
    }

    #[test]
    fn cli_parses_workspace_commands() {
        let cli = Cli::try_parse_from(["dfr", "workspaces", "scan", "a", "b"]).unwrap();
        assert!(matches!(
            cli.command,
            Commands::Workspaces(WorkspacesArgs { command: WorkspaceCommands::Scan(args) })
                if args.paths.len() == 2
        ));
        assert!(Cli::try_parse_from(["dfr", "workspaces", "keep"]).is_err());
    }

    #[test]
    fn cli_parses_security_scan_command() {
        let cli = Cli::try_parse_from(["dfr", "security", "scan", "--node"]).unwrap();

        assert!(matches!(
            cli.command,
            Commands::Security(SecurityArgs {
                command: SecurityCommands::Scan(PathArgs { node: true, .. })
            })
        ));
    }

    #[test]
    fn cli_parses_workflow_security_scan_command() {
        let cli = Cli::try_parse_from(["dfr", "security", "workflows", "workspace"]).unwrap();

        assert!(matches!(
            cli.command,
            Commands::Security(SecurityArgs {
                command: SecurityCommands::Workflows(WorkflowPathArgs { path: Some(path) })
            }) if path == std::path::Path::new("workspace")
        ));
    }

    #[test]
    fn cli_parses_dependency_report_command() {
        let cli = Cli::try_parse_from(["dfr", "dependencies", "--rust"]).unwrap();

        assert!(matches!(
            cli.command,
            Commands::Dependencies(DependencyArgs {
                path_args: PathArgs { rust: true, .. },
                compare: false,
                accept_baseline: false,
                ..
            })
        ));
    }

    #[test]
    fn a_goal_needs_a_size_with_a_unit() {
        assert_eq!(parse_size("1.5GB"), Ok(1_500_000_000));
        assert_eq!(parse_size("1.5GiB"), Ok(1536 * 1024 * 1024));
        assert_eq!(parse_size("500 mb"), Ok(500_000_000));
        for invalid in ["10", "0GB", "-1GB", "GB", "ten GB", "5 XB"] {
            assert!(parse_size(invalid).is_err(), "{invalid}");
        }
    }

    #[test]
    fn inventories_have_no_removal_options() {
        for arguments in [
            ["dfr", "inventory", "docker", "--context", "colima"].as_slice(),
            &[
                "dfr",
                "inventory",
                "models",
                "--json",
                "a",
                "--include-paths",
            ],
            &["dfr", "inventory", "files", "a", "b"],
        ] {
            assert!(Cli::try_parse_from(arguments).is_ok());
        }
        for option in ["--clean", "--permanent"] {
            assert!(Cli::try_parse_from(["dfr", "inventory", "docker", option]).is_err());
        }
    }

    #[test]
    fn dependency_storage_is_separate_from_the_baseline() {
        assert!(Cli::try_parse_from(["dfr", "dependencies", "--storage", "--json", "a"]).is_ok());
        for conflicting in ["--compare", "--accept-baseline"] {
            assert!(
                Cli::try_parse_from(["dfr", "dependencies", "--storage", conflicting]).is_err()
            );
        }
        assert!(Cli::try_parse_from(["dfr", "dependencies", "--json", "a"]).is_err());
    }

    #[test]
    fn cli_parses_dependency_comparison_and_explicit_acceptance() {
        let cli = Cli::try_parse_from([
            "dfr",
            "dependencies",
            "--compare",
            "--accept-baseline",
            "--node",
        ])
        .unwrap();

        let Commands::Dependencies(args) = cli.command else {
            panic!("expected dependency command");
        };
        assert!(args.compare);
        assert!(args.accept_baseline);
        assert_eq!(args.ecosystems(), vec![Ecosystem::Node]);
    }

    #[test]
    fn cli_parses_history_command() {
        let cli = Cli::try_parse_from(["dfr", "history"]).unwrap();

        assert!(matches!(cli.command, Commands::History(_)));
    }

    #[test]
    fn cli_parses_integrity_scan_and_selected_tools() {
        let cli = Cli::try_parse_from([
            "dfr",
            "integrity",
            "scan",
            "--tool",
            "node",
            "--tool",
            "git",
        ])
        .unwrap();

        let Commands::Integrity(args) = cli.command else {
            panic!("expected integrity command");
        };
        let IntegrityCommands::Scan(args) = args.command else {
            panic!("expected scan command");
        };
        assert_eq!(args.tools(), vec!["node".into(), "git".into()]);
    }

    #[test]
    fn integrity_scan_defaults_to_core_tool_selection() {
        let args = IntegrityScanArgs { tools: Vec::new() };

        assert_eq!(args.tools(), dustfril_core::api::integrity::default_tools());
    }

    #[test]
    fn every_ecosystem_can_be_selected_once() {
        let ecosystems = |arguments: &[&str]| {
            let cli = Cli::try_parse_from([&["dfr", "scan"], arguments].concat()).ok()?;
            let Commands::Scan(args) = cli.command else {
                return None;
            };
            Some(args.ecosystems())
        };

        for (name, ecosystem) in ECOSYSTEMS {
            assert_eq!(ecosystems(&["--ecosystem", name]), Some(vec![ecosystem]));
        }
        assert_eq!(
            ecosystems(&["--rust", "--ecosystem", "python,rust", "--ecosystem", "zig"]),
            Some(vec![Ecosystem::Rust, Ecosystem::Python, Ecosystem::Zig])
        );
        assert_eq!(ecosystems(&["--ecosystem", "cobol"]), None);
    }

    #[test]
    fn leftovers_are_cleaned_only_by_number() {
        assert!(Cli::try_parse_from(["dfr", "leftovers"]).is_ok());
        assert!(Cli::try_parse_from(["dfr", "leftovers", "--clean", "1,3", "--dry-run"]).is_ok());
        for alone in ["--dry-run", "--permanent"] {
            assert!(Cli::try_parse_from(["dfr", "leftovers", alone]).is_err());
        }
    }
}
