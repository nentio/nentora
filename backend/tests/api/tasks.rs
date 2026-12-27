use axum::http::StatusCode;
use serde_json::{Value, json};
use time::{Date, Duration, OffsetDateTime};

use crate::support::{Client, TestApp, titles};

pub fn today() -> Date {
    OffsetDateTime::now_utc().date()
}

fn in_days(days: i64) -> Date {
    today() + Duration::days(days)
}

async fn create(client: &Client<'_>, payload: Value) -> i64 {
    let reply = client.post("/tasks", payload).await;
    assert_eq!(reply.status, StatusCode::CREATED, "{}", reply.body);
    reply.body["id"].as_i64().unwrap()
}

pub async fn complete(client: &Client<'_>, id: i64) -> Value {
    let reply = client
        .post(
            &format!("/tasks/{id}/complete"),
            json!({ "today": today() }),
        )
        .await;
    assert_eq!(reply.status, StatusCode::OK, "{}", reply.body);
    reply.body
}

#[tokio::test]
async fn personal_tasks_are_invisible_to_everyone_else() {
    let app = TestApp::new().await;
    let owner = app.member("mira").await;
    let admin = app.admin().await;
    let id = create(&owner, json!({ "title": "Private" })).await;
    let own = create(&admin, json!({ "title": "Own" })).await;

    assert_eq!(titles(&admin.get("/tasks").await.body), ["Own"]);
    let path = format!("/tasks/{id}");
    for reply in [
        admin.get(&path).await,
        admin.patch(&path, json!({ "title": "Seen" })).await,
        admin.delete(&path).await,
        admin
            .post(&format!("{path}/complete"), json!({ "today": today() }))
            .await,
        admin.post_empty(&format!("{path}/reopen")).await,
        admin.post(&format!("{path}/move"), json!({})).await,
        admin
            .post("/tasks", json!({ "title": "Child", "parent_id": id }))
            .await,
    ] {
        assert_eq!(reply.status, StatusCode::NOT_FOUND);
    }
    let foreign_neighbour = admin
        .post(&format!("/tasks/{own}/move"), json!({ "after_id": id }))
        .await;
    assert_eq!(foreign_neighbour.status, StatusCode::CONFLICT);
    assert_eq!(owner.get(&path).await.body["title"], "Private");
}

#[tokio::test]
async fn rescheduling_preserves_the_deadline() {
    let app = TestApp::new().await;
    let client = app.admin().await;
    let id = create(
        &client,
        json!({ "title": "Report", "scheduled_date": in_days(0), "deadline": in_days(4) }),
    )
    .await;
    let path = format!("/tasks/{id}");
    let moved = client
        .patch(&path, json!({ "scheduled_date": in_days(2) }))
        .await;
    assert_eq!(moved.body["deadline"], json!(in_days(4)));
    let unscheduled = client.patch(&path, json!({ "scheduled_date": null })).await;
    assert_eq!(unscheduled.body["scheduled_date"], Value::Null);
    assert_eq!(unscheduled.body["deadline"], json!(in_days(4)));
    let dropped = client
        .post(
            &format!("{path}/move"),
            json!({ "scheduled_date": in_days(1) }),
        )
        .await;
    assert_eq!(dropped.body["scheduled_date"], json!(in_days(1)));
    assert_eq!(dropped.body["deadline"], json!(in_days(4)));
}

#[tokio::test]
async fn tasks_can_be_reordered() {
    let app = TestApp::new().await;
    let client = app.admin().await;
    let mut ids = Vec::new();
    for title in ["A", "B", "C"] {
        ids.push(create(&client, json!({ "title": title })).await);
    }
    client
        .post(&format!("/tasks/{}/move", ids[2]), json!({}))
        .await;
    assert_eq!(titles(&client.get("/tasks").await.body), ["C", "A", "B"]);
    client
        .post(
            &format!("/tasks/{}/move", ids[2]),
            json!({ "after_id": ids[0] }),
        )
        .await;
    assert_eq!(titles(&client.get("/tasks").await.body), ["A", "C", "B"]);
}

#[tokio::test]
async fn completing_a_task_completes_its_subtasks_and_reopening_restores_them() {
    let app = TestApp::new().await;
    let client = app.admin().await;
    let parent = create(&client, json!({ "title": "Trip" })).await;
    for title in ["Pack", "Book"] {
        create(&client, json!({ "title": title, "parent_id": parent })).await;
    }
    let path = format!("/tasks/{parent}");
    let subtasks = client.get(&path).await.body["subtasks"].clone();
    let packed = subtasks[0]["id"].as_i64().unwrap();
    complete(&client, packed).await;

    let completed = complete(&client, parent).await;
    assert!(completed["subtasks"][1]["completed_at"].is_string());
    assert!(
        client
            .get("/tasks")
            .await
            .body
            .as_array()
            .unwrap()
            .is_empty()
    );
    let blocked = client.post_empty(&format!("/tasks/{packed}/reopen")).await;
    assert_eq!(blocked.status, StatusCode::CONFLICT);

    let reopened = client.post_empty(&format!("{path}/reopen")).await.body;
    assert_eq!(reopened["completed_at"], Value::Null);
    assert!(reopened["subtasks"][0]["completed_at"].is_string());
    assert_eq!(reopened["subtasks"][1]["completed_at"], Value::Null);
}

#[tokio::test]
async fn subtasks_stay_one_level_deep_and_follow_their_parent() {
    let app = TestApp::new().await;
    let client = app.admin().await;
    let parent = create(&client, json!({ "title": "Parent" })).await;
    let reply = client
        .post("/tasks", json!({ "title": "Child", "parent_id": parent }))
        .await;
    let child = reply.body["subtasks"][0]["id"].as_i64().unwrap();
    let nested = client
        .post("/tasks", json!({ "title": "Nested", "parent_id": child }))
        .await;
    assert_eq!(nested.status, StatusCode::CONFLICT);
    let scheduled = client
        .patch(
            &format!("/tasks/{child}"),
            json!({ "scheduled_date": today() }),
        )
        .await;
    assert_eq!(scheduled.status, StatusCode::CONFLICT);
    client.delete(&format!("/tasks/{parent}")).await;
    assert_eq!(
        client.get(&format!("/tasks/{child}")).await.status,
        StatusCode::NOT_FOUND
    );
}

#[tokio::test]
async fn completing_a_recurring_task_schedules_the_next_one() {
    let app = TestApp::new().await;
    let client = app.admin().await;
    let daily = json!({ "frequency": "daily", "interval": 1 });
    let id = create(
        &client,
        json!({
            "title": "Water plants", "priority": "high", "scheduled_date": today() - Duration::days(3),
            "deadline": today() - Duration::days(2), "recurrence": daily
        }),
    )
    .await;
    create(&client, json!({ "title": "Fern", "parent_id": id })).await;
    complete(&client, id).await;

    let open = client.get("/tasks").await.body;
    assert_eq!(open.as_array().unwrap().len(), 1);
    let next = &open[0];
    assert_ne!(next["id"].as_i64(), Some(id));
    assert_eq!(next["scheduled_date"], json!(in_days(1)));
    assert_eq!(next["deadline"], json!(in_days(2)));
    assert_eq!(next["priority"], "high");
    assert_eq!(next["recurrence"], daily);
    assert_eq!(next["subtasks"][0]["title"], "Fern");
    assert_eq!(next["subtasks"][0]["completed_at"], Value::Null);
}

#[tokio::test]
async fn undoing_a_recurring_completion_leaves_no_duplicate() {
    let app = TestApp::new().await;
    let client = app.admin().await;
    let recurring = json!({
        "title": "Review", "scheduled_date": today(),
        "recurrence": { "frequency": "daily", "interval": 1 }
    });
    let id = create(&client, recurring.clone()).await;
    complete(&client, id).await;
    let reopened = client.post_empty(&format!("/tasks/{id}/reopen")).await.body;
    assert!(reopened["recurrence"].is_object());
    assert_eq!(client.get("/tasks").await.body.as_array().unwrap().len(), 1);

    complete(&client, id).await;
    let next = client.get("/tasks").await.body[0]["id"].clone();
    client
        .patch(&format!("/tasks/{next}"), json!({ "title": "Edited" }))
        .await;
    let reopened = client.post_empty(&format!("/tasks/{id}/reopen")).await.body;
    assert_eq!(reopened["recurrence"], Value::Null);
    assert_eq!(client.get("/tasks").await.body.as_array().unwrap().len(), 2);
}

#[tokio::test]
async fn reopening_a_task_that_left_its_series_keeps_the_next_occurrence() {
    let app = TestApp::new().await;
    let client = app.admin().await;
    let id = create(
        &client,
        json!({
            "title": "Review", "scheduled_date": today(),
            "recurrence": { "frequency": "weekly", "interval": 1, "weekdays": [1] }
        }),
    )
    .await;
    complete(&client, id).await;
    let next = client.get("/tasks").await.body[0]["id"].clone();
    client
        .patch(
            &format!("/tasks/{id}"),
            json!({ "scheduled_date": null, "recurrence": null }),
        )
        .await;
    let reopened = client.post_empty(&format!("/tasks/{id}/reopen")).await;
    assert_eq!(reopened.status, StatusCode::OK);

    let kept = client.get(&format!("/tasks/{next}")).await;
    assert_eq!(kept.status, StatusCode::OK);
    assert!(kept.body["recurrence"].is_object());
}

#[tokio::test]
async fn postponing_one_occurrence_keeps_the_series_on_schedule() {
    let app = TestApp::new().await;
    let client = app.admin().await;
    let id = create(
        &client,
        json!({
            "title": "Every third day", "scheduled_date": today(),
            "recurrence": { "frequency": "daily", "interval": 3 }
        }),
    )
    .await;
    client
        .patch(
            &format!("/tasks/{id}"),
            json!({ "scheduled_date": in_days(1) }),
        )
        .await;
    complete(&client, id).await;
    let next = &client.get("/tasks").await.body[0];
    assert_eq!(next["scheduled_date"], json!(in_days(3)));
}

#[tokio::test]
async fn changing_only_the_interval_does_not_bring_back_an_occurrence_done_early() {
    let app = TestApp::new().await;
    let client = app.admin().await;
    let occurrence = in_days(3);
    let weekday = occurrence.weekday().number_from_monday();
    let rule = |interval: u32| json!({ "frequency": "weekly", "interval": interval, "weekdays": [weekday] });
    let id = create(
        &client,
        json!({ "title": "Review", "scheduled_date": occurrence, "recurrence": rule(1) }),
    )
    .await;
    let path = format!("/tasks/{id}");
    client
        .patch(&path, json!({ "scheduled_date": today() }))
        .await;
    client.patch(&path, json!({ "recurrence": rule(2) })).await;
    complete(&client, id).await;
    let next = &client.get("/tasks").await.body[0];
    assert_eq!(next["scheduled_date"], json!(in_days(17)));
}

#[tokio::test]
async fn a_series_ends_before_dates_that_cannot_be_saved() {
    let app = TestApp::new().await;
    let client = app.admin().await;
    let id = create(
        &client,
        json!({
            "title": "Time capsule", "scheduled_date": today(),
            "recurrence": { "frequency": "yearly", "interval": 200, "month": 1, "day": 1 }
        }),
    )
    .await;
    complete(&client, id).await;
    assert!(titles(&client.get("/tasks").await.body).is_empty());
}

#[tokio::test]
async fn invalid_tasks_are_rejected() {
    let app = TestApp::new().await;
    let client = app.admin().await;
    for (payload, field) in [
        (json!({ "title": "  " }), "title"),
        (json!({ "title": "x".repeat(301) }), "title"),
        (
            json!({ "title": "x", "recurrence": { "frequency": "daily", "interval": 1 } }),
            "recurrence",
        ),
        (
            json!({ "title": "x", "scheduled_date": "9999-01-01" }),
            "scheduled_date",
        ),
    ] {
        let reply = client.post("/tasks", payload).await;
        assert_eq!(reply.status, StatusCode::UNPROCESSABLE_ENTITY);
        assert_eq!(reply.body["error"]["field"], field);
    }
    let id = create(&client, json!({ "title": "x" })).await;
    let reply = client
        .post(
            &format!("/tasks/{id}/complete"),
            json!({ "today": in_days(5) }),
        )
        .await;
    assert_eq!(reply.status, StatusCode::UNPROCESSABLE_ENTITY);
}

async fn seed_completed(app: &TestApp) {
    sqlx::query(
        "WITH RECURSIVE numbers (n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM numbers WHERE n < 150)
         INSERT INTO personal_tasks (owner_id, title, completed_at, position, created_at, updated_at)
         SELECT 1, 'Task ' || n, '2026-01-01T00:00:00+00:00', n, '2026-01-01T00:00:00+00:00', '2026-01-01T00:00:00+00:00'
         FROM numbers",
    )
    .execute(&app.pool)
    .await
    .unwrap();
}

fn older_than(task: &Value) -> String {
    format!(
        "/tasks/completed?before={}&before_id={}",
        task["completed_at"].as_str().unwrap(),
        task["id"]
    )
}

#[tokio::test]
async fn completed_tasks_are_paged_from_newest_to_oldest() {
    let app = TestApp::new().await;
    let client = app.admin().await;
    seed_completed(&app).await;
    let first = client.get("/tasks/completed").await.body;
    assert_eq!(first["has_more"], true);
    assert_eq!(first["tasks"][0]["title"], "Task 150");
    let second = client.get(&older_than(&first["tasks"][99])).await.body;
    assert_eq!(second["has_more"], false);
    assert_eq!(second["tasks"].as_array().unwrap().len(), 50);
    assert_eq!(second["tasks"][49]["title"], "Task 1");
    let since = client
        .get("/tasks/completed?since=2026-06-01T00:00:00Z")
        .await
        .body;
    assert!(since["tasks"].as_array().unwrap().is_empty());
}

#[tokio::test]
async fn paging_continues_after_the_last_listed_task_is_reopened_or_deleted() {
    for reopen in [true, false] {
        let app = TestApp::new().await;
        let client = app.admin().await;
        seed_completed(&app).await;
        let last = client.get("/tasks/completed").await.body["tasks"][99].clone();
        let path = format!("/tasks/{}", last["id"]);
        if reopen {
            client.post_empty(&format!("{path}/reopen")).await;
        } else {
            client.delete(&path).await;
        }
        let second = client.get(&older_than(&last)).await;
        assert_eq!(second.status, StatusCode::OK);
        assert_eq!(second.body["tasks"][0]["title"], "Task 50");
    }
}

#[tokio::test]
async fn incomplete_page_cursors_are_rejected() {
    let app = TestApp::new().await;
    let client = app.admin().await;
    for query in ["before_id=1", "before=2026-01-01T00:00:00Z"] {
        let reply = client.get(&format!("/tasks/completed?{query}")).await;
        assert_eq!(reply.status, StatusCode::BAD_REQUEST, "{query}");
    }
}
