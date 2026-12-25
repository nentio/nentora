mod handlers;
mod model;
mod service;

use utoipa_axum::{router::OpenApiRouter, routes};

use crate::api::AppState;

pub use model::{Profile, Role};
pub use service::{ensure_admin, has_active_admin, profile};

pub fn routes() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(handlers::get_profile, handlers::update_profile))
        .routes(routes!(handlers::list_accounts, handlers::create_account))
        .routes(routes!(handlers::update_account))
        .routes(routes!(handlers::reset_password))
        .routes(routes!(handlers::reset_mfa))
}
