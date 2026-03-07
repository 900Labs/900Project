use std::{fs, path::PathBuf};

use directories::ProjectDirs;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::error::AppError;

#[derive(Debug, Serialize, Deserialize)]
struct DeviceRecord {
    device_id: String,
}

pub fn ensure_device_id() -> Result<String, AppError> {
    let project_dirs = ProjectDirs::from("com", "900labs", "900Project")
        .ok_or_else(|| AppError::State("unable to resolve application data directory".into()))?;
    let data_dir = project_dirs.data_dir();
    fs::create_dir_all(data_dir)?;

    let device_path = device_file_path(data_dir);
    if device_path.exists() {
        let payload = fs::read_to_string(&device_path)?;
        let record: DeviceRecord =
            serde_json::from_str(&payload).map_err(|err| AppError::State(err.to_string()))?;
        return Ok(record.device_id);
    }

    let record = DeviceRecord {
        device_id: Uuid::new_v4().to_string(),
    };
    let payload =
        serde_json::to_string_pretty(&record).map_err(|err| AppError::State(err.to_string()))?;
    fs::write(&device_path, payload)?;
    Ok(record.device_id)
}

fn device_file_path(data_dir: &std::path::Path) -> PathBuf {
    data_dir.join("device.json")
}
