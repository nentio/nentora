use serde::{Deserialize, Serialize};
use time::Date;
use utoipa::ToSchema;

use crate::{extract::nullable, timestamp::Timestamp};

#[derive(Clone, Copy, Debug, Deserialize, Serialize, ToSchema, sqlx::Type)]
#[serde(rename_all = "snake_case")]
#[sqlx(rename_all = "snake_case")]
pub enum ProjectStatus {
    Planned,
    Active,
    OnHold,
    Completed,
}

#[derive(Clone, Copy, Debug, Default, Deserialize, Serialize, ToSchema, sqlx::Type)]
#[serde(rename_all = "snake_case")]
#[sqlx(rename_all = "snake_case")]
pub enum ItemStatus {
    #[default]
    Idea,
    Planned,
    InProgress,
    Completed,
    Discarded,
}

#[derive(Clone, Copy, Debug, Default, Serialize, ToSchema)]
pub struct Progress {
    pub completed: i64,
    pub committed: i64,
}

#[derive(Serialize, ToSchema)]
pub struct Project {
    pub id: i64,
    pub name: String,
    pub description: String,
    pub status: ProjectStatus,
    #[schema(required)]
    pub start_date: Option<Date>,
    #[schema(required)]
    pub target_date: Option<Date>,
    #[schema(required)]
    pub repository_url: Option<String>,
    #[schema(required)]
    pub archived_at: Option<Timestamp>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
    pub personal: bool,
    pub progress: Progress,
    pub milestones: Vec<Milestone>,
}

#[derive(Serialize, ToSchema)]
pub struct Milestone {
    pub id: i64,
    pub project_id: i64,
    pub name: String,
    pub description: String,
    #[schema(required)]
    pub target_date: Option<Date>,
    #[schema(required)]
    pub completed_at: Option<Timestamp>,
    pub progress: Progress,
}

#[derive(Serialize, ToSchema, sqlx::FromRow)]
pub struct Item {
    pub id: i64,
    pub project_id: i64,
    #[schema(required)]
    pub milestone_id: Option<i64>,
    pub title: String,
    pub description: String,
    pub status: ItemStatus,
    pub creator_name: String,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

#[derive(Clone, Copy, Debug, Default, Serialize, ToSchema, sqlx::FromRow)]
pub struct TaskProgress {
    pub completed: i64,
    pub total: i64,
}

#[derive(Serialize, ToSchema, sqlx::FromRow)]
pub struct PersonalItem {
    pub id: i64,
    pub project_id: i64,
    #[schema(required)]
    pub milestone_id: Option<i64>,
    pub title: String,
    pub status: ItemStatus,
    #[sqlx(flatten)]
    pub tasks: TaskProgress,
}

#[derive(Serialize, ToSchema)]
pub struct ProjectPlan {
    pub project: Project,
    pub items: Vec<Item>,
}

#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct CreateProject {
    pub name: String,
    #[serde(default)]
    pub description: String,
    pub status: ProjectStatus,
    pub start_date: Option<Date>,
    pub target_date: Option<Date>,
    pub repository_url: Option<String>,
}

#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct UpdateProject {
    pub name: Option<String>,
    pub description: Option<String>,
    pub status: Option<ProjectStatus>,
    #[serde(default, deserialize_with = "nullable")]
    pub start_date: Option<Option<Date>>,
    #[serde(default, deserialize_with = "nullable")]
    pub target_date: Option<Option<Date>>,
    #[serde(default, deserialize_with = "nullable")]
    pub repository_url: Option<Option<String>>,
}

#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct CreateMilestone {
    pub name: String,
    #[serde(default)]
    pub description: String,
    pub target_date: Option<Date>,
}

#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct UpdateMilestone {
    pub name: Option<String>,
    pub description: Option<String>,
    #[serde(default, deserialize_with = "nullable")]
    pub target_date: Option<Option<Date>>,
    pub completed: Option<bool>,
}

#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct MoveMilestone {
    pub after_id: Option<i64>,
}

#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct CreateItem {
    pub title: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub status: ItemStatus,
    pub milestone_id: Option<i64>,
}

#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct UpdateItem {
    pub title: Option<String>,
    pub description: Option<String>,
    pub status: Option<ItemStatus>,
    #[serde(default, deserialize_with = "nullable")]
    pub milestone_id: Option<Option<i64>>,
}

#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct MoveItem {
    pub after_id: Option<i64>,
    pub status: Option<ItemStatus>,
    #[serde(default, deserialize_with = "nullable")]
    pub milestone_id: Option<Option<i64>>,
}
