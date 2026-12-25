use std::{
    convert::Infallible,
    net::{IpAddr, Ipv4Addr, Ipv6Addr, SocketAddr},
};

use axum::{
    extract::{ConnectInfo, FromRequestParts},
    http::{header, request::Parts},
};
use axum_extra::extract::cookie::CookieJar;

use super::session::{self, ActiveSession};
use crate::{
    api::AppState,
    error::{ApiError, ApiResult},
    users::Role,
};

pub struct CurrentUser {
    pub id: i64,
    pub username: String,
    pub session_id: i64,
    role: Role,
}

pub struct AdminUser(pub CurrentUser);

pub struct PendingUser(pub CurrentUser);

async fn active_session(parts: &Parts, state: &AppState) -> ApiResult<ActiveSession> {
    let jar = CookieJar::from_headers(&parts.headers);
    let token = jar
        .get(session::cookie_name(&state.config))
        .ok_or(ApiError::Unauthenticated)?;
    session::find_active(&state.db, token.value())
        .await?
        .ok_or(ApiError::Unauthenticated)
}

impl From<ActiveSession> for CurrentUser {
    fn from(session: ActiveSession) -> Self {
        Self {
            id: session.user_id,
            username: session.username,
            session_id: session.session_id,
            role: session.role,
        }
    }
}

impl FromRequestParts<AppState> for PendingUser {
    type Rejection = ApiError;

    async fn from_request_parts(parts: &mut Parts, state: &AppState) -> ApiResult<Self> {
        Ok(Self(active_session(parts, state).await?.into()))
    }
}

impl FromRequestParts<AppState> for CurrentUser {
    type Rejection = ApiError;

    async fn from_request_parts(parts: &mut Parts, state: &AppState) -> ApiResult<Self> {
        let session = active_session(parts, state).await?;
        if session.must_change_password {
            return Err(ApiError::PasswordChangeRequired);
        }
        Ok(session.into())
    }
}

impl FromRequestParts<AppState> for AdminUser {
    type Rejection = ApiError;

    async fn from_request_parts(parts: &mut Parts, state: &AppState) -> ApiResult<Self> {
        let user = CurrentUser::from_request_parts(parts, state).await?;
        match user.role {
            Role::Admin => Ok(Self(user)),
            Role::Member => Err(ApiError::Forbidden),
        }
    }
}

pub struct ClientAddress(pub IpAddr);

impl FromRequestParts<AppState> for ClientAddress {
    type Rejection = Infallible;

    async fn from_request_parts(parts: &mut Parts, state: &AppState) -> Result<Self, Infallible> {
        let forwarded = state
            .config
            .trust_proxy
            .then(|| parts.headers.get_all("x-forwarded-for").iter().next_back())
            .flatten()
            .and_then(|value| value.to_str().ok())
            .and_then(|value| value.rsplit(',').next())
            .and_then(|value| value.trim().parse().ok());
        let peer = parts
            .extensions
            .get::<ConnectInfo<SocketAddr>>()
            .map(|ConnectInfo(address)| address.ip());
        let address = forwarded
            .or(peer)
            .unwrap_or(IpAddr::V4(Ipv4Addr::UNSPECIFIED));
        Ok(Self(rate_limit_address(address)))
    }
}

fn rate_limit_address(address: IpAddr) -> IpAddr {
    match address.to_canonical() {
        IpAddr::V6(address) => {
            let [a, b, c, d, ..] = address.segments();
            IpAddr::V6(Ipv6Addr::new(a, b, c, d, 0, 0, 0, 0))
        }
        address => address,
    }
}

pub struct UserAgent(pub String);

impl FromRequestParts<AppState> for UserAgent {
    type Rejection = Infallible;

    async fn from_request_parts(parts: &mut Parts, _: &AppState) -> Result<Self, Infallible> {
        let value = parts.headers.get(header::USER_AGENT);
        Ok(Self(
            value
                .and_then(|value| value.to_str().ok())
                .unwrap_or_default()
                .to_owned(),
        ))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn groups_ipv6_clients_by_network() {
        let first = rate_limit_address("2001:db8:1:2::1".parse().unwrap());
        let second = rate_limit_address("2001:db8:1:2:ffff::9".parse().unwrap());
        assert_eq!(first, second);
        let mapped = rate_limit_address("::ffff:192.0.2.1".parse().unwrap());
        assert_eq!(mapped, "192.0.2.1".parse::<IpAddr>().unwrap());
    }
}
