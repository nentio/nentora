use std::collections::HashMap;

use chrono::{DateTime, NaiveDate, Utc};
use sqlx::{FromRow, SqliteConnection, SqlitePool};

use super::{
    items,
    model::{
        CreateProject, Milestone, Progress, Project, ProjectPlan, ProjectStatus, UpdateProject,
    },
};
use crate::{
    db,
    error::{ApiError, ApiResult},
    validate,
};

#[derive(FromRow)]
struct ProjectRow {
    id: i64,
    name: String,
    description: String,
    status: ProjectStatus,
    start_date: Option<NaiveDate>,
    target_date: Option<NaiveDate>,
    archived_at: Option<DateTime<Utc>>,
    created_at: DateTime<Utc>,
    updated_at: DateTime<Utc>,
}

#[derive(FromRow)]
struct MilestoneRow {
    id: i64,
    project_id: i64,
    name: String,
    description: String,
    target_date: Option<NaiveDate>,
    completed_at: Option<DateTime<Utc>>,
}

#[derive(FromRow)]
struct ProgressRow {
    project_id: i64,
    milestone_id: Option<i64>,
    completed: i64,
    committed: i64,
}

async fn load(
    connection: &mut SqliteConnection,
    project_id: Option<i64>,
) -> ApiResult<Vec<Project>> {
    let projects: Vec<ProjectRow> = sqlx::query_as(
        "SELECT id, name, description, status, start_date, target_date, archived_at, created_at, updated_at
         FROM projects WHERE ?1 IS NULL OR id = ?1 ORDER BY name COLLATE NOCASE, id",
    )
    .bind(project_id)
    .fetch_all(&mut *connection)
    .await?;
    let milestones: Vec<MilestoneRow> = sqlx::query_as(
        "SELECT id, project_id, name, description, target_date, completed_at
         FROM milestones WHERE ?1 IS NULL OR project_id = ?1 ORDER BY position",
    )
    .bind(project_id)
    .fetch_all(&mut *connection)
    .await?;
    let progress: Vec<ProgressRow> = sqlx::query_as(
        "SELECT project_id, milestone_id, count(*) FILTER (WHERE status = 'completed') AS completed,
                count(*) AS committed
         FROM project_items
         WHERE (?1 IS NULL OR project_id = ?1) AND status NOT IN ('idea', 'discarded')
         GROUP BY project_id, milestone_id",
    )
    .bind(project_id)
    .fetch_all(connection)
    .await?;

    let mut by_project: HashMap<i64, Progress> = HashMap::new();
    let mut by_milestone: HashMap<i64, Progress> = HashMap::new();
    for row in progress {
        let total = by_project.entry(row.project_id).or_default();
        total.completed += row.completed;
        total.committed += row.committed;
        if let Some(milestone_id) = row.milestone_id {
            let progress = Progress {
                completed: row.completed,
                committed: row.committed,
            };
            by_milestone.insert(milestone_id, progress);
        }
    }
    let mut milestones_of: HashMap<i64, Vec<Milestone>> = HashMap::new();
    for row in milestones {
        milestones_of
            .entry(row.project_id)
            .or_default()
            .push(Milestone {
                progress: by_milestone.remove(&row.id).unwrap_or_default(),
                id: row.id,
                project_id: row.project_id,
                name: row.name,
                description: row.description,
                target_date: row.target_date,
                completed_at: row.completed_at,
            });
    }
    Ok(projects
        .into_iter()
        .map(|row| Project {
            progress: by_project.remove(&row.id).unwrap_or_default(),
            milestones: milestones_of.remove(&row.id).unwrap_or_default(),
            id: row.id,
            name: row.name,
            description: row.description,
            status: row.status,
            start_date: row.start_date,
            target_date: row.target_date,
            archived_at: row.archived_at,
            created_at: row.created_at,
            updated_at: row.updated_at,
        })
        .collect())
}

pub async fn load_one(connection: &mut SqliteConnection, id: i64) -> ApiResult<Project> {
    load(connection, Some(id))
        .await?
        .pop()
        .ok_or(ApiError::NotFound)
}

pub async fn list(pool: &SqlitePool) -> ApiResult<Vec<Project>> {
    let mut transaction = pool.begin().await?;
    load(&mut transaction, None).await
}

pub async fn plan(pool: &SqlitePool, id: i64) -> ApiResult<ProjectPlan> {
    let mut transaction = pool.begin().await?;
    Ok(ProjectPlan {
        project: load_one(&mut transaction, id).await?,
        items: items::list(&mut transaction, id).await?,
    })
}

fn check_period(start: Option<NaiveDate>, target: Option<NaiveDate>) -> ApiResult<()> {
    validate::date("start_date", start)?;
    validate::date("target_date", target)?;
    match (start, target) {
        (Some(start), Some(target)) if start > target => Err(ApiError::validation(
            "target_date",
            "The target date must not be before the start date.",
        )),
        _ => Ok(()),
    }
}

pub async fn create(pool: &SqlitePool, request: CreateProject) -> ApiResult<Project> {
    check_period(request.start_date, request.target_date)?;
    let name = validate::required_text("name", &request.name, validate::NAME_LENGTH)?;
    let description = validate::optional_text(
        "description",
        &request.description,
        validate::DESCRIPTION_LENGTH,
    )?;
    let mut transaction = db::begin_write(pool).await?;
    let result = sqlx::query(
        "INSERT INTO projects (name, description, status, start_date, target_date, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6)",
    )
    .bind(name)
    .bind(description)
    .bind(request.status)
    .bind(request.start_date)
    .bind(request.target_date)
    .bind(Utc::now())
    .execute(&mut *transaction)
    .await?;
    let project = load_one(&mut transaction, result.last_insert_rowid()).await?;
    transaction.commit().await?;
    Ok(project)
}

pub async fn update(pool: &SqlitePool, id: i64, changes: UpdateProject) -> ApiResult<Project> {
    let mut transaction = db::begin_write(pool).await?;
    let current = load_one(&mut transaction, id).await?;
    let start_date = changes.start_date.unwrap_or(current.start_date);
    let target_date = changes.target_date.unwrap_or(current.target_date);
    check_period(start_date, target_date)?;
    let name = changes.name.unwrap_or(current.name);
    let description = changes.description.unwrap_or(current.description);
    sqlx::query(
        "UPDATE projects SET name = ?, description = ?, status = ?, start_date = ?, target_date = ?, updated_at = ?
         WHERE id = ?",
    )
    .bind(validate::required_text("name", &name, validate::NAME_LENGTH)?)
    .bind(validate::optional_text("description", &description, validate::DESCRIPTION_LENGTH)?)
    .bind(changes.status.unwrap_or(current.status))
    .bind(start_date)
    .bind(target_date)
    .bind(Utc::now())
    .bind(id)
    .execute(&mut *transaction)
    .await?;
    let project = load_one(&mut transaction, id).await?;
    transaction.commit().await?;
    Ok(project)
}

pub async fn set_archived(pool: &SqlitePool, id: i64, archived: bool) -> ApiResult<Project> {
    let now = Utc::now();
    let mut transaction = db::begin_write(pool).await?;
    sqlx::query("UPDATE projects SET archived_at = ?, updated_at = ? WHERE id = ?")
        .bind(archived.then_some(now))
        .bind(now)
        .bind(id)
        .execute(&mut *transaction)
        .await?;
    let project = load_one(&mut transaction, id).await?;
    transaction.commit().await?;
    Ok(project)
}

pub async fn delete(pool: &SqlitePool, id: i64) -> ApiResult<()> {
    let result = sqlx::query("DELETE FROM projects WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    if result.rows_affected() == 0 {
        return Err(ApiError::NotFound);
    }
    Ok(())
}
