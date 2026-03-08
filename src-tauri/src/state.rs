use std::{path::PathBuf, sync::Mutex};

use crate::{
    db::WorkspaceDatabase,
    error::AppError,
    models::{AppLockStatus, AppLockUnlockRequest},
};

pub struct WorkspaceContext {
    pub database: WorkspaceDatabase,
}

struct LockState {
    enabled: bool,
    pin_hash: Option<String>,
    locked: bool,
}

pub struct AppState {
    pub device_id: String,
    workspace: Mutex<Option<WorkspaceContext>>,
    lock_state: Mutex<LockState>,
}

impl AppState {
    pub fn new(device_id: String) -> Self {
        Self {
            device_id,
            workspace: Mutex::new(None),
            lock_state: Mutex::new(LockState {
                enabled: false,
                pin_hash: None,
                locked: false,
            }),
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

    fn is_locked(&self) -> Result<bool, AppError> {
        self.lock_state
            .lock()
            .map(|state| state.locked)
            .map_err(|_| AppError::State("lock mutex poisoned".into()))
    }
}
