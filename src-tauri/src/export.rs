//! Export the current document as a standalone HTML file or as a PDF.
//!
//! For PDF the UI first renders a clean copy of the document (no editor
//! placeholders, handles or theme colours) that only shows up in print media.
//! On Windows that page is then written straight to a PDF by WebView2's
//! `PrintToPdf`, with backgrounds, and no print dialog. Other platforms fall
//! back to the system print dialog ("Save as PDF"), which prints the same page.
//!
//! The save dialog is opened here in Rust rather than from the web layer, so
//! the UI can only write where the user explicitly chose in a native dialog.

use crate::error::{CommandError, CommandResult};
use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, WebviewWindow};
use tauri_plugin_dialog::DialogExt;

/// Result of a PDF export: where it was written, or that the print dialog was shown instead.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PdfExport {
    pub path: Option<String>,
    pub used_print_dialog: bool,
}

/// Suggested file name for an export: the note's name with an `.html` extension.
///
/// ```
/// use marktools_lib::export::html_file_name;
/// assert_eq!(html_file_name("Ideas.md"), "Ideas.html");
/// assert_eq!(html_file_name("  "), "Untitled.html");
/// ```
pub fn html_file_name(note_name: &str) -> String {
    export_file_name(note_name, "html")
}

/// The note's name with the extension `ext` (`html`, `pdf`), without characters files can't hold.
///
/// ```
/// use marktools_lib::export::export_file_name;
/// assert_eq!(export_file_name("Ideas.md", "pdf"), "Ideas.pdf");
/// ```
pub fn export_file_name(note_name: &str, ext: &str) -> String {
    let stem = note_name.trim();
    let stem = stem
        .strip_suffix(".md")
        .or_else(|| stem.strip_suffix(".markdown"))
        .unwrap_or(stem)
        .trim();
    let stem: String = stem
        .chars()
        .filter(|c| !matches!(c, '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|'))
        .collect();
    if stem.is_empty() {
        format!("Untitled.{ext}")
    } else {
        format!("{stem}.{ext}")
    }
}

/// Ask where to save, then write `html` there. Returns the saved path, or `None` if cancelled.
#[tauri::command]
pub async fn export_html(
    app: AppHandle,
    note_name: String,
    html: String,
) -> CommandResult<Option<String>> {
    let file_name = html_file_name(&note_name);
    // The dialog blocks until the user answers, so keep it off the async runtime.
    let chosen = tauri::async_runtime::spawn_blocking(move || {
        app.dialog()
            .file()
            .set_file_name(file_name)
            .add_filter("HTML", &["html", "htm"])
            .blocking_save_file()
    })
    .await
    .map_err(|_| CommandError::State)?;

    let Some(target) = chosen else {
        return Ok(None);
    };
    let path: PathBuf = target.into_path().map_err(|_| CommandError::InvalidPath)?;
    fs::write(&path, html)?;
    Ok(Some(path.to_string_lossy().into_owned()))
}

/// Save the document as a PDF. On Windows: ask where, then write it directly.
/// Elsewhere: open the system print dialog, where "Save as PDF" is one click away.
#[tauri::command]
pub async fn export_pdf(
    app: AppHandle,
    window: WebviewWindow,
    note_name: String,
) -> CommandResult<PdfExport> {
    if !cfg!(windows) {
        window.print()?;
        return Ok(PdfExport {
            path: None,
            used_print_dialog: true,
        });
    }

    let file_name = export_file_name(&note_name, "pdf");
    let chosen = tauri::async_runtime::spawn_blocking(move || {
        app.dialog()
            .file()
            .set_file_name(file_name)
            .add_filter("PDF", &["pdf"])
            .blocking_save_file()
    })
    .await
    .map_err(|_| CommandError::State)?;
    let Some(target) = chosen else {
        return Ok(PdfExport {
            path: None,
            used_print_dialog: false,
        });
    };
    let mut path = target.into_path().map_err(|_| CommandError::InvalidPath)?;
    if !path
        .extension()
        .is_some_and(|e| e.eq_ignore_ascii_case("pdf"))
    {
        path.set_extension("pdf");
    }

    let out = path.clone();
    tauri::async_runtime::spawn_blocking(move || write_pdf(&window, &out))
        .await
        .map_err(|_| CommandError::State)??;
    Ok(PdfExport {
        path: Some(path.to_string_lossy().into_owned()),
        used_print_dialog: false,
    })
}

#[cfg(not(windows))]
fn write_pdf(_window: &WebviewWindow, _path: &Path) -> CommandResult<()> {
    Err(CommandError::Pdf("not supported on this platform".into()))
}

/// Ask WebView2 to print the window's page (print media) to `path` and wait for the result.
#[cfg(windows)]
fn write_pdf(window: &WebviewWindow, path: &Path) -> CommandResult<()> {
    use std::sync::mpsc;
    use std::time::Duration;
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        ICoreWebView2_7, ICoreWebView2Environment6,
    };
    use webview2_com::PrintToPdfCompletedHandler;
    use windows_core::{HSTRING, Interface};

    let (tx, rx) = mpsc::channel::<Result<bool, String>>();
    let target = HSTRING::from(path.as_os_str());
    window.with_webview(move |webview| {
        let start = || -> windows_core::Result<()> {
            // SAFETY: these are COM calls on interfaces owned by the live webview,
            // made on the UI thread that `with_webview` runs this closure on.
            unsafe {
                let core = webview.controller().CoreWebView2()?;
                let core7: ICoreWebView2_7 = core.cast()?;
                let env6: ICoreWebView2Environment6 = webview.environment().cast()?;
                let settings = env6.CreatePrintSettings()?;
                settings.SetShouldPrintBackgrounds(true)?;
                settings.SetShouldPrintHeaderAndFooter(false)?;
                let done = tx.clone();
                let handler = PrintToPdfCompletedHandler::create(Box::new(move |result, ok| {
                    let _ = done.send(result.map(|()| ok).map_err(|e| e.message()));
                    Ok(())
                }));
                core7.PrintToPdf(&target, &settings, &handler)
            }
        };
        if let Err(e) = start() {
            let _ = tx.send(Err(e.message()));
        }
    })?;

    match rx.recv_timeout(Duration::from_secs(60)) {
        Ok(Ok(true)) => Ok(()),
        Ok(Ok(false)) => Err(CommandError::Pdf(
            "WebView2 could not write the file".into(),
        )),
        Ok(Err(message)) => Err(CommandError::Pdf(message)),
        Err(_) => Err(CommandError::Pdf("timed out".into())),
    }
}

/// Open the system print dialog for the window. Choosing "Save as PDF" there produces the PDF.
#[tauri::command]
pub fn print_window(window: WebviewWindow) -> CommandResult<()> {
    window.print()?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn html_file_name_strips_extension_and_unsafe_characters() {
        assert_eq!(
            html_file_name("Release plan v0.1.md"),
            "Release plan v0.1.html"
        );
        assert_eq!(html_file_name("notes.markdown"), "notes.html");
        assert_eq!(html_file_name("a/b:c?.md"), "abc.html");
        assert_eq!(html_file_name(".md"), "Untitled.html");
        assert_eq!(export_file_name("Notes.md", "pdf"), "Notes.pdf");
    }
}
