use std::{io::Read, path::Path};

use sha2::{Digest, Sha256};

use crate::{error::AppError, models::AttachmentPreview};

pub(crate) fn sha256_hex(bytes: &[u8]) -> String {
    let mut hasher = Sha256::new();
    hasher.update(bytes);
    let digest = hasher.finalize();
    digest.iter().map(|byte| format!("{byte:02x}")).collect()
}

pub(crate) fn attachment_archive_path(sha256: &str) -> Result<String, AppError> {
    ensure_valid_sha256_hex(sha256)?;
    Ok(format!("attachments/{sha256}"))
}

pub(crate) const MAX_TEXT_ATTACHMENT_PREVIEW_BYTES: usize = 128 * 1024;
pub(crate) const MAX_BINARY_ATTACHMENT_PREVIEW_BYTES: usize = 5 * 1024 * 1024;

pub(crate) const TEXT_LIKE_ATTACHMENT_SUFFIXES: &[&str] = &[
    ".txt",
    ".text",
    ".md",
    ".markdown",
    ".csv",
    ".tsv",
    ".json",
    ".jsonl",
    ".ndjson",
    ".yaml",
    ".yml",
    ".toml",
    ".xml",
    ".log",
    ".ini",
    ".cfg",
    ".conf",
    ".env",
    ".properties",
    ".html",
    ".htm",
    ".css",
    ".js",
    ".mjs",
    ".cjs",
    ".jsx",
    ".ts",
    ".tsx",
    ".sql",
    ".sh",
    ".svg",
];
pub(crate) const TEXT_LIKE_ATTACHMENT_MEDIA_TYPES: &[&str] = &[
    "application/json",
    "application/ld+json",
    "application/x-ndjson",
    "application/xml",
    "application/yaml",
    "application/x-yaml",
    "application/toml",
    "application/javascript",
    "application/typescript",
    "application/x-sh",
];
pub(crate) const OFFICE_ATTACHMENT_SUFFIXES: &[&str] = &[
    ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx", ".odt", ".ods", ".odp", ".rtf",
];
pub(crate) const OFFICE_ATTACHMENT_MEDIA_TYPES: &[&str] = &[
    "application/msword",
    "application/vnd.ms-excel",
    "application/vnd.ms-powerpoint",
    "application/rtf",
];
pub(crate) const OFFICE_ATTACHMENT_MEDIA_PREFIXES: &[&str] = &[
    "application/vnd.openxmlformats-officedocument.",
    "application/vnd.oasis.opendocument.",
];
pub(crate) const ARCHIVE_ATTACHMENT_SUFFIXES: &[&str] =
    &[".zip", ".tar", ".tgz", ".gz", ".bz2", ".xz", ".7z", ".rar"];
pub(crate) const ARCHIVE_ATTACHMENT_MEDIA_TYPES: &[&str] = &[
    "application/zip",
    "application/x-zip-compressed",
    "application/x-tar",
    "application/gzip",
    "application/x-gzip",
    "application/x-bzip2",
    "application/x-xz",
    "application/x-7z-compressed",
    "application/vnd.rar",
    "application/x-rar-compressed",
];
pub(crate) const MEDIA_ATTACHMENT_SUFFIXES: &[&str] = &[
    ".mp3", ".wav", ".ogg", ".m4a", ".aac", ".flac", ".mp4", ".m4v", ".mov", ".avi", ".mkv",
    ".webm",
];

pub(crate) enum AttachmentPreviewKind {
    Image,
    Pdf,
    Text,
    Unsupported(&'static str),
}

pub(crate) fn lower_media_type_matches(lower_media_type: Option<&str>, values: &[&str]) -> bool {
    lower_media_type.is_some_and(|value| values.iter().any(|candidate| value == *candidate))
}

pub(crate) fn lower_media_type_has_prefix(
    lower_media_type: Option<&str>,
    prefixes: &[&str],
) -> bool {
    lower_media_type.is_some_and(|value| prefixes.iter().any(|prefix| value.starts_with(prefix)))
}

pub(crate) fn lower_file_name_has_suffix(lower_file_name: &str, suffixes: &[&str]) -> bool {
    suffixes
        .iter()
        .any(|suffix| lower_file_name.ends_with(suffix))
}

pub(crate) fn classify_attachment_preview(
    file_name: &str,
    media_type: Option<&str>,
) -> AttachmentPreviewKind {
    let lower_media_type = media_type.map(|value| value.to_ascii_lowercase());
    let lower_file_name = file_name.to_ascii_lowercase();

    if lower_media_type.as_deref().is_some_and(|value| {
        matches!(
            value,
            "image/png" | "image/jpeg" | "image/gif" | "image/webp" | "image/bmp" | "image/avif"
        )
    }) {
        return AttachmentPreviewKind::Image;
    }
    if lower_media_type
        .as_deref()
        .is_some_and(|value| value.starts_with("image/"))
    {
        return AttachmentPreviewKind::Unsupported("active_content");
    }
    if lower_media_type.as_deref() == Some("application/pdf") {
        return AttachmentPreviewKind::Pdf;
    }
    if lower_file_name.ends_with(".pdf") {
        return if lower_media_type.is_none() {
            AttachmentPreviewKind::Pdf
        } else {
            AttachmentPreviewKind::Unsupported("media_type_mismatch")
        };
    }
    if lower_media_type.as_deref().is_some_and(|value| {
        value.starts_with("text/") || value.ends_with("+json") || value.ends_with("+xml")
    }) || lower_media_type_matches(
        lower_media_type.as_deref(),
        TEXT_LIKE_ATTACHMENT_MEDIA_TYPES,
    ) || lower_file_name_has_suffix(&lower_file_name, TEXT_LIKE_ATTACHMENT_SUFFIXES)
    {
        return AttachmentPreviewKind::Text;
    }
    if lower_media_type_matches(lower_media_type.as_deref(), OFFICE_ATTACHMENT_MEDIA_TYPES)
        || lower_media_type_has_prefix(
            lower_media_type.as_deref(),
            OFFICE_ATTACHMENT_MEDIA_PREFIXES,
        )
        || lower_file_name_has_suffix(&lower_file_name, OFFICE_ATTACHMENT_SUFFIXES)
    {
        return AttachmentPreviewKind::Unsupported("office_document");
    }
    if lower_media_type_matches(lower_media_type.as_deref(), ARCHIVE_ATTACHMENT_MEDIA_TYPES)
        || lower_file_name_has_suffix(&lower_file_name, ARCHIVE_ATTACHMENT_SUFFIXES)
    {
        return AttachmentPreviewKind::Unsupported("archive_file");
    }
    if lower_media_type
        .as_deref()
        .is_some_and(|value| value.starts_with("audio/") || value.starts_with("video/"))
        || lower_file_name_has_suffix(&lower_file_name, MEDIA_ATTACHMENT_SUFFIXES)
    {
        return AttachmentPreviewKind::Unsupported("media_file");
    }

    AttachmentPreviewKind::Unsupported("unsupported_type")
}

pub(crate) fn unavailable_attachment_preview(
    display_name: &str,
    media_type: Option<&str>,
    byte_size: i64,
    reason: &str,
) -> AttachmentPreview {
    AttachmentPreview {
        display_name: display_name.into(),
        media_type: media_type.map(str::to_owned),
        byte_size,
        kind: "unsupported".into(),
        reason: Some(reason.into()),
        data_url: None,
        text_content: None,
        truncated: false,
    }
}

pub(crate) fn read_preview_prefix<R: Read>(
    reader: &mut R,
    byte_limit: usize,
) -> Result<Vec<u8>, AppError> {
    let mut bytes = Vec::new();
    reader.take(byte_limit as u64).read_to_end(&mut bytes)?;
    Ok(bytes)
}

pub(crate) fn ensure_valid_sha256_hex(sha256: &str) -> Result<(), AppError> {
    if sha256.len() != 64 || !sha256.bytes().all(|byte| byte.is_ascii_hexdigit()) {
        return Err(AppError::InvalidInput(format!(
            "invalid attachment checksum: {sha256}"
        )));
    }

    Ok(())
}

pub(crate) fn sanitize_attachment_file_name(file_name: &str) -> String {
    // Leave room for the checksum prefix and preserve the original file type
    // when a long display name needs truncation.
    const MAX_STEM_BYTES: usize = 140;
    const MAX_EXTENSION_BYTES: usize = 24;
    let file_name = file_name.trim_end_matches('.');
    let (stem, extension) = file_name.rsplit_once('.').unwrap_or((file_name, ""));
    let sanitize = |value: &str, max_bytes| {
        value
            .chars()
            .take(max_bytes)
            .map(|character| {
                if character.is_ascii_alphanumeric() || matches!(character, '.' | '-' | '_') {
                    character
                } else {
                    '_'
                }
            })
            .collect::<String>()
    };
    let stem = sanitize(stem, MAX_STEM_BYTES);
    let extension = sanitize(extension, MAX_EXTENSION_BYTES);
    if !extension.is_empty() {
        format!("{stem}.{extension}")
    } else if stem.is_empty() {
        "attachment-preview".into()
    } else {
        stem
    }
}

pub(crate) fn infer_media_type(path: &Path) -> Option<String> {
    let extension = path.extension()?.to_string_lossy().to_ascii_lowercase();
    let media_type = match extension.as_str() {
        "pdf" => "application/pdf",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "svg" => "image/svg+xml",
        "txt" => "text/plain",
        "md" | "markdown" => "text/markdown",
        "csv" => "text/csv",
        "tsv" => "text/tab-separated-values",
        "json" => "application/json",
        "jsonl" | "ndjson" => "application/x-ndjson",
        "yaml" | "yml" => "application/yaml",
        "toml" => "application/toml",
        "xml" => "application/xml",
        "log" | "ini" | "cfg" | "conf" | "env" | "properties" => "text/plain",
        "html" | "htm" => "text/html",
        "css" => "text/css",
        "js" | "mjs" | "cjs" => "application/javascript",
        "ts" => "application/typescript",
        "jsx" | "tsx" => "text/plain",
        "sql" => "text/plain",
        "sh" => "application/x-sh",
        "doc" => "application/msword",
        "docx" => "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "xls" => "application/vnd.ms-excel",
        "xlsx" => "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "ppt" => "application/vnd.ms-powerpoint",
        "pptx" => "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        "odt" => "application/vnd.oasis.opendocument.text",
        "ods" => "application/vnd.oasis.opendocument.spreadsheet",
        "odp" => "application/vnd.oasis.opendocument.presentation",
        "rtf" => "application/rtf",
        "zip" => "application/zip",
        "tar" => "application/x-tar",
        "tgz" | "gz" => "application/gzip",
        "bz2" => "application/x-bzip2",
        "xz" => "application/x-xz",
        "7z" => "application/x-7z-compressed",
        "rar" => "application/vnd.rar",
        "mp3" => "audio/mpeg",
        "wav" => "audio/wav",
        "ogg" => "audio/ogg",
        "m4a" | "aac" => "audio/aac",
        "flac" => "audio/flac",
        "mp4" | "m4v" => "video/mp4",
        "mov" => "video/quicktime",
        "avi" => "video/x-msvideo",
        "mkv" => "video/x-matroska",
        "webm" => "video/webm",
        _ => return None,
    };

    Some(media_type.to_string())
}
