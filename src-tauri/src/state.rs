use std::{
    collections::HashMap,
    path::{Path, PathBuf},
    sync::{Mutex, PoisonError, RwLock},
};

use tauri_plugin_updater::Update;

use crate::{
    db::{ExternalAttachmentCopy, WorkspaceDatabase},
    error::AppError,
    models::{
        AppLockConfigureRequest, AppLockStatus, AppLockUnlockRequest, AttachmentConflictPreview,
        UpdaterStatusSummary,
    },
    updater::UpdaterRuntimeConfig,
};

pub struct WorkspaceContext {
    pub database: WorkspaceDatabase,
}

struct LockState {
    enabled: bool,
    locked: bool,
}

struct ImportPreviewContext {
    bundle_path: PathBuf,
    attachments: HashMap<String, AttachmentConflictPreview>,
}

pub struct AppState {
    pub device_id: String,
    updater_config: UpdaterRuntimeConfig,
    session_gate: RwLock<()>,
    workspace: Mutex<Option<WorkspaceContext>>,
    lock_state: Mutex<LockState>,
    import_preview: Mutex<Option<ImportPreviewContext>>,
    external_attachment_copies: Mutex<Vec<ExternalAttachmentCopy>>,
    pending_update: Mutex<Option<Update>>,
}

impl AppState {
    pub fn new(device_id: String, updater_config: UpdaterRuntimeConfig) -> Self {
        Self {
            device_id,
            updater_config,
            session_gate: RwLock::new(()),
            workspace: Mutex::new(None),
            lock_state: Mutex::new(LockState {
                enabled: false,
                locked: false,
            }),
            import_preview: Mutex::new(None),
            external_attachment_copies: Mutex::new(Vec::new()),
            pending_update: Mutex::new(None),
        }
    }

    pub(crate) fn hand_off_attachment(
        &self,
        copy: ExternalAttachmentCopy,
        action: impl FnOnce(&Path) -> Result<(), AppError>,
    ) -> Result<(), AppError> {
        let mut copies = self
            .external_attachment_copies
            .lock()
            .map_err(|_| AppError::State("attachment copy mutex poisoned".into()))?;
        action(copy.path())?;
        // The platform launcher can return before the receiving application reads it.
        // Keep the private copy alive until this workspace session ends.
        copies.push(copy);
        Ok(())
    }

    fn clear_external_attachment_copies(&self) {
        self.external_attachment_copies
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .clear();
    }

    pub(crate) fn shutdown_external_attachments(&self) {
        let _session = self
            .session_gate
            .write()
            .unwrap_or_else(PoisonError::into_inner);
        self.lock_state
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .locked = true;
        self.clear_external_attachment_copies();
    }

    pub fn replace_workspace(&self, context: WorkspaceContext) -> Result<(), AppError> {
        let lock_status = context.database.app_lock_status()?;
        let _session = self
            .session_gate
            .write()
            .map_err(|_| AppError::State("session gate poisoned".into()))?;
        let mut workspace = self
            .workspace
            .lock()
            .map_err(|_| AppError::State("workspace mutex poisoned".into()))?;
        let mut lock_state = self
            .lock_state
            .lock()
            .map_err(|_| AppError::State("lock mutex poisoned".into()))?;
        *workspace = Some(context);
        *lock_state = LockState {
            enabled: lock_status.enabled,
            locked: lock_status.enabled,
        };
        drop(lock_state);
        drop(workspace);

        self.clear_external_attachment_copies();
        self.replace_import_attachment_context(None)?;
        Ok(())
    }

    pub fn workspace_path(&self) -> Result<Option<PathBuf>, AppError> {
        let workspace = self
            .workspace
            .lock()
            .map_err(|_| AppError::State("workspace mutex poisoned".into()))?;
        Ok(workspace
            .as_ref()
            .map(|context| context.database.path().to_path_buf()))
    }

    pub fn with_workspace<T, F>(&self, operation: F) -> Result<T, AppError>
    where
        F: FnOnce(&WorkspaceDatabase) -> Result<T, AppError>,
    {
        let _session = self
            .session_gate
            .read()
            .map_err(|_| AppError::State("session gate poisoned".into()))?;
        if self.is_locked()? {
            return Err(AppError::WorkspaceLocked);
        }
        self.with_workspace_any(operation)
    }

    pub fn with_workspace_and_import_context<T, F>(&self, operation: F) -> Result<T, AppError>
    where
        F: FnOnce(
            &WorkspaceDatabase,
        ) -> Result<
            (
                T,
                Option<(PathBuf, Vec<(String, AttachmentConflictPreview)>)>,
            ),
            AppError,
        >,
    {
        self.with_workspace(|database| {
            let (result, context) = operation(database)?;
            self.replace_import_attachment_context(context)?;
            Ok(result)
        })
    }

    pub fn with_unlocked_session<T, F>(&self, operation: F) -> Result<T, AppError>
    where
        F: FnOnce() -> Result<T, AppError>,
    {
        let _session = self
            .session_gate
            .read()
            .map_err(|_| AppError::State("session gate poisoned".into()))?;
        if self.is_locked()? {
            return Err(AppError::WorkspaceLocked);
        }
        operation()
    }

    pub fn with_workspace_any<T, F>(&self, operation: F) -> Result<T, AppError>
    where
        F: FnOnce(&WorkspaceDatabase) -> Result<T, AppError>,
    {
        let workspace = self
            .workspace
            .lock()
            .map_err(|_| AppError::State("workspace mutex poisoned".into()))?;
        let context = workspace.as_ref().ok_or(AppError::WorkspaceNotOpen)?;
        operation(&context.database)
    }

    pub fn app_lock_status(&self) -> Result<AppLockStatus, AppError> {
        let lock_state = self
            .lock_state
            .lock()
            .map_err(|_| AppError::State("lock mutex poisoned".into()))?;

        Ok(AppLockStatus {
            enabled: lock_state.enabled,
            locked: lock_state.locked,
        })
    }

    pub fn updater_status(&self) -> UpdaterStatusSummary {
        self.updater_config.status()
    }

    pub fn updater_config(&self) -> &UpdaterRuntimeConfig {
        &self.updater_config
    }

    pub fn replace_pending_update(&self, update: Option<Update>) -> Result<(), AppError> {
        let mut pending_update = self
            .pending_update
            .lock()
            .map_err(|_| AppError::State("pending update mutex poisoned".into()))?;
        *pending_update = update;
        Ok(())
    }

    pub fn take_pending_update(&self, expected_version: &str) -> Result<Update, AppError> {
        let mut pending_update = self
            .pending_update
            .lock()
            .map_err(|_| AppError::State("pending update mutex poisoned".into()))?;
        let update = pending_update
            .take()
            .ok_or_else(|| AppError::InvalidInput("no pending update is available".into()))?;

        if update.version != expected_version {
            return Err(AppError::InvalidInput(
                "pending update version no longer matches the selected release".into(),
            ));
        }

        Ok(update)
    }

    pub fn configure_app_lock(
        &self,
        request: AppLockConfigureRequest,
    ) -> Result<AppLockStatus, AppError> {
        let _session = self
            .session_gate
            .write()
            .map_err(|_| AppError::State("session gate poisoned".into()))?;
        let workspace = self
            .workspace
            .lock()
            .map_err(|_| AppError::State("workspace mutex poisoned".into()))?;
        let mut lock_state = self
            .lock_state
            .lock()
            .map_err(|_| AppError::State("lock mutex poisoned".into()))?;
        let context = workspace.as_ref().ok_or(AppError::WorkspaceNotOpen)?;
        let persisted_status = context.database.configure_app_lock(request.clone())?;
        lock_state.enabled = request.enabled;
        lock_state.locked = request.enabled;
        if lock_state.locked {
            self.clear_external_attachment_copies();
        }

        Ok(persisted_status)
    }

    pub fn unlock_app_lock(
        &self,
        request: AppLockUnlockRequest,
    ) -> Result<AppLockStatus, AppError> {
        let _session = self
            .session_gate
            .write()
            .map_err(|_| AppError::State("session gate poisoned".into()))?;
        let workspace = self
            .workspace
            .lock()
            .map_err(|_| AppError::State("workspace mutex poisoned".into()))?;
        let mut lock_state = self
            .lock_state
            .lock()
            .map_err(|_| AppError::State("lock mutex poisoned".into()))?;
        let context = workspace.as_ref().ok_or(AppError::WorkspaceNotOpen)?;

        if !lock_state.enabled {
            lock_state.locked = false;
        } else if !context.database.verify_app_lock_pin(&request.pin)? {
            return Err(AppError::InvalidInput("incorrect workspace pin".into()));
        } else {
            lock_state.locked = false;
        }

        Ok(AppLockStatus {
            enabled: lock_state.enabled,
            locked: lock_state.locked,
        })
    }

    pub fn lock_workspace_session(&self) -> Result<AppLockStatus, AppError> {
        let _session = self
            .session_gate
            .write()
            .map_err(|_| AppError::State("session gate poisoned".into()))?;
        let mut lock_state = self
            .lock_state
            .lock()
            .map_err(|_| AppError::State("lock mutex poisoned".into()))?;
        if lock_state.enabled {
            lock_state.locked = true;
            self.clear_external_attachment_copies();
        }

        Ok(AppLockStatus {
            enabled: lock_state.enabled,
            locked: lock_state.locked,
        })
    }

    fn replace_import_attachment_context(
        &self,
        context: Option<(PathBuf, Vec<(String, AttachmentConflictPreview)>)>,
    ) -> Result<(), AppError> {
        let mut import_preview = self
            .import_preview
            .lock()
            .map_err(|_| AppError::State("import preview mutex poisoned".into()))?;

        *import_preview = context.and_then(|(bundle_path, attachments)| {
            (!attachments.is_empty()).then(|| ImportPreviewContext {
                bundle_path,
                attachments: attachments.into_iter().collect(),
            })
        });
        Ok(())
    }

    pub fn import_attachment_context(
        &self,
        attachment_id: &str,
    ) -> Result<(PathBuf, AttachmentConflictPreview), AppError> {
        let import_preview = self
            .import_preview
            .lock()
            .map_err(|_| AppError::State("import preview mutex poisoned".into()))?;
        let context = import_preview.as_ref().ok_or_else(|| {
            AppError::InvalidInput("no import attachment preview is available".into())
        })?;
        let attachment = context.attachments.get(attachment_id).ok_or_else(|| {
            AppError::InvalidInput(format!(
                "attachment is not available in the current import preview context: {attachment_id}"
            ))
        })?;

        Ok((context.bundle_path.clone(), attachment.clone()))
    }

    fn is_locked(&self) -> Result<bool, AppError> {
        self.lock_state
            .lock()
            .map(|state| state.locked)
            .map_err(|_| AppError::State("lock mutex poisoned".into()))
    }
}

#[cfg(test)]
mod tests {
    use std::{
        path::{Path, PathBuf},
        sync::{
            atomic::{AtomicBool, Ordering},
            mpsc, Arc, Barrier,
        },
        time::Duration,
    };

    use tempfile::TempDir;

    use super::{AppState, WorkspaceContext};
    use crate::{
        db::{ExternalAttachmentCopy, WorkspaceDatabase},
        error::AppError,
        models::{AppLockConfigureRequest, AppLockUnlockRequest, AttachmentConflictPreview},
        updater::UpdaterRuntimeConfig,
    };

    fn unlocked_state(workspace_path: &std::path::Path) -> Arc<AppState> {
        let database = WorkspaceDatabase::create(workspace_path, false, None)
            .expect("create guarded workspace");
        let state = Arc::new(AppState::new(
            "device-test".into(),
            UpdaterRuntimeConfig::from_build_env(),
        ));
        state
            .replace_workspace(WorkspaceContext { database })
            .expect("open guarded workspace");
        state
            .configure_app_lock(AppLockConfigureRequest {
                enabled: true,
                pin: Some("guard-pin".into()),
                current_pin: None,
            })
            .expect("enable guard lock");
        state
            .unlock_app_lock(AppLockUnlockRequest {
                pin: "guard-pin".into(),
            })
            .expect("unlock guarded workspace");
        state
    }

    fn hand_off_copy(state: &AppState, cache_base: &Path) -> PathBuf {
        state
            .with_workspace(|_| {
                let copy = ExternalAttachmentCopy::create_fixture(cache_base, b"sample")?;
                let path = copy.path().to_path_buf();
                state.hand_off_attachment(copy, |opened_path| {
                    assert_eq!(opened_path, path);
                    assert_eq!(std::fs::read(opened_path)?, b"sample");
                    Ok(())
                })?;
                Ok(path)
            })
            .expect("hand off private copy")
    }

    #[test]
    fn external_attachment_copies_end_at_lock_or_failed_handoff() {
        let temporary = TempDir::new().expect("temporary session fixture");
        let state = unlocked_state(&temporary.path().join("workspace.sqlite"));
        let mut failed_path = PathBuf::new();
        let result = state.with_workspace(|_| {
            let copy = ExternalAttachmentCopy::create_fixture(temporary.path(), b"sample")?;
            state.hand_off_attachment(copy, |path| {
                failed_path = path.to_path_buf();
                Err(AppError::Io("test launch failed".into()))
            })
        });
        assert!(result.is_err());
        assert!(!failed_path.as_os_str().is_empty());
        assert!(!failed_path.exists());

        let path = hand_off_copy(&state, temporary.path());
        assert!(path.exists());
        assert!(
            state
                .lock_workspace_session()
                .expect("lock workspace")
                .locked
        );
        assert!(!path.exists());
    }

    #[test]
    fn external_attachment_copies_end_at_workspace_replacement_and_exit() {
        let temporary = TempDir::new().expect("temporary session fixture");
        let state = unlocked_state(&temporary.path().join("workspace.sqlite"));
        let old_path = hand_off_copy(&state, temporary.path());
        let replacement =
            WorkspaceDatabase::create(&temporary.path().join("replacement.sqlite"), false, None)
                .expect("create replacement workspace");
        state
            .replace_workspace(WorkspaceContext {
                database: replacement,
            })
            .expect("replace workspace");
        assert!(!old_path.exists());

        let current_path = hand_off_copy(&state, temporary.path());
        assert!(current_path.exists());
        state.shutdown_external_attachments();
        assert!(!current_path.exists());
        assert!(matches!(
            state.with_workspace(|_| Ok(())),
            Err(AppError::WorkspaceLocked)
        ));
    }

    #[test]
    fn rejected_lock_reconfiguration_preserves_persisted_and_runtime_state() {
        let temp_dir = TempDir::new().expect("temp dir");
        let database =
            WorkspaceDatabase::create(&temp_dir.path().join("workspace.sqlite"), false, None)
                .expect("create workspace");
        let state = AppState::new("device-test".into(), UpdaterRuntimeConfig::from_build_env());
        state
            .replace_workspace(WorkspaceContext { database })
            .expect("open workspace");

        state
            .configure_app_lock(AppLockConfigureRequest {
                enabled: true,
                pin: Some("pin-1".into()),
                current_pin: None,
            })
            .expect("initially enable lock");
        let rejected = state
            .configure_app_lock(AppLockConfigureRequest {
                enabled: false,
                pin: None,
                current_pin: Some("wrong".into()),
            })
            .expect_err("reject direct lock reconfiguration without current pin");

        assert!(rejected.to_string().contains("current workspace pin"));
        let runtime = state.app_lock_status().expect("runtime lock status");
        assert!(runtime.enabled);
        assert!(runtime.locked);
        assert!(state
            .with_workspace_any(|db| db.verify_app_lock_pin("pin-1"))
            .expect("persisted pin remains valid"));
    }

    #[test]
    fn concurrent_workspace_replace_and_lock_configure_keep_runtime_in_sync() {
        let temp_dir = TempDir::new().expect("temp dir");

        for index in 0..32 {
            let initial = WorkspaceDatabase::create(
                &temp_dir.path().join(format!("initial-{index}.sqlite")),
                false,
                None,
            )
            .expect("create initial workspace");
            let replacement = WorkspaceDatabase::create(
                &temp_dir.path().join(format!("replacement-{index}.sqlite")),
                false,
                None,
            )
            .expect("create replacement workspace");
            let state = Arc::new(AppState::new(
                "device-test".into(),
                UpdaterRuntimeConfig::from_build_env(),
            ));
            state
                .replace_workspace(WorkspaceContext { database: initial })
                .expect("open initial workspace");

            let barrier = Arc::new(Barrier::new(3));
            let configure_state = Arc::clone(&state);
            let configure_barrier = Arc::clone(&barrier);
            let configure = std::thread::spawn(move || {
                configure_barrier.wait();
                configure_state.configure_app_lock(AppLockConfigureRequest {
                    enabled: true,
                    pin: Some("configured-pin".into()),
                    current_pin: None,
                })
            });
            let replace_state = Arc::clone(&state);
            let replace_barrier = Arc::clone(&barrier);
            let replace = std::thread::spawn(move || {
                replace_barrier.wait();
                replace_state.replace_workspace(WorkspaceContext {
                    database: replacement,
                })
            });
            barrier.wait();
            let _ = configure.join().expect("join configure");
            replace
                .join()
                .expect("join replacement")
                .expect("replace workspace");

            let runtime = state.app_lock_status().expect("runtime lock status");
            let persisted = state
                .with_workspace_any(|db| db.app_lock_status())
                .expect("persisted lock status");
            assert_eq!(runtime.enabled, persisted.enabled, "iteration {index}");
            assert_eq!(runtime.locked, persisted.enabled, "iteration {index}");
        }
    }

    #[test]
    fn lock_now_waits_for_protected_workspace_operations_to_finish() {
        let temp_dir = TempDir::new().expect("temp dir");
        let state = unlocked_state(&temp_dir.path().join("workspace.sqlite"));
        let (started_tx, started_rx) = mpsc::channel();
        let (release_tx, release_rx) = mpsc::channel();
        let protected_state = Arc::clone(&state);
        let protected = std::thread::spawn(move || {
            protected_state.with_workspace(|_| {
                started_tx.send(()).expect("signal protected start");
                release_rx.recv().expect("release protected operation");
                Ok("protected-result")
            })
        });
        started_rx
            .recv_timeout(Duration::from_secs(1))
            .expect("protected operation started");

        let (locked_tx, locked_rx) = mpsc::channel();
        let lock_state = Arc::clone(&state);
        let lock = std::thread::spawn(move || {
            let status = lock_state.lock_workspace_session();
            locked_tx.send(()).expect("signal lock completion");
            status
        });
        assert!(locked_rx.recv_timeout(Duration::from_millis(50)).is_err());

        release_tx.send(()).expect("finish protected operation");
        assert_eq!(
            protected
                .join()
                .expect("join protected")
                .expect("protected result"),
            "protected-result"
        );
        locked_rx
            .recv_timeout(Duration::from_secs(1))
            .expect("lock completes after protected operation");
        assert!(lock.join().expect("join lock").expect("lock status").locked);
        assert!(matches!(
            state.with_workspace(|_| Ok(())),
            Err(AppError::WorkspaceLocked)
        ));
    }

    #[test]
    fn lock_now_serializes_import_preview_context_actions() {
        let temp_dir = TempDir::new().expect("temp dir");
        let state = unlocked_state(&temp_dir.path().join("workspace.sqlite"));
        state
            .replace_import_attachment_context(Some((
                temp_dir.path().join("incoming.900proj"),
                vec![(
                    "attachment-1".into(),
                    AttachmentConflictPreview {
                        file_name: "report.pdf".into(),
                        media_type: Some("application/pdf".into()),
                        byte_size: 8,
                        sha256: "a".repeat(64),
                    },
                )],
            )))
            .expect("set import context");
        let (started_tx, started_rx) = mpsc::channel();
        let (release_tx, release_rx) = mpsc::channel();
        let action_ran = Arc::new(AtomicBool::new(false));
        let protected_state = Arc::clone(&state);
        let protected_action = Arc::clone(&action_ran);
        let preview = std::thread::spawn(move || {
            protected_state.with_unlocked_session(|| {
                let context = protected_state.import_attachment_context("attachment-1")?;
                started_tx.send(()).expect("signal preview start");
                release_rx.recv().expect("release preview action");
                protected_action.store(true, Ordering::SeqCst);
                Ok(context)
            })
        });
        started_rx
            .recv_timeout(Duration::from_secs(1))
            .expect("preview context started");

        let (locked_tx, locked_rx) = mpsc::channel();
        let lock_state = Arc::clone(&state);
        let lock = std::thread::spawn(move || {
            let status = lock_state.lock_workspace_session();
            locked_tx.send(()).expect("signal lock completion");
            status
        });
        assert!(locked_rx.recv_timeout(Duration::from_millis(50)).is_err());

        release_tx.send(()).expect("finish preview action");
        let (_, attachment) = preview
            .join()
            .expect("join preview")
            .expect("preview context result");
        assert_eq!(attachment.file_name, "report.pdf");
        assert!(action_ran.load(Ordering::SeqCst));
        locked_rx
            .recv_timeout(Duration::from_secs(1))
            .expect("lock completes after preview action");
        assert!(lock.join().expect("join lock").expect("lock status").locked);

        let late_action_ran = AtomicBool::new(false);
        let late_result = state.with_unlocked_session(|| {
            late_action_ran.store(true, Ordering::SeqCst);
            state.import_attachment_context("attachment-1")
        });
        assert!(matches!(late_result, Err(AppError::WorkspaceLocked)));
        assert!(!late_action_ran.load(Ordering::SeqCst));
    }

    #[test]
    fn import_context_publication_finishes_before_lock_and_workspace_replace() {
        let temp_dir = TempDir::new().expect("temp dir");
        let state = unlocked_state(&temp_dir.path().join("initial.sqlite"));
        let replacement_path = temp_dir.path().join("replacement.sqlite");
        let replacement = WorkspaceDatabase::create(&replacement_path, false, None)
            .expect("create replacement workspace");
        replacement
            .configure_app_lock(AppLockConfigureRequest {
                enabled: true,
                pin: Some("replacement-pin".into()),
                current_pin: None,
            })
            .expect("lock replacement workspace");

        let (ready_tx, ready_rx) = mpsc::channel();
        let (release_tx, release_rx) = mpsc::channel();
        let import_state = Arc::clone(&state);
        let old_bundle_path = temp_dir.path().join("old-import.900proj");
        let import = std::thread::spawn(move || {
            import_state.with_workspace_and_import_context(|_| {
                ready_tx.send(()).expect("signal DB import result");
                release_rx.recv().expect("release context publication");
                Ok((
                    "import-result",
                    Some((
                        old_bundle_path,
                        vec![(
                            "old-attachment".into(),
                            AttachmentConflictPreview {
                                file_name: "old.pdf".into(),
                                media_type: Some("application/pdf".into()),
                                byte_size: 8,
                                sha256: "b".repeat(64),
                            },
                        )],
                    )),
                ))
            })
        });
        ready_rx
            .recv_timeout(Duration::from_secs(1))
            .expect("DB import result ready before publication");

        let (exclusive_tx, exclusive_rx) = mpsc::channel();
        let lock_state = Arc::clone(&state);
        let lock_tx = exclusive_tx.clone();
        let lock = std::thread::spawn(move || {
            let result = lock_state.lock_workspace_session();
            lock_tx.send("lock").expect("signal lock completion");
            result
        });
        let replace_state = Arc::clone(&state);
        let replace = std::thread::spawn(move || {
            let result = replace_state.replace_workspace(WorkspaceContext {
                database: replacement,
            });
            exclusive_tx
                .send("replace")
                .expect("signal replace completion");
            result
        });
        assert!(exclusive_rx
            .recv_timeout(Duration::from_millis(50))
            .is_err());

        release_tx.send(()).expect("publish import context");
        assert_eq!(
            import.join().expect("join import").expect("import result"),
            "import-result"
        );
        let completed = [
            exclusive_rx
                .recv_timeout(Duration::from_secs(1))
                .expect("first exclusive completion"),
            exclusive_rx
                .recv_timeout(Duration::from_secs(1))
                .expect("second exclusive completion"),
        ];
        assert!(completed.contains(&"lock"));
        assert!(completed.contains(&"replace"));
        lock.join().expect("join lock").expect("lock status");
        replace
            .join()
            .expect("join replace")
            .expect("replace workspace");

        assert_eq!(
            state
                .workspace_path()
                .expect("current workspace path")
                .as_deref(),
            Some(replacement_path.as_path())
        );
        assert!(state.import_attachment_context("old-attachment").is_err());
        assert!(
            state
                .app_lock_status()
                .expect("replacement lock status")
                .locked
        );

        let late_import_started = AtomicBool::new(false);
        let late_import = state.with_workspace_and_import_context(|_| {
            late_import_started.store(true, Ordering::SeqCst);
            Ok(((), None))
        });
        assert!(matches!(late_import, Err(AppError::WorkspaceLocked)));
        assert!(!late_import_started.load(Ordering::SeqCst));
    }
}
