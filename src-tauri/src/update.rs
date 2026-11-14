//! "Check for updates": compares this build with the latest GitHub release.

use crate::error::{CommandError, CommandResult};
use semver::Version;
use serde::{Deserialize, Serialize};
use std::time::Duration;

/// Latest-release endpoint of the public repository.
/// Change this if the project is published under a different owner or name.
pub const RELEASES_API: &str = "https://api.github.com/repos/savoreux/marktools/releases/latest";
const CURRENT: &str = env!("CARGO_PKG_VERSION");

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInfo {
    pub current: String,
    pub latest: String,
    pub has_update: bool,
    /// Release page where the new installers can be downloaded.
    pub url: String,
}

#[derive(Deserialize)]
struct Release {
    tag_name: String,
    html_url: String,
}

/// Parse a release tag such as `v1.2.0` or `1.2.0`.
///
/// ```
/// use marktools_lib::update::parse_tag;
/// assert_eq!(parse_tag("v1.4.2").unwrap().to_string(), "1.4.2");
/// ```
pub fn parse_tag(tag: &str) -> Result<Version, semver::Error> {
    Version::parse(tag.trim().trim_start_matches(['v', 'V']))
}

/// Whether the release tagged `latest_tag` is newer than version `current`.
///
/// ```
/// use marktools_lib::update::is_newer;
/// assert!(is_newer("0.1.0", "v0.2.0").unwrap());
/// assert!(!is_newer("0.2.0", "v0.2.0").unwrap());
/// ```
pub fn is_newer(current: &str, latest_tag: &str) -> Result<bool, semver::Error> {
    Ok(parse_tag(latest_tag)? > Version::parse(current)?)
}

#[tauri::command]
pub async fn check_for_update() -> CommandResult<UpdateInfo> {
    let client = reqwest::Client::builder()
        .user_agent(concat!("Marktools/", env!("CARGO_PKG_VERSION")))
        .timeout(Duration::from_secs(10))
        .build()?;
    let response = client
        .get(RELEASES_API)
        .header("Accept", "application/vnd.github+json")
        .send()
        .await?;
    if response.status() == reqwest::StatusCode::NOT_FOUND {
        return Err(CommandError::NoReleases);
    }
    let release: Release = response.error_for_status()?.json().await?;
    Ok(UpdateInfo {
        current: CURRENT.to_owned(),
        latest: parse_tag(&release.tag_name)?.to_string(),
        has_update: is_newer(CURRENT, &release.tag_name)?,
        url: release.html_url,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn compares_versions() {
        assert!(is_newer("0.1.0", "v0.1.1").expect("valid"));
        assert!(is_newer("0.9.9", "1.0.0").expect("valid"));
        assert!(!is_newer("1.0.0", "v1.0.0").expect("valid"));
        assert!(!is_newer("1.0.0", "v1.0.0-beta.1").expect("valid"));
        assert!(is_newer("0.1.0", "nope").is_err());
    }
}
