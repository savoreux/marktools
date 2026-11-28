//! Marktools backend: workspace file access, system fonts, update checks,
//! and opening `.md` files handed over by the operating system.

pub mod error;
pub mod export;
pub mod fonts;
pub mod images;
pub mod open;
pub mod update;
pub mod workspace;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut builder = tauri::Builder::default();

    // Must be registered first: a second launch (e.g. double-clicking another
    // .md file) hands its arguments to the running window and exits.
    #[cfg(desktop)]
    {
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, argv, cwd| {
            match open::markdown_arg(argv.iter().skip(1), std::path::Path::new(&cwd)) {
                Some(path) => open::queue(app, path),
                None => open::focus_main(app),
            }
        }));
    }

    builder
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .manage(workspace::Workspace::default())
        .manage(open::PendingOpen::default())
        .setup(|app| {
            // Windows and Linux: launched with a file, e.g. "Open with Marktools".
            let cwd = std::env::current_dir().unwrap_or_default();
            if let Some(path) = open::markdown_arg(std::env::args().skip(1), &cwd) {
                app.state::<open::PendingOpen>().set(path);
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            workspace::add_folder,
            workspace::remove_folder,
            workspace::list_folder,
            workspace::create_document,
            workspace::trash_file,
            workspace::save_as,
            workspace::open_local_file,
            workspace::rename_file,
            workspace::duplicate_file,
            images::save_image,
            images::read_image,
            workspace::read_file,
            workspace::write_file,
            workspace::create_file,
            fonts::list_system_fonts,
            update::check_for_update,
            open::take_pending_open,
            export::export_html,
            export::print_window,
            export::export_pdf,
        ])
        .build(tauri::generate_context!())
        .expect("error while building Marktools")
        .run(|_app, _event| {
            // macOS: files opened from Finder arrive as an event, not as arguments.
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Opened { urls } = _event {
                if let Some(path) = urls
                    .iter()
                    .filter_map(|url| url.to_file_path().ok())
                    .find(|path| workspace::is_markdown(path))
                {
                    open::queue(_app, path);
                }
            }
        });
}
