export type ShellKind =
  | "power_shell5"
  | "power_shell7"
  | "cmd"
  | "wsl"
  | "git_bash"
  | "python_repl"
  | "node_repl"
  | "custom";

export interface ShellProfile {
  id: string;
  name: string;
  kind: ShellKind;
  executable: string;
  args: string[];
  working_dir: string | null;
  available: boolean;
  is_default: boolean;
}

export interface TerminalSessionInfo {
  id: string;
  title: string;
  shell: ShellProfile;
  working_dir: string;
  cols: number;
  rows: number;
  created_at: string;
  is_elevated: boolean;
}

export interface TerminalOutputEvent {
  session_id: string;
  data: string;
}

export interface TerminalExitEvent {
  session_id: string;
  exit_code: number | null;
}

export type GraphicsPreset =
  | "obsidian_ultra"
  | "balanced"
  | "gaming_mode"
  | "performance"
  | "eco_mode"
  | "adaptive_engine";

export type PermissionMode =
  | "read_only"
  | "ask"
  | "smart"
  | "workspace"
  | "full_access"
  | "custom";

export interface GlassSettings {
  transparency: number;
  blur_strength: number;
  refraction_intensity: number;
  glass_thickness: number;
  specular_highlight: number;
  aurora_intensity: number;
  aurora_speed: number;
  chromatic_aberration: number;
  reduced_motion: boolean;
  preset: GraphicsPreset;
}

export interface AppConfig {
  language: string;
  glass: GlassSettings;
  permission_mode: PermissionMode;
  default_shell_id: string | null;
}

export interface SystemSnapshot {
  cpu_usage_percent: number;
  cpu_cores: number;
  memory_used_bytes: number;
  memory_total_bytes: number;
  uptime_seconds: number;
  os_name: string;
  os_version: string;
  host_name: string;
  process_count: number;
}

export interface ProcessInfo {
  pid: number;
  name: string;
  cpu_usage: number;
  memory_bytes: number;
  exe_path: string | null;
}

export interface RegisteredCommand {
  id: string;
  name: string;
  aliases: string[];
  description: string;
  category: string;
  examples: string[];
  panel_target: string | null;
}

export interface PingResult {
  target: string;
  reachable: boolean;
  latency_ms: number | null;
  raw_output: string;
}

export interface DnsLookupResult {
  host: string;
  addresses: string[];
  elapsed_ms: number;
}

export interface ProviderConfig {
  id: string;
  name: string;
  kind: "ollama" | "open_router" | "open_ai_compatible" | "anthropic";
  base_url: string;
  enabled: boolean;
  is_local: boolean;
  timeout_secs: number;
}

export interface DiscoveredModel {
  id: string;
  provider_id: string;
  display_name: string;
  is_local: boolean;
}

export interface NativeToolCall {
  id: string;
  name: string;
  arguments: string;
}

export interface ChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  images?: string[];
  tool_call_id?: string;
  tool_calls?: NativeToolCall[];
}

export interface ChatResponse {
  model: string;
  content: string;
}

export interface AiStreamEvent {
  request_id: string;
  delta: string;
  reasoning_delta: string;
  done: boolean;
  error: string | null;
  tool_calls?: NativeToolCall[];
}

export interface AiSettings {
  providerKind: ProviderConfig["kind"];
  baseUrl: string;
  apiKey: string;
  selectedModel: string;
  discoveredModels: DiscoveredModel[];
  workspaceDir: string;
  reasoningEffort?: "off" | "low" | "medium" | "high";
}

export interface AgentSkill {
  id: string;
  name: string;
  description: string;
  instructions: string;
  enabled: boolean;
}

export interface AgentPlugin {
  id: string;
  name: string;
  description: string;
  commandTemplate: string;
  enabled: boolean;
}

export interface SavedAgentMessage {
  role: "user" | "assistant";
  content: string;
  reasoning?: string;
  durationSec?: number;
  modelName?: string;
  tools?: {
    tool: string;
    summary: string;
    undoPath?: string;
    undoContent?: string;
    addedLines?: number;
    removedLines?: number;
  }[];
}

export interface AgentSession {
  id: string;
  title: string;
  updatedAt: string;
  messages: SavedAgentMessage[];
}

export interface HarnessState {
  sessions: AgentSession[];
  activeSessionId: string;
  skills: AgentSkill[];
  plugins: AgentPlugin[];
}

export interface FileEntry {
  name: string;
  path: string;
  is_dir: boolean;
  size_bytes: number;
}

export interface GitStatusSummary {
  available: boolean;
  branch: string | null;
  changed_files: string[];
}

export interface AppInfo {
  name: string;
  edition: string;
  version: string;
  tagline: string;
  license: string;
  platform: string;
  arch: string;
}
