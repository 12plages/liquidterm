import { useEffect, useState } from "react";
import {
  Activity,
  Bot,
  Command,
  FolderOpen,
  Network,
  Plus,
  Settings,
  X,
} from "lucide-react";
import { AuroraCanvas } from "../glass-engine/AuroraCanvas";
import { TerminalView } from "../terminal/TerminalView";
import { SmartCommandEditor } from "../editor/SmartCommandEditor";
import { LiquidWelcome } from "../animations/LiquidWelcome";
import { AgentSidebar } from "../agent-ui/AgentSidebar";
import { SettingsModal } from "../settings/SettingsModal";
import { t } from "../i18n/translations";
import { api } from "../services/tauri";
import type {
  AiSettings,
  AppConfig,
  FileEntry,
  GitStatusSummary,
  GraphicsPreset,
  HarnessState,
  PingResult,
  RegisteredCommand,
  ShellProfile,
  SystemSnapshot,
  TerminalSessionInfo,
} from "../types/ipc";

type SidePanel = "agent" | "files" | "dashboard" | "system" | "network" | "settings";

const DEFAULT_CONFIG: AppConfig = {
  language: "ru",
  permission_mode: "custom",
  default_shell_id: null,
  glass: {
    transparency: 37,
    blur_strength: 100,
    refraction_intensity: 100,
    glass_thickness: 100,
    specular_highlight: 100,
    aurora_intensity: 100,
    aurora_speed: 100,
    chromatic_aberration: 100,
    reduced_motion: false,
    preset: "obsidian_ultra",
  },
};

const AI_STORAGE_KEY = "liquidterm.ai_settings.v1";

const DEFAULT_AI_SETTINGS: AiSettings = {
  providerKind: "open_ai_compatible",
  baseUrl: "https://api.openai.com/v1",
  apiKey: "",
  selectedModel: "gpt-4o-mini",
  discoveredModels: [],
  workspaceDir: ".",
};

function loadSavedAiSettings(): AiSettings {
  try {
    const raw = localStorage.getItem(AI_STORAGE_KEY);
    if (!raw) return DEFAULT_AI_SETTINGS;
    return { ...DEFAULT_AI_SETTINGS, ...(JSON.parse(raw) as Partial<AiSettings>) };
  } catch {
    return DEFAULT_AI_SETTINGS;
  }
}

const DEFAULT_HARNESS: HarnessState = {
  activeSessionId: "sess-default",
  sessions: [
    {
      id: "sess-default",
      title: "Основная сессия",
      updatedAt: new Date().toISOString(),
      messages: [],
    },
  ],
  skills: [
    {
      id: "skill-rust-win",
      name: "Rust & Windows Expert",
      description: "Оптимальные решения для Rust, Tauri 2 и PowerShell",
      instructions: "Предлагай идиоматичный Rust-код и корректные команды Windows PowerShell.",
      enabled: true,
    },
    {
      id: "skill-reviewer",
      name: "Code Reviewer",
      description: "Проверка безопасности и качества кода",
      instructions: "Всегда проверяй граничные случаи, обработку ошибок и безопасность.",
      enabled: true,
    },
  ],
  plugins: [
    {
      id: "plugin-git-status",
      name: "git_status_short",
      description: "Быстрый статус Git репозитория",
      commandTemplate: "git status --short",
      enabled: true,
    },
  ],
};

export function App() {
  const [shells, setShells] = useState<ShellProfile[]>([]);
  const [sessions, setSessions] = useState<TerminalSessionInfo[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [agentSessionId, setAgentSessionId] = useState<string | null>(null);
  const [panel, setPanel] = useState<SidePanel>("agent");
  const [startWithoutAgent, setStartWithoutAgent] = useState<boolean>(
    () => localStorage.getItem("liquidterm.start_without_agent") === "true",
  );
  const [panelOpen, setPanelOpen] = useState<boolean>(
    () => localStorage.getItem("liquidterm.start_without_agent") !== "true",
  );
  const [panelWidth, setPanelWidth] = useState(460);
  const [agentFullscreen, setAgentFullscreen] = useState(false);
  const [config, setConfig] = useState<AppConfig>(DEFAULT_CONFIG);
  const [aiSettings, setAiSettings] = useState<AiSettings>(loadSavedAiSettings);
  const [harness, setHarness] = useState<HarnessState>(DEFAULT_HARNESS);
  const [sysSnap, setSysSnap] = useState<SystemSnapshot | null>(null);
  const [commands, setCommands] = useState<RegisteredCommand[]>([]);
  const [cmdQuery, setCmdQuery] = useState("");
  const [pingTarget, setPingTarget] = useState("1.1.1.1");
  const [pingResult, setPingResult] = useState<PingResult | null>(null);
  const [recentBlocks, setRecentBlocks] = useState<
    { id: string; command: string; shell: string; time: string }[]
  >([]);
  const [showWelcome, setShowWelcome] = useState(true);
  const [showSettings, setShowSettings] = useState(false);
  const [settingsTab, setSettingsTab] = useState<"ai" | "harness" | "appearance">("ai");
  const [browsePath, setBrowsePath] = useState(".");
  const [files, setFiles] = useState<FileEntry[]>([]);
  const [gitInfo, setGitInfo] = useState<GitStatusSummary | null>(null);

  useEffect(() => {
    void api.loadAppConfig().then(setConfig).catch(() => {});
    void api
      .loadAiSettings()
      .then(async (saved) => {
        const protectedKey = await api.loadProtectedApiKey().catch(() => null);
        if (saved || protectedKey) {
          setAiSettings((prev) => ({
            ...prev,
            ...((saved ?? {}) as Partial<AiSettings>),
            apiKey: protectedKey || (saved as Partial<AiSettings> | null)?.apiKey || prev.apiKey,
          }));
        }
      })
      .catch(() => {});
    void api
      .loadHarnessState()
      .then((saved) => {
        if (saved) {
          const parsed = saved as Partial<HarnessState>;
          setHarness((prev) => ({
            ...prev,
            ...parsed,
            sessions:
              parsed.sessions && parsed.sessions.length > 0
                ? parsed.sessions
                : prev.sessions,
          }));
        }
      })
      .catch(() => {});
    void api.listShells().then(setShells).catch(() => {});
    void api.searchCommands("").then(setCommands).catch(() => {});
    void api
      .createTerminalSession(null, null, 110, 30)
      .then((session) => {
        setSessions([session]);
        setActiveId(session.id);
      })
      .catch(() => {});

    const timer = setInterval(() => {
      void api.getSystemSnapshot().then(setSysSnap).catch(() => {});
    }, 2500);
    void api.getSystemSnapshot().then(setSysSnap).catch(() => {});
    return () => clearInterval(timer);
  }, []);

  const handleNewTab = async (shellId: string | null = null) => {
    const created = await api.createTerminalSession(shellId, null, 110, 30);
    setSessions((prev) => [...prev, created]);
    setActiveId(created.id);
  };

  const updateAiSettings = (next: AiSettings) => {
    setAiSettings(next);
    const sanitized = { ...next, apiKey: "" };
    try {
      localStorage.setItem(AI_STORAGE_KEY, JSON.stringify(sanitized));
    } catch {
      // ignore
    }
    void api.saveAiSettings(sanitized).catch(() => {});
    if (next.apiKey.trim()) {
      void api.saveProtectedApiKey(next.apiKey.trim()).catch(() => {});
    }
  };

  const updateHarness = (next: HarnessState) => {
    setHarness(next);
    void api.saveHarnessState(next).catch(() => {});
  };

  const handleRunAgentCommand = async (command: string, workingDir: string) => {
    // If agent is fullscreen, reveal the terminal side-by-side so the user sees the live command
    setAgentFullscreen(false);
    let targetId = agentSessionId;
    const exists = targetId && sessions.some((s) => s.id === targetId);
    if (!exists) {
      const created = await api.createTerminalSession(
        null,
        workingDir && workingDir !== "." ? workingDir : null,
        110,
        30,
      );
      const agentTab: TerminalSessionInfo = {
        ...created,
        title: "Agent Terminal",
      };
      setSessions((prev) => [...prev, agentTab]);
      setAgentSessionId(agentTab.id);
      targetId = agentTab.id;
      // Switch to Agent Terminal tab so user sees live execution without touching their own tab
      setActiveId(agentTab.id);
      await new Promise((r) => setTimeout(r, 350));
    }
    if (targetId) {
      await api.writeTerminalInput(targetId, `${command}\r\n`);
    }
  };

  const handleCloseTab = async (id: string) => {
    await api.closeTerminalSession(id);
    setSessions((prev) => {
      const next = prev.filter((s) => s.id !== id);
      if (activeId === id) {
        setActiveId(next[0]?.id ?? null);
      }
      return next;
    });
  };

  const handleInvokeRegisteredCommand = (c: RegisteredCommand) => {
    const target = c.panel_target ?? "";
    if (target.startsWith("settings")) {
      setShowSettings(true);
      return;
    }
    if (target.startsWith("agent")) {
      setPanel("agent");
      setPanelOpen(true);
      return;
    }
    if (target.startsWith("system")) {
      setPanel("system");
      setPanelOpen(true);
      return;
    }
    if (target.startsWith("network")) {
      setPanel("network");
      setPanelOpen(true);
      return;
    }
    if (target.startsWith("files")) {
      setPanel("files");
      setPanelOpen(true);
      void loadFiles(browsePath);
      return;
    }
    if (target === "about") {
      setShowSettings(true);
      return;
    }
    handleExecuteSmartCommand(c.name);
  };

  const handleSearchCommands = async (q: string) => {
    setCmdQuery(q);
    const list = await api.searchCommands(q);
    setCommands(list);
  };

  const handlePing = async () => {
    setPingResult(null);
    const res = await api.networkPing(pingTarget);
    setPingResult(res);
  };

  const handleExecuteSmartCommand = (command: string) => {
    const normalized = command.trim().replace(/^[/\:]/, "").replace(/^lt\s+/i, "").toLowerCase();
    const matched = commands.find((c) => c.name.toLowerCase() === normalized);
    if (matched) {
      if (matched.panel_target === "dashboard" || normalized === "dashboard" || normalized === "help") {
        setPanel("dashboard");
        setPanelOpen(true);
        setAgentFullscreen(false);
        return;
      }
      handleInvokeRegisteredCommand(matched);
      return;
    }

    if (!activeId) return;
    const activeSession = sessions.find((s) => s.id === activeId);
    void api.writeTerminalInput(activeId, `${command}\r\n`);
    if (activeSession) {
      void api
        .recordCommandHistory(
          activeSession.id,
          command,
          activeSession.working_dir,
          activeSession.shell.name,
        )
        .catch(() => {});
      setRecentBlocks((prev) => [
        {
          id: `${Date.now()}`,
          command,
          shell: activeSession.shell.name,
          time: new Date().toLocaleTimeString(),
        },
        ...prev.slice(0, 14),
      ]);
    }
  };

  const updateGlass = (patch: Partial<AppConfig["glass"]>) => {
    const next: AppConfig = {
      ...config,
      glass: { ...config.glass, ...patch },
    };
    setConfig(next);
    void api.saveAppConfig(next).catch(() => {});
  };

  const applyPreset = (preset: GraphicsPreset) => {
    const presets: Record<GraphicsPreset, Partial<AppConfig["glass"]>> = {
      obsidian_ultra: { aurora_intensity: 100, refraction_intensity: 100, chromatic_aberration: 100, aurora_speed: 100, reduced_motion: false, preset },
      balanced: { aurora_intensity: 75, refraction_intensity: 70, chromatic_aberration: 50, aurora_speed: 80, reduced_motion: false, preset },
      gaming_mode: { aurora_intensity: 20, refraction_intensity: 15, chromatic_aberration: 0, aurora_speed: 25, reduced_motion: true, preset },
      performance: { aurora_intensity: 40, refraction_intensity: 30, chromatic_aberration: 0, aurora_speed: 50, reduced_motion: false, preset },
      eco_mode: { aurora_intensity: 10, refraction_intensity: 0, chromatic_aberration: 0, aurora_speed: 0, reduced_motion: true, preset },
      adaptive_engine: { aurora_intensity: 85, refraction_intensity: 85, chromatic_aberration: 60, aurora_speed: 85, reduced_motion: false, preset },
    };
    updateGlass(presets[preset]);
  };

  const loadFiles = async (dir: string) => {
    setBrowsePath(dir);
    try {
      const list = await api.fsListDir(dir, false);
      setFiles(list);
      const git = await api.gitStatus(dir);
      setGitInfo(git);
    } catch {
      setFiles([]);
    }
  };

  return (
    <>
      <AuroraCanvas settings={config.glass} />
      {showWelcome && (
        <LiquidWelcome
          language={config.language}
          preset={config.glass.preset}
          onSelectLanguage={(lang) => {
            const next = { ...config, language: lang };
            setConfig(next);
            void api.saveAppConfig(next).catch(() => {});
          }}
          onSelectPreset={applyPreset}
          onFinish={() => setShowWelcome(false)}
        />
      )}
      {showSettings && (
        <SettingsModal
          config={config}
          aiSettings={aiSettings}
          harness={harness}
          shells={shells}
          initialTab={settingsTab}
          startWithoutAgent={startWithoutAgent}
          onChangeStartWithoutAgent={(val) => {
            setStartWithoutAgent(val);
            localStorage.setItem("liquidterm.start_without_agent", String(val));
          }}
          onClose={() => setShowSettings(false)}
          onChangeConfig={(next) => {
            setConfig(next);
            void api.saveAppConfig(next).catch(() => {});
          }}
          onChangeAiSettings={updateAiSettings}
          onChangeHarness={updateHarness}
          onApplyPreset={applyPreset}
          onOpenInstallerWizard={() => setShowWelcome(true)}
        />
      )}
      <div className="app-shell">
        <header className="titlebar" data-tauri-drag-region>
          <div className="brand-badge">
            <span className="brand-icon">&gt;_</span>
            <span style={{ fontSize: 13, fontWeight: 600, letterSpacing: "0.02em", color: "#fff" }}>
              LiquidTerm
            </span>
          </div>

          <div className="tabs-strip">
            {sessions.map((s) => (
              <div
                key={s.id}
                className={`tab-pill ${s.id === activeId ? "active" : ""}`}
                onClick={() => setActiveId(s.id)}
              >
                <span>{s.title}</span>
                <X
                  size={12}
                  style={{ opacity: 0.6 }}
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleCloseTab(s.id);
                  }}
                />
              </div>
            ))}
            <button
              className="liquid-btn"
              onClick={() => void handleNewTab(null)}
              title="Новая вкладка"
              style={{ padding: "5px 7px" }}
            >
              <Plus size={14} />
            </button>
          </div>
        </header>

        <main className="workspace-body">
          <nav className="activity-bar" aria-label="Навигация">
            <button
              className={`activity-btn ${panelOpen && panel === "agent" ? "active" : ""}`}
              onClick={() => {
                if (panelOpen && panel === "agent") {
                  setPanelOpen(false);
                } else {
                  setPanel("agent");
                  setPanelOpen(true);
                }
              }}
              title={t(config.language, "agent")}
            >
              <Bot size={18} />
            </button>
            <button
              className={`activity-btn ${panelOpen && panel === "files" ? "active" : ""}`}
              onClick={() => {
                setPanel("files");
                setPanelOpen(true);
                setAgentFullscreen(false);
                void loadFiles(browsePath);
              }}
              title={t(config.language, "files")}
            >
              <FolderOpen size={18} />
            </button>
            <button
              className={`activity-btn ${panelOpen && panel === "dashboard" ? "active" : ""}`}
              onClick={() => {
                setPanel("dashboard");
                setPanelOpen(true);
                setAgentFullscreen(false);
              }}
              title="Command Dashboard"
            >
              <Command size={18} />
            </button>
            <button
              className={`activity-btn ${panelOpen && panel === "system" ? "active" : ""}`}
              onClick={() => {
                setPanel("system");
                setPanelOpen(true);
                setAgentFullscreen(false);
              }}
              title="System Monitor"
            >
              <Activity size={18} />
            </button>
            <button
              className={`activity-btn ${panelOpen && panel === "network" ? "active" : ""}`}
              onClick={() => {
                setPanel("network");
                setPanelOpen(true);
                setAgentFullscreen(false);
              }}
              title="Network Diagnostics"
            >
              <Network size={18} />
            </button>
            <div style={{ marginTop: "auto" }}>
              <button
                className={`activity-btn ${showSettings ? "active" : ""}`}
                onClick={() => setShowSettings(true)}
                title="Настройки LiquidTerm"
              >
                <Settings size={18} />
              </button>
            </div>
          </nav>

          <section
            className="terminal-stage glass-panel"
            style={{ display: agentFullscreen && panelOpen && panel === "agent" ? "none" : "flex" }}
          >
            <div style={{ flex: 1, minHeight: 0, position: "relative" }}>
              {sessions.map((s) => (
                <TerminalView key={s.id} sessionId={s.id} active={s.id === activeId} />
              ))}
            </div>
            {recentBlocks.length > 0 && (
              <div
                style={{
                  display: "flex",
                  gap: 6,
                  padding: "4px 10px",
                  overflowX: "auto",
                  borderTop: "1px solid var(--glass-border)",
                  background: "rgba(16,16,21,0.45)",
                }}
              >
                {recentBlocks.slice(0, 5).map((b) => (
                  <button
                    key={b.id}
                    className="liquid-btn"
                    style={{ fontSize: 11, whiteSpace: "nowrap" }}
                    onClick={() => handleExecuteSmartCommand(b.command)}
                    title={`${b.shell} • ${b.time} — клик для повтора`}
                  >
                    <span>{b.command}</span>
                  </button>
                ))}
              </div>
            )}
            <SmartCommandEditor
              suggestions={[
                ...commands.map((c) => `/${c.name}`),
                ...recentBlocks.map((b) => b.command),
              ]}
              onExecute={handleExecuteSmartCommand}
              onAskAi={() => {
                setPanel("agent");
                setPanelOpen(true);
              }}
            />
          </section>

          {panelOpen && !agentFullscreen && (
            <div
              className="resize-handle"
              title="Потяните, чтобы изменить ширину панели"
              onMouseDown={(e) => {
                e.preventDefault();
                const startX = e.clientX;
                const startW = panelWidth;
                const onMove = (ev: MouseEvent) => {
                  const delta = startX - ev.clientX;
                  const next = Math.max(320, Math.min(window.innerWidth - 260, startW + delta));
                  setPanelWidth(next);
                };
                const onUp = () => {
                  window.removeEventListener("mousemove", onMove);
                  window.removeEventListener("mouseup", onUp);
                };
                window.addEventListener("mousemove", onMove);
                window.addEventListener("mouseup", onUp);
              }}
            />
          )}

          {panelOpen && (
          <aside
            className="right-panel glass-panel"
            key={panel}
            style={{
              width: agentFullscreen && panel === "agent" ? "100%" : panelWidth,
              flex: agentFullscreen && panel === "agent" ? 1 : undefined,
            }}
          >
            {panel === "agent" && (
              <AgentSidebar
                aiSettings={aiSettings}
                harness={harness}
                isFullscreen={agentFullscreen}
                onToggleFullscreen={() => setAgentFullscreen((v) => !v)}
                onClosePanel={() => {
                  setPanelOpen(false);
                  setAgentFullscreen(false);
                }}
                onChangeAiSettings={updateAiSettings}
                onChangeHarness={updateHarness}
                onOpenSettings={() => {
                  setSettingsTab("ai");
                  setShowSettings(true);
                }}
                onOpenHarnessSettings={() => {
                  setSettingsTab("harness");
                  setShowSettings(true);
                }}
                onRunAgentCommand={handleRunAgentCommand}
              />
            )}

            {panel === "files" && (
              <>
                <h3 style={{ fontSize: 13 }}>FILE EXPLORER & GIT</h3>
                <div style={{ display: "flex", gap: 6 }}>
                  <input
                    className="liquid-input"
                    value={browsePath}
                    onChange={(e) => setBrowsePath(e.target.value)}
                  />
                  <button className="liquid-btn" onClick={() => void loadFiles(browsePath)}>
                    Go
                  </button>
                </div>
                {gitInfo && (
                  <div style={{ fontSize: 11, color: "var(--secondary-text)" }}>
                    Git: {gitInfo.available ? gitInfo.branch ?? "no repo" : "git not found"}{" "}
                    {gitInfo.changed_files.length > 0 ? `(${gitInfo.changed_files.length} mod)` : ""}
                  </div>
                )}
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  {files.map((f) => (
                    <button
                      key={f.path}
                      className="liquid-btn"
                      style={{ justifyContent: "space-between", fontSize: 12 }}
                      onClick={() => {
                        if (f.is_dir) void loadFiles(f.path);
                      }}
                    >
                      <span>{f.is_dir ? `[DIR] ${f.name}` : f.name}</span>
                      <span style={{ fontSize: 10, color: "var(--muted-silver)" }}>
                        {f.is_dir ? "dir" : `${f.size_bytes} B`}
                      </span>
                    </button>
                  ))}
                </div>
              </>
            )}

            {panel === "dashboard" && (
              <>
                <h3 style={{ fontSize: 13.5, fontWeight: 600 }}>COMMAND DASHBOARD</h3>
                <input
                  className="liquid-input"
                  value={cmdQuery}
                  onChange={(e) => void handleSearchCommands(e.target.value)}
                  placeholder="Поиск команд LiquidTerm..."
                />
                <div className="panel-scroll" style={{ gap: 6 }}>
                  {commands.map((c) => (
                    <button
                      key={c.id}
                      className="liquid-btn"
                      onClick={() => handleInvokeRegisteredCommand(c)}
                      style={{
                        flexDirection: "column",
                        alignItems: "flex-start",
                        padding: "9px 12px",
                        borderRadius: 10,
                        background: "rgba(255,255,255,0.03)",
                        border: "1px solid var(--glass-border)",
                        textAlign: "left",
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", width: "100%" }}>
                        <span style={{ fontSize: 12.5, fontWeight: 600, color: "#fff" }}>{c.name}</span>
                        <span style={{ fontSize: 10.5, color: "var(--muted-silver)" }}>{c.category}</span>
                      </div>
                      <div style={{ fontSize: 11.5, color: "var(--secondary-text)" }}>
                        {c.description}
                      </div>
                    </button>
                  ))}
                </div>
              </>
            )}

            {panel === "system" && (
              <>
                <h3 style={{ fontSize: 13 }}>SYSTEM MONITOR</h3>
                {sysSnap ? (
                  <div style={{ fontSize: 12, display: "flex", flexDirection: "column", gap: 6 }}>
                    <div>Хост: {sysSnap.host_name} ({sysSnap.os_name})</div>
                    <div>CPU: {sysSnap.cpu_usage_percent.toFixed(1)}% ({sysSnap.cpu_cores} ядер)</div>
                    <div>
                      RAM: {(sysSnap.memory_used_bytes / 1024 ** 3).toFixed(2)} /{" "}
                      {(sysSnap.memory_total_bytes / 1024 ** 3).toFixed(2)} ГБ
                    </div>
                    <div>Процессы: {sysSnap.process_count}</div>
                  </div>
                ) : (
                  <div style={{ fontSize: 12, color: "var(--secondary-text)" }}>Загрузка...</div>
                )}
                <h4 style={{ fontSize: 12, marginTop: 8 }}>Обнаруженные оболочки</h4>
                {shells.map((sh) => (
                  <button
                    key={sh.id}
                    className="liquid-btn"
                    disabled={!sh.available}
                    onClick={() => void handleNewTab(sh.id)}
                    style={{ justifyContent: "space-between", opacity: sh.available ? 1 : 0.45 }}
                  >
                    <span>{sh.name}</span>
                    <span>{sh.available ? "Открыть" : "Не найдено"}</span>
                  </button>
                ))}
              </>
            )}

            {panel === "network" && (
              <>
                <h3 style={{ fontSize: 13 }}>NETWORK DIAGNOSTICS</h3>
                <input
                  className="liquid-input"
                  value={pingTarget}
                  onChange={(e) => setPingTarget(e.target.value)}
                />
                <button className="liquid-btn" onClick={() => void handlePing()}>
                  Ping
                </button>
                {pingResult && (
                  <div style={{ fontSize: 12 }}>
                    <div>Статус: {pingResult.reachable ? "Доступен" : "Недоступен"}</div>
                    <div>
                      Задержка:{" "}
                      {pingResult.latency_ms !== null ? `${pingResult.latency_ms} мс` : "н/д"}
                    </div>
                  </div>
                )}
              </>
            )}

            {panel === "settings" && (
              <>
                <h3 style={{ fontSize: 13 }}>LIQUID GLASS & PERFORMANCE</h3>
                <label style={{ fontSize: 12 }}>
                  {t(config.language, "language")}
                  <select
                    className="liquid-input"
                    value={config.language}
                    onChange={(e) => {
                      const next = { ...config, language: e.target.value };
                      setConfig(next);
                      void api.saveAppConfig(next).catch(() => {});
                    }}
                  >
                    <option value="ru">Русский</option>
                    <option value="en">English</option>
                  </select>
                </label>
                <label style={{ fontSize: 12 }}>
                  {t(config.language, "performancePreset")}
                  <select
                    className="liquid-input"
                    value={config.glass.preset}
                    onChange={(e) => applyPreset(e.target.value as GraphicsPreset)}
                  >
                    <option value="obsidian_ultra">Obsidian Ultra (Default)</option>
                    <option value="balanced">Balanced</option>
                    <option value="gaming_mode">Gaming Mode</option>
                    <option value="performance">Performance</option>
                    <option value="eco_mode">Eco Mode</option>
                    <option value="adaptive_engine">Adaptive Engine</option>
                  </select>
                </label>
                <label style={{ fontSize: 12 }}>
                  Aurora Intensity ({config.glass.aurora_intensity}%)
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={config.glass.aurora_intensity}
                    onChange={(e) => updateGlass({ aurora_intensity: Number(e.target.value) })}
                    style={{ width: "100%" }}
                  />
                </label>
                <label style={{ fontSize: 12 }}>
                  Refraction ({config.glass.refraction_intensity}%)
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={config.glass.refraction_intensity}
                    onChange={(e) => updateGlass({ refraction_intensity: Number(e.target.value) })}
                    style={{ width: "100%" }}
                  />
                </label>
                <label style={{ fontSize: 12 }}>
                  Chromatic Aberration ({config.glass.chromatic_aberration}%)
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={config.glass.chromatic_aberration}
                    onChange={(e) => updateGlass({ chromatic_aberration: Number(e.target.value) })}
                    style={{ width: "100%" }}
                  />
                </label>
              </>
            )}
          </aside>
          )}
        </main>

        <footer className="statusbar">
          <div style={{ display: "flex", gap: 14 }}>
            <span>
              CPU: {sysSnap ? `${sysSnap.cpu_usage_percent.toFixed(0)}%` : "--"}
            </span>
            <span>
              RAM:{" "}
              {sysSnap
                ? `${(sysSnap.memory_used_bytes / 1024 ** 3).toFixed(1)} GB`
                : "--"}
            </span>
            <span>Preset: {config.glass.preset}</span>
          </div>
          <div style={{ display: "flex", gap: 14 }}>
            <span>Security: {config.permission_mode}</span>
            <span>LiquidTerm by busyamessenger</span>
          </div>
        </footer>
      </div>
    </>
  );
}
