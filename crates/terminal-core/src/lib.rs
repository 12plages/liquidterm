use chrono::Utc;
use portable_pty::{native_pty_system, CommandBuilder, MasterPty, PtySize};
use shared_types::{ShellProfile, TerminalExitEvent, TerminalOutputEvent, TerminalSessionInfo};
use std::collections::HashMap;
use std::io::{Read, Write};
use std::sync::{Arc, Mutex};
use thiserror::Error;
use tokio::sync::broadcast;
use uuid::Uuid;

#[derive(Debug, Error)]
pub enum TerminalError {
    #[error("No available shell found")]
    NoAvailableShell,
    #[error("Shell is not available: {0}")]
    ShellUnavailable(String),
    #[error("Session not found: {0}")]
    SessionNotFound(Uuid),
    #[error("PTY error: {0}")]
    Pty(String),
    #[error("IO error: {0}")]
    Io(#[from] std::io::Error),
}

struct ActiveSession {
    info: TerminalSessionInfo,
    master: Box<dyn MasterPty + Send>,
    writer: Box<dyn Write + Send>,
    child: Box<dyn portable_pty::Child + Send + Sync>,
}

pub struct TerminalManager {
    sessions: Arc<Mutex<HashMap<Uuid, ActiveSession>>>,
    output_tx: broadcast::Sender<TerminalOutputEvent>,
    exit_tx: broadcast::Sender<TerminalExitEvent>,
}

impl Default for TerminalManager {
    fn default() -> Self {
        Self::new()
    }
}

impl TerminalManager {
    pub fn new() -> Self {
        let (output_tx, _) = broadcast::channel(1024);
        let (exit_tx, _) = broadcast::channel(128);
        Self {
            sessions: Arc::new(Mutex::new(HashMap::new())),
            output_tx,
            exit_tx,
        }
    }

    pub fn subscribe_output(&self) -> broadcast::Receiver<TerminalOutputEvent> {
        self.output_tx.subscribe()
    }

    pub fn subscribe_exit(&self) -> broadcast::Receiver<TerminalExitEvent> {
        self.exit_tx.subscribe()
    }

    pub fn create_session(
        &self,
        shell: Option<ShellProfile>,
        working_dir: Option<String>,
        cols: u16,
        rows: u16,
    ) -> Result<TerminalSessionInfo, TerminalError> {
        let profile = match shell {
            Some(p) if p.available => p,
            Some(p) => return Err(TerminalError::ShellUnavailable(p.name)),
            None => shell_engine::default_shell().ok_or(TerminalError::NoAvailableShell)?,
        };

        let cwd = working_dir
            .or_else(|| profile.working_dir.clone())
            .unwrap_or_else(|| {
                std::env::current_dir()
                    .map(|p| p.to_string_lossy().to_string())
                    .unwrap_or_else(|_| ".".to_string())
            });

        let pty_system = native_pty_system();
        let pair = pty_system
            .openpty(PtySize {
                rows: rows.max(4),
                cols: cols.max(10),
                pixel_width: 0,
                pixel_height: 0,
            })
            .map_err(|e| TerminalError::Pty(e.to_string()))?;

        let mut cmd = CommandBuilder::new(&profile.executable);
        for arg in &profile.args {
            cmd.arg(arg);
        }
        cmd.cwd(&cwd);

        let child = pair
            .slave
            .spawn_command(cmd)
            .map_err(|e| TerminalError::Pty(e.to_string()))?;

        drop(pair.slave);

        let mut reader = pair
            .master
            .try_clone_reader()
            .map_err(|e| TerminalError::Pty(e.to_string()))?;
        let writer = pair
            .master
            .take_writer()
            .map_err(|e| TerminalError::Pty(e.to_string()))?;

        let session_id = Uuid::new_v4();
        let info = TerminalSessionInfo {
            id: session_id,
            title: profile.name.clone(),
            shell: profile,
            working_dir: cwd,
            cols,
            rows,
            created_at: Utc::now(),
            is_elevated: false,
        };

        {
            let mut guard = self.sessions.lock().unwrap();
            guard.insert(
                session_id,
                ActiveSession {
                    info: info.clone(),
                    master: pair.master,
                    writer,
                    child,
                },
            );
        }

        let output_tx = self.output_tx.clone();
        let exit_tx = self.exit_tx.clone();
        let sessions_ref = Arc::clone(&self.sessions);

        std::thread::Builder::new()
            .name(format!("pty-reader-{}", session_id))
            .spawn(move || {
                let mut buf = [0u8; 8192];
                loop {
                    match reader.read(&mut buf) {
                        Ok(0) => break,
                        Ok(n) => {
                            let text = String::from_utf8_lossy(&buf[..n]).to_string();
                            let _ = output_tx.send(TerminalOutputEvent {
                                session_id,
                                data: text,
                            });
                        }
                        Err(_) => break,
                    }
                }

                let exit_code = {
                    let mut guard = sessions_ref.lock().unwrap();
                    guard
                        .remove(&session_id)
                        .and_then(|mut s| s.child.wait().ok())
                        .map(|status| status.exit_code() as i32)
                };

                let _ = exit_tx.send(TerminalExitEvent {
                    session_id,
                    exit_code,
                });
            })?;

        Ok(info)
    }

    pub fn write_input(&self, session_id: Uuid, data: &str) -> Result<(), TerminalError> {
        let mut guard = self.sessions.lock().unwrap();
        let session = guard
            .get_mut(&session_id)
            .ok_or(TerminalError::SessionNotFound(session_id))?;
        session.writer.write_all(data.as_bytes())?;
        session.writer.flush()?;
        Ok(())
    }

    pub fn resize(&self, session_id: Uuid, cols: u16, rows: u16) -> Result<(), TerminalError> {
        let mut guard = self.sessions.lock().unwrap();
        let session = guard
            .get_mut(&session_id)
            .ok_or(TerminalError::SessionNotFound(session_id))?;
        session
            .master
            .resize(PtySize {
                rows: rows.max(4),
                cols: cols.max(10),
                pixel_width: 0,
                pixel_height: 0,
            })
            .map_err(|e| TerminalError::Pty(e.to_string()))?;
        session.info.cols = cols;
        session.info.rows = rows;
        Ok(())
    }

    pub fn close_session(&self, session_id: Uuid) -> Result<(), TerminalError> {
        let mut guard = self.sessions.lock().unwrap();
        if let Some(mut session) = guard.remove(&session_id) {
            let _ = session.child.kill();
        }
        Ok(())
    }

    pub fn list_sessions(&self) -> Vec<TerminalSessionInfo> {
        let guard = self.sessions.lock().unwrap();
        guard.values().map(|s| s.info.clone()).collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Duration;

    #[tokio::test]
    async fn spawns_real_cmd_and_receives_output() {
        let manager = TerminalManager::new();
        let mut rx = manager.subscribe_output();
        let cmd_profile = shell_engine::discover_shells()
            .into_iter()
            .find(|s| s.id == "cmd" && s.available)
            .expect("cmd.exe should be available on Windows");

        let info = manager
            .create_session(Some(cmd_profile), None, 80, 24)
            .expect("should create cmd session");

        manager
            .write_input(info.id, "echo LIQUIDTERM_CONPTY_OK\r\nexit\r\n")
            .expect("should write input");

        let mut collected = String::new();
        let deadline = tokio::time::Instant::now() + Duration::from_secs(5);
        while tokio::time::Instant::now() < deadline {
            match tokio::time::timeout(Duration::from_millis(250), rx.recv()).await {
                Ok(Ok(ev)) if ev.session_id == info.id => {
                    collected.push_str(&ev.data);
                    if collected.contains("LIQUIDTERM_CONPTY_OK") {
                        break;
                    }
                }
                _ => {}
            }
        }

        assert!(
            collected.contains("LIQUIDTERM_CONPTY_OK"),
            "Expected real ConPTY output, got: {}",
            collected
        );
        let _ = manager.close_session(info.id);
    }
}
