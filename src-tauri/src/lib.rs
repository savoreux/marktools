//! Marktools backend: workspace folder access and system font listing.
//!
//! Every file command is limited to the folder the user opened, so the web
//! layer can never read or write outside the active workspace.

use serde::Serialize;
use std::collections::BTreeSet;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::State;

#[derive(Default)]
struct Workspace(Mutex<Option<PathBuf>>);

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Entry {
    name: String,
    path: String,
    is_dir: bool,
    children: Vec<Entry>,
}

/// Folders that never hold notes and can be very large.
const SKIP_DIRS: &[&str] = &["node_modules", "target", "dist", "build"];
const MAX_DEPTH: usize = 8;

fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}

fn is_markdown(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .map(|e| e.eq_ignore_ascii_case("md") || e.eq_ignore_ascii_case("markdown"))
        .unwrap_or(false)
}

fn sort_key(e: &Entry) -> String {
    e.name.to_lowercase()
}

/// Recursively collect markdown files. Folders without any markdown are left out.
fn scan(dir: &Path, depth: usize) -> Vec<Entry> {
    if depth > MAX_DEPTH {
        return Vec::new();
    }
    let Ok(read) = fs::read_dir(dir) else {
        return Vec::new();
    };
    let mut dirs = Vec::new();
    let mut files = Vec::new();
    for item in read.flatten() {
        let name = item.file_name().to_string_lossy().to_string();
        if name.starts_with('.') {
            continue;
        }
        let Ok(kind) = item.file_type() else { continue };
        let path = item.path();
        if kind.is_dir() {
            if SKIP_DIRS.contains(&name.as_str()) {
                continue;
            }
            let children = scan(&path, depth + 1);
            if !children.is_empty() {
                dirs.push(Entry { name, path: path.to_string_lossy().into(), is_dir: true, children });
            }
        } else if kind.is_file() && is_markdown(&path) {
            files.push(Entry { name, path: path.to_string_lossy().into(), is_dir: false, children: Vec::new() });
        }
    }
    dirs.sort_by_key(sort_key);
    files.sort_by_key(sort_key);
    dirs.extend(files);
    dirs
}

fn workspace_root(ws: &State<Workspace>) -> Result<PathBuf, String> {
    ws.0.lock()
        .map_err(err)?
        .clone()
        .ok_or_else(|| "Belum ada folder yang dibuka".to_string())
}

/// Resolve `path` and make sure it lives inside the open workspace.
fn inside_workspace(ws: &State<Workspace>, path: &str) -> Result<PathBuf, String> {
    let root = workspace_root(ws)?.canonicalize().map_err(err)?;
    let requested = PathBuf::from(path);
    let resolved = if requested.exists() {
        requested.canonicalize().map_err(err)?
    } else {
        let parent = requested.parent().ok_or("Path tidak valid")?;
        let name = requested.file_name().ok_or("Path tidak valid")?;
        parent.canonicalize().map_err(err)?.join(name)
    };
    if resolved.starts_with(&root) {
        Ok(requested)
    } else {
        Err("File berada di luar folder kerja".into())
    }
}

#[tauri::command]
fn open_workspace(path: String, ws: State<Workspace>) -> Result<Vec<Entry>, String> {
    let root = PathBuf::from(&path);
    if !root.is_dir() {
        return Err("Folder tidak ditemukan".into());
    }
    let tree = scan(&root, 0);
    *ws.0.lock().map_err(err)? = Some(root);
    Ok(tree)
}

#[tauri::command]
fn list_workspace(ws: State<Workspace>) -> Result<Vec<Entry>, String> {
    Ok(scan(&workspace_root(&ws)?, 0))
}

#[tauri::command]
fn read_file(path: String, ws: State<Workspace>) -> Result<String, String> {
    let file = inside_workspace(&ws, &path)?;
    fs::read_to_string(file).map_err(err)
}

/// Write through a temporary file and rename it, so a crash never leaves a half-written note.
#[tauri::command]
fn write_file(path: String, contents: String, ws: State<Workspace>) -> Result<(), String> {
    let file = inside_workspace(&ws, &path)?;
    let name = file.file_name().ok_or("Path tidak valid")?.to_string_lossy();
    let tmp = file.with_file_name(format!(".{name}.marktools-tmp"));
    fs::write(&tmp, contents).map_err(err)?;
    fs::rename(&tmp, &file).map_err(|e| {
        let _ = fs::remove_file(&tmp);
        err(e)
    })
}

/// Create an empty note, adding a number when the name is taken. Returns the new path.
#[tauri::command]
fn create_file(dir: String, name: String, ws: State<Workspace>) -> Result<String, String> {
    let base = name.trim().trim_end_matches(".md").to_string();
    let base = if base.is_empty() { "Tanpa judul".to_string() } else { base };
    let dir = PathBuf::from(dir);
    let mut candidate = dir.join(format!("{base}.md"));
    let mut n = 2;
    while candidate.exists() {
        candidate = dir.join(format!("{base} {n}.md"));
        n += 1;
    }
    let path = candidate.to_string_lossy().to_string();
    let file = inside_workspace(&ws, &path)?;
    fs::write(&file, "").map_err(err)?;
    Ok(path)
}

/// Every font family installed on the system, sorted and de-duplicated.
#[tauri::command]
async fn list_system_fonts() -> Vec<String> {
    let mut db = fontdb::Database::new();
    db.load_system_fonts();
    let mut families = BTreeSet::new();
    for face in db.faces() {
        for (family, _) in &face.families {
            // macOS ships private system faces whose names start with a dot.
            if !family.starts_with('.') {
                families.insert(family.clone());
            }
        }
    }
    families.into_iter().collect()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .manage(Workspace::default())
        .invoke_handler(tauri::generate_handler![
            open_workspace,
            list_workspace,
            read_file,
            write_file,
            create_file,
            list_system_fonts
        ])
        .run(tauri::generate_context!())
        .expect("error while running Marktools");
}
