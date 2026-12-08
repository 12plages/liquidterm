import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type {
  AiStreamEvent,
  AppConfig,
  AppInfo,
  ChatMessage,
  ChatResponse,
  DiscoveredModel,
  DnsLookupResult,
  FileEntry,
  GitStatusSummary,
  PingResult,
  ProcessInfo,
  ProviderConfig,
  RegisteredCommand,
  ShellProfile,
  SystemSnapshot,
  TerminalExitEvent,
  TerminalOutputEvent,
  TerminalSessionInfo,
} from "../types/ipc";

export const api = {
  getAppInfo: () => invoke<AppInfo>("get_app_info"),
  listShells: () => invoke<ShellProfile[]>("list_shells"),
  createTerminalSession: (
    shellId: string | null,
    workingDir: string | null,
    cols: number,
    rows: number,
  ) =>
    invoke<TerminalSessionInfo>("create_terminal_session", {
      shellId,
      workingDir,
      cols,
      rows,
    }),
  writeTerminalInput: (sessionId: string, data: string) =>
    invoke<void>("write_terminal_input", { sessionId, data }),
  resizeTerminal: (sessionId: string, cols: number, rows: number) =>
    invoke<void>("resize_terminal", { sessionId, cols, rows }),
  closeTerminalSession: (sessionId: string) =>
    invoke<void>("close_terminal_session", { sessionId }),
  searchCommands: (query: string) =>
    invoke<RegisteredCommand[]>("search_commands", { query }),
  getSystemSnapshot: () => invoke<SystemSnapshot>("get_system_snapshot"),
  getTopProcesses: (limit: number) =>
    invoke<ProcessInfo[]>("get_top_processes", { limit }),
  networkPing: (target: string) =>
    invoke<PingResult>("network_ping", { target }),
  networkDnsLookup: (host: string) =>
    invoke<DnsLookupResult>("network_dns_lookup", { host }),
  loadAppConfig: () => invoke<AppConfig>("load_app_config"),
  saveAppConfig: (config: AppConfig) =>
    invoke<void>("save_app_config", { config }),
  discoverAiModels: (provider: ProviderConfig, apiKey: string | null) =>
    invoke<DiscoveredModel[]>("discover_ai_models", { provider, apiKey }),
  aiChat: (
    provider: ProviderConfig,
    apiKey: string | null,
    model: string,
    messages: ChatMessage[],
  ) => invoke<ChatResponse>("ai_chat", { provider, apiKey, model, messages }),
  aiChatStream: (
    requestId: string,
    provider: ProviderConfig,
    apiKey: string | null,
    model: string,
    messages: ChatMessage[],
    reasoningEffort?: string | null,
    tools?: unknown[] | null,
  ) =>
    invoke<void>("ai_chat_stream", {
      requestId,
      provider,
      apiKey,
      model,
      messages,
      reasoningEffort: reasoningEffort ?? null,
      tools: tools ?? null,
    }),
  onAiStream: (cb: (ev: AiStreamEvent) => void): Promise<UnlistenFn> =>
    listen<AiStreamEvent>("ai:stream", (e) => cb(e.payload)),
  recordCommandHistory: (
    sessionId: string,
    command: string,
    workingDir: string,
    shellName: string,
  ) =>
    invoke<number>("record_command_history", {
      sessionId,
      command,
      workingDir,
      shellName,
    }),
  fsListDir: (path: string, includeHidden: boolean) =>
    invoke<FileEntry[]>("fs_list_dir", { path, includeHidden }),
  pickFolder: () => invoke<string | null>("pick_folder"),
  loadAiSettings: () => invoke<Record<string, unknown> | null>("load_ai_settings"),
  saveAiSettings: (settings: unknown) => invoke<void>("save_ai_settings", { settings }),
  loadHarnessState: () => invoke<Record<string, unknown> | null>("load_harness_state"),
  saveHarnessState: (state: unknown) => invoke<void>("save_harness_state", { state }),
  fsReadFile: (path: string) => invoke<string>("fs_read_file", { path }),
  fsWriteFile: (path: string, content: string) =>
    invoke<void>("fs_write_file", { path, content }),
  fsGrepSearch: (root: string, query: string) =>
    invoke<{ path: string; line: number; text: string }[]>("fs_grep_search", { root, query }),
  fsEditFile: (path: string, target: string, replacement: string) =>
    invoke<string>("fs_edit_file", { path, target, replacement }),
  fsFindByName: (root: string, pattern: string) =>
    invoke<string[]>("fs_find_by_name", { root, pattern }),
  gitDiffStat: (dir: string) => invoke<string>("git_diff_stat", { dir }),
  fetchUrl: (url: string) => invoke<string>("fetch_url", { url }),
  readProjectInstructions: (dir: string) =>
    invoke<string | null>("read_project_instructions", { dir }),
  loadAgentMemory: () => invoke<string[]>("load_agent_memory"),
  saveAgentMemory: (items: string[]) => invoke<void>("save_agent_memory", { items }),
  appendAuditEntry: (entry: Record<string, unknown>) =>
    invoke<void>("append_audit_entry", { entry }),
  loadAuditEntries: () => invoke<Record<string, unknown>[]>("load_audit_entries"),
  saveProtectedApiKey: (key: string) => invoke<void>("save_protected_api_key", { key }),
  loadProtectedApiKey: () => invoke<string | null>("load_protected_api_key"),
  mcpStdioCall: (command: string, args: string[], requestJson: string) =>
    invoke<string>("mcp_stdio_call", { command, args, requestJson }),
  runPowershellCapture: (command: string, workingDir: string) =>
    invoke<string>("run_powershell_capture", { command, workingDir }),
  gitStatus: (dir: string) => invoke<GitStatusSummary>("git_status", { dir }),
  onTerminalOutput: (
    cb: (ev: TerminalOutputEvent) => void,
  ): Promise<UnlistenFn> =>
    listen<TerminalOutputEvent>("terminal:output", (e) => cb(e.payload)),
  onTerminalExit: (cb: (ev: TerminalExitEvent) => void): Promise<UnlistenFn> =>
    listen<TerminalExitEvent>("terminal:exit", (e) => cb(e.payload)),
};
