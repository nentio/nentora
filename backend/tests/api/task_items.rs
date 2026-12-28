use axum::http::StatusCode;
use serde_json::{Value, json};
use time::Duration;

use crate::{
    personal_projects::personal_project,
    projects::{create, item, milestone, project},
    support::{Client, TestApp, titles},
    tasks::{complete, today},
};

async fn personal_item(client: &Client<'_>, title: &str) -> (i64, i64) {
    let project = personal_project(client, "RinChess").await;
    let id = item(
        client,
        project,
        json!({ "title": title, "status": "planned" }),
    )
    .await;
    (project, id)
}

async fn task(client: &Client<'_>, payload: Value) -> i64 {
    create(client, "/tasks", payload).await["id"]
        .as_i64()
        .unwrap()
}

async fn item_tasks(client: &Client<'_>, item: i64) -> Value {
    let reply = client.get(&format!("/personal/items/{item}/tasks")).await;
    assert_eq!(reply.status, StatusCode::OK, "{}", reply.body);
    reply.body
}

async fn progress(client: &Client<'_>, item: i64) -> (i64, i64) {
    let items = client.get("/personal/items").await.body;
    let items = items.as_array().unwrap();
    let entry = items.iter().find(|entry| entry["id"] == item).unwrap();
    (
        entry["tasks"]["completed"].as_i64().unwrap(),
        entry["tasks"]["total"].as_i64().unwrap(),
    )
}

#[tokio::test]
async fn updates_keep_replace_or_remove_the_association() {
    let app = TestApp::new().await;
    let mira = app.member("mira").await;
    let (project, replay) = personal_item(&mira, "Experience Replay").await;
    let book = item(&mira, project, json!({ "title": "Opening book" })).await;
    let id = task(&mira, json!({ "title": "Review buffer" })).await;
    let path = format!("/tasks/{id}");
    assert_eq!(mira.get(&path).await.body["item_id"], Value::Null);

    for (changes, expected) in [
        (json!({ "item_id": replay }), json!(replay)),
        (
            json!({ "title": "Review replay buffer", "priority": "high" }),
            json!(replay),
        ),
        (
            json!({ "scheduled_date": today(), "deadline": today() }),
            json!(replay),
        ),
        (json!({ "item_id": book }), json!(book)),
        (json!({ "item_id": null }), Value::Null),
    ] {
        let reply = mira.patch(&path, changes).await;
        assert_eq!(reply.status, StatusCode::OK);
        assert_eq!(reply.body["item_id"], expected);
        assert_eq!(mira.get("/tasks").await.body[0]["item_id"], expected);
    }
    assert_eq!(mira.get(&path).await.body["scheduled_date"], json!(today()));
}

#[tokio::test]
async fn a_task_added_to_a_milestone_gets_its_own_item() {
    let app = TestApp::new().await;
    let mira = app.member("mira").await;
    let (project, _) = personal_item(&mira, "Experience Replay").await;
    let phase = milestone(&mira, project, "Phase IV-C").await;
    let payload = json!({ "title": " Plot the losses ", "milestone_id": phase });
    let task = create(&mira, "/tasks", payload).await;

    let plan = mira.get(&format!("/projects/{project}")).await.body;
    assert_eq!(
        titles(&plan["items"]),
        ["Experience Replay", "Plot the losses"]
    );
    let added = &plan["items"][1];
    assert_eq!(added["id"], task["item_id"]);
    assert_eq!(added["milestone_id"], phase);
    assert_eq!(added["status"], "planned");
    assert_eq!(added["creator_name"], "mira");
    assert_eq!(progress(&mira, added["id"].as_i64().unwrap()).await, (0, 1));
}

#[tokio::test]
async fn tasks_only_join_milestones_of_their_owners_personal_projects() {
    let app = TestApp::new().await;
    let admin = app.admin().await;
    let mira = app.member("mira").await;
    let shared = project(&mira).await;
    let shared_milestone = milestone(&mira, shared, "MVP").await;
    let (foreign, _) = personal_item(&mira, "Private").await;
    let foreign_milestone = milestone(&mira, foreign, "Hidden").await;

    let mut messages = Vec::new();
    for target in [shared_milestone, foreign_milestone, 999_999] {
        let reply = admin
            .post("/tasks", json!({ "title": "x", "milestone_id": target }))
            .await;
        assert_eq!(reply.status, StatusCode::UNPROCESSABLE_ENTITY);
        assert_eq!(reply.body["error"]["field"], "milestone_id");
        messages.push(reply.body);
    }
    assert!(messages.iter().all(|message| *message == messages[0]));
    assert_eq!(admin.get("/tasks").await.body, json!([]));
    let plan = mira.get(&format!("/projects/{shared}")).await.body;
    assert_eq!(plan["items"], json!([]));
    let plan = mira.get(&format!("/projects/{foreign}")).await.body;
    assert_eq!(titles(&plan["items"]), ["Private"]);
}

#[tokio::test]
async fn a_milestone_is_refused_next_to_an_item_or_a_parent_task() {
    let app = TestApp::new().await;
    let mira = app.member("mira").await;
    let (project, replay) = personal_item(&mira, "Experience Replay").await;
    let phase = milestone(&mira, project, "Phase IV-C").await;
    let parent = task(&mira, json!({ "title": "Review buffer" })).await;

    let both = mira
        .post(
            "/tasks",
            json!({ "title": "x", "item_id": replay, "milestone_id": phase }),
        )
        .await;
    assert_eq!(both.status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(both.body["error"]["field"], "milestone_id");
    let subtask = mira
        .post(
            "/tasks",
            json!({ "title": "x", "parent_id": parent, "milestone_id": phase }),
        )
        .await;
    assert_eq!(subtask.status, StatusCode::CONFLICT);
    let plan = mira.get(&format!("/projects/{project}")).await.body;
    assert_eq!(titles(&plan["items"]), ["Experience Replay"]);
}

#[tokio::test]
async fn tasks_only_link_to_items_of_their_owners_personal_projects() {
    let app = TestApp::new().await;
    let admin = app.admin().await;
    let mira = app.member("mira").await;
    let shared = project(&mira).await;
    let shared_item = item(&mira, shared, json!({ "title": "Shared" })).await;
    let (_, foreign_item) = personal_item(&mira, "Private").await;
    let (_, own_item) = personal_item(&admin, "Beds").await;
    let linked = task(&admin, json!({ "title": "Dig", "item_id": own_item })).await;

    let mut messages = Vec::new();
    for target in [shared_item, foreign_item, 999_999] {
        for reply in [
            admin
                .post("/tasks", json!({ "title": "x", "item_id": target }))
                .await,
            admin
                .patch(&format!("/tasks/{linked}"), json!({ "item_id": target }))
                .await,
        ] {
            assert_eq!(reply.status, StatusCode::UNPROCESSABLE_ENTITY);
            assert_eq!(reply.body["error"]["field"], "item_id");
            messages.push(reply.body);
        }
        let listed = admin.get(&format!("/personal/items/{target}/tasks")).await;
        assert_eq!(listed.status, StatusCode::NOT_FOUND);
        let forced = sqlx::query("UPDATE personal_tasks SET item_id = ? WHERE id = ?")
            .bind(target)
            .bind(linked)
            .execute(&app.pool)
            .await;
        assert!(forced.is_err());
        let inserted = sqlx::query(
            "INSERT INTO personal_tasks (owner_id, title, item_id, position, created_at, updated_at)
             SELECT owner_id, title, ?, position, created_at, updated_at FROM personal_tasks WHERE id = ?",
        )
        .bind(target)
        .bind(linked)
        .execute(&app.pool)
        .await;
        assert!(inserted.is_err());
    }
    assert!(messages.iter().all(|message| *message == messages[0]));

    let items = admin.get("/personal/items").await.body;
    assert_eq!(titles(&items), ["Beds"]);
    assert_eq!(titles(&admin.get("/tasks").await.body), ["Dig"]);
    assert_eq!(progress(&mira, foreign_item).await, (0, 0));
    let stolen = mira
        .patch(
            &format!("/tasks/{linked}"),
            json!({ "item_id": foreign_item }),
        )
        .await;
    assert_eq!(stolen.status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn task_progress_leaves_the_item_and_its_project_alone() {
    let app = TestApp::new().await;
    let mira = app.member("mira").await;
    let (project, replay) = personal_item(&mira, "Experience Replay").await;
    let first = task(&mira, json!({ "title": "Research", "item_id": replay })).await;
    let second = task(&mira, json!({ "title": "Review", "item_id": replay })).await;
    create(
        &mira,
        "/tasks",
        json!({ "title": "Read paper", "parent_id": first }),
    )
    .await;
    assert_eq!(progress(&mira, replay).await, (0, 2));

    complete(&mira, first).await;
    assert_eq!(progress(&mira, replay).await, (1, 2));
    assert_eq!(
        titles(&item_tasks(&mira, replay).await),
        ["Review", "Research"]
    );
    complete(&mira, second).await;
    assert_eq!(progress(&mira, replay).await, (2, 2));
    let plan = mira.get(&format!("/projects/{project}")).await.body;
    assert_eq!(plan["items"][0]["status"], "planned");
    assert_eq!(
        plan["project"]["progress"],
        json!({ "completed": 0, "committed": 1 })
    );

    mira.patch(
        &format!("/items/{replay}"),
        json!({ "status": "completed" }),
    )
    .await;
    mira.post_empty(&format!("/tasks/{first}/reopen")).await;
    assert_eq!(progress(&mira, replay).await, (1, 2));
    let plan = mira.get(&format!("/projects/{project}")).await.body;
    assert_eq!(plan["items"][0]["status"], "completed");
    assert_eq!(titles(&mira.get("/tasks").await.body), ["Research"]);
}

#[tokio::test]
async fn completing_an_item_leaves_its_tasks_open() {
    let app = TestApp::new().await;
    let mira = app.member("mira").await;
    let (_, replay) = personal_item(&mira, "Experience Replay").await;
    task(&mira, json!({ "title": "Review", "item_id": replay })).await;
    mira.patch(
        &format!("/items/{replay}"),
        json!({ "status": "completed" }),
    )
    .await;
    let open = mira.get("/tasks").await.body;
    assert_eq!(titles(&open), ["Review"]);
    assert_eq!(open[0]["item_id"], replay);
}

#[tokio::test]
async fn the_next_occurrence_keeps_the_association_and_the_series_counts_once() {
    let app = TestApp::new().await;
    let mira = app.member("mira").await;
    let (_, replay) = personal_item(&mira, "Experience Replay").await;
    let id = task(
        &mira,
        json!({
            "title": "Check training run", "item_id": replay, "scheduled_date": today(),
            "recurrence": { "frequency": "daily", "interval": 1 }
        }),
    )
    .await;
    create(&mira, "/tasks", json!({ "title": "Loss", "parent_id": id })).await;
    let completed = complete(&mira, id).await;
    assert_eq!(completed["item_id"], replay);

    let open = mira.get("/tasks").await.body;
    assert_eq!(open.as_array().unwrap().len(), 1);
    assert_eq!(open[0]["item_id"], replay);
    assert_eq!(open[0]["subtasks"][0]["title"], "Loss");
    assert_eq!(
        open[0]["scheduled_date"],
        json!(today() + Duration::days(1))
    );
    assert_eq!(progress(&mira, replay).await, (0, 1));
    assert_eq!(item_tasks(&mira, replay).await, open);

    mira.post_empty(&format!("/tasks/{id}/reopen")).await;
    assert_eq!(progress(&mira, replay).await, (0, 1));
    assert_eq!(item_tasks(&mira, replay).await[0]["id"], id);
}

#[tokio::test]
async fn a_finished_occurrence_stays_in_its_item_when_the_series_moves_on() {
    let app = TestApp::new().await;
    let mira = app.member("mira").await;
    let (project, replay) = personal_item(&mira, "Experience Replay").await;
    let book = item(&mira, project, json!({ "title": "Opening book" })).await;
    let id = task(
        &mira,
        json!({
            "title": "Check training run", "item_id": replay, "scheduled_date": today(),
            "recurrence": { "frequency": "daily", "interval": 1 }
        }),
    )
    .await;
    complete(&mira, id).await;
    let next = mira.get("/tasks").await.body[0]["id"].as_i64().unwrap();

    for target in [json!(book), Value::Null] {
        mira.patch(&format!("/tasks/{next}"), json!({ "item_id": target }))
            .await;
        assert_eq!(progress(&mira, replay).await, (1, 1));
        assert_eq!(item_tasks(&mira, replay).await[0]["id"], id);
    }
    mira.patch(&format!("/tasks/{next}"), json!({ "item_id": replay }))
        .await;
    mira.patch(&format!("/tasks/{id}"), json!({ "item_id": book }))
        .await;
    assert_eq!(progress(&mira, book).await, (1, 1));
    assert_eq!(item_tasks(&mira, book).await[0]["id"], id);
    assert_eq!(progress(&mira, replay).await, (0, 1));
}

#[tokio::test]
async fn a_series_counts_once_after_deleting_a_finished_occurrence() {
    let app = TestApp::new().await;
    let mira = app.member("mira").await;
    let (_, replay) = personal_item(&mira, "Experience Replay").await;
    let first = task(
        &mira,
        json!({
            "title": "Check training run", "item_id": replay, "scheduled_date": today(),
            "recurrence": { "frequency": "daily", "interval": 1 }
        }),
    )
    .await;
    complete(&mira, first).await;
    let second = mira.get("/tasks").await.body[0]["id"].as_i64().unwrap();
    mira.patch(
        &format!("/tasks/{second}"),
        json!({ "description": "Compare both runs" }),
    )
    .await;
    complete(&mira, second).await;
    mira.delete(&format!("/tasks/{second}")).await;
    let open = mira.get("/tasks").await.body;
    assert_eq!(progress(&mira, replay).await, (0, 1));
    assert_eq!(item_tasks(&mira, replay).await, open);

    mira.post_empty(&format!("/tasks/{first}/reopen")).await;
    let reopened = mira.get(&format!("/tasks/{first}")).await.body;
    assert_eq!(reopened["recurrence"], Value::Null);
    let kept = mira.get(&format!("/tasks/{}", open[0]["id"])).await;
    assert_eq!(kept.status, StatusCode::OK);
    assert_eq!(kept.body["description"], "Compare both runs");
    assert_ne!(kept.body["recurrence"], Value::Null);
}

#[tokio::test]
async fn a_series_goes_on_without_its_deleted_item() {
    let app = TestApp::new().await;
    let mira = app.member("mira").await;
    let (_, replay) = personal_item(&mira, "Experience Replay").await;
    let id = task(
        &mira,
        json!({
            "title": "Check training run", "item_id": replay, "scheduled_date": today(),
            "recurrence": { "frequency": "daily", "interval": 1 }
        }),
    )
    .await;
    mira.delete(&format!("/items/{replay}")).await;
    complete(&mira, id).await;
    let open = mira.get("/tasks").await.body;
    assert_eq!(titles(&open), ["Check training run"]);
    assert_eq!(open[0]["item_id"], Value::Null);
}

#[tokio::test]
async fn deleting_items_milestones_or_projects_keeps_their_tasks() {
    let app = TestApp::new().await;
    let mira = app.member("mira").await;
    let (project, replay) = personal_item(&mira, "Experience Replay").await;
    let phase = milestone(&mira, project, "Phase IV-C").await;
    let network = item(
        &mira,
        project,
        json!({ "title": "Network", "milestone_id": phase }),
    )
    .await;
    let first = task(&mira, json!({ "title": "Review", "item_id": replay })).await;
    let second = task(&mira, json!({ "title": "Train", "item_id": network })).await;

    mira.delete(&format!("/milestones/{phase}")).await;
    let kept = mira.get(&format!("/tasks/{second}")).await.body;
    assert_eq!(kept["item_id"], network);

    mira.delete(&format!("/items/{replay}")).await;
    let kept = mira.get(&format!("/tasks/{first}")).await.body;
    assert_eq!(kept["item_id"], Value::Null);

    mira.delete(&format!("/projects/{project}")).await;
    let open = mira.get("/tasks").await.body;
    assert_eq!(titles(&open), ["Review", "Train"]);
    assert_eq!(open[1]["item_id"], Value::Null);
}

#[tokio::test]
async fn deleting_a_task_keeps_its_item() {
    let app = TestApp::new().await;
    let mira = app.member("mira").await;
    let (_, replay) = personal_item(&mira, "Experience Replay").await;
    let id = task(&mira, json!({ "title": "Review", "item_id": replay })).await;
    mira.delete(&format!("/tasks/{id}")).await;
    assert_eq!(progress(&mira, replay).await, (0, 0));
}

#[tokio::test]
async fn archiving_a_project_keeps_its_tasks_actionable_and_linked() {
    let app = TestApp::new().await;
    let mira = app.member("mira").await;
    let (project, replay) = personal_item(&mira, "Experience Replay").await;
    let id = task(&mira, json!({ "title": "Review", "item_id": replay })).await;
    mira.post_empty(&format!("/projects/{project}/archive"))
        .await;
    assert_eq!(titles(&mira.get("/tasks").await.body), ["Review"]);
    complete(&mira, id).await;
    mira.post_empty(&format!("/tasks/{id}/reopen")).await;
    mira.post_empty(&format!("/projects/{project}/restore"))
        .await;
    assert_eq!(item_tasks(&mira, replay).await[0]["id"], id);
}

#[tokio::test]
async fn subtasks_cannot_have_their_own_association() {
    let app = TestApp::new().await;
    let mira = app.member("mira").await;
    let (_, replay) = personal_item(&mira, "Experience Replay").await;
    let parent = task(&mira, json!({ "title": "Review", "item_id": replay })).await;
    let created = mira
        .post(
            "/tasks",
            json!({ "title": "x", "parent_id": parent, "item_id": replay }),
        )
        .await;
    assert_eq!(created.status, StatusCode::CONFLICT);
    let with_child = create(
        &mira,
        "/tasks",
        json!({ "title": "Read", "parent_id": parent }),
    )
    .await;
    let child = &with_child["subtasks"][0]["id"];
    for value in [json!(replay), Value::Null] {
        let updated = mira
            .patch(&format!("/tasks/{child}"), json!({ "item_id": value }))
            .await;
        assert_eq!(updated.status, StatusCode::CONFLICT);
    }
}
