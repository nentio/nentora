use sqlx::{SqliteConnection, SqlitePool, types::Json};

use super::{
    model::{CreateItem, Item, ItemStatus, MoveItem, PersonalItem, UpdateItem},
    service::load_visible,
};
use crate::{
    db,
    error::{ApiError, ApiResult},
    timestamp::Timestamp,
    validate,
};

pub async fn list(connection: &mut SqliteConnection, project_id: i64) -> ApiResult<Vec<Item>> {
    Ok(sqlx::query_as(
        "SELECT item.id, item.project_id, item.milestone_id, item.title, item.description, item.status,
                users.display_name AS creator_name, item.created_at, item.updated_at
         FROM project_items AS item JOIN users ON users.id = item.created_by
         WHERE item.project_id = ? ORDER BY item.position",
    )
    .bind(project_id)
    .fetch_all(connection)
    .await?)
}

pub async fn list_personal(pool: &SqlitePool, owner_id: i64) -> ApiResult<Vec<PersonalItem>> {
    Ok(sqlx::query_as(
        "SELECT item.id, item.project_id, item.milestone_id, item.title, item.status,
                count(task.completed_at) AS completed, count(task.id) AS total
         FROM projects
         JOIN project_items AS item ON item.project_id = projects.id
         LEFT JOIN personal_tasks AS task ON task.item_id = item.id AND NOT EXISTS (
             SELECT 1 FROM personal_tasks AS next
             WHERE next.id = task.next_occurrence_id AND next.item_id = task.item_id
         )
         WHERE projects.owner_id = ?
         GROUP BY item.id ORDER BY item.project_id, item.position",
    )
    .bind(owner_id)
    .fetch_all(pool)
    .await?)
}

pub async fn is_personal(
    connection: &mut SqliteConnection,
    owner_id: i64,
    id: i64,
) -> ApiResult<bool> {
    Ok(sqlx::query_scalar(
        "SELECT EXISTS (
             SELECT 1 FROM project_items AS item JOIN projects ON projects.id = item.project_id
             WHERE item.id = ? AND projects.owner_id = ?
         )",
    )
    .bind(id)
    .bind(owner_id)
    .fetch_one(connection)
    .await?)
}

async fn load(connection: &mut SqliteConnection, user_id: i64, id: i64) -> ApiResult<Item> {
    Ok(sqlx::query_as(
        "SELECT item.id, item.project_id, item.milestone_id, item.title, item.description, item.status,
                users.display_name AS creator_name, item.created_at, item.updated_at
         FROM project_items AS item
         JOIN users ON users.id = item.created_by
         JOIN projects ON projects.id = item.project_id
         WHERE item.id = ? AND (projects.owner_id IS NULL OR projects.owner_id = ?)",
    )
    .bind(id)
    .bind(user_id)
    .fetch_one(connection)
    .await?)
}

async fn check_milestone(
    connection: &mut SqliteConnection,
    project_id: i64,
    milestone_id: Option<i64>,
) -> ApiResult<()> {
    let Some(milestone_id) = milestone_id else {
        return Ok(());
    };
    let exists: bool = sqlx::query_scalar(
        "SELECT EXISTS (SELECT 1 FROM milestones WHERE id = ? AND project_id = ?)",
    )
    .bind(milestone_id)
    .bind(project_id)
    .fetch_one(connection)
    .await?;
    if exists {
        Ok(())
    } else {
        Err(ApiError::validation(
            "milestone_id",
            "That milestone is not part of this project.",
        ))
    }
}

pub async fn create(
    pool: &SqlitePool,
    user_id: i64,
    project_id: i64,
    request: CreateItem,
) -> ApiResult<Item> {
    let title = validate::required_text("title", &request.title, validate::TITLE_LENGTH)?;
    let description = validate::optional_text(
        "description",
        &request.description,
        validate::DESCRIPTION_LENGTH,
    )?;
    let mut transaction = db::begin_write(pool).await?;
    load_visible(&mut transaction, user_id, project_id).await?;
    check_milestone(&mut transaction, project_id, request.milestone_id).await?;
    let result = sqlx::query(
        "INSERT INTO project_items
            (project_id, milestone_id, title, description, status, position, created_by, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5,
             (SELECT coalesce(max(position), 0) + 1 FROM project_items WHERE project_id = ?1), ?6, ?7, ?7)",
    )
    .bind(project_id)
    .bind(request.milestone_id)
    .bind(title)
    .bind(description)
    .bind(request.status)
    .bind(user_id)
    .bind(Timestamp::now())
    .execute(&mut *transaction)
    .await?;
    let item = load(&mut transaction, user_id, result.last_insert_rowid()).await?;
    transaction.commit().await?;
    Ok(item)
}

pub async fn create_in_milestone(
    connection: &mut SqliteConnection,
    owner_id: i64,
    milestone_id: i64,
    title: &str,
) -> ApiResult<Option<i64>> {
    Ok(sqlx::query_scalar(
        "INSERT INTO project_items
            (project_id, milestone_id, title, status, position, created_by, created_at, updated_at)
         SELECT projects.id, milestones.id, ?3, ?4,
             (SELECT coalesce(max(position), 0) + 1 FROM project_items WHERE project_id = projects.id),
             ?1, ?5, ?5
         FROM milestones JOIN projects ON projects.id = milestones.project_id
         WHERE milestones.id = ?2 AND projects.owner_id = ?1
         RETURNING id",
    )
    .bind(owner_id)
    .bind(milestone_id)
    .bind(title)
    .bind(ItemStatus::Planned)
    .bind(Timestamp::now())
    .fetch_optional(connection)
    .await?)
}

pub async fn update(
    pool: &SqlitePool,
    user_id: i64,
    id: i64,
    changes: UpdateItem,
) -> ApiResult<Item> {
    let mut transaction = db::begin_write(pool).await?;
    let current = load(&mut transaction, user_id, id).await?;
    let title = changes.title.unwrap_or(current.title);
    let description = changes.description.unwrap_or(current.description);
    let milestone_id = changes.milestone_id.unwrap_or(current.milestone_id);
    check_milestone(&mut transaction, current.project_id, milestone_id).await?;
    sqlx::query(
        "UPDATE project_items SET title = ?, description = ?, status = ?, milestone_id = ?, updated_at = ?
         WHERE id = ?",
    )
    .bind(validate::required_text("title", &title, validate::TITLE_LENGTH)?)
    .bind(validate::optional_text("description", &description, validate::DESCRIPTION_LENGTH)?)
    .bind(changes.status.unwrap_or(current.status))
    .bind(milestone_id)
    .bind(Timestamp::now())
    .bind(id)
    .execute(&mut *transaction)
    .await?;
    let item = load(&mut transaction, user_id, id).await?;
    transaction.commit().await?;
    Ok(item)
}

pub async fn delete(pool: &SqlitePool, user_id: i64, id: i64) -> ApiResult<()> {
    let mut transaction = db::begin_write(pool).await?;
    load(&mut transaction, user_id, id).await?;
    sqlx::query("DELETE FROM project_items WHERE id = ?")
        .bind(id)
        .execute(&mut *transaction)
        .await?;
    transaction.commit().await?;
    Ok(())
}

pub async fn reorder(
    pool: &SqlitePool,
    user_id: i64,
    id: i64,
    request: MoveItem,
) -> ApiResult<Item> {
    let mut transaction = db::begin_write(pool).await?;
    let current = load(&mut transaction, user_id, id).await?;
    if request.status.is_some() || request.milestone_id.is_some() {
        let milestone_id = request.milestone_id.unwrap_or(current.milestone_id);
        check_milestone(&mut transaction, current.project_id, milestone_id).await?;
        sqlx::query(
            "UPDATE project_items SET status = ?, milestone_id = ?, updated_at = ? WHERE id = ?",
        )
        .bind(request.status.unwrap_or(current.status))
        .bind(milestone_id)
        .bind(Timestamp::now())
        .bind(id)
        .execute(&mut *transaction)
        .await?;
    }
    let others: Vec<i64> = sqlx::query_scalar(
        "SELECT id FROM project_items WHERE project_id = ? AND id <> ? ORDER BY position",
    )
    .bind(current.project_id)
    .bind(id)
    .fetch_all(&mut *transaction)
    .await?;
    let order = db::insert_after(others, id, request.after_id)
        .ok_or(ApiError::Conflict("The list changed. Try the move again."))?;
    sqlx::query(
        "UPDATE project_items SET position = entry.key + 1
         FROM json_each(?) AS entry WHERE project_items.id = entry.value",
    )
    .bind(Json(order))
    .execute(&mut *transaction)
    .await?;
    let item = load(&mut transaction, user_id, id).await?;
    transaction.commit().await?;
    Ok(item)
}
