use serde::{Deserialize, Serialize};
use time::{Date, Duration, Month};
use utoipa::ToSchema;

use crate::error::{ApiError, ApiResult};

const MAX_INTERVAL: u32 = 365;

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize, ToSchema)]
#[serde(tag = "frequency", rename_all = "snake_case", deny_unknown_fields)]
pub enum Recurrence {
    Daily { interval: u32 },
    Weekly { interval: u32, weekdays: Vec<u8> },
    Monthly { interval: u32, day: u32 },
    Yearly { interval: u32, month: u32, day: u32 },
}

impl Recurrence {
    pub fn validated(self) -> ApiResult<Self> {
        let invalid = |message| Err(ApiError::validation("recurrence", message));
        let interval = match &self {
            Self::Daily { interval }
            | Self::Weekly { interval, .. }
            | Self::Monthly { interval, .. }
            | Self::Yearly { interval, .. } => *interval,
        };
        if !(1..=MAX_INTERVAL).contains(&interval) {
            return invalid("Repeat at an interval between 1 and 365.");
        }
        match self {
            Self::Weekly {
                interval,
                mut weekdays,
            } => {
                weekdays.sort_unstable();
                weekdays.dedup();
                if weekdays.is_empty() || weekdays.iter().any(|day| !(1..=7).contains(day)) {
                    return invalid("Choose at least one weekday.");
                }
                Ok(Self::Weekly { interval, weekdays })
            }
            Self::Monthly { day, .. } if !(1..=31).contains(&day) => {
                invalid("Choose a day of the month between 1 and 31.")
            }
            Self::Yearly { month, day, .. } if calendar_date(2000, month, day).is_none() => {
                invalid("Choose a valid day of the year.")
            }
            valid => Ok(valid),
        }
    }

    pub fn falls_on_same_days(&self, other: &Self) -> bool {
        match (self, other) {
            (Self::Daily { .. }, Self::Daily { .. }) => true,
            (
                Self::Weekly { weekdays, .. },
                Self::Weekly {
                    weekdays: other, ..
                },
            ) => weekdays == other,
            (Self::Monthly { day, .. }, Self::Monthly { day: other, .. }) => day == other,
            (
                Self::Yearly { month, day, .. },
                Self::Yearly {
                    month: other_month,
                    day: other_day,
                    ..
                },
            ) => (month, day) == (other_month, other_day),
            _ => false,
        }
    }

    pub fn next_after(&self, occurrence: Date, today: Date) -> Option<Date> {
        let mut next = self.following(occurrence)?;
        while next <= today {
            next = self.following(next)?;
        }
        Some(next)
    }

    fn following(&self, date: Date) -> Option<Date> {
        match self {
            Self::Daily { interval } => date.checked_add(Duration::days((*interval).into())),
            Self::Weekly { interval, weekdays } => {
                let weekday = date.weekday().number_from_monday();
                let later = weekdays.iter().find(|day| **day > weekday);
                let (weeks, target) = match later {
                    Some(day) => (0, *day),
                    None => (*interval, *weekdays.first()?),
                };
                date.checked_add(Duration::days(
                    i64::from(weeks) * 7 + i64::from(target) - i64::from(weekday),
                ))
            }
            Self::Monthly { interval, day } => {
                let month = u32::from(u8::from(date.month()));
                let this_month = clamped(date.year(), month, *day)?;
                if this_month > date {
                    return Some(this_month);
                }
                let months = month - 1 + interval;
                clamped(
                    date.year() + (months / 12).cast_signed(),
                    months % 12 + 1,
                    *day,
                )
            }
            Self::Yearly {
                interval,
                month,
                day,
            } => {
                let this_year = clamped(date.year(), *month, *day)?;
                if this_year > date {
                    return Some(this_year);
                }
                clamped(date.year() + interval.cast_signed(), *month, *day)
            }
        }
    }
}

fn clamped(year: i32, month: u32, day: u32) -> Option<Date> {
    let last_day = month_from_number(month)?.length(year);
    calendar_date(year, month, day.min(last_day.into()))
}

fn calendar_date(year: i32, month: u32, day: u32) -> Option<Date> {
    Date::from_calendar_date(year, month_from_number(month)?, u8::try_from(day).ok()?).ok()
}

fn month_from_number(number: u32) -> Option<Month> {
    Month::try_from(u8::try_from(number).ok()?).ok()
}

#[cfg(test)]
mod tests {
    use time::format_description::well_known::Iso8601;

    use super::*;

    fn date(value: &str) -> Date {
        Date::parse(value, &Iso8601::DATE).unwrap()
    }

    fn next(rule: &Recurrence, occurrence: &str, today: &str) -> String {
        rule.next_after(date(occurrence), date(today))
            .unwrap()
            .to_string()
    }

    #[test]
    fn daily_skips_missed_days_and_keeps_the_rhythm() {
        let daily = Recurrence::Daily { interval: 1 };
        assert_eq!(next(&daily, "2026-12-20", "2026-12-23"), "2026-12-24");
        assert_eq!(next(&daily, "2026-12-25", "2026-12-23"), "2026-12-26");
        let every_third = Recurrence::Daily { interval: 3 };
        assert_eq!(next(&every_third, "2026-12-20", "2026-12-24"), "2026-12-26");
    }

    #[test]
    fn weekly_visits_each_weekday_then_jumps_by_the_interval() {
        let rule = Recurrence::Weekly {
            interval: 2,
            weekdays: vec![1, 4],
        };
        assert_eq!(next(&rule, "2026-12-21", "2026-12-21"), "2026-12-24");
        assert_eq!(next(&rule, "2026-12-24", "2026-12-24"), "2027-01-04");
    }

    #[test]
    fn monthly_clamps_short_months_without_drifting() {
        let rule = Recurrence::Monthly {
            interval: 1,
            day: 31,
        };
        assert_eq!(next(&rule, "2027-01-31", "2027-01-31"), "2027-02-28");
        assert_eq!(next(&rule, "2027-02-28", "2027-02-28"), "2027-03-31");
    }

    #[test]
    fn yearly_handles_leap_days() {
        let rule = Recurrence::Yearly {
            interval: 1,
            month: 2,
            day: 29,
        };
        assert_eq!(next(&rule, "2028-02-29", "2028-02-29"), "2029-02-28");
        assert_eq!(next(&rule, "2031-02-28", "2031-02-28"), "2032-02-29");
    }

    #[test]
    fn rejects_rules_that_cannot_repeat() {
        for rule in [
            Recurrence::Daily { interval: 0 },
            Recurrence::Weekly {
                interval: 1,
                weekdays: vec![],
            },
            Recurrence::Weekly {
                interval: 1,
                weekdays: vec![8],
            },
            Recurrence::Monthly {
                interval: 1,
                day: 32,
            },
            Recurrence::Yearly {
                interval: 1,
                month: 4,
                day: 31,
            },
        ] {
            assert!(rule.validated().is_err());
        }
    }
}
