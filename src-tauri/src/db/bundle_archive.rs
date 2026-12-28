use std::{
    collections::{BTreeMap, HashSet},
    fs,
    io::{Read, Seek, SeekFrom, Write},
    path::Path,
};

use zip::{write::SimpleFileOptions, CompressionMethod, ZipArchive, ZipWriter};

use crate::error::AppError;

pub(super) const MAX_BUNDLE_MANIFEST_BYTES: usize = 1024 * 1024;
pub(super) const MAX_BUNDLE_FILE_ENTRIES: usize = 4096;
pub(super) const MAX_BUNDLE_ENTRY_BYTES: usize = 64 * 1024 * 1024;
pub(super) const MAX_BUNDLE_TOTAL_EXPANDED_BYTES: usize = 512 * 1024 * 1024;
// Import archives may use compression, but the container itself should never need more than the
// expanded-data budget plus modest ZIP metadata overhead.
pub(super) const MAX_BUNDLE_ARCHIVE_BYTES: u64 = 528 * 1024 * 1024;
// Exported paths are short and the entry count is bounded, so 8 MiB leaves ample compatibility
// headroom for the central directory while preventing hostile pre-parse metadata scans.
pub(super) const MAX_BUNDLE_CENTRAL_DIRECTORY_BYTES: u64 = 8 * 1024 * 1024;
pub(super) const MAX_BUNDLE_CENTRAL_DIRECTORY_OFFSET: u64 = MAX_BUNDLE_ARCHIVE_BYTES;

struct ZipEndRecord {
    entry_count: usize,
    central_directory_size: u64,
    central_directory_offset: u64,
    absolute_offset: u64,
}

pub(super) fn write_bundle_archive(
    output_path: &Path,
    manifest_bytes: &[u8],
    bundle_files: &BTreeMap<String, Vec<u8>>,
) -> Result<(), AppError> {
    crate::safe_output::publish_new(output_path, |file| {
        let mut archive = ZipWriter::new(file);
        let options = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);
        archive.start_file("manifest.json", options)?;
        archive.write_all(manifest_bytes)?;
        for (path, bytes) in bundle_files {
            archive.start_file(path, options)?;
            archive.write_all(bytes)?;
        }
        archive.finish()?;
        Ok(())
    })
}

pub(super) fn validate_bundle_entry_path(path: &str) -> Result<(), AppError> {
    let is_payload = path == "payload.json";
    let is_attachment = path.strip_prefix("attachments/").is_some_and(|sha256| {
        sha256.len() == 64
            && sha256
                .bytes()
                .all(|byte| byte.is_ascii_hexdigit() && !byte.is_ascii_uppercase())
    });

    if !is_payload && !is_attachment {
        return Err(AppError::InvalidInput(format!(
            "bundle manifest contains noncanonical path: {path}"
        )));
    }
    Ok(())
}

pub(super) fn open_bundle_archive(path: &Path) -> Result<ZipArchive<fs::File>, AppError> {
    let mut file = fs::File::open(path)?;
    let archive_size = file.metadata()?.len();
    if archive_size > MAX_BUNDLE_ARCHIVE_BYTES {
        return Err(AppError::InvalidInput(format!(
            "bundle archive exceeds {MAX_BUNDLE_ARCHIVE_BYTES} physical bytes"
        )));
    }
    let end_record = read_zip_end_record(&mut file)?;
    if end_record.entry_count > MAX_BUNDLE_FILE_ENTRIES + 1 {
        return Err(AppError::InvalidInput(format!(
            "bundle archive declares more than {} entries",
            MAX_BUNDLE_FILE_ENTRIES + 1
        )));
    }
    if end_record.central_directory_size > MAX_BUNDLE_CENTRAL_DIRECTORY_BYTES {
        return Err(AppError::InvalidInput(format!(
            "bundle central directory exceeds {MAX_BUNDLE_CENTRAL_DIRECTORY_BYTES} bytes"
        )));
    }
    if end_record.central_directory_offset > MAX_BUNDLE_CENTRAL_DIRECTORY_OFFSET {
        return Err(AppError::InvalidInput(format!(
            "bundle central directory offset exceeds {MAX_BUNDLE_CENTRAL_DIRECTORY_OFFSET} bytes"
        )));
    }
    let central_directory_end = end_record
        .central_directory_offset
        .checked_add(end_record.central_directory_size)
        .ok_or_else(|| AppError::InvalidInput("bundle central directory size overflow".into()))?;
    if central_directory_end > end_record.absolute_offset || central_directory_end > archive_size {
        return Err(AppError::InvalidInput(
            "bundle central directory extends beyond its container".into(),
        ));
    }
    file.seek(SeekFrom::Start(0))?;
    let archive = ZipArchive::new(file)?;
    if archive.has_duplicate_names() || archive.len() != end_record.entry_count {
        return Err(AppError::InvalidInput(
            "bundle archive contains duplicate paths".into(),
        ));
    }
    Ok(archive)
}

fn read_zip_end_record(file: &mut fs::File) -> Result<ZipEndRecord, AppError> {
    const MAX_EOCD_SEARCH_BYTES: u64 = 65_557;
    let length = file.metadata()?.len();
    let search_start = length.saturating_sub(MAX_EOCD_SEARCH_BYTES);
    file.seek(SeekFrom::Start(search_start))?;
    let mut tail = Vec::new();
    file.read_to_end(&mut tail)?;
    let eocd = tail
        .windows(4)
        .enumerate()
        .rev()
        .find_map(|(offset, window)| {
            if window != b"PK\x05\x06" || tail.len() < offset + 22 {
                return None;
            }
            let comment_length =
                u16::from_le_bytes([tail[offset + 20], tail[offset + 21]]) as usize;
            (offset + 22 + comment_length == tail.len()).then_some(offset)
        })
        .ok_or_else(|| AppError::InvalidInput("bundle archive end record is missing".into()))?;
    let disk_number = u16::from_le_bytes([tail[eocd + 4], tail[eocd + 5]]);
    let directory_disk = u16::from_le_bytes([tail[eocd + 6], tail[eocd + 7]]);
    let entries_on_disk = u16::from_le_bytes([tail[eocd + 8], tail[eocd + 9]]);
    let count = u16::from_le_bytes([tail[eocd + 10], tail[eocd + 11]]);
    if disk_number != 0 || directory_disk != 0 || entries_on_disk != count {
        return Err(AppError::InvalidInput(
            "multi-disk bundles are not supported".into(),
        ));
    }
    if count == u16::MAX {
        return Err(AppError::InvalidInput(
            "ZIP64 bundles are not supported".into(),
        ));
    }
    let central_directory_size = u32::from_le_bytes([
        tail[eocd + 12],
        tail[eocd + 13],
        tail[eocd + 14],
        tail[eocd + 15],
    ]) as u64;
    let central_directory_offset = u32::from_le_bytes([
        tail[eocd + 16],
        tail[eocd + 17],
        tail[eocd + 18],
        tail[eocd + 19],
    ]) as u64;
    Ok(ZipEndRecord {
        entry_count: count as usize,
        central_directory_size,
        central_directory_offset,
        absolute_offset: search_start + eocd as u64,
    })
}

pub(super) fn archive_paths<R: Read + Seek>(
    archive: &mut ZipArchive<R>,
) -> Result<HashSet<String>, AppError> {
    if archive.len() > MAX_BUNDLE_FILE_ENTRIES + 1 {
        return Err(AppError::InvalidInput(format!(
            "bundle archive contains more than {} entries",
            MAX_BUNDLE_FILE_ENTRIES + 1
        )));
    }
    let mut paths = HashSet::new();
    for index in 0..archive.len() {
        let path = archive.by_index(index)?.name()?.into_owned();
        if !paths.insert(path.clone()) {
            return Err(AppError::InvalidInput(format!(
                "bundle archive contains duplicate path: {path}"
            )));
        }
    }
    Ok(paths)
}

pub(super) fn validate_archive_inventory(
    archive_paths: &HashSet<String>,
    expected_paths: &HashSet<String>,
) -> Result<(), AppError> {
    if archive_paths != expected_paths {
        return Err(AppError::InvalidInput(
            "bundle archive entries do not match the manifest".into(),
        ));
    }
    Ok(())
}

pub(super) fn read_zip_entry_limited<R: Read + Seek>(
    archive: &mut ZipArchive<R>,
    name: &str,
    expected_bytes: Option<usize>,
    max_bytes: usize,
) -> Result<Vec<u8>, AppError> {
    let mut entry = archive.by_name(name)?;
    if entry.size() > max_bytes as u64 {
        return Err(AppError::InvalidInput(format!(
            "bundle entry exceeds {max_bytes} expanded bytes: {name}"
        )));
    }
    if expected_bytes.is_some_and(|expected| entry.size() != expected as u64) {
        return Err(AppError::InvalidInput(format!(
            "bundle declared size does not match archive entry: {name}"
        )));
    }
    let mut bytes = Vec::new();
    entry
        .by_ref()
        .take(max_bytes as u64 + 1)
        .read_to_end(&mut bytes)?;
    if bytes.len() > max_bytes {
        return Err(AppError::InvalidInput(format!(
            "bundle entry exceeds {max_bytes} expanded bytes: {name}"
        )));
    }
    if expected_bytes.is_some_and(|expected| bytes.len() != expected) {
        return Err(AppError::InvalidInput(format!(
            "bundle declared size does not match expanded entry: {name}"
        )));
    }
    Ok(bytes)
}

pub(super) fn read_zip_entry_prefix_limited<R: Read + Seek>(
    archive: &mut ZipArchive<R>,
    name: &str,
    expected_bytes: usize,
    byte_limit: usize,
) -> Result<Vec<u8>, AppError> {
    let mut entry = archive.by_name(name)?;
    if entry.size() != expected_bytes as u64 || entry.size() > MAX_BUNDLE_ENTRY_BYTES as u64 {
        return Err(AppError::InvalidInput(format!(
            "bundle declared size does not match archive entry: {name}"
        )));
    }
    let mut bytes = Vec::new();
    entry
        .by_ref()
        .take(byte_limit as u64 + 1)
        .read_to_end(&mut bytes)?;
    if bytes.len() > byte_limit {
        bytes.truncate(byte_limit);
    }
    Ok(bytes)
}
