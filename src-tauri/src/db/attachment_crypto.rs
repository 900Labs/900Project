use std::io::{self, ErrorKind, Read, Write};

use aes_gcm::{
    aead::{
        generic_array::GenericArray,
        stream::{DecryptorBE32, EncryptorBE32},
        Payload,
    },
    Aes256Gcm,
};
use hkdf::Hkdf;
use sha2::{Digest, Sha256};
use zeroize::Zeroizing;

pub(super) type AttachmentKey = Zeroizing<[u8; 32]>;

const MAGIC: &[u8; 8] = b"900ATT01";
const SALT_LEN: usize = 32;
const NONCE_LEN: usize = 7; // STREAM adds a four-byte counter and one-byte final flag.
const HEADER_LEN: usize = MAGIC.len() + SALT_LEN + NONCE_LEN;
const CHUNK_LEN: usize = 64 * 1024;
const TAG_LEN: usize = 16;
const HKDF_CONTEXT: &[u8] = b"900Project attachment encryption v1";

pub(super) fn generate_key() -> io::Result<AttachmentKey> {
    let mut key = Zeroizing::new([0; 32]);
    fill_random(&mut *key)?;
    Ok(key)
}

fn fill_random(bytes: &mut [u8]) -> io::Result<()> {
    getrandom::fill(bytes)
        .map_err(|_| io::Error::other("attachment encryption needs OS randomness"))
}

fn file_key(key: &AttachmentKey, header: &[u8; HEADER_LEN]) -> AttachmentKey {
    let salt = &header[MAGIC.len()..MAGIC.len() + SALT_LEN];
    let mut derived = Zeroizing::new([0; 32]);
    Hkdf::<Sha256>::new(Some(salt), &key[..])
        .expand(HKDF_CONTEXT, &mut derived[..])
        .expect("32 bytes is within the HKDF-SHA-256 output bound");
    derived
}

fn associated_data(header: &[u8; HEADER_LEN], sha256: &str) -> Vec<u8> {
    let mut aad = header.to_vec();
    aad.extend_from_slice(sha256.as_bytes());
    aad
}

fn format_error() -> io::Error {
    io::Error::new(
        ErrorKind::InvalidData,
        "invalid encrypted attachment format",
    )
}

fn authentication_error() -> io::Error {
    io::Error::new(
        ErrorKind::InvalidData,
        "encrypted attachment authentication failed",
    )
}

// Each write uses a fresh salt and nonce. A final short frame (possibly empty)
// authenticates the end of the stream even when the file is a multiple of CHUNK_LEN.
pub(super) fn encrypt(
    key: &AttachmentKey,
    sha256: &str,
    mut input: impl Read,
    mut output: impl Write,
) -> io::Result<()> {
    let mut header = [0; HEADER_LEN];
    header[..MAGIC.len()].copy_from_slice(MAGIC);
    fill_random(&mut header[MAGIC.len()..])?;
    let derived = file_key(key, &header);
    let nonce = GenericArray::from_slice(&header[HEADER_LEN - NONCE_LEN..]);
    let mut cipher = EncryptorBE32::<Aes256Gcm>::new(GenericArray::from_slice(&derived[..]), nonce);
    let aad = associated_data(&header, sha256);
    let mut chunk = Zeroizing::new(Vec::with_capacity(CHUNK_LEN));
    output.write_all(&header)?;
    loop {
        chunk.clear();
        input
            .by_ref()
            .take(CHUNK_LEN as u64)
            .read_to_end(&mut chunk)?;
        let payload = Payload {
            msg: &chunk,
            aad: &aad,
        };
        if chunk.len() < CHUNK_LEN {
            let encrypted = cipher
                .encrypt_last(payload)
                .map_err(|_| io::Error::other("could not encrypt final attachment chunk"))?;
            return output.write_all(&encrypted);
        }
        let encrypted = cipher
            .encrypt_next(payload)
            .map_err(|_| io::Error::other("encrypted attachment is too large"))?;
        output.write_all(&encrypted)?;
    }
}

// Only authenticated frames reach output. The caller must wait for success before
// exposing output, so a truncated file or an invalid final checksum is unusable.
pub(super) fn decrypt(
    key: &AttachmentKey,
    sha256: &str,
    mut input: impl Read,
    mut output: impl Write,
) -> io::Result<()> {
    let mut header = [0; HEADER_LEN];
    if let Err(error) = input.read_exact(&mut header) {
        return Err(if error.kind() == ErrorKind::UnexpectedEof {
            format_error()
        } else {
            error
        });
    }
    if &header[..MAGIC.len()] != MAGIC {
        return Err(format_error());
    }
    let derived = file_key(key, &header);
    let nonce = GenericArray::from_slice(&header[HEADER_LEN - NONCE_LEN..]);
    let mut cipher = DecryptorBE32::<Aes256Gcm>::new(GenericArray::from_slice(&derived[..]), nonce);
    let aad = associated_data(&header, sha256);
    let mut hasher = Sha256::new();
    let mut chunk = Vec::with_capacity(CHUNK_LEN + TAG_LEN);
    loop {
        chunk.clear();
        input
            .by_ref()
            .take((CHUNK_LEN + TAG_LEN) as u64)
            .read_to_end(&mut chunk)?;
        let payload = Payload {
            msg: &chunk,
            aad: &aad,
        };
        if chunk.len() < CHUNK_LEN + TAG_LEN {
            let decrypted = Zeroizing::new(
                cipher
                    .decrypt_last(payload)
                    .map_err(|_| authentication_error())?,
            );
            hasher.update(&*decrypted);
            if format!("{:x}", hasher.finalize()) != sha256 {
                return Err(io::Error::new(
                    ErrorKind::InvalidData,
                    "encrypted attachment checksum mismatch",
                ));
            }
            return output.write_all(&decrypted);
        }
        let decrypted = Zeroizing::new(
            cipher
                .decrypt_next(payload)
                .map_err(|_| authentication_error())?,
        );
        hasher.update(&*decrypted);
        output.write_all(&decrypted)?;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::sha256_hex;

    #[test]
    fn attachments_round_trip_with_randomized_ciphertext_at_frame_boundaries() {
        let key = generate_key().unwrap();
        for size in [
            0,
            1,
            CHUNK_LEN - 1,
            CHUNK_LEN,
            CHUNK_LEN + 1,
            CHUNK_LEN * 12,
        ] {
            let bytes = vec![0x4d; size];
            let hash = sha256_hex(&bytes);
            let mut first = Vec::new();
            let mut second = Vec::new();
            encrypt(&key, &hash, bytes.as_slice(), &mut first).unwrap();
            encrypt(&key, &hash, bytes.as_slice(), &mut second).unwrap();
            assert_ne!(first, second);
            let mut decrypted = Vec::new();
            decrypt(&key, &hash, first.as_slice(), &mut decrypted).unwrap();
            assert_eq!(decrypted, bytes);
        }
    }

    #[test]
    fn attachments_reject_tampering_wrong_key_wrong_identity_and_truncation() {
        let key = generate_key().unwrap();
        let other_key = generate_key().unwrap();
        let bytes = vec![0x7d; CHUNK_LEN * 2];
        let hash = sha256_hex(&bytes);
        let mut encrypted = Vec::new();
        encrypt(&key, &hash, bytes.as_slice(), &mut encrypted).unwrap();
        let check = |key: &AttachmentKey, hash: &str, input: &[u8]| {
            assert_eq!(
                decrypt(key, hash, input, io::sink()).unwrap_err().kind(),
                ErrorKind::InvalidData
            );
        };
        check(&other_key, &hash, encrypted.as_slice());
        let other_hash = sha256_hex(b"incorrect identity");
        check(&key, &other_hash, encrypted.as_slice());
        for limit in [
            0,
            HEADER_LEN - 1,
            HEADER_LEN + CHUNK_LEN + TAG_LEN,
            encrypted.len() - 1,
        ] {
            check(&key, &hash, &encrypted[..limit]);
        }
        let mut appended = encrypted.clone();
        appended.push(0);
        check(&key, &hash, appended.as_slice());
        for index in [
            0,
            MAGIC.len(),
            HEADER_LEN - 1,
            HEADER_LEN + 3,
            encrypted.len() - 1,
        ] {
            let mut changed = encrypted.clone();
            changed[index] ^= 0x1;
            check(&key, &hash, changed.as_slice());
        }
        let mut swapped = encrypted[..HEADER_LEN].to_vec();
        let split = HEADER_LEN + CHUNK_LEN + TAG_LEN;
        let final_frame = split + CHUNK_LEN + TAG_LEN;
        swapped.extend_from_slice(&encrypted[split..final_frame]);
        swapped.extend_from_slice(&encrypted[HEADER_LEN..split]);
        swapped.extend_from_slice(&encrypted[final_frame..]);
        check(&key, &hash, swapped.as_slice());
    }
}
