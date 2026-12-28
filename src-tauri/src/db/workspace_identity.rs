use std::{
    ffi::OsString,
    fmt::Write as _,
    fs,
    io::{ErrorKind, Read, Seek, SeekFrom},
    path::{Path, PathBuf},
    time::SystemTime,
};

use rusqlite::{config::DbConfig, Connection, OpenFlags};

use super::{
    lock_database_exclusively, open_connection_with_flags, ENCRYPTED_WORKSPACE_SCHEMA_VERSION,
};
use crate::error::AppError;

#[cfg(test)]
mod tests;

const WAL: &str = "-wal";
const JOURNAL: &str = "-journal";
const SHM: &str = "-shm";

pub(super) fn verify_file(
    path: &Path,
    encrypted: bool,
    passphrase: Option<&str>,
) -> Result<PathBuf, AppError> {
    // A symlink named as a database can point to a workspace whose paired
    // attachment directory uses a different name. Require a real file here.
    FileStamp::read(path)?;
    let path = fs::canonicalize(path)?;
    let wal = companion(&path, WAL);
    let journal = companion(&path, JOURNAL);
    let shm = companion(&path, SHM);

    for _ in 0..3 {
        // The WAL index is transient and can be changed even by an SQLite
        // READONLY connection. Never probe the live index or its filesystem path.
        FileStamp::read(&shm)?;
        let before = source_stamp(&path, &wal, &journal)?;
        let result = if before[1..].iter().flatten().any(|stamp| stamp.bytes != 0) {
            verify_copy(
                &path,
                [(&wal, WAL, before[1]), (&journal, JOURNAL, before[2])],
                encrypted,
                passphrase,
            )
        } else {
            let connection = open_connection_with_flags(
                &immutable_uri(&path),
                encrypted,
                passphrase,
                OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_URI,
            );
            connection.and_then(|connection| verify_schema(&connection, encrypted))
        };

        if source_stamp(&path, &wal, &journal)? == before {
            return result.map(|()| path);
        }
    }

    Err(
        rusqlite::Error::SqliteFailure(rusqlite::ffi::Error::new(rusqlite::ffi::SQLITE_BUSY), None)
            .into(),
    )
}

fn verify_copy(
    path: &Path,
    companions: [(&Path, &str, Option<FileStamp>); 2],
    encrypted: bool,
    passphrase: Option<&str>,
) -> Result<(), AppError> {
    let scratch = tempfile::tempdir()?;
    let copy = scratch.path().join("probe.sqlite");
    fs::copy(path, &copy)?;
    let mut flags = OpenFlags::SQLITE_OPEN_READ_ONLY;
    for (source, suffix, stamp) in companions {
        if stamp.is_some_and(|stamp| stamp.bytes != 0) {
            let target = companion(&copy, suffix);
            fs::copy(source, &target)?;
            if suffix == JOURNAL && !may_reference_super_journal(&target)? {
                flags = OpenFlags::SQLITE_OPEN_READ_WRITE;
            }
        }
    }
    let connection = open_connection_with_flags(&copy, encrypted, passphrase, flags)?;
    verify_schema(&connection, encrypted)
}

fn may_reference_super_journal(path: &Path) -> Result<bool, AppError> {
    // A multi-database rollback journal can end with an external super-journal
    // path followed by SQLite's eight-byte journal magic. Keep such copies
    // read-only so the probe can never access that external recovery target.
    const JOURNAL_MAGIC: [u8; 8] = [0xd9, 0xd5, 0x05, 0xf9, 0x20, 0xa1, 0x63, 0xd7];
    let mut journal = fs::File::open(path)?;
    if journal.metadata()?.len() < 16 {
        return Ok(false);
    }
    journal.seek(SeekFrom::End(-8))?;
    let mut trailer = [0; 8];
    journal.read_exact(&mut trailer)?;
    Ok(trailer == JOURNAL_MAGIC)
}

pub(super) fn open_writer(
    path: &Path,
    encrypted: bool,
    passphrase: Option<&str>,
    exclusive: bool,
) -> Result<Connection, AppError> {
    let connection = open_connection_with_flags(
        path,
        encrypted,
        passphrase,
        OpenFlags::SQLITE_OPEN_READ_WRITE | OpenFlags::SQLITE_OPEN_NOFOLLOW,
    )?;
    connection.set_db_config(DbConfig::SQLITE_DBCONFIG_NO_CKPT_ON_CLOSE, true)?;
    if exclusive {
        lock_database_exclusively(
            &connection,
            "close other sessions before upgrading this encrypted workspace",
        )?;
    }
    // Recheck the file SQLite opened before enabling application writes.
    verify_schema(&connection, encrypted)?;
    connection.set_db_config(DbConfig::SQLITE_DBCONFIG_NO_CKPT_ON_CLOSE, false)?;
    Ok(connection)
}

fn companion(path: &Path, suffix: &str) -> PathBuf {
    let mut name = OsString::from(path.as_os_str());
    name.push(suffix);
    name.into()
}

fn immutable_uri(path: &Path) -> PathBuf {
    // SQLite decodes the percent escapes back into a native filename. Encoding
    // path bytes keeps characters in the user's filename out of URI parameters.
    let mut uri = String::from("file:");
    for &byte in path.as_os_str().as_encoded_bytes() {
        if byte.is_ascii_alphanumeric() || matches!(byte, b'/' | b'-' | b'.' | b'_') {
            uri.push(char::from(byte));
        } else {
            write!(uri, "%{byte:02X}").expect("writing to String cannot fail");
        }
    }
    uri.push_str("?immutable=1");
    uri.into()
}

#[derive(Clone, Copy, PartialEq, Eq)]
struct FileStamp {
    bytes: u64,
    modified: SystemTime,
}

impl FileStamp {
    fn read(path: &Path) -> Result<Option<Self>, AppError> {
        match fs::symlink_metadata(path) {
            Ok(metadata) if metadata.is_file() => Ok(Some(Self {
                bytes: metadata.len(),
                modified: metadata.modified()?,
            })),
            Ok(_) => Err(not_a_workspace()),
            Err(error) if error.kind() == ErrorKind::NotFound => Ok(None),
            Err(error) => Err(error.into()),
        }
    }
}

fn source_stamp(
    path: &Path,
    wal: &Path,
    journal: &Path,
) -> Result<[Option<FileStamp>; 3], AppError> {
    Ok([
        FileStamp::read(path)?,
        FileStamp::read(wal)?,
        FileStamp::read(journal)?,
    ])
}

fn not_a_workspace() -> AppError {
    AppError::InvalidInput("not a 900Project workspace".into())
}

fn verify_schema(connection: &Connection, encrypted: bool) -> Result<(), AppError> {
    let snapshot = connection.unchecked_transaction()?;
    let version = snapshot.pragma_query_value(None, "user_version", |row| row.get::<_, i64>(0))?;
    // The original workspace had no application_id. Check the original strict
    // tables and their distinctive columns, then require each claimed migration's
    // tables. The complete original schema also covers an interrupted 0.1.0
    // creation that committed the schema before recording user_version.
    let original_schema: i64 = snapshot.query_row(
        "SELECT COUNT(*) FROM pragma_table_list
         WHERE schema = 'main' AND type = 'table' AND strict = 1 AND name IN (
           'projects', 'team_members', 'tasks', 'task_dependencies', 'time_entries',
           'milestones', 'labels', 'task_labels', 'project_templates',
           'recurring_task_rules', 'app_settings', 'timer_state', 'change_log'
         )",
        [],
        |row| row.get(0),
    )?;
    if version < 0 || original_schema != 13 {
        return Err(not_a_workspace());
    }
    require_columns(
        &snapshot,
        "tasks",
        &["assignee_id", "position", "device_id", "version"],
    )?;
    require_columns(
        &snapshot,
        "projects",
        &["budget_currency", "template_id", "deleted_at"],
    )?;
    require_columns(
        &snapshot,
        "change_log",
        &["entity_type", "field_changes", "actor_id"],
    )?;
    require_columns(
        &snapshot,
        "project_templates",
        &["columns_json", "default_labels_json"],
    )?;
    require_columns(&snapshot, "timer_state", &["accumulated_ms", "paused_at"])?;

    if version > ENCRYPTED_WORKSPACE_SCHEMA_VERSION {
        return Err(AppError::InvalidInput(format!(
            "workspace schema version {version} is newer than this app supports"
        )));
    }

    if version >= 2 {
        require_columns(
            &snapshot,
            "tasks",
            &["recurrence_rule_id", "recurrence_key"],
        )?;
        require_columns(
            &snapshot,
            "recurring_task_rules",
            &["next_run_date", "interval_count"],
        )?;
        require_columns(
            &snapshot,
            "budget_categories",
            &["amount_minor", "sort_order"],
        )?;
        require_columns(
            &snapshot,
            "budget_allocations",
            &["donor_name", "category_id"],
        )?;
    } else {
        require_columns(
            &snapshot,
            "recurring_task_rules",
            &["next_run", "task_template_json"],
        )?;
    }
    if version >= 3 {
        require_columns(&snapshot, "attachments", &["sha256", "byte_size"])?;
    }
    if version >= 4 {
        require_columns(
            &snapshot,
            "project_work_calendars",
            &["working_weekdays_json", "holiday_dates_json"],
        )?;
        require_columns(
            &snapshot,
            "project_capacity_profiles",
            &["member_id", "daily_capacity_minutes"],
        )?;
    }
    if version >= 5 {
        require_columns(
            &snapshot,
            "budget_expense_entries",
            &["category_id", "amount_minor"],
        )?;
    }
    if version >= 6 {
        require_columns(
            &snapshot,
            "recurring_task_rules",
            &["device_id", "version", "deleted_at"],
        )?;
    }
    if version == ENCRYPTED_WORKSPACE_SCHEMA_VERSION {
        if !encrypted {
            return Err(not_a_workspace());
        }
        require_columns(
            &snapshot,
            "encrypted_attachment_store",
            &["singleton", "active", "id", "key"],
        )?;
        require_columns(
            &snapshot,
            "encrypted_attachment_migration",
            &["sha256", "published"],
        )?;
    }

    Ok(())
}

fn require_columns(
    connection: &Connection,
    table: &str,
    required: &[&str],
) -> Result<(), AppError> {
    let exists: bool = connection.query_row(
        "SELECT EXISTS(SELECT 1 FROM sqlite_schema WHERE name = ?1 AND type = 'table' AND rootpage > 0)",
        [table],
        |row| row.get(0),
    )?;
    if !exists {
        return Err(not_a_workspace());
    }
    let mut statement =
        connection.prepare_cached("SELECT name FROM pragma_table_xinfo(?1, 'main')")?;
    let columns = statement
        .query_map([table], |row| row.get::<_, String>(0))?
        .collect::<Result<Vec<_>, _>>()?;
    if required
        .iter()
        .any(|name| !columns.iter().any(|column| column == name))
    {
        return Err(not_a_workspace());
    }
    Ok(())
}
