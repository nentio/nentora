use std::{net::SocketAddr, path::PathBuf};

use anyhow::{Context, bail};
use axum::http::Uri;

#[derive(clap::Args)]
pub struct ServeArgs {
    #[arg(
        long,
        env = "NENTORA_DATABASE",
        default_value = "data/nentora.db",
        help = "Path of the SQLite database file"
    )]
    pub database: PathBuf,

    #[arg(
        long,
        env = "NENTORA_LISTEN",
        default_value = "127.0.0.1:8080",
        help = "Address the HTTP server listens on"
    )]
    pub listen: SocketAddr,

    #[arg(
        long,
        env = "NENTORA_PUBLIC_URL",
        default_value = "http://localhost:8080",
        help = "Origin users open in their browser, such as https://nentora.example.com"
    )]
    pub public_url: String,

    #[arg(
        long,
        env = "NENTORA_TRUST_PROXY",
        default_value_t = false,
        help = "Take the client address from the last X-Forwarded-For entry"
    )]
    pub trust_proxy: bool,

    #[arg(
        long,
        env = "NENTORA_ADMIN_USERNAME",
        requires = "admin_password",
        help = "Administrator to create at startup unless the username exists"
    )]
    pub admin_username: Option<String>,

    #[arg(
        long,
        env = "NENTORA_ADMIN_PASSWORD",
        hide_env_values = true,
        requires = "admin_username",
        help = "Password of the administrator created at startup"
    )]
    pub admin_password: Option<String>,
}

#[derive(Clone, Debug)]
pub struct Config {
    pub public_origin: String,
    pub secure_cookies: bool,
    pub trust_proxy: bool,
}

impl Config {
    pub fn new(public_url: &str, trust_proxy: bool) -> anyhow::Result<Self> {
        let uri: Uri = public_url
            .parse()
            .context("the public URL is not a valid URL")?;
        let (Some(scheme), Some(authority)) = (uri.scheme_str(), uri.authority()) else {
            bail!("the public URL needs a scheme and a host");
        };
        if !matches!(scheme, "http" | "https") {
            bail!("the public URL must use http or https");
        }
        if !matches!(uri.path(), "" | "/") {
            bail!("the public URL must not contain a path");
        }
        Ok(Self {
            public_origin: format!("{scheme}://{authority}"),
            secure_cookies: scheme == "https",
            trust_proxy,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn derives_origin_and_cookie_security_from_the_public_url() {
        let config = Config::new("https://plan.example.com/", false).unwrap();
        assert_eq!(config.public_origin, "https://plan.example.com");
        assert!(config.secure_cookies);
        assert!(
            !Config::new("http://localhost:8080", false)
                .unwrap()
                .secure_cookies
        );
    }

    #[test]
    fn rejects_unusable_public_urls() {
        for url in [
            "example.com",
            "ftp://example.com",
            "https://example.com/app",
            "",
        ] {
            assert!(Config::new(url, false).is_err(), "{url}");
        }
    }
}
