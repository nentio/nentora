use std::sync::Arc;

use axum::{Router, extract::DefaultBodyLimit, middleware, routing::get};
use sqlx::SqlitePool;
use tower_http::{compression::CompressionLayer, trace::TraceLayer};
use utoipa::{
    OpenApi, ToSchema,
    openapi::{ContentBuilder, RefOr, ResponseBuilder, schema::Schema},
};
use utoipa_axum::router::OpenApiRouter;

use crate::{
    assets,
    auth::{self, password::Hasher, rate_limit::RateLimiter},
    config::Config,
    error::{ApiError, ErrorBody},
    projects, security, tasks, users,
};

const BODY_LIMIT_BYTES: usize = 256 * 1024;

#[derive(Clone)]
pub struct AppState {
    pub db: SqlitePool,
    pub config: Arc<Config>,
    pub hasher: Hasher,
    pub limiter: Arc<RateLimiter>,
}

impl AppState {
    pub fn new(db: SqlitePool, config: Config) -> Self {
        Self {
            db,
            config: Arc::new(config),
            hasher: Hasher::default(),
            limiter: Arc::default(),
        }
    }
}

#[derive(OpenApi)]
#[openapi(
    info(title = "Nentora API", description = "Internal API of Nentora"),
    components(schemas(ErrorBody))
)]
struct ApiDoc;

fn routes() -> OpenApiRouter<AppState> {
    let v1 = OpenApiRouter::new()
        .merge(auth::routes())
        .merge(users::routes())
        .merge(tasks::routes())
        .merge(projects::routes());
    OpenApiRouter::with_openapi(ApiDoc::openapi()).nest("/api/v1", v1)
}

pub fn openapi_json() -> anyhow::Result<String> {
    let mut document = routes().into_openapi();
    let error_schema: RefOr<Schema> =
        utoipa::openapi::Ref::from_schema_name(ErrorBody::name()).into();
    for item in document.paths.paths.values_mut() {
        let operations = [
            &mut item.get,
            &mut item.post,
            &mut item.patch,
            &mut item.delete,
        ];
        for operation in operations.into_iter().flatten() {
            let response = ResponseBuilder::new()
                .description("Structured error")
                .content(
                    "application/json",
                    ContentBuilder::new()
                        .schema(Some(error_schema.clone()))
                        .build(),
                )
                .build();
            operation
                .responses
                .responses
                .insert("default".to_owned(), response.into());
        }
    }
    Ok(document.to_pretty_json()? + "\n")
}

pub fn router(state: AppState) -> Router {
    let (api, _) = routes().split_for_parts();
    let api = api
        .route(
            "/api/{*path}",
            get(unknown_endpoint).fallback(unknown_endpoint),
        )
        .layer(middleware::from_fn_with_state(
            state.clone(),
            security::require_same_origin,
        ))
        .layer(DefaultBodyLimit::max(BODY_LIMIT_BYTES));
    let web = Router::new()
        .fallback(get(assets::serve))
        .layer(CompressionLayer::new());

    Router::new()
        .route("/healthz", get(health))
        .merge(api)
        .fallback_service(web)
        .layer(middleware::from_fn_with_state(
            state.clone(),
            security::response_headers,
        ))
        .layer(TraceLayer::new_for_http())
        .with_state(state)
}

async fn unknown_endpoint() -> ApiError {
    ApiError::NotFound
}

async fn health(
    axum::extract::State(state): axum::extract::State<AppState>,
) -> Result<&'static str, ApiError> {
    sqlx::query("SELECT 1 FROM users LIMIT 1")
        .execute(&state.db)
        .await?;
    Ok("ok")
}
