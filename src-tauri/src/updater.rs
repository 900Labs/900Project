use tauri::{AppHandle, Url};
use tauri_plugin_updater::{Update, Updater, UpdaterExt};

use crate::{
    error::AppError,
    models::{AvailableUpdateSummary, UpdaterDisabledReason, UpdaterStatusSummary},
};

#[derive(Debug, Clone)]
pub struct UpdaterRuntimeConfig {
    public_key: Option<String>,
    endpoints: Vec<String>,
    release_variant: Option<String>,
}

impl UpdaterRuntimeConfig {
    pub fn from_build_env() -> Self {
        Self::from_values(
            option_env!("NINE_HUNDRED_PROJECT_UPDATER_PUBLIC_KEY"),
            option_env!("NINE_HUNDRED_PROJECT_UPDATER_ENDPOINTS"),
            option_env!("RELEASE_VARIANT"),
        )
    }

    fn from_values(
        public_key: Option<&str>,
        endpoints: Option<&str>,
        release_variant: Option<&str>,
    ) -> Self {
        Self {
            public_key: public_key
                .map(str::trim)
                .filter(|value| !value.is_empty())
                .map(ToOwned::to_owned),
            endpoints: parse_endpoint_list(endpoints),
            release_variant: release_variant
                .map(str::trim)
                .filter(|value| !value.is_empty())
                .map(ToOwned::to_owned),
        }
    }

    pub fn status(&self) -> UpdaterStatusSummary {
        UpdaterStatusSummary {
            current_version: env!("CARGO_PKG_VERSION").to_string(),
            platform: current_platform().to_string(),
            enabled: self.disabled_reason().is_none(),
            disabled_reason: self.disabled_reason(),
        }
    }

    pub fn build_updater(&self, app: &AppHandle) -> Result<Updater, AppError> {
        self.ensure_enabled()?;
        let endpoints = self.build_endpoints()?;

        app.updater_builder()
            .pubkey(
                self.public_key.clone().ok_or_else(|| {
                    AppError::InvalidInput("updater public key is missing".into())
                })?,
            )
            .endpoints(endpoints)?
            .build()
            .map_err(AppError::from)
    }

    fn ensure_enabled(&self) -> Result<(), AppError> {
        match self.disabled_reason() {
            None => Ok(()),
            Some(UpdaterDisabledReason::MissingPublicKey) => Err(AppError::InvalidInput(
                "updater public key is not configured for this build".into(),
            )),
            Some(UpdaterDisabledReason::MissingEndpoints) => Err(AppError::InvalidInput(
                "updater endpoints are not configured for this build".into(),
            )),
            Some(UpdaterDisabledReason::WindowsOfflineVariant) => Err(AppError::InvalidInput(
                "updater is disabled for the offline Windows installer build".into(),
            )),
        }
    }

    fn disabled_reason(&self) -> Option<UpdaterDisabledReason> {
        if matches!(self.release_variant.as_deref(), Some("windows-offline")) {
            return Some(UpdaterDisabledReason::WindowsOfflineVariant);
        }

        if self.public_key.is_none() {
            return Some(UpdaterDisabledReason::MissingPublicKey);
        }

        if self.endpoints.is_empty() {
            return Some(UpdaterDisabledReason::MissingEndpoints);
        }

        None
    }

    fn build_endpoints(&self) -> Result<Vec<Url>, AppError> {
        self.endpoints
            .iter()
            .map(|endpoint| {
                Url::parse(endpoint).map_err(|_| {
                    AppError::InvalidInput(format!("invalid updater endpoint URL: {endpoint}"))
                })
            })
            .collect()
    }
}

pub fn summarize_available_update(update: &Update) -> AvailableUpdateSummary {
    AvailableUpdateSummary {
        version: update.version.clone(),
        current_version: update.current_version.clone(),
        notes: update.body.clone(),
        published_at: update.date.as_ref().map(ToString::to_string),
    }
}

fn parse_endpoint_list(value: Option<&str>) -> Vec<String> {
    let Some(raw) = value.map(str::trim).filter(|value| !value.is_empty()) else {
        return Vec::new();
    };

    if raw.starts_with('[') {
        if let Ok(parsed) = serde_json::from_str::<Vec<String>>(raw) {
            return normalize_endpoint_list(parsed);
        }
    }

    normalize_endpoint_list(
        raw.split([',', '\n'])
            .map(ToOwned::to_owned)
            .collect::<Vec<_>>(),
    )
}

fn normalize_endpoint_list(values: Vec<String>) -> Vec<String> {
    values
        .into_iter()
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
        .collect()
}

fn current_platform() -> &'static str {
    if cfg!(target_os = "windows") {
        "windows"
    } else if cfg!(target_os = "macos") {
        "macos"
    } else {
        "linux"
    }
}

#[cfg(test)]
mod tests {
    use super::UpdaterRuntimeConfig;
    use crate::models::UpdaterDisabledReason;

    #[test]
    fn parses_json_updater_endpoints() {
        let config = UpdaterRuntimeConfig::from_values(
            Some("public-key"),
            Some("[\"https://updates.example.com/latest.json\", \"https://backup.example.com/latest.json\"]"),
            None,
        );

        let status = config.status();
        assert!(status.enabled);
        assert_eq!(status.disabled_reason, None);
    }

    #[test]
    fn parses_csv_updater_endpoints() {
        let config = UpdaterRuntimeConfig::from_values(
            Some("public-key"),
            Some(" https://updates.example.com/latest.json,\nhttps://backup.example.com/latest.json "),
            None,
        );

        let updater = config
            .build_updater_prelight()
            .expect("updater config should be enabled");
        assert_eq!(
            updater,
            vec![
                "https://updates.example.com/latest.json".to_string(),
                "https://backup.example.com/latest.json".to_string()
            ]
        );
    }

    #[test]
    fn disables_offline_windows_release_variant() {
        let config = UpdaterRuntimeConfig::from_values(
            Some("public-key"),
            Some("https://updates.example.com/latest.json"),
            Some("windows-offline"),
        );

        let status = config.status();
        assert!(!status.enabled);
        assert_eq!(
            status.disabled_reason,
            Some(UpdaterDisabledReason::WindowsOfflineVariant)
        );
    }

    #[test]
    fn requires_public_key_before_endpoints() {
        let config = UpdaterRuntimeConfig::from_values(
            None,
            Some("https://updates.example.com/latest.json"),
            None,
        );

        let status = config.status();
        assert!(!status.enabled);
        assert_eq!(
            status.disabled_reason,
            Some(UpdaterDisabledReason::MissingPublicKey)
        );
    }

    #[test]
    fn requires_endpoints_after_public_key() {
        let config = UpdaterRuntimeConfig::from_values(Some("public-key"), None, None);

        let status = config.status();
        assert!(!status.enabled);
        assert_eq!(
            status.disabled_reason,
            Some(UpdaterDisabledReason::MissingEndpoints)
        );
    }

    impl UpdaterRuntimeConfig {
        fn build_updater_prelight(&self) -> Result<Vec<String>, crate::error::AppError> {
            self.ensure_enabled()?;
            Ok(self.endpoints.clone())
        }
    }
}
