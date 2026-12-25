use std::time::{Duration, SystemTime, UNIX_EPOCH};

use axum::{
    body::Body,
    http::{Request, StatusCode, header},
};
use serde_json::json;
use totp_rs::{Builder, Secret};

use crate::support::{ADMIN_PASSWORD, Client, ORIGIN, TestApp, body, session_cookie};

#[tokio::test]
async fn login_sets_a_hardened_cookie_and_logout_revokes_it() {
    let app = TestApp::with_config("https://plan.example.com", false).await;
    let request = Request::post("/api/v1/auth/login")
        .header(header::ORIGIN, "https://plan.example.com")
        .header(header::CONTENT_TYPE, "application/json")
        .body(Body::from(
            json!({ "username": "ADA", "password": ADMIN_PASSWORD }).to_string(),
        ))
        .unwrap();
    let response = app.raw(request).await;
    assert_eq!(response.status(), StatusCode::OK);
    let cookie = response.headers()[header::SET_COOKIE].to_str().unwrap();
    for attribute in [
        "__Host-nentora_session=",
        "HttpOnly",
        "Secure",
        "SameSite=Strict",
        "Path=/",
    ] {
        assert!(
            cookie.contains(attribute),
            "{attribute} missing in {cookie}"
        );
    }
    assert!(
        response
            .headers()
            .contains_key(header::STRICT_TRANSPORT_SECURITY)
    );

    let app = TestApp::new().await;
    let client = app.admin().await;
    assert_eq!(client.get("/me").await.status, StatusCode::OK);
    assert_eq!(
        client.post_empty("/auth/logout").await.status,
        StatusCode::NO_CONTENT
    );
    assert_eq!(client.get("/me").await.status, StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn failures_do_not_reveal_whether_an_account_exists() {
    let app = TestApp::new().await;
    let known = app
        .login_response(json!({ "username": "ada", "password": "wrong" }))
        .await;
    let unknown = app
        .login_response(json!({ "username": "nobody", "password": "wrong" }))
        .await;
    assert_eq!(known.status(), unknown.status());
    assert_eq!(body(known).await, body(unknown).await);
}

#[tokio::test]
async fn repeated_failures_are_rate_limited_even_with_the_right_password() {
    let app = TestApp::new().await;
    for _ in 0..10 {
        let response = app
            .login_response(json!({ "username": "ada", "password": "wrong" }))
            .await;
        assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
    }
    let response = app
        .login_response(json!({ "username": "ada", "password": ADMIN_PASSWORD }))
        .await;
    assert_eq!(response.status(), StatusCode::TOO_MANY_REQUESTS);
    assert!(response.headers().contains_key(header::RETRY_AFTER));
}

#[tokio::test]
async fn forwarded_addresses_count_only_when_the_proxy_is_trusted() {
    for (trust_proxy, expected) in [
        (true, StatusCode::OK),
        (false, StatusCode::TOO_MANY_REQUESTS),
    ] {
        let app = TestApp::with_config(ORIGIN, trust_proxy).await;
        let attempt = |address: &'static str, password: &'static str| {
            Request::post("/api/v1/auth/login")
                .header(header::ORIGIN, ORIGIN)
                .header("x-forwarded-for", address)
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    json!({ "username": "ada", "password": password }).to_string(),
                ))
                .unwrap()
        };
        for _ in 0..10 {
            app.raw(attempt("198.51.100.1", "wrong")).await;
        }
        let response = app
            .raw(attempt("198.51.100.1, 198.51.100.2", ADMIN_PASSWORD))
            .await;
        assert_eq!(response.status(), expected);
    }
}

#[tokio::test]
async fn state_changes_require_the_same_origin() {
    let app = TestApp::new().await;
    let client = app.admin().await;
    let request = |name: &'static str, value: &'static str| {
        Request::patch("/api/v1/me")
            .header(header::COOKIE, &client.cookie)
            .header(header::CONTENT_TYPE, "application/json")
            .header(name, value)
            .body(Body::from(json!({ "theme": "dark" }).to_string()))
            .unwrap()
    };
    for (name, value, expected) in [
        ("origin", ORIGIN, StatusCode::OK),
        ("sec-fetch-site", "same-origin", StatusCode::OK),
        ("origin", "https://evil.example", StatusCode::FORBIDDEN),
        ("origin", "null", StatusCode::FORBIDDEN),
        ("sec-fetch-site", "same-site", StatusCode::FORBIDDEN),
        ("sec-fetch-site", "cross-site", StatusCode::FORBIDDEN),
        ("x-unrelated", "1", StatusCode::FORBIDDEN),
    ] {
        let response = app.raw(request(name, value)).await;
        assert_eq!(response.status(), expected, "{name}: {value}");
    }
}

#[tokio::test]
async fn expired_and_idle_sessions_are_rejected() {
    let app = TestApp::new().await;
    for column in ["expires_at", "last_seen_at"] {
        let client = app.admin().await;
        assert_eq!(client.get("/me").await.status, StatusCode::OK);
        let statement = match column {
            "expires_at" => "UPDATE sessions SET expires_at = '2020-01-01T00:00:00+00:00'",
            _ => "UPDATE sessions SET last_seen_at = '2020-01-01T00:00:00+00:00'",
        };
        sqlx::query(statement).execute(&app.pool).await.unwrap();
        assert_eq!(
            client.get("/me").await.status,
            StatusCode::UNAUTHORIZED,
            "{column}"
        );
    }
}

#[tokio::test]
async fn users_manage_only_their_own_sessions() {
    let app = TestApp::new().await;
    let member = app.member("mira").await;
    let first = app.admin().await;
    let second = app.admin().await;

    let sessions = second.get("/me/sessions").await.body;
    let other = sessions
        .as_array()
        .unwrap()
        .iter()
        .find(|session| session["current"] == false)
        .unwrap()["id"]
        .clone();
    assert_eq!(
        member.delete(&format!("/me/sessions/{other}")).await.status,
        StatusCode::NOT_FOUND
    );
    assert_eq!(
        second.delete("/me/sessions").await.status,
        StatusCode::NO_CONTENT
    );
    assert_eq!(first.get("/me").await.status, StatusCode::UNAUTHORIZED);
    assert_eq!(second.get("/me").await.status, StatusCode::OK);
    assert_eq!(member.get("/me").await.status, StatusCode::OK);
}

#[tokio::test]
async fn changing_the_password_signs_out_other_sessions() {
    let app = TestApp::new().await;
    let other = app.admin().await;
    let client = app.admin().await;
    let wrong = client
        .post(
            "/me/password",
            json!({ "current_password": "wrong", "new_password": "a brand new phrase" }),
        )
        .await;
    assert_eq!(wrong.status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(wrong.body["error"]["field"], "current_password");
    let changed = client
        .post(
            "/me/password",
            json!({ "current_password": ADMIN_PASSWORD, "new_password": "a brand new phrase" }),
        )
        .await;
    assert_eq!(changed.status, StatusCode::NO_CONTENT);
    assert_eq!(other.get("/me").await.status, StatusCode::UNAUTHORIZED);
    assert_eq!(client.get("/me").await.status, StatusCode::OK);
}

#[tokio::test]
async fn a_login_in_progress_fails_when_the_account_changes() {
    for change in [
        "UPDATE users SET password_hash = (SELECT password_hash FROM users WHERE username = 'mira')
         WHERE username = 'ada'",
        "UPDATE users SET disabled_at = '2026-01-01T00:00:00+00:00' WHERE username = 'ada'",
        "UPDATE users SET totp_secret = randomblob(20) WHERE username = 'ada'",
    ] {
        let app = TestApp::new().await;
        app.member("mira").await;
        let mut transaction = app.pool.begin_with("BEGIN IMMEDIATE").await.unwrap();
        sqlx::query(change)
            .execute(&mut *transaction)
            .await
            .unwrap();
        let login = app.login_response(json!({ "username": "ada", "password": ADMIN_PASSWORD }));
        let commit = async {
            tokio::time::sleep(Duration::from_millis(500)).await;
            transaction.commit().await.unwrap();
        };
        let (response, ()) = tokio::join!(login, commit);
        assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
        assert!(!response.headers().contains_key(header::SET_COOKIE));
    }
}

#[tokio::test]
async fn a_password_change_in_progress_does_not_undo_a_reset() {
    let app = TestApp::new().await;
    app.member("mira").await;
    let client = app.admin().await;
    let mut transaction = app.pool.begin_with("BEGIN IMMEDIATE").await.unwrap();
    sqlx::query(
        "UPDATE users SET must_change_password = 1,
                password_hash = (SELECT password_hash FROM users WHERE username = 'mira')
         WHERE username = 'ada'",
    )
    .execute(&mut *transaction)
    .await
    .unwrap();
    let change = client.post(
        "/me/password",
        json!({ "current_password": ADMIN_PASSWORD, "new_password": "a brand new phrase" }),
    );
    let commit = async {
        tokio::time::sleep(Duration::from_millis(500)).await;
        transaction.commit().await.unwrap();
    };
    let (changed, ()) = tokio::join!(change, commit);
    assert_eq!(changed.status, StatusCode::UNAUTHORIZED);
    let login = app
        .login_response(json!({ "username": "ada", "password": "a brand new phrase" }))
        .await;
    assert_eq!(login.status(), StatusCode::UNAUTHORIZED);
}

fn code(secret: &str, step_offset: u64) -> String {
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap()
        .as_secs();
    let totp = Builder::new()
        .with_secret(Secret::try_from_base32(secret).unwrap())
        .with_account_name("ada")
        .with_issuer(Some("Nentora"))
        .build()
        .unwrap();
    totp.generate(now + step_offset * 30).to_string()
}

async fn start_two_factor(client: &Client<'_>) -> String {
    let setup = client
        .post("/me/mfa", json!({ "password": ADMIN_PASSWORD }))
        .await;
    setup.body["secret"].as_str().unwrap().to_owned()
}

#[tokio::test]
async fn changing_two_factor_signs_out_other_sessions() {
    let app = TestApp::new().await;
    let other = app.admin().await;
    let client = app.admin().await;
    let secret = start_two_factor(&client).await;
    assert_eq!(other.get("/me").await.status, StatusCode::OK);
    let enabled = client
        .post("/me/mfa/enable", json!({ "code": code(&secret, 0) }))
        .await;
    assert_eq!(enabled.status, StatusCode::OK);
    assert_eq!(other.get("/me").await.status, StatusCode::UNAUTHORIZED);
    assert_eq!(client.get("/me").await.status, StatusCode::OK);

    let login = app
        .login_response(json!({
            "username": "ada", "password": ADMIN_PASSWORD, "code": code(&secret, 1)
        }))
        .await;
    assert_eq!(login.status(), StatusCode::OK);
    let disabled = client
        .delete_with("/me/mfa", json!({ "password": ADMIN_PASSWORD }))
        .await;
    assert_eq!(disabled.status, StatusCode::NO_CONTENT);
    let remaining = client.get("/me/sessions").await.body;
    assert_eq!(remaining.as_array().unwrap().len(), 1);
    assert_eq!(remaining[0]["current"], true);
}

#[tokio::test]
async fn a_revoked_session_cannot_finish_a_credential_change() {
    #[derive(Debug)]
    enum Change {
        Password,
        EnableMfa,
        DisableMfa,
        RecoveryCodes,
    }
    for change in [
        Change::Password,
        Change::EnableMfa,
        Change::DisableMfa,
        Change::RecoveryCodes,
    ] {
        let app = TestApp::new().await;
        let client = app.admin().await;
        let secret = start_two_factor(&client).await;
        if matches!(change, Change::DisableMfa | Change::RecoveryCodes) {
            client
                .post("/me/mfa/enable", json!({ "code": code(&secret, 0) }))
                .await;
        }
        let mut transaction = app.pool.begin_with("BEGIN IMMEDIATE").await.unwrap();
        sqlx::query("DELETE FROM sessions")
            .execute(&mut *transaction)
            .await
            .unwrap();
        let confirmation = json!({ "password": ADMIN_PASSWORD });
        let request = async {
            match change {
                Change::Password => {
                    let passwords = json!({
                        "current_password": ADMIN_PASSWORD, "new_password": "a brand new phrase"
                    });
                    client.post("/me/password", passwords).await
                }
                Change::EnableMfa => {
                    let confirmation = json!({ "code": code(&secret, 0) });
                    client.post("/me/mfa/enable", confirmation).await
                }
                Change::DisableMfa => client.delete_with("/me/mfa", confirmation).await,
                Change::RecoveryCodes => client.post("/me/mfa/recovery-codes", confirmation).await,
            }
        };
        let commit = async {
            tokio::time::sleep(Duration::from_millis(500)).await;
            transaction.commit().await.unwrap();
        };
        let (reply, ()) = tokio::join!(request, commit);
        assert_eq!(reply.status, StatusCode::UNAUTHORIZED, "{change:?}");
    }
}

#[tokio::test]
async fn two_factor_codes_are_required_and_single_use() {
    let app = TestApp::new().await;
    let client = app.admin().await;
    let denied = client.post("/me/mfa", json!({ "password": "wrong" })).await;
    assert_eq!(denied.status, StatusCode::UNPROCESSABLE_ENTITY);
    let setup = client
        .post("/me/mfa", json!({ "password": ADMIN_PASSWORD }))
        .await;
    let secret = setup.body["secret"].as_str().unwrap().to_owned();
    assert!(!setup.body["qr_png_base64"].as_str().unwrap().is_empty());

    let enabled = client
        .post("/me/mfa/enable", json!({ "code": code(&secret, 0) }))
        .await;
    assert_eq!(enabled.status, StatusCode::OK);
    let recovery = enabled.body["codes"][0].as_str().unwrap().to_owned();
    assert_eq!(enabled.body["codes"].as_array().unwrap().len(), 10);
    assert_eq!(client.get("/me").await.body["mfa_enabled"], true);

    let login = |code: Option<String>| {
        app.login_response(json!({ "username": "ada", "password": ADMIN_PASSWORD, "code": code }))
    };
    let missing = body(login(None).await).await;
    assert_eq!(missing["error"]["code"], "mfa_required");
    let invalid = body(login(Some("not-a-code".into())).await).await;
    assert_eq!(invalid["error"]["code"], "invalid_mfa_code");

    let next = code(&secret, 1);
    assert_eq!(login(Some(next.clone())).await.status(), StatusCode::OK);
    assert_eq!(login(Some(next)).await.status(), StatusCode::UNAUTHORIZED);
    assert_eq!(
        login(Some(recovery.to_uppercase())).await.status(),
        StatusCode::OK
    );
    assert_eq!(
        login(Some(recovery)).await.status(),
        StatusCode::UNAUTHORIZED
    );

    let disabled = client
        .delete_with("/me/mfa", json!({ "password": ADMIN_PASSWORD }))
        .await;
    assert_eq!(disabled.status, StatusCode::NO_CONTENT);
    assert_eq!(login(None).await.status(), StatusCode::OK);
}

#[tokio::test]
async fn logging_in_again_replaces_the_previous_session() {
    let app = TestApp::new().await;
    let client = app.admin().await;
    let request = Request::post("/api/v1/auth/login")
        .header(header::ORIGIN, ORIGIN)
        .header(header::COOKIE, &client.cookie)
        .header(header::CONTENT_TYPE, "application/json")
        .body(Body::from(
            json!({ "username": "ada", "password": ADMIN_PASSWORD }).to_string(),
        ))
        .unwrap();
    let response = app.raw(request).await;
    assert_ne!(session_cookie(&response), client.cookie);
    assert_eq!(client.get("/me").await.status, StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn responses_carry_security_headers_and_structured_errors() {
    let app = TestApp::new().await;
    let response = app
        .raw(Request::get("/api/v1/unknown").body(Body::empty()).unwrap())
        .await;
    assert_eq!(response.status(), StatusCode::NOT_FOUND);
    let headers = response.headers();
    assert!(
        headers[header::CONTENT_SECURITY_POLICY]
            .to_str()
            .unwrap()
            .contains("script-src 'self';")
    );
    assert_eq!(headers[header::CACHE_CONTROL], "no-store");
    assert_eq!(headers[header::X_CONTENT_TYPE_OPTIONS], "nosniff");
    assert_eq!(body(response).await["error"]["code"], "not_found");

    let client = app.admin().await;
    let malformed = client.patch("/me", json!({ "them": "dark" })).await;
    assert_eq!(malformed.status, StatusCode::BAD_REQUEST);
    assert_eq!(malformed.body["error"]["code"], "bad_request");
}

#[tokio::test]
async fn health_depends_on_a_readable_database() {
    let app = TestApp::new().await;
    let health = || app.raw(Request::get("/healthz").body(Body::empty()).unwrap());
    assert_eq!(health().await.status(), StatusCode::OK);
    sqlx::query("ALTER TABLE users RENAME TO missing")
        .execute(&app.pool)
        .await
        .unwrap();
    assert_eq!(health().await.status(), StatusCode::INTERNAL_SERVER_ERROR);
}

#[tokio::test]
async fn there_is_no_registration_endpoint() {
    let app = TestApp::new().await;
    for path in ["/api/v1/auth/register", "/api/v1/users", "/api/v1/signup"] {
        let request = Request::post(path)
            .header(header::ORIGIN, ORIGIN)
            .body(Body::empty())
            .unwrap();
        assert_eq!(app.raw(request).await.status(), StatusCode::NOT_FOUND);
    }
}
