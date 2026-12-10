use sha2::{Digest, Sha256};
use uuid::Uuid;

const APP_LOCK_PIN_ITERATIONS: u32 = 100_000;

#[derive(PartialEq, Eq)]
pub(super) enum VerifiedPinHash {
    Legacy,
    Salted,
}

pub(super) fn trim_pin(pin: &str) -> &str {
    // Match the JavaScript trim used before hashing in v0.1.0.
    pin.trim_matches(|c: char| c == '\u{feff}' || (c != '\u{0085}' && c.is_whitespace()))
}

pub(super) fn hash_pin(pin: &str) -> String {
    let salt = Uuid::new_v4();
    let hash = compute_pin_hash(trim_pin(pin), salt.as_bytes(), APP_LOCK_PIN_ITERATIONS);
    format!(
        "{}${}${}",
        APP_LOCK_PIN_ITERATIONS,
        hex_encode(salt.as_bytes()),
        hex_encode(&hash)
    )
}

pub(crate) fn hex_encode(bytes: &[u8]) -> String {
    let mut out = String::with_capacity(bytes.len() * 2);
    for byte in bytes {
        out.push_str(&format!("{byte:02x}"));
    }
    out
}

pub(crate) fn hex_value(byte: u8) -> Option<u8> {
    match byte {
        b'0'..=b'9' => Some(byte - b'0'),
        b'a'..=b'f' => Some(byte - b'a' + 10),
        b'A'..=b'F' => Some(byte - b'A' + 10),
        _ => None,
    }
}

pub(crate) fn hex_decode(value: &str) -> Option<Vec<u8>> {
    let bytes = value.as_bytes();
    if bytes.len() % 2 != 0 {
        return None;
    }
    let mut out = Vec::with_capacity(bytes.len() / 2);
    for chunk in bytes.chunks_exact(2) {
        let high = hex_value(chunk[0])?;
        let low = hex_value(chunk[1])?;
        out.push((high << 4) | low);
    }
    Some(out)
}

pub(crate) fn compute_pin_hash(pin: &str, salt: &[u8], iterations: u32) -> [u8; 32] {
    let mut current = {
        let mut digest = Sha256::new();
        digest.update(salt);
        digest.update(pin.as_bytes());
        digest.finalize()
    };
    for _ in 1..iterations {
        let mut digest = Sha256::new();
        digest.update(&current);
        current = digest.finalize();
    }
    let mut out = [0u8; 32];
    out.copy_from_slice(&current);
    out
}

pub(crate) fn constant_time_eq(a: &[u8], b: &[u8]) -> bool {
    let mut diff = 0u8;
    let shared = a.len().min(b.len());
    for index in 0..shared {
        diff |= a[index] ^ b[index];
    }
    diff |= u8::from(a.len() != b.len());
    diff == 0
}

pub(super) fn verify_pin_against_stored(stored: &str, candidate: &str) -> Option<VerifiedPinHash> {
    let pin = trim_pin(candidate);
    if let Some((parameters, expected_hex)) = stored.rsplit_once('$') {
        let (iterations, salt_hex) = parameters.split_once('$')?;
        if iterations.len() != 6
            || iterations.parse::<u32>().ok() != Some(APP_LOCK_PIN_ITERATIONS)
            || salt_hex.len() != 32
            || expected_hex.len() != 64
        {
            return None;
        }
        let salt = hex_decode(salt_hex)?;
        let expected = hex_decode(expected_hex)?;
        let matches = |pin: &str| {
            !pin.is_empty()
                && constant_time_eq(
                    &compute_pin_hash(pin, &salt, APP_LOCK_PIN_ITERATIONS),
                    &expected,
                )
        };
        // Earlier salted records were trimmed with Rust's whitespace rules.
        let previously_trimmed = candidate.trim();
        return (matches(pin) || (pin != previously_trimmed && matches(previously_trimmed)))
            .then_some(VerifiedPinHash::Salted);
    }

    if pin.is_empty()
        || stored.len() != 64
        || !stored
            .bytes()
            .all(|b| matches!(b, b'0'..=b'9' | b'a'..=b'f'))
    {
        return None;
    }
    let expected = hex_decode(stored)?;
    constant_time_eq(&Sha256::digest(pin.as_bytes()), &expected).then_some(VerifiedPinHash::Legacy)
}
