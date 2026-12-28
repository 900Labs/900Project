mod commands;
pub mod compatibility_matrix;
mod db;
mod device;
mod error;
pub mod fixture_library;
mod models;
mod pdf;
pub mod performance_harness;
pub mod recovery_drill;
mod report_format;
mod safe_output;
mod state;
mod updater;

use device::ensure_device_id;
use state::AppState;
use tauri::{Manager, RunEvent};

pub fn run() {
    let device_id = ensure_device_id().expect("device identity should initialize");
    let _ = db::ExternalAttachmentCopy::cleanup_stale();
    let updater_config = updater::UpdaterRuntimeConfig::from_build_env();
    #[cfg(desktop)]
    let updater_enabled = updater_config.status().enabled;

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(move |app| {
            #[cfg(desktop)]
            if updater_enabled {
                app.handle()
                    .plugin(tauri_plugin_updater::Builder::new().build())?;
            }
            Ok(())
        })
        .manage(AppState::new(device_id, updater_config))
        .invoke_handler(tauri::generate_handler![
            commands::workspace_status,
            commands::workspace_reveal,
            commands::workspace_create,
            commands::workspace_open,
            commands::workspace_overview,
            commands::workspace_backup,
            commands::workspace_backup_verify,
            commands::workspace_backup_restore,
            commands::workspace_integrity_audit,
            commands::workspace_integrity_repair,
            commands::export_support_bundle,
            commands::updater_status,
            commands::updater_check,
            commands::updater_install,
            commands::updater_restart,
            commands::app_lock_status,
            commands::app_lock_configure,
            commands::app_lock_unlock,
            commands::app_lock_lock,
            commands::project_list,
            commands::project_create,
            commands::project_update,
            commands::project_set_completed,
            commands::project_archive,
            commands::project_delete,
            commands::project_dashboard,
            commands::report_project_snapshot,
            commands::project_schedule_summary,
            commands::project_work_calendar_upsert,
            commands::project_capacity_profile_upsert,
            commands::project_capacity_profile_delete,
            commands::project_budget_snapshot,
            commands::project_budget_category_create,
            commands::project_budget_category_delete,
            commands::project_budget_allocation_create,
            commands::project_budget_allocation_delete,
            commands::project_budget_expense_create,
            commands::project_budget_expense_delete,
            commands::task_list,
            commands::task_tree,
            commands::task_search,
            commands::task_search_ids,
            commands::task_create,
            commands::task_update,
            commands::task_delete,
            commands::dependency_list,
            commands::dependency_create,
            commands::dependency_delete,
            commands::task_recurrence_list,
            commands::task_recurrence_create,
            commands::task_recurrence_delete,
            commands::team_member_list,
            commands::team_member_create,
            commands::team_member_delete,
            commands::label_list,
            commands::label_create,
            commands::label_delete,
            commands::milestone_list,
            commands::milestone_create,
            commands::milestone_set_completed,
            commands::milestone_delete,
            commands::attachment_list,
            commands::attachment_create,
            commands::attachment_update,
            commands::attachment_delete,
            commands::attachment_open,
            commands::attachment_reveal,
            commands::attachment_preview,
            commands::import_conflict_attachment_preview,
            commands::import_conflict_attachment_open,
            commands::import_conflict_attachment_reveal,
            commands::template_list,
            commands::settings_list,
            commands::settings_upsert,
            commands::time_timer_state,
            commands::time_entry_list,
            commands::time_start,
            commands::time_pause,
            commands::time_resume,
            commands::time_stop,
            commands::export_project_pdf,
            commands::report_project_csv_export,
            commands::report_project_pdf_export,
            commands::export_project_bundle,
            commands::export_import_review_handoff,
            commands::import_project_bundle,
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app, event| {
            if matches!(event, RunEvent::Exit) {
                app.state::<AppState>().shutdown_external_attachments();
            }
        });
}
