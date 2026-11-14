//! Marktools backend: workspace file access, system fonts and update checks.

pub mod error;
pub mod fonts;
pub mod update;
pub mod workspace;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .manage(workspace::Workspace::default())
        .invoke_handler(tauri::generate_handler![
            workspace::open_workspace,
            workspace::list_workspace,
            workspace::read_file,
            workspace::write_file,
            workspace::create_file,
            fonts::list_system_fonts,
            update::check_for_update,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Marktools");
}
