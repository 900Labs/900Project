use serde::Serialize;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum AppError {
    #[error("workspace is not open")]
    WorkspaceNotOpen,
    #[error("workspace is locked")]
    WorkspaceLocked,
    #[error("workspace path already exists: {0}")]
    WorkspaceExists(String),
    #[error("encrypted workspaces require a passphrase")]
    MissingPassphrase,
    #[error("invalid input: {0}")]
    InvalidInput(String),
    #[error("database error: {0}")]
    Database(String),
    #[error("io error: {0}")]
    Io(String),
    #[error("state error: {0}")]
    State(String),
}

impl From<rusqlite::Error> for AppError {
    fn from(value: rusqlite::Error) -> Self {
        Self::Database(value.to_string())
    }
}

impl From<std::io::Error> for AppError {
    fn from(value: std::io::Error) -> Self {
        Self::Io(value.to_string())
    }
}

impl From<zip::result::ZipError> for AppError {
    fn from(value: zip::result::ZipError) -> Self {
        Self::Io(value.to_string())
    }
}

impl From<anyhow::Error> for AppError {
    fn from(value: anyhow::Error) -> Self {
        Self::State(value.to_string())
    }
}

impl From<tauri_plugin_updater::Error> for AppError {
    fn from(value: tauri_plugin_updater::Error) -> Self {
        Self::State(value.to_string())
    }
}

#[derive(Debug, Serialize)]
pub struct ErrorPayload {
    pub message: String,
}

impl From<AppError> for ErrorPayload {
    fn from(value: AppError) -> Self {
        Self {
            message: value.to_string(),
        }
    }
}
