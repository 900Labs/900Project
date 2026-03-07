use std::{path::PathBuf, sync::Mutex};

use crate::{db::WorkspaceDatabase, error::AppError};

pub struct WorkspaceContext {
    pub database: WorkspaceDatabase,
}

pub struct AppState {
    pub device_id: String,
    workspace: Mutex<Option<WorkspaceContext>>,
}

impl AppState {
    pub fn new(device_id: String) -> Self {
        Self {
            device_id,
            workspace: Mutex::new(None),
        }
    }

    pub fn replace_workspace(&self, context: WorkspaceContext) -> Result<(), AppError> {
        let mut workspace = self
            .workspace
            .lock()
            .map_err(|_| AppError::State("workspace mutex poisoned".into()))?;
        *workspace = Some(context);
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
        let workspace = self
            .workspace
            .lock()
            .map_err(|_| AppError::State("workspace mutex poisoned".into()))?;
        let context = workspace.as_ref().ok_or(AppError::WorkspaceNotOpen)?;
        operation(&context.database)
    }
}
