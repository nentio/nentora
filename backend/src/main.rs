use std::{
    io::{IsTerminal, Read},
    net::SocketAddr,
};

use anyhow::{Context, bail};
use clap::{Parser, Subcommand};
use nentora::{
    api::{self, AppState},
    config::{Config, DatabaseArgs, ServeArgs},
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
    #[command(flatten)]
    database: DatabaseArgs,
    #[command(subcommand)]
    command: Command,
}

#[derive(Subcommand)]
enum Command {
    #[command(about = "Run the web server")]
    Serve(ServeArgs),
    #[command(about = "Create an administrator; the password is prompted for or read from stdin")]
    CreateAdmin {
        #[arg(long)]
        username: String,
        #[arg(long)]
        display_name: String,
    },
    #[command(about = "Print the OpenAPI document")]
    Openapi,
}

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    let cli = Cli::parse();
    match cli.command {
        Command::Serve(args) => serve(cli.database, args).await,
        Command::CreateAdmin {
            username,
            display_name,
        } => {
            let password = read_password()?;
            let pool = db::connect(&cli.database.database).await?;
            users::create_admin(&pool, &username, &display_name, &password).await?;
            println!("Created administrator {username}.");
            Ok(())
        }
        Command::Openapi => {
            print!("{}", api::openapi_json()?);
            Ok(())
        }
    }
}

async fn serve(database: DatabaseArgs, args: ServeArgs) -> anyhow::Result<()> {
    tracing_subscriber::fmt()
        .with_env_filter(
            EnvFilter::try_from_env("NENTORA_LOG").unwrap_or_else(|_| "info,sqlx=warn".into()),
        )
        .init();
    let config = Config::new(&args.public_url, args.trust_proxy)?;
    if !config.secure_cookies {
        tracing::warn!("the public URL uses http; use https for anything but local development");
    }
    let pool = db::connect(&database.database).await?;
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

fn read_password() -> anyhow::Result<String> {
    if std::io::stdin().is_terminal() {
        let password = rpassword::prompt_password("Password: ")?;
        if rpassword::prompt_password("Repeat password: ")? != password {
            bail!("the passwords do not match");
        }
        return Ok(password);
    }
    let mut password = String::new();
    std::io::stdin().read_to_string(&mut password)?;
    Ok(password.trim_end_matches(['\r', '\n']).to_owned())
}
