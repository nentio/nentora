use std::{
    collections::{HashMap, VecDeque},
    net::IpAddr,
    sync::Mutex,
    time::{Duration, Instant},
};

use crate::error::{ApiError, ApiResult};

const WINDOW: Duration = Duration::from_secs(15 * 60);
const MAX_KEYS: usize = 10_000;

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
        if attempts.len() >= MAX_KEYS && !attempts.contains_key(&key) {
            make_room(&mut attempts, now);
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

fn make_room(attempts: &mut HashMap<Key, VecDeque<Instant>>, now: Instant) {
    attempts.retain(|_, times| {
        times
            .back()
            .is_some_and(|last| now.duration_since(*last) < WINDOW)
    });
    let mut excess = attempts.len().saturating_sub(MAX_KEYS / 2);
    if excess == 0 {
        return;
    }
    let mut counts: Vec<usize> = attempts.values().map(VecDeque::len).collect();
    let (_, &mut highest_evicted, _) = counts.select_nth_unstable(excess - 1);
    attempts.retain(|_, times| {
        let evict = excess > 0 && times.len() <= highest_evicted;
        excess -= usize::from(evict);
        !evict
    });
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

    #[test]
    fn a_flood_of_new_keys_stays_within_the_memory_bound() {
        let limiter = RateLimiter::default();
        let now = Instant::now();
        for user_id in 0..30_000 {
            limiter.record_at(Key::Mfa(user_id), now).unwrap();
        }
        assert!(limiter.lock().len() <= MAX_KEYS);
    }

    #[test]
    fn a_flood_of_new_keys_does_not_unblock_a_limited_key() {
        let limiter = RateLimiter::default();
        let now = Instant::now();
        let blocked = Key::Account("ada".to_owned());
        for _ in 0..100 {
            limiter.record_at(blocked.clone(), now).unwrap();
        }
        for user_id in 0..30_000 {
            limiter.record_at(Key::Mfa(user_id), now).unwrap();
        }
        assert!(limiter.record_at(blocked, now).is_err());
    }
}
