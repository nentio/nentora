use axum_extra::extract::cookie::{Cookie, CookieJar, SameSite};
use rand::{TryRng, rngs::SysRng};
use serde::Serialize;
use sha2::{Digest, Sha256};
use sqlx::{FromRow, SqliteConnection, SqliteExecutor, SqlitePool};
use time::{Duration, OffsetDateTime};
use utoipa::ToSchema;

use crate::{
    config::Config,
    error::{ApiError, ApiResult},
    timestamp::Timestamp,
    users::Role,
};

const ABSOLUTE_LIFETIME: Duration = Duration::days(30);
const IDLE_LIFETIME: Duration = Duration::days(7);
const TOUCH_INTERVAL: Duration = Duration::minutes(5);
const USER_AGENT_LENGTH: usize = 300;

#[derive(Serialize, ToSchema)]
pub struct Session {
    pub id: i64,
    pub user_agent: String,
    pub created_at: Timestamp,
    pub last_seen_at: Timestamp,
    pub current: bool,
}

#[derive(FromRow)]
pub struct ActiveSession {
    pub session_id: i64,
    pub user_id: i64,
    pub username: String,
    pub role: Role,
    pub must_change_password: bool,
    last_seen_at: Timestamp,
}

pub fn cookie_name(config: &Config) -> &'static str {
    if config.secure_cookies {
        "__Host-nentora_session"
    } else {
        "nentora_session"
    }
}

fn cookie(config: &Config, value: String) -> Cookie<'static> {
    Cookie::build((cookie_name(config), value))
        .path("/")
        .http_only(true)
        .secure(config.secure_cookies)
        .same_site(SameSite::Strict)
        .build()
}

pub fn add_cookie(jar: CookieJar, config: &Config, token: String) -> CookieJar {
    let mut cookie = cookie(config, token);
    cookie.set_max_age(ABSOLUTE_LIFETIME);
    jar.add(cookie)
}

pub fn remove_cookie(jar: CookieJar, config: &Config) -> CookieJar {
    let mut cookie = cookie(config, String::new());
    cookie.make_removal();
    jar.add(cookie)
}

fn hash_token(token: &str) -> Vec<u8> {
    Sha256::digest(token.as_bytes()).to_vec()
}

pub async fn create(
    connection: &mut SqliteConnection,
    user_id: i64,
    user_agent: &str,
) -> ApiResult<String> {
    let mut bytes = [0_u8; 32];
    SysRng
        .try_fill_bytes(&mut bytes)
        .map_err(anyhow::Error::from)?;
    let token: String = bytes.iter().map(|byte| format!("{byte:02x}")).collect();
    let user_agent: String = user_agent.chars().take(USER_AGENT_LENGTH).collect();
    let now = OffsetDateTime::now_utc();
    sqlx::query("DELETE FROM sessions WHERE expires_at <= ? OR last_seen_at <= ?")
        .bind(Timestamp(now))
        .bind(Timestamp(now - IDLE_LIFETIME))
        .execute(&mut *connection)
        .await?;
    sqlx::query(
        "INSERT INTO sessions (token_hash, user_id, user_agent, created_at, last_seen_at, expires_at)
         VALUES (?, ?, ?, ?, ?, ?)",
    )
    .bind(hash_token(&token))
    .bind(user_id)
    .bind(user_agent)
    .bind(Timestamp(now))
    .bind(Timestamp(now))
    .bind(Timestamp(now + ABSOLUTE_LIFETIME))
    .execute(connection)
    .await?;
    Ok(token)
}

pub async fn find_active(pool: &SqlitePool, token: &str) -> ApiResult<Option<ActiveSession>> {
    let now = OffsetDateTime::now_utc();
    let session: Option<ActiveSession> = sqlx::query_as(
        "SELECT sessions.id AS session_id, users.id AS user_id, users.username, users.role,
                users.must_change_password, sessions.last_seen_at
         FROM sessions JOIN users ON users.id = sessions.user_id
         WHERE sessions.token_hash = ? AND sessions.expires_at > ? AND sessions.last_seen_at > ?
           AND users.disabled_at IS NULL",
    )
    .bind(hash_token(token))
    .bind(Timestamp(now))
    .bind(Timestamp(now - IDLE_LIFETIME))
    .fetch_optional(pool)
    .await?;
    if let Some(session) = &session
        && now - session.last_seen_at.0 > TOUCH_INTERVAL
    {
        sqlx::query("UPDATE sessions SET last_seen_at = ? WHERE id = ?")
            .bind(Timestamp(now))
            .bind(session.session_id)
            .execute(pool)
            .await?;
    }
    Ok(session)
}

pub async fn list(pool: &SqlitePool, user_id: i64, current_id: i64) -> ApiResult<Vec<Session>> {
    #[derive(FromRow)]
    struct Row {
        id: i64,
        user_agent: String,
        created_at: Timestamp,
        last_seen_at: Timestamp,
    }
    let now = OffsetDateTime::now_utc();
    let rows: Vec<Row> = sqlx::query_as(
        "SELECT id, user_agent, created_at, last_seen_at FROM sessions
         WHERE user_id = ? AND expires_at > ? AND last_seen_at > ? ORDER BY last_seen_at DESC",
    )
    .bind(user_id)
    .bind(Timestamp(now))
    .bind(Timestamp(now - IDLE_LIFETIME))
    .fetch_all(pool)
    .await?;
    Ok(rows
        .into_iter()
        .map(|row| Session {
            current: row.id == current_id,
            id: row.id,
            user_agent: row.user_agent,
            created_at: row.created_at,
            last_seen_at: row.last_seen_at,
        })
        .collect())
}

pub async fn revoke(pool: &SqlitePool, user_id: i64, session_id: i64) -> ApiResult<bool> {
    let result = sqlx::query("DELETE FROM sessions WHERE id = ? AND user_id = ?")
        .bind(session_id)
        .bind(user_id)
        .execute(pool)
        .await?;
    Ok(result.rows_affected() > 0)
}

pub async fn revoke_token(pool: &SqlitePool, token: &str) -> ApiResult<()> {
    sqlx::query("DELETE FROM sessions WHERE token_hash = ?")
        .bind(hash_token(token))
        .execute(pool)
        .await?;
    Ok(())
}

pub async fn ensure_active(connection: &mut SqliteConnection, session_id: i64) -> ApiResult<()> {
    let active: bool = sqlx::query_scalar("SELECT EXISTS (SELECT 1 FROM sessions WHERE id = ?)")
        .bind(session_id)
        .fetch_one(connection)
        .await?;
    if active {
        Ok(())
    } else {
        Err(ApiError::Unauthenticated)
    }
}

pub async fn revoke_others(
    executor: impl SqliteExecutor<'_>,
    user_id: i64,
    current_id: i64,
) -> ApiResult<()> {
    sqlx::query("DELETE FROM sessions WHERE user_id = ? AND id <> ?")
        .bind(user_id)
        .bind(current_id)
        .execute(executor)
        .await?;
    Ok(())
}

pub async fn revoke_all(executor: impl SqliteExecutor<'_>, user_id: i64) -> ApiResult<()> {
    sqlx::query("DELETE FROM sessions WHERE user_id = ?")
        .bind(user_id)
        .execute(executor)
        .await?;
    Ok(())
}
