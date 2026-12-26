use nentora::db;
use sqlx::{SqlitePool, migrate::Migrator};

async fn database_before_personal_projects(path: &std::path::Path) -> SqlitePool {
    let options = sqlx::sqlite::SqliteConnectOptions::new()
        .filename(path)
        .create_if_missing(true);
    let pool = SqlitePool::connect_with(options).await.unwrap();
    let migrations = sqlx::migrate!()
        .iter()
        .filter(|migration| migration.version == 1)
        .cloned()
        .collect();
    Migrator::with_migrations(migrations)
        .run(&pool)
        .await
        .unwrap();
    pool
}

#[tokio::test]
async fn existing_projects_stay_shared_and_existing_tasks_stay_independent() {
    let directory = tempfile::tempdir().unwrap();
    let path = directory.path().join("nentora.db");
    let before = database_before_personal_projects(&path).await;
    sqlx::raw_sql(
        "INSERT INTO users (id, username, display_name, password_hash, role, created_at, updated_at)
         VALUES (1, 'ada', 'Ada', '', 'admin', '2026-01-01T00:00:00+00:00', '2026-01-01T00:00:00+00:00');
         INSERT INTO projects (id, name, status, created_at, updated_at)
         VALUES (7, 'Nentora', 'active', '2026-01-01T00:00:00+00:00', '2026-01-01T00:00:00+00:00');
         INSERT INTO milestones (id, project_id, name, position, created_at, updated_at)
         VALUES (8, 7, 'MVP', 1, '2026-01-01T00:00:00+00:00', '2026-01-01T00:00:00+00:00');
         INSERT INTO project_items
             (id, project_id, milestone_id, title, status, position, created_by, created_at, updated_at)
         VALUES (9, 7, 8, 'Offline support', 'planned', 1, 1, '2026-01-01T00:00:00+00:00', '2026-01-01T00:00:00+00:00');
         INSERT INTO personal_tasks (id, owner_id, parent_id, title, position, created_at, updated_at)
         VALUES (10, 1, NULL, 'Trip', 1, '2026-01-01T00:00:00+00:00', '2026-01-01T00:00:00+00:00'),
                (11, 1, 10, 'Pack', 2, '2026-01-01T00:00:00+00:00', '2026-01-01T00:00:00+00:00');",
    )
    .execute(&before)
    .await
    .unwrap();
    before.close().await;

    let after = db::connect(&path).await.unwrap();
    let project: (String, Option<i64>) =
        sqlx::query_as("SELECT name, owner_id FROM projects WHERE id = 7")
            .fetch_one(&after)
            .await
            .unwrap();
    assert_eq!(project, ("Nentora".to_owned(), None));
    let item: (i64, i64, String) =
        sqlx::query_as("SELECT project_id, milestone_id, title FROM project_items WHERE id = 9")
            .fetch_one(&after)
            .await
            .unwrap();
    assert_eq!(item, (7, 8, "Offline support".to_owned()));
    let tasks: Vec<(i64, Option<i64>, String, Option<i64>)> =
        sqlx::query_as("SELECT id, parent_id, title, item_id FROM personal_tasks ORDER BY id")
            .fetch_all(&after)
            .await
            .unwrap();
    assert_eq!(
        tasks,
        [
            (10, None, "Trip".to_owned(), None),
            (11, Some(10), "Pack".to_owned(), None)
        ]
    );
    let violations = sqlx::query("PRAGMA foreign_key_check")
        .fetch_all(&after)
        .await
        .unwrap();
    assert!(violations.is_empty());
}
