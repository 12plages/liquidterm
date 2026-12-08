use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum ShellKind {
    PowerShell5,
    PowerShell7,
    Cmd,
    Wsl,
    GitBash,
    PythonRepl,
    NodeRepl,
    Custom,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ShellProfile {
    pub id: String,
    pub name: String,
    pub kind: ShellKind,
    pub executable: String,
    pub args: Vec<String>,
    pub working_dir: Option<String>,
    pub available: bool,
    pub is_default: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TerminalSessionInfo {
    pub id: Uuid,
    pub title: String,
    pub shell: ShellProfile,
    pub working_dir: String,
    pub cols: u16,
    pub rows: u16,
    pub created_at: DateTime<Utc>,
    pub is_elevated: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TerminalOutputEvent {
    pub session_id: Uuid,
    pub data: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TerminalExitEvent {
    pub session_id: Uuid,
    pub exit_code: Option<i32>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum GraphicsPreset {
    ObsidianUltra,
    Balanced,
    GamingMode,
    Performance,
    EcoMode,
    AdaptiveEngine,
}

impl Default for GraphicsPreset {
    fn default() -> Self {
        Self::ObsidianUltra
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum PermissionMode {
    ReadOnly,
    Ask,
    Smart,
    Workspace,
    FullAccess,
    Custom,
}

impl Default for PermissionMode {
    fn default() -> Self {
        Self::Custom
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GlassSettings {
    pub transparency: u8,
    pub blur_strength: u8,
    pub refraction_intensity: u8,
    pub glass_thickness: u8,
    pub specular_highlight: u8,
    pub aurora_intensity: u8,
    pub aurora_speed: u8,
    pub chromatic_aberration: u8,
    pub reduced_motion: bool,
    pub preset: GraphicsPreset,
}

impl Default for GlassSettings {
    fn default() -> Self {
        Self {
            transparency: 37,
            blur_strength: 100,
            refraction_intensity: 100,
            glass_thickness: 100,
            specular_highlight: 100,
            aurora_intensity: 100,
            aurora_speed: 100,
            chromatic_aberration: 100,
            reduced_motion: false,
            preset: GraphicsPreset::ObsidianUltra,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SystemSnapshot {
    pub cpu_usage_percent: f32,
    pub cpu_cores: usize,
    pub memory_used_bytes: u64,
    pub memory_total_bytes: u64,
    pub uptime_seconds: u64,
    pub os_name: String,
    pub os_version: String,
    pub host_name: String,
    pub process_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProcessInfo {
    pub pid: u32,
    pub name: String,
    pub cpu_usage: f32,
    pub memory_bytes: u64,
    pub exe_path: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RegisteredCommand {
    pub id: String,
    pub name: String,
    pub aliases: Vec<String>,
    pub description: String,
    pub category: String,
    pub examples: Vec<String>,
    pub panel_target: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CommandHistoryEntry {
    pub id: i64,
    pub session_id: String,
    pub command: String,
    pub working_dir: String,
    pub shell_name: String,
    pub exit_code: Option<i32>,
    pub executed_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppInfo {
    pub name: String,
    pub edition: String,
    pub version: String,
    pub tagline: String,
    pub license: String,
    pub platform: String,
    pub arch: String,
}
