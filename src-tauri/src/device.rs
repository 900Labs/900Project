use std::{
    fs::{self, OpenOptions},
    io::{ErrorKind, Write},
    path::PathBuf,
};

use directories::ProjectDirs;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::error::AppError;

#[derive(Clone, Copy)]
enum DeviceWriteFault {
    None,
    #[cfg(test)]
    Write,
    #[cfg(test)]
    Sync,
}

struct TemporaryDeviceFile {
    path: PathBuf,
    file: Option<fs::File>,
}

impl TemporaryDeviceFile {
    fn create(path: PathBuf) -> Result<Self, AppError> {
        let file = OpenOptions::new()
            .create_new(true)
            .write(true)
            .open(&path)?;
        Ok(Self {
            path,
            file: Some(file),
        })
    }

    fn file_mut(&mut self) -> Result<&mut fs::File, AppError> {
        self.file
            .as_mut()
            .ok_or_else(|| AppError::State("temporary device file is already closed".into()))
    }

    fn close(&mut self) {
        self.file.take();
    }
}

impl Drop for TemporaryDeviceFile {
    fn drop(&mut self) {
        self.file.take();
        let _ = fs::remove_file(&self.path);
    }
}

#[derive(Debug, Serialize, Deserialize)]
struct DeviceRecord {
    device_id: String,
}

pub fn ensure_device_id() -> Result<String, AppError> {
    let project_dirs = ProjectDirs::from("com", "900labs", "900Project")
        .ok_or_else(|| AppError::State("unable to resolve application data directory".into()))?;
    ensure_device_id_in(project_dirs.data_dir())
}

fn ensure_device_id_in(data_dir: &std::path::Path) -> Result<String, AppError> {
    ensure_device_id_in_with_fault(data_dir, DeviceWriteFault::None)
}

fn ensure_device_id_in_with_fault(
    data_dir: &std::path::Path,
    _fault: DeviceWriteFault,
) -> Result<String, AppError> {
    fs::create_dir_all(data_dir)?;

    let device_path = device_file_path(data_dir);
    if device_path.exists() {
        return read_device_id(&device_path);
    }

    let record = DeviceRecord {
        device_id: Uuid::new_v4().to_string(),
    };
    let payload =
        serde_json::to_string_pretty(&record).map_err(|err| AppError::State(err.to_string()))?;
    let temporary_path = data_dir.join(format!("device.{}.tmp", Uuid::new_v4()));
    let mut temporary = TemporaryDeviceFile::create(temporary_path)?;
    #[cfg(test)]
    if matches!(_fault, DeviceWriteFault::Write) {
        return Err(std::io::Error::other("injected device identity write failure").into());
    }
    temporary.file_mut()?.write_all(payload.as_bytes())?;
    #[cfg(test)]
    if matches!(_fault, DeviceWriteFault::Sync) {
        return Err(std::io::Error::other("injected device identity sync failure").into());
    }
    temporary.file_mut()?.sync_all()?;
    temporary.close();

    match fs::hard_link(&temporary.path, &device_path) {
        Ok(()) => Ok(record.device_id),
        Err(error) if error.kind() == ErrorKind::AlreadyExists => read_device_id(&device_path),
        Err(error) => Err(error.into()),
    }
}

fn device_file_path(data_dir: &std::path::Path) -> PathBuf {
    data_dir.join("device.json")
}

fn read_device_id(path: &std::path::Path) -> Result<String, AppError> {
    let payload = fs::read_to_string(path)?;
    let record: DeviceRecord =
        serde_json::from_str(&payload).map_err(|err| AppError::State(err.to_string()))?;
    Uuid::parse_str(&record.device_id)
        .map_err(|_| AppError::State("device identity is not a valid UUID".into()))?;
    Ok(record.device_id)
}

#[cfg(test)]
mod tests {
    use std::sync::{Arc, Barrier};

    use tempfile::TempDir;

    fn temporary_file_count(root: &std::path::Path) -> usize {
        std::fs::read_dir(root)
            .expect("read identity directory")
            .filter_map(Result::ok)
            .filter(|entry| entry.file_name().to_string_lossy().ends_with(".tmp"))
            .count()
    }

    #[test]
    fn publishes_one_complete_device_identity_under_concurrency() {
        let temp_dir = TempDir::new().expect("temp dir");
        let root = Arc::new(temp_dir.path().to_path_buf());
        let barrier = Arc::new(Barrier::new(12));
        let threads = (0..12)
            .map(|_| {
                let root = Arc::clone(&root);
                let barrier = Arc::clone(&barrier);
                std::thread::spawn(move || {
                    barrier.wait();
                    super::ensure_device_id_in(&root).expect("ensure device id")
                })
            })
            .collect::<Vec<_>>();
        let ids = threads
            .into_iter()
            .map(|thread| thread.join().expect("join device thread"))
            .collect::<Vec<_>>();

        assert!(ids.iter().all(|id| id == &ids[0]));
        assert_eq!(
            super::read_device_id(&super::device_file_path(&root)).expect("read published id"),
            ids[0]
        );
        assert_eq!(temporary_file_count(root.as_path()), 0);
    }

    #[test]
    fn removes_temporary_identity_after_write_or_sync_failure() {
        for fault in [
            super::DeviceWriteFault::Write,
            super::DeviceWriteFault::Sync,
        ] {
            let temp_dir = TempDir::new().expect("temp dir");
            let error = super::ensure_device_id_in_with_fault(temp_dir.path(), fault)
                .expect_err("injected device write should fail");
            assert!(error.to_string().contains("injected device identity"));
            assert!(!super::device_file_path(temp_dir.path()).exists());
            assert_eq!(temporary_file_count(temp_dir.path()), 0);
        }
    }

    #[test]
    fn preserves_valid_existing_identity_and_rejects_malformed_without_overwrite() {
        let valid_dir = TempDir::new().expect("valid dir");
        let existing_id = uuid::Uuid::new_v4().to_string();
        let valid_path = super::device_file_path(valid_dir.path());
        std::fs::write(&valid_path, format!(r#"{{"device_id":"{existing_id}"}}"#))
            .expect("write existing identity");
        assert_eq!(
            super::ensure_device_id_in(valid_dir.path()).expect("reuse valid identity"),
            existing_id
        );
        assert_eq!(temporary_file_count(valid_dir.path()), 0);

        let malformed_dir = TempDir::new().expect("malformed dir");
        let malformed_path = super::device_file_path(malformed_dir.path());
        let malformed = b"not-json";
        std::fs::write(&malformed_path, malformed).expect("write malformed identity");
        super::ensure_device_id_in(malformed_dir.path())
            .expect_err("malformed identity must be rejected");
        assert_eq!(
            std::fs::read(&malformed_path).expect("read preserved malformed identity"),
            malformed
        );
        assert_eq!(temporary_file_count(malformed_dir.path()), 0);
    }
}
