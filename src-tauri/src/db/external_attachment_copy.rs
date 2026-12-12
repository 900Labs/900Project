use std::{
    ffi::OsStr,
    fmt,
    fs::{self, File},
    io::{self, ErrorKind, Read, Write},
    path::{Path, PathBuf},
};

use cap_fs_ext::{DirExt, FollowSymlinks, MetadataExt, OpenOptionsFollowExt, OpenOptionsSyncExt};
use cap_std::{
    ambient_authority,
    fs::{Dir, DirBuilder, Metadata, OpenOptions},
};
use uuid::Uuid;

use super::{
    attachment_store::{is_link, require_local_directory},
    attachments::{ensure_valid_sha256_hex, sanitize_attachment_file_name},
};
use crate::error::AppError;

const CACHE_DIRECTORY: &str = "900project-external-attachments-v1";
const COPY_DIRECTORY_PREFIX: &str = "copy-";
const LEASE_FILE: &str = ".lease";
const LEASE_MARKER: &[u8] = b"900Project external attachment v1\n";
const PAYLOAD_STEM: &str = "attachment";
// The OS uses this extension to select an application. Keep the list to
// PDF, plain text, and raster images.
const EXTERNAL_COPY_EXTENSIONS: &[&str] = &[
    "avif", "bmp", "gif", "jpeg", "jpg", "pdf", "png", "txt", "webp",
];
const MAX_EXTENSION_LENGTH: usize = 24;
const MAX_LEASE_LENGTH: usize = LEASE_MARKER.len() + PAYLOAD_STEM.len() + 1 + MAX_EXTENSION_LENGTH;

pub(crate) struct ExternalAttachmentCopy {
    root: Dir,
    directory_name: String,
    directory: Option<Dir>,
    lease: Option<File>,
    path: PathBuf,
}

impl fmt::Debug for ExternalAttachmentCopy {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("ExternalAttachmentCopy")
            .finish_non_exhaustive()
    }
}

impl ExternalAttachmentCopy {
    pub(super) fn create(
        sha256: &str,
        display_name: Option<&str>,
        mut input: impl Read,
    ) -> Result<Self, AppError> {
        Self::create_with_writer(sha256, display_name, |file| {
            io::copy(&mut input, file)?;
            Ok(())
        })
    }

    pub(super) fn create_with_writer(
        sha256: &str,
        display_name: Option<&str>,
        write: impl FnOnce(&mut File) -> Result<(), AppError>,
    ) -> Result<Self, AppError> {
        ensure_valid_sha256_hex(sha256)?;
        let cache_base = cache_base()?;
        Self::create_in(&cache_base, display_name, write)
    }

    fn create_in(
        base: &Path,
        display_name: Option<&str>,
        write: impl FnOnce(&mut File) -> Result<(), AppError>,
    ) -> Result<Self, AppError> {
        let (root, root_path) = open_cache(base, true)?;
        let _ = sweep_stale_copies(&root);
        let directory_name = format!("{COPY_DIRECTORY_PREFIX}{}", Uuid::new_v4().simple());
        create_private_directory(&root, &directory_name)?;
        let directory = open_private_directory(&root, &directory_name)?;
        let basename = payload_basename(display_name);
        let mut copy = Self {
            root,
            path: root_path.join(&directory_name).join(&basename),
            directory_name,
            directory: Some(directory),
            lease: None,
        };

        let directory = copy.directory.as_ref().expect("new copy directory");
        let lease = create_private_file(directory, LEASE_FILE)?;
        lease.lock()?;
        copy.lease = Some(lease);
        let lease = copy.lease.as_mut().expect("locked copy lease");
        // A sweeper may see the new directory before the lock is acquired. Only
        // a complete marker makes it eligible for cleanup, and it precedes plaintext.
        lease.write_all(&[LEASE_MARKER, basename.as_bytes()].concat())?;
        lease.sync_all()?;

        let mut file = create_private_file(directory, &basename)?;
        write(&mut file)?;
        Ok(copy)
    }

    pub(crate) fn path(&self) -> &Path {
        &self.path
    }

    pub(crate) fn cleanup_stale() -> Result<(), AppError> {
        match open_cache(&cache_base()?, false) {
            Ok((root, _)) => Ok(sweep_stale_copies(&root)?),
            Err(error) if error.kind() == ErrorKind::NotFound => Ok(()),
            Err(error) => Err(error.into()),
        }
    }

    #[cfg(test)]
    pub(crate) fn create_fixture(base: &Path, input: &[u8]) -> Result<Self, AppError> {
        Self::create_in(base, Some("example.txt"), |file| {
            file.write_all(input)?;
            Ok(())
        })
    }
}

impl Drop for ExternalAttachmentCopy {
    fn drop(&mut self) {
        if let Some(directory) = self.directory.take() {
            let _ = remove_copy(
                &self.root,
                &self.directory_name,
                directory,
                self.lease.take(),
                self.path.file_name().expect("copy payload basename"),
            );
        }
    }
}

#[cfg(not(test))]
fn cache_base() -> Result<PathBuf, AppError> {
    directories::BaseDirs::new()
        .map(|directories| directories.cache_dir().to_path_buf())
        .ok_or_else(|| AppError::State("unable to resolve the local cache directory".into()))
}

#[cfg(test)]
fn cache_base() -> Result<PathBuf, AppError> {
    // Tests that exercise the full workspace Open path must never sweep the
    // real application's cache, even when both run under the same account.
    thread_local! {
        static CACHE: tempfile::TempDir = tempfile::tempdir().expect("isolated attachment cache");
    }
    Ok(CACHE.with(|cache| cache.path().to_path_buf()))
}

fn open_cache(base: &Path, create: bool) -> io::Result<(Dir, PathBuf)> {
    let path = std::path::absolute(base)?;
    if create {
        fs::create_dir_all(&path)?;
    }
    // The OS supplies the per-user base. The managed cache and every copy
    // beneath it are opened relative to directory handles without following links.
    let base = Dir::open_ambient_dir(&path, ambient_authority())?;
    require_local_directory(&base)?;
    if create {
        match create_private_directory(&base, CACHE_DIRECTORY) {
            Ok(()) => {}
            Err(error) if error.kind() == ErrorKind::AlreadyExists => {}
            Err(error) => return Err(error),
        }
    }
    Ok((
        open_private_directory(&base, CACHE_DIRECTORY)?,
        path.join(CACHE_DIRECTORY),
    ))
}

fn create_private_directory(parent: &Dir, name: &str) -> io::Result<()> {
    let builder = DirBuilder::new();
    #[cfg(unix)]
    let builder = {
        use cap_std::fs::DirBuilderExt;
        let mut builder = builder;
        builder.mode(0o700);
        builder
    };
    parent.create_dir_with(name, &builder)
}

fn open_private_directory(parent: &Dir, name: &str) -> io::Result<Dir> {
    let metadata = parent.symlink_metadata(name)?;
    if !metadata.is_dir() || !is_private(&metadata) {
        return Err(unsafe_cache_entry());
    }
    let directory = parent.open_dir_nofollow(name)?;
    if !is_private(&directory.dir_metadata()?) {
        return Err(unsafe_cache_entry());
    }
    Ok(directory)
}

fn create_private_file(directory: &Dir, name: &str) -> io::Result<File> {
    let mut options = OpenOptions::new();
    options
        .read(true)
        .write(true)
        .create_new(true)
        .follow(FollowSymlinks::No);
    #[cfg(unix)]
    {
        use cap_std::fs::OpenOptionsExt;
        options.mode(0o600);
    }
    Ok(directory.open_with(name, &options)?.into_std())
}

fn is_private(metadata: &Metadata) -> bool {
    if is_link(metadata) {
        return false;
    }
    #[cfg(unix)]
    {
        use cap_std::fs::PermissionsExt;
        metadata.permissions().mode() & 0o077 == 0
    }
    #[cfg(not(unix))]
    {
        // On Windows, the cache and files inherit the per-user LocalAppData ACL.
        true
    }
}

fn unsafe_cache_entry() -> io::Error {
    io::Error::new(
        ErrorKind::InvalidData,
        "unsafe external attachment cache entry",
    )
}

fn payload_basename(display_name: Option<&str>) -> String {
    let sanitized = display_name.map(sanitize_attachment_file_name);
    let extension = sanitized
        .as_deref()
        .and_then(|name| Path::new(name).extension())
        .and_then(OsStr::to_str)
        .and_then(|extension| {
            EXTERNAL_COPY_EXTENSIONS
                .iter()
                .find(|allowed| extension.eq_ignore_ascii_case(allowed))
        });
    match extension {
        Some(extension) => format!("{PAYLOAD_STEM}.{extension}"),
        None => PAYLOAD_STEM.into(),
    }
}

fn is_payload_name(name: &str) -> bool {
    // Older leases may record an extension we no longer use for new copies.
    // Accept those exact basenames for deletion from the cache only.
    name == PAYLOAD_STEM
        || name.strip_prefix("attachment.").is_some_and(|extension| {
            !extension.is_empty()
                && extension.len() <= MAX_EXTENSION_LENGTH
                && extension
                    .bytes()
                    .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_'))
        })
}

fn sweep_stale_copies(root: &Dir) -> io::Result<()> {
    for entry in root.entries()? {
        let Ok(entry) = entry else { continue };
        let name = entry.file_name();
        let Some(name) = name.to_str() else { continue };
        let Some(id) = name.strip_prefix(COPY_DIRECTORY_PREFIX) else {
            continue;
        };
        if id.len() == 32 && id.bytes().all(|byte| byte.is_ascii_hexdigit()) {
            // Errors are isolated to the affected candidate. A viewer may still
            // have a copy open on Windows, so leave it for the next sweep.
            let _ = sweep_copy(root, name);
        }
    }
    Ok(())
}

fn sweep_copy(root: &Dir, name: &str) -> io::Result<()> {
    let directory = open_private_directory(root, name)?;
    let metadata = directory.symlink_metadata(LEASE_FILE)?;
    if !metadata.is_file() || !is_private(&metadata) || metadata.nlink() != 1 {
        return Err(unsafe_cache_entry());
    }

    let mut options = OpenOptions::new();
    options
        .read(true)
        .write(true)
        .follow(FollowSymlinks::No)
        .nonblock(true);
    let lease = directory.open_with(LEASE_FILE, &options)?;
    let metadata = lease.metadata()?;
    if !metadata.is_file() || !is_private(&metadata) || metadata.nlink() != 1 {
        return Err(unsafe_cache_entry());
    }
    let mut lease = lease.into_std();
    if lease.try_lock().is_err() {
        return Ok(());
    }
    let mut marker = Vec::new();
    (&mut lease)
        .take((MAX_LEASE_LENGTH + 1) as u64)
        .read_to_end(&mut marker)?;
    let Some(basename) = marker
        .strip_prefix(LEASE_MARKER)
        .and_then(|bytes| std::str::from_utf8(bytes).ok())
        .filter(|name| is_payload_name(name))
    else {
        return Ok(());
    };
    remove_copy(root, name, directory, Some(lease), OsStr::new(basename))
}

fn remove_copy(
    root: &Dir,
    name: &str,
    directory: Dir,
    lease: Option<File>,
    payload: &OsStr,
) -> io::Result<()> {
    remove_file_if_present(&directory, payload)?;
    // Windows may require both handles closed to remove the directory. Once a
    // copy is published, no process reuses its name or adds to it after cleanup.
    drop(lease);
    remove_file_if_present(&directory, OsStr::new(LEASE_FILE))?;
    drop(directory);
    root.remove_dir(name)
}

fn remove_file_if_present(directory: &Dir, name: &OsStr) -> io::Result<()> {
    match directory.symlink_metadata(name) {
        Ok(metadata) if metadata.is_file() && !is_link(&metadata) && metadata.nlink() == 1 => {
            directory.remove_file(name)
        }
        Ok(_) => Err(unsafe_cache_entry()),
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(()),
        Err(error) => Err(error),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn abandon_copy(mut copy: ExternalAttachmentCopy) -> PathBuf {
        let path = copy.path().to_path_buf();
        drop(copy.directory.take());
        drop(copy.lease.take());
        path
    }

    #[test]
    fn external_copy_uses_only_an_allowlisted_final_extension() {
        for (display_name, expected) in [
            (Some("report.PdF"), "attachment.pdf"),
            (Some("scan.final.JPEG"), "attachment.jpeg"),
            (Some("draft.cmd.TXT"), "attachment.txt"),
            (Some("image.png.exe"), "attachment"),
            (Some("launch.CmD"), "attachment"),
            (Some("script.ps1"), "attachment"),
            (Some("script.js"), "attachment"),
            (Some("shortcut.lnk"), "attachment"),
            (Some("shortcut.url"), "attachment"),
            (Some("page.html"), "attachment"),
            (Some("vector.svg"), "attachment"),
            (Some("sheet.xlsm"), "attachment"),
            (Some("archive.tar.gz"), "attachment"),
            (Some("unknown.random"), "attachment"),
            (Some("no_extension"), "attachment"),
            (None, "attachment"),
        ] {
            assert_eq!(payload_basename(display_name), expected, "{display_name:?}");
        }
    }

    #[test]
    fn copies_keep_only_the_extension_and_disappear_on_drop() {
        let base = tempfile::tempdir().expect("temporary cache base");
        let bytes = b"sample attachment";
        let copy = ExternalAttachmentCopy::create_in(base.path(), Some("sample.pdf"), |file| {
            file.write_all(bytes)?;
            Ok(())
        })
        .expect("create attachment copy");
        let path = copy.path().to_path_buf();
        let directory = path.parent().expect("copy directory");
        assert_eq!(path.file_name().unwrap(), "attachment.pdf");
        assert_eq!(fs::read(&path).unwrap(), bytes);
        assert!(!format!("{copy:?}").contains("attachment.pdf"));
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;

            for private_path in [path.as_path(), directory, directory.parent().unwrap()] {
                assert_eq!(
                    fs::metadata(private_path).unwrap().permissions().mode() & 0o077,
                    0
                );
            }
        }
        drop(copy);
        assert!(!directory.exists());
    }

    #[test]
    fn a_failed_writer_does_not_leave_partial_plaintext() {
        let base = tempfile::tempdir().expect("temporary cache base");
        let error = ExternalAttachmentCopy::create_in(base.path(), Some("example.txt"), |file| {
            file.write_all(b"partial sample")?;
            Err(AppError::Io("test writer failed".into()))
        })
        .expect_err("writer returns error");
        assert!(error.to_string().contains("test writer failed"));
        let (root, _) = open_cache(base.path(), false).unwrap();
        assert_eq!(root.entries().unwrap().count(), 0);
    }

    #[test]
    fn a_second_cache_owner_sweeps_abandoned_copies_and_preserves_live_copies() {
        let base = tempfile::tempdir().expect("temporary cache base");
        let stale_path =
            abandon_copy(ExternalAttachmentCopy::create_fixture(base.path(), b"stale").unwrap());
        let live_copy = ExternalAttachmentCopy::create_fixture(base.path(), b"live").unwrap();
        // Opening a new copy also sweeps the cache. Stage another stale copy so
        // the explicit startup sweep sees both kinds of lease together.
        assert!(!stale_path.exists());
        let stale_path =
            abandon_copy(ExternalAttachmentCopy::create_fixture(base.path(), b"stale").unwrap());
        let (other_root, _) = open_cache(base.path(), false).unwrap();
        sweep_stale_copies(&other_root).unwrap();
        assert!(!stale_path.parent().unwrap().exists());
        assert_eq!(fs::read(live_copy.path()).unwrap(), b"live");
    }

    #[test]
    fn sweeps_an_abandoned_copy_with_a_previously_allowed_extension() {
        let base = tempfile::tempdir().expect("temporary cache base");
        let stale_path =
            abandon_copy(ExternalAttachmentCopy::create_fixture(base.path(), b"sample").unwrap());
        let former_name = "attachment.cmd";
        fs::rename(&stale_path, stale_path.with_file_name(former_name)).unwrap();
        fs::write(
            stale_path.with_file_name(LEASE_FILE),
            [LEASE_MARKER, former_name.as_bytes()].concat(),
        )
        .unwrap();

        let (root, _) = open_cache(base.path(), false).unwrap();
        sweep_stale_copies(&root).unwrap();
        assert!(!stale_path.parent().unwrap().exists());
    }

    #[test]
    fn sweeps_ignore_empty_lease_and_unknown_files() {
        let base = tempfile::tempdir().expect("temporary cache base");
        let (root, path) = open_cache(base.path(), true).unwrap();
        let starting = format!("{COPY_DIRECTORY_PREFIX}{}", Uuid::new_v4().simple());
        create_private_directory(&root, &starting).unwrap();
        let starting_directory = open_private_directory(&root, &starting).unwrap();
        drop(create_private_file(&starting_directory, LEASE_FILE).unwrap());
        let stale = ExternalAttachmentCopy::create_fixture(base.path(), b"stale").unwrap();
        let unknown_path = stale.path().with_file_name("unexpected.txt");
        fs::write(&unknown_path, b"unmanaged fixture").unwrap();
        let stale_path = abandon_copy(stale);

        sweep_stale_copies(&root).unwrap();
        assert!(path.join(starting).join(LEASE_FILE).exists());
        assert!(!stale_path.exists());
        assert_eq!(fs::read(unknown_path).unwrap(), b"unmanaged fixture");
    }

    #[test]
    fn a_lease_cannot_name_another_filesystem_entry() {
        let base = tempfile::tempdir().expect("temporary cache base");
        let stale_path =
            abandon_copy(ExternalAttachmentCopy::create_fixture(base.path(), b"sample").unwrap());
        let (root, path) = open_cache(base.path(), false).unwrap();
        let unrelated = path.join("unrelated.txt");
        fs::write(&unrelated, b"unmanaged fixture").unwrap();
        fs::write(
            stale_path.with_file_name(LEASE_FILE),
            [LEASE_MARKER, b"../unrelated.txt"].concat(),
        )
        .unwrap();

        sweep_stale_copies(&root).unwrap();
        assert_eq!(fs::read(&unrelated).unwrap(), b"unmanaged fixture");
        assert!(stale_path.exists());
    }

    #[cfg(unix)]
    #[test]
    fn cache_sweeper_does_not_follow_links() {
        use std::os::unix::fs::symlink;

        let base = tempfile::tempdir().expect("temporary cache base");
        let outside = tempfile::tempdir().expect("directory outside managed cache");
        let outside_file = outside.path().join("outside.txt");
        fs::write(&outside_file, b"outside data").unwrap();
        let cache_path = base.path().join(CACHE_DIRECTORY);
        symlink(outside.path(), &cache_path).unwrap();
        assert!(open_cache(base.path(), true).is_err());
        fs::remove_file(&cache_path).unwrap();

        let copy = ExternalAttachmentCopy::create_fixture(base.path(), b"stale").unwrap();
        let stale_path = abandon_copy(copy);
        fs::remove_file(&stale_path).unwrap();
        symlink(&outside_file, &stale_path).unwrap();
        let (root, path) = open_cache(base.path(), false).unwrap();
        let outside_candidate = path.join(format!(
            "{COPY_DIRECTORY_PREFIX}{}",
            Uuid::new_v4().simple()
        ));
        symlink(outside.path(), &outside_candidate).unwrap();
        sweep_stale_copies(&root).unwrap();
        assert!(stale_path.symlink_metadata().unwrap().is_symlink());
        assert!(outside_candidate.symlink_metadata().unwrap().is_symlink());
        assert_eq!(fs::read(outside_file).unwrap(), b"outside data");
    }

    #[cfg(windows)]
    #[test]
    fn retries_copy_deletion_after_a_viewer_closes_its_handle() {
        use std::os::windows::fs::OpenOptionsExt;

        let base = tempfile::tempdir().expect("temporary cache base");
        let copy = ExternalAttachmentCopy::create_fixture(base.path(), b"sample").unwrap();
        let path = copy.path().to_path_buf();
        let viewer = fs::OpenOptions::new()
            .read(true)
            .share_mode(0)
            .open(&path)
            .unwrap();
        drop(copy);
        assert!(path.parent().unwrap().exists());
        drop(viewer);
        let (root, _) = open_cache(base.path(), false).unwrap();
        sweep_stale_copies(&root).unwrap();
        assert!(!path.parent().unwrap().exists());
    }
}
