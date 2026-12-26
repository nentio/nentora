use axum::{extract::State, http::StatusCode};

use super::{
    model::{CompleteTask, CompletedPage, CompletedQuery, CreateTask, MoveTask, Task, UpdateTask},
    service,
};
use crate::{
    api::AppState,
    auth::CurrentUser,
    error::ApiResult,
    extract::{Json, Path, Query},
};

#[utoipa::path(get, path = "/tasks", responses((status = 200, body = Vec<Task>)))]
pub async fn list_open_tasks(
    State(state): State<AppState>,
    user: CurrentUser,
) -> ApiResult<Json<Vec<Task>>> {
    Ok(Json(service::list_open(&state.db, user.id).await?))
}

#[utoipa::path(get, path = "/tasks/completed", params(CompletedQuery), responses((status = 200, body = CompletedPage)))]
pub async fn list_completed_tasks(
    State(state): State<AppState>,
    user: CurrentUser,
    Query(query): Query<CompletedQuery>,
) -> ApiResult<Json<CompletedPage>> {
    Ok(Json(
        service::list_completed(&state.db, user.id, query).await?,
    ))
}

#[utoipa::path(get, path = "/personal/items/{id}/tasks", params(("id" = i64, Path)), responses((status = 200, body = Vec<Task>)))]
pub async fn list_item_tasks(
    State(state): State<AppState>,
    user: CurrentUser,
    Path(id): Path<i64>,
) -> ApiResult<Json<Vec<Task>>> {
    Ok(Json(service::list_for_item(&state.db, user.id, id).await?))
}

#[utoipa::path(post, path = "/tasks", request_body = CreateTask, responses((status = 201, body = Task)))]
pub async fn create_task(
    State(state): State<AppState>,
    user: CurrentUser,
    Json(request): Json<CreateTask>,
) -> ApiResult<(StatusCode, Json<Task>)> {
    let task = service::create(&state.db, user.id, request).await?;
    Ok((StatusCode::CREATED, Json(task)))
}

#[utoipa::path(get, path = "/tasks/{id}", params(("id" = i64, Path)), responses((status = 200, body = Task)))]
pub async fn get_task(
    State(state): State<AppState>,
    user: CurrentUser,
    Path(id): Path<i64>,
) -> ApiResult<Json<Task>> {
    Ok(Json(service::get(&state.db, user.id, id).await?))
}

#[utoipa::path(patch, path = "/tasks/{id}", params(("id" = i64, Path)), request_body = UpdateTask, responses((status = 200, body = Task)))]
pub async fn update_task(
    State(state): State<AppState>,
    user: CurrentUser,
    Path(id): Path<i64>,
    Json(changes): Json<UpdateTask>,
) -> ApiResult<Json<Task>> {
    Ok(Json(
        service::update(&state.db, user.id, id, changes).await?,
    ))
}

#[utoipa::path(delete, path = "/tasks/{id}", params(("id" = i64, Path)), responses((status = 204)))]
pub async fn delete_task(
    State(state): State<AppState>,
    user: CurrentUser,
    Path(id): Path<i64>,
) -> ApiResult<StatusCode> {
    service::delete(&state.db, user.id, id).await?;
    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(post, path = "/tasks/{id}/complete", params(("id" = i64, Path)), request_body = CompleteTask, responses((status = 200, body = Task)))]
pub async fn complete_task(
    State(state): State<AppState>,
    user: CurrentUser,
    Path(id): Path<i64>,
    Json(request): Json<CompleteTask>,
) -> ApiResult<Json<Task>> {
    Ok(Json(
        service::complete(&state.db, user.id, id, request.today).await?,
    ))
}

#[utoipa::path(post, path = "/tasks/{id}/reopen", params(("id" = i64, Path)), responses((status = 200, body = Task)))]
pub async fn reopen_task(
    State(state): State<AppState>,
    user: CurrentUser,
    Path(id): Path<i64>,
) -> ApiResult<Json<Task>> {
    Ok(Json(service::reopen(&state.db, user.id, id).await?))
}

#[utoipa::path(post, path = "/tasks/{id}/move", params(("id" = i64, Path)), request_body = MoveTask, responses((status = 200, body = Task)))]
pub async fn move_task(
    State(state): State<AppState>,
    user: CurrentUser,
    Path(id): Path<i64>,
    Json(request): Json<MoveTask>,
) -> ApiResult<Json<Task>> {
    Ok(Json(
        service::move_task(&state.db, user.id, id, request).await?,
    ))
}
