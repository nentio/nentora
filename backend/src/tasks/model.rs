use chrono::{DateTime, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use utoipa::{IntoParams, ToSchema};

use super::recurrence::Recurrence;
use crate::extract::nullable;

#[derive(
    Clone, Copy, Debug, Default, Deserialize, Eq, PartialEq, Serialize, ToSchema, sqlx::Type,
)]
#[serde(rename_all = "snake_case")]
#[sqlx(rename_all = "snake_case")]
pub enum Priority {
    #[default]
    None,
    Low,
    Medium,
    High,
}

#[derive(Serialize, ToSchema)]
pub struct Task {
    pub id: i64,
    pub title: String,
    pub description: String,
    pub priority: Priority,
    #[schema(required)]
    pub scheduled_date: Option<NaiveDate>,
    #[schema(required)]
    pub deadline: Option<NaiveDate>,
    #[schema(required)]
    pub recurrence: Option<Recurrence>,
    #[schema(required)]
    pub completed_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub subtasks: Vec<Subtask>,
}

#[derive(Serialize, ToSchema)]
pub struct Subtask {
    pub id: i64,
    pub title: String,
    #[schema(required)]
    pub completed_at: Option<DateTime<Utc>>,
}

#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct CreateTask {
    pub title: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub priority: Priority,
    pub parent_id: Option<i64>,
    pub scheduled_date: Option<NaiveDate>,
    pub deadline: Option<NaiveDate>,
    pub recurrence: Option<Recurrence>,
}

#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct UpdateTask {
    pub title: Option<String>,
    pub description: Option<String>,
    pub priority: Option<Priority>,
    #[serde(default, deserialize_with = "nullable")]
    pub scheduled_date: Option<Option<NaiveDate>>,
    #[serde(default, deserialize_with = "nullable")]
    pub deadline: Option<Option<NaiveDate>>,
    #[serde(default, deserialize_with = "nullable")]
    pub recurrence: Option<Option<Recurrence>>,
}

#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct CompleteTask {
    pub today: NaiveDate,
}

#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct MoveTask {
    pub after_id: Option<i64>,
    #[serde(default, deserialize_with = "nullable")]
    pub scheduled_date: Option<Option<NaiveDate>>,
}

#[derive(Deserialize, IntoParams)]
#[serde(deny_unknown_fields)]
#[into_params(parameter_in = Query)]
pub struct CompletedQuery {
    pub since: Option<DateTime<Utc>>,
    pub before_id: Option<i64>,
}

#[derive(Serialize, ToSchema)]
pub struct CompletedPage {
    pub tasks: Vec<Task>,
    pub has_more: bool,
}
