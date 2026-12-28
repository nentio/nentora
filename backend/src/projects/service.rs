use std::collections::HashMap;

use sqlx::{FromRow, SqliteConnection, SqlitePool, types::Json};
use time::Date;

use super::{
    items,
    model::{
        CreateProject, Milestone, Progress, Project, ProjectPlan, ProjectStatus, UpdateProject,
    },
};
use crate::{
    db,
    error::{ApiError, ApiResult},
    timestamp::Timestamp,
    validate,
};

#[derive(FromRow)]
struct ProjectRow {
    id: i64,
    name: String,
    description: String,
    status: ProjectStatus,
    start_date: Option<Date>,
    target_date: Option<Date>,
    repository_url: Option<String>,
    archived_at: Option<Timestamp>,
    created_at: Timestamp,
    updated_at: Timestamp,
    owner_id: Option<i64>,
}

#[derive(FromRow)]
struct MilestoneRow {
    id: i64,
    project_id: i64,
    name: String,
    description: String,
    target_date: Option<Date>,
    completed_at: Option<Timestamp>,
}

#[derive(FromRow)]
struct ProgressRow {
    project_id: i64,
    milestone_id: Option<i64>,
    completed: i64,
    committed: i64,
}

async fn assemble(
    connection: &mut SqliteConnection,
    projects: Vec<ProjectRow>,
) -> ApiResult<Vec<Project>> {
    let ids: Vec<i64> = projects.iter().map(|project| project.id).collect();
    let milestones: Vec<MilestoneRow> = sqlx::query_as(
        "SELECT id, project_id, name, description, target_date, completed_at
         FROM milestones WHERE project_id IN (SELECT value FROM json_each(?)) ORDER BY position",
    )
    .bind(Json(&ids))
    .fetch_all(&mut *connection)
    .await?;
    let progress: Vec<ProgressRow> = sqlx::query_as(
        "SELECT project_id, milestone_id, count(*) FILTER (WHERE status = 'completed') AS completed,
                count(*) AS committed
         FROM project_items
         WHERE project_id IN (SELECT value FROM json_each(?)) AND status NOT IN ('idea', 'discarded')
         GROUP BY project_id, milestone_id",
    )
    .bind(Json(&ids))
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
            repository_url: row.repository_url,
            archived_at: row.archived_at,
            created_at: row.created_at,
            updated_at: row.updated_at,
            personal: row.owner_id.is_some(),
        })
        .collect())
}

pub async fn load_visible(
    connection: &mut SqliteConnection,
    user_id: i64,
    id: i64,
) -> ApiResult<Project> {
    let project = sqlx::query_as(
        "SELECT * FROM projects WHERE id = ? AND (owner_id IS NULL OR owner_id = ?)",
    )
    .bind(id)
    .bind(user_id)
    .fetch_one(&mut *connection)
    .await?;
    assemble(connection, vec![project])
        .await?
        .pop()
        .ok_or(ApiError::NotFound)
}

pub async fn list(pool: &SqlitePool, owner_id: Option<i64>) -> ApiResult<Vec<Project>> {
    let mut transaction = pool.begin().await?;
    let projects = sqlx::query_as(
        "SELECT * FROM projects WHERE owner_id IS ? ORDER BY name COLLATE NOCASE, id",
    )
    .bind(owner_id)
    .fetch_all(&mut *transaction)
    .await?;
    assemble(&mut transaction, projects).await
}

pub async fn plan(pool: &SqlitePool, user_id: i64, id: i64) -> ApiResult<ProjectPlan> {
    let mut transaction = pool.begin().await?;
    Ok(ProjectPlan {
        project: load_visible(&mut transaction, user_id, id).await?,
        items: items::list(&mut transaction, id).await?,
    })
}

fn check_period(start: Option<Date>, target: Option<Date>) -> ApiResult<()> {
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

pub async fn create(
    pool: &SqlitePool,
    user_id: i64,
    owner_id: Option<i64>,
    request: CreateProject,
) -> ApiResult<Project> {
    check_period(request.start_date, request.target_date)?;
    let name = validate::required_text("name", &request.name, validate::NAME_LENGTH)?;
    let description = validate::optional_text(
        "description",
        &request.description,
        validate::DESCRIPTION_LENGTH,
    )?;
    let repository_url = validate::web_address("repository_url", request.repository_url)?;
    let mut transaction = db::begin_write(pool).await?;
    let result = sqlx::query(
        "INSERT INTO projects (name, description, status, start_date, target_date, repository_url, owner_id, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?8)",
    )
    .bind(name)
    .bind(description)
    .bind(request.status)
    .bind(request.start_date)
    .bind(request.target_date)
    .bind(repository_url)
    .bind(owner_id)
    .bind(Timestamp::now())
    .execute(&mut *transaction)
    .await?;
    let project = load_visible(&mut transaction, user_id, result.last_insert_rowid()).await?;
    transaction.commit().await?;
    Ok(project)
}

pub async fn update(
    pool: &SqlitePool,
    user_id: i64,
    id: i64,
    changes: UpdateProject,
) -> ApiResult<Project> {
    let mut transaction = db::begin_write(pool).await?;
    let current = load_visible(&mut transaction, user_id, id).await?;
    let start_date = changes.start_date.unwrap_or(current.start_date);
    let target_date = changes.target_date.unwrap_or(current.target_date);
    check_period(start_date, target_date)?;
    let name = changes.name.unwrap_or(current.name);
    let description = changes.description.unwrap_or(current.description);
    let repository_url = changes.repository_url.unwrap_or(current.repository_url);
    sqlx::query(
        "UPDATE projects SET name = ?, description = ?, status = ?, start_date = ?, target_date = ?,
                repository_url = ?, updated_at = ?
         WHERE id = ?",
    )
    .bind(validate::required_text("name", &name, validate::NAME_LENGTH)?)
    .bind(validate::optional_text("description", &description, validate::DESCRIPTION_LENGTH)?)
    .bind(changes.status.unwrap_or(current.status))
    .bind(start_date)
    .bind(target_date)
    .bind(validate::web_address("repository_url", repository_url)?)
    .bind(Timestamp::now())
    .bind(id)
    .execute(&mut *transaction)
    .await?;
    let project = load_visible(&mut transaction, user_id, id).await?;
    transaction.commit().await?;
    Ok(project)
}

pub async fn set_archived(
    pool: &SqlitePool,
    user_id: i64,
    id: i64,
    archived: bool,
) -> ApiResult<Project> {
    let now = Timestamp::now();
    let mut transaction = db::begin_write(pool).await?;
    load_visible(&mut transaction, user_id, id).await?;
    sqlx::query("UPDATE projects SET archived_at = ?, updated_at = ? WHERE id = ?")
        .bind(archived.then_some(now))
        .bind(now)
        .bind(id)
        .execute(&mut *transaction)
        .await?;
    let project = load_visible(&mut transaction, user_id, id).await?;
    transaction.commit().await?;
    Ok(project)
}

pub async fn delete(pool: &SqlitePool, user_id: i64, id: i64) -> ApiResult<()> {
    let mut transaction = db::begin_write(pool).await?;
    load_visible(&mut transaction, user_id, id).await?;
    sqlx::query("DELETE FROM projects WHERE id = ?")
        .bind(id)
        .execute(&mut *transaction)
        .await?;
    transaction.commit().await?;
    Ok(())
}
