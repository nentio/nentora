use axum::{extract::State, http::StatusCode};

use super::{
    items, milestones,
    model::{
        CreateItem, CreateMilestone, CreateProject, Item, MoveItem, MoveMilestone, PersonalItem,
        Project, ProjectPlan, UpdateItem, UpdateMilestone, UpdateProject,
    },
    service,
};
use crate::{
    api::AppState,
    auth::CurrentUser,
    error::ApiResult,
    extract::{Json, Path},
};

#[utoipa::path(get, path = "/projects", responses((status = 200, body = Vec<Project>)))]
pub async fn list_projects(
    State(state): State<AppState>,
    _: CurrentUser,
) -> ApiResult<Json<Vec<Project>>> {
    Ok(Json(service::list(&state.db, None).await?))
}

#[utoipa::path(post, path = "/projects", request_body = CreateProject, responses((status = 201, body = Project)))]
pub async fn create_project(
    State(state): State<AppState>,
    user: CurrentUser,
    Json(request): Json<CreateProject>,
) -> ApiResult<(StatusCode, Json<Project>)> {
    let created = service::create(&state.db, user.id, None, request).await?;
    Ok((StatusCode::CREATED, Json(created)))
}

#[utoipa::path(get, path = "/personal/projects", responses((status = 200, body = Vec<Project>)))]
pub async fn list_personal_projects(
    State(state): State<AppState>,
    user: CurrentUser,
) -> ApiResult<Json<Vec<Project>>> {
    Ok(Json(service::list(&state.db, Some(user.id)).await?))
}

#[utoipa::path(post, path = "/personal/projects", request_body = CreateProject, responses((status = 201, body = Project)))]
pub async fn create_personal_project(
    State(state): State<AppState>,
    user: CurrentUser,
    Json(request): Json<CreateProject>,
) -> ApiResult<(StatusCode, Json<Project>)> {
    let created = service::create(&state.db, user.id, Some(user.id), request).await?;
    Ok((StatusCode::CREATED, Json(created)))
}

#[utoipa::path(get, path = "/personal/items", responses((status = 200, body = Vec<PersonalItem>)))]
pub async fn list_personal_items(
    State(state): State<AppState>,
    user: CurrentUser,
) -> ApiResult<Json<Vec<PersonalItem>>> {
    Ok(Json(items::list_personal(&state.db, user.id).await?))
}

#[utoipa::path(get, path = "/projects/{id}", params(("id" = i64, Path)), responses((status = 200, body = ProjectPlan)))]
pub async fn get_project(
    State(state): State<AppState>,
    user: CurrentUser,
    Path(id): Path<i64>,
) -> ApiResult<Json<ProjectPlan>> {
    Ok(Json(service::plan(&state.db, user.id, id).await?))
}

#[utoipa::path(patch, path = "/projects/{id}", params(("id" = i64, Path)), request_body = UpdateProject, responses((status = 200, body = Project)))]
pub async fn update_project(
    State(state): State<AppState>,
    user: CurrentUser,
    Path(id): Path<i64>,
    Json(request): Json<UpdateProject>,
) -> ApiResult<Json<Project>> {
    Ok(Json(
        service::update(&state.db, user.id, id, request).await?,
    ))
}

#[utoipa::path(delete, path = "/projects/{id}", params(("id" = i64, Path)), responses((status = 204)))]
pub async fn delete_project(
    State(state): State<AppState>,
    user: CurrentUser,
    Path(id): Path<i64>,
) -> ApiResult<StatusCode> {
    service::delete(&state.db, user.id, id).await?;
    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(post, path = "/projects/{id}/archive", params(("id" = i64, Path)), responses((status = 200, body = Project)))]
pub async fn archive_project(
    State(state): State<AppState>,
    user: CurrentUser,
    Path(id): Path<i64>,
) -> ApiResult<Json<Project>> {
    Ok(Json(
        service::set_archived(&state.db, user.id, id, true).await?,
    ))
}

#[utoipa::path(post, path = "/projects/{id}/restore", params(("id" = i64, Path)), responses((status = 200, body = Project)))]
pub async fn restore_project(
    State(state): State<AppState>,
    user: CurrentUser,
    Path(id): Path<i64>,
) -> ApiResult<Json<Project>> {
    Ok(Json(
        service::set_archived(&state.db, user.id, id, false).await?,
    ))
}

#[utoipa::path(post, path = "/projects/{id}/milestones", params(("id" = i64, Path)), request_body = CreateMilestone, responses((status = 201, body = Project)))]
pub async fn create_milestone(
    State(state): State<AppState>,
    user: CurrentUser,
    Path(id): Path<i64>,
    Json(request): Json<CreateMilestone>,
) -> ApiResult<(StatusCode, Json<Project>)> {
    let created = milestones::create(&state.db, user.id, id, request).await?;
    Ok((StatusCode::CREATED, Json(created)))
}

#[utoipa::path(patch, path = "/milestones/{id}", params(("id" = i64, Path)), request_body = UpdateMilestone, responses((status = 200, body = Project)))]
pub async fn update_milestone(
    State(state): State<AppState>,
    user: CurrentUser,
    Path(id): Path<i64>,
    Json(request): Json<UpdateMilestone>,
) -> ApiResult<Json<Project>> {
    Ok(Json(
        milestones::update(&state.db, user.id, id, request).await?,
    ))
}

#[utoipa::path(delete, path = "/milestones/{id}", params(("id" = i64, Path)), responses((status = 200, body = Project)))]
pub async fn delete_milestone(
    State(state): State<AppState>,
    user: CurrentUser,
    Path(id): Path<i64>,
) -> ApiResult<Json<Project>> {
    Ok(Json(milestones::delete(&state.db, user.id, id).await?))
}

#[utoipa::path(post, path = "/milestones/{id}/move", params(("id" = i64, Path)), request_body = MoveMilestone, responses((status = 200, body = Project)))]
pub async fn move_milestone(
    State(state): State<AppState>,
    user: CurrentUser,
    Path(id): Path<i64>,
    Json(request): Json<MoveMilestone>,
) -> ApiResult<Json<Project>> {
    Ok(Json(
        milestones::reorder(&state.db, user.id, id, request).await?,
    ))
}

#[utoipa::path(post, path = "/projects/{id}/items", params(("id" = i64, Path)), request_body = CreateItem, responses((status = 201, body = Item)))]
pub async fn create_item(
    State(state): State<AppState>,
    user: CurrentUser,
    Path(id): Path<i64>,
    Json(request): Json<CreateItem>,
) -> ApiResult<(StatusCode, Json<Item>)> {
    let created = items::create(&state.db, user.id, id, request).await?;
    Ok((StatusCode::CREATED, Json(created)))
}

#[utoipa::path(patch, path = "/items/{id}", params(("id" = i64, Path)), request_body = UpdateItem, responses((status = 200, body = Item)))]
pub async fn update_item(
    State(state): State<AppState>,
    user: CurrentUser,
    Path(id): Path<i64>,
    Json(request): Json<UpdateItem>,
) -> ApiResult<Json<Item>> {
    Ok(Json(items::update(&state.db, user.id, id, request).await?))
}

#[utoipa::path(delete, path = "/items/{id}", params(("id" = i64, Path)), responses((status = 204)))]
pub async fn delete_item(
    State(state): State<AppState>,
    user: CurrentUser,
    Path(id): Path<i64>,
) -> ApiResult<StatusCode> {
    items::delete(&state.db, user.id, id).await?;
    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(post, path = "/items/{id}/move", params(("id" = i64, Path)), request_body = MoveItem, responses((status = 200, body = Item)))]
pub async fn move_item(
    State(state): State<AppState>,
    user: CurrentUser,
    Path(id): Path<i64>,
    Json(request): Json<MoveItem>,
) -> ApiResult<Json<Item>> {
    Ok(Json(items::reorder(&state.db, user.id, id, request).await?))
}
