use axum::http::StatusCode;
use nentora::users;
use serde_json::json;

use crate::support::{ADMIN_PASSWORD, MEMBER_PASSWORD, TestApp};

#[tokio::test]
async fn configured_administrator_is_created_once() {
    let app = TestApp::new().await;
    users::ensure_admin(&app.pool, "Grace", "long winter evening")
        .await
        .unwrap();
    users::ensure_admin(&app.pool, "grace", "another long password")
        .await
        .unwrap();
    let profile = app
        .login("grace", "long winter evening")
        .await
        .get("/me")
        .await;
    assert_eq!(profile.body["display_name"], "Grace");
    assert_eq!(profile.body["role"], "admin");
    assert_eq!(profile.body["must_change_password"], false);
}

#[tokio::test]
async fn configured_administrator_never_changes_an_existing_account() {
    let app = TestApp::new().await;
    app.member("mira").await;
    users::ensure_admin(&app.pool, "mira", ADMIN_PASSWORD)
        .await
        .unwrap();
    let profile = app.login("mira", MEMBER_PASSWORD).await.get("/me").await;
    assert_eq!(profile.body["role"], "member");
}

#[tokio::test]
async fn configured_administrator_needs_valid_credentials() {
    let app = TestApp::new().await;
    for (username, password) in [("grace", "short"), ("", ADMIN_PASSWORD)] {
        assert!(
            users::ensure_admin(&app.pool, username, password)
                .await
                .is_err()
        );
    }
}

#[tokio::test]
async fn members_cannot_reach_administration() {
    let app = TestApp::new().await;
    let member = app.member("mira").await;
    let account = json!({ "username": "new", "display_name": "New", "role": "admin" });
    for reply in [
        member.get("/admin/users").await,
        member.post("/admin/users", account).await,
        member
            .patch("/admin/users/1", json!({ "disabled": true }))
            .await,
        member.post_empty("/admin/users/1/reset-password").await,
        member.delete("/admin/users/1/mfa").await,
    ] {
        assert_eq!(reply.status, StatusCode::FORBIDDEN);
    }
}

#[tokio::test]
async fn temporary_passwords_must_be_replaced_first() {
    let app = TestApp::new().await;
    let created = app
        .admin()
        .await
        .post(
            "/admin/users",
            json!({ "username": "Mira", "display_name": "Mira", "role": "member" }),
        )
        .await;
    assert_eq!(created.status, StatusCode::CREATED);
    assert_eq!(created.body["account"]["username"], "mira");
    let temporary = created.body["temporary_password"].as_str().unwrap();
    let client = app.login("mira", temporary).await;
    assert_eq!(client.get("/me").await.body["must_change_password"], true);
    let blocked = client.get("/me/sessions").await;
    assert_eq!(blocked.status, StatusCode::FORBIDDEN);
    assert_eq!(blocked.body["error"]["code"], "password_change_required");
}

#[tokio::test]
async fn usernames_are_unique_and_well_formed() {
    let app = TestApp::new().await;
    let admin = app.admin().await;
    for username in ["ADA", "a", "has space", "naïve"] {
        let reply = admin
            .post(
                "/admin/users",
                json!({ "username": username, "display_name": "X", "role": "member" }),
            )
            .await;
        assert_eq!(reply.status, StatusCode::UNPROCESSABLE_ENTITY, "{username}");
        assert_eq!(reply.body["error"]["field"], "username");
    }
}

#[tokio::test]
async fn disabling_an_account_ends_its_access() {
    let app = TestApp::new().await;
    let member = app.member("mira").await;
    let admin = app.admin().await;
    let disabled = admin
        .patch("/admin/users/2", json!({ "disabled": true }))
        .await;
    assert!(disabled.body["disabled_at"].is_string());
    assert_eq!(member.get("/me").await.status, StatusCode::UNAUTHORIZED);
    let login = app
        .login_response(json!({ "username": "mira", "password": MEMBER_PASSWORD }))
        .await;
    assert_eq!(login.status(), StatusCode::UNAUTHORIZED);
    admin
        .patch("/admin/users/2", json!({ "disabled": false }))
        .await;
    app.login("mira", MEMBER_PASSWORD).await;
}

#[tokio::test]
async fn administrators_cannot_lock_themselves_out() {
    let app = TestApp::new().await;
    let admin = app.admin().await;
    for changes in [json!({ "disabled": true }), json!({ "role": "member" })] {
        assert_eq!(
            admin.patch("/admin/users/1", changes).await.status,
            StatusCode::CONFLICT
        );
    }
}

#[tokio::test]
async fn recovery_replaces_the_password_and_ends_sessions() {
    let app = TestApp::new().await;
    let member = app.member("mira").await;
    let reset = app
        .admin()
        .await
        .post_empty("/admin/users/2/reset-password")
        .await;
    assert_eq!(member.get("/me").await.status, StatusCode::UNAUTHORIZED);
    let temporary = reset.body["temporary_password"].as_str().unwrap();
    let client = app.login("mira", temporary).await;
    assert_eq!(client.get("/me").await.body["must_change_password"], true);
}

#[tokio::test]
async fn profiles_keep_preferences() {
    let app = TestApp::new().await;
    let client = app.member("mira").await;
    let updated = client
        .patch(
            "/me",
            json!({ "display_name": "Mira L.", "theme": "dark", "week_start": "sunday" }),
        )
        .await;
    assert_eq!(updated.body["display_name"], "Mira L.");
    assert_eq!(updated.body["theme"], "dark");
    let renamed = client.patch("/me", json!({ "display_name": "Mira" })).await;
    assert_eq!(renamed.body["theme"], "dark");
    assert_eq!(renamed.body["week_start"], "sunday");
    let escalated = client.patch("/me", json!({ "role": "admin" })).await;
    assert_eq!(escalated.status, StatusCode::BAD_REQUEST);
}
