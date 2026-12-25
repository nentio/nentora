use std::net::IpAddr;

use sqlx::FromRow;

use super::{extract::CurrentUser, mfa, password, rate_limit::Key, session};
use crate::{
    api::AppState,
    db,
    error::{ApiError, ApiResult},
    timestamp::Timestamp,
};

pub struct Credentials {
    pub username: String,
    pub password: String,
    pub code: Option<String>,
}

#[derive(FromRow)]
struct Account {
    id: i64,
    username: String,
    password_hash: String,
    totp_secret: Option<Vec<u8>>,
}

pub async fn login(
    state: &AppState,
    credentials: Credentials,
    address: IpAddr,
    user_agent: &str,
) -> ApiResult<(i64, String)> {
    let username = credentials.username.trim().to_lowercase();
    if username.len() > 64 || credentials.password.len() > 1024 {
        return Err(ApiError::InvalidCredentials);
    }
    let account_from_address = Key::AccountFromAddress(username.clone(), address);
    state.limiter.record(Key::Address(address))?;
    state.limiter.record(account_from_address.clone())?;
    state.limiter.record(Key::Account(username.clone()))?;

    let account: Option<Account> = sqlx::query_as(
        "SELECT id, username, password_hash, totp_secret FROM users
         WHERE username = ? AND disabled_at IS NULL",
    )
    .bind(&username)
    .fetch_optional(&state.db)
    .await?;
    let hash = account
        .as_ref()
        .map(|account| account.password_hash.clone());
    let verified = state.hasher.verify(credentials.password, hash).await?;
    let Some(account) = account.filter(|_| verified) else {
        return Err(ApiError::InvalidCredentials);
    };

    if let Some(secret) = account.totp_secret.clone() {
        let code = credentials.code.ok_or(ApiError::MfaRequired)?;
        let mfa_key = Key::Mfa(account.id);
        state.limiter.record(mfa_key.clone())?;
        if !mfa::verify(&state.db, account.id, &account.username, secret, &code).await? {
            return Err(ApiError::InvalidMfaCode);
        }
        state.limiter.clear(&mfa_key);
    }
    state.limiter.clear(&account_from_address);
    let mut transaction = db::begin_write(&state.db).await?;
    let unchanged: bool = sqlx::query_scalar(
        "SELECT EXISTS (SELECT 1 FROM users
         WHERE id = ? AND password_hash = ? AND totp_secret IS ? AND disabled_at IS NULL)",
    )
    .bind(account.id)
    .bind(account.password_hash)
    .bind(&account.totp_secret)
    .fetch_one(&mut *transaction)
    .await?;
    if !unchanged {
        return Err(ApiError::InvalidCredentials);
    }
    let token = session::create(&mut transaction, account.id, user_agent).await?;
    transaction.commit().await?;
    Ok((account.id, token))
}

pub async fn confirm_password(
    state: &AppState,
    user_id: i64,
    field: &'static str,
    password: String,
) -> ApiResult<String> {
    let key = Key::Confirmation(user_id);
    state.limiter.record(key.clone())?;
    let hash: String = sqlx::query_scalar("SELECT password_hash FROM users WHERE id = ?")
        .bind(user_id)
        .fetch_one(&state.db)
        .await?;
    if !state.hasher.verify(password, Some(hash.clone())).await? {
        return Err(ApiError::validation(field, "That password is incorrect."));
    }
    state.limiter.clear(&key);
    Ok(hash)
}

pub async fn change_password(
    state: &AppState,
    user: &CurrentUser,
    current: String,
    new: String,
) -> ApiResult<()> {
    password::check_strength("new_password", &new, &user.username)?;
    if current == new {
        return Err(ApiError::validation(
            "new_password",
            "Choose a password you are not using now.",
        ));
    }
    let current_hash = confirm_password(state, user.id, "current_password", current).await?;
    let hash = state.hasher.hash(new).await?;
    let mut transaction = db::begin_write(&state.db).await?;
    session::ensure_active(&mut transaction, user.session_id).await?;
    let changed = sqlx::query(
        "UPDATE users SET password_hash = ?, must_change_password = 0, updated_at = ?
         WHERE id = ? AND password_hash = ?",
    )
    .bind(hash)
    .bind(Timestamp::now())
    .bind(user.id)
    .bind(current_hash)
    .execute(&mut *transaction)
    .await?;
    if changed.rows_affected() == 0 {
        return Err(ApiError::Unauthenticated);
    }
    session::revoke_others(&mut *transaction, user.id, user.session_id).await?;
    transaction.commit().await?;
    Ok(())
}
