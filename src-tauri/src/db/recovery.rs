use std::{
    collections::BTreeMap,
    fs,
    io::{self, ErrorKind, Read, Write},
    path::{Component, Path, PathBuf},
};

use cap_fs_ext::{FollowSymlinks, MetadataExt, OpenOptionsFollowExt};
use cap_std::{
    ambient_authority,
    fs::{Dir, DirBuilder, Metadata, OpenOptions},
};
use rusqlite::{config::DbConfig, Connection, OpenFlags};
use sha2::{Digest, Sha256};
use tempfile::Builder;
use uuid::Uuid;
use zeroize::Zeroizing;

use super::{
    app_lock::{constant_time_eq, hex_encode, verify_pin_against_stored},
    apply_pragmas,
    attachment_migration::MIGRATION_0007,
    attachment_store::{
        is_link, open_directory, open_regular_file, require_local_directory, sync_directory,
        AttachmentStore, EncryptedAttachmentStore,
    },
    open_connection, read_app_setting, run_migrations, unlock_encrypted_store,
    ENCRYPTED_WORKSPACE_SCHEMA_VERSION, LATEST_SCHEMA_VERSION, MIGRATION_0001, MIGRATION_0002,
    MIGRATION_0003, MIGRATION_0004, MIGRATION_0005,
};
use crate::{
    error::AppError,
    models::{BackupRecoveryRequest, BackupVerification},
    safe_output::{check_component, known_platform_alias},
};

const SOURCE: &str = "recovery_source";
const CREDENTIALS: &str = "recovery_credentials";
const PIN: &str = "recovery_pin";
const ATTACHMENTS: &str = "recovery_attachments";
const DATABASE: &str = "recovery_database";
const IN_USE: &str = "recovery_in_use";
const DESTINATION: &str = "recovery_destination";
const CHANGED: &str = "recovery_changed";
const IO: &str = "recovery_io";
const STAGED_DB: &str = "workspace.sqlite3";
const STAGED_ATTACHMENTS: &str = "workspace.sqlite3.attachments";
const BACKUP_COLLISION: &str = "destination already exists; choose a new file";
const V010_SCHEMA_VERSION: i64 = 5;
const SQLITE_HEADER: &[u8] = b"SQLite format 3\0";

fn failure(code: &str) -> AppError {
    AppError::InvalidInput(code.into())
}

pub(super) fn write_backup(
    path: &Path,
    fill_stage: impl FnOnce(&Path) -> Result<(), AppError>,
) -> Result<usize, AppError> {
    crate::safe_output::check_new_destination(path)?;
    let path = std::path::absolute(path)?;
    let location =
        WorkspaceLocation::open_with_parents(&path, "reserved workspace destination", true)?;
    check_vacant_location(&location, BACKUP_COLLISION)?;

    let output = OutputStage::create(&location.parent, "backup")?;
    let directory = output.directory();
    let database = create_staged_database(directory)?;
    let path = location.path.with_file_name(&output.name).join(STAGED_DB);
    location.recheck_parent("reserved workspace destination")?;
    fill_stage(&path)?;
    database.sync_all()?;
    let bytes = database.metadata()?.len() as usize;
    drop(database);
    sync_directory(directory)?;

    check_vacant_location(&location, BACKUP_COLLISION)?;
    publish_new_workspace(directory, &location).map_err(|error| match error {
        PublishError::Collision => failure(BACKUP_COLLISION),
        PublishError::Io(error) | PublishError::Sync(error) => error.into(),
    })?;
    Ok(bytes)
}

pub(crate) fn recover_backup(
    request: BackupRecoveryRequest,
    restore: Option<(&Path, &str)>,
    active: Option<&Path>,
) -> Result<BackupVerification, AppError> {
    let passphrase = request.passphrase.map(Zeroizing::new);
    let passphrase = passphrase.as_deref().map(String::as_str);
    let pin = request.pin.map(Zeroizing::new);
    let pin = pin.as_deref().map(String::as_str);
    let source = WorkspaceLocation::open(Path::new(&request.backup_path), SOURCE)?;
    if let Some(active) = active {
        if super::paths_refer_to_same_location(active, &source.path).map_err(|_| failure(SOURCE))? {
            return Err(failure(IN_USE));
        }
    }
    reject_sidecars(&source, IN_USE)?;
    let destination = restore
        .map(|(path, _)| WorkspaceLocation::open(path, DESTINATION))
        .transpose()?;
    if let Some(destination) = &destination {
        check_destination(&source, destination)?;
    }

    let staging = Builder::new()
        .prefix("900project-recovery-")
        .tempdir()
        .map_err(|_| failure(IO))?;
    let staging_directory =
        Dir::open_ambient_dir(staging.path(), ambient_authority()).map_err(|_| failure(IO))?;
    let staged_db = staging.path().join(STAGED_DB);
    // SQLite only opens the isolated copy. Even a read-only WAL connection can
    // create sidecars alongside its database when the directory is writable.
    let snapshot = snapshot_database(&source, &staged_db, request.encrypted)?;
    let connection = read_snapshot(&staged_db, request.encrypted, passphrase)?;
    let version = verify_database(&connection, request.encrypted)?;
    verify_pin(&connection, pin)?;
    let mut store = read_encrypted_store(&connection, version)?;
    let (project_count, task_count) = workspace_counts(&connection)?;
    let (attachment_count, attachment_bytes, expected_sizes) = attachment_inventory(&connection)?;
    drop(connection);

    let mut digest = Sha256::new();
    digest.update(b"900project backup recovery v1\0");
    digest.update(snapshot.digest);
    AttachmentStore::new(&source.path, store.as_ref())
        .snapshot_for_recovery(
            &source.parent,
            destination
                .as_ref()
                .map(|_| (&staging_directory, STAGED_ATTACHMENTS)),
            &expected_sizes,
            &mut digest,
        )
        .map_err(|_| failure(ATTACHMENTS))?;
    snapshot.recheck(&source)?;
    let fingerprint = hex_encode(&digest.finalize());

    if let (Some((_, expected)), Some(destination)) = (restore, destination) {
        if !constant_time_eq(fingerprint.as_bytes(), expected.as_bytes()) {
            return Err(failure(CHANGED));
        }
        if version < LATEST_SCHEMA_VERSION || request.encrypted && version == LATEST_SCHEMA_VERSION
        {
            store = upgrade_legacy_snapshot(&staged_db, request.encrypted, passphrase)?;
        }
        let output = prepare_output(&destination, &staging_directory, &staged_db, store.as_ref())?;
        snapshot.recheck(&source)?;
        check_destination(&source, &destination)?;
        publish_output(output.directory(), &destination)?;
    }

    Ok(BackupVerification {
        project_count,
        task_count,
        attachment_count,
        attachment_bytes,
        encrypted: request.encrypted,
        fingerprint,
    })
}

struct WorkspaceLocation {
    path: PathBuf,
    parent: Dir,
    parent_ids: Vec<(u64, u64)>,
    name: String,
    store_name: String,
}

impl WorkspaceLocation {
    fn open(path: &Path, code: &str) -> Result<Self, AppError> {
        Self::open_with_parents(path, code, false)
    }

    fn open_with_parents(path: &Path, code: &str, create_parents: bool) -> Result<Self, AppError> {
        let path = known_platform_alias(path);
        if !path.is_absolute()
            || path
                .components()
                .any(|component| component == Component::ParentDir)
        {
            return Err(failure(code));
        }
        let name = path
            .file_name()
            .and_then(|name| name.to_str())
            .ok_or_else(|| failure(code))?;
        check_component(name.as_ref()).map_err(|_| failure(code))?;
        let lower_name = name.to_lowercase();
        if ["-wal", "-shm", "-journal", ".attachments"]
            .iter()
            .any(|suffix| lower_name.ends_with(suffix))
        {
            return Err(failure(code));
        }
        let parent_path = path.parent().ok_or_else(|| failure(code))?;
        if parent_path.components().any(|component| {
            matches!(component, Component::Normal(name) if name.to_string_lossy().to_lowercase().ends_with(".attachments"))
        }) {
            return Err(failure(code));
        }
        let (parent, parent_ids) =
            open_parents(parent_path, create_parents).map_err(|_| failure(code))?;
        Ok(Self {
            name: name.to_owned(),
            store_name: format!("{name}.attachments"),
            path,
            parent,
            parent_ids,
        })
    }

    fn recheck_parent(&self, code: &str) -> Result<(), AppError> {
        let (_, parents) = open_parents(self.path.parent().ok_or_else(|| failure(code))?, false)
            .map_err(|_| failure(code))?;
        if self.parent_ids == parents {
            Ok(())
        } else {
            Err(failure(code))
        }
    }

    fn sidecars(&self) -> impl Iterator<Item = String> + '_ {
        ["-wal", "-shm", "-journal"]
            .into_iter()
            .map(|suffix| format!("{}{suffix}", self.name))
    }
}

fn open_parents(path: &Path, create: bool) -> io::Result<(Dir, Vec<(u64, u64)>)> {
    let invalid = || io::Error::new(ErrorKind::InvalidInput, "invalid recovery path");
    let mut components = path.components();
    let mut root = PathBuf::new();
    #[cfg(windows)]
    {
        use std::path::Prefix;
        match components.next() {
            Some(Component::Prefix(prefix))
                if matches!(prefix.kind(), Prefix::Disk(_) | Prefix::VerbatimDisk(_)) =>
            {
                root.push(prefix.as_os_str());
            }
            _ => return Err(invalid()),
        }
    }
    match components.next() {
        Some(Component::RootDir) => root.push(std::path::MAIN_SEPARATOR_STR),
        _ => return Err(invalid()),
    }
    let mut dir = Dir::open_ambient_dir(root, ambient_authority())?;
    let mut parents = vec![identity(&dir.dir_metadata()?)];
    for component in components {
        let Component::Normal(name) = component else {
            return Err(invalid());
        };
        check_component(name)?;
        dir = open_directory(&dir, name, create)?
            .ok_or_else(|| io::Error::from(ErrorKind::NotFound))?;
        parents.push(identity(&dir.dir_metadata()?));
    }
    require_local_directory(&dir)?;
    Ok((dir, parents))
}

fn identity(metadata: &Metadata) -> (u64, u64) {
    (metadata.dev(), metadata.ino())
}

fn ensure_absent(directory: &Dir, name: &str, code: &str) -> Result<(), AppError> {
    match directory.symlink_metadata(name) {
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(()),
        _ => Err(failure(code)),
    }
}

fn reject_sidecars(location: &WorkspaceLocation, code: &str) -> Result<(), AppError> {
    for sidecar in location.sidecars() {
        ensure_absent(&location.parent, &sidecar, code)?;
    }
    Ok(())
}

fn check_vacant_location(location: &WorkspaceLocation, code: &str) -> Result<(), AppError> {
    location.recheck_parent(code)?;
    ensure_absent(&location.parent, &location.name, code)?;
    ensure_absent(&location.parent, &location.store_name, code)?;
    reject_sidecars(location, code)
}

fn check_destination(
    source: &WorkspaceLocation,
    destination: &WorkspaceLocation,
) -> Result<(), AppError> {
    check_vacant_location(destination, DESTINATION)?;

    let source_store = open_directory(&source.parent, &source.store_name, false)
        .map_err(|_| failure(ATTACHMENTS))?;
    if let Some(store) = source_store {
        let id = identity(&store.dir_metadata().map_err(|_| failure(ATTACHMENTS))?);
        if destination.parent_ids.contains(&id) {
            return Err(failure(DESTINATION));
        }
    }
    if source.parent_ids.last() == destination.parent_ids.last() {
        let source_names = source
            .sidecars()
            .chain([source.name.clone(), source.store_name.clone()]);
        let destination_names = destination
            .sidecars()
            .chain([destination.name.clone(), destination.store_name.clone()])
            .map(|name| name.to_lowercase())
            .collect::<Vec<_>>();
        if source_names
            .into_iter()
            .any(|name| destination_names.contains(&name.to_lowercase()))
        {
            return Err(failure(DESTINATION));
        }
    }
    Ok(())
}

struct DatabaseSnapshot {
    metadata: Metadata,
    digest: [u8; 32],
}

impl DatabaseSnapshot {
    fn recheck(&self, source: &WorkspaceLocation) -> Result<(), AppError> {
        source.recheck_parent(CHANGED)?;
        reject_sidecars(source, IN_USE)?;
        let current = source
            .parent
            .symlink_metadata(&source.name)
            .map_err(|_| failure(CHANGED))?;
        if !current.is_file()
            || is_link(&current)
            || current.nlink() != 1
            || identity(&current) != identity(&self.metadata)
            || current.len() != self.metadata.len()
            || current.modified().map_err(|_| failure(IO))?
                != self.metadata.modified().map_err(|_| failure(IO))?
        {
            return Err(failure(CHANGED));
        }
        Ok(())
    }
}

fn snapshot_database(
    source: &WorkspaceLocation,
    staged: &Path,
    encrypted: bool,
) -> Result<DatabaseSnapshot, AppError> {
    let mut input = open_regular_file(&source.parent, &source.name).map_err(|_| failure(SOURCE))?;
    let metadata = input.metadata().map_err(|_| failure(IO))?;
    if metadata.len() < 512 {
        return Err(failure(DATABASE));
    }
    let mut header = [0; 16];
    input.read_exact(&mut header).map_err(|_| failure(IO))?;
    let is_plain = header == SQLITE_HEADER;
    if encrypted == is_plain {
        return Err(failure(CREDENTIALS));
    }
    let mut digest = Sha256::new();
    let mut output = fs::File::create_new(staged).map_err(|_| failure(IO))?;
    output.write_all(&header).map_err(|_| failure(IO))?;
    digest.update(header);
    let mut buffer = [0; 64 * 1024];
    loop {
        let count = input.read(&mut buffer).map_err(|_| failure(IO))?;
        if count == 0 {
            break;
        }
        output
            .write_all(&buffer[..count])
            .map_err(|_| failure(IO))?;
        digest.update(&buffer[..count]);
    }
    let snapshot = DatabaseSnapshot {
        metadata,
        digest: digest.finalize().into(),
    };
    snapshot.recheck(source)?;
    Ok(snapshot)
}

fn read_snapshot(
    path: &Path,
    encrypted: bool,
    passphrase: Option<&str>,
) -> Result<Connection, AppError> {
    let connection = Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_ONLY)
        .map_err(|_| failure(DATABASE))?;
    if encrypted {
        let key = passphrase
            .filter(|value| !value.is_empty())
            .ok_or_else(|| failure(CREDENTIALS))?;
        connection
            .key(None::<&str>, key, false)
            .map_err(|_| failure(CREDENTIALS))?;
    }
    connection
        .set_db_config(DbConfig::SQLITE_DBCONFIG_TRUSTED_SCHEMA, false)
        .map_err(|_| failure(DATABASE))?;
    connection
        .pragma_update(None, "query_only", true)
        .map_err(|_| failure(DATABASE))?;
    connection
        .query_row("SELECT count(*) FROM sqlite_schema", [], |row| {
            row.get::<_, i64>(0)
        })
        .map_err(|error| {
            if encrypted && error.sqlite_error_code() == Some(rusqlite::ErrorCode::NotADatabase) {
                failure(CREDENTIALS)
            } else {
                failure(DATABASE)
            }
        })?;
    Ok(connection)
}

fn verify_database(connection: &Connection, encrypted: bool) -> Result<i64, AppError> {
    let version = connection
        .pragma_query_value(None, "user_version", |row| row.get::<_, i64>(0))
        .map_err(|_| failure(DATABASE))?;
    if !matches!(version, V010_SCHEMA_VERSION | LATEST_SCHEMA_VERSION)
        && !(encrypted && version == ENCRYPTED_WORKSPACE_SCHEMA_VERSION)
    {
        return Err(failure(DATABASE));
    }
    let reference = reference_schema(version).map_err(|_| failure(DATABASE))?;
    if schema_catalog(connection).map_err(|_| failure(DATABASE))? != reference {
        return Err(failure(DATABASE));
    }
    let integrity = connection
        .query_row("PRAGMA integrity_check(1)", [], |row| {
            row.get::<_, String>(0)
        })
        .map_err(|_| failure(DATABASE))?;
    let mut foreign_keys = connection
        .prepare("PRAGMA foreign_key_check")
        .map_err(|_| failure(DATABASE))?;
    if integrity != "ok" || foreign_keys.exists([]).map_err(|_| failure(DATABASE))? {
        return Err(failure(DATABASE));
    }
    Ok(version)
}

type SchemaCatalog = Vec<(String, String, String, Option<String>)>;

fn reference_schema(version: i64) -> Result<SchemaCatalog, AppError> {
    let mut reference = Connection::open_in_memory()?;
    if version == V010_SCHEMA_VERSION {
        for migration in [
            MIGRATION_0001,
            MIGRATION_0002,
            MIGRATION_0003,
            MIGRATION_0004,
            MIGRATION_0005,
        ] {
            reference.execute_batch(migration)?;
        }
    } else {
        run_migrations(&mut reference)?;
    }
    if version == ENCRYPTED_WORKSPACE_SCHEMA_VERSION {
        reference.execute_batch(MIGRATION_0007)?;
    }
    Ok(schema_catalog(&reference)?)
}

fn schema_catalog(connection: &Connection) -> rusqlite::Result<SchemaCatalog> {
    let mut query = connection
        .prepare("SELECT type, name, tbl_name, sql FROM sqlite_schema ORDER BY type, name")?;
    let rows = query.query_map([], |row| {
        Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?))
    })?;
    rows.collect()
}

fn verify_pin(connection: &Connection, pin: Option<&str>) -> Result<(), AppError> {
    let enabled =
        read_app_setting(connection, "app_lock.enabled").map_err(|_| failure(DATABASE))?;
    if enabled.as_deref() == Some("true") {
        let hash = read_app_setting(connection, "app_lock.pin_hash")
            .map_err(|_| failure(DATABASE))?
            .ok_or_else(|| failure(PIN))?;
        let pin = pin.ok_or_else(|| failure(PIN))?;
        verify_pin_against_stored(&hash, pin).ok_or_else(|| failure(PIN))?;
    }
    Ok(())
}

fn read_encrypted_store(
    connection: &Connection,
    version: i64,
) -> Result<Option<EncryptedAttachmentStore>, AppError> {
    if version != ENCRYPTED_WORKSPACE_SCHEMA_VERSION {
        return Ok(None);
    }
    let (id, key) = connection
        .query_row(
            "SELECT id, key FROM encrypted_attachment_store
         WHERE singleton = 1 AND active = 1
         AND NOT EXISTS (SELECT 1 FROM encrypted_attachment_migration)",
            [],
            |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    Zeroizing::new(row.get::<_, [u8; 32]>(1)?),
                ))
            },
        )
        .map_err(|_| failure(DATABASE))?;
    let id = Uuid::try_parse(&id).map_err(|_| failure(DATABASE))?;
    Ok(Some(EncryptedAttachmentStore::new(id, key)))
}

fn workspace_counts(connection: &Connection) -> Result<(usize, usize), AppError> {
    let (projects, tasks) = connection
        .query_row(
            "SELECT (SELECT COUNT(*) FROM projects WHERE deleted_at IS NULL),
                (SELECT COUNT(*) FROM tasks WHERE deleted_at IS NULL
                 AND project_id IN (SELECT id FROM projects WHERE deleted_at IS NULL))",
            [],
            |row| Ok((row.get::<_, i64>(0)?, row.get::<_, i64>(1)?)),
        )
        .map_err(|_| failure(DATABASE))?;
    Ok((
        usize::try_from(projects).map_err(|_| failure(DATABASE))?,
        usize::try_from(tasks).map_err(|_| failure(DATABASE))?,
    ))
}

type AttachmentInventory = (usize, u64, BTreeMap<String, u64>);

fn attachment_inventory(connection: &Connection) -> Result<AttachmentInventory, AppError> {
    let mut query = connection
        .prepare("SELECT sha256, byte_size FROM attachments WHERE deleted_at IS NULL")
        .map_err(|_| failure(DATABASE))?;
    let mut rows = query.query([]).map_err(|_| failure(DATABASE))?;
    let mut sizes = BTreeMap::new();
    let mut count = 0;
    let mut bytes = 0_u64;
    while let Some(row) = rows.next().map_err(|_| failure(DATABASE))? {
        let hash = row.get::<_, String>(0).map_err(|_| failure(DATABASE))?;
        let size = row.get::<_, i64>(1).map_err(|_| failure(ATTACHMENTS))?;
        let size = u64::try_from(size).map_err(|_| failure(ATTACHMENTS))?;
        if sizes
            .insert(hash, size)
            .is_some_and(|previous| previous != size)
        {
            return Err(failure(ATTACHMENTS));
        }
        count += 1;
        bytes = bytes
            .checked_add(size)
            .ok_or_else(|| failure(ATTACHMENTS))?;
    }
    Ok((count, bytes, sizes))
}

fn upgrade_legacy_snapshot(
    path: &Path,
    encrypted: bool,
    passphrase: Option<&str>,
) -> Result<Option<EncryptedAttachmentStore>, AppError> {
    let mut connection =
        open_connection(path, encrypted, passphrase, false).map_err(|_| failure(DATABASE))?;
    apply_pragmas(&connection).map_err(|_| failure(DATABASE))?;
    run_migrations(&mut connection).map_err(|_| failure(DATABASE))?;
    let store = encrypted
        .then(|| unlock_encrypted_store(path, &mut connection, true))
        .transpose()
        .map_err(|_| failure(ATTACHMENTS))?;
    let busy: i64 = connection
        .query_row("PRAGMA wal_checkpoint(TRUNCATE)", [], |row| row.get(0))
        .map_err(|_| failure(DATABASE))?;
    if busy != 0 {
        return Err(failure(IO));
    }
    connection.close().map_err(|_| failure(DATABASE))?;
    Ok(store)
}

fn prepare_output(
    destination: &WorkspaceLocation,
    staging: &Dir,
    staged_db: &Path,
    store: Option<&EncryptedAttachmentStore>,
) -> Result<OutputStage, AppError> {
    destination.recheck_parent(DESTINATION)?;
    let output = OutputStage::create(&destination.parent, "restore").map_err(|_| failure(IO))?;
    let dir = output.directory();
    let mut source = open_regular_file(staging, STAGED_DB).map_err(|_| failure(IO))?;
    let mut target = create_staged_database(dir).map_err(|_| failure(IO))?;
    io::copy(&mut source, &mut target)
        .and_then(|_| target.sync_all())
        .map_err(|_| failure(IO))?;
    drop(target);

    // Stage on the destination volume through its opened directory handle.
    if open_directory(staging, STAGED_ATTACHMENTS, false)
        .map_err(|_| failure(IO))?
        .is_some()
    {
        create_private_directory(dir, STAGED_ATTACHMENTS).map_err(|_| failure(IO))?;
    }
    AttachmentStore::new(staged_db, store)
        .snapshot_for_recovery(
            staging,
            Some((dir, STAGED_ATTACHMENTS)),
            &BTreeMap::new(),
            &mut Sha256::new(),
        )
        .map_err(|_| failure(IO))?;
    sync_directory(dir).map_err(|_| failure(IO))?;
    Ok(output)
}

fn create_staged_database(directory: &Dir) -> io::Result<cap_std::fs::File> {
    let mut options = OpenOptions::new();
    options
        .write(true)
        .create_new(true)
        .follow(FollowSymlinks::No);
    #[cfg(unix)]
    {
        use cap_std::fs::OpenOptionsExt;
        options.mode(0o600);
    }
    directory.open_with(STAGED_DB, &options)
}

fn create_private_directory(parent: &Dir, name: &str) -> io::Result<()> {
    let mut builder = DirBuilder::new();
    #[cfg(unix)]
    {
        use cap_std::fs::DirBuilderExt;
        builder.mode(0o700);
    }
    #[cfg(windows)]
    builder.recursive(false);
    parent.create_dir_with(name, &builder)
}

struct OutputStage {
    directory: Option<Dir>,
    name: String,
}

impl OutputStage {
    fn create(parent: &Dir, operation: &str) -> io::Result<Self> {
        let name = format!(".900project-{operation}-{}", Uuid::new_v4());
        create_private_directory(parent, &name)?;
        let dir = open_directory(parent, &name, false)?
            .ok_or_else(|| io::Error::from(ErrorKind::NotFound))?;
        Ok(Self {
            directory: Some(dir),
            name,
        })
    }

    fn directory(&self) -> &Dir {
        self.directory
            .as_ref()
            .expect("workspace staging remains open during publication")
    }
}

impl Drop for OutputStage {
    fn drop(&mut self) {
        if let Some(directory) = self.directory.take() {
            let _ = directory.remove_open_dir_all();
        }
    }
}

fn publish_output(from: &Dir, destination: &WorkspaceLocation) -> Result<(), AppError> {
    publish_new_workspace(from, destination).map_err(|error| {
        failure(match error {
            PublishError::Collision => DESTINATION,
            PublishError::Io(_) => IO,
            PublishError::Sync(_) => "recovery_sync",
        })
    })
}

enum PublishError {
    Collision,
    Io(io::Error),
    Sync(io::Error),
}

fn publish_new_workspace(from: &Dir, destination: &WorkspaceLocation) -> Result<(), PublishError> {
    let attachment_root =
        open_directory(from, STAGED_ATTACHMENTS, false).map_err(PublishError::Io)?;
    let attachment_id = attachment_root
        .as_ref()
        .map(|root| root.dir_metadata().map(|metadata| identity(&metadata)))
        .transpose()
        .map_err(PublishError::Io)?;
    drop(attachment_root);
    if attachment_id.is_some() {
        rename_new(
            from,
            STAGED_ATTACHMENTS,
            &destination.parent,
            &destination.store_name,
        )
        .map_err(publication_error)?;
    }
    // Publish the usable workspace only after its complete attachment store.
    let publish_db = || {
        // Flush the attachment rename before the database can become visible.
        sync_directory(&destination.parent).map_err(PublishError::Io)?;
        reject_sidecars(destination, DESTINATION).map_err(|_| PublishError::Collision)?;
        match attachment_id {
            Some(id) => {
                let metadata = destination
                    .parent
                    .symlink_metadata(&destination.store_name)
                    .map_err(|_| PublishError::Collision)?;
                if !metadata.is_dir() || is_link(&metadata) || identity(&metadata) != id {
                    return Err(PublishError::Collision);
                }
            }
            None => ensure_absent(&destination.parent, &destination.store_name, DESTINATION)
                .map_err(|_| PublishError::Collision)?,
        }
        rename_new(from, STAGED_DB, &destination.parent, &destination.name)
            .map_err(publication_error)
    };
    if let Err(error) = publish_db() {
        if let Some(id) = attachment_id {
            // Return only our own newly published directory to staging.
            if destination
                .parent
                .symlink_metadata(&destination.store_name)
                .is_ok_and(|metadata| !is_link(&metadata) && identity(&metadata) == id)
            {
                let _ = rename_new(
                    &destination.parent,
                    &destination.store_name,
                    from,
                    STAGED_ATTACHMENTS,
                );
            }
        }
        return Err(error);
    }
    // At this commit point the complete copy is already visible. A sync error
    // leaves it in place because another process may already be using it.
    sync_directory(&destination.parent).map_err(PublishError::Sync)?;
    Ok(())
}

fn publication_error(error: io::Error) -> PublishError {
    if error.kind() == ErrorKind::AlreadyExists {
        PublishError::Collision
    } else {
        PublishError::Io(error)
    }
}

#[cfg(unix)]
fn rename_new(from: &Dir, source: &str, to: &Dir, destination: &str) -> io::Result<()> {
    use std::{
        ffi::{c_char, c_int, c_uint, CString},
        os::fd::AsRawFd,
    };
    unsafe extern "C" {
        #[cfg_attr(target_os = "macos", link_name = "renameatx_np")]
        #[cfg_attr(target_os = "linux", link_name = "renameat2")]
        fn rename_exclusive(
            from: c_int,
            source: *const c_char,
            to: c_int,
            destination: *const c_char,
            flags: c_uint,
        ) -> c_int;
    }
    #[cfg(target_os = "macos")]
    const NO_REPLACE: c_uint = 0x4; // RENAME_EXCL
    #[cfg(target_os = "linux")]
    const NO_REPLACE: c_uint = 1; // RENAME_NOREPLACE
    let source = CString::new(source)?;
    let destination = CString::new(destination)?;
    // SAFETY: both descriptors and the NUL-terminated paths live through the call.
    let result = unsafe {
        rename_exclusive(
            from.as_raw_fd(),
            source.as_ptr(),
            to.as_raw_fd(),
            destination.as_ptr(),
            NO_REPLACE,
        )
    };
    if result == 0 {
        Ok(())
    } else {
        Err(io::Error::last_os_error())
    }
}

#[cfg(windows)]
fn rename_new(from: &Dir, source: &str, to: &Dir, destination: &str) -> io::Result<()> {
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::Storage::FileSystem::{MoveFileExW, MOVEFILE_WRITE_THROUGH};
    let path = |directory: &Dir, name: &str| -> io::Result<Vec<u16>> {
        let parent = winx::file::get_file_path(&directory.try_clone()?.into_std_file())?;
        Ok(parent
            .join(name)
            .as_os_str()
            .encode_wide()
            .chain([0])
            .collect())
    };
    let source = path(from, source)?;
    let destination = path(to, destination)?;
    // SAFETY: both paths are NUL-terminated and live through the call.
    let moved = unsafe {
        MoveFileExW(
            source.as_ptr(),
            destination.as_ptr(),
            MOVEFILE_WRITE_THROUGH,
        )
    };
    if moved == 0 {
        Err(io::Error::last_os_error())
    } else {
        Ok(())
    }
}

#[cfg(test)]
mod tests;
