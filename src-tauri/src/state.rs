use std::{collections::HashMap, path::PathBuf, sync::Mutex};

use tauri_plugin_updater::Update;

use crate::{
    db::WorkspaceDatabase,
    error::AppError,
    models::{
        AppLockStatus, AppLockUnlockRequest, AttachmentConflictPreview, UpdaterStatusSummary,
    },
    updater::UpdaterRuntimeConfig,
};

pub struct WorkspaceContext {
    pub database: WorkspaceDatabase,
}

struct LockState {
    enabled: bool,
    pin_hash: Option<String>,
    locked: bool,
}

struct ImportPreviewContext {
    bundle_path: PathBuf,
    attachments: HashMap<String, AttachmentConflictPreview>,
}

pub struct AppState {
    pub device_id: String,
    updater_config: UpdaterRuntimeConfig,
    workspace: Mutex<Option<WorkspaceContext>>,
    lock_state: Mutex<LockState>,
    import_preview: Mutex<Option<ImportPreviewContext>>,
    pending_update: Mutex<Option<Update>>,
}

impl AppState {
    pub fn new(device_id: String, updater_config: UpdaterRuntimeConfig) -> Self {
        Self {
            device_id,
            updater_config,
            workspace: Mutex::new(None),
            lock_state: Mutex::new(LockState {
                enabled: false,
                pin_hash: None,
                locked: false,
            }),
            import_preview: Mutex::new(None),
            pending_update: Mutex::new(None),
        }
    }

    pub fn replace_workspace(&self, context: WorkspaceContext) -> Result<(), AppError> {
        let lock_status = context.database.app_lock_status()?;
        let pin_hash = context.database.app_lock_pin_hash()?;
        let mut workspace = self
            .workspace
            .lock()
            .map_err(|_| AppError::State("workspace mutex poisoned".into()))?;
        *workspace = Some(context);
        drop(workspace);

        self.clear_import_attachment_context()?;

        let mut lock_state = self
            .lock_state
            .lock()
            .map_err(|_| AppError::State("lock mutex poisoned".into()))?;
        *lock_state = LockState {
            enabled: lock_status.enabled,
            pin_hash,
            locked: lock_status.enabled,
        };
        Ok(())
    }

    pub fn ensure_unlocked(&self) -> Result<(), AppError> {
        if self.is_locked()? {
            return Err(AppError::WorkspaceLocked);
        }

        Ok(())
    }

    pub fn workspace_path(&self) -> Result<Option<PathBuf>, AppError> {
        let workspace = self
            .workspace
            .lock()
            .map_err(|_| AppError::State("workspace mutex poisoned".into()))?;
        Ok(workspace
            .as_ref()
            .map(|context| context.database.path().to_path_buf()))
    }

    pub fn with_workspace<T, F>(&self, operation: F) -> Result<T, AppError>
    where
        F: FnOnce(&WorkspaceDatabase) -> Result<T, AppError>,
    {
        if self.is_locked()? {
            return Err(AppError::WorkspaceLocked);
        }
        self.with_workspace_any(operation)
    }

    pub fn with_workspace_any<T, F>(&self, operation: F) -> Result<T, AppError>
    where
        F: FnOnce(&WorkspaceDatabase) -> Result<T, AppError>,
    {
        let workspace = self
            .workspace
            .lock()
            .map_err(|_| AppError::State("workspace mutex poisoned".into()))?;
        let context = workspace.as_ref().ok_or(AppError::WorkspaceNotOpen)?;
        operation(&context.database)
    }

    pub fn app_lock_status(&self) -> Result<AppLockStatus, AppError> {
        let lock_state = self
            .lock_state
            .lock()
            .map_err(|_| AppError::State("lock mutex poisoned".into()))?;

        Ok(AppLockStatus {
            enabled: lock_state.enabled,
            locked: lock_state.locked,
        })
    }

    pub fn updater_status(&self) -> UpdaterStatusSummary {
        self.updater_config.status()
    }

    pub fn updater_config(&self) -> &UpdaterRuntimeConfig {
        &self.updater_config
    }

    pub fn replace_pending_update(&self, update: Option<Update>) -> Result<(), AppError> {
        let mut pending_update = self
            .pending_update
            .lock()
            .map_err(|_| AppError::State("pending update mutex poisoned".into()))?;
        *pending_update = update;
        Ok(())
    }

    pub fn take_pending_update(&self, expected_version: &str) -> Result<Update, AppError> {
        let mut pending_update = self
            .pending_update
            .lock()
            .map_err(|_| AppError::State("pending update mutex poisoned".into()))?;
        let update = pending_update
            .take()
            .ok_or_else(|| AppError::InvalidInput("no pending update is available".into()))?;

        if update.version != expected_version {
            return Err(AppError::InvalidInput(
                "pending update version no longer matches the selected release".into(),
            ));
        }

        Ok(update)
    }

    pub fn configure_app_lock(
        &self,
        enabled: bool,
        pin_hash: Option<String>,
    ) -> Result<AppLockStatus, AppError> {
        let mut lock_state = self
            .lock_state
            .lock()
            .map_err(|_| AppError::State("lock mutex poisoned".into()))?;
        lock_state.enabled = enabled;
        lock_state.pin_hash = pin_hash;
        lock_state.locked = enabled;

        Ok(AppLockStatus {
            enabled,
            locked: lock_state.locked,
        })
    }

    pub fn unlock_app_lock(
        &self,
        request: AppLockUnlockRequest,
    ) -> Result<AppLockStatus, AppError> {
        let mut lock_state = self
            .lock_state
            .lock()
            .map_err(|_| AppError::State("lock mutex poisoned".into()))?;

        if !lock_state.enabled {
            lock_state.locked = false;
        } else if lock_state.pin_hash.as_deref() != Some(request.pin_hash.as_str()) {
            return Err(AppError::InvalidInput("incorrect workspace pin".into()));
        } else {
            lock_state.locked = false;
        }

        Ok(AppLockStatus {
            enabled: lock_state.enabled,
            locked: lock_state.locked,
        })
    }

    pub fn lock_workspace_session(&self) -> Result<AppLockStatus, AppError> {
        let mut lock_state = self
            .lock_state
            .lock()
            .map_err(|_| AppError::State("lock mutex poisoned".into()))?;
        if lock_state.enabled {
            lock_state.locked = true;
        }

        Ok(AppLockStatus {
            enabled: lock_state.enabled,
            locked: lock_state.locked,
        })
    }

    pub fn set_import_attachment_context(
        &self,
        bundle_path: PathBuf,
        attachments: Vec<(String, AttachmentConflictPreview)>,
    ) -> Result<(), AppError> {
        let mut import_preview = self
            .import_preview
            .lock()
            .map_err(|_| AppError::State("import preview mutex poisoned".into()))?;

        if attachments.is_empty() {
            *import_preview = None;
            return Ok(());
        }

        *import_preview = Some(ImportPreviewContext {
            bundle_path,
            attachments: attachments.into_iter().collect(),
        });
        Ok(())
    }

    pub fn clear_import_attachment_context(&self) -> Result<(), AppError> {
        let mut import_preview = self
            .import_preview
            .lock()
            .map_err(|_| AppError::State("import preview mutex poisoned".into()))?;
        *import_preview = None;
        Ok(())
    }

    pub fn import_attachment_context(
        &self,
        attachment_id: &str,
    ) -> Result<(PathBuf, AttachmentConflictPreview), AppError> {
        let import_preview = self
            .import_preview
            .lock()
            .map_err(|_| AppError::State("import preview mutex poisoned".into()))?;
        let context = import_preview.as_ref().ok_or_else(|| {
            AppError::InvalidInput("no import attachment preview is available".into())
        })?;
        let attachment = context.attachments.get(attachment_id).ok_or_else(|| {
            AppError::InvalidInput(format!(
                "attachment is not available in the current import preview context: {attachment_id}"
            ))
        })?;

        Ok((context.bundle_path.clone(), attachment.clone()))
    }

    fn is_locked(&self) -> Result<bool, AppError> {
        self.lock_state
            .lock()
            .map(|state| state.locked)
            .map_err(|_| AppError::State("lock mutex poisoned".into()))
    }
}
