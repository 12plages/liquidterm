use agent_harness::{AgentMode, AgentToolCall, AgentToolResult, ObsidianAgentHarness};
use command_engine::CommandRegistry;
use filesystem_engine::{FileEntry, GitStatusSummary, GrepMatch};
use model_engine::{ChatMessage, ChatResponse, DiscoveredModel, ProviderConfig};
use network_engine::{DnsLookupResult, PingResult};
use shared_types::{
    AppInfo, CommandHistoryEntry, ProcessInfo, RegisteredCommand, ShellProfile, SystemSnapshot,
    TerminalSessionInfo,
};
use std::sync::Arc;
use storage_engine::{AppConfig, StorageEngine};
use system_engine::SystemMonitor;
use tauri::{Emitter, Manager, State};
use terminal_core::TerminalManager;
use uuid::Uuid;

pub struct AppState {
    pub terminal: Arc<TerminalManager>,
    pub commands: CommandRegistry,
    pub system: SystemMonitor,
    pub storage: Option<StorageEngine>,
}

#[tauri::command]
fn get_app_info() -> AppInfo {
    AppInfo {
        name: "LiquidTerm".to_string(),
        edition: "Obsidian Edition".to_string(),
        version: env!("CARGO_PKG_VERSION").to_string(),
        tagline: "Beyond the Terminal.".to_string(),
        license: "Apache-2.0".to_string(),
        platform: std::env::consts::OS.to_string(),
        arch: std::env::consts::ARCH.to_string(),
    }
}

#[tauri::command]
fn list_shells() -> Vec<ShellProfile> {
    shell_engine::discover_shells()
}

#[tauri::command]
fn create_terminal_session(
    state: State<'_, AppState>,
    shell_id: Option<String>,
    working_dir: Option<String>,
    cols: u16,
    rows: u16,
) -> Result<TerminalSessionInfo, String> {
    let shell = match shell_id {
        Some(id) => shell_engine::discover_shells()
            .into_iter()
            .find(|s| s.id == id),
        None => None,
    };
    state
        .terminal
        .create_session(shell, working_dir, cols, rows)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn write_terminal_input(
    state: State<'_, AppState>,
    session_id: String,
    data: String,
) -> Result<(), String> {
    let id = Uuid::parse_str(&session_id).map_err(|e| e.to_string())?;
    state
        .terminal
        .write_input(id, &data)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn resize_terminal(
    state: State<'_, AppState>,
    session_id: String,
    cols: u16,
    rows: u16,
) -> Result<(), String> {
    let id = Uuid::parse_str(&session_id).map_err(|e| e.to_string())?;
    state
        .terminal
        .resize(id, cols, rows)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn close_terminal_session(state: State<'_, AppState>, session_id: String) -> Result<(), String> {
    let id = Uuid::parse_str(&session_id).map_err(|e| e.to_string())?;
    state
        .terminal
        .close_session(id)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn list_terminal_sessions(state: State<'_, AppState>) -> Vec<TerminalSessionInfo> {
    state.terminal.list_sessions()
}

#[tauri::command]
fn search_commands(state: State<'_, AppState>, query: String) -> Vec<RegisteredCommand> {
    state.commands.search(&query)
}

#[tauri::command]
fn get_system_snapshot(state: State<'_, AppState>) -> SystemSnapshot {
    state.system.snapshot()
}

#[tauri::command]
fn get_top_processes(state: State<'_, AppState>, limit: usize) -> Vec<ProcessInfo> {
    state.system.top_processes(limit.min(200))
}

#[tauri::command]
async fn network_ping(target: String) -> Result<PingResult, String> {
    network_engine::ping_once(&target)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn network_dns_lookup(host: String) -> Result<DnsLookupResult, String> {
    network_engine::dns_lookup(&host).map_err(|e| e.to_string())
}

#[tauri::command]
fn load_app_config(state: State<'_, AppState>) -> Result<AppConfig, String> {
    match &state.storage {
        Some(s) => s.load_config().map_err(|e| e.to_string()),
        None => Ok(AppConfig::default()),
    }
}

#[tauri::command]
fn save_app_config(state: State<'_, AppState>, config: AppConfig) -> Result<(), String> {
    match &state.storage {
        Some(s) => s.save_config(&config).map_err(|e| e.to_string()),
        None => Err("Storage engine unavailable".to_string()),
    }
}

#[tauri::command]
fn get_command_history(
    state: State<'_, AppState>,
    limit: usize,
) -> Result<Vec<CommandHistoryEntry>, String> {
    match &state.storage {
        Some(s) => s.recent_history(limit.min(500)).map_err(|e| e.to_string()),
        None => Ok(vec![]),
    }
}

#[tauri::command]
fn record_command_history(
    state: State<'_, AppState>,
    session_id: String,
    command: String,
    working_dir: String,
    shell_name: String,
) -> Result<i64, String> {
    match &state.storage {
        Some(s) => s
            .record_command(&session_id, &command, &working_dir, &shell_name, None)
            .map_err(|e| e.to_string()),
        None => Ok(0),
    }
}

#[tauri::command]
async fn ai_chat(
    provider: ProviderConfig,
    api_key: Option<String>,
    model: String,
    messages: Vec<ChatMessage>,
) -> Result<ChatResponse, String> {
    model_engine::chat_completion(&provider, api_key.as_deref(), &model, &messages)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn ai_chat_stream(
    app: tauri::AppHandle,
    request_id: String,
    provider: ProviderConfig,
    api_key: Option<String>,
    model: String,
    messages: Vec<ChatMessage>,
    reasoning_effort: Option<String>,
    tools: Option<Vec<serde_json::Value>>,
) -> Result<(), String> {
    let req_id = request_id.clone();
    let res = model_engine::chat_completion_stream(
        &request_id,
        &provider,
        api_key.as_deref(),
        &model,
        &messages,
        reasoning_effort.as_deref(),
        tools,
        move |ev| {
            let _ = app.emit("ai:stream", ev);
        },
    )
    .await;

    if let Err(e) = res {
        return Err(format!("[{}] {}", req_id, e));
    }
    Ok(())
}

#[tauri::command]
fn agent_execute_tool(
    mode: AgentMode,
    call: AgentToolCall,
) -> AgentToolResult {
    let harness = ObsidianAgentHarness::default();
    harness.execute_tool(mode, call)
}

#[tauri::command]
fn pick_folder() -> Result<Option<String>, String> {
    let script = r#"
Add-Type -AssemblyName System.Windows.Forms
$dlg = New-Object System.Windows.Forms.FolderBrowserDialog
$dlg.Description = 'Выберите рабочую папку для LiquidTerm Agent'
$dlg.ShowNewFolderButton = $true
if ($dlg.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) {
    Write-Output $dlg.SelectedPath
}
"#;
    let out = std::process::Command::new("powershell")
        .args(["-NoProfile", "-STA", "-Command", script])
        .output()
        .map_err(|e| e.to_string())?;
    let selected = String::from_utf8_lossy(&out.stdout).trim().to_string();
    if selected.is_empty() {
        Ok(None)
    } else {
        Ok(Some(selected))
    }
}

fn ai_settings_path() -> std::path::PathBuf {
    let base = std::env::var_os("LOCALAPPDATA")
        .map(std::path::PathBuf::from)
        .unwrap_or_else(|| std::path::PathBuf::from("."));
    base.join("LiquidTerm").join("ai_settings.json")
}

#[tauri::command]
fn load_ai_settings() -> Result<Option<serde_json::Value>, String> {
    let path = ai_settings_path();
    if !path.exists() {
        return Ok(None);
    }
    let raw = std::fs::read_to_string(&path).map_err(|e| e.to_string())?;
    let val = serde_json::from_str(&raw).map_err(|e| e.to_string())?;
    Ok(Some(val))
}

#[tauri::command]
fn save_ai_settings(settings: serde_json::Value) -> Result<(), String> {
    let path = ai_settings_path();
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let raw = serde_json::to_string_pretty(&settings).map_err(|e| e.to_string())?;
    std::fs::write(&path, raw).map_err(|e| e.to_string())?;
    Ok(())
}

fn harness_state_path() -> std::path::PathBuf {
    let base = std::env::var_os("LOCALAPPDATA")
        .map(std::path::PathBuf::from)
        .unwrap_or_else(|| std::path::PathBuf::from("."));
    base.join("LiquidTerm").join("harness_state.json")
}

#[tauri::command]
fn load_harness_state() -> Result<Option<serde_json::Value>, String> {
    let path = harness_state_path();
    if !path.exists() {
        return Ok(None);
    }
    let raw = std::fs::read_to_string(&path).map_err(|e| e.to_string())?;
    let val = serde_json::from_str(&raw).map_err(|e| e.to_string())?;
    Ok(Some(val))
}

#[tauri::command]
fn save_harness_state(state: serde_json::Value) -> Result<(), String> {
    let path = harness_state_path();
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let raw = serde_json::to_string_pretty(&state).map_err(|e| e.to_string())?;
    std::fs::write(&path, raw).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
fn fs_list_dir(path: String, include_hidden: bool) -> Result<Vec<FileEntry>, String> {
    filesystem_engine::list_directory(&path, include_hidden).map_err(|e| e.to_string())
}

#[tauri::command]
fn fs_read_file(path: String) -> Result<String, String> {
    filesystem_engine::read_text_file(&path, 256 * 1024).map_err(|e| e.to_string())
}

#[tauri::command]
fn fs_write_file(path: String, content: String) -> Result<(), String> {
    filesystem_engine::write_text_file(&path, &content).map_err(|e| e.to_string())
}

#[tauri::command]
fn fs_grep_search(root: String, query: String) -> Result<Vec<GrepMatch>, String> {
    filesystem_engine::grep_search(&root, &query, 40).map_err(|e| e.to_string())
}

#[tauri::command]
async fn run_powershell_capture(command: String, working_dir: String) -> Result<String, String> {
    let dir = if working_dir.trim().is_empty() { "." } else { working_dir.trim() };
    let out = tokio::process::Command::new("powershell")
        .args(["-NoProfile", "-Command", &command])
        .current_dir(dir)
        .output()
        .await
        .map_err(|e| e.to_string())?;
    let stdout = String::from_utf8_lossy(&out.stdout);
    let stderr = String::from_utf8_lossy(&out.stderr);
    let code = out.status.code().unwrap_or(-1);
    let combined = format!(
        "ExitCode: {}\nSTDOUT:\n{}\nSTDERR:\n{}",
        code,
        stdout.chars().take(4000).collect::<String>(),
        stderr.chars().take(2000).collect::<String>()
    );
    Ok(combined)
}

#[tauri::command]
fn fs_edit_file(path: String, target: String, replacement: String) -> Result<String, String> {
    filesystem_engine::edit_file_patch(&path, &target, &replacement).map_err(|e| e.to_string())
}

#[tauri::command]
fn fs_find_by_name(root: String, pattern: String) -> Result<Vec<String>, String> {
    filesystem_engine::find_by_name(&root, &pattern, 60).map_err(|e| e.to_string())
}

#[tauri::command]
fn git_diff_stat(dir: String) -> String {
    filesystem_engine::git_diff(&dir)
}

#[tauri::command]
async fn fetch_url(url: String) -> Result<String, String> {
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(15))
        .build()
        .map_err(|e| e.to_string())?;
    let resp = client.get(&url).send().await.map_err(|e| e.to_string())?;
    let text = resp.text().await.map_err(|e| e.to_string())?;
    Ok(text.chars().take(8000).collect())
}

#[tauri::command]
fn read_project_instructions(dir: String) -> Option<String> {
    let base = std::path::Path::new(&dir);
    for name in ["AGENTS.md", ".cursorrules", "CLAUDE.md"] {
        let p = base.join(name);
        if p.is_file() {
            if let Ok(content) = std::fs::read_to_string(&p) {
                return Some(content.chars().take(4000).collect());
            }
        }
    }
    None
}

fn data_file(name: &str) -> std::path::PathBuf {
    let base = std::env::var_os("LOCALAPPDATA")
        .map(std::path::PathBuf::from)
        .unwrap_or_else(|| std::path::PathBuf::from("."));
    base.join("LiquidTerm").join(name)
}

#[tauri::command]
fn load_agent_memory() -> Vec<String> {
    let p = data_file("memory.json");
    std::fs::read_to_string(&p)
        .ok()
        .and_then(|s| serde_json::from_str::<Vec<String>>(&s).ok())
        .unwrap_or_default()
}

#[tauri::command]
fn save_agent_memory(items: Vec<String>) -> Result<(), String> {
    let p = data_file("memory.json");
    if let Some(parent) = p.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    let raw = serde_json::to_string_pretty(&items).map_err(|e| e.to_string())?;
    std::fs::write(&p, raw).map_err(|e| e.to_string())
}

#[tauri::command]
fn append_audit_entry(entry: serde_json::Value) -> Result<(), String> {
    let p = data_file("audit_log.json");
    if let Some(parent) = p.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    let mut list: Vec<serde_json::Value> = std::fs::read_to_string(&p)
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default();
    list.push(entry);
    if list.len() > 200 {
        let drain_len = list.len() - 200;
        list.drain(0..drain_len);
    }
    let raw = serde_json::to_string_pretty(&list).map_err(|e| e.to_string())?;
    std::fs::write(&p, raw).map_err(|e| e.to_string())
}

#[tauri::command]
fn save_protected_api_key(key: String) -> Result<(), String> {
    let path = data_file("api_key.dpapi");
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    let script = format!(
        "Add-Type -AssemblyName System.Security; $b=[Text.Encoding]::UTF8.GetBytes($env:LT_SECRET); $enc=[Security.Cryptography.ProtectedData]::Protect($b,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser); [IO.File]::WriteAllBytes('{}', $enc)",
        path.to_string_lossy().replace('\'', "''")
    );
    let status = std::process::Command::new("powershell")
        .args(["-NoProfile", "-Command", &script])
        .env("LT_SECRET", key)
        .status()
        .map_err(|e| e.to_string())?;
    if status.success() {
        Ok(())
    } else {
        Err("Failed to protect API key via Windows DPAPI".to_string())
    }
}

#[tauri::command]
fn load_protected_api_key() -> Result<Option<String>, String> {
    let path = data_file("api_key.dpapi");
    if !path.exists() {
        return Ok(None);
    }
    let script = format!(
        "Add-Type -AssemblyName System.Security; $enc=[IO.File]::ReadAllBytes('{}'); $b=[Security.Cryptography.ProtectedData]::Unprotect($enc,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser); [Text.Encoding]::UTF8.GetString($b)",
        path.to_string_lossy().replace('\'', "''")
    );
    let out = std::process::Command::new("powershell")
        .args(["-NoProfile", "-Command", &script])
        .output()
        .map_err(|e| e.to_string())?;
    if !out.status.success() {
        return Ok(None);
    }
    Ok(Some(String::from_utf8_lossy(&out.stdout).trim().to_string()))
}

#[tauri::command]
async fn mcp_stdio_call(
    command: String,
    args: Vec<String>,
    request_json: String,
) -> Result<String, String> {
    use tokio::io::AsyncWriteExt;
    let mut child = tokio::process::Command::new(&command)
        .args(&args)
        .stdin(std::process::Stdio::piped())
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped())
        .spawn()
        .map_err(|e| format!("Failed to spawn MCP server {}: {}", command, e))?;

    if let Some(mut stdin) = child.stdin.take() {
        let _ = stdin.write_all(request_json.as_bytes()).await;
        let _ = stdin.write_all(b"\n").await;
    }

    let out = tokio::time::timeout(std::time::Duration::from_secs(10), child.wait_with_output())
        .await
        .map_err(|_| "MCP server timed out".to_string())?
        .map_err(|e| e.to_string())?;
    Ok(String::from_utf8_lossy(&out.stdout).to_string())
}

#[tauri::command]
fn load_audit_entries() -> Vec<serde_json::Value> {
    let p = data_file("audit_log.json");
    std::fs::read_to_string(&p)
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

#[tauri::command]
fn git_status(dir: String) -> GitStatusSummary {
    filesystem_engine::inspect_git_status(&dir)
}

#[tauri::command]
async fn discover_ai_models(
    provider: ProviderConfig,
    api_key: Option<String>,
) -> Result<Vec<DiscoveredModel>, String> {
    model_engine::discover_models(&provider, api_key.as_deref())
        .await
        .map_err(|e| e.to_string())
}

pub fn run() {
    tracing_subscriber::fmt()
        .with_env_filter(tracing_subscriber::EnvFilter::from_default_env())
        .init();

    let terminal = Arc::new(TerminalManager::new());
    let storage = StorageEngine::open_default().ok();

    let state = AppState {
        terminal: Arc::clone(&terminal),
        commands: CommandRegistry::new(),
        system: SystemMonitor::new(),
        storage,
    };

    tauri::Builder::default()
        .manage(state)
        .setup(move |app| {
            let app_handle = app.handle().clone();
            let mut output_rx = terminal.subscribe_output();
            let mut exit_rx = terminal.subscribe_exit();

            tauri::async_runtime::spawn(async move {
                while let Ok(ev) = output_rx.recv().await {
                    let _ = app_handle.emit("terminal:output", ev);
                }
            });

            let app_handle_exit = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                while let Ok(ev) = exit_rx.recv().await {
                    let _ = app_handle_exit.emit("terminal:exit", ev);
                }
            });

            if let Some(window) = app.get_webview_window("main") {
                let _ = window.set_title("LiquidTerm — Obsidian Edition");
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_app_info,
            list_shells,
            create_terminal_session,
            write_terminal_input,
            resize_terminal,
            close_terminal_session,
            list_terminal_sessions,
            search_commands,
            get_system_snapshot,
            get_top_processes,
            network_ping,
            network_dns_lookup,
            load_app_config,
            save_app_config,
            get_command_history,
            record_command_history,
            ai_chat,
            ai_chat_stream,
            agent_execute_tool,
            pick_folder,
            load_ai_settings,
            save_ai_settings,
            load_harness_state,
            save_harness_state,
            fs_list_dir,
            fs_read_file,
            fs_write_file,
            fs_grep_search,
            fs_edit_file,
            fs_find_by_name,
            git_diff_stat,
            fetch_url,
            read_project_instructions,
            load_agent_memory,
            save_agent_memory,
            append_audit_entry,
            load_audit_entries,
            save_protected_api_key,
            load_protected_api_key,
            mcp_stdio_call,
            run_powershell_capture,
            git_status,
            discover_ai_models,
        ])
        .run(tauri::generate_context!())
        .expect("error while running LiquidTerm");
}
