use sha2::{Digest, Sha256};

pub(crate) const APP_LOCK_PIN_ITERATIONS: u32 = 100_000;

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

pub(crate) fn verify_pin_against_stored(stored: &str, candidate: &str) -> bool {
    let parts: Vec<&str> = stored.split('$').collect();
    if parts.len() != 3 {
        return false;
    }
    let iterations = match parts[0].parse::<u32>() {
        Ok(value) => value,
        Err(_) => return false,
    };
    let salt = match hex_decode(parts[1]) {
        Some(value) if !value.is_empty() => value,
        _ => return false,
    };
    let expected = match hex_decode(parts[2]) {
        Some(value) => value,
        None => return false,
    };
    let computed = compute_pin_hash(candidate, &salt, iterations);
    constant_time_eq(&computed, &expected)
}
