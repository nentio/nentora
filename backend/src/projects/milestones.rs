use sqlx::{FromRow, SqliteConnection, SqlitePool, types::Json};
use time::Date;

use super::{
    model::{CreateMilestone, MoveMilestone, Project, UpdateMilestone},
    service::load_visible,
};
use crate::{
    db,
    error::{ApiError, ApiResult},
    timestamp::Timestamp,
    validate,
};

#[derive(FromRow)]
struct MilestoneRow {
    project_id: i64,
    name: String,
    description: String,
    target_date: Option<Date>,
    completed_at: Option<Timestamp>,
}

async fn load(connection: &mut SqliteConnection, user_id: i64, id: i64) -> ApiResult<MilestoneRow> {
    Ok(sqlx::query_as(
        "SELECT milestone.project_id, milestone.name, milestone.description, milestone.target_date,
                milestone.completed_at
         FROM milestones AS milestone JOIN projects ON projects.id = milestone.project_id
         WHERE milestone.id = ? AND (projects.owner_id IS NULL OR projects.owner_id = ?)",
    )
    .bind(id)
    .bind(user_id)
    .fetch_one(connection)
    .await?)
}

pub async fn create(
    pool: &SqlitePool,
    user_id: i64,
    project_id: i64,
    request: CreateMilestone,
) -> ApiResult<Project> {
    let name = validate::required_text("name", &request.name, validate::NAME_LENGTH)?;
    let description = validate::optional_text(
        "description",
        &request.description,
        validate::DESCRIPTION_LENGTH,
    )?;
    let target_date = validate::date("target_date", request.target_date)?;
    let mut transaction = db::begin_write(pool).await?;
    load_visible(&mut transaction, user_id, project_id).await?;
    sqlx::query(
        "INSERT INTO milestones (project_id, name, description, target_date, position, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4,
             (SELECT coalesce(max(position), 0) + 1 FROM milestones WHERE project_id = ?1), ?5, ?5)",
    )
    .bind(project_id)
    .bind(name)
    .bind(description)
    .bind(target_date)
    .bind(Timestamp::now())
    .execute(&mut *transaction)
    .await?;
    let project = load_visible(&mut transaction, user_id, project_id).await?;
    transaction.commit().await?;
    Ok(project)
}

pub async fn update(
    pool: &SqlitePool,
    user_id: i64,
    id: i64,
    changes: UpdateMilestone,
) -> ApiResult<Project> {
    let mut transaction = db::begin_write(pool).await?;
    let current = load(&mut transaction, user_id, id).await?;
    let now = Timestamp::now();
    let name = changes.name.unwrap_or(current.name);
    let description = changes.description.unwrap_or(current.description);
    let target_date = changes.target_date.unwrap_or(current.target_date);
    let completed_at = match changes.completed {
        Some(true) => current.completed_at.or(Some(now)),
        Some(false) => None,
        None => current.completed_at,
    };
    sqlx::query(
        "UPDATE milestones SET name = ?, description = ?, target_date = ?, completed_at = ?, updated_at = ?
         WHERE id = ?",
    )
    .bind(validate::required_text("name", &name, validate::NAME_LENGTH)?)
    .bind(validate::optional_text("description", &description, validate::DESCRIPTION_LENGTH)?)
    .bind(validate::date("target_date", target_date)?)
    .bind(completed_at)
    .bind(now)
    .bind(id)
    .execute(&mut *transaction)
    .await?;
    let project = load_visible(&mut transaction, user_id, current.project_id).await?;
    transaction.commit().await?;
    Ok(project)
}

pub async fn delete(pool: &SqlitePool, user_id: i64, id: i64) -> ApiResult<Project> {
    let mut transaction = db::begin_write(pool).await?;
    let milestone = load(&mut transaction, user_id, id).await?;
    sqlx::query("UPDATE project_items SET milestone_id = NULL WHERE milestone_id = ?")
        .bind(id)
        .execute(&mut *transaction)
        .await?;
    sqlx::query("DELETE FROM milestones WHERE id = ?")
        .bind(id)
        .execute(&mut *transaction)
        .await?;
    let project = load_visible(&mut transaction, user_id, milestone.project_id).await?;
    transaction.commit().await?;
    Ok(project)
}

pub async fn reorder(
    pool: &SqlitePool,
    user_id: i64,
    id: i64,
    request: MoveMilestone,
) -> ApiResult<Project> {
    let mut transaction = db::begin_write(pool).await?;
    let milestone = load(&mut transaction, user_id, id).await?;
    let others: Vec<i64> = sqlx::query_scalar(
        "SELECT id FROM milestones WHERE project_id = ? AND id <> ? ORDER BY position",
    )
    .bind(milestone.project_id)
    .bind(id)
    .fetch_all(&mut *transaction)
    .await?;
    let order = db::insert_after(others, id, request.after_id)
        .ok_or(ApiError::Conflict("The list changed. Try the move again."))?;
    sqlx::query(
        "UPDATE milestones SET position = entry.key + 1
         FROM json_each(?) AS entry WHERE milestones.id = entry.value",
    )
    .bind(Json(order))
    .execute(&mut *transaction)
    .await?;
    let project = load_visible(&mut transaction, user_id, milestone.project_id).await?;
    transaction.commit().await?;
    Ok(project)
}
