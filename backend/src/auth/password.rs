use std::sync::{Arc, LazyLock};

use anyhow::anyhow;
use argon2::{Argon2, PasswordHasher, PasswordVerifier, password_hash::phc::PasswordHash};
use rand::{RngExt, distr::slice::Choose, rand_core::UnwrapErr, rngs::SysRng};
use tokio::{
    sync::{OwnedSemaphorePermit, Semaphore},
    task::spawn_blocking,
};

use crate::error::{ApiError, ApiResult};

const MIN_LENGTH: usize = 12;
const MAX_LENGTH: usize = 128;
const CONCURRENT_HASHES: usize = 4;
const TEMPORARY_PASSWORD_ALPHABET: &[char] = &[
    'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'j', 'k', 'm', 'n', 'p', 'q', 'r', 's', 't', 'u', 'v',
    'w', 'x', 'y', 'z', '2', '3', '4', '5', '6', '7', '8', '9',
];

static UNKNOWN_USER_HASH: LazyLock<String> =
    LazyLock::new(|| hash_blocking("no account has this password").expect("argon2 defaults hash"));

#[derive(Clone)]
pub struct Hasher {
    permits: Arc<Semaphore>,
}

impl Default for Hasher {
    fn default() -> Self {
        Self {
            permits: Arc::new(Semaphore::new(CONCURRENT_HASHES)),
        }
    }
}

impl Hasher {
    async fn permit(&self) -> ApiResult<OwnedSemaphorePermit> {
        Ok(self
            .permits
            .clone()
            .acquire_owned()
            .await
            .map_err(anyhow::Error::from)?)
    }

    pub async fn hash(&self, password: String) -> ApiResult<String> {
        let permit = self.permit().await?;
        let hash = spawn_blocking(move || {
            let _permit = permit;
            hash_blocking(&password)
        })
        .await
        .map_err(anyhow::Error::from)??;
        Ok(hash)
    }

    pub async fn verify(&self, password: String, hash: Option<String>) -> ApiResult<bool> {
        let permit = self.permit().await?;
        let matches = spawn_blocking(move || {
            let _permit = permit;
            let known = hash.is_some();
            let hash = hash.as_deref().unwrap_or(&UNKNOWN_USER_HASH);
            let parsed = PasswordHash::new(hash).map_err(|error| anyhow!("{error}"))?;
            let matches = Argon2::default()
                .verify_password(password.as_bytes(), &parsed)
                .is_ok();
            anyhow::Ok(known && matches)
        })
        .await
        .map_err(anyhow::Error::from)??;
        Ok(matches)
    }
}

fn hash_blocking(password: &str) -> anyhow::Result<String> {
    Argon2::default()
        .hash_password(password.as_bytes())
        .map(|hash| hash.to_string())
        .map_err(|error| anyhow!("{error}"))
}

pub fn check_strength(field: &'static str, password: &str, username: &str) -> ApiResult<()> {
    let length = password.chars().count();
    if !(MIN_LENGTH..=MAX_LENGTH).contains(&length) {
        return Err(ApiError::validation(
            field,
            format!("Use between {MIN_LENGTH} and {MAX_LENGTH} characters."),
        ));
    }
    if password.to_lowercase().contains(&username.to_lowercase()) {
        return Err(ApiError::validation(
            field,
            "The password must not contain the username.",
        ));
    }
    Ok(())
}

pub fn generate_temporary() -> String {
    grouped_random_text(4, 5)
}

pub fn grouped_random_text(groups: usize, group_length: usize) -> String {
    let alphabet = Choose::new(TEMPORARY_PASSWORD_ALPHABET).expect("alphabet is not empty");
    let mut random = UnwrapErr(SysRng);
    (0..groups)
        .map(|_| {
            (&mut random)
                .sample_iter(alphabet)
                .take(group_length)
                .collect::<String>()
        })
        .collect::<Vec<_>>()
        .join("-")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn hashes_with_argon2id_and_verifies() {
        let hasher = Hasher::default();
        let hash = hasher.hash("correct horse battery".into()).await.unwrap();
        assert!(hash.starts_with("$argon2id$"));
        assert!(
            hasher
                .verify("correct horse battery".into(), Some(hash.clone()))
                .await
                .unwrap()
        );
        assert!(!hasher.verify("wrong".into(), Some(hash)).await.unwrap());
    }

    #[tokio::test]
    async fn abandoned_requests_keep_their_place_until_the_hash_is_done() {
        let hasher = Hasher::default();
        tokio::select! {
            biased;
            _ = hasher.hash("correct horse battery".into()) => panic!("hashing takes longer"),
            () = tokio::task::yield_now() => {}
        }
        assert_eq!(hasher.permits.available_permits(), CONCURRENT_HASHES - 1);
        let hasher = Hasher::default();
        tokio::select! {
            biased;
            _ = hasher.verify("wrong".into(), None) => panic!("hashing takes longer"),
            () = tokio::task::yield_now() => {}
        }
        assert_eq!(hasher.permits.available_permits(), CONCURRENT_HASHES - 1);
    }

    #[tokio::test]
    async fn unknown_users_never_verify() {
        let verified = Hasher::default()
            .verify("no account has this password".into(), None)
            .await;
        assert!(!verified.unwrap());
    }

    #[test]
    fn enforces_length_and_username_rules() {
        assert!(check_strength("password", "too short", "mira").is_err());
        assert!(check_strength("password", &"x".repeat(129), "mira").is_err());
        assert!(check_strength("password", "MIRA-is-planning", "mira").is_err());
        assert!(check_strength("password", "quiet morning walk", "mira").is_ok());
    }
}
