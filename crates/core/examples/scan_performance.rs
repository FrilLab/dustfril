//! Reproducible scan measurement on a generated workspace.
//!
//! `cargo run --release -p dustfril-core --example scan_performance -- <empty folder>`
//!
//! Creates about 115,000 entries in the folder, scans them, and removes them.
//! Every run here uses a warm file cache. For a cold run, pass `--keep`,
//! restart the computer, and run the same command again.

use std::{
    fs::{self, File},
    path::{Path, PathBuf},
    sync::Mutex,
    time::{Duration, Instant},
};

use dustfril_core::{
    api::{explorer::explore, workspaces::scan},
    models::{WorkspaceScan, WorkspaceScanRequest},
    operation::CancellationToken,
};

const PROJECTS: usize = 300;

fn main() {
    let mut arguments = std::env::args().skip(1);
    let parent = PathBuf::from(arguments.next().expect("pass a folder for the fixture"));
    let keep = arguments.next().is_some_and(|flag| flag == "--keep");
    let root = parent.join("dustfril-scan-fixture");

    let entries = if root.exists() {
        println!("Reusing {}", root.display());
        None
    } else {
        let started = Instant::now();
        let entries = create(&root);
        println!("Created {entries} entries in {:.1?}", started.elapsed());
        Some(entries)
    };

    for run in 1..=3 {
        let first_update = Mutex::new(None);
        let started = Instant::now();
        let result = scan(&request(&root), &CancellationToken::default(), &|_| {
            first_update
                .lock()
                .unwrap()
                .get_or_insert_with(|| started.elapsed());
        })
        .expect("scan failed");
        report(
            run,
            &result,
            started.elapsed(),
            *first_update.lock().unwrap(),
        );
    }

    let started = Instant::now();
    let explored =
        explore(&root, &[], &CancellationToken::default(), &|_| {}).expect("explore failed");
    println!(
        "Explorer: {:.1?} for {} files",
        started.elapsed(),
        explored.root.files
    );

    for delay in [20, 100, 300] {
        println!(
            "Cancelled after {delay} ms: stopped {:.1?} later",
            cancellation_latency(&root, Duration::from_millis(delay))
        );
    }
    println!("Peak memory: {} MiB", peak_memory_bytes() / 1024 / 1024);

    if !keep && entries.is_some() {
        fs::remove_dir_all(&root).expect("fixture cleanup failed");
    }
}

fn request(root: &Path) -> WorkspaceScanRequest {
    WorkspaceScanRequest {
        // Repeated and nested roots must not cost anything.
        roots: vec![root.to_path_buf(), root.to_path_buf(), root.join("group-0")],
        ..WorkspaceScanRequest::default()
    }
}

fn report(run: usize, result: &WorkspaceScan, total: Duration, first_update: Option<Duration>) {
    let directories: u64 = result
        .roots
        .iter()
        .map(|root| root.scan.access_summary.directories_visited)
        .sum();
    println!(
        "Run {run}: {total:.1?} total, first update {:.1?}, first size {} ms, {directories} directories discovered, {} artifacts, {} files measured, {} logical bytes",
        first_update.unwrap_or_default(),
        result.first_result_ms.unwrap_or_default(),
        result.analysis.artifacts.len(),
        result.analysis.footprint.files,
        result.analysis.total_size_bytes,
    );
}

fn cancellation_latency(root: &Path, delay: Duration) -> Duration {
    let cancellation = CancellationToken::new();
    let remote = cancellation.clone();
    let requested = std::thread::spawn(move || {
        std::thread::sleep(delay);
        remote.cancel();
        Instant::now()
    });
    scan(&request(root), &cancellation, &|_| {}).expect("scan failed");
    let finished = Instant::now();
    finished.saturating_duration_since(requested.join().unwrap())
}

/// Nested workspaces with source trees, dependencies, build output, links,
/// hard links, and a sparse file.
fn create(root: &Path) -> usize {
    let mut entries = 0;
    let mut directory = |path: PathBuf| {
        fs::create_dir_all(&path).unwrap();
        entries += 1;
        path
    };
    let mut files = Vec::new();
    for index in 0..PROJECTS {
        let project = directory(root.join(format!("group-{}/project-{index}", index % 12)));
        let (manifest, output) = if index % 2 == 0 {
            ("package.json", "node_modules")
        } else {
            ("Cargo.toml", "target")
        };
        files.push(project.join(manifest));
        for module in 0..20 {
            let source = directory(project.join(format!("src/module-{module}")));
            files.extend((0..5).map(|file| source.join(format!("file-{file}.txt"))));
            let package = directory(project.join(format!("{output}/package-{module}/lib")));
            files.extend((0..12).map(|file| package.join(format!("file-{file}.bin"))));
        }
    }
    for file in &files {
        File::create(file).unwrap();
    }
    let sparse = File::create(root.join("group-1/project-1/target/sparse.bin")).unwrap();
    sparse.set_len(1 << 30).unwrap();
    let blob = root.join("group-1/project-1/target/shared.bin");
    fs::write(&blob, vec![1; 1 << 20]).unwrap();
    fs::hard_link(&blob, root.join("group-3/project-3/target/shared.bin")).unwrap();
    #[cfg(unix)]
    std::os::unix::fs::symlink(root, root.join("group-0/loop")).unwrap();
    entries + files.len() + 4
}

#[cfg(unix)]
fn peak_memory_bytes() -> u64 {
    let mut usage = std::mem::MaybeUninit::<libc::rusage>::zeroed();
    // SAFETY: `usage` is valid for writes and fully initialised by the call.
    let usage = unsafe {
        libc::getrusage(libc::RUSAGE_SELF, usage.as_mut_ptr());
        usage.assume_init()
    };
    // macOS reports bytes; Linux reports KiB.
    usage.ru_maxrss as u64 * if cfg!(target_os = "macos") { 1 } else { 1024 }
}

#[cfg(not(unix))]
fn peak_memory_bytes() -> u64 {
    0
}
