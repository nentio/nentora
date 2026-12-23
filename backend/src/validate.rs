use crate::error::{ApiError, ApiResult};

pub const NAME_LENGTH: usize = 120;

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
