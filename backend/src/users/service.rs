use sqlx::{SqliteExecutor, SqlitePool};

use super::model::{Account, CreateAccount, Profile, Role, UpdateAccount, UpdateProfile};
use crate::{
    api::AppState,
    auth::{
        self,
        password::{self, Hasher},
    },
    db,
    error::{ApiError, ApiResult},
    timestamp::Timestamp,
    validate,
};

pub async fn profile(pool: &SqlitePool, id: i64) -> ApiResult<Profile> {
    Ok(sqlx::query_as(
        "SELECT id, username, display_name, role, theme, week_start,
                totp_secret IS NOT NULL AS mfa_enabled, must_change_password
         FROM users WHERE id = ?",
    )
    .bind(id)
    .fetch_one(pool)
    .await?)
}

pub async fn update_profile(
    pool: &SqlitePool,
    id: i64,
    changes: UpdateProfile,
) -> ApiResult<Profile> {
    let display_name = changes
        .display_name
        .map(|name| validate::required_text("display_name", &name, validate::NAME_LENGTH))
        .transpose()?;
    sqlx::query(
        "UPDATE users SET display_name = coalesce(?, display_name), theme = coalesce(?, theme),
                week_start = coalesce(?, week_start), updated_at = ?
         WHERE id = ?",
    )
    .bind(display_name)
    .bind(changes.theme)
    .bind(changes.week_start)
    .bind(Timestamp::now())
    .bind(id)
    .execute(pool)
    .await?;
    profile(pool, id).await
}

pub async fn list_accounts(pool: &SqlitePool) -> ApiResult<Vec<Account>> {
    Ok(sqlx::query_as(
        "SELECT id, username, display_name, role, totp_secret IS NOT NULL AS mfa_enabled,
                must_change_password, disabled_at, created_at
         FROM users ORDER BY disabled_at IS NOT NULL, display_name COLLATE NOCASE",
    )
    .fetch_all(pool)
    .await?)
}

async fn account(executor: impl SqliteExecutor<'_>, id: i64) -> ApiResult<Account> {
    Ok(sqlx::query_as(
        "SELECT id, username, display_name, role, totp_secret IS NOT NULL AS mfa_enabled,
                must_change_password, disabled_at, created_at
         FROM users WHERE id = ?",
    )
    .bind(id)
    .fetch_one(executor)
    .await?)
}

struct NewUser<'a> {
    username: &'a str,
    display_name: &'a str,
    role: Role,
    password_hash: String,
    must_change_password: bool,
}

async fn insert(pool: &SqlitePool, user: NewUser<'_>) -> ApiResult<i64> {
    let now = Timestamp::now();
    let result = sqlx::query(
        "INSERT INTO users (username, display_name, role, password_hash, must_change_password, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(user.username)
    .bind(user.display_name)
    .bind(user.role)
    .bind(user.password_hash)
    .bind(user.must_change_password)
    .bind(now)
    .bind(now)
    .execute(pool)
    .await;
    match result {
        Ok(result) => Ok(result.last_insert_rowid()),
        Err(sqlx::Error::Database(error)) if error.is_unique_violation() => Err(
            ApiError::validation("username", "That username is already taken."),
        ),
        Err(error) => Err(error.into()),
    }
}

fn username(value: &str) -> ApiResult<String> {
    let value = value.trim().to_lowercase();
    let allowed = |character: char| character.is_ascii_alphanumeric() || "._-".contains(character);
    if !(2..=32).contains(&value.len()) || !value.chars().all(allowed) {
        return Err(ApiError::validation(
            "username",
            "Use 2 to 32 letters, digits, dots, hyphens, or underscores.",
        ));
    }
    Ok(value)
}

pub async fn ensure_admin(pool: &SqlitePool, name: &str, password: &str) -> anyhow::Result<()> {
    let display_name = name.trim();
    let name = username(name)?;
    let exists: bool = sqlx::query_scalar("SELECT EXISTS (SELECT 1 FROM users WHERE username = ?)")
        .bind(&name)
        .fetch_one(pool)
        .await?;
    if exists {
        return Ok(());
    }
    password::check_strength("password", password, &name)?;
    let password_hash = Hasher::default().hash(password.to_owned()).await?;
    insert(
        pool,
        NewUser {
            username: &name,
            display_name,
            role: Role::Admin,
            password_hash,
            must_change_password: false,
        },
    )
    .await?;
    tracing::info!("created the configured administrator");
    Ok(())
}

pub async fn has_active_admin(executor: impl SqliteExecutor<'_>) -> ApiResult<bool> {
    Ok(sqlx::query_scalar(
        "SELECT EXISTS (SELECT 1 FROM users WHERE role = 'admin' AND disabled_at IS NULL)",
    )
    .fetch_one(executor)
    .await?)
}

pub async fn create_account(
    state: &AppState,
    request: CreateAccount,
) -> ApiResult<(Account, String)> {
    let name = username(&request.username)?;
    let display_name =
        validate::required_text("display_name", &request.display_name, validate::NAME_LENGTH)?;
    let temporary_password = password::generate_temporary();
    let password_hash = state.hasher.hash(temporary_password.clone()).await?;
    let id = insert(
        &state.db,
        NewUser {
            username: &name,
            display_name: &display_name,
            role: request.role,
            password_hash,
            must_change_password: true,
        },
    )
    .await?;
    Ok((account(&state.db, id).await?, temporary_password))
}

pub async fn update_account(
    pool: &SqlitePool,
    id: i64,
    changes: UpdateAccount,
) -> ApiResult<Account> {
    let mut transaction = db::begin_write(pool).await?;
    let current = account(&mut *transaction, id).await?;
    let role = changes.role.unwrap_or(current.role);
    let now = Timestamp::now();
    let disabled_at = match changes.disabled {
        Some(true) => current.disabled_at.or(Some(now)),
        Some(false) => None,
        None => current.disabled_at,
    };
    sqlx::query("UPDATE users SET role = ?, disabled_at = ?, updated_at = ? WHERE id = ?")
        .bind(role)
        .bind(disabled_at)
        .bind(now)
        .bind(id)
        .execute(&mut *transaction)
        .await?;
    if !has_active_admin(&mut *transaction).await? {
        return Err(ApiError::Conflict(
            "Nentora needs at least one active administrator.",
        ));
    }
    if disabled_at.is_some() {
        auth::revoke_all_sessions(&mut *transaction, id).await?;
    }
    let updated = account(&mut *transaction, id).await?;
    transaction.commit().await?;
    Ok(updated)
}

pub async fn reset_password(state: &AppState, id: i64) -> ApiResult<String> {
    let temporary_password = password::generate_temporary();
    let password_hash = state.hasher.hash(temporary_password.clone()).await?;
    let mut transaction = db::begin_write(&state.db).await?;
    let result = sqlx::query(
        "UPDATE users SET password_hash = ?, must_change_password = 1, updated_at = ? WHERE id = ?",
    )
    .bind(password_hash)
    .bind(Timestamp::now())
    .bind(id)
    .execute(&mut *transaction)
    .await?;
    if result.rows_affected() == 0 {
        return Err(ApiError::NotFound);
    }
    auth::revoke_all_sessions(&mut *transaction, id).await?;
    transaction.commit().await?;
    Ok(temporary_password)
}

pub async fn reset_mfa(pool: &SqlitePool, id: i64) -> ApiResult<()> {
    let mut transaction = db::begin_write(pool).await?;
    account(&mut *transaction, id).await?;
    auth::mfa::disable(&mut transaction, id).await?;
    auth::revoke_all_sessions(&mut *transaction, id).await?;
    transaction.commit().await?;
    Ok(())
}
