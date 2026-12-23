use axum::{
    Router,
    body::Body,
    http::{Method, Request, StatusCode, header},
    response::Response,
};
use http_body_util::BodyExt;
use nentora::{
    api::{self, AppState},
    config::Config,
    db, users,
};
use serde_json::{Value, json};
use sqlx::SqlitePool;
use tempfile::TempDir;
use tower::ServiceExt;

pub const ORIGIN: &str = "http://localhost:8080";
pub const ADMIN_PASSWORD: &str = "quiet morning walk";
pub const MEMBER_PASSWORD: &str = "slow river evening";

pub struct TestApp {
    pub pool: SqlitePool,
    router: Router,
    _directory: TempDir,
}

pub struct Client<'a> {
    app: &'a TestApp,
    pub cookie: String,
}

pub struct Reply {
    pub status: StatusCode,
    pub body: Value,
}

impl TestApp {
    pub async fn new() -> Self {
        Self::with_config(ORIGIN, false).await
    }

    pub async fn with_config(origin: &str, trust_proxy: bool) -> Self {
        let directory = tempfile::tempdir().unwrap();
        let pool = db::connect(&directory.path().join("test.db"))
            .await
            .unwrap();
        users::create_admin(&pool, "ada", "Ada", ADMIN_PASSWORD)
            .await
            .unwrap();
        let config = Config::new(origin, trust_proxy).unwrap();
        Self {
            router: api::router(AppState::new(pool.clone(), config)),
            pool,
            _directory: directory,
        }
    }

    pub async fn raw(&self, request: Request<Body>) -> Response {
        self.router.clone().oneshot(request).await.unwrap()
    }

    pub async fn login_response(&self, credentials: Value) -> Response {
        self.raw(
            Request::post("/api/v1/auth/login")
                .header(header::ORIGIN, ORIGIN)
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(credentials.to_string()))
                .unwrap(),
        )
        .await
    }

    pub async fn login(&self, username: &str, password: &str) -> Client<'_> {
        let response = self
            .login_response(json!({ "username": username, "password": password }))
            .await;
        assert_eq!(response.status(), StatusCode::OK);
        Client {
            app: self,
            cookie: session_cookie(&response),
        }
    }

    pub async fn admin(&self) -> Client<'_> {
        self.login("ada", ADMIN_PASSWORD).await
    }

    pub async fn member(&self, username: &str) -> Client<'_> {
        let created = self
            .admin()
            .await
            .post(
                "/admin/users",
                json!({ "username": username, "display_name": username, "role": "member" }),
            )
            .await;
        let temporary = created.body["temporary_password"].as_str().unwrap();
        let client = self.login(username, temporary).await;
        let changed = client
            .post(
                "/me/password",
                json!({ "current_password": temporary, "new_password": MEMBER_PASSWORD }),
            )
            .await;
        assert_eq!(changed.status, StatusCode::NO_CONTENT);
        client
    }
}

pub fn session_cookie(response: &Response) -> String {
    let cookie = response.headers()[header::SET_COOKIE].to_str().unwrap();
    cookie.split(';').next().unwrap().to_owned()
}

pub async fn body(response: Response) -> Value {
    let bytes = response.into_body().collect().await.unwrap().to_bytes();
    serde_json::from_slice(&bytes).unwrap_or(Value::Null)
}

impl Client<'_> {
    async fn send(&self, method: Method, path: &str, payload: Option<Value>) -> Reply {
        let mut request = Request::builder()
            .method(method)
            .uri(format!("/api/v1{path}"))
            .header(header::COOKIE, &self.cookie)
            .header(header::ORIGIN, ORIGIN);
        if payload.is_some() {
            request = request.header(header::CONTENT_TYPE, "application/json");
        }
        let payload = payload.map_or(Body::empty(), |payload| Body::from(payload.to_string()));
        let response = self.app.raw(request.body(payload).unwrap()).await;
        Reply {
            status: response.status(),
            body: body(response).await,
        }
    }

    pub async fn get(&self, path: &str) -> Reply {
        self.send(Method::GET, path, None).await
    }

    pub async fn post(&self, path: &str, payload: Value) -> Reply {
        self.send(Method::POST, path, Some(payload)).await
    }

    pub async fn post_empty(&self, path: &str) -> Reply {
        self.send(Method::POST, path, None).await
    }

    pub async fn patch(&self, path: &str, payload: Value) -> Reply {
        self.send(Method::PATCH, path, Some(payload)).await
    }

    pub async fn delete(&self, path: &str) -> Reply {
        self.send(Method::DELETE, path, None).await
    }

    pub async fn delete_with(&self, path: &str, payload: Value) -> Reply {
        self.send(Method::DELETE, path, Some(payload)).await
    }
}

pub fn titles(tasks: &Value) -> Vec<&str> {
    tasks
        .as_array()
        .unwrap()
        .iter()
        .map(|entry| entry["title"].as_str().unwrap())
        .collect()
}
