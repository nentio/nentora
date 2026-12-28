use std::collections::HashMap;

use sqlx::{FromRow, SqliteConnection, SqlitePool, types::Json};
use time::{Date, Duration};

use super::{
    model::{
        CompletedPage, CompletedQuery, CreateTask, MoveTask, Priority, Subtask, Task, UpdateTask,
    },
    recurrence::Recurrence,
};
use crate::{
    db,
    error::{ApiError, ApiResult},
    projects,
    timestamp::Timestamp,
    validate,
};

const COMPLETED_PAGE_SIZE: usize = 100;

#[derive(FromRow)]
struct TaskRow {
    id: i64,
    parent_id: Option<i64>,
    title: String,
    description: String,
    priority: Priority,
    scheduled_date: Option<Date>,
    deadline: Option<Date>,
    recurrence: Option<Json<Recurrence>>,
    occurrence_date: Option<Date>,
    next_occurrence_id: Option<i64>,
    item_id: Option<i64>,
    completed_at: Option<Timestamp>,
    created_at: Timestamp,
    updated_at: Timestamp,
}

impl TaskRow {
    fn into_task(self, subtasks: Vec<Subtask>) -> Task {
        Task {
            id: self.id,
            title: self.title,
            description: self.description,
            priority: self.priority,
            scheduled_date: self.scheduled_date,
            deadline: self.deadline,
            recurrence: self.recurrence.map(|Json(rule)| rule),
            item_id: self.item_id,
            completed_at: self.completed_at,
            created_at: self.created_at,
            updated_at: self.updated_at,
            subtasks,
        }
    }
}

#[derive(FromRow)]
struct SubtaskRow {
    id: i64,
    parent_id: i64,
    title: String,
    completed_at: Option<Timestamp>,
}

fn assemble(tasks: Vec<TaskRow>, subtasks: Vec<SubtaskRow>) -> Vec<Task> {
    let mut by_parent: HashMap<i64, Vec<Subtask>> = HashMap::new();
    for subtask in subtasks {
        by_parent
            .entry(subtask.parent_id)
            .or_default()
            .push(Subtask {
                id: subtask.id,
                title: subtask.title,
                completed_at: subtask.completed_at,
            });
    }
    tasks
        .into_iter()
        .map(|task| {
            let subtasks = by_parent.remove(&task.id).unwrap_or_default();
            task.into_task(subtasks)
        })
        .collect()
}

async fn load(connection: &mut SqliteConnection, owner_id: i64, id: i64) -> ApiResult<TaskRow> {
    Ok(
        sqlx::query_as("SELECT * FROM personal_tasks WHERE id = ? AND owner_id = ?")
            .bind(id)
            .bind(owner_id)
            .fetch_one(connection)
            .await?,
    )
}

async fn load_top_level(
    connection: &mut SqliteConnection,
    owner_id: i64,
    id: i64,
) -> ApiResult<TaskRow> {
    let task = load(connection, owner_id, id).await?;
    if task.parent_id.is_some() {
        return Err(ApiError::Conflict("Subtasks follow their parent task."));
    }
    Ok(task)
}

async fn view(connection: &mut SqliteConnection, owner_id: i64, id: i64) -> ApiResult<Task> {
    let task = load(connection, owner_id, id).await?;
    let task = match task.parent_id {
        Some(parent_id) => load(connection, owner_id, parent_id).await?,
        None => task,
    };
    let subtasks = sqlx::query_as(
        "SELECT id, parent_id, title, completed_at FROM personal_tasks
         WHERE parent_id = ? AND owner_id = ? ORDER BY position",
    )
    .bind(task.id)
    .bind(owner_id)
    .fetch_all(connection)
    .await?;
    assemble(vec![task], subtasks)
        .pop()
        .ok_or(ApiError::NotFound)
}

pub async fn get(pool: &SqlitePool, owner_id: i64, id: i64) -> ApiResult<Task> {
    let mut transaction = pool.begin().await?;
    view(&mut transaction, owner_id, id).await
}

pub async fn list_open(pool: &SqlitePool, owner_id: i64) -> ApiResult<Vec<Task>> {
    let mut transaction = pool.begin().await?;
    let tasks = sqlx::query_as(
        "SELECT * FROM personal_tasks
         WHERE owner_id = ? AND parent_id IS NULL AND completed_at IS NULL ORDER BY position",
    )
    .bind(owner_id)
    .fetch_all(&mut *transaction)
    .await?;
    let subtasks = sqlx::query_as(
        "SELECT child.id, child.parent_id, child.title, child.completed_at
         FROM personal_tasks AS child
         JOIN personal_tasks AS parent ON parent.id = child.parent_id
         WHERE parent.owner_id = ? AND parent.parent_id IS NULL AND parent.completed_at IS NULL
         ORDER BY child.position",
    )
    .bind(owner_id)
    .fetch_all(&mut *transaction)
    .await?;
    Ok(assemble(tasks, subtasks))
}

async fn with_subtasks(
    connection: &mut SqliteConnection,
    owner_id: i64,
    tasks: Vec<TaskRow>,
) -> ApiResult<Vec<Task>> {
    let ids: Vec<i64> = tasks.iter().map(|task| task.id).collect();
    let subtasks = sqlx::query_as(
        "SELECT id, parent_id, title, completed_at FROM personal_tasks
         WHERE owner_id = ? AND parent_id IN (SELECT value FROM json_each(?)) ORDER BY position",
    )
    .bind(owner_id)
    .bind(Json(ids))
    .fetch_all(connection)
    .await?;
    Ok(assemble(tasks, subtasks))
}

pub async fn list_completed(
    pool: &SqlitePool,
    owner_id: i64,
    query: CompletedQuery,
) -> ApiResult<CompletedPage> {
    if query.before.is_some() != query.before_id.is_some() {
        return Err(ApiError::BadRequest(
            "Send before and before_id together.".to_owned(),
        ));
    }
    let mut transaction = pool.begin().await?;
    let mut tasks: Vec<TaskRow> = sqlx::query_as(
        "SELECT * FROM personal_tasks
         WHERE owner_id = ?1 AND parent_id IS NULL AND completed_at IS NOT NULL
           AND (?2 IS NULL OR completed_at >= ?2)
           AND (?3 IS NULL OR (completed_at, id) < (?3, ?4))
         ORDER BY completed_at DESC, id DESC LIMIT ?5",
    )
    .bind(owner_id)
    .bind(query.since)
    .bind(query.before)
    .bind(query.before_id)
    .bind(COMPLETED_PAGE_SIZE as i64 + 1)
    .fetch_all(&mut *transaction)
    .await?;
    let has_more = tasks.len() > COMPLETED_PAGE_SIZE;
    tasks.truncate(COMPLETED_PAGE_SIZE);
    Ok(CompletedPage {
        tasks: with_subtasks(&mut transaction, owner_id, tasks).await?,
        has_more,
    })
}

pub async fn list_for_item(pool: &SqlitePool, owner_id: i64, item_id: i64) -> ApiResult<Vec<Task>> {
    let mut transaction = pool.begin().await?;
    if !projects::is_personal_item(&mut transaction, owner_id, item_id).await? {
        return Err(ApiError::NotFound);
    }
    let tasks: Vec<TaskRow> = sqlx::query_as(
        "SELECT * FROM personal_tasks AS task
         WHERE owner_id = ? AND item_id = ? AND NOT EXISTS (
             SELECT 1 FROM personal_tasks AS next
             WHERE next.id = task.next_occurrence_id AND next.item_id = task.item_id
         )
         ORDER BY completed_at IS NOT NULL, completed_at DESC, position",
    )
    .bind(owner_id)
    .bind(item_id)
    .fetch_all(&mut *transaction)
    .await?;
    with_subtasks(&mut transaction, owner_id, tasks).await
}

struct NewTask {
    parent_id: Option<i64>,
    title: String,
    description: String,
    priority: Priority,
    scheduled_date: Option<Date>,
    deadline: Option<Date>,
    recurrence: Option<Json<Recurrence>>,
    item_id: Option<i64>,
}

async fn insert(
    connection: &mut SqliteConnection,
    owner_id: i64,
    task: NewTask,
    now: Timestamp,
) -> ApiResult<i64> {
    let occurrence_date = task.recurrence.as_ref().and(task.scheduled_date);
    let result = sqlx::query(
        "INSERT INTO personal_tasks
            (owner_id, parent_id, title, description, priority, scheduled_date, deadline,
             recurrence, occurrence_date, item_id, position, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10,
             (SELECT coalesce(max(position), 0) + 1 FROM personal_tasks WHERE owner_id = ?1),
             ?11, ?11)",
    )
    .bind(owner_id)
    .bind(task.parent_id)
    .bind(task.title)
    .bind(task.description)
    .bind(task.priority)
    .bind(task.scheduled_date)
    .bind(task.deadline)
    .bind(task.recurrence)
    .bind(occurrence_date)
    .bind(task.item_id)
    .bind(now)
    .execute(connection)
    .await?;
    Ok(result.last_insert_rowid())
}

fn check_recurrence(
    recurrence: Option<Recurrence>,
    scheduled_date: Option<Date>,
) -> ApiResult<Option<Recurrence>> {
    if recurrence.is_some() && scheduled_date.is_none() {
        return Err(ApiError::validation(
            "recurrence",
            "Schedule the task before making it repeat.",
        ));
    }
    recurrence.map(Recurrence::validated).transpose()
}

async fn check_item(
    connection: &mut SqliteConnection,
    owner_id: i64,
    item_id: Option<i64>,
) -> ApiResult<()> {
    let Some(item_id) = item_id else {
        return Ok(());
    };
    if projects::is_personal_item(connection, owner_id, item_id).await? {
        Ok(())
    } else {
        Err(ApiError::validation(
            "item_id",
            "That item is not part of your personal projects.",
        ))
    }
}

pub async fn create(pool: &SqlitePool, owner_id: i64, request: CreateTask) -> ApiResult<Task> {
    let scheduled_date = validate::date("scheduled_date", request.scheduled_date)?;
    let deadline = validate::date("deadline", request.deadline)?;
    let recurrence = check_recurrence(request.recurrence, scheduled_date)?;
    if request.item_id.is_some() && request.milestone_id.is_some() {
        return Err(ApiError::validation(
            "milestone_id",
            "Choose either an item or a milestone.",
        ));
    }
    let mut task = NewTask {
        parent_id: request.parent_id,
        title: validate::required_text("title", &request.title, validate::TITLE_LENGTH)?,
        description: validate::optional_text(
            "description",
            &request.description,
            validate::DESCRIPTION_LENGTH,
        )?,
        priority: request.priority,
        scheduled_date,
        deadline,
        recurrence: recurrence.map(Json),
        item_id: request.item_id,
    };
    let mut transaction = db::begin_write(pool).await?;
    check_item(&mut transaction, owner_id, request.item_id).await?;
    if let Some(parent_id) = request.parent_id {
        if scheduled_date.is_some()
            || deadline.is_some()
            || request.item_id.is_some()
            || request.milestone_id.is_some()
        {
            return Err(ApiError::Conflict("Subtasks follow their parent task."));
        }
        let parent = load_top_level(&mut transaction, owner_id, parent_id).await?;
        if parent.completed_at.is_some() {
            return Err(ApiError::Conflict(
                "Reopen the task before adding subtasks.",
            ));
        }
        touch(&mut transaction, parent_id).await?;
    }
    if let Some(milestone_id) = request.milestone_id {
        let item_id =
            projects::create_in_milestone(&mut transaction, owner_id, milestone_id, &task.title)
                .await?;
        task.item_id = Some(item_id.ok_or_else(|| {
            ApiError::validation(
                "milestone_id",
                "That milestone is not part of your personal projects.",
            )
        })?);
    }
    let id = insert(&mut transaction, owner_id, task, Timestamp::now()).await?;
    let task = view(&mut transaction, owner_id, id).await?;
    transaction.commit().await?;
    Ok(task)
}

async fn touch(connection: &mut SqliteConnection, id: i64) -> ApiResult<()> {
    sqlx::query("UPDATE personal_tasks SET updated_at = ? WHERE id = ?")
        .bind(Timestamp::now())
        .bind(id)
        .execute(connection)
        .await?;
    Ok(())
}

pub async fn update(
    pool: &SqlitePool,
    owner_id: i64,
    id: i64,
    changes: UpdateTask,
) -> ApiResult<Task> {
    let mut transaction = db::begin_write(pool).await?;
    let task = load(&mut transaction, owner_id, id).await?;
    let changes_plan = changes.scheduled_date.is_some()
        || changes.deadline.is_some()
        || changes.recurrence.is_some()
        || changes.item_id.is_some();
    if let Some(parent_id) = task.parent_id {
        if changes_plan {
            return Err(ApiError::Conflict("Subtasks follow their parent task."));
        }
        touch(&mut transaction, parent_id).await?;
    }
    if task.completed_at.is_some() && changes.recurrence.as_ref().is_some_and(Option::is_some) {
        return Err(ApiError::Conflict(
            "Reopen the task before making it repeat.",
        ));
    }

    let title = match changes.title {
        Some(title) => validate::required_text("title", &title, validate::TITLE_LENGTH)?,
        None => task.title,
    };
    let description = match changes.description {
        Some(text) => validate::optional_text("description", &text, validate::DESCRIPTION_LENGTH)?,
        None => task.description,
    };
    let scheduled_date = validate::date(
        "scheduled_date",
        changes.scheduled_date.unwrap_or(task.scheduled_date),
    )?;
    let deadline = validate::date("deadline", changes.deadline.unwrap_or(task.deadline))?;
    if let Some(item_id) = changes.item_id {
        check_item(&mut transaction, owner_id, item_id).await?;
    }
    let previous_rule = task.recurrence.map(|Json(rule)| rule);
    let recurrence = check_recurrence(
        changes.recurrence.unwrap_or_else(|| previous_rule.clone()),
        scheduled_date,
    )?;
    let occurrence_date = match (&recurrence, &previous_rule) {
        (None, _) => None,
        (Some(rule), Some(previous)) if rule.falls_on_same_days(previous) => task.occurrence_date,
        _ => scheduled_date,
    };

    sqlx::query(
        "UPDATE personal_tasks SET title = ?, description = ?, priority = ?, scheduled_date = ?,
                deadline = ?, recurrence = ?, occurrence_date = ?, item_id = ?, updated_at = ?
         WHERE id = ? AND owner_id = ?",
    )
    .bind(title)
    .bind(description)
    .bind(changes.priority.unwrap_or(task.priority))
    .bind(scheduled_date)
    .bind(deadline)
    .bind(recurrence.map(Json))
    .bind(occurrence_date)
    .bind(changes.item_id.unwrap_or(task.item_id))
    .bind(Timestamp::now())
    .bind(id)
    .bind(owner_id)
    .execute(&mut *transaction)
    .await?;
    let task = view(&mut transaction, owner_id, id).await?;
    transaction.commit().await?;
    Ok(task)
}

pub async fn delete(pool: &SqlitePool, owner_id: i64, id: i64) -> ApiResult<()> {
    let mut transaction = db::begin_write(pool).await?;
    let task = load(&mut transaction, owner_id, id).await?;
    if let Some(parent_id) = task.parent_id {
        touch(&mut transaction, parent_id).await?;
    }
    if let Some(next_id) = task.next_occurrence_id {
        sqlx::query(
            "UPDATE personal_tasks SET next_occurrence_id = ? WHERE next_occurrence_id = ? AND owner_id = ?",
        )
        .bind(next_id)
        .bind(id)
        .bind(owner_id)
        .execute(&mut *transaction)
        .await?;
        touch(&mut transaction, next_id).await?;
    }
    sqlx::query("DELETE FROM personal_tasks WHERE id = ? AND owner_id = ?")
        .bind(id)
        .bind(owner_id)
        .execute(&mut *transaction)
        .await?;
    transaction.commit().await?;
    Ok(())
}

pub async fn complete(pool: &SqlitePool, owner_id: i64, id: i64, today: Date) -> ApiResult<Task> {
    let now = Timestamp::now();
    if (today - now.0.date()).abs() > Duration::days(1) {
        return Err(ApiError::validation(
            "today",
            "The date on this device looks wrong.",
        ));
    }
    let mut transaction = db::begin_write(pool).await?;
    let task = load(&mut transaction, owner_id, id).await?;
    if task.completed_at.is_none() {
        sqlx::query(
            "UPDATE personal_tasks SET completed_at = ?1, updated_at = ?1
             WHERE (id = ?2 OR parent_id = ?2) AND owner_id = ?3 AND completed_at IS NULL",
        )
        .bind(now)
        .bind(id)
        .bind(owner_id)
        .execute(&mut *transaction)
        .await?;
        if let Some(parent_id) = task.parent_id {
            touch(&mut transaction, parent_id).await?;
        }
        create_next_occurrence(&mut transaction, owner_id, &task, today, now).await?;
    }
    let task = view(&mut transaction, owner_id, id).await?;
    transaction.commit().await?;
    Ok(task)
}

async fn create_next_occurrence(
    connection: &mut SqliteConnection,
    owner_id: i64,
    task: &TaskRow,
    today: Date,
    now: Timestamp,
) -> ApiResult<()> {
    let (Some(Json(rule)), Some(occurrence)) = (&task.recurrence, task.occurrence_date) else {
        return Ok(());
    };
    let next_date = rule
        .next_after(occurrence, today)
        .filter(|date| validate::is_supported_date(*date));
    let Some(next_date) = next_date else {
        return Ok(());
    };
    let next = NewTask {
        parent_id: None,
        title: task.title.clone(),
        description: task.description.clone(),
        priority: task.priority,
        scheduled_date: Some(next_date),
        deadline: task
            .deadline
            .and_then(|deadline| next_date.checked_add(deadline - occurrence))
            .filter(|date| validate::is_supported_date(*date)),
        recurrence: Some(Json(rule.clone())),
        item_id: task.item_id,
    };
    let next_id = insert(connection, owner_id, next, now).await?;
    let subtasks: Vec<String> = sqlx::query_scalar(
        "SELECT title FROM personal_tasks WHERE parent_id = ? AND owner_id = ? ORDER BY position",
    )
    .bind(task.id)
    .bind(owner_id)
    .fetch_all(&mut *connection)
    .await?;
    for title in subtasks {
        let subtask = NewTask {
            parent_id: Some(next_id),
            title,
            description: String::new(),
            priority: Priority::None,
            scheduled_date: None,
            deadline: None,
            recurrence: None,
            item_id: None,
        };
        insert(connection, owner_id, subtask, now).await?;
    }
    sqlx::query("UPDATE personal_tasks SET next_occurrence_id = ? WHERE id = ?")
        .bind(next_id)
        .bind(task.id)
        .execute(connection)
        .await?;
    Ok(())
}

pub async fn reopen(pool: &SqlitePool, owner_id: i64, id: i64) -> ApiResult<Task> {
    let mut transaction = db::begin_write(pool).await?;
    let task = load(&mut transaction, owner_id, id).await?;
    if let Some(parent_id) = task.parent_id {
        let parent = load(&mut transaction, owner_id, parent_id).await?;
        if parent.completed_at.is_some() {
            return Err(ApiError::Conflict("Reopen the parent task first."));
        }
        touch(&mut transaction, parent_id).await?;
    }
    if let Some(completed_at) = task.completed_at {
        let continues_series = task.recurrence.is_some()
            && (task.next_occurrence_id.is_none()
                || withdraw_untouched_occurrence(
                    &mut transaction,
                    owner_id,
                    task.next_occurrence_id,
                )
                .await?);
        sqlx::query(
            "UPDATE personal_tasks SET completed_at = NULL, updated_at = ?1
             WHERE (id = ?2 OR (parent_id = ?2 AND completed_at = ?3)) AND owner_id = ?4",
        )
        .bind(Timestamp::now())
        .bind(id)
        .bind(completed_at)
        .bind(owner_id)
        .execute(&mut *transaction)
        .await?;
        if !continues_series {
            sqlx::query(
                "UPDATE personal_tasks
                 SET recurrence = NULL, occurrence_date = NULL, next_occurrence_id = NULL
                 WHERE id = ?",
            )
            .bind(id)
            .execute(&mut *transaction)
            .await?;
        }
    }
    let task = view(&mut transaction, owner_id, id).await?;
    transaction.commit().await?;
    Ok(task)
}

async fn withdraw_untouched_occurrence(
    connection: &mut SqliteConnection,
    owner_id: i64,
    occurrence_id: Option<i64>,
) -> ApiResult<bool> {
    let deleted = sqlx::query(
        "DELETE FROM personal_tasks
         WHERE id = ? AND owner_id = ? AND completed_at IS NULL AND updated_at = created_at",
    )
    .bind(occurrence_id)
    .bind(owner_id)
    .execute(connection)
    .await?;
    Ok(deleted.rows_affected() == 1)
}

pub async fn move_task(
    pool: &SqlitePool,
    owner_id: i64,
    id: i64,
    request: MoveTask,
) -> ApiResult<Task> {
    let mut transaction = db::begin_write(pool).await?;
    let task = load(&mut transaction, owner_id, id).await?;
    if task.completed_at.is_some() && task.parent_id.is_none() {
        return Err(ApiError::Conflict("Reopen the task before moving it."));
    }
    if let Some(scheduled_date) = request.scheduled_date {
        if task.parent_id.is_some() {
            return Err(ApiError::Conflict("Subtasks follow their parent task."));
        }
        let recurrence = task.recurrence.map(|Json(rule)| rule);
        check_recurrence(recurrence, scheduled_date)?;
        sqlx::query("UPDATE personal_tasks SET scheduled_date = ?, updated_at = ? WHERE id = ?")
            .bind(validate::date("scheduled_date", scheduled_date)?)
            .bind(Timestamp::now())
            .bind(id)
            .execute(&mut *transaction)
            .await?;
    }
    let siblings: Vec<i64> = sqlx::query_scalar(
        "SELECT id FROM personal_tasks
         WHERE owner_id = ? AND parent_id IS ? AND id <> ?
           AND (parent_id IS NOT NULL OR completed_at IS NULL)
         ORDER BY position",
    )
    .bind(owner_id)
    .bind(task.parent_id)
    .bind(id)
    .fetch_all(&mut *transaction)
    .await?;
    let order = db::insert_after(siblings, id, request.after_id)
        .ok_or(ApiError::Conflict("The list changed. Try the move again."))?;
    sqlx::query(
        "UPDATE personal_tasks SET position = entry.key + 1
         FROM json_each(?) AS entry WHERE personal_tasks.id = entry.value AND owner_id = ?",
    )
    .bind(Json(order))
    .bind(owner_id)
    .execute(&mut *transaction)
    .await?;
    let task = view(&mut transaction, owner_id, id).await?;
    transaction.commit().await?;
    Ok(task)
}
