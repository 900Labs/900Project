mod commands;
mod db;
mod device;
mod error;
mod models;
mod state;

use device::ensure_device_id;
use state::AppState;

pub fn run() {
    let device_id = ensure_device_id().expect("device identity should initialize");

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_store::Builder::default().build())
        .manage(AppState::new(device_id))
        .invoke_handler(tauri::generate_handler![
            commands::workspace_status,
            commands::workspace_create,
            commands::workspace_open,
            commands::workspace_overview,
            commands::project_list,
            commands::project_create,
            commands::task_list,
            commands::task_create,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
