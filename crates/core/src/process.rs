//! Runs a program with a time limit, an output limit, and cancellation.

use std::{
    io::{self, Read},
    process::{Child, Command, ExitStatus, Stdio},
    sync::{
        Arc,
        atomic::{AtomicBool, Ordering},
    },
    thread,
    time::{Duration, Instant},
};

use crate::operation::CancellationToken;

const POLL_INTERVAL: Duration = Duration::from_millis(10);

pub(crate) struct Limits {
    pub timeout: Duration,
    /// Applies to standard output and standard error separately.
    pub output_bytes: u64,
}

pub(crate) struct Finished {
    pub status: ExitStatus,
    pub stdout: String,
    pub stderr: String,
}

/// Runs `command` without input. The program and everything it started are
/// killed when a limit is reached or the caller cancels.
pub(crate) fn run(
    command: &mut Command,
    limits: &Limits,
    cancellation: &CancellationToken,
) -> Result<Finished, String> {
    let program = command.get_program().to_string_lossy().into_owned();
    #[cfg(unix)]
    std::os::unix::process::CommandExt::process_group(command, 0);
    command
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    let mut child =
        spawn(command).map_err(|error| format!("{program} could not start: {error}"))?;
    let overflow = Arc::new(AtomicBool::new(false));
    let stdout = collect(child.stdout.take(), limits.output_bytes, &overflow);
    let stderr = collect(child.stderr.take(), limits.output_bytes, &overflow);

    let started = Instant::now();
    let outcome = loop {
        if cancellation.is_cancelled() {
            break Err(format!("{program} was stopped"));
        }
        if overflow.load(Ordering::Relaxed) {
            break Err(format!("{program} printed more than expected"));
        }
        if started.elapsed() > limits.timeout {
            break Err(format!("{program} did not finish in time"));
        }
        match child.try_wait() {
            Ok(Some(status)) => break Ok(status),
            Ok(None) => thread::sleep(POLL_INTERVAL),
            Err(error) => break Err(format!("{program} could not be observed: {error}")),
        }
    };
    // Also ends children that outlived the program and still hold its pipes.
    kill_group(&mut child);
    let _ = child.wait();
    let stdout = stdout.join().unwrap_or_default();
    let stderr = stderr.join().unwrap_or_default();
    outcome.and_then(|status| {
        if overflow.load(Ordering::Relaxed) {
            return Err(format!("{program} printed more than expected"));
        }
        Ok(Finished {
            status,
            stdout,
            stderr,
        })
    })
}

/// Linux refuses to start a program that is still open for writing, such as one
/// that was updated a moment ago.
fn spawn(command: &mut Command) -> io::Result<Child> {
    for _ in 0..20 {
        match command.spawn() {
            Err(error) if error.kind() == io::ErrorKind::ExecutableFileBusy => {
                thread::sleep(POLL_INTERVAL);
            }
            outcome => return outcome,
        }
    }
    command.spawn()
}

fn collect(
    stream: Option<impl Read + Send + 'static>,
    limit: u64,
    overflow: &Arc<AtomicBool>,
) -> thread::JoinHandle<String> {
    let overflow = overflow.clone();
    thread::spawn(move || {
        let mut bytes = Vec::new();
        if let Some(stream) = stream {
            let _ = stream.take(limit + 1).read_to_end(&mut bytes);
        }
        if bytes.len() as u64 > limit {
            overflow.store(true, Ordering::Relaxed);
        }
        String::from_utf8_lossy(&bytes).into_owned()
    })
}

#[cfg(unix)]
fn kill_group(child: &mut Child) {
    if let Some(group) = i32::try_from(child.id())
        .ok()
        .and_then(rustix::process::Pid::from_raw)
    {
        let _ = rustix::process::kill_process_group(group, rustix::process::Signal::KILL);
    }
}

#[cfg(not(unix))]
fn kill_group(child: &mut Child) {
    let _ = child.kill();
}

#[cfg(all(test, unix))]
mod tests {
    use super::*;

    fn shell(
        script: &str,
        limits: &Limits,
        cancel: &CancellationToken,
    ) -> Result<Finished, String> {
        run(Command::new("/bin/sh").args(["-c", script]), limits, cancel)
    }

    const LIMITS: Limits = Limits {
        timeout: Duration::from_secs(20),
        output_bytes: 1000,
    };

    #[test]
    fn returns_both_streams_and_the_status() {
        let result = shell(
            "echo out; echo err >&2; exit 3",
            &LIMITS,
            &Default::default(),
        )
        .unwrap();
        assert_eq!(result.stdout, "out\n");
        assert_eq!(result.stderr, "err\n");
        assert_eq!(result.status.code(), Some(3));
    }

    #[test]
    fn stops_programs_that_print_or_run_too_much() {
        let started = Instant::now();
        let error = shell("yes", &LIMITS, &Default::default()).err().unwrap();
        assert!(error.contains("more than expected"), "{error}");

        let limits = Limits {
            timeout: Duration::from_millis(50),
            ..LIMITS
        };
        // The background child keeps the pipe open after the shell is gone.
        let error = shell("sleep 30 & sleep 30", &limits, &Default::default())
            .err()
            .unwrap();
        assert!(error.contains("in time"), "{error}");

        let cancel = CancellationToken::default();
        cancel.cancel();
        let error = shell("sleep 30", &LIMITS, &cancel).err().unwrap();
        assert!(error.contains("stopped"), "{error}");
        assert!(started.elapsed() < Duration::from_secs(15));
    }

    #[test]
    fn a_finished_program_does_not_wait_for_its_children() {
        let started = Instant::now();
        let result = shell("sleep 30 & echo done", &LIMITS, &Default::default()).unwrap();
        assert_eq!(result.stdout, "done\n");
        assert!(started.elapsed() < Duration::from_secs(15));
    }
}
