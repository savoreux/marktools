//! The folders of notes the user opened, and the file commands that act on them.
//!
//! Every path coming from the UI must resolve inside one of the open folders,
//! so the web layer can never read or write anywhere else on disk.

use crate::error::{CommandError, CommandResult};
use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::{AppHandle, State};
use tauri_plugin_dialog::DialogExt;

/// Folders that never hold notes and can be very large.
const SKIP_DIRS: &[&str] = &["node_modules", "target", "dist", "build"];
const MAX_DEPTH: usize = 8;
/// Upper bound on directory entries visited per scan, so opening a file that sits in a
/// huge folder (a home directory, say) stays fast.
const MAX_ENTRIES: usize = 20_000;

/// The folders open in the sidebar, shared between commands.
#[derive(Default)]
pub struct Workspace(Mutex<Vec<PathBuf>>);

impl Workspace {
    fn roots(&self) -> CommandResult<Vec<PathBuf>> {
        Ok(self.0.lock().map_err(|_| CommandError::State)?.clone())
    }

    /// Add a folder unless it is already open.
    pub fn add(&self, root: PathBuf) -> CommandResult<()> {
        let mut roots = self.0.lock().map_err(|_| CommandError::State)?;
        if !roots.contains(&root) {
            roots.push(root);
        }
        Ok(())
    }

    pub fn remove(&self, root: &Path) -> CommandResult<()> {
        self.0
            .lock()
            .map_err(|_| CommandError::State)?
            .retain(|r| r != root);
        Ok(())
    }

    /// Resolve `path` against whichever open folder contains it.
    pub fn resolve(&self, path: &Path) -> CommandResult<PathBuf> {
        let roots = self.roots()?;
        if roots.is_empty() {
            return Err(CommandError::NoWorkspace);
        }
        roots
            .iter()
            .find_map(|root| resolve_inside(root, path).ok())
            .ok_or(CommandError::OutsideWorkspace)
    }

    /// The open folder exactly matching `path`.
    fn root_named(&self, path: &Path) -> CommandResult<PathBuf> {
        self.roots()?
            .into_iter()
            .find(|r| r == path)
            .ok_or(CommandError::OutsideWorkspace)
    }
}

/// A markdown file or a folder that contains markdown files.
#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Entry {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub children: Vec<Entry>,
}

/// Whether `path` has a markdown extension (`.md` or `.markdown`, any case).
///
/// ```
/// use std::path::Path;
/// use marktools_lib::workspace::is_markdown;
/// assert!(is_markdown(Path::new("notes/Ide.MD")));
/// assert!(!is_markdown(Path::new("photo.png")));
/// ```
pub fn is_markdown(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| e.eq_ignore_ascii_case("md") || e.eq_ignore_ascii_case("markdown"))
}

/// Collect markdown files under `dir`, folders first. Folders without notes and hidden entries are skipped.
pub fn scan(dir: &Path) -> Vec<Entry> {
    let mut budget = MAX_ENTRIES;
    scan_at(dir, 0, &mut budget)
}

fn scan_at(dir: &Path, depth: usize, budget: &mut usize) -> Vec<Entry> {
    if depth > MAX_DEPTH || *budget == 0 {
        return Vec::new();
    }
    let Ok(read) = fs::read_dir(dir) else {
        return Vec::new();
    };
    let mut dirs = Vec::new();
    let mut files = Vec::new();
    for item in read.flatten() {
        if *budget == 0 {
            break;
        }
        *budget -= 1;
        let name = item.file_name().to_string_lossy().into_owned();
        if name.starts_with('.') {
            continue;
        }
        let Ok(kind) = item.file_type() else { continue };
        let path = item.path();
        if kind.is_dir() {
            if SKIP_DIRS.contains(&name.as_str()) {
                continue;
            }
            let children = scan_at(&path, depth + 1, budget);
            if !children.is_empty() {
                dirs.push(entry(name, &path, true, children));
            }
        } else if kind.is_file() && is_markdown(&path) {
            files.push(entry(name, &path, false, Vec::new()));
        }
    }
    dirs.sort_by_cached_key(|e| e.name.to_lowercase());
    files.sort_by_cached_key(|e| e.name.to_lowercase());
    dirs.extend(files);
    dirs
}

fn entry(name: String, path: &Path, is_dir: bool, children: Vec<Entry>) -> Entry {
    Entry {
        name,
        path: path.to_string_lossy().into_owned(),
        is_dir,
        children,
    }
}

/// Check that `requested` lies inside `root`, following symlinks and `..`.
/// The file itself may not exist yet, but its parent folder must.
pub fn resolve_inside(root: &Path, requested: &Path) -> CommandResult<PathBuf> {
    let root = root.canonicalize()?;
    let resolved = if requested.exists() {
        requested.canonicalize()?
    } else {
        let parent = requested.parent().ok_or(CommandError::InvalidPath)?;
        let name = requested.file_name().ok_or(CommandError::InvalidPath)?;
        parent.canonicalize()?.join(name)
    };
    if resolved.starts_with(&root) {
        Ok(requested.to_path_buf())
    } else {
        Err(CommandError::OutsideWorkspace)
    }
}

/// Turn a user-typed note name into a safe file stem (no separators, no `..`).
pub fn note_stem(name: &str) -> CommandResult<String> {
    let stem = name.trim();
    let stem = stem.strip_suffix(".md").unwrap_or(stem).trim();
    if stem.is_empty() {
        return Ok("Untitled".to_owned());
    }
    if stem.contains(['/', '\\']) || stem == "." || stem == ".." {
        return Err(CommandError::InvalidPath);
    }
    Ok(stem.to_owned())
}

/// First free `<stem>.md`, `<stem> 2.md`, `<stem> 3.md`, … in `dir`.
fn free_name(dir: &Path, stem: &str) -> PathBuf {
    let mut candidate = dir.join(format!("{stem}.md"));
    let mut n = 2;
    while candidate.exists() {
        candidate = dir.join(format!("{stem} {n}.md"));
        n += 1;
    }
    candidate
}

/// Write through a temporary file and rename it, so a crash never leaves a half-written note.
fn write_atomic(file: &Path, contents: &str) -> CommandResult<()> {
    let name = file
        .file_name()
        .ok_or(CommandError::InvalidPath)?
        .to_string_lossy();
    let tmp = file.with_file_name(format!(".{name}.marktools-tmp"));
    fs::write(&tmp, contents)?;
    fs::rename(&tmp, file).map_err(|e| {
        // Best effort: the rename error is the one worth reporting.
        let _ = fs::remove_file(&tmp);
        CommandError::Io(e)
    })
}

/// Add a folder to the sidebar and return its markdown tree.
#[tauri::command]
pub fn add_folder(path: String, ws: State<'_, Workspace>) -> CommandResult<Vec<Entry>> {
    let root = PathBuf::from(path);
    if !root.is_dir() {
        return Err(CommandError::FolderNotFound);
    }
    let tree = scan(&root);
    ws.add(root)?;
    Ok(tree)
}

/// Remove a folder from the sidebar. Nothing on disk changes.
#[tauri::command]
pub fn remove_folder(path: String, ws: State<'_, Workspace>) -> CommandResult<()> {
    ws.remove(Path::new(&path))
}

/// Re-scan one open folder, e.g. after creating a note in it.
#[tauri::command]
pub fn list_folder(path: String, ws: State<'_, Workspace>) -> CommandResult<Vec<Entry>> {
    Ok(scan(&ws.root_named(Path::new(&path))?))
}

#[tauri::command]
pub fn read_file(path: String, ws: State<'_, Workspace>) -> CommandResult<String> {
    let file = ws.resolve(Path::new(&path))?;
    Ok(fs::read_to_string(file)?)
}

#[tauri::command]
pub fn write_file(path: String, contents: String, ws: State<'_, Workspace>) -> CommandResult<()> {
    let file = ws.resolve(Path::new(&path))?;
    write_atomic(&file, &contents)
}

/// Create an empty note in `dir` (inside an open folder) and return its path.
#[tauri::command]
pub fn create_file(dir: String, name: String, ws: State<'_, Workspace>) -> CommandResult<String> {
    let dir = ws.resolve(Path::new(&dir))?;
    let file = ws.resolve(&free_name(&dir, &note_stem(&name)?))?;
    fs::write(&file, "")?;
    Ok(file.to_string_lossy().into_owned())
}

/// Move a note to the system trash (Recycle Bin on Windows). Never deletes permanently.
#[tauri::command]
pub fn trash_file(path: String, ws: State<'_, Workspace>) -> CommandResult<()> {
    let file = ws.resolve(Path::new(&path))?;
    if !file.is_file() || !is_markdown(&file) {
        return Err(CommandError::InvalidPath);
    }
    trash::delete(&file).map_err(|e| CommandError::Trash(e.to_string()))
}

/// "Save as…": copy a note (already saved by the UI) to a place chosen in the
/// save dialog. Returns the new path, or `None` if cancelled.
#[tauri::command]
pub async fn save_as(
    app: AppHandle,
    path: String,
    ws: State<'_, Workspace>,
) -> CommandResult<Option<String>> {
    let source = ws.resolve(Path::new(&path))?;
    let name = source
        .file_name()
        .ok_or(CommandError::InvalidPath)?
        .to_string_lossy()
        .into_owned();
    let folder = source.parent().map(Path::to_path_buf);
    // The dialog blocks until the user answers, so keep it off the async runtime.
    let chosen = tauri::async_runtime::spawn_blocking(move || {
        let mut dialog = app
            .dialog()
            .file()
            .set_file_name(name)
            .add_filter("Markdown", &["md", "markdown"]);
        if let Some(folder) = folder {
            dialog = dialog.set_directory(folder);
        }
        dialog.blocking_save_file()
    })
    .await
    .map_err(|_| CommandError::State)?;

    let Some(target) = chosen else {
        return Ok(None);
    };
    let target =
        with_markdown_extension(&target.into_path().map_err(|_| CommandError::InvalidPath)?);
    if target != source {
        fs::copy(&source, &target)?;
    }
    Ok(Some(target.to_string_lossy().into_owned()))
}

/// Give a path chosen in the save dialog a markdown extension if it has none.
///
/// ```
/// use std::path::{Path, PathBuf};
/// use marktools_lib::workspace::with_markdown_extension;
/// assert_eq!(with_markdown_extension(Path::new("notes/Ideas")), PathBuf::from("notes/Ideas.md"));
/// assert_eq!(with_markdown_extension(Path::new("a.markdown")), PathBuf::from("a.markdown"));
/// ```
pub fn with_markdown_extension(path: &Path) -> PathBuf {
    if is_markdown(path) {
        path.to_path_buf()
    } else {
        let mut name = path.file_name().unwrap_or_default().to_os_string();
        name.push(".md");
        path.with_file_name(name)
    }
}

/// "New document" with no folder open: ask where to save it, create it (an
/// existing file is kept as is) and return its path, or `None` if cancelled.
/// The UI then adds the file's folder to the sidebar.
#[tauri::command]
pub async fn create_document(
    app: AppHandle,
    suggested_name: String,
) -> CommandResult<Option<String>> {
    let file_name = format!("{}.md", note_stem(&suggested_name)?);
    // The dialog blocks until the user answers, so keep it off the async runtime.
    let chosen = tauri::async_runtime::spawn_blocking(move || {
        app.dialog()
            .file()
            .set_file_name(file_name)
            .add_filter("Markdown", &["md", "markdown"])
            .blocking_save_file()
    })
    .await
    .map_err(|_| CommandError::State)?;

    let Some(target) = chosen else {
        return Ok(None);
    };
    let path = with_markdown_extension(&target.into_path().map_err(|_| CommandError::InvalidPath)?);
    if !path.exists() {
        fs::write(&path, "")?;
    }
    Ok(Some(path.to_string_lossy().into_owned()))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn touch(path: &Path) {
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).expect("create parent");
        }
        fs::write(path, "# note").expect("write file");
    }

    #[test]
    fn scan_lists_markdown_only_folders_first() {
        let dir = tempfile::tempdir().expect("tempdir");
        touch(&dir.path().join("b.md"));
        touch(&dir.path().join("A.markdown"));
        touch(&dir.path().join("image.png"));
        touch(&dir.path().join("Journal/2026.md"));
        touch(&dir.path().join("node_modules/pkg/readme.md"));
        touch(&dir.path().join(".hidden/secret.md"));
        fs::create_dir_all(dir.path().join("empty")).expect("mkdir");

        let names: Vec<_> = scan(dir.path())
            .into_iter()
            .map(|e| (e.name, e.is_dir))
            .collect();
        assert_eq!(
            names,
            vec![
                ("Journal".into(), true),
                ("A.markdown".into(), false),
                ("b.md".into(), false)
            ]
        );
    }

    #[test]
    fn resolve_inside_accepts_new_files_and_rejects_escapes() {
        let root = tempfile::tempdir().expect("tempdir");
        let outside = tempfile::tempdir().expect("tempdir");
        touch(&root.path().join("note.md"));

        assert!(resolve_inside(root.path(), &root.path().join("note.md")).is_ok());
        assert!(resolve_inside(root.path(), &root.path().join("new.md")).is_ok());
        assert!(matches!(
            resolve_inside(root.path(), &outside.path().join("x.md")),
            Err(CommandError::OutsideWorkspace)
        ));
        assert!(matches!(
            resolve_inside(root.path(), &root.path().join("..").join("x.md")),
            Err(CommandError::OutsideWorkspace)
        ));
    }

    #[test]
    fn workspace_resolves_against_any_open_folder() {
        let a = tempfile::tempdir().expect("tempdir");
        let b = tempfile::tempdir().expect("tempdir");
        let outside = tempfile::tempdir().expect("tempdir");
        let ws = Workspace::default();
        assert!(matches!(
            ws.resolve(&a.path().join("x.md")),
            Err(CommandError::NoWorkspace)
        ));

        ws.add(a.path().to_path_buf()).expect("add");
        ws.add(b.path().to_path_buf()).expect("add");
        ws.add(a.path().to_path_buf()).expect("add twice");
        assert_eq!(ws.roots().expect("roots").len(), 2);
        assert!(ws.resolve(&a.path().join("x.md")).is_ok());
        assert!(ws.resolve(&b.path().join("y.md")).is_ok());
        assert!(matches!(
            ws.resolve(&outside.path().join("z.md")),
            Err(CommandError::OutsideWorkspace)
        ));

        ws.remove(b.path()).expect("remove");
        assert!(matches!(
            ws.resolve(&b.path().join("y.md")),
            Err(CommandError::OutsideWorkspace)
        ));
    }

    #[test]
    fn note_stem_rejects_separators() {
        assert_eq!(note_stem("  Ideas.md ").expect("valid"), "Ideas");
        assert_eq!(note_stem("").expect("valid"), "Untitled");
        assert!(note_stem("../evil").is_err());
        assert!(note_stem("a\\b").is_err());
    }

    #[test]
    fn free_name_and_atomic_write() {
        let dir = tempfile::tempdir().expect("tempdir");
        touch(&dir.path().join("Untitled.md"));
        let next = free_name(dir.path(), "Untitled");
        assert_eq!(
            next.file_name().and_then(|n| n.to_str()),
            Some("Untitled 2.md")
        );

        write_atomic(&next, "hello").expect("write");
        assert_eq!(fs::read_to_string(&next).expect("read"), "hello");
        assert!(!dir.path().join(".Untitled 2.md.marktools-tmp").exists());
    }
}
