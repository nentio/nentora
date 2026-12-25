use axum::{extract::State, http::StatusCode};
use axum_extra::extract::cookie::CookieJar;
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

use super::{
    extract::{ClientAddress, CurrentUser, PendingUser, UserAgent},
    mfa,
    rate_limit::Key,
    service::{self, Credentials},
    session::{self, Session},
};
use crate::{
    api::AppState,
    db,
    error::{ApiError, ApiResult},
    extract::{Json, Path},
    users::{self, Profile},
};

#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct LoginRequest {
    username: String,
    password: String,
    code: Option<String>,
}

#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct ChangePasswordRequest {
    current_password: String,
    new_password: String,
}

#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct PasswordConfirmation {
    password: String,
}

#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct EnableMfaRequest {
    code: String,
}

#[derive(Serialize, ToSchema)]
pub struct MfaSetup {
    secret: String,
    qr_png_base64: String,
}

#[derive(Serialize, ToSchema)]
pub struct RecoveryCodes {
    codes: Vec<String>,
}

#[utoipa::path(post, path = "/auth/login", request_body = LoginRequest, responses((status = 200, body = Profile)))]
pub async fn login(
    State(state): State<AppState>,
    ClientAddress(address): ClientAddress,
    UserAgent(user_agent): UserAgent,
    jar: CookieJar,
    Json(request): Json<LoginRequest>,
) -> ApiResult<(CookieJar, Json<Profile>)> {
    let credentials = Credentials {
        username: request.username,
        password: request.password,
        code: request.code,
    };
    let (user_id, token) = service::login(&state, credentials, address, &user_agent).await?;
    if let Some(previous) = jar.get(session::cookie_name(&state.config)) {
        session::revoke_token(&state.db, previous.value()).await?;
    }
    let profile = users::profile(&state.db, user_id).await?;
    Ok((
        session::add_cookie(jar, &state.config, token),
        Json(profile),
    ))
}

#[utoipa::path(post, path = "/auth/logout", responses((status = 204)))]
pub async fn logout(
    State(state): State<AppState>,
    jar: CookieJar,
) -> ApiResult<(CookieJar, StatusCode)> {
    if let Some(cookie) = jar.get(session::cookie_name(&state.config)) {
        session::revoke_token(&state.db, cookie.value()).await?;
    }
    Ok((
        session::remove_cookie(jar, &state.config),
        StatusCode::NO_CONTENT,
    ))
}

#[utoipa::path(post, path = "/me/password", request_body = ChangePasswordRequest, responses((status = 204)))]
pub async fn change_password(
    State(state): State<AppState>,
    PendingUser(user): PendingUser,
    Json(request): Json<ChangePasswordRequest>,
) -> ApiResult<StatusCode> {
    service::change_password(
        &state,
        &user,
        request.current_password,
        request.new_password,
    )
    .await?;
    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(get, path = "/me/sessions", responses((status = 200, body = Vec<Session>)))]
pub async fn list_sessions(
    State(state): State<AppState>,
    user: CurrentUser,
) -> ApiResult<Json<Vec<Session>>> {
    Ok(Json(
        session::list(&state.db, user.id, user.session_id).await?,
    ))
}

#[utoipa::path(delete, path = "/me/sessions", responses((status = 204)))]
pub async fn revoke_other_sessions(
    State(state): State<AppState>,
    user: CurrentUser,
) -> ApiResult<StatusCode> {
    session::revoke_others(&state.db, user.id, user.session_id).await?;
    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(delete, path = "/me/sessions/{id}", params(("id" = i64, Path)), responses((status = 204)))]
pub async fn revoke_session(
    State(state): State<AppState>,
    user: CurrentUser,
    Path(id): Path<i64>,
) -> ApiResult<StatusCode> {
    if session::revoke(&state.db, user.id, id).await? {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::NotFound)
    }
}

#[utoipa::path(post, path = "/me/mfa", request_body = PasswordConfirmation, responses((status = 200, body = MfaSetup)))]
pub async fn start_mfa_setup(
    State(state): State<AppState>,
    user: CurrentUser,
    Json(request): Json<PasswordConfirmation>,
) -> ApiResult<Json<MfaSetup>> {
    service::confirm_password(&state, user.id, "password", request.password).await?;
    let setup = mfa::start_setup(&state.db, user.id, &user.username).await?;
    Ok(Json(MfaSetup {
        secret: setup.secret,
        qr_png_base64: setup.qr_png_base64,
    }))
}

#[utoipa::path(post, path = "/me/mfa/enable", request_body = EnableMfaRequest, responses((status = 200, body = RecoveryCodes)))]
pub async fn enable_mfa(
    State(state): State<AppState>,
    user: CurrentUser,
    Json(request): Json<EnableMfaRequest>,
) -> ApiResult<Json<RecoveryCodes>> {
    let key = Key::Mfa(user.id);
    state.limiter.record(key.clone())?;
    let codes = mfa::enable(&state.db, &user, &request.code).await?;
    state.limiter.clear(&key);
    Ok(Json(RecoveryCodes { codes }))
}

#[utoipa::path(delete, path = "/me/mfa", request_body = PasswordConfirmation, responses((status = 204)))]
pub async fn disable_mfa(
    State(state): State<AppState>,
    user: CurrentUser,
    Json(request): Json<PasswordConfirmation>,
) -> ApiResult<StatusCode> {
    service::confirm_password(&state, user.id, "password", request.password).await?;
    let mut transaction = db::begin_write(&state.db).await?;
    session::ensure_active(&mut transaction, user.session_id).await?;
    mfa::disable(&mut transaction, user.id).await?;
    session::revoke_others(&mut *transaction, user.id, user.session_id).await?;
    transaction.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(post, path = "/me/mfa/recovery-codes", request_body = PasswordConfirmation, responses((status = 200, body = RecoveryCodes)))]
pub async fn regenerate_recovery_codes(
    State(state): State<AppState>,
    user: CurrentUser,
    Json(request): Json<PasswordConfirmation>,
) -> ApiResult<Json<RecoveryCodes>> {
    service::confirm_password(&state, user.id, "password", request.password).await?;
    if !mfa::is_enabled(&state.db, user.id).await? {
        return Err(ApiError::Conflict("Two-factor authentication is off."));
    }
    let mut transaction = db::begin_write(&state.db).await?;
    session::ensure_active(&mut transaction, user.session_id).await?;
    let codes = mfa::replace_recovery_codes(&mut transaction, user.id).await?;
    transaction.commit().await?;
    Ok(Json(RecoveryCodes { codes }))
}
