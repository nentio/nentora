mod handlers;
mod items;
mod milestones;
mod model;
mod service;

pub use items::{create_in_milestone, is_personal as is_personal_item};
use utoipa_axum::{router::OpenApiRouter, routes};

use crate::api::AppState;

pub fn routes() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(handlers::list_projects, handlers::create_project))
        .routes(routes!(
            handlers::list_personal_projects,
            handlers::create_personal_project
        ))
        .routes(routes!(handlers::list_personal_items))
        .routes(routes!(
            handlers::get_project,
            handlers::update_project,
            handlers::delete_project
        ))
        .routes(routes!(handlers::archive_project))
        .routes(routes!(handlers::restore_project))
        .routes(routes!(handlers::create_milestone))
        .routes(routes!(
            handlers::update_milestone,
            handlers::delete_milestone
        ))
        .routes(routes!(handlers::move_milestone))
        .routes(routes!(handlers::create_item))
        .routes(routes!(handlers::update_item, handlers::delete_item))
        .routes(routes!(handlers::move_item))
}
