//! Opening `.md` files from the operating system: double-click, "Open with",
//! or dropping a file on the app icon.
//!
//! Windows and Linux pass the file as a command-line argument (to a second
//! process, which the single-instance plugin forwards here). macOS delivers it
//! as a `RunEvent::Opened` event. Either way the path is parked in
//! [`PendingOpen`] and the UI is told to collect it with `take_pending_open`.

use crate::error::{CommandError, CommandResult};
use crate::workspace::is_markdown;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager, State};

/// Event the UI listens for; it then calls `take_pending_open`.
pub const OPEN_FILE_EVENT: &str = "open-file";

/// A file the OS asked us to open that the UI hasn't picked up yet.
#[derive(Default)]
pub struct PendingOpen(Mutex<Option<PathBuf>>);

impl PendingOpen {
    pub fn set(&self, path: PathBuf) {
        if let Ok(mut slot) = self.0.lock() {
            *slot = Some(path);
        }
    }

    fn take(&self) -> CommandResult<Option<PathBuf>> {
        Ok(self.0.lock().map_err(|_| CommandError::State)?.take())
    }
}

/// First argument naming an existing markdown file. Relative paths resolve against `cwd`.
///
/// ```
/// use std::path::Path;
/// use marktools_lib::open::markdown_arg;
/// let args = ["--flag", "missing.md"];
/// assert_eq!(markdown_arg(args, Path::new(".")), None);
/// ```
pub fn markdown_arg<I, S>(args: I, cwd: &Path) -> Option<PathBuf>
where
    I: IntoIterator<Item = S>,
    S: AsRef<str>,
{
    args.into_iter()
        .map(|arg| {
            let path = PathBuf::from(arg.as_ref());
            if path.is_absolute() {
                path
            } else {
                cwd.join(path)
            }
        })
        .find(|path| is_markdown(path) && path.is_file())
}

/// Park `path` for the UI, notify it, and bring the window to the front.
pub fn queue(app: &AppHandle, path: PathBuf) {
    app.state::<PendingOpen>().set(path);
    // The UI may not be listening yet on a cold start; it also checks on boot.
    let _ = app.emit(OPEN_FILE_EVENT, ());
    focus_main(app);
}

pub fn focus_main(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

#[tauri::command]
pub fn take_pending_open(pending: State<'_, PendingOpen>) -> CommandResult<Option<String>> {
    Ok(pending.take()?.map(|p| p.to_string_lossy().into_owned()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    #[test]
    fn finds_first_existing_markdown_argument() {
        let dir = tempfile::tempdir().expect("tempdir");
        fs::write(dir.path().join("note.md"), "# hi").expect("write");
        fs::write(dir.path().join("image.png"), "").expect("write");

        let found = markdown_arg(["image.png", "missing.md", "note.md"], dir.path());
        assert_eq!(found, Some(dir.path().join("note.md")));

        let absolute = dir.path().join("note.md").to_string_lossy().into_owned();
        assert_eq!(
            markdown_arg([absolute.as_str()], Path::new("/elsewhere")),
            Some(dir.path().join("note.md"))
        );
        assert_eq!(markdown_arg(Vec::<String>::new(), dir.path()), None);
    }

    #[test]
    fn pending_open_is_taken_once() {
        let pending = PendingOpen::default();
        pending.set(PathBuf::from("a.md"));
        assert_eq!(pending.take().expect("lock"), Some(PathBuf::from("a.md")));
        assert_eq!(pending.take().expect("lock"), None);
    }
}
