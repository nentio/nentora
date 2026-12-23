#[test]
fn committed_openapi_document_matches_the_code() {
    let committed = include_str!("../../openapi.json");
    assert_eq!(
        nentora::api::openapi_json().unwrap(),
        committed,
        "run `pnpm generate:api`"
    );
}
