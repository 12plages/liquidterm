import { useState } from "react";
import {
  Bot,
  Cpu,
  Eye,
  EyeOff,
  FolderOpen,
  Globe,
  Info,
  Palette,
  Plus,
  Puzzle,
  RefreshCw,
  Shield,
  Sparkles,
  Terminal,
  Trash2,
  X,
} from "lucide-react";
import { api } from "../services/tauri";
import type {
  AiSettings,
  AppConfig,
  GraphicsPreset,
  HarnessState,
  PermissionMode,
  ProviderConfig,
  ShellProfile,
} from "../types/ipc";

type SettingsTab =
  | "ai"
  | "harness"
  | "appearance"
  | "performance"
  | "terminal"
  | "security"
  | "language"
  | "about";

interface SettingsModalProps {
  config: AppConfig;
  aiSettings: AiSettings;
  harness: HarnessState;
  shells: ShellProfile[];
  initialTab?: SettingsTab;
  startWithoutAgent?: boolean;
  onChangeStartWithoutAgent?: (val: boolean) => void;
  onClose: () => void;
  onChangeConfig: (next: AppConfig) => void;
  onChangeAiSettings: (next: AiSettings) => void;
  onChangeHarness: (next: HarnessState) => void;
  onApplyPreset: (preset: GraphicsPreset) => void;
  onOpenInstallerWizard: () => void;
}

export function SettingsModal({
  config,
  aiSettings,
  harness,
  shells,
  initialTab = "ai",
  startWithoutAgent = false,
  onChangeStartWithoutAgent,
  onClose,
  onChangeConfig,
  onChangeAiSettings,
  onChangeHarness,
  onApplyPreset,
  onOpenInstallerWizard,
}: SettingsModalProps) {
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const [showKey, setShowKey] = useState(false);
  const [discovering, setDiscovering] = useState(false);
  const [discoverErr, setDiscoverErr] = useState<string | null>(null);
  const [newSkillName, setNewSkillName] = useState("");
  const [newSkillInstr, setNewSkillInstr] = useState("");
  const [newPluginName, setNewPluginName] = useState("");
  const [newPluginCmd, setNewPluginCmd] = useState("");
  const [auditEntries, setAuditEntries] = useState<Record<string, unknown>[]>([]);

  const updateGlass = (patch: Partial<AppConfig["glass"]>) => {
    onChangeConfig({
      ...config,
      glass: { ...config.glass, ...patch },
    });
  };

  const handleDiscover = async () => {
    setDiscovering(true);
    setDiscoverErr(null);
    try {
      const list = await api.discoverAiModels(
        {
          id: `provider-${aiSettings.providerKind}`,
          name: aiSettings.providerKind,
          kind: aiSettings.providerKind,
          base_url: aiSettings.baseUrl.trim(),
          enabled: true,
          is_local: aiSettings.providerKind === "ollama",
          timeout_secs: 20,
        },
        aiSettings.apiKey.trim() ? aiSettings.apiKey.trim() : null,
      );
      onChangeAiSettings({
        ...aiSettings,
        discoveredModels: list,
        selectedModel: list[0]?.id ?? aiSettings.selectedModel,
      });
    } catch (e) {
      setDiscoverErr(String(e));
    } finally {
      setDiscovering(false);
    }
  };

  const navItems: { id: SettingsTab; label: string; icon: React.ReactNode }[] = [
    { id: "ai", label: "AI Провайдер и API", icon: <Bot size={15} /> },
    { id: "harness", label: "Скиллы и Плагины", icon: <Puzzle size={15} /> },
    { id: "appearance", label: "Liquid Glass & Тема", icon: <Palette size={15} /> },
    { id: "performance", label: "Производительность", icon: <Cpu size={15} /> },
    { id: "terminal", label: "Терминал и оболочки", icon: <Terminal size={15} /> },
    { id: "security", label: "Obsidian Security", icon: <Shield size={15} /> },
    { id: "language", label: "Язык и интерфейс", icon: <Globe size={15} /> },
    { id: "about", label: "О LiquidTerm", icon: <Info size={15} /> },
  ];

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 60,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "rgba(5, 5, 9, 0.72)",
        backdropFilter: "blur(18px)",
        animation: "slideFadeUp 0.22s cubic-bezier(0.22, 1, 0.36, 1)",
      }}
      onClick={onClose}
    >
      <div
        className="glass-panel"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "min(860px, 92vw)",
          height: "min(600px, 86vh)",
          borderRadius: 20,
          display: "flex",
          overflow: "hidden",
        }}
      >
        <aside
          style={{
            width: 230,
            padding: 16,
            borderRight: "1px solid var(--glass-border)",
            background: "rgba(12, 12, 18, 0.72)",
            display: "flex",
            flexDirection: "column",
            gap: 6,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              padding: "6px 8px 14px",
              fontWeight: 600,
              fontSize: 14,
              color: "var(--bright-silver)",
            }}
          >
            <Sparkles size={15} color="#4c8dff" />
            <span>Настройки</span>
          </div>
          {navItems.map((item) => (
            <button
              key={item.id}
              className={`liquid-btn ${tab === item.id ? "active-nav" : ""}`}
              onClick={() => setTab(item.id)}
              style={{ justifyContent: "flex-start", padding: "9px 12px" }}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
          <div style={{ marginTop: "auto" }}>
            <button
              className="liquid-btn"
              onClick={() => {
                onClose();
                onOpenInstallerWizard();
              }}
              style={{ width: "100%", justifyContent: "center" }}
            >
              Мастер установки
            </button>
          </div>
        </aside>

        <section
          style={{
            flex: 1,
            padding: 24,
            display: "flex",
            flexDirection: "column",
            gap: 16,
            overflowY: "auto",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h2 style={{ fontSize: 18, fontWeight: 600, color: "#fff" }}>
              {navItems.find((n) => n.id === tab)?.label}
            </h2>
            <button className="liquid-btn" onClick={onClose} title="Закрыть">
              <X size={15} />
            </button>
          </div>

          {tab === "ai" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <label style={{ fontSize: 12.5, color: "var(--secondary-text)" }}>
                Тип API провайдера
                <select
                  className="liquid-input"
                  style={{ marginTop: 6 }}
                  value={aiSettings.providerKind}
                  onChange={(e) => {
                    const kind = e.target.value as ProviderConfig["kind"];
                    const defaultUrls: Record<ProviderConfig["kind"], string> = {
                      open_ai_compatible: "https://api.openai.com/v1",
                      anthropic: "https://api.anthropic.com/v1",
                      open_router: "https://openrouter.ai/api/v1",
                      ollama: "http://localhost:11434",
                    };
                    onChangeAiSettings({
                      ...aiSettings,
                      providerKind: kind,
                      baseUrl: defaultUrls[kind],
                    });
                  }}
                >
                  <option value="open_ai_compatible">OpenAI Compatible API (/v1/chat/completions)</option>
                  <option value="anthropic">Anthropic API (/v1/messages)</option>
                  <option value="open_router">OpenRouter API</option>
                  <option value="ollama">Ollama Local (/api/chat)</option>
                </select>
              </label>

              <label style={{ fontSize: 12.5, color: "var(--secondary-text)" }}>
                Base URL (ссылка API)
                <input
                  className="liquid-input"
                  style={{ marginTop: 6 }}
                  value={aiSettings.baseUrl}
                  onChange={(e) =>
                    onChangeAiSettings({ ...aiSettings, baseUrl: e.target.value })
                  }
                  placeholder="https://api.openai.com/v1"
                />
              </label>

              <label style={{ fontSize: 12.5, color: "var(--secondary-text)" }}>
                API Key (сохраняется автоматически)
                <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
                  <input
                    className="liquid-input"
                    type={showKey ? "text" : "password"}
                    value={aiSettings.apiKey}
                    onChange={(e) =>
                      onChangeAiSettings({ ...aiSettings, apiKey: e.target.value })
                    }
                    placeholder="sk-... / sk-ant-..."
                  />
                  <button className="liquid-btn" onClick={() => setShowKey((v) => !v)}>
                    {showKey ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
              </label>

              <label style={{ fontSize: 12.5, color: "var(--secondary-text)" }}>
                Модель по умолчанию (или нажмите «Найти модели»)
                <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
                  <input
                    className="liquid-input"
                    value={aiSettings.selectedModel}
                    onChange={(e) =>
                      onChangeAiSettings({ ...aiSettings, selectedModel: e.target.value })
                    }
                    placeholder="gpt-4o-mini / claude-3-5-sonnet-latest"
                  />
                  <button
                    className="liquid-btn active-nav"
                    disabled={discovering}
                    onClick={() => void handleDiscover()}
                  >
                    <RefreshCw size={13} />
                    <span>{discovering ? "..." : "Найти"}</span>
                  </button>
                </div>
              </label>

              {discoverErr && (
                <div style={{ fontSize: 12, color: "#ffb4b4" }}>{discoverErr}</div>
              )}

              <label style={{ fontSize: 12.5, color: "var(--secondary-text)" }}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <FolderOpen size={13} /> Рабочая папка агента (Workspace)
                </span>
                <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
                  <input
                    className="liquid-input"
                    value={aiSettings.workspaceDir}
                    onChange={(e) =>
                      onChangeAiSettings({ ...aiSettings, workspaceDir: e.target.value })
                    }
                    placeholder="D:\project"
                  />
                  <button
                    className="liquid-btn active-nav"
                    onClick={async () => {
                      const picked = await api.pickFolder().catch(() => null);
                      if (picked) {
                        onChangeAiSettings({ ...aiSettings, workspaceDir: picked });
                      }
                    }}
                  >
                    <FolderOpen size={13} />
                    <span>Обзор...</span>
                  </button>
                </div>
              </label>
            </div>
          )}

          {tab === "harness" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <div style={{ fontSize: 13.5, fontWeight: 600, color: "#fff" }}>
                  Скиллы агента (Skills)
                </div>
                {harness.skills.map((sk) => (
                  <div
                    key={sk.id}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 10,
                      padding: "8px 12px",
                      borderRadius: 10,
                      background: "rgba(255,255,255,0.03)",
                      border: "1px solid var(--glass-border)",
                    }}
                  >
                    <label style={{ display: "flex", alignItems: "center", gap: 8, flex: 1 }}>
                      <input
                        type="checkbox"
                        checked={sk.enabled}
                        onChange={(e) =>
                          onChangeHarness({
                            ...harness,
                            skills: harness.skills.map((s) =>
                              s.id === sk.id ? { ...s, enabled: e.target.checked } : s,
                            ),
                          })
                        }
                      />
                      <div>
                        <div style={{ fontWeight: 600, fontSize: 13 }}>{sk.name}</div>
                        <div style={{ fontSize: 11.5, color: "var(--secondary-text)" }}>
                          {sk.instructions}
                        </div>
                      </div>
                    </label>
                    <button
                      className="liquid-btn"
                      onClick={() =>
                        onChangeHarness({
                          ...harness,
                          skills: harness.skills.filter((s) => s.id !== sk.id),
                        })
                      }
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
                <div style={{ display: "flex", gap: 6 }}>
                  <input
                    className="liquid-input"
                    value={newSkillName}
                    onChange={(e) => setNewSkillName(e.target.value)}
                    placeholder="Название скилла (например, Python Pro)"
                    style={{ maxWidth: 180 }}
                  />
                  <input
                    className="liquid-input"
                    value={newSkillInstr}
                    onChange={(e) => setNewSkillInstr(e.target.value)}
                    placeholder="Инструкция для агента..."
                  />
                  <button
                    className="liquid-btn active-nav"
                    onClick={() => {
                      if (!newSkillName.trim() || !newSkillInstr.trim()) return;
                      onChangeHarness({
                        ...harness,
                        skills: [
                          ...harness.skills,
                          {
                            id: `skill-${Date.now()}`,
                            name: newSkillName.trim(),
                            description: newSkillName.trim(),
                            instructions: newSkillInstr.trim(),
                            enabled: true,
                          },
                        ],
                      });
                      setNewSkillName("");
                      setNewSkillInstr("");
                    }}
                  >
                    <Plus size={14} />
                  </button>
                </div>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <div style={{ fontSize: 13.5, fontWeight: 600, color: "#fff" }}>
                  Плагины / Инструменты (Harness Plugins)
                </div>
                {harness.plugins.map((pl) => (
                  <div
                    key={pl.id}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 10,
                      padding: "8px 12px",
                      borderRadius: 10,
                      background: "rgba(255,255,255,0.03)",
                      border: "1px solid var(--glass-border)",
                    }}
                  >
                    <label style={{ display: "flex", alignItems: "center", gap: 8, flex: 1 }}>
                      <input
                        type="checkbox"
                        checked={pl.enabled}
                        onChange={(e) =>
                          onChangeHarness({
                            ...harness,
                            plugins: harness.plugins.map((p) =>
                              p.id === pl.id ? { ...p, enabled: e.target.checked } : p,
                            ),
                          })
                        }
                      />
                      <div>
                        <div style={{ fontWeight: 600, fontSize: 13 }}>{pl.name}</div>
                        <div style={{ fontSize: 11.5, color: "var(--secondary-text)", fontFamily: "var(--font-mono)" }}>
                          {pl.commandTemplate}
                        </div>
                      </div>
                    </label>
                    <button
                      className="liquid-btn"
                      onClick={() =>
                        onChangeHarness({
                          ...harness,
                          plugins: harness.plugins.filter((p) => p.id !== pl.id),
                        })
                      }
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
                <div style={{ display: "flex", gap: 6 }}>
                  <input
                    className="liquid-input"
                    value={newPluginName}
                    onChange={(e) => setNewPluginName(e.target.value)}
                    placeholder="Имя плагина (например, git_log)"
                    style={{ maxWidth: 180 }}
                  />
                  <input
                    className="liquid-input"
                    value={newPluginCmd}
                    onChange={(e) => setNewPluginCmd(e.target.value)}
                    placeholder="Команда PowerShell (например, git log -n 5)"
                  />
                  <button
                    className="liquid-btn active-nav"
                    onClick={() => {
                      if (!newPluginName.trim() || !newPluginCmd.trim()) return;
                      onChangeHarness({
                        ...harness,
                        plugins: [
                          ...harness.plugins,
                          {
                            id: `plugin-${Date.now()}`,
                            name: newPluginName.trim(),
                            description: newPluginName.trim(),
                            commandTemplate: newPluginCmd.trim(),
                            enabled: true,
                          },
                        ],
                      });
                      setNewPluginName("");
                      setNewPluginCmd("");
                    }}
                  >
                    <Plus size={14} />
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === "appearance" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <label style={{ fontSize: 13 }}>
                Интенсивность Aurora Flow ({config.glass.aurora_intensity}%)
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={config.glass.aurora_intensity}
                  onChange={(e) => updateGlass({ aurora_intensity: Number(e.target.value) })}
                  style={{ width: "100%", marginTop: 6 }}
                />
              </label>
              <label style={{ fontSize: 13 }}>
                Скорость Aurora ({config.glass.aurora_speed}%)
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={config.glass.aurora_speed}
                  onChange={(e) => updateGlass({ aurora_speed: Number(e.target.value) })}
                  style={{ width: "100%", marginTop: 6 }}
                />
              </label>
              <label style={{ fontSize: 13 }}>
                Оптическая рефракция ({config.glass.refraction_intensity}%)
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={config.glass.refraction_intensity}
                  onChange={(e) => updateGlass({ refraction_intensity: Number(e.target.value) })}
                  style={{ width: "100%", marginTop: 6 }}
                />
              </label>
              <label style={{ fontSize: 13 }}>
                Хроматическая аберрация ({config.glass.chromatic_aberration}%)
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={config.glass.chromatic_aberration}
                  onChange={(e) => updateGlass({ chromatic_aberration: Number(e.target.value) })}
                  style={{ width: "100%", marginTop: 6 }}
                />
              </label>
              <label style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13 }}>
                <input
                  type="checkbox"
                  checked={config.glass.reduced_motion}
                  onChange={(e) => updateGlass({ reduced_motion: e.target.checked })}
                />
                Уменьшенное движение (Reduced Motion)
              </label>
            </div>
          )}

          {tab === "performance" && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              {(
                [
                  ["obsidian_ultra", "Obsidian Ultra", "Максимум Liquid Glass, WebGL 2 и анимаций"],
                  ["balanced", "Balanced", "Оптимальный баланс графики и ресурсов"],
                  ["gaming_mode", "Gaming Mode", "Минимум нагрузки во время игр"],
                  ["performance", "Performance", "Приоритет скорости ввода в терминале"],
                  ["eco_mode", "Eco Mode", "Минимальное энергопотребление"],
                  ["adaptive_engine", "Adaptive Engine", "Автоадаптация под загрузку системы"],
                ] as [GraphicsPreset, string, string][]
              ).map(([id, title, desc]) => (
                <button
                  key={id}
                  className={`liquid-btn ${config.glass.preset === id ? "active-nav" : ""}`}
                  onClick={() => onApplyPreset(id)}
                  style={{
                    flexDirection: "column",
                    alignItems: "flex-start",
                    padding: 14,
                    textAlign: "left",
                  }}
                >
                  <div style={{ fontWeight: 600, fontSize: 13.5 }}>{title}</div>
                  <div style={{ fontSize: 11.5, color: "var(--secondary-text)" }}>{desc}</div>
                </button>
              ))}
            </div>
          )}

          {tab === "terminal" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ fontSize: 13, color: "var(--secondary-text)" }}>
                Обнаруженные оболочки Windows (ConPTY):
              </div>
              {shells.map((s) => (
                <div
                  key={s.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "10px 12px",
                    borderRadius: 10,
                    background: "rgba(16,16,24,0.7)",
                    border: "1px solid var(--glass-border)",
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600 }}>{s.name}</div>
                    <div style={{ fontSize: 11.5, color: "var(--muted-silver)" }}>{s.executable}</div>
                  </div>
                  <span style={{ fontSize: 12, color: s.available ? "#7be3a8" : "#e08b8b" }}>
                    {s.available ? "Доступна" : "Не найдена"}
                  </span>
                </div>
              ))}
            </div>
          )}

          {tab === "security" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div style={{ fontSize: 13, color: "var(--secondary-text)" }}>
                Режим прав Obsidian Security Engine (все операции проверяются в Rust):
              </div>
              <select
                className="liquid-input"
                value={config.permission_mode}
                onChange={(e) =>
                  onChangeConfig({
                    ...config,
                    permission_mode: e.target.value as PermissionMode,
                  })
                }
              >
                <option value="custom">Custom (по умолчанию — запрос подтверждения)</option>
                <option value="read_only">Read Only (только чтение)</option>
                <option value="ask">Ask (спрашивать перед каждым действием)</option>
                <option value="smart">Smart (безопасное чтение + подтверждение записи)</option>
                <option value="workspace">Workspace (в пределах рабочей папки)</option>
                <option value="full_access">Full Access (расширенный доступ)</option>
              </select>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 8 }}>
                <span style={{ fontSize: 13, fontWeight: 600 }}>Журнал аудита агента (Audit Log)</span>
                <button
                  className="liquid-btn"
                  onClick={() => void api.loadAuditEntries().then(setAuditEntries).catch(() => {})}
                >
                  <RefreshCw size={12} /> Обновить
                </button>
              </div>
              <div
                style={{
                  maxHeight: 200,
                  overflowY: "auto",
                  display: "flex",
                  flexDirection: "column",
                  gap: 6,
                }}
              >
                {auditEntries.length === 0 ? (
                  <div style={{ fontSize: 12, color: "var(--muted-silver)" }}>
                    Нажмите «Обновить», чтобы загрузить журнал действий агента.
                  </div>
                ) : (
                  auditEntries.slice(-25).reverse().map((ev, i) => (
                    <div
                      key={i}
                      style={{
                        padding: "6px 10px",
                        borderRadius: 8,
                        background: "rgba(255,255,255,0.03)",
                        border: "1px solid var(--glass-border)",
                        fontFamily: "var(--font-mono)",
                        fontSize: 11,
                        color: "var(--secondary-text)",
                      }}
                    >
                      {JSON.stringify(ev)}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === "language" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <label style={{ fontSize: 13 }}>
                Язык интерфейса
                <select
                  className="liquid-input"
                  style={{ marginTop: 8 }}
                  value={config.language}
                  onChange={(e) => onChangeConfig({ ...config, language: e.target.value })}
                >
                  <option value="ru">Русский</option>
                  <option value="en">English</option>
                </select>
              </label>

              <label style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13 }}>
                <input
                  type="checkbox"
                  checked={startWithoutAgent}
                  onChange={(e) => onChangeStartWithoutAgent?.(e.target.checked)}
                />
                Запускать LiquidTerm без открытой панели агента
              </label>
            </div>
          )}

          {tab === "about" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 10, fontSize: 13.5 }}>
              <div style={{ fontSize: 18, fontWeight: 700 }}>LiquidTerm — Obsidian Edition</div>
              <div style={{ color: "#ffffff", fontWeight: 600 }}>Проект от busyamessenger</div>
              <div style={{ color: "var(--secondary-text)" }}>
                Версия 0.1.0 • Apache License 2.0 • Rust + Tauri 2 + React + TypeScript + ConPTY + WebGL 2
              </div>
              <div style={{ color: "var(--muted-silver)" }}>
                Rust at the core. Intelligence in the workspace. Liquid Glass everywhere.
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
