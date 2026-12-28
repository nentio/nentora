use axum::http::Uri;
use time::Date;

use crate::error::{ApiError, ApiResult};

pub const NAME_LENGTH: usize = 120;
pub const TITLE_LENGTH: usize = 300;
pub const DESCRIPTION_LENGTH: usize = 20_000;
const WEB_ADDRESS_LENGTH: usize = 2_000;

pub fn required_text(field: &'static str, value: &str, max: usize) -> ApiResult<String> {
    let value = value.trim();
    if value.is_empty() {
        return Err(ApiError::validation(field, "This cannot be empty."));
    }
    optional_text(field, value, max)
}

pub fn optional_text(field: &'static str, value: &str, max: usize) -> ApiResult<String> {
    if value.chars().count() > max {
        return Err(ApiError::validation(
            field,
            format!("Keep this to {max} characters or fewer."),
        ));
    }
    Ok(value.trim_end().to_owned())
}

pub fn web_address(field: &'static str, value: Option<String>) -> ApiResult<Option<String>> {
    let Some(value) = value else {
        return Ok(None);
    };
    let address = required_text(field, &value, WEB_ADDRESS_LENGTH)?;
    match address.parse::<Uri>() {
        Ok(uri) if matches!(uri.scheme_str(), Some("http" | "https")) => Ok(Some(address)),
        _ => Err(ApiError::validation(
            field,
            "Enter a full address that starts with http:// or https://.",
        )),
    }
}

pub fn is_supported_date(date: Date) -> bool {
    (1970..=2200).contains(&date.year())
}

pub fn date(field: &'static str, value: Option<Date>) -> ApiResult<Option<Date>> {
    match value {
        Some(date) if !is_supported_date(date) => Err(ApiError::validation(
            field,
            "Choose a date between 1970 and 2200.",
        )),
        _ => Ok(value),
    }
}
