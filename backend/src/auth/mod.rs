mod extract;
mod handlers;
pub mod mfa;
pub mod password;
pub mod rate_limit;
mod service;
mod session;

use utoipa_axum::{router::OpenApiRouter, routes};

use crate::api::AppState;

pub use extract::{AdminUser, CurrentUser, PendingUser};
pub use session::revoke_all as revoke_all_sessions;

pub fn routes() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(handlers::login))
        .routes(routes!(handlers::logout))
        .routes(routes!(handlers::change_password))
        .routes(routes!(
            handlers::list_sessions,
            handlers::revoke_other_sessions
        ))
        .routes(routes!(handlers::revoke_session))
        .routes(routes!(handlers::start_mfa_setup, handlers::disable_mfa))
        .routes(routes!(handlers::enable_mfa))
        .routes(routes!(handlers::regenerate_recovery_codes))
}
