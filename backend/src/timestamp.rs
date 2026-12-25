use serde::{Deserialize, Serialize};
use sqlx::{
    Database, Decode, Encode, Sqlite, Type, encode::IsNull, error::BoxDynError,
    sqlite::SqliteTypeInfo,
};
use time::{OffsetDateTime, UtcOffset, macros::format_description};
use utoipa::ToSchema;

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize, ToSchema)]
#[serde(transparent)]
#[schema(value_type = String, format = DateTime)]
pub struct Timestamp(#[serde(with = "time::serde::rfc3339")] pub OffsetDateTime);

impl Timestamp {
    pub fn now() -> Self {
        Self(OffsetDateTime::now_utc())
    }

    fn sortable_text(self) -> Result<String, time::error::Format> {
        let moment = self.0.to_offset(UtcOffset::UTC);
        let seconds = moment.format(format_description!(
            "[year]-[month]-[day]T[hour]:[minute]:[second]"
        ))?;
        let nanoseconds = moment.nanosecond();
        let fraction = if nanoseconds == 0 {
            String::new()
        } else if nanoseconds.is_multiple_of(1_000_000) {
            format!(".{:03}", nanoseconds / 1_000_000)
        } else if nanoseconds.is_multiple_of(1_000) {
            format!(".{:06}", nanoseconds / 1_000)
        } else {
            format!(".{nanoseconds:09}")
        };
        Ok(format!("{seconds}{fraction}+00:00"))
    }
}

impl Type<Sqlite> for Timestamp {
    fn type_info() -> SqliteTypeInfo {
        <OffsetDateTime as Type<Sqlite>>::type_info()
    }

    fn compatible(column: &SqliteTypeInfo) -> bool {
        <OffsetDateTime as Type<Sqlite>>::compatible(column)
    }
}

impl Encode<'_, Sqlite> for Timestamp {
    fn encode_by_ref(
        &self,
        buffer: &mut <Sqlite as Database>::ArgumentBuffer,
    ) -> Result<IsNull, BoxDynError> {
        Encode::<Sqlite>::encode(self.sortable_text()?, buffer)
    }
}

impl<'r> Decode<'r, Sqlite> for Timestamp {
    fn decode(value: <Sqlite as Database>::ValueRef<'r>) -> Result<Self, BoxDynError> {
        <OffsetDateTime as Decode<Sqlite>>::decode(value).map(Self)
    }
}

#[cfg(test)]
mod tests {
    use sqlx::SqlitePool;
    use time::format_description::well_known::Rfc3339;

    use super::*;

    const ASCENDING: [&str; 5] = [
        "2026-12-23T15:39:50+00:00",
        "2026-12-23T15:39:50.697+00:00",
        "2026-12-23T15:39:50.697722+00:00",
        "2026-12-23T15:39:50.697722001+00:00",
        "2026-12-23T15:39:51+00:00",
    ];

    fn timestamp(text: &str) -> Timestamp {
        Timestamp(OffsetDateTime::parse(text, &Rfc3339).unwrap())
    }

    #[tokio::test]
    async fn stored_text_survives_a_round_trip() {
        let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
        for text in ASCENDING {
            let read: Timestamp = sqlx::query_scalar("SELECT ?")
                .bind(text)
                .fetch_one(&pool)
                .await
                .unwrap();
            let written: String = sqlx::query_scalar("SELECT ?")
                .bind(read)
                .fetch_one(&pool)
                .await
                .unwrap();
            assert_eq!(written, text);
        }
    }

    #[test]
    fn stored_text_sorts_chronologically() {
        let texts = ASCENDING.map(|text| timestamp(text).sortable_text().unwrap());
        assert!(texts.is_sorted());
    }

    #[test]
    fn stored_text_is_always_utc() {
        let text = timestamp("2026-12-24T01:30:00+02:00").sortable_text();
        assert_eq!(text.unwrap(), "2026-12-23T23:30:00+00:00");
    }

    #[test]
    fn json_uses_rfc_3339() {
        let json = serde_json::to_string(&timestamp(ASCENDING[2])).unwrap();
        assert_eq!(json, r#""2026-12-23T15:39:50.697722Z""#);
    }
}
