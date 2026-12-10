use std::{
    collections::HashSet,
    io::{self, ErrorKind, Read, Write},
    path::{Path, PathBuf},
};

use cap_fs_ext::{DirExt, FollowSymlinks, MetadataExt, OpenOptionsFollowExt, OpenOptionsSyncExt};
use cap_std::{
    ambient_authority,
    fs::{Dir, File, Metadata, OpenOptions},
};
use sha2::{Digest, Sha256};
use tempfile::TempDir;
use uuid::Uuid;

use super::attachments::{ensure_valid_sha256_hex, sanitize_attachment_file_name, sha256_hex};
use crate::error::AppError;

pub(super) fn attachment_storage_root(workspace_path: &Path) -> PathBuf {
    let mut root = workspace_path.as_os_str().to_os_string();
    root.push(".attachments");
    root.into()
}

pub(super) fn attachment_blob_path(root: &Path, sha256: &str) -> Result<PathBuf, AppError> {
    ensure_valid_sha256_hex(sha256)?;
    Ok(root.join("blobs").join(&sha256[..2]).join(sha256))
}

pub(super) fn open_attachment_blob(workspace_path: &Path, sha256: &str) -> io::Result<File> {
    let prefix = blob_prefix(sha256)?;
    let store = require_present(AttachmentStore::open(workspace_path, false)?)?;
    let blobs = require_present(store.blobs)?;
    let directory = require_present(open_directory(&blobs, prefix, false)?)?;
    open_regular_file(&directory, sha256)
}

pub(super) fn read_attachment_blob(workspace_path: &Path, sha256: &str) -> io::Result<Vec<u8>> {
    let mut blob = open_attachment_blob(workspace_path, sha256)?;
    let mut bytes = Vec::new();
    blob.read_to_end(&mut bytes)?;
    Ok(bytes)
}

pub(super) fn write_attachment_blob(
    workspace_path: &Path,
    sha256: &str,
    bytes: &[u8],
) -> Result<(), AppError> {
    let directory = open_blob_directory_for_write(workspace_path, sha256)?;
    if regular_file_metadata(&directory, sha256)?.is_some() {
        let mut existing = Vec::new();
        open_regular_file(&directory, sha256)?.read_to_end(&mut existing)?;
        if sha256_hex(&existing) == sha256 {
            return Ok(());
        }
    }

    let mut staged = StagedFile::write(directory, |file| file.write_all(bytes))?;
    staged.publish(sha256)?;
    Ok(())
}

pub(super) fn prune_attachment_store(
    workspace_path: &Path,
    live_hashes: &HashSet<String>,
) -> io::Result<usize> {
    let store = match AttachmentStore::open(workspace_path, false) {
        Ok(Some(store)) => store,
        Ok(None) => return Ok(0),
        // Leave unexpected entries intact so the integrity audit can report them.
        Err(error) if error.kind() == ErrorKind::InvalidData => return Ok(0),
        Err(error) => return Err(error),
    };
    let inventory = match store.inventory() {
        Ok(inventory) => inventory,
        Err(error) if error.kind() == ErrorKind::Unsupported => return Ok(0),
        Err(error) => return Err(error),
    };
    let Some(blobs) = store.blobs else {
        return Ok(0);
    };

    let mut removed = 0;
    for (prefix, hashes) in inventory.prefixes {
        let directory = match open_directory(&blobs, &prefix, false) {
            Ok(Some(directory)) => directory,
            Ok(None) => continue,
            Err(error) if error.kind() == ErrorKind::InvalidData => continue,
            Err(error) => return Err(error),
        };
        for sha256 in hashes {
            if live_hashes.contains(&sha256.to_ascii_lowercase()) {
                continue;
            }
            match regular_file_metadata(&directory, &sha256) {
                Ok(Some(_)) => match directory.remove_file(&sha256) {
                    Ok(()) => removed += 1,
                    Err(error) if error.kind() == ErrorKind::NotFound => {}
                    Err(error) => return Err(error),
                },
                Ok(None) => {}
                Err(error) if error.kind() == ErrorKind::InvalidData => {}
                Err(error) => return Err(error),
            }
        }
        drop(directory);
        remove_empty_dir(&blobs, &prefix)?;
    }
    drop(blobs);
    remove_empty_dir(&store.root, "blobs")?;
    Ok(removed)
}

pub(super) fn audit_attachment_store(
    workspace_path: &Path,
) -> io::Result<(Vec<String>, Vec<String>)> {
    match AttachmentStore::open(workspace_path, false) {
        Ok(Some(store)) => {
            let inventory = store.inventory()?;
            Ok((
                inventory
                    .prefixes
                    .into_iter()
                    .flat_map(|(_, hashes)| hashes)
                    .collect(),
                inventory
                    .unexpected
                    .into_iter()
                    .chain(inventory.unsafe_entries)
                    .collect(),
            ))
        }
        Ok(None) => Ok((Vec::new(), Vec::new())),
        Err(error) if error.kind() == ErrorKind::InvalidData => {
            Ok((Vec::new(), vec![error.to_string()]))
        }
        Err(error) => Err(error),
    }
}

pub(super) struct AttachmentBackup {
    source: Option<Dir>,
    destination_workspace: PathBuf,
    prefixes: Vec<(String, Vec<String>)>,
}

impl AttachmentBackup {
    pub(super) fn prepare(
        source: &Path,
        destination: &Path,
        live_hashes: &[String],
    ) -> io::Result<Self> {
        check_backup_destination(destination)?;
        for sha256 in live_hashes {
            blob_prefix(sha256)?;
        }
        let (source, prefixes) = match AttachmentStore::open(source, false)? {
            Some(store) => {
                let inventory = store.inventory()?;
                if let Some(entry) = inventory.unsafe_entries.first() {
                    return Err(io::Error::new(
                        ErrorKind::InvalidData,
                        format!("unexpected source attachment store entry: {entry}"),
                    ));
                }
                (store.blobs, inventory.prefixes)
            }
            None => (None, Vec::new()),
        };
        let stored_hashes = prefixes
            .iter()
            .flat_map(|(_, hashes)| hashes.iter())
            .collect::<HashSet<_>>();
        for sha256 in live_hashes {
            if !stored_hashes.contains(sha256) {
                return Err(io::Error::new(
                    ErrorKind::NotFound,
                    format!("attachment blob {sha256} is missing from the source attachment store"),
                ));
            }
        }

        // Check the existing destination before SQLite writes the database backup.
        if let Some(store) = AttachmentStore::open(destination, false)? {
            let inventory = store.inventory()?;
            if let Some(entry) = inventory.unsafe_entries.first() {
                return Err(io::Error::new(
                    ErrorKind::InvalidData,
                    format!("unexpected destination attachment store entry: {entry}"),
                ));
            }
        }

        Ok(Self {
            source,
            destination_workspace: destination.to_path_buf(),
            prefixes,
        })
    }

    pub(super) fn copy(self) -> io::Result<()> {
        let Some(source) = self.source else {
            return Ok(());
        };
        if self.prefixes.iter().all(|(_, hashes)| hashes.is_empty()) {
            return Ok(());
        }
        let destination_store =
            require_present(AttachmentStore::open(&self.destination_workspace, true)?)?;
        let destination_blobs = require_present(destination_store.blobs)?;
        for (prefix, hashes) in self.prefixes {
            if hashes.is_empty() {
                continue;
            }
            let source_directory = require_present(open_directory(&source, &prefix, false)?)?;
            let destination_directory =
                require_present(open_directory(&destination_blobs, &prefix, true)?)?;
            for sha256 in hashes {
                let mut file = open_regular_file(&source_directory, &sha256)?;
                let directory = destination_directory.try_clone()?;
                let mut staged = StagedFile::write(directory, |output| {
                    copy_verified_blob(&mut file, output, &sha256)
                })?;
                staged.publish(&sha256)?;
            }
        }
        Ok(())
    }
}

fn copy_verified_blob(input: &mut File, output: &mut File, sha256: &str) -> io::Result<()> {
    let mut hasher = Sha256::new();
    let mut buffer = [0; 64 * 1024];
    loop {
        let count = input.read(&mut buffer)?;
        if count == 0 {
            break;
        }
        hasher.update(&buffer[..count]);
        output.write_all(&buffer[..count])?;
    }
    if format!("{:x}", hasher.finalize()) != sha256 {
        return Err(io::Error::new(
            ErrorKind::InvalidData,
            format!("source attachment blob checksum mismatch: {sha256}"),
        ));
    }
    Ok(())
}

struct AttachmentStore {
    root: Dir,
    blobs: Option<Dir>,
}

#[derive(Default)]
struct BlobInventory {
    prefixes: Vec<(String, Vec<String>)>,
    unexpected: Vec<String>,
    unsafe_entries: Vec<String>,
}

impl AttachmentStore {
    fn open(workspace_path: &Path, create: bool) -> io::Result<Option<Self>> {
        let path = attachment_storage_root(workspace_path);
        let name = path.file_name().ok_or_else(|| invalid_entry(&path))?;
        let parent = match open_workspace_parent(workspace_path) {
            Ok(parent) => parent,
            Err(error) if !create && error.kind() == ErrorKind::NotFound => return Ok(None),
            Err(error) => return Err(error),
        };
        if create {
            require_local_directory(&parent)?;
        }
        let Some(root) = open_directory(&parent, name, create)? else {
            return Ok(None);
        };
        let blobs = open_directory(&root, "blobs", create)?;
        Ok(Some(Self { root, blobs }))
    }

    fn inventory(&self) -> io::Result<BlobInventory> {
        require_local_directory(&self.root)?;
        let mut inventory = BlobInventory::default();
        for entry in self.root.entries()? {
            let name = entry?.file_name();
            if name != "blobs" {
                inventory
                    .unexpected
                    .push(name.to_string_lossy().into_owned());
            }
        }
        let Some(blobs) = &self.blobs else {
            return Ok(inventory);
        };
        for entry in blobs.entries()? {
            let name = entry?.file_name();
            let prefix = name.to_string_lossy();
            if prefix.len() != 2 || !prefix.bytes().all(|byte| byte.is_ascii_hexdigit()) {
                inventory.unexpected.push(format!("blobs/{prefix}"));
                continue;
            }
            let directory = match open_directory(blobs, name.as_os_str(), false) {
                Ok(Some(directory)) => directory,
                Ok(None) => continue,
                Err(error) if error.kind() == ErrorKind::InvalidData => {
                    inventory.unsafe_entries.push(format!("blobs/{prefix}"));
                    continue;
                }
                Err(error) => return Err(error),
            };
            let mut hashes = Vec::new();
            for entry in directory.entries()? {
                let name = entry?.file_name();
                let sha256 = name.to_string_lossy();
                if blob_prefix(&sha256).ok() != Some(prefix.as_ref()) {
                    // This includes unfinished staging/rollback files. Preserve them in place
                    // while keeping them outside the managed blob inventory.
                    inventory
                        .unexpected
                        .push(format!("blobs/{prefix}/{sha256}"));
                    continue;
                }
                match open_regular_file(&directory, &sha256) {
                    Ok(_) => hashes.push(sha256.into_owned()),
                    Err(error) if error.kind() == ErrorKind::NotFound => {}
                    Err(error) if error.kind() == ErrorKind::InvalidData => {
                        inventory
                            .unsafe_entries
                            .push(format!("blobs/{prefix}/{sha256}"));
                    }
                    Err(error) => return Err(error),
                }
            }
            inventory.prefixes.push((prefix.into_owned(), hashes));
        }
        Ok(inventory)
    }
}

fn open_workspace_parent(workspace_path: &Path) -> io::Result<Dir> {
    let path = attachment_storage_root(workspace_path);
    let parent = path
        .parent()
        .filter(|parent| !parent.as_os_str().is_empty())
        .unwrap_or_else(|| Path::new("."));
    // The chosen workspace parent can include platform aliases such as /var on macOS.
    // Inside that parent the managed store never follows links.
    Dir::open_ambient_dir(parent, ambient_authority())
}

fn check_backup_destination(path: &Path) -> io::Result<()> {
    #[cfg(windows)]
    {
        let absolute = std::path::absolute(path)?;
        for parent in absolute.ancestors().skip(1) {
            match Dir::open_ambient_dir(parent, ambient_authority()) {
                Ok(directory) => return require_local_directory(&directory),
                Err(error) if error.kind() == ErrorKind::NotFound => {}
                Err(error) => return Err(error),
            }
        }
        return Err(io::Error::new(
            ErrorKind::NotFound,
            "backup destination has no accessible parent",
        ));
    }
    #[cfg(not(windows))]
    {
        let _ = path;
        Ok(())
    }
}

fn require_local_directory(directory: &Dir) -> io::Result<()> {
    #[cfg(windows)]
    {
        use std::path::{Component, Prefix};

        // cap-std's Windows mutation backend reconstructs a path from the open
        // directory handle. Its current extended-prefix handling loses the UNC root.
        let path = winx::file::get_file_path(&directory.try_clone()?.into_std_file())?;
        if !matches!(
            path.components().next(),
            Some(Component::Prefix(prefix))
                if matches!(prefix.kind(), Prefix::Disk(_) | Prefix::VerbatimDisk(_))
        ) {
            return Err(io::Error::new(
                ErrorKind::Unsupported,
                "attachment store enumeration and writes require a Windows drive path",
            ));
        }
    }
    #[cfg(not(windows))]
    let _ = directory;
    Ok(())
}

fn blob_prefix(sha256: &str) -> io::Result<&str> {
    ensure_valid_sha256_hex(sha256)
        .map_err(|error| io::Error::new(ErrorKind::InvalidData, error.to_string()))?;
    Ok(&sha256[..2])
}

fn open_blob_directory_for_write(workspace_path: &Path, sha256: &str) -> io::Result<Dir> {
    let prefix = blob_prefix(sha256)?;
    let store = require_present(AttachmentStore::open(workspace_path, true)?)?;
    let blobs = require_present(store.blobs)?;
    require_present(open_directory(&blobs, prefix, true)?)
}

fn open_directory(parent: &Dir, name: impl AsRef<Path>, create: bool) -> io::Result<Option<Dir>> {
    let name = name.as_ref();
    match parent.symlink_metadata(name) {
        Ok(metadata) if !metadata.is_dir() || is_link(&metadata) => {
            return Err(invalid_entry(name))
        }
        Ok(_) => {}
        Err(error) if error.kind() == ErrorKind::NotFound => {
            if !create {
                return Ok(None);
            }
            match parent.create_dir(name) {
                Ok(()) => {}
                Err(error) if error.kind() == ErrorKind::AlreadyExists => {}
                Err(error) => return Err(error),
            }
        }
        Err(error) => return Err(error),
    }
    let directory = parent.open_dir_nofollow(name)?;
    if is_link(&directory.dir_metadata()?) {
        return Err(invalid_entry(name));
    }
    Ok(Some(directory))
}

fn regular_file_metadata(directory: &Dir, name: impl AsRef<Path>) -> io::Result<Option<Metadata>> {
    let name = name.as_ref();
    match directory.symlink_metadata(name) {
        Ok(metadata) if metadata.is_file() && !is_link(&metadata) => Ok(Some(metadata)),
        Ok(_) => Err(invalid_entry(name)),
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(None),
        Err(error) => Err(error),
    }
}

fn open_regular_file(directory: &Dir, name: &str) -> io::Result<File> {
    require_present(regular_file_metadata(directory, name)?)?;
    let mut options = OpenOptions::new();
    options.read(true).follow(FollowSymlinks::No).nonblock(true);
    let file = directory.open_with(name, &options)?;
    let metadata = file.metadata()?;
    if !metadata.is_file() || is_link(&metadata) || metadata.nlink() != 1 {
        return Err(invalid_entry(name));
    }
    Ok(file)
}

fn is_link(metadata: &Metadata) -> bool {
    #[cfg(windows)]
    {
        use cap_fs_ext::OsMetadataExt;

        const FILE_ATTRIBUTE_REPARSE_POINT: u32 = 0x400;
        if metadata.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT != 0 {
            return true;
        }
    }
    metadata.file_type().is_symlink()
}

fn require_present<T>(value: Option<T>) -> io::Result<T> {
    value.ok_or_else(|| {
        io::Error::new(
            ErrorKind::NotFound,
            "attachment blob missing from local store",
        )
    })
}

fn invalid_entry(name: impl AsRef<Path>) -> io::Error {
    io::Error::new(
        ErrorKind::InvalidData,
        format!("unsafe attachment store entry: {}", name.as_ref().display()),
    )
}

fn remove_empty_dir(parent: &Dir, name: &str) -> io::Result<()> {
    // Drop the open directory handle before removal on Windows.
    match open_directory(parent, name, false) {
        Ok(Some(_)) => {}
        Ok(None) => return Ok(()),
        Err(error) if error.kind() == ErrorKind::InvalidData => return Ok(()),
        Err(error) => return Err(error),
    }
    match parent.remove_dir(name) {
        Ok(()) => Ok(()),
        Err(error)
            if matches!(
                error.kind(),
                ErrorKind::NotFound | ErrorKind::DirectoryNotEmpty
            ) =>
        {
            Ok(())
        }
        Err(error) => Err(error),
    }
}

struct StagedFile {
    directory: Dir,
    name: String,
    identity: (u64, u64),
    published: bool,
}

impl StagedFile {
    fn write(directory: Dir, write: impl FnOnce(&mut File) -> io::Result<()>) -> io::Result<Self> {
        let name = format!(".attachment-{}.stage", Uuid::new_v4());
        let mut options = OpenOptions::new();
        options
            .write(true)
            .create_new(true)
            .follow(FollowSymlinks::No);
        #[cfg(unix)]
        {
            use cap_fs_ext::OpenOptionsExt;
            options.mode(0o600);
        }
        let mut file = directory.open_with(&name, &options)?;
        let metadata = file.metadata()?;
        let identity = (metadata.dev(), metadata.ino());
        let staged = Self {
            directory,
            name,
            identity,
            published: false,
        };
        let result = write(&mut file);
        drop(file);
        result?;
        Ok(staged)
    }

    fn publish(&mut self, sha256: &str) -> io::Result<()> {
        regular_file_metadata(&self.directory, sha256)?;
        if !matches_file(&self.directory, &self.name, self.identity) {
            return Err(invalid_entry(&self.name));
        }
        self.directory.rename(&self.name, &self.directory, sha256)?;
        self.published = true;
        Ok(())
    }
}

impl Drop for StagedFile {
    fn drop(&mut self) {
        if !self.published && matches_file(&self.directory, &self.name, self.identity) {
            let _ = self.directory.remove_file(&self.name);
        }
    }
}

struct AttachmentBlobPublicationEntry {
    sha256: String,
    staged: StagedFile,
    saved_file: Option<(String, (u64, u64))>,
}

#[derive(Default)]
pub(super) struct AttachmentBlobPublication {
    entries: Vec<AttachmentBlobPublicationEntry>,
    committed: bool,
}

impl AttachmentBlobPublication {
    pub(super) fn stage(
        &mut self,
        workspace_path: &Path,
        sha256: &str,
        bytes: &[u8],
    ) -> Result<(), AppError> {
        self.stage_with_writer(workspace_path, sha256, bytes, |file, bytes| {
            file.write_all(bytes)
        })
    }

    pub(super) fn stage_with_writer(
        &mut self,
        workspace_path: &Path,
        sha256: &str,
        bytes: &[u8],
        write_staged: impl FnOnce(&mut File, &[u8]) -> io::Result<()>,
    ) -> Result<(), AppError> {
        if sha256_hex(bytes) != sha256 {
            return Err(AppError::InvalidInput(format!(
                "attachment checksum mismatch while staging: {sha256}"
            )));
        }
        if self.entries.iter().any(|entry| entry.sha256 == sha256) {
            return Ok(());
        }
        let directory = open_blob_directory_for_write(workspace_path, sha256)?;
        regular_file_metadata(&directory, sha256)?;
        let staged = StagedFile::write(directory, |file| write_staged(file, bytes))?;
        self.entries.push(AttachmentBlobPublicationEntry {
            sha256: sha256.to_owned(),
            staged,
            saved_file: None,
        });
        Ok(())
    }

    pub(super) fn finalize(&mut self) -> Result<(), AppError> {
        for entry in &mut self.entries {
            let directory = &entry.staged.directory;
            match open_regular_file(directory, &entry.sha256) {
                Ok(original) => {
                    let metadata = original.metadata()?;
                    let identity = (metadata.dev(), metadata.ino());
                    drop(original);
                    let backup_name = format!(".attachment-{}.backup", Uuid::new_v4());
                    directory.rename(&entry.sha256, directory, &backup_name)?;
                    entry.saved_file = Some((backup_name, identity));
                }
                Err(error) if error.kind() == ErrorKind::NotFound => {}
                Err(error) => return Err(error.into()),
            }
            entry.staged.publish(&entry.sha256)?;
        }
        Ok(())
    }

    pub(super) fn commit(&mut self) {
        self.committed = true;
        for entry in &mut self.entries {
            if let Some((backup_name, identity)) = &entry.saved_file {
                if matches_file(&entry.staged.directory, backup_name, *identity) {
                    let _ = entry.staged.directory.remove_file(backup_name);
                }
            }
        }
    }
}

impl Drop for AttachmentBlobPublication {
    fn drop(&mut self) {
        if self.committed {
            return;
        }
        for entry in self.entries.iter().rev() {
            let directory = &entry.staged.directory;
            if entry.staged.published
                && matches_file(directory, &entry.sha256, entry.staged.identity)
            {
                let _ = directory.remove_file(&entry.sha256);
            }
            if let Some((backup_name, identity)) = &entry.saved_file {
                if matches_file(directory, backup_name, *identity)
                    && matches!(regular_file_metadata(directory, &entry.sha256), Ok(None))
                {
                    let _ = directory.rename(backup_name, directory, &entry.sha256);
                }
            }
        }
    }
}

fn matches_file(directory: &Dir, name: &str, identity: (u64, u64)) -> bool {
    open_regular_file(directory, name)
        .and_then(|file| file.metadata())
        .is_ok_and(|metadata| (metadata.dev(), metadata.ino()) == identity)
}

#[cfg(test)]
impl AttachmentBlobPublication {
    pub(super) fn is_empty(&self) -> bool {
        self.entries.is_empty()
    }
}

#[derive(Debug)]
pub(crate) struct ExternalAttachmentCopy {
    _directory: TempDir,
    path: PathBuf,
}

impl ExternalAttachmentCopy {
    pub(super) fn create(
        sha256: &str,
        display_name: Option<&str>,
        mut input: impl Read,
    ) -> Result<Self, AppError> {
        ensure_valid_sha256_hex(sha256)?;
        let basename = display_name.map_or_else(
            || sha256.to_owned(),
            |name| format!("{sha256}-{}", sanitize_attachment_file_name(name)),
        );
        let mut builder = tempfile::Builder::new();
        builder.prefix("900project-attachment-");
        let mut options = std::fs::OpenOptions::new();
        options.write(true).create_new(true);
        #[cfg(unix)]
        {
            use std::os::unix::fs::{OpenOptionsExt, PermissionsExt};

            builder.permissions(std::fs::Permissions::from_mode(0o700));
            options.mode(0o600);
        }
        let directory = builder.tempdir()?;
        let path = directory.path().join(basename);
        let mut file = options.open(&path)?;
        io::copy(&mut input, &mut file)?;
        Ok(Self {
            _directory: directory,
            path,
        })
    }

    pub(crate) fn path(&self) -> &Path {
        &self.path
    }
}

#[cfg(test)]
mod tests {
    use std::fs;

    use super::*;

    #[cfg(unix)]
    #[test]
    fn rejects_dangling_links_at_every_managed_attachment_path_level() {
        use std::os::unix::fs::symlink;

        let bytes = b"ordinary attachment";
        let sha256 = sha256_hex(bytes);
        for level in 0..4 {
            let temporary = TempDir::new().expect("create test directory");
            let workspace = temporary.path().join("workspace.sqlite");
            let other_workspace = temporary.path().join("backup.sqlite");
            let root = attachment_storage_root(&workspace);
            let blob = attachment_blob_path(&root, &sha256).expect("valid blob path");
            let component = blob.ancestors().nth(3 - level).expect("managed level");
            fs::create_dir_all(component.parent().expect("component parent"))
                .expect("create directories above the fixture");
            symlink(temporary.path().join("missing"), component).expect("install dangling link");

            assert_eq!(
                open_attachment_blob(&workspace, &sha256)
                    .expect_err("reject an unexpected link")
                    .kind(),
                ErrorKind::InvalidData
            );
            assert!(write_attachment_blob(&workspace, &sha256, bytes).is_err());
            assert!(AttachmentBackup::prepare(&workspace, &other_workspace, &[]).is_err());
            assert!(AttachmentBackup::prepare(&other_workspace, &workspace, &[]).is_err());
            assert_eq!(
                prune_attachment_store(&workspace, &HashSet::new()).expect("skip unexpected entry"),
                0
            );
            assert!(component
                .symlink_metadata()
                .expect("preserve link")
                .is_symlink());
        }
    }

    #[test]
    fn backup_preserves_valid_blobs_and_leaves_interrupted_stage_evidence_in_place() {
        let temporary = TempDir::new().expect("create test directory");
        let workspace = temporary.path().join("workspace.sqlite");
        let destination = temporary.path().join("backup.sqlite");
        let bytes = b"verified attachment";
        let sha256 = sha256_hex(bytes);
        write_attachment_blob(&workspace, &sha256, bytes).expect("write fixture");
        let root = attachment_storage_root(&workspace);
        let blob = attachment_blob_path(&root, &sha256).expect("valid blob path");
        let leftover = blob.with_file_name(".attachment-interrupted.backup");
        fs::write(&leftover, b"preserved evidence").expect("write interrupted fixture");

        AttachmentBackup::prepare(&workspace, &destination, &[sha256.clone()])
            .expect("plan canonical blob backup")
            .copy()
            .expect("copy canonical blob");
        assert_eq!(
            read_attachment_blob(&destination, &sha256).expect("read backup blob"),
            bytes
        );
        assert_eq!(
            prune_attachment_store(&workspace, &HashSet::from([sha256])).expect("retain live file"),
            0
        );
        assert_eq!(
            fs::read(leftover).expect("retain evidence"),
            b"preserved evidence"
        );
        assert_eq!(
            audit_attachment_store(&workspace)
                .expect("audit store")
                .1
                .len(),
            1
        );
    }

    #[cfg(unix)]
    #[test]
    fn external_attachment_copy_uses_owner_only_permissions_and_cleans_up_on_drop() {
        use std::os::unix::fs::PermissionsExt;

        let bytes = b"ordinary attachment";
        let copy =
            ExternalAttachmentCopy::create(&sha256_hex(bytes), Some("document.txt"), &bytes[..])
                .expect("create attachment copy");
        let path = copy.path().to_path_buf();
        let directory = path.parent().expect("copy parent");
        assert_eq!(
            path.extension().and_then(|extension| extension.to_str()),
            Some("txt")
        );
        assert_eq!(
            directory
                .metadata()
                .expect("directory")
                .permissions()
                .mode()
                & 0o077,
            0
        );
        assert_eq!(
            path.metadata().expect("file").permissions().mode() & 0o077,
            0
        );
        assert_eq!(fs::read(&path).expect("read copy"), bytes);
        drop(copy);
        assert!(!directory.exists());
    }
}
