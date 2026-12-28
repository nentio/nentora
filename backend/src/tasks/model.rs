use serde::{Deserialize, Serialize};
use time::Date;
use utoipa::{IntoParams, ToSchema};

use super::recurrence::Recurrence;
use crate::{extract::nullable, timestamp::Timestamp};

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
    pub scheduled_date: Option<Date>,
    #[schema(required)]
    pub deadline: Option<Date>,
    #[schema(required)]
    pub recurrence: Option<Recurrence>,
    #[schema(required)]
    pub item_id: Option<i64>,
    #[schema(required)]
    pub completed_at: Option<Timestamp>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
    pub subtasks: Vec<Subtask>,
}

#[derive(Serialize, ToSchema)]
pub struct Subtask {
    pub id: i64,
    pub title: String,
    #[schema(required)]
    pub completed_at: Option<Timestamp>,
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
    pub scheduled_date: Option<Date>,
    pub deadline: Option<Date>,
    pub recurrence: Option<Recurrence>,
    pub item_id: Option<i64>,
    pub milestone_id: Option<i64>,
}

#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct UpdateTask {
    pub title: Option<String>,
    pub description: Option<String>,
    pub priority: Option<Priority>,
    #[serde(default, deserialize_with = "nullable")]
    pub scheduled_date: Option<Option<Date>>,
    #[serde(default, deserialize_with = "nullable")]
    pub deadline: Option<Option<Date>>,
    #[serde(default, deserialize_with = "nullable")]
    pub recurrence: Option<Option<Recurrence>>,
    #[serde(default, deserialize_with = "nullable")]
    pub item_id: Option<Option<i64>>,
}

#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct CompleteTask {
    pub today: Date,
}

#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct MoveTask {
    pub after_id: Option<i64>,
    #[serde(default, deserialize_with = "nullable")]
    pub scheduled_date: Option<Option<Date>>,
}

#[derive(Deserialize, IntoParams)]
#[serde(deny_unknown_fields)]
#[into_params(parameter_in = Query)]
pub struct CompletedQuery {
    pub since: Option<Timestamp>,
    pub before: Option<Timestamp>,
    pub before_id: Option<i64>,
}

#[derive(Serialize, ToSchema)]
pub struct CompletedPage {
    pub tasks: Vec<Task>,
    pub has_more: bool,
}
