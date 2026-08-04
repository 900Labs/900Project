use std::{
    fs,
    io::ErrorKind,
    path::{Path, PathBuf},
    process::Command,
};

use crate::error::AppError;

pub(crate) fn paths_refer_to_same_location(left: &Path, right: &Path) -> Result<bool, AppError> {
    if left == right {
        return Ok(true);
    }

    if let (Ok(left_metadata), Ok(right_metadata)) = (fs::metadata(left), fs::metadata(right)) {
        #[cfg(unix)]
        {
            use std::os::unix::fs::MetadataExt;

            if left_metadata.dev() == right_metadata.dev()
                && left_metadata.ino() == right_metadata.ino()
            {
                return Ok(true);
            }
        }
    }

    Ok(normalize_macos_var_alias(normalize_path_for_compare(left)?)
        == normalize_macos_var_alias(normalize_path_for_compare(right)?))
}

pub(crate) fn normalize_path_for_compare(path: &Path) -> Result<PathBuf, AppError> {
    if let Ok(canonical) = fs::canonicalize(path) {
        return Ok(canonical);
    }

    let absolute = if path.is_absolute() {
        path.to_path_buf()
    } else {
        std::env::current_dir()?.join(path)
    };

    if let (Some(parent), Some(file_name)) = (absolute.parent(), absolute.file_name()) {
        if let Ok(canonical_parent) = fs::canonicalize(parent) {
            return Ok(canonical_parent.join(file_name));
        }
    }

    Ok(absolute)
}

pub(crate) fn normalize_macos_var_alias(path: PathBuf) -> PathBuf {
    if let Ok(suffix) = path.strip_prefix("/private/var") {
        return PathBuf::from("/var").join(suffix);
    }

    path
}

pub(crate) fn open_path_with_default_app(path: &Path) -> Result<(), AppError> {
    let mut command = if cfg!(target_os = "macos") {
        let mut command = Command::new("open");
        command.arg(path);
        command
    } else if cfg!(target_os = "windows") {
        let mut command = Command::new("explorer");
        command.arg(path);
        command
    } else {
        let mut command = Command::new("xdg-open");
        command.arg(path);
        command
    };

    run_external_command(&mut command, "open attachment")
}

pub(crate) fn reveal_path_in_file_manager(path: &Path) -> Result<(), AppError> {
    let mut command = if cfg!(target_os = "macos") {
        let mut command = Command::new("open");
        command.arg("-R").arg(path);
        command
    } else if cfg!(target_os = "windows") {
        let mut command = Command::new("explorer");
        command.arg(format!("/select,{}", path.display()));
        command
    } else {
        let parent = path.parent().ok_or_else(|| {
            AppError::State(format!(
                "cannot open containing folder for attachment path: {}",
                path.display()
            ))
        })?;
        let mut command = Command::new("xdg-open");
        command.arg(parent);
        command
    };

    run_external_command(&mut command, "show attachment in folder")
}

pub(crate) fn run_external_command(command: &mut Command, action: &str) -> Result<(), AppError> {
    let status = command.status()?;
    if status.success() {
        return Ok(());
    }

    Err(AppError::State(format!(
        "failed to {action}: process exited with status {status}"
    )))
}

pub(crate) fn remove_empty_dir_if_exists(path: &Path) -> Result<(), AppError> {
    match fs::remove_dir(path) {
        Ok(()) => Ok(()),
        Err(error)
            if matches!(
                error.kind(),
                ErrorKind::NotFound | ErrorKind::DirectoryNotEmpty
            ) =>
        {
            Ok(())
        }
        Err(error) => Err(error.into()),
    }
}
