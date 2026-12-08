use chrono::Utc;
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use shared_types::{CommandHistoryEntry, GlassSettings, PermissionMode};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum StorageError {
    #[error("SQLite error: {0}")]
    Sqlite(#[from] rusqlite::Error),
    #[error("IO error: {0}")]
    Io(#[from] std::io::Error),
    #[error("TOML serialize error: {0}")]
    TomlSer(#[from] toml::ser::Error),
    #[error("TOML deserialize error: {0}")]
    TomlDe(#[from] toml::de::Error),
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppConfig {
    pub language: String,
    pub glass: GlassSettings,
    pub permission_mode: PermissionMode,
    pub default_shell_id: Option<String>,
}

impl Default for AppConfig {
    fn default() -> Self {
        Self {
            language: "ru".to_string(),
            glass: GlassSettings::default(),
            permission_mode: PermissionMode::Custom,
            default_shell_id: None,
        }
    }
}

pub struct StorageEngine {
    conn: Mutex<Connection>,
    config_path: PathBuf,
}

impl StorageEngine {
    pub fn open_default() -> Result<Self, StorageError> {
        let base_dir = dirs::data_local_dir()
            .unwrap_or_else(|| PathBuf::from("."))
            .join("LiquidTerm");
        Self::open_in_dir(&base_dir)
    }

    pub fn open_in_dir(dir: &Path) -> Result<Self, StorageError> {
        std::fs::create_dir_all(dir)?;
        let db_path = dir.join("liquidterm.db");
        let config_path = dir.join("config.toml");
        let conn = Connection::open(&db_path)?;
        conn.execute_batch(
            "PRAGMA journal_mode = WAL;
             CREATE TABLE IF NOT EXISTS command_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                session_id TEXT NOT NULL,
                command TEXT NOT NULL,
                working_dir TEXT NOT NULL,
                shell_name TEXT NOT NULL,
                exit_code INTEGER,
                executed_at TEXT NOT NULL
             );
             CREATE TABLE IF NOT EXISTS audit_log (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                category TEXT NOT NULL,
                action TEXT NOT NULL,
                decision TEXT NOT NULL,
                details TEXT NOT NULL,
                created_at TEXT NOT NULL
             );",
        )?;
        Ok(Self {
            conn: Mutex::new(conn),
            config_path,
        })
    }

    pub fn load_config(&self) -> Result<AppConfig, StorageError> {
        if !self.config_path.exists() {
            let cfg = AppConfig::default();
            self.save_config(&cfg)?;
            return Ok(cfg);
        }
        let raw = std::fs::read_to_string(&self.config_path)?;
        Ok(toml::from_str(&raw)?)
    }

    pub fn save_config(&self, config: &AppConfig) -> Result<(), StorageError> {
        let serialized = toml::to_string_pretty(config)?;
        let tmp = self.config_path.with_extension("toml.tmp");
        std::fs::write(&tmp, serialized)?;
        std::fs::rename(&tmp, &self.config_path)?;
        Ok(())
    }

    pub fn record_command(
        &self,
        session_id: &str,
        command: &str,
        working_dir: &str,
        shell_name: &str,
        exit_code: Option<i32>,
    ) -> Result<i64, StorageError> {
        let conn = self.conn.lock().unwrap();
        let now = Utc::now().to_rfc3339();
        conn.execute(
            "INSERT INTO command_history (session_id, command, working_dir, shell_name, exit_code, executed_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![session_id, command, working_dir, shell_name, exit_code, now],
        )?;
        Ok(conn.last_insert_rowid())
    }

    pub fn recent_history(&self, limit: usize) -> Result<Vec<CommandHistoryEntry>, StorageError> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT id, session_id, command, working_dir, shell_name, exit_code, executed_at
             FROM command_history ORDER BY id DESC LIMIT ?1",
        )?;
        let rows = stmt.query_map(params![limit as i64], |row| {
            let ts: String = row.get(6)?;
            let parsed = chrono::DateTime::parse_from_rfc3339(&ts)
                .map(|dt| dt.with_timezone(&Utc))
                .unwrap_or_else(|_| Utc::now());
            Ok(CommandHistoryEntry {
                id: row.get(0)?,
                session_id: row.get(1)?,
                command: row.get(2)?,
                working_dir: row.get(3)?,
                shell_name: row.get(4)?,
                exit_code: row.get(5)?,
                executed_at: parsed,
            })
        })?;

        let mut entries = Vec::new();
        for r in rows {
            entries.push(r?);
        }
        Ok(entries)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn persists_config_and_command_history() {
        let tmp = std::env::temp_dir().join(format!("liquidterm-test-{}", uuid::Uuid::new_v4()));
        let storage = StorageEngine::open_in_dir(&tmp).expect("open storage");

        let mut cfg = storage.load_config().expect("load default config");
        assert_eq!(cfg.glass.transparency, 37);
        cfg.glass.transparency = 42;
        storage.save_config(&cfg).expect("save config");

        let reloaded = storage.load_config().expect("reload config");
        assert_eq!(reloaded.glass.transparency, 42);

        storage
            .record_command("s1", "dir", "D:\\", "cmd", Some(0))
            .expect("record command");
        let hist = storage.recent_history(10).expect("load history");
        assert_eq!(hist.len(), 1);
        assert_eq!(hist[0].command, "dir");

        let _ = std::fs::remove_dir_all(&tmp);
    }
}
