//! A typed path and a native Save dialog use the same no-replace boundary.
use std::{
    fs::{self, File},
    io::{self, ErrorKind, Write},
    path::{Component, Path, PathBuf},
};

use crate::error::AppError;

pub(crate) fn known_platform_alias(path: &Path) -> PathBuf {
    #[cfg(target_os = "macos")]
    for name in ["var", "tmp"] {
        let root = Path::new(std::path::MAIN_SEPARATOR_STR);
        let alias = root.join(name);
        let target = root.join("private").join(name);
        if let Ok(remainder) = path.strip_prefix(&alias) {
            if fs::canonicalize(&alias).is_ok_and(|actual| actual == target) {
                return target.join(remainder);
            }
        }
    }
    path.to_owned()
}

pub(crate) fn check_component(name: &std::ffi::OsStr) -> io::Result<()> {
    #[cfg(windows)]
    {
        let name = name
            .to_str()
            .ok_or_else(|| io::Error::from(ErrorKind::InvalidInput))?;
        // Reject Win32 alternate data streams, trimmed aliases and device names.
        if name.ends_with(['.', ' '])
            || name.contains([':', '*', '?', '"', '<', '>', '|'])
            || name.chars().any(|character| character.is_ascii_control())
        {
            return Err(io::Error::from(ErrorKind::InvalidInput));
        }
        let base = name
            .split('.')
            .next()
            .unwrap_or_default()
            .trim_end()
            .to_ascii_uppercase();
        if matches!(
            base.as_str(),
            "CON" | "PRN" | "AUX" | "NUL" | "CONIN$" | "CONOUT$"
        ) || ["COM", "LPT"].into_iter().any(|prefix| {
            base.strip_prefix(prefix).is_some_and(|suffix| {
                matches!(
                    suffix,
                    "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "¹" | "²" | "³"
                )
            })
        }) {
            return Err(io::Error::from(ErrorKind::InvalidInput));
        }
    }
    #[cfg(not(windows))]
    let _ = name;
    Ok(())
}

fn reserved() -> AppError {
    AppError::InvalidInput("reserved workspace destination".into())
}

fn linked(metadata: &fs::Metadata) -> bool {
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        const FILE_ATTRIBUTE_REPARSE_POINT: u32 = 0x400;
        if metadata.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT != 0 {
            return true;
        }
    }
    metadata.file_type().is_symlink()
}

// A missing main file can still be part of a recoverable workspace.
const COMPANIONS: [&str; 4] = ["-wal", "-shm", "-journal", ".attachments"];

fn require_unused(path: &Path) -> Result<(), AppError> {
    match fs::symlink_metadata(path) {
        Ok(_) => Err(io::Error::from(ErrorKind::AlreadyExists).into()),
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(()),
        Err(error) => Err(error.into()),
    }
}

/// Check before creating directories. Callers must also use exclusive creation
/// or no-replace publication because the destination can change after this check.
pub(crate) fn check_new_destination(path: &Path) -> Result<(), AppError> {
    if path.file_name().is_none()
        || path.as_os_str().to_string_lossy().trim().is_empty()
        || path.components().any(|c| c == Component::ParentDir)
    {
        return Err(reserved());
    }
    let absolute = known_platform_alias(&std::path::absolute(path)?);
    let mut prefix = PathBuf::new();
    for component in absolute.components() {
        prefix.push(component);
        #[cfg(windows)]
        if let Component::Prefix(drive) = component {
            use std::path::Prefix;
            if !matches!(drive.kind(), Prefix::Disk(_) | Prefix::VerbatimDisk(_)) {
                return Err(reserved());
            }
        }
        let Component::Normal(name) = component else {
            continue;
        };
        check_component(name).map_err(|_| reserved())?;
        let lower = name.to_string_lossy().to_ascii_lowercase();
        if COMPANIONS.iter().any(|suffix| lower.ends_with(suffix)) {
            return Err(reserved());
        }
        if prefix != absolute {
            match fs::symlink_metadata(&prefix) {
                Ok(metadata) if linked(&metadata) => return Err(reserved()),
                Ok(_) => {}
                Err(error) if error.kind() == ErrorKind::NotFound => {}
                Err(error) => return Err(error.into()),
            }
        }
    }
    require_unused(path)?;
    for suffix in COMPANIONS {
        let mut sibling = path.as_os_str().to_owned();
        sibling.push(suffix);
        require_unused(Path::new(&sibling))?;
    }
    Ok(())
}

pub(crate) fn write_new(path: &Path, bytes: &[u8]) -> Result<(), AppError> {
    publish_new(path, |file| Ok(file.write_all(bytes)?))
}

/// Finish even streaming ZIP writes off to the side. Never truncate a prior
/// artifact, including one created by another process during the export.
pub(crate) fn publish_new(
    path: &Path,
    write: impl FnOnce(&mut File) -> Result<(), AppError>,
) -> Result<(), AppError> {
    check_new_destination(path)?;
    let parent = path
        .parent()
        .filter(|dir| !dir.as_os_str().is_empty())
        .unwrap_or(Path::new("."));
    fs::create_dir_all(parent)?;
    let mut staged = tempfile::NamedTempFile::new_in(parent)?;
    write(staged.as_file_mut())?;
    staged.as_file().sync_all()?;
    check_new_destination(path)?;
    staged.persist_noclobber(path).map_err(|e| e.error)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::error::ErrorPayload;

    #[test]
    fn refuses_companions_even_if_workspace_or_sidecar_is_missing() {
        let dir = tempfile::tempdir().unwrap();
        let db = dir.path().join("unopened.sqlite");
        for suffix in COMPANIONS {
            let path = dir.path().join(format!("unopened.sqlite{suffix}"));
            assert!(write_new(&path, b"export").is_err());
            assert!(!path.exists());
            fs::write(&path, b"keep").unwrap();
            assert!(write_new(&db, b"export").is_err());
            assert!(!db.exists());
            assert_eq!(fs::read(&path).unwrap(), b"keep");
            fs::remove_file(path).unwrap();
        }
        let store = dir.path().join("unopened.sqlite.ATTACHMENTS");
        let err = write_new(&store.join("blobs/note.txt"), b"export").unwrap_err();
        assert_eq!(ErrorPayload::from(err).message, "file_destination");
        assert!(!store.exists());
    }

    #[test]
    fn failed_or_racing_writer_never_exposes_partial_bytes_or_clobbers_a_winner() {
        let dir = tempfile::tempdir().unwrap();
        let dest = dir.path().join("report.csv");
        let result = publish_new(&dest, |file| {
            file.write_all(b"partial")?;
            assert!(!dest.exists());
            Err(io::Error::other("simulated failure").into())
        });
        assert!(result.is_err());
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 0);

        let err = publish_new(&dest, |file| {
            file.write_all(b"late writer")?;
            write_new(&dest, b"first writer")
        })
        .unwrap_err();
        assert_eq!(ErrorPayload::from(err).message, "file_exists");
        assert_eq!(fs::read(&dest).unwrap(), b"first writer");
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 1);
    }

    #[cfg(unix)]
    #[test]
    fn refuses_symlinks_including_missing_targets_and_aliased_stores() {
        use std::os::unix::fs::symlink;
        let dir = tempfile::tempdir().unwrap();
        let target = dir.path().join("missing");
        let link = dir.path().join("alias");
        symlink(&target, &link).unwrap();
        assert!(write_new(&link, b"export").is_err());
        assert!(!target.exists());
        fs::create_dir(&target).unwrap();
        assert!(write_new(&link.join("report.csv"), b"export").is_err());
        assert_eq!(fs::read_dir(&target).unwrap().count(), 0);
    }

    #[test]
    fn all_project_exports_leave_closed_and_open_workspaces_untouched() {
        use crate::{db::WorkspaceDatabase, models::*};
        let dir = tempfile::tempdir().unwrap();
        let source = dir.path().join("active.sqlite");
        let closed = dir.path().join("closed.sqlite");
        drop(WorkspaceDatabase::create(&closed, false, None).unwrap());
        let db = WorkspaceDatabase::create(&source, false, None).unwrap();
        let project = db
            .create_project(
                ProjectCreateRequest {
                    name: "Clinic".into(),
                    description: None,
                    template_id: None,
                    budget_amount: None,
                    budget_currency: None,
                },
                "test",
            )
            .unwrap();
        for path in [&closed, &source] {
            let before = fs::read(path).unwrap();
            let pdf = ExportProjectPdfRequest {
                project_id: project.id.clone(),
                output_path: path.display().to_string(),
            };
            for result in [
                db.export_project_pdf(pdf.clone()),
                db.export_project_report_pdf(pdf),
                db.export_project_report_csv(ExportProjectReportCsvRequest {
                    project_id: project.id.clone(),
                    output_path: path.display().to_string(),
                }),
                db.export_project_bundle(ExportProjectBundleRequest {
                    project_id: project.id.clone(),
                    output_path: path.display().to_string(),
                }),
            ] {
                assert_eq!(
                    ErrorPayload::from(result.unwrap_err()).message,
                    "file_exists"
                );
            }
            assert_eq!(fs::read(path).unwrap(), before);
        }
        assert!(WorkspaceDatabase::open(&closed, false, None)
            .unwrap()
            .list_projects()
            .unwrap()
            .is_empty());
        assert_eq!(db.list_projects().unwrap()[0].id, project.id);
    }
}
