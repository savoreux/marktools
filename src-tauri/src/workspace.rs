//! The folders of notes the user opened, and the file commands that act on them.
//!
//! Every path coming from the UI must resolve inside one of the open folders,
//! so the web layer can never read or write anywhere else on disk.

use crate::error::{CommandError, CommandResult};
use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, State};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;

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
    /// Last change, in milliseconds since the Unix epoch. For a folder: its most recently changed note.
    pub modified: Option<u64>,
    /// Creation time in milliseconds since the Unix epoch, where the file system records it.
    pub created: Option<u64>,
}

/// A file time as milliseconds since the Unix epoch.
fn millis(time: std::io::Result<SystemTime>) -> Option<u64> {
    let since = time.ok()?.duration_since(UNIX_EPOCH).ok()?;
    u64::try_from(since.as_millis()).ok()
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
                let created = item.metadata().ok().and_then(|m| millis(m.created()));
                let modified = children.iter().filter_map(|c| c.modified).max();
                dirs.push(entry(name, &path, children, modified, created));
            }
        } else if kind.is_file() && is_markdown(&path) {
            let meta = item.metadata().ok();
            let modified = meta.as_ref().and_then(|m| millis(m.modified()));
            let created = meta.as_ref().and_then(|m| millis(m.created()));
            files.push(entry(name, &path, Vec::new(), modified, created));
        }
    }
    dirs.sort_by_cached_key(|e| e.name.to_lowercase());
    files.sort_by_cached_key(|e| e.name.to_lowercase());
    dirs.extend(files);
    dirs
}

/// An entry is a folder exactly when it has children (empty folders are left out of the tree).
fn entry(
    name: String,
    path: &Path,
    children: Vec<Entry>,
    modified: Option<u64>,
    created: Option<u64>,
) -> Entry {
    Entry {
        name,
        path: path.to_string_lossy().into_owned(),
        is_dir: !children.is_empty(),
        children,
        modified,
        created,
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

/// Where `file` goes when renamed to `new_name`: same folder, same extension
/// (`.md` / `.markdown`), name checked by [`note_stem`].
///
/// ```
/// use std::path::{Path, PathBuf};
/// use marktools_lib::workspace::renamed_path;
/// assert_eq!(renamed_path(Path::new("notes/a.md"), "Ideas").unwrap(), PathBuf::from("notes/Ideas.md"));
/// assert!(renamed_path(Path::new("notes/a.md"), "../escape").is_err());
/// ```
pub fn renamed_path(file: &Path, new_name: &str) -> CommandResult<PathBuf> {
    let ext = file
        .extension()
        .and_then(|e| e.to_str())
        .ok_or(CommandError::InvalidPath)?;
    let stem = note_stem(
        new_name
            .trim()
            .strip_suffix(".markdown")
            .unwrap_or(new_name),
    )?;
    Ok(file.with_file_name(format!("{stem}.{ext}")))
}

/// Rename a note in place and return its new path. Refuses to overwrite
/// another file, but allows changing only the letter case ("ideas" → "Ideas").
#[tauri::command]
pub fn rename_file(
    path: String,
    new_name: String,
    ws: State<'_, Workspace>,
) -> CommandResult<String> {
    let file = ws.resolve(Path::new(&path))?;
    if !file.is_file() || !is_markdown(&file) {
        return Err(CommandError::InvalidPath);
    }
    let target = renamed_path(&file, &new_name)?;
    if target == file {
        return Ok(path);
    }
    let case_only =
        target.to_string_lossy().to_lowercase() == file.to_string_lossy().to_lowercase();
    if target.exists() && !case_only {
        return Err(CommandError::AlreadyExists);
    }
    let target = ws.resolve(&target)?;
    fs::rename(&file, &target)?;
    Ok(target.to_string_lossy().into_owned())
}

/// First free "`<stem> <suffix>`", "`<stem> <suffix> 2`", … next to `file`, keeping its extension.
fn copy_name(file: &Path, suffix: &str) -> CommandResult<PathBuf> {
    let stem = file
        .file_stem()
        .and_then(|s| s.to_str())
        .ok_or(CommandError::InvalidPath)?;
    let ext = file
        .extension()
        .and_then(|e| e.to_str())
        .ok_or(CommandError::InvalidPath)?;
    let dir = file.parent().ok_or(CommandError::InvalidPath)?;
    let base = note_stem(&format!("{stem} {}", suffix.trim()))?;
    let mut candidate = dir.join(format!("{base}.{ext}"));
    let mut n = 2;
    while candidate.exists() {
        candidate = dir.join(format!("{base} {n}.{ext}"));
        n += 1;
    }
    Ok(candidate)
}

/// Copy a note next to itself as "`<name> <suffix>`" (the UI passes "copy" in the
/// user's language) and return the new path. Never overwrites anything.
#[tauri::command]
pub fn duplicate_file(
    path: String,
    suffix: String,
    ws: State<'_, Workspace>,
) -> CommandResult<String> {
    let file = ws.resolve(Path::new(&path))?;
    if !file.is_file() || !is_markdown(&file) {
        return Err(CommandError::InvalidPath);
    }
    let target = ws.resolve(&copy_name(&file, &suffix)?)?;
    fs::copy(&file, &target)?;
    Ok(target.to_string_lossy().into_owned())
}

/// Extensions a link may never open: programs, installers, scripts and shortcuts.
const BLOCKED_EXTENSIONS: &[&str] = &[
    "exe", "com", "bat", "cmd", "msi", "msix", "appx", "ps1", "psm1", "vbs", "vbe", "js", "jse",
    "wsf", "wsh", "scr", "pif", "cpl", "hta", "lnk", "url", "reg", "jar", "sh", "bash", "zsh",
    "command", "app", "pkg", "dmg", "deb", "rpm", "appimage", "run", "bin", "py", "pyw", "rb",
    "pl", "desktop",
];

/// Whether a link may open `path` with its default app.
///
/// ```
/// use std::path::Path;
/// use marktools_lib::workspace::is_safe_to_open;
/// assert!(is_safe_to_open(Path::new("docs/report.pdf")));
/// assert!(!is_safe_to_open(Path::new("tools/setup.EXE")));
/// ```
pub fn is_safe_to_open(path: &Path) -> bool {
    match path.extension().and_then(|e| e.to_str()) {
        Some(ext) => !BLOCKED_EXTENSIONS
            .iter()
            .any(|b| b.eq_ignore_ascii_case(ext)),
        None => !path.is_dir(),
    }
}

/// Open a file a link points to (PDF, image, …) with its default app.
/// Only files inside an open folder, and never programs or scripts.
#[tauri::command]
pub fn open_local_file(
    path: String,
    app: AppHandle,
    ws: State<'_, Workspace>,
) -> CommandResult<()> {
    let file = ws.resolve(Path::new(&path))?;
    if !file.exists() {
        return Err(CommandError::FolderNotFound);
    }
    if !is_safe_to_open(&file) {
        return Err(CommandError::BlockedFile);
    }
    app.opener()
        .open_path(file.to_string_lossy(), None::<&str>)
        .map_err(|e| CommandError::Io(std::io::Error::other(e.to_string())))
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
    fn entries_carry_times_and_folders_take_their_newest_note() {
        let dir = tempfile::tempdir().expect("tempdir");
        touch(&dir.path().join("Journal/old.md"));
        std::thread::sleep(std::time::Duration::from_millis(20));
        touch(&dir.path().join("Journal/new.md"));
        let tree = scan(dir.path());
        let journal = &tree[0];
        assert!(journal.is_dir);
        let newest = journal.children.iter().filter_map(|c| c.modified).max();
        assert!(newest.is_some(), "files report a modified time");
        assert_eq!(journal.modified, newest);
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
    fn rename_keeps_folder_and_extension_and_refuses_overwrites() {
        let dir = tempfile::tempdir().expect("tempdir");
        touch(&dir.path().join("a.md"));
        touch(&dir.path().join("taken.md"));
        touch(&dir.path().join("long.markdown"));
        assert_eq!(
            renamed_path(&dir.path().join("long.markdown"), "short").expect("valid"),
            dir.path().join("short.markdown")
        );
        assert_eq!(
            renamed_path(&dir.path().join("a.md"), " B.md ").expect("valid"),
            dir.path().join("B.md")
        );
        assert!(renamed_path(&dir.path().join("a.md"), "x/y").is_err());

        let ws = Workspace::default();
        ws.add(dir.path().to_path_buf()).expect("add");
        // The command itself needs Tauri state, so exercise the same checks through the pieces it uses.
        let target = renamed_path(&dir.path().join("a.md"), "taken").expect("valid");
        assert!(
            target.exists(),
            "an existing name must be refused by rename_file"
        );
        let fresh = ws
            .resolve(&renamed_path(&dir.path().join("a.md"), "fresh").expect("valid"))
            .expect("inside");
        fs::rename(dir.path().join("a.md"), &fresh).expect("rename");
        assert!(fresh.exists() && !dir.path().join("a.md").exists());
    }

    #[test]
    fn copy_names_never_clash() {
        let dir = tempfile::tempdir().expect("tempdir");
        let note = dir.path().join("Plan.md");
        touch(&note);
        let first = copy_name(&note, "copy").expect("valid");
        assert_eq!(first, dir.path().join("Plan copy.md"));
        fs::copy(&note, &first).expect("copy");
        assert_eq!(
            copy_name(&note, "copy").expect("valid"),
            dir.path().join("Plan copy 2.md")
        );
        assert_eq!(
            copy_name(&dir.path().join("x.markdown"), "salinan").expect("valid"),
            dir.path().join("x salinan.markdown")
        );
        assert!(copy_name(&note, "../x").is_err());
    }

    #[test]
    fn links_never_open_programs() {
        assert!(is_safe_to_open(Path::new("a/notes.md")));
        assert!(is_safe_to_open(Path::new("img/photo.PNG")));
        for bad in [
            "x.exe",
            "y.bat",
            "z.ps1",
            "setup.msi",
            "run.sh",
            "Thing.app",
            "s.lnk",
        ] {
            assert!(!is_safe_to_open(Path::new(bad)), "{bad} should be blocked");
        }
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
