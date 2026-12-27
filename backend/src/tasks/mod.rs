mod handlers;
mod model;
mod recurrence;
mod service;

use utoipa_axum::{router::OpenApiRouter, routes};

use crate::api::AppState;

pub fn routes() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(handlers::list_open_tasks, handlers::create_task))
        .routes(routes!(handlers::list_completed_tasks))
        .routes(routes!(handlers::list_item_tasks))
        .routes(routes!(
            handlers::get_task,
            handlers::update_task,
            handlers::delete_task
        ))
        .routes(routes!(handlers::complete_task))
        .routes(routes!(handlers::reopen_task))
        .routes(routes!(handlers::move_task))
}
