use std::{
    collections::{BTreeMap, HashSet},
    io::{self, ErrorKind, Read, Write},
    path::{Path, PathBuf},
};

use cap_fs_ext::{DirExt, FollowSymlinks, MetadataExt, OpenOptionsFollowExt, OpenOptionsSyncExt};
use cap_std::{
    ambient_authority,
    fs::{Dir, File, Metadata, OpenOptions},
};
use sha2::{Digest, Sha256};
use uuid::Uuid;

use super::{
    attachment_crypto::{self, AttachmentKey},
    attachments::{ensure_valid_sha256_hex, read_preview_prefix, sha256_hex},
};
use crate::error::AppError;

pub(super) fn attachment_storage_root(workspace_path: &Path) -> PathBuf {
    let mut root = workspace_path.as_os_str().to_os_string();
    root.push(".attachments");
    root.into()
}

#[cfg(test)]
pub(super) fn attachment_blob_path(root: &Path, sha256: &str) -> Result<PathBuf, AppError> {
    blob_path(root, "blobs", sha256)
}

#[cfg(test)]
pub(super) fn open_attachment_blob(workspace_path: &Path, sha256: &str) -> io::Result<File> {
    AttachmentStore::new(workspace_path, None).open_blob(sha256)
}

#[cfg(test)]
pub(super) fn read_attachment_blob(workspace_path: &Path, sha256: &str) -> io::Result<Vec<u8>> {
    AttachmentStore::new(workspace_path, None).read(sha256)
}

#[cfg(test)]
pub(super) fn write_attachment_blob(
    workspace_path: &Path,
    sha256: &str,
    bytes: &[u8],
) -> Result<(), AppError> {
    AttachmentStore::new(workspace_path, None).write(sha256, bytes)
}

fn blob_path(root: &Path, directory: &str, sha256: &str) -> Result<PathBuf, AppError> {
    ensure_valid_sha256_hex(sha256)?;
    Ok(root.join(directory).join(&sha256[..2]).join(sha256))
}

pub(super) struct EncryptedAttachmentStore {
    directory: String,
    key: AttachmentKey,
}

impl EncryptedAttachmentStore {
    pub(super) fn new(id: Uuid, key: AttachmentKey) -> Self {
        Self {
            directory: format!("encrypted-blobs-{id}"),
            key,
        }
    }

    pub(super) fn same_generation(&self, other: &Self) -> bool {
        self.directory == other.directory
    }
}

#[derive(Clone, Copy)]
pub(super) struct AttachmentStore<'a> {
    workspace_path: &'a Path,
    encrypted: Option<&'a EncryptedAttachmentStore>,
}

impl<'a> AttachmentStore<'a> {
    pub(super) fn new(
        workspace_path: &'a Path,
        encrypted: Option<&'a EncryptedAttachmentStore>,
    ) -> Self {
        Self {
            workspace_path,
            encrypted,
        }
    }

    fn directory_name(self) -> &'a str {
        self.encrypted.map_or("blobs", |store| &store.directory)
    }

    pub(super) fn path(self, sha256: &str) -> Result<PathBuf, AppError> {
        blob_path(
            &attachment_storage_root(self.workspace_path),
            self.directory_name(),
            sha256,
        )
    }

    pub(super) fn open_blob(self, sha256: &str) -> io::Result<File> {
        let prefix = blob_prefix(sha256)?;
        let store = require_present(self.open_directory(false)?)?;
        let blobs = require_present(store.blobs)?;
        let directory = require_present(open_directory(&blobs, prefix, false)?)?;
        open_regular_file(&directory, sha256)
    }

    fn open_directory(self, create: bool) -> io::Result<Option<StoreDirectory<'a>>> {
        StoreDirectory::open(self.workspace_path, self.directory_name(), create)
    }

    fn open_prefix_for_write(self, sha256: &str) -> io::Result<Dir> {
        let prefix = blob_prefix(sha256)?;
        let store = require_present(self.open_directory(true)?)?;
        let blobs = require_present(store.blobs)?;
        let directory = require_present(open_directory(&blobs, prefix, true)?)?;
        if self.encrypted.is_some() {
            sync_directory(&blobs)?;
        }
        Ok(directory)
    }

    pub(super) fn read(self, sha256: &str) -> io::Result<Vec<u8>> {
        let mut bytes = Vec::new();
        self.copy_contents(sha256, &mut bytes)?;
        Ok(bytes)
    }

    pub(super) fn preview_prefix(self, sha256: &str, limit: usize) -> Result<Vec<u8>, AppError> {
        let mut input = self.open_blob(sha256)?;
        let Some(store) = self.encrypted else {
            return read_preview_prefix(&mut input, limit);
        };
        let mut prefix = PreviewPrefix {
            bytes: Vec::new(),
            limit,
        };
        attachment_crypto::decrypt(&store.key, sha256, input, &mut prefix)?;
        Ok(prefix.bytes)
    }

    pub(super) fn copy_contents(self, sha256: &str, mut output: impl Write) -> io::Result<()> {
        let mut input = self.open_blob(sha256)?;
        match self.encrypted {
            Some(store) => attachment_crypto::decrypt(&store.key, sha256, input, output),
            None => io::copy(&mut input, &mut output).map(|_| ()),
        }
    }

    pub(super) fn verify(self, sha256: &str) -> io::Result<()> {
        self.verify_file(sha256, self.open_blob(sha256)?)
    }

    pub(super) fn verify_file(self, sha256: &str, mut input: File) -> io::Result<()> {
        self.verify_stream(sha256, &mut input, &mut io::sink())
    }

    fn verify_stream(
        self,
        sha256: &str,
        input: &mut impl Read,
        output: &mut impl Write,
    ) -> io::Result<()> {
        match self.encrypted {
            Some(store) => attachment_crypto::decrypt(&store.key, sha256, input, output),
            None => copy_verified_blob(input, output, sha256),
        }
    }

    pub(super) fn snapshot_for_recovery(
        self,
        parent: &Dir,
        stage: Option<(&Dir, &str)>,
        expected_sizes: &BTreeMap<String, u64>,
        fingerprint: &mut Sha256,
    ) -> io::Result<()> {
        let name = attachment_storage_root(self.workspace_path);
        let name = name.file_name().ok_or_else(|| invalid_entry(&name))?;
        let mut verified = 0;
        if let Some(store) = StoreDirectory::open_in(parent, name, self.directory_name(), false)? {
            let mut inventory = store.inventory()?;
            inventory.check_safe("backup")?;
            if !inventory.unfinished.is_empty() {
                return Err(invalid_entry(name));
            }
            for entry in &inventory.unexpected {
                if !matches!(
                    entry.rsplit('/').next(),
                    Some(".DS_Store" | "Thumbs.db" | "desktop.ini")
                ) {
                    return Err(invalid_entry(entry));
                }
                // Desktop file managers add these to paths they browse. Read
                // no contents and never copy them to the restored workspace.
                open_regular_file(&store.root, entry)?;
            }
            let destination = stage
                .map(|(parent, name)| {
                    let store = require_present(StoreDirectory::open_in(
                        parent,
                        name.as_ref(),
                        self.directory_name(),
                        true,
                    )?)?;
                    sync_directory(parent)?;
                    sync_directory(&store.root)?;
                    Ok::<_, io::Error>(store)
                })
                .transpose()?;
            inventory
                .prefixes
                .sort_unstable_by(|left, right| left.0.cmp(&right.0));
            for (prefix, mut hashes) in inventory.prefixes {
                let blobs = require_present(store.blobs.as_ref())?;
                let directory = require_present(open_directory(blobs, &prefix, false)?)?;
                let staged_prefix = destination
                    .as_ref()
                    .map(|destination| {
                        let blobs = require_present(destination.blobs.as_ref())?;
                        let dir = require_present(open_directory(blobs, &prefix, true)?)?;
                        sync_directory(blobs)?;
                        Ok::<_, io::Error>(dir)
                    })
                    .transpose()?;
                hashes.sort_unstable();
                for sha256 in hashes {
                    let mut input = open_regular_file(&directory, &sha256)?;
                    let expected = expected_sizes.get(&sha256).copied();
                    let mut digest = Sha256::new();
                    let mut counted = BlobByteCount::default();
                    if let Some(destination) = &staged_prefix {
                        let mut staged =
                            StagedFile::write(destination.try_clone()?, true, |target| {
                                let mut read = RecoveryBlobReader {
                                    input: &mut input,
                                    digest: &mut digest,
                                    copy: target,
                                };
                                self.verify_stream(&sha256, &mut read, &mut counted)
                            })?;
                        staged.publish(&sha256)?;
                    } else {
                        let mut read = RecoveryBlobReader {
                            input: &mut input,
                            digest: &mut digest,
                            copy: &mut io::sink(),
                        };
                        self.verify_stream(&sha256, &mut read, &mut counted)?;
                    }
                    if let Some(expected) = expected {
                        if counted.0 != expected {
                            return Err(invalid_entry(&sha256));
                        }
                        verified += 1;
                    }
                    fingerprint.update(sha256.as_bytes());
                    fingerprint.update(digest.finalize());
                }
            }
        }
        if verified != expected_sizes.len() {
            return Err(io::Error::new(ErrorKind::NotFound, "attachment is missing"));
        }
        Ok(())
    }

    pub(super) fn contains_verified_blob(self, sha256: &str) -> io::Result<bool> {
        match self.open_blob(sha256) {
            Ok(existing) => match self.verify_file(sha256, existing) {
                Ok(()) => Ok(true),
                Err(error) if error.kind() == ErrorKind::InvalidData => Ok(false),
                Err(error) => Err(error),
            },
            Err(error) if error.kind() == ErrorKind::NotFound => Ok(false),
            Err(error) => Err(error),
        }
    }

    pub(super) fn write(self, sha256: &str, bytes: &[u8]) -> Result<(), AppError> {
        let directory = self.open_prefix_for_write(sha256)?;
        match open_regular_file(&directory, sha256) {
            Ok(existing) => match self.verify_file(sha256, existing) {
                Ok(()) => return Ok(()),
                Err(error) if error.kind() == ErrorKind::InvalidData => {}
                Err(error) => return Err(error.into()),
            },
            Err(error) if error.kind() == ErrorKind::NotFound => {}
            Err(error) => return Err(error.into()),
        }
        let mut staged = self.stage(directory, sha256, bytes)?;
        staged.publish(sha256)?;
        Ok(())
    }

    pub(super) fn migrate_blob(
        self,
        legacy: Self,
        sha256: &str,
        after_staging: impl FnOnce() -> io::Result<()>,
    ) -> io::Result<()> {
        let directory = self.open_prefix_for_write(sha256)?;
        match open_regular_file(&directory, sha256) {
            Ok(existing) => match self.verify_file(sha256, existing) {
                Ok(()) => return sync_directory(&directory),
                Err(error) if error.kind() == ErrorKind::InvalidData => {}
                Err(error) => return Err(error),
            },
            Err(error) if error.kind() == ErrorKind::NotFound => {}
            Err(error) => return Err(error),
        }
        let original = legacy.open_blob(sha256)?;
        let mut staged = self.stage(directory, sha256, original)?;
        if let Err(error) = after_staging() {
            // An interruption before publication leaves the encrypted stage on disk.
            staged.keep_unpublished = true;
            return Err(error);
        }
        staged.publish(sha256)
    }

    pub(super) fn remove_interrupted_stages(self) -> io::Result<()> {
        let Some(store) = self.open_directory(false)? else {
            return Ok(());
        };
        let inventory = store.inventory()?;
        inventory.check_safe("migration")?;
        if let Some(blobs) = store.blobs {
            remove_blobs(&blobs, inventory.unfinished, || Ok(()))?;
        }
        Ok(())
    }

    fn stage(self, directory: Dir, sha256: &str, mut input: impl Read) -> io::Result<StagedFile> {
        let staged = StagedFile::write(directory, self.encrypted.is_some(), |file| {
            match self.encrypted {
                Some(store) => attachment_crypto::encrypt(&store.key, sha256, input, file),
                None => io::copy(&mut input, file).map(|_| ()),
            }
        })?;
        if self.encrypted.is_some() {
            self.verify_file(sha256, open_regular_file(&staged.directory, &staged.name)?)?;
        }
        Ok(staged)
    }
}

struct PreviewPrefix {
    bytes: Vec<u8>,
    limit: usize,
}

impl Write for PreviewPrefix {
    fn write(&mut self, input: &[u8]) -> io::Result<usize> {
        let size = input.len().min(self.limit - self.bytes.len());
        self.bytes.extend_from_slice(&input[..size]);
        Ok(input.len())
    }

    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}

pub(super) fn prune_attachment_store(
    store: AttachmentStore<'_>,
    live_hashes: &HashSet<String>,
    only_hashes: Option<&HashSet<String>>,
) -> io::Result<usize> {
    let store = match store.open_directory(false) {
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
            let canonical_hash = sha256.to_ascii_lowercase();
            if live_hashes.contains(&canonical_hash)
                || only_hashes.is_some_and(|hashes| !hashes.contains(&canonical_hash))
            {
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
    remove_empty_dir(&store.root, store.name)?;
    Ok(removed)
}

pub(super) fn audit_attachment_store(
    store: AttachmentStore<'_>,
) -> io::Result<(Vec<String>, Vec<String>)> {
    match store.open_directory(false) {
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
                    .chain(
                        inventory
                            .unfinished
                            .into_iter()
                            .map(|(prefix, name)| format!("{}/{prefix}/{name}", store.name)),
                    )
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

pub(super) struct AttachmentBackup<'a> {
    source: AttachmentStore<'a>,
    source_blobs: Option<Dir>,
    destination: AttachmentStore<'a>,
    prefixes: Vec<(String, Vec<String>)>,
}

impl<'a> AttachmentBackup<'a> {
    pub(super) fn prepare(
        source: AttachmentStore<'a>,
        destination_workspace: &'a Path,
        live_hashes: &[String],
    ) -> io::Result<Self> {
        check_backup_destination(destination_workspace)?;
        let destination = AttachmentStore::new(destination_workspace, source.encrypted);
        for sha256 in live_hashes {
            blob_prefix(sha256)?;
        }
        let (source_blobs, prefixes) = match source.open_directory(false)? {
            Some(store) => {
                let inventory = store.inventory()?;
                inventory.check_safe("source")?;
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
        if let Some(store) = destination.open_directory(false)? {
            let inventory = store.inventory()?;
            inventory.check_safe("destination")?;
            if source.encrypted.is_some()
                && inventory.unexpected.iter().any(|entry| {
                    entry
                        .strip_prefix("encrypted-blobs-")
                        .is_some_and(|id| Uuid::try_parse(id).is_ok())
                })
            {
                return Err(io::Error::other(
                    "the destination contains a different encrypted attachment store; choose a new backup path",
                ));
            }
        }

        if source.encrypted.is_some()
            && StoreDirectory::open(destination_workspace, "blobs", false)?
                .is_some_and(|store| store.blobs.is_some())
        {
            return Err(io::Error::other(
                "the destination has a legacy attachment store; choose a new backup path",
            ));
        }

        Ok(Self {
            source,
            source_blobs,
            destination,
            prefixes,
        })
    }

    pub(super) fn copy(self) -> io::Result<()> {
        for (prefix, hashes) in self
            .prefixes
            .into_iter()
            .filter(|(_, hashes)| !hashes.is_empty())
        {
            let source_blobs = require_present(self.source_blobs.as_ref())?;
            let source_directory = require_present(open_directory(source_blobs, &prefix, false)?)?;
            let destination = require_present(self.destination.open_directory(true)?)?;
            let destination_blobs = require_present(destination.blobs.as_ref())?;
            let destination_directory =
                require_present(open_directory(destination_blobs, &prefix, true)?)?;
            sync_directory(&destination.root)?;
            sync_directory(destination_blobs)?;
            for sha256 in hashes {
                let mut file = open_regular_file(&source_directory, &sha256)?;
                let encrypted = self.source.encrypted.is_some();
                let mut staged =
                    StagedFile::write(destination_directory.try_clone()?, true, |output| {
                        if encrypted {
                            io::copy(&mut file, output).map(|_| ())
                        } else {
                            copy_verified_blob(&mut file, output, &sha256)
                        }
                    })?;
                if encrypted {
                    self.source.verify_file(
                        &sha256,
                        open_regular_file(&staged.directory, &staged.name)?,
                    )?;
                }
                staged.publish(&sha256)?;
            }
        }
        Ok(())
    }
}

fn copy_verified_blob(
    input: &mut impl Read,
    output: &mut impl Write,
    sha256: &str,
) -> io::Result<()> {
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

struct RecoveryBlobReader<'a, W> {
    input: &'a mut File,
    digest: &'a mut Sha256,
    copy: &'a mut W,
}

impl<W: Write> Read for RecoveryBlobReader<'_, W> {
    fn read(&mut self, buffer: &mut [u8]) -> io::Result<usize> {
        let count = self.input.read(buffer)?;
        self.digest.update(&buffer[..count]);
        self.copy.write_all(&buffer[..count])?;
        Ok(count)
    }
}

#[derive(Default)]
struct BlobByteCount(u64);

impl Write for BlobByteCount {
    fn write(&mut self, buffer: &[u8]) -> io::Result<usize> {
        self.0 = self
            .0
            .checked_add(buffer.len() as u64)
            .ok_or_else(|| io::Error::new(ErrorKind::InvalidData, "attachment length overflow"))?;
        Ok(buffer.len())
    }

    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}

struct StoreDirectory<'a> {
    root: Dir,
    name: &'a str,
    blobs: Option<Dir>,
}

#[derive(Default)]
struct BlobInventory {
    prefixes: Vec<(String, Vec<String>)>,
    unfinished: Vec<(String, String)>,
    unexpected: Vec<String>,
    unsafe_entries: Vec<String>,
}

impl BlobInventory {
    fn check_safe(&self, label: &str) -> io::Result<()> {
        if let Some(entry) = self.unsafe_entries.first() {
            return Err(io::Error::new(
                ErrorKind::InvalidData,
                format!("unsafe {label} attachment store entry: {entry}"),
            ));
        }
        Ok(())
    }
}

impl<'a> StoreDirectory<'a> {
    fn open(workspace_path: &Path, directory: &'a str, create: bool) -> io::Result<Option<Self>> {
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
        Self::open_in(&parent, name, directory, create)
    }

    fn open_in(
        parent: &Dir,
        name: &std::ffi::OsStr,
        directory: &'a str,
        create: bool,
    ) -> io::Result<Option<Self>> {
        let Some(root) = open_directory(parent, name, create)? else {
            return Ok(None);
        };
        let blobs = open_directory(&root, directory, create)?;
        if create && directory != "blobs" {
            sync_directory(parent)?;
            sync_directory(&root)?;
        }
        Ok(Some(Self {
            root,
            name: directory,
            blobs,
        }))
    }

    fn inventory(&self) -> io::Result<BlobInventory> {
        require_local_directory(&self.root)?;
        let mut inventory = BlobInventory::default();
        for entry in self.root.entries()? {
            let name = entry?.file_name();
            if name != self.name {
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
                inventory.unexpected.push(format!("{}/{prefix}", self.name));
                continue;
            }
            let directory = match open_directory(blobs, name.as_os_str(), false) {
                Ok(Some(directory)) => directory,
                Ok(None) => continue,
                Err(error) if error.kind() == ErrorKind::InvalidData => {
                    inventory
                        .unsafe_entries
                        .push(format!("{}/{prefix}", self.name));
                    continue;
                }
                Err(error) => return Err(error),
            };
            let mut hashes = Vec::new();
            for entry in directory.entries()? {
                let name = entry?.file_name();
                let sha256 = name.to_string_lossy();
                let is_blob = blob_prefix(&sha256).ok() == Some(prefix.as_ref());
                let is_unfinished = is_staging_name(&sha256);
                if !is_blob && !is_unfinished {
                    inventory
                        .unexpected
                        .push(format!("{}/{prefix}/{sha256}", self.name));
                    continue;
                }
                match open_regular_file(&directory, &sha256) {
                    Ok(_) if is_blob => hashes.push(sha256.into_owned()),
                    Ok(_) => inventory
                        .unfinished
                        .push((prefix.to_string(), sha256.into_owned())),
                    Err(error) if error.kind() == ErrorKind::NotFound => {}
                    Err(error) if error.kind() == ErrorKind::InvalidData => {
                        inventory
                            .unsafe_entries
                            .push(format!("{}/{prefix}/{sha256}", self.name));
                    }
                    Err(error) => return Err(error),
                }
            }
            inventory.prefixes.push((prefix.into_owned(), hashes));
        }
        Ok(inventory)
    }
}

fn is_staging_name(name: &str) -> bool {
    name.strip_prefix(".attachment-")
        .and_then(|name| {
            name.strip_suffix(".stage")
                .or_else(|| name.strip_suffix(".backup"))
        })
        .is_some_and(|id| Uuid::try_parse(id).is_ok_and(|uuid| uuid.to_string() == id))
}

fn legacy_inventory(
    workspace_path: &Path,
) -> io::Result<Option<(StoreDirectory<'_>, BlobInventory)>> {
    let Some(store) = StoreDirectory::open(workspace_path, "blobs", false)? else {
        return Ok(None);
    };
    if store.blobs.is_none() {
        return Ok(None);
    }
    let inventory = store.inventory()?;
    inventory.check_safe("legacy")?;
    // Unknown files in the managed plaintext namespace require manual recovery.
    // Other namespaces may belong to a prior backup written at the same path.
    if let Some(entry) = inventory
        .unexpected
        .iter()
        .find(|entry| entry.starts_with("blobs/"))
    {
        return Err(io::Error::new(
            ErrorKind::InvalidData,
            format!("unexpected legacy attachment store entry: {entry}"),
        ));
    }
    if let Some((prefix, entry)) = inventory.unfinished.first() {
        return Err(io::Error::new(
            ErrorKind::InvalidData,
            format!("unresolved legacy attachment store entry: blobs/{prefix}/{entry}"),
        ));
    }
    Ok(Some((store, inventory)))
}

pub(super) fn legacy_hashes(workspace_path: &Path) -> io::Result<Vec<String>> {
    let Some((_, inventory)) = legacy_inventory(workspace_path)? else {
        return Ok(Vec::new());
    };
    Ok(inventory
        .prefixes
        .into_iter()
        .flat_map(|(_, hashes)| hashes)
        .collect())
}

pub(super) fn remove_legacy_attachments(
    replacement: AttachmentStore<'_>,
    after_removal: impl FnMut() -> io::Result<()>,
) -> io::Result<()> {
    if replacement.encrypted.is_none() {
        return Err(io::Error::other(
            "legacy cleanup requires an encrypted attachment store",
        ));
    }
    let workspace_path = replacement.workspace_path;
    let legacy = AttachmentStore::new(workspace_path, None);
    let Some((store, inventory)) = legacy_inventory(workspace_path)? else {
        return Ok(());
    };
    let Some(blobs) = store.blobs else {
        return Ok(());
    };
    let canonical = inventory.prefixes.iter().flat_map(|(prefix, hashes)| {
        hashes
            .iter()
            .map(|hash| (prefix.to_owned(), hash.to_owned()))
    });
    // Validate the complete inventory before removing any plaintext file.
    for (_, sha256) in canonical.clone() {
        legacy.verify(&sha256)?;
        replacement.verify(&sha256)?;
    }
    remove_blobs(&blobs, canonical, after_removal)?;
    for (prefix, _) in inventory.prefixes {
        remove_empty_dir(&blobs, &prefix)?;
    }
    drop(blobs);
    remove_empty_dir(&store.root, "blobs")?;
    if open_directory(&store.root, "blobs", false)?.is_some() {
        return Err(io::Error::other("legacy attachment cleanup is incomplete"));
    }
    sync_directory(&store.root)
}

fn remove_blobs(
    blobs: &Dir,
    files: impl IntoIterator<Item = (String, String)>,
    mut after_removal: impl FnMut() -> io::Result<()>,
) -> io::Result<()> {
    for (prefix, name) in files {
        let Some(directory) = open_directory(blobs, prefix, false)? else {
            continue;
        };
        match open_regular_file(&directory, &name) {
            Ok(file) => drop(file),
            Err(error) if error.kind() == ErrorKind::NotFound => continue,
            Err(error) => return Err(error),
        }
        match directory.remove_file(&name) {
            Ok(()) => after_removal()?,
            Err(error) if error.kind() == ErrorKind::NotFound => {}
            Err(error) => return Err(error),
        }
    }
    Ok(())
}

#[cfg(unix)]
pub(super) fn sync_directory(directory: &Dir) -> io::Result<()> {
    directory.open(".")?.sync_all()
}

#[cfg(windows)]
pub(super) fn sync_directory(_directory: &Dir) -> io::Result<()> {
    // Windows does not support fsync on directories. Durable publication uses
    // MoveFileExW with MOVEFILE_WRITE_THROUGH after syncing the staged file.
    Ok(())
}

#[cfg(unix)]
fn durable_rename(directory: &Dir, source: &str, target: &str) -> io::Result<()> {
    directory.rename(source, directory, target)
}

#[cfg(windows)]
fn durable_rename(directory: &Dir, source: &str, target: &str) -> io::Result<()> {
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::Storage::FileSystem::{
        MoveFileExW, MOVEFILE_REPLACE_EXISTING, MOVEFILE_WRITE_THROUGH,
    };

    // Names are generated locally or validated as hex. The paths are resolved
    // from the checked directory handle, as in cap-std's Windows rename.
    let directory = winx::file::get_file_path(&directory.try_clone()?.into_std_file())?;
    let path = |name: &str| -> Vec<u16> {
        directory
            .join(name)
            .as_os_str()
            .encode_wide()
            .chain([0])
            .collect()
    };
    let source = path(source);
    let target = path(target);
    // SAFETY: both paths are null-terminated and live for the duration of the call.
    let moved = unsafe {
        MoveFileExW(
            source.as_ptr(),
            target.as_ptr(),
            MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH,
        )
    };
    if moved == 0 {
        Err(io::Error::last_os_error())
    } else {
        Ok(())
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

pub(super) fn require_local_directory(directory: &Dir) -> io::Result<()> {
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

pub(super) fn open_directory(
    parent: &Dir,
    name: impl AsRef<Path>,
    create: bool,
) -> io::Result<Option<Dir>> {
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

pub(super) fn open_regular_file(directory: &Dir, name: &str) -> io::Result<File> {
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

pub(super) fn is_link(metadata: &Metadata) -> bool {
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
    durable: bool,
    keep_unpublished: bool,
}

impl StagedFile {
    fn write(
        directory: Dir,
        durable: bool,
        write: impl FnOnce(&mut File) -> io::Result<()>,
    ) -> io::Result<Self> {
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
            durable,
            keep_unpublished: false,
        };
        let result = write(&mut file).and_then(|()| if durable { file.sync_all() } else { Ok(()) });
        drop(file);
        result?;
        Ok(staged)
    }

    fn publish(&mut self, sha256: &str) -> io::Result<()> {
        regular_file_metadata(&self.directory, sha256)?;
        if !matches_file(&self.directory, &self.name, self.identity) {
            return Err(invalid_entry(&self.name));
        }
        if self.durable {
            durable_rename(&self.directory, &self.name, sha256)?;
        } else {
            self.directory.rename(&self.name, &self.directory, sha256)?;
        }
        self.published = true;
        if self.durable {
            sync_directory(&self.directory)?;
        }
        Ok(())
    }
}

impl Drop for StagedFile {
    fn drop(&mut self) {
        if !self.published
            && !self.keep_unpublished
            && matches_file(&self.directory, &self.name, self.identity)
        {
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
        store: AttachmentStore<'_>,
        sha256: &str,
        bytes: &[u8],
    ) -> Result<(), AppError> {
        self.stage_blob(store, sha256, bytes, |directory| {
            store.stage(directory, sha256, bytes)
        })
    }

    #[cfg(test)]
    pub(super) fn stage_with_writer(
        &mut self,
        workspace_path: &Path,
        sha256: &str,
        bytes: &[u8],
        write_staged: impl FnOnce(&mut File, &[u8]) -> io::Result<()>,
    ) -> Result<(), AppError> {
        self.stage_blob(
            AttachmentStore::new(workspace_path, None),
            sha256,
            bytes,
            |directory| StagedFile::write(directory, false, |file| write_staged(file, bytes)),
        )
    }

    fn stage_blob(
        &mut self,
        store: AttachmentStore<'_>,
        sha256: &str,
        bytes: &[u8],
        stage: impl FnOnce(Dir) -> io::Result<StagedFile>,
    ) -> Result<(), AppError> {
        if sha256_hex(bytes) != sha256 {
            return Err(AppError::InvalidInput(format!(
                "attachment checksum mismatch while staging: {sha256}"
            )));
        }
        if self.entries.iter().any(|entry| entry.sha256 == sha256) {
            return Ok(());
        }
        let directory = store.open_prefix_for_write(sha256)?;
        regular_file_metadata(&directory, sha256)?;
        let staged = stage(directory)?;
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

#[cfg(test)]
mod tests {
    use std::fs;

    use tempfile::TempDir;

    use super::*;
    use crate::{
        db::{read_bundle_archive, WorkspaceDatabase},
        models::{
            AttachmentCreateRequest, ExportProjectBundleRequest, ImportProjectBundleRequest,
            ProjectCreateRequest,
        },
    };

    #[test]
    fn encrypted_creation_preview_and_portable_import_use_verified_contents() {
        let temporary = TempDir::new().unwrap();
        let workspace = temporary.path().join("encrypted.sqlite");
        let passphrase = Uuid::new_v4().to_string();
        let source = WorkspaceDatabase::create(&workspace, true, Some(passphrase.clone())).unwrap();
        let project = source
            .create_project(
                ProjectCreateRequest {
                    name: "Encrypted attachment round trip".into(),
                    description: None,
                    template_id: None,
                    budget_amount: None,
                    budget_currency: None,
                },
                "test",
            )
            .unwrap();
        let original = temporary.path().join("synthetic.txt");
        let content = "Confined attachment fixture. ".repeat(20_000);
        fs::write(&original, &content).unwrap();
        let add = || {
            source
                .create_attachment(
                    AttachmentCreateRequest {
                        project_id: project.id.clone(),
                        task_id: None,
                        source_path: original.to_str().unwrap().into(),
                        file_name: None,
                    },
                    "test",
                )
                .unwrap()
        };
        let first = add();
        let raw = fs::read(&first.storage_path).unwrap();
        let second = add();
        assert_eq!(first.storage_path, second.storage_path);
        assert_eq!(fs::read(&second.storage_path).unwrap(), raw);
        assert!(raw.starts_with(b"900ATT01"));
        assert!(!raw
            .windows(64)
            .any(|window| window == &content.as_bytes()[..64]));
        assert!(
            !attachment_blob_path(&attachment_storage_root(&workspace), &first.sha256)
                .unwrap()
                .exists()
        );

        let preview = source.preview_attachment(&first.id).unwrap();
        assert!(preview.truncated);
        assert!(content.starts_with(preview.text_content.unwrap().trim_end_matches('…')));
        let external = source.materialize_attachment(&first.id).unwrap();
        let external_path = external.path().to_path_buf();
        assert_eq!(external_path.extension().unwrap(), "txt");
        assert_eq!(fs::read_to_string(&external_path).unwrap(), content);
        drop(external);
        assert!(!external_path.exists());

        let bundle_path = temporary.path().join("portable.900proj");
        source
            .export_project_bundle(ExportProjectBundleRequest {
                project_id: project.id.clone(),
                output_path: bundle_path.to_str().unwrap().into(),
            })
            .unwrap();
        let (manifest, _, blobs) = read_bundle_archive(bundle_path.to_str().unwrap()).unwrap();
        assert_eq!(manifest.schema_version, 6);
        assert_eq!(
            blobs[&format!("attachments/{}", first.sha256)],
            content.as_bytes()
        );
        for encrypted in [false, true] {
            let target_path = temporary.path().join(format!("target-{encrypted}.sqlite"));
            let target = WorkspaceDatabase::create(
                &target_path,
                encrypted,
                encrypted.then(|| passphrase.clone()),
            )
            .unwrap();
            target
                .import_project_bundle(
                    ImportProjectBundleRequest {
                        input_path: bundle_path.to_str().unwrap().into(),
                        resolutions: Vec::new(),
                    },
                    "test",
                )
                .unwrap();
            let imported = target.list_attachments(&project.id).unwrap();
            assert_eq!(imported.len(), 2);
            assert_eq!(imported[0].sha256, first.sha256);
            let copied = fs::read(&imported[0].storage_path).unwrap();
            assert_ne!(copied, raw);
            assert_eq!(copied.starts_with(b"900ATT01"), encrypted);
            assert_eq!(
                target.attachment_store().read(&first.sha256).unwrap(),
                content.as_bytes()
            );
        }

        let mut damaged = raw;
        *damaged.last_mut().unwrap() ^= 1;
        fs::write(&first.storage_path, damaged).unwrap();
        let error = source.preview_attachment(&first.id).unwrap_err();
        assert!(error.to_string().contains("authentication failed"));
        assert!(source.materialize_attachment(&first.id).is_err());
    }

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
            let store = AttachmentStore::new(&workspace, None);
            assert!(AttachmentBackup::prepare(store, &other_workspace, &[]).is_err());
            assert!(AttachmentBackup::prepare(
                AttachmentStore::new(&other_workspace, None),
                &workspace,
                &[]
            )
            .is_err());
            assert_eq!(
                prune_attachment_store(store, &HashSet::new(), None)
                    .expect("skip unexpected entry"),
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

        let store = AttachmentStore::new(&workspace, None);
        AttachmentBackup::prepare(store, &destination, std::slice::from_ref(&sha256))
            .expect("plan canonical blob backup")
            .copy()
            .expect("copy canonical blob");
        assert_eq!(
            read_attachment_blob(&destination, &sha256).expect("read backup blob"),
            bytes
        );
        assert_eq!(
            prune_attachment_store(store, &HashSet::from([sha256]), None)
                .expect("retain live file"),
            0
        );
        assert_eq!(
            fs::read(leftover).expect("retain evidence"),
            b"preserved evidence"
        );
        assert_eq!(
            audit_attachment_store(store).expect("audit store").1.len(),
            1
        );
    }
}
