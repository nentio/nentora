use axum::http::StatusCode;
use serde_json::{Value, json};

use crate::{
    projects::{create, item, milestone, project},
    support::{Client, TestApp, titles},
};

pub async fn personal_project(client: &Client<'_>, name: &str) -> i64 {
    let project = create(
        client,
        "/personal/projects",
        json!({ "name": name, "status": "active" }),
    )
    .await;
    assert_eq!(project["personal"], true);
    project["id"].as_i64().unwrap()
}

fn names(projects: &Value) -> Vec<&str> {
    let projects = projects.as_array().unwrap().iter();
    projects
        .map(|project| project["name"].as_str().unwrap())
        .collect()
}

#[tokio::test]
async fn personal_and_shared_projects_are_listed_apart() {
    let app = TestApp::new().await;
    let admin = app.admin().await;
    let mira = app.member("mira").await;
    let shared = project(&admin).await;
    personal_project(&mira, "RinChess").await;
    personal_project(&admin, "Garden").await;

    assert_eq!(names(&mira.get("/projects").await.body), ["Nentora"]);
    assert_eq!(names(&admin.get("/projects").await.body), ["Nentora"]);
    assert_eq!(
        names(&mira.get("/personal/projects").await.body),
        ["RinChess"]
    );
    assert_eq!(
        names(&admin.get("/personal/projects").await.body),
        ["Garden"]
    );
    let plan = mira.get(&format!("/projects/{shared}")).await.body;
    assert_eq!(plan["project"]["personal"], false);
}

#[tokio::test]
async fn owners_plan_personal_projects_like_shared_ones() {
    let app = TestApp::new().await;
    let mira = app.member("mira").await;
    let id = personal_project(&mira, "RinChess").await;
    let path = format!("/projects/{id}");
    let edited = mira
        .patch(
            &path,
            json!({ "description": "Engine", "start_date": "2027-01-01", "target_date": "2027-06-01" }),
        )
        .await
        .body;
    assert_eq!(edited["target_date"], "2027-06-01");
    assert_eq!(edited["personal"], true);

    let phase = milestone(&mira, id, "Phase IV-C").await;
    let replay = item(
        &mira,
        id,
        json!({ "title": "Experience Replay", "status": "planned", "milestone_id": phase }),
    )
    .await;
    item(&mira, id, json!({ "title": "Opening book" })).await;
    let done = mira
        .patch(
            &format!("/items/{replay}"),
            json!({ "status": "completed" }),
        )
        .await;
    assert_eq!(done.status, StatusCode::OK);
    mira.post(&format!("/items/{replay}/move"), json!({})).await;
    let plan = mira.get(&path).await.body;
    assert_eq!(
        titles(&plan["items"]),
        ["Experience Replay", "Opening book"]
    );
    assert_eq!(
        plan["project"]["progress"],
        json!({ "completed": 1, "committed": 1 })
    );

    let archived = mira.post_empty(&format!("{path}/archive")).await.body;
    assert!(archived["archived_at"].is_string());
    let restored = mira.post_empty(&format!("{path}/restore")).await.body;
    assert_eq!(restored["archived_at"], Value::Null);
    assert_eq!(mira.delete(&path).await.status, StatusCode::NO_CONTENT);
}

#[tokio::test]
async fn personal_projects_do_not_exist_for_anyone_else() {
    let app = TestApp::new().await;
    let mira = app.member("mira").await;
    let id = personal_project(&mira, "RinChess").await;
    let phase = milestone(&mira, id, "Phase IV-C").await;
    let replay = item(&mira, id, json!({ "title": "Experience Replay" })).await;
    let before = mira.get(&format!("/projects/{id}")).await.body;

    for stranger in [app.admin().await, app.member("noor").await] {
        let missing = stranger.get("/projects/999999").await;
        let project = format!("/projects/{id}");
        let milestone = format!("/milestones/{phase}");
        let item = format!("/items/{replay}");
        for reply in [
            stranger.get(&project).await,
            stranger.patch(&project, json!({ "name": "Seen" })).await,
            stranger.delete(&project).await,
            stranger.post_empty(&format!("{project}/archive")).await,
            stranger.post_empty(&format!("{project}/restore")).await,
            stranger
                .post(&format!("{project}/milestones"), json!({ "name": "Seen" }))
                .await,
            stranger
                .post(&format!("{project}/items"), json!({ "title": "Seen" }))
                .await,
            stranger
                .patch(&milestone, json!({ "completed": true }))
                .await,
            stranger
                .post(&format!("{milestone}/move"), json!({ "after_id": 999_999 }))
                .await,
            stranger.delete(&milestone).await,
            stranger
                .patch(&item, json!({ "status": "completed" }))
                .await,
            stranger
                .post(&format!("{item}/move"), json!({ "after_id": 999_999 }))
                .await,
            stranger.delete(&item).await,
        ] {
            assert_eq!(reply.status, StatusCode::NOT_FOUND);
            assert_eq!(reply.body, missing.body);
        }
        assert!(names(&stranger.get("/projects").await.body).is_empty());
        assert!(names(&stranger.get("/personal/projects").await.body).is_empty());
    }
    assert_eq!(mira.get(&format!("/projects/{id}")).await.body, before);
}

#[tokio::test]
async fn items_cannot_move_between_areas_or_owners() {
    let app = TestApp::new().await;
    let admin = app.admin().await;
    let mira = app.member("mira").await;
    let shared = project(&admin).await;
    let shared_milestone = milestone(&admin, shared, "MVP").await;
    let shared_item = item(&admin, shared, json!({ "title": "Shared" })).await;
    let own = personal_project(&mira, "RinChess").await;
    let own_milestone = milestone(&mira, own, "Phase IV-C").await;
    let own_item = item(&mira, own, json!({ "title": "Private" })).await;
    let foreign = personal_project(&admin, "Garden").await;
    let foreign_milestone = milestone(&admin, foreign, "Spring").await;
    let foreign_item = item(&admin, foreign, json!({ "title": "Beds" })).await;

    let mut messages = Vec::new();
    for (item, milestone) in [
        (own_item, shared_milestone),
        (own_item, foreign_milestone),
        (own_item, 999_999),
        (shared_item, own_milestone),
    ] {
        let payload = json!({ "milestone_id": milestone });
        for reply in [
            mira.patch(&format!("/items/{item}"), payload.clone()).await,
            mira.post(&format!("/items/{item}/move"), payload.clone())
                .await,
        ] {
            assert_eq!(reply.status, StatusCode::UNPROCESSABLE_ENTITY);
            messages.push(reply.body);
        }
    }
    assert!(messages.iter().all(|message| *message == messages[0]));

    for (path, neighbour) in [
        (format!("/items/{own_item}/move"), shared_item),
        (format!("/items/{own_item}/move"), foreign_item),
        (
            format!("/milestones/{own_milestone}/move"),
            shared_milestone,
        ),
        (
            format!("/milestones/{own_milestone}/move"),
            foreign_milestone,
        ),
    ] {
        let reply = mira.post(&path, json!({ "after_id": neighbour })).await;
        assert_eq!(reply.status, StatusCode::CONFLICT);
    }
}

#[tokio::test]
async fn ownership_is_neither_accepted_from_clients_nor_changeable() {
    let app = TestApp::new().await;
    let mira = app.member("mira").await;
    let id = personal_project(&mira, "RinChess").await;
    let shared = project(&mira).await;
    let phase = milestone(&mira, id, "Phase IV-C").await;
    let replay = item(&mira, id, json!({ "title": "Experience Replay" })).await;
    for reply in [
        mira.post(
            "/personal/projects",
            json!({ "name": "x", "status": "active", "owner_id": 1 }),
        )
        .await,
        mira.patch(&format!("/projects/{id}"), json!({ "owner_id": null }))
            .await,
        mira.patch(&format!("/projects/{id}"), json!({ "personal": false }))
            .await,
        mira.patch(&format!("/items/{replay}"), json!({ "project_id": shared }))
            .await,
    ] {
        assert_eq!(reply.status, StatusCode::BAD_REQUEST);
    }
    for (statement, target) in [
        ("UPDATE projects SET owner_id = NULL WHERE id = ?", id),
        ("UPDATE projects SET owner_id = 1 WHERE id = ?", id),
        ("UPDATE projects SET owner_id = 1 WHERE id = ?", shared),
    ] {
        let changed = sqlx::query(statement).bind(target).execute(&app.pool).await;
        assert!(changed.is_err(), "{statement}");
    }
    for (statement, target) in [
        ("UPDATE milestones SET project_id = ? WHERE id = ?", phase),
        (
            "UPDATE project_items SET project_id = ? WHERE id = ?",
            replay,
        ),
    ] {
        let changed = sqlx::query(statement)
            .bind(shared)
            .bind(target)
            .execute(&app.pool)
            .await;
        assert!(changed.is_err(), "{statement}");
    }
}
