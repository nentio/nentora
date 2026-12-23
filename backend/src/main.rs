use std::net::SocketAddr;

use anyhow::Context;
use clap::{Parser, Subcommand};
use nentora::{
    api::{self, AppState},
    config::{Config, ServeArgs},
    db, users,
};
use tokio::{
    net::TcpListener,
    signal::unix::{SignalKind, signal},
};
use tracing_subscriber::EnvFilter;

#[derive(Parser)]
#[command(version, about = "Nentora, the planning space of Nentio Lab")]
struct Cli {
    #[command(subcommand)]
    command: Command,
}

#[derive(Subcommand)]
enum Command {
    #[command(about = "Run the web server")]
    Serve(ServeArgs),
    #[command(about = "Print the OpenAPI document")]
    Openapi,
}

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    let cli = Cli::parse();
    match cli.command {
        Command::Serve(args) => serve(args).await,
        Command::Openapi => {
            print!("{}", api::openapi_json()?);
            Ok(())
        }
    }
}

async fn serve(args: ServeArgs) -> anyhow::Result<()> {
    tracing_subscriber::fmt()
        .with_env_filter(
            EnvFilter::try_from_env("NENTORA_LOG").unwrap_or_else(|_| "info,sqlx=warn".into()),
        )
        .init();
    let config = Config::new(&args.public_url, args.trust_proxy)?;
    if !config.secure_cookies {
        tracing::warn!("the public URL uses http; use https for anything but local development");
    }
    let pool = db::connect(&args.database).await?;
    if let (Some(username), Some(password)) = (&args.admin_username, &args.admin_password) {
        users::ensure_admin(&pool, username, password)
            .await
            .context("could not create the configured administrator")?;
    }
    if !users::has_active_admin(&pool).await? {
        tracing::warn!(
            "nobody can sign in yet; set NENTORA_ADMIN_USERNAME and NENTORA_ADMIN_PASSWORD"
        );
    }
    let listener = TcpListener::bind(args.listen)
        .await
        .with_context(|| format!("could not listen on {}", args.listen))?;
    tracing::info!(address = %args.listen, origin = %config.public_origin, "nentora is ready");
    let app = api::router(AppState::new(pool.clone(), config));
    axum::serve(
        listener,
        app.into_make_service_with_connect_info::<SocketAddr>(),
    )
    .with_graceful_shutdown(shutdown_signal())
    .await?;
    pool.close().await;
    Ok(())
}

async fn shutdown_signal() {
    let mut terminate = signal(SignalKind::terminate()).expect("SIGTERM handler installs");
    tokio::select! {
        _ = terminate.recv() => {}
        _ = tokio::signal::ctrl_c() => {}
    }
}
