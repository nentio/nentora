use std::{path::Path, time::Duration};

use anyhow::Context;
use sqlx::{
    Sqlite, SqlitePool, Transaction,
    sqlite::{SqliteConnectOptions, SqliteJournalMode, SqlitePoolOptions, SqliteSynchronous},
};

pub async fn connect(path: &Path) -> anyhow::Result<SqlitePool> {
    if let Some(directory) = path
        .parent()
        .filter(|directory| !directory.as_os_str().is_empty())
    {
        std::fs::create_dir_all(directory)
            .with_context(|| format!("could not create {}", directory.display()))?;
    }
    let options = SqliteConnectOptions::new()
        .filename(path)
        .create_if_missing(true)
        .foreign_keys(true)
        .journal_mode(SqliteJournalMode::Wal)
        .synchronous(SqliteSynchronous::Normal)
        .busy_timeout(Duration::from_secs(5));
    let pool = SqlitePoolOptions::new()
        .max_connections(8)
        .connect_with(options)
        .await
        .with_context(|| format!("could not open {}", path.display()))?;
    sqlx::migrate!()
        .run(&pool)
        .await
        .context("could not migrate the database")?;
    Ok(pool)
}

pub async fn begin_write(pool: &SqlitePool) -> sqlx::Result<Transaction<'static, Sqlite>> {
    pool.begin_with("BEGIN IMMEDIATE").await
}

pub fn insert_after(mut order: Vec<i64>, id: i64, after_id: Option<i64>) -> Option<Vec<i64>> {
    let index = match after_id {
        Some(after_id) => 1 + order.iter().position(|other| *other == after_id)?,
        None => 0,
    };
    order.insert(index, id);
    Some(order)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn inserts_relative_to_a_neighbour() {
        assert_eq!(insert_after(vec![1, 2], 3, None), Some(vec![3, 1, 2]));
        assert_eq!(insert_after(vec![1, 2], 3, Some(1)), Some(vec![1, 3, 2]));
        assert_eq!(insert_after(vec![1, 2], 3, Some(9)), None);
    }
}
