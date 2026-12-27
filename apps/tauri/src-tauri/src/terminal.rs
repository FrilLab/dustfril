//! Opens the terminal of the desktop with a command typed but not run. The
//! user reads it there, changes what has to change, and presses Enter.

use std::{io, path::Path};

use serde::Serialize;

#[derive(Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) enum TerminalOpened {
    /// The command stands at the prompt.
    #[cfg(target_os = "macos")]
    Typed,
    /// Only the terminal is open. This shell takes no text in advance.
    Opened,
}

/// `directory` is where the command belongs, or `None` for the home folder.
pub(crate) fn type_command(command: &str, directory: Option<&Path>) -> io::Result<TerminalOpened> {
    // A line break or a control character could do more than stand there.
    if command.trim().is_empty() || command.chars().any(char::is_control) {
        return Err(io::Error::other("This is not a single command."));
    }
    let directory = match directory {
        Some(directory) if directory.is_dir() => directory.to_path_buf(),
        Some(_) => return Err(io::Error::other("The folder does not exist.")),
        None => directories::BaseDirs::new()
            .map(|dirs| dirs.home_dir().to_path_buf())
            .ok_or_else(|| io::Error::other("The home folder is not known."))?,
    };
    platform::open(command, &directory)
}

/// What the terminal runs to get to a prompt, and what that shell reads first.
#[cfg(any(target_os = "macos", all(test, unix)))]
mod script {
    use std::path::Path;

    /// One word for a shell, whatever is in it.
    pub(super) fn quoted(text: &str) -> String {
        format!("'{}'", text.replace('\'', r"'\''"))
    }

    pub(super) fn takes_text(shell: &str) -> bool {
        Path::new(shell)
            .file_name()
            .is_some_and(|name| name == "zsh")
    }

    /// Replaces itself with an interactive shell in `directory`.
    pub(super) fn launcher(shell: &str, directory: &Path, own: &Path) -> String {
        let shell_word = quoted(shell);
        let directory = quoted(&directory.to_string_lossy());
        let own_word = quoted(&own.to_string_lossy());
        // Zsh reads its settings from the folder in ZDOTDIR. The one in `own`
        // types the command and then hands over to the settings of the user.
        let start = if takes_text(shell) {
            format!(
                "[ -n \"$ZDOTDIR\" ] && export DUSTFRIL_ZDOTDIR=\"$ZDOTDIR\"\n\
                 ZDOTDIR={own_word} exec {shell_word} -il\n"
            )
        } else {
            format!("/bin/rm -rf -- {own_word}\nexec {shell_word} -il\n")
        };
        format!("#!/bin/sh\nclear\ncd -- {directory}\n{start}")
    }

    pub(super) fn settings(command: &str, own: &Path) -> String {
        format!(
            "/bin/rm -rf -- {own}\n\
             if [[ -n ${{DUSTFRIL_ZDOTDIR-}} ]]; then\n\
             \x20 export ZDOTDIR=$DUSTFRIL_ZDOTDIR\n\
             \x20 unset DUSTFRIL_ZDOTDIR\n\
             else\n\
             \x20 unset ZDOTDIR\n\
             fi\n\
             print -rz -- {command}\n\
             [[ -r ${{ZDOTDIR:-$HOME}}/.zshenv ]] && source ${{ZDOTDIR:-$HOME}}/.zshenv\n",
            own = quoted(&own.to_string_lossy()),
            command = quoted(command),
        )
    }
}

#[cfg(target_os = "macos")]
mod platform {
    use std::{
        env,
        fs::{self, DirBuilder, OpenOptions},
        io::{self, Write},
        os::unix::fs::{DirBuilderExt, OpenOptionsExt},
        path::{Path, PathBuf},
        process,
        sync::atomic::{AtomicU64, Ordering},
        time::{SystemTime, UNIX_EPOCH},
    };

    use super::{script, TerminalOpened};

    static STARTED: AtomicU64 = AtomicU64::new(0);

    /// The desktop opens `.command` files with the terminal the user chose.
    pub(super) fn open(command: &str, directory: &Path) -> io::Result<TerminalOpened> {
        let shell = env::var("SHELL").unwrap_or_else(|_| "/bin/zsh".to_owned());
        let own = prepare(command, directory, &shell)?;
        if let Err(error) = open::that_detached(own.join("DustFril.command")) {
            let _ = fs::remove_dir_all(&own);
            return Err(error);
        }
        Ok(if script::takes_text(&shell) {
            TerminalOpened::Typed
        } else {
            TerminalOpened::Opened
        })
    }

    /// Writes what the terminal needs to a new folder that only this user can
    /// read. The shell removes it when it starts.
    pub(super) fn prepare(command: &str, directory: &Path, shell: &str) -> io::Result<PathBuf> {
        let since = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default();
        let own = env::temp_dir().join(format!(
            "dustfril-terminal-{}-{}-{}",
            process::id(),
            since.as_nanos(),
            STARTED.fetch_add(1, Ordering::Relaxed),
        ));
        // Fails when something is there already.
        DirBuilder::new().mode(0o700).create(&own)?;
        let written = write(
            &own.join(".zshenv"),
            0o600,
            &script::settings(command, &own),
        )
        .and_then(|()| {
            write(
                &own.join("DustFril.command"),
                0o700,
                &script::launcher(shell, directory, &own),
            )
        });
        if let Err(error) = written {
            let _ = fs::remove_dir_all(&own);
            return Err(error);
        }
        Ok(own)
    }

    fn write(path: &Path, mode: u32, content: &str) -> io::Result<()> {
        OpenOptions::new()
            .write(true)
            .create_new(true)
            .mode(mode)
            .open(path)?
            .write_all(content.as_bytes())
    }
}

#[cfg(windows)]
mod platform {
    use std::{io, os::windows::process::CommandExt, path::Path, process::Command};

    use super::TerminalOpened;

    const CREATE_NEW_CONSOLE: u32 = 0x0000_0010;

    pub(super) fn open(_command: &str, directory: &Path) -> io::Result<TerminalOpened> {
        Command::new("cmd.exe")
            .current_dir(directory)
            .creation_flags(CREATE_NEW_CONSOLE)
            .spawn()?;
        Ok(TerminalOpened::Opened)
    }
}

#[cfg(all(unix, not(target_os = "macos")))]
mod platform {
    use std::{io, path::Path, process::Command, thread};

    use super::TerminalOpened;

    /// The choice of the desktop first, then common terminals.
    const TERMINALS: &[&str] = &[
        "xdg-terminal-exec",
        "x-terminal-emulator",
        "gnome-terminal",
        "konsole",
        "xfce4-terminal",
        "xterm",
    ];

    pub(super) fn open(_command: &str, directory: &Path) -> io::Result<TerminalOpened> {
        for terminal in TERMINALS {
            match Command::new(terminal).current_dir(directory).spawn() {
                Ok(mut child) => {
                    // Collects the process when its window closes.
                    thread::spawn(move || child.wait());
                    return Ok(TerminalOpened::Opened);
                }
                Err(error) if error.kind() == io::ErrorKind::NotFound => {}
                Err(error) => return Err(error),
            }
        }
        Err(io::Error::other("No terminal was found on this computer."))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_one_line_in_an_existing_folder_is_typed() {
        for command in ["", "  ", "echo a\necho b", "echo a\r", "echo \u{1b}[A"] {
            assert!(type_command(command, None).is_err(), "{command:?}");
        }
        assert!(type_command("ls", Some(Path::new("/does/not/exist"))).is_err());
    }

    #[cfg(unix)]
    #[test]
    fn a_shell_reads_quoted_text_as_it_is() {
        for text in [
            "pnpm store prune",
            "it's $HOME `id` \"x\" \\ <name>; ls",
            "''",
        ] {
            let output = std::process::Command::new("/bin/sh")
                .arg("-c")
                .arg(format!("printf %s {}", script::quoted(text)))
                .output()
                .unwrap();
            assert_eq!(String::from_utf8(output.stdout).unwrap(), text);
        }
    }

    #[cfg(unix)]
    #[test]
    fn the_command_is_typed_only_where_the_shell_can_do_that() {
        let own = Path::new("/tmp/own folder");
        let zsh = script::launcher("/opt/bin/zsh", Path::new("/work/it's"), own);
        assert!(zsh.contains(r"cd -- '/work/it'\''s'"));
        assert!(zsh.contains("ZDOTDIR='/tmp/own folder' exec '/opt/bin/zsh' -il"));

        let fish = script::launcher("/bin/fish", Path::new("/work"), own);
        assert!(!fish.contains("ZDOTDIR") && fish.contains("exec '/bin/fish' -il"));

        let settings = script::settings("rm -rf x", own);
        // It is put at the prompt and stands nowhere else.
        assert!(settings.contains("print -rz -- 'rm -rf x'\n"));
        assert_eq!(settings.matches("rm -rf x").count(), 1);
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn the_files_belong_to_the_user_alone() {
        use std::os::unix::fs::PermissionsExt;

        let own = platform::prepare("ls", Path::new("/"), "/bin/zsh").unwrap();
        let mode = |path: &Path| path.metadata().unwrap().permissions().mode() & 0o777;
        assert_eq!(mode(&own), 0o700);
        assert_eq!(mode(&own.join("DustFril.command")), 0o700);
        assert_eq!(mode(&own.join(".zshenv")), 0o600);
        std::fs::remove_dir_all(own).unwrap();
    }
}
