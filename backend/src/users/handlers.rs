use axum::{extract::State, http::StatusCode};

use super::{
    model::{
        Account, CreateAccount, CreatedAccount, Profile, TemporaryPassword, UpdateAccount,
        UpdateProfile,
    },
    service,
};
use crate::{
    api::AppState,
    auth::{AdminUser, CurrentUser, PendingUser},
    error::{ApiError, ApiResult},
    extract::{Json, Path},
};

#[utoipa::path(get, path = "/me", responses((status = 200, body = Profile)))]
pub async fn get_profile(
    State(state): State<AppState>,
    PendingUser(user): PendingUser,
) -> ApiResult<Json<Profile>> {
    Ok(Json(service::profile(&state.db, user.id).await?))
}

#[utoipa::path(patch, path = "/me", request_body = UpdateProfile, responses((status = 200, body = Profile)))]
pub async fn update_profile(
    State(state): State<AppState>,
    user: CurrentUser,
    Json(changes): Json<UpdateProfile>,
) -> ApiResult<Json<Profile>> {
    Ok(Json(
        service::update_profile(&state.db, user.id, changes).await?,
    ))
}

#[utoipa::path(get, path = "/admin/users", responses((status = 200, body = Vec<Account>)))]
pub async fn list_accounts(
    State(state): State<AppState>,
    _: AdminUser,
) -> ApiResult<Json<Vec<Account>>> {
    Ok(Json(service::list_accounts(&state.db).await?))
}

#[utoipa::path(post, path = "/admin/users", request_body = CreateAccount, responses((status = 201, body = CreatedAccount)))]
pub async fn create_account(
    State(state): State<AppState>,
    _: AdminUser,
    Json(request): Json<CreateAccount>,
) -> ApiResult<(StatusCode, Json<CreatedAccount>)> {
    let (account, temporary_password) = service::create_account(&state, request).await?;
    Ok((
        StatusCode::CREATED,
        Json(CreatedAccount {
            account,
            temporary_password,
        }),
    ))
}

#[utoipa::path(patch, path = "/admin/users/{id}", params(("id" = i64, Path)), request_body = UpdateAccount, responses((status = 200, body = Account)))]
pub async fn update_account(
    State(state): State<AppState>,
    AdminUser(admin): AdminUser,
    Path(id): Path<i64>,
    Json(changes): Json<UpdateAccount>,
) -> ApiResult<Json<Account>> {
    if id == admin.id {
        return Err(ApiError::Conflict(
            "You cannot change your own role or access.",
        ));
    }
    Ok(Json(service::update_account(&state.db, id, changes).await?))
}

#[utoipa::path(post, path = "/admin/users/{id}/reset-password", params(("id" = i64, Path)), responses((status = 200, body = TemporaryPassword)))]
pub async fn reset_password(
    State(state): State<AppState>,
    AdminUser(admin): AdminUser,
    Path(id): Path<i64>,
) -> ApiResult<Json<TemporaryPassword>> {
    if id == admin.id {
        return Err(ApiError::Conflict(
            "Change your own password in your settings.",
        ));
    }
    Ok(Json(TemporaryPassword {
        temporary_password: service::reset_password(&state, id).await?,
    }))
}

#[utoipa::path(delete, path = "/admin/users/{id}/mfa", params(("id" = i64, Path)), responses((status = 204)))]
pub async fn reset_mfa(
    State(state): State<AppState>,
    AdminUser(admin): AdminUser,
    Path(id): Path<i64>,
) -> ApiResult<StatusCode> {
    if id == admin.id {
        return Err(ApiError::Conflict(
            "Turn off your own two-factor authentication in your settings.",
        ));
    }
    service::reset_mfa(&state.db, id).await?;
    Ok(StatusCode::NO_CONTENT)
}
