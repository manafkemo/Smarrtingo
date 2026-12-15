use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use crate::models::{AppState, TaskCategory};

pub struct AppStorage {
    path: PathBuf,
    pub state: Mutex<AppState>,
}

impl AppStorage {
    pub fn load_or_create(path: impl AsRef<Path>) -> Result<Self, String> {
        let path_buf = path.as_ref().to_path_buf();
        if let Some(parent) = path_buf.parent() {
            fs::create_dir_all(parent).map_err(|e| format!("Failed creating data dir: {e}"))?;
        }

        let mut loaded = if path_buf.exists() {
            let raw =
                fs::read_to_string(&path_buf).map_err(|e| format!("Failed reading state: {e}"))?;
            serde_json::from_str::<AppState>(&raw).unwrap_or_default()
        } else {
            AppState::default()
        };

        if loaded.task_categories.is_empty() {
            loaded.task_categories = TaskCategory::defaults();
        }

        let storage = Self {
            path: path_buf,
            state: Mutex::new(loaded),
        };
        storage.save()?;
        Ok(storage)
    }

    pub fn save(&self) -> Result<(), String> {
        let guard = self
            .state
            .lock()
            .map_err(|_| "State lock poisoned".to_string())?;
        self.save_locked(&guard)
    }

    pub fn save_locked(&self, state: &AppState) -> Result<(), String> {
        let json =
            serde_json::to_string_pretty(state).map_err(|e| format!("Serialize error: {e}"))?;
        fs::write(&self.path, json).map_err(|e| format!("Failed writing state: {e}"))
    }
}
