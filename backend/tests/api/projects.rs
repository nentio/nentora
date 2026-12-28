use axum::http::StatusCode;
use serde_json::{Value, json};

use crate::support::{Client, TestApp, titles};

pub async fn create(client: &Client<'_>, path: &str, payload: Value) -> Value {
    let reply = client.post(path, payload).await;
    assert_eq!(reply.status, StatusCode::CREATED, "{}", reply.body);
    reply.body
}

pub async fn project(client: &Client<'_>) -> i64 {
    let project = create(
        client,
        "/projects",
        json!({ "name": "Nentora", "status": "active" }),
    )
    .await;
    project["id"].as_i64().unwrap()
}

pub async fn milestone(client: &Client<'_>, project: i64, name: &str) -> i64 {
    let project = create(
        client,
        &format!("/projects/{project}/milestones"),
        json!({ "name": name }),
    )
    .await;
    let milestones = project["milestones"].as_array().unwrap();
    milestones.last().unwrap()["id"].as_i64().unwrap()
}

pub async fn item(client: &Client<'_>, project: i64, payload: Value) -> i64 {
    let item = create(client, &format!("/projects/{project}/items"), payload).await;
    item["id"].as_i64().unwrap()
}

#[tokio::test]
async fn every_member_shares_every_project() {
    let app = TestApp::new().await;
    let admin = app.admin().await;
    let member = app.member("mira").await;
    let id = project(&admin).await;
    item(&member, id, json!({ "title": "Offline support" })).await;
    let plan = admin.get(&format!("/projects/{id}")).await.body;
    assert_eq!(plan["items"][0]["creator_name"], "mira");
    assert_eq!(plan["items"][0]["status"], "idea");
    let renamed = member
        .patch(&format!("/projects/{id}"), json!({ "name": "Nentora 2" }))
        .await;
    assert_eq!(renamed.body["name"], "Nentora 2");
}

#[tokio::test]
async fn a_project_links_to_its_repository() {
    let app = TestApp::new().await;
    let client = app.admin().await;
    let link = "https://github.com/nentio/nentora";
    let created = create(
        &client,
        "/projects",
        json!({ "name": "Nentora", "status": "active", "repository_url": link }),
    )
    .await;
    assert_eq!(created["repository_url"], link);
    let path = format!("/projects/{}", created["id"]);

    let renamed = client.patch(&path, json!({ "name": "Nentora 2" })).await;
    assert_eq!(renamed.body["repository_url"], link);
    let moved = client
        .patch(
            &path,
            json!({ "repository_url": " http://git.example.com:3000/nentora " }),
        )
        .await;
    assert_eq!(
        moved.body["repository_url"],
        "http://git.example.com:3000/nentora"
    );
    let international = client
        .patch(
            &path,
            json!({ "repository_url": "https://müller.example/nentora" }),
        )
        .await;
    assert_eq!(
        international.body["repository_url"],
        "https://xn--mller-kva.example/nentora"
    );
    let removed = client.patch(&path, json!({ "repository_url": null })).await;
    assert_eq!(removed.body["repository_url"], Value::Null);
}

#[tokio::test]
async fn a_repository_link_must_be_a_web_address() {
    let app = TestApp::new().await;
    let client = app.admin().await;
    let id = project(&client).await;
    let long = format!("https://example.com/{}", "a".repeat(2000));
    let long_once_encoded = format!("https://example.com/{}", "ü".repeat(1000));
    for link in [
        "",
        "github.com/nentio/nentora",
        "/nentio/nentora",
        "javascript:alert(1)",
        "javascript://example.com/%0Aalert(1)",
        "git@github.com:nentio/nentora.git",
        "ssh://git@github.com/nentio/nentora",
        "https://",
        "https://token@github.com/nentio/nentora",
        "https://user:secret@github.com/nentio/nentora",
        &long,
        &long_once_encoded,
    ] {
        let reply = client
            .patch(
                &format!("/projects/{id}"),
                json!({ "repository_url": link }),
            )
            .await;
        assert_eq!(reply.status, StatusCode::UNPROCESSABLE_ENTITY, "{link}");
        assert_eq!(reply.body["error"]["field"], "repository_url");
    }
}

#[tokio::test]
async fn progress_ignores_ideas_and_discarded_items() {
    let app = TestApp::new().await;
    let client = app.admin().await;
    let id = project(&client).await;
    let mvp = milestone(&client, id, "MVP").await;
    for status in ["idea", "discarded", "planned", "in_progress", "completed"] {
        let payload = json!({ "title": status, "status": status, "milestone_id": mvp });
        item(&client, id, payload).await;
    }
    item(
        &client,
        id,
        json!({ "title": "loose", "status": "completed" }),
    )
    .await;
    let project = &client.get("/projects").await.body[0];
    assert_eq!(
        project["progress"],
        json!({ "completed": 2, "committed": 4 })
    );
    assert_eq!(
        project["milestones"][0]["progress"],
        json!({ "completed": 1, "committed": 3 })
    );
}

#[tokio::test]
async fn items_move_between_columns_milestones_and_the_unplanned_list() {
    let app = TestApp::new().await;
    let client = app.admin().await;
    let id = project(&client).await;
    let mvp = milestone(&client, id, "MVP").await;
    let first = item(&client, id, json!({ "title": "First" })).await;
    let second = item(&client, id, json!({ "title": "Second" })).await;

    let moved = client
        .post(
            &format!("/items/{first}/move"),
            json!({ "after_id": second, "status": "in_progress", "milestone_id": mvp }),
        )
        .await
        .body;
    assert_eq!(moved["status"], "in_progress");
    assert_eq!(moved["milestone_id"], mvp);
    let plan = client.get(&format!("/projects/{id}")).await.body;
    assert_eq!(titles(&plan["items"]), ["Second", "First"]);

    let returned = client
        .post(
            &format!("/items/{first}/move"),
            json!({ "milestone_id": null }),
        )
        .await
        .body;
    assert_eq!(returned["milestone_id"], Value::Null);
    assert_eq!(returned["status"], "in_progress");
    let plan = client.get(&format!("/projects/{id}")).await.body;
    assert_eq!(titles(&plan["items"]), ["First", "Second"]);
}

#[tokio::test]
async fn items_cannot_join_another_projects_milestone() {
    let app = TestApp::new().await;
    let client = app.admin().await;
    let one = project(&client).await;
    let two = project(&client).await;
    let foreign = milestone(&client, two, "Elsewhere").await;
    let id = item(&client, one, json!({ "title": "Idea" })).await;
    let payload = json!({ "milestone_id": foreign });
    for reply in [
        client.patch(&format!("/items/{id}"), payload.clone()).await,
        client
            .post(&format!("/items/{id}/move"), payload.clone())
            .await,
        client
            .post(
                &format!("/projects/{one}/items"),
                json!({ "title": "x", "milestone_id": foreign }),
            )
            .await,
    ] {
        assert_eq!(reply.status, StatusCode::UNPROCESSABLE_ENTITY);
    }
}

#[tokio::test]
async fn deleting_a_milestone_returns_its_items_to_unplanned() {
    let app = TestApp::new().await;
    let client = app.admin().await;
    let id = project(&client).await;
    let mvp = milestone(&client, id, "MVP").await;
    item(&client, id, json!({ "title": "Keep", "milestone_id": mvp })).await;
    let project = client.delete(&format!("/milestones/{mvp}")).await;
    assert_eq!(project.status, StatusCode::OK);
    let plan = client.get(&format!("/projects/{id}")).await.body;
    assert_eq!(plan["items"][0]["milestone_id"], Value::Null);
}

#[tokio::test]
async fn milestones_reorder_and_complete() {
    let app = TestApp::new().await;
    let client = app.admin().await;
    let id = project(&client).await;
    let mvp = milestone(&client, id, "MVP").await;
    let next = milestone(&client, id, "1.0").await;
    let reordered = client
        .post(&format!("/milestones/{next}/move"), json!({}))
        .await
        .body;
    assert_eq!(reordered["milestones"][0]["id"], next);
    let completed = client
        .patch(&format!("/milestones/{mvp}"), json!({ "completed": true }))
        .await
        .body;
    assert!(completed["milestones"][1]["completed_at"].is_string());
    let dated = client
        .patch(
            &format!("/milestones/{mvp}"),
            json!({ "target_date": "2027-03-01", "completed": false }),
        )
        .await
        .body;
    assert_eq!(dated["milestones"][1]["target_date"], "2027-03-01");
    assert_eq!(dated["milestones"][1]["completed_at"], Value::Null);
}

#[tokio::test]
async fn archiving_keeps_the_status_and_can_be_undone() {
    let app = TestApp::new().await;
    let client = app.admin().await;
    let id = project(&client).await;
    let archived = client
        .post_empty(&format!("/projects/{id}/archive"))
        .await
        .body;
    assert!(archived["archived_at"].is_string());
    assert_eq!(archived["status"], "active");
    let restored = client
        .post_empty(&format!("/projects/{id}/restore"))
        .await
        .body;
    assert_eq!(restored["archived_at"], Value::Null);
}

#[tokio::test]
async fn deleting_a_project_removes_its_contents() {
    let app = TestApp::new().await;
    let client = app.admin().await;
    let id = project(&client).await;
    let mvp = milestone(&client, id, "MVP").await;
    item(&client, id, json!({ "title": "Gone", "milestone_id": mvp })).await;
    let deleted = client.delete(&format!("/projects/{id}")).await;
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);
    let remaining: i64 = sqlx::query_scalar(
        "SELECT (SELECT count(*) FROM milestones) + (SELECT count(*) FROM project_items)",
    )
    .fetch_one(&app.pool)
    .await
    .unwrap();
    assert_eq!(remaining, 0);
}

#[tokio::test]
async fn project_dates_must_be_in_order() {
    let app = TestApp::new().await;
    let client = app.admin().await;
    let id = project(&client).await;
    let path = format!("/projects/{id}");
    client
        .patch(&path, json!({ "start_date": "2027-02-01" }))
        .await;
    let reply = client
        .patch(&path, json!({ "target_date": "2027-01-01" }))
        .await;
    assert_eq!(reply.status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(reply.body["error"]["field"], "target_date");
}

#[tokio::test]
async fn shared_projects_require_a_session() {
    let app = TestApp::new().await;
    let mut client = app.admin().await;
    client.cookie = "nentora_session=forged".into();
    assert_eq!(
        client.get("/projects").await.status,
        StatusCode::UNAUTHORIZED
    );
}
