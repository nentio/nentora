use anyhow::anyhow;
use rand::{TryRng, rngs::SysRng};
use sha2::{Digest, Sha256};
use sqlx::{SqliteConnection, SqlitePool};
use totp_rs::{Builder, Totp};

use super::{extract::CurrentUser, password::grouped_random_text, session};
use crate::{
    db,
    error::{ApiError, ApiResult},
};

const RECOVERY_CODE_COUNT: usize = 10;

pub struct Setup {
    pub secret: String,
    pub qr_png_base64: String,
}

fn totp(username: &str, secret: Vec<u8>) -> ApiResult<Totp> {
    Builder::new()
        .with_secret(secret)
        .with_account_name(username)
        .with_issuer(Some("Nentora"))
        .build()
        .map_err(|error| anyhow!("{error}").into())
}

pub async fn is_enabled(pool: &SqlitePool, user_id: i64) -> ApiResult<bool> {
    Ok(
        sqlx::query_scalar("SELECT totp_secret IS NOT NULL FROM users WHERE id = ?")
            .bind(user_id)
            .fetch_one(pool)
            .await?,
    )
}

pub async fn start_setup(pool: &SqlitePool, user_id: i64, username: &str) -> ApiResult<Setup> {
    let mut secret = vec![0_u8; 20];
    SysRng
        .try_fill_bytes(&mut secret)
        .map_err(anyhow::Error::from)?;
    let totp = totp(username, secret.clone())?;
    let updated = sqlx::query(
        "UPDATE users SET totp_pending_secret = ? WHERE id = ? AND totp_secret IS NULL",
    )
    .bind(secret)
    .bind(user_id)
    .execute(pool)
    .await?;
    if updated.rows_affected() == 0 {
        return Err(ApiError::Conflict(
            "Two-factor authentication is already on.",
        ));
    }
    Ok(Setup {
        secret: totp.secret().to_base32(),
        qr_png_base64: totp.to_qr_base64().map_err(|error| anyhow!("{error}"))?,
    })
}

pub async fn enable(pool: &SqlitePool, user: &CurrentUser, code: &str) -> ApiResult<Vec<String>> {
    let mut transaction = db::begin_write(pool).await?;
    session::ensure_active(&mut transaction, user.session_id).await?;
    let secret: Option<Vec<u8>> =
        sqlx::query_scalar("SELECT totp_pending_secret FROM users WHERE id = ?")
            .bind(user.id)
            .fetch_one(&mut *transaction)
            .await?;
    let Some(secret) = secret else {
        return Err(ApiError::Conflict("Start the two-factor setup again."));
    };
    let step = totp(&user.username, secret)?
        .check_current(code.trim())
        .ok_or_else(|| {
            ApiError::validation("code", "That code is not valid. Enter a current code.")
        })?;
    sqlx::query(
        "UPDATE users SET totp_secret = totp_pending_secret, totp_pending_secret = NULL, totp_last_step = ?
         WHERE id = ?",
    )
    .bind(step.cast_signed())
    .bind(user.id)
    .execute(&mut *transaction)
    .await?;
    let codes = replace_recovery_codes(&mut transaction, user.id).await?;
    session::revoke_others(&mut *transaction, user.id, user.session_id).await?;
    transaction.commit().await?;
    Ok(codes)
}

pub async fn replace_recovery_codes(
    connection: &mut SqliteConnection,
    user_id: i64,
) -> ApiResult<Vec<String>> {
    sqlx::query("DELETE FROM mfa_recovery_codes WHERE user_id = ?")
        .bind(user_id)
        .execute(&mut *connection)
        .await?;
    let codes: Vec<String> = (0..RECOVERY_CODE_COUNT)
        .map(|_| grouped_random_text(4, 4))
        .collect();
    for code in &codes {
        sqlx::query("INSERT INTO mfa_recovery_codes (user_id, code_hash) VALUES (?, ?)")
            .bind(user_id)
            .bind(hash_recovery_code(code))
            .execute(&mut *connection)
            .await?;
    }
    Ok(codes)
}

pub async fn disable(connection: &mut SqliteConnection, user_id: i64) -> ApiResult<()> {
    sqlx::query(
        "UPDATE users SET totp_secret = NULL, totp_pending_secret = NULL, totp_last_step = NULL WHERE id = ?",
    )
    .bind(user_id)
    .execute(&mut *connection)
    .await?;
    sqlx::query("DELETE FROM mfa_recovery_codes WHERE user_id = ?")
        .bind(user_id)
        .execute(&mut *connection)
        .await?;
    Ok(())
}

pub async fn verify(
    pool: &SqlitePool,
    user_id: i64,
    username: &str,
    secret: Vec<u8>,
    code: &str,
) -> ApiResult<bool> {
    let code = code.trim();
    if let Some(step) = totp(username, secret)?.check_current(code) {
        let step = step.cast_signed();
        let claimed = sqlx::query(
            "UPDATE users SET totp_last_step = ? WHERE id = ? AND (totp_last_step IS NULL OR totp_last_step < ?)",
        )
        .bind(step)
        .bind(user_id)
        .bind(step)
        .execute(pool)
        .await?;
        return Ok(claimed.rows_affected() == 1);
    }
    let consumed =
        sqlx::query("DELETE FROM mfa_recovery_codes WHERE user_id = ? AND code_hash = ?")
            .bind(user_id)
            .bind(hash_recovery_code(code))
            .execute(pool)
            .await?;
    Ok(consumed.rows_affected() == 1)
}

fn hash_recovery_code(code: &str) -> Vec<u8> {
    let normalized: String = code
        .chars()
        .filter(char::is_ascii_alphanumeric)
        .map(|character| character.to_ascii_lowercase())
        .collect();
    Sha256::digest(normalized.as_bytes()).to_vec()
}
