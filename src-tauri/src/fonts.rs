//! System font discovery for the writing-font picker.

use crate::error::{CommandError, CommandResult};
use std::collections::BTreeSet;

/// Every font family installed on the system, sorted and de-duplicated.
///
/// Loading the font database reads many files, so it runs on a blocking
/// thread instead of the async runtime.
#[tauri::command]
pub async fn list_system_fonts() -> CommandResult<Vec<String>> {
    tauri::async_runtime::spawn_blocking(collect_families)
        .await
        .map_err(|_| CommandError::State)
}

fn collect_families() -> Vec<String> {
    let mut db = fontdb::Database::new();
    db.load_system_fonts();
    let families: BTreeSet<&str> = db
        .faces()
        .flat_map(|face| face.families.iter().map(|(name, _)| name.as_str()))
        // macOS ships private system faces whose names start with a dot.
        .filter(|name| !name.starts_with('.'))
        .collect();
    families.into_iter().map(str::to_owned).collect()
}
