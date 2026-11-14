//! System font discovery for the text-font and code-font pickers.

use crate::error::{CommandError, CommandResult};
use serde::Serialize;
use std::collections::BTreeMap;

/// One installed font family.
#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct FontFamily {
    pub name: String,
    /// Every character has the same width, so it suits code.
    pub monospaced: bool,
}

/// Every font family installed on the system, sorted and de-duplicated.
///
/// Loading the font database reads many files, so it runs on a blocking
/// thread instead of the async runtime.
#[tauri::command]
pub async fn list_system_fonts() -> CommandResult<Vec<FontFamily>> {
    tauri::async_runtime::spawn_blocking(collect_families)
        .await
        .map_err(|_| CommandError::State)
}

fn collect_families() -> Vec<FontFamily> {
    let mut db = fontdb::Database::new();
    db.load_system_fonts();
    // A family counts as monospaced if any of its faces is.
    let mut families: BTreeMap<String, bool> = BTreeMap::new();
    for face in db.faces() {
        for (name, _) in &face.families {
            // macOS ships private system faces whose names start with a dot.
            if name.starts_with('.') {
                continue;
            }
            *families.entry(name.clone()).or_default() |= face.monospaced;
        }
    }
    families
        .into_iter()
        .map(|(name, monospaced)| FontFamily { name, monospaced })
        .collect()
}
