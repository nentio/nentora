use std::{
    collections::{HashMap, VecDeque},
    net::IpAddr,
    sync::Mutex,
    time::{Duration, Instant},
};

use crate::error::{ApiError, ApiResult};

const WINDOW: Duration = Duration::from_secs(15 * 60);
const PRUNE_THRESHOLD: usize = 10_000;

#[derive(Clone, Debug, Eq, Hash, PartialEq)]
pub enum Key {
    Address(IpAddr),
    Account(String),
    AccountFromAddress(String, IpAddr),
    Mfa(i64),
    Confirmation(i64),
}

impl Key {
    fn limit(&self) -> usize {
        match self {
            Self::Address(_) => 60,
            Self::Account(_) => 100,
            Self::AccountFromAddress(..) | Self::Mfa(_) | Self::Confirmation(_) => 10,
        }
    }
}

#[derive(Default)]
pub struct RateLimiter {
    attempts: Mutex<HashMap<Key, VecDeque<Instant>>>,
}

impl RateLimiter {
    pub fn record(&self, key: Key) -> ApiResult<()> {
        self.record_at(key, Instant::now())
    }

    pub fn clear(&self, key: &Key) {
        self.lock().remove(key);
    }

    fn record_at(&self, key: Key, now: Instant) -> ApiResult<()> {
        let mut attempts = self.lock();
        if attempts.len() > PRUNE_THRESHOLD {
            attempts.retain(|_, times| {
                times
                    .back()
                    .is_some_and(|last| now.duration_since(*last) < WINDOW)
            });
        }
        let limit = key.limit();
        let times = attempts.entry(key).or_default();
        while times
            .front()
            .is_some_and(|first| now.duration_since(*first) >= WINDOW)
        {
            times.pop_front();
        }
        if times.len() >= limit {
            let elapsed = times
                .front()
                .map_or(Duration::ZERO, |first| now.duration_since(*first));
            return Err(ApiError::RateLimited {
                retry_after_seconds: (WINDOW - elapsed).as_secs().max(1),
            });
        }
        times.push_back(now);
        Ok(())
    }

    fn lock(&self) -> std::sync::MutexGuard<'_, HashMap<Key, VecDeque<Instant>>> {
        self.attempts
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn blocks_after_the_limit_and_recovers_after_the_window() {
        let limiter = RateLimiter::default();
        let start = Instant::now();
        for _ in 0..10 {
            limiter.record_at(Key::Mfa(1), start).unwrap();
        }
        assert!(matches!(
            limiter.record_at(Key::Mfa(1), start + Duration::from_secs(60)),
            Err(ApiError::RateLimited {
                retry_after_seconds: 840
            })
        ));
        assert!(limiter.record_at(Key::Mfa(2), start).is_ok());
        assert!(limiter.record_at(Key::Mfa(1), start + WINDOW).is_ok());
    }

    #[test]
    fn clearing_restores_the_full_allowance() {
        let limiter = RateLimiter::default();
        for _ in 0..10 {
            limiter.record(Key::Mfa(1)).unwrap();
        }
        limiter.clear(&Key::Mfa(1));
        assert!(limiter.record(Key::Mfa(1)).is_ok());
    }
}
