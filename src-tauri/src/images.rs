//! Images in notes: saving pasted or dropped pictures next to the note, and
//! handing them back to the editor for display.
//!
//! Pasted images go to an `assets` folder beside the note and the markdown
//! links to them with a relative path (`![](assets/pasted-….png)`), so the note
//! still shows them in any other markdown app.

use crate::error::{CommandError, CommandResult};
use crate::workspace::Workspace;
use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::State;

/// Largest image a note may embed or display (keeps the UI responsive).
const MAX_IMAGE_BYTES: usize = 25 * 1024 * 1024;

/// Image types Marktools reads and writes, with their MIME types.
const IMAGE_TYPES: &[(&str, &str)] = &[
    ("png", "image/png"),
    ("jpg", "image/jpeg"),
    ("jpeg", "image/jpeg"),
    ("gif", "image/gif"),
    ("webp", "image/webp"),
    ("svg", "image/svg+xml"),
    ("avif", "image/avif"),
    ("bmp", "image/bmp"),
];

/// MIME type for an image path, or `None` if it isn't an image Marktools handles.
///
/// ```
/// use std::path::Path;
/// use marktools_lib::images::image_mime;
/// assert_eq!(image_mime(Path::new("a/b.JPG")), Some("image/jpeg"));
/// assert_eq!(image_mime(Path::new("notes.md")), None);
/// ```
pub fn image_mime(path: &Path) -> Option<&'static str> {
    let ext = path.extension()?.to_str()?;
    IMAGE_TYPES
        .iter()
        .find(|(e, _)| e.eq_ignore_ascii_case(ext))
        .map(|(_, mime)| *mime)
}

/// File extension for a pasted image's MIME type (PNG when unknown).
pub fn extension_for(mime: &str) -> &'static str {
    match mime {
        "image/jpeg" => "jpg",
        "image/gif" => "gif",
        "image/webp" => "webp",
        "image/svg+xml" => "svg",
        "image/avif" => "avif",
        "image/bmp" => "bmp",
        _ => "png",
    }
}

/// `<note dir>/assets/pasted-<millis>[-n].<ext>`, never an existing file.
fn new_asset_path(note_dir: &Path, ext: &str) -> PathBuf {
    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or_default();
    let dir = note_dir.join("assets");
    let mut candidate = dir.join(format!("pasted-{stamp}.{ext}"));
    let mut n = 2;
    while candidate.exists() {
        candidate = dir.join(format!("pasted-{stamp}-{n}.{ext}"));
        n += 1;
    }
    candidate
}

/// Save image bytes (base64) pasted into the note in folder `note_dir`.
/// Returns the new file's path; the UI links to it relatively.
#[tauri::command]
pub fn save_image(
    note_dir: String,
    mime: String,
    data_base64: String,
    ws: State<'_, Workspace>,
) -> CommandResult<String> {
    let dir = ws.resolve(Path::new(&note_dir))?;
    let bytes = STANDARD
        .decode(data_base64.as_bytes())
        .map_err(|_| CommandError::InvalidPath)?;
    if bytes.is_empty() || bytes.len() > MAX_IMAGE_BYTES {
        return Err(CommandError::InvalidPath);
    }
    let target = new_asset_path(&dir, extension_for(&mime));
    if let Some(parent) = target.parent() {
        fs::create_dir_all(parent)?;
    }
    let target = ws.resolve(&target)?;
    fs::write(&target, bytes)?;
    Ok(target.to_string_lossy().into_owned())
}

/// An image inside an open folder as a `data:` URL, for the editor to display.
#[tauri::command]
pub fn read_image(path: String, ws: State<'_, Workspace>) -> CommandResult<String> {
    let file = ws.resolve(Path::new(&path))?;
    let mime = image_mime(&file).ok_or(CommandError::InvalidPath)?;
    let len = fs::metadata(&file)?.len();
    if len as usize > MAX_IMAGE_BYTES {
        return Err(CommandError::InvalidPath);
    }
    let bytes = fs::read(&file)?;
    Ok(format!("data:{mime};base64,{}", STANDARD.encode(bytes)))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn asset_paths_go_in_assets_and_never_clash() {
        let dir = tempfile::tempdir().expect("tempdir");
        let first = new_asset_path(dir.path(), "png");
        assert_eq!(first.parent(), Some(dir.path().join("assets").as_path()));
        fs::create_dir_all(first.parent().expect("parent")).expect("mkdir");
        fs::write(&first, b"x").expect("write");
        let second = new_asset_path(dir.path(), "png");
        assert_ne!(first, second);
    }

    #[test]
    fn mime_and_extension_round_trip() {
        for ext in ["png", "jpg", "gif", "webp", "svg"] {
            let mime = image_mime(Path::new(&format!("x.{ext}"))).expect("known");
            assert_eq!(extension_for(mime), ext);
        }
        assert_eq!(extension_for("application/octet-stream"), "png");
    }
}
