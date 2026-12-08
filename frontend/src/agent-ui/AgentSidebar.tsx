import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  ChevronDown,
  Copy,
  FolderOpen,
  Maximize2,
  Minimize2,
  Paperclip,
  Play,
  Plus,
  Puzzle,
  RotateCcw,
  Settings,
  ShieldAlert,
  Sparkles,
  Square,
  Terminal,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { api } from "../services/tauri";
import type {
  AgentPlugin,
  AgentSkill,
  AiSettings,
  ChatMessage,
  HarnessState,
  NativeToolCall,
  ProviderConfig,
  SavedAgentMessage,
} from "../types/ipc";

const NATIVE_TOOL_DEFINITIONS = [
  {
    type: "function",
    function: {
      name: "list_dir",
      description: "List files and folders in a directory",
      parameters: {
        type: "object",
        properties: { path: { type: "string", description: "Directory path or ." } },
        required: ["path"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "read_file",
      description: "Read a text file",
      parameters: {
        type: "object",
        properties: { path: { type: "string", description: "File path" } },
        required: ["path"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "write_file",
      description: "Write or create a text file",
      parameters: {
        type: "object",
        properties: {
          path: { type: "string" },
          content: { type: "string" },
        },
        required: ["path", "content"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "edit_file",
      description: "Replace a specific substring in a file",
      parameters: {
        type: "object",
        properties: {
          path: { type: "string" },
          target: { type: "string" },
          replacement: { type: "string" },
        },
        required: ["path", "target", "replacement"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "find_by_name",
      description: "Find files matching a name pattern",
      parameters: {
        type: "object",
        properties: { pattern: { type: "string" } },
        required: ["pattern"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "grep_search",
      description: "Search text across project files",
      parameters: {
        type: "object",
        properties: { query: { type: "string" } },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "run_terminal",
      description: "Run a Windows PowerShell command in Agent Terminal and return stdout/stderr",
      parameters: {
        type: "object",
        properties: { command: { type: "string" } },
        required: ["command"],
      },
    },
  },
];

interface ToolLog {
  tool: string;
  summary: string;
  undoPath?: string;
  undoContent?: string;
  addedLines?: number;
  removedLines?: number;
}

function redactClientSecrets(text: string): string {
  return text
    .replace(/\b(sk-[A-Za-z0-9_-]{12,})\b/g, "[REDACTED_KEY]")
    .replace(/\b(ghp_[A-Za-z0-9]{12,})\b/g, "[REDACTED_TOKEN]");
}

interface AgentMessage {
  role: "user" | "assistant";
  content: string;
  reasoning?: string;
  durationSec?: number;
  modelName?: string;
  tools?: ToolLog[];
}

interface AgentSidebarProps {
  aiSettings: AiSettings;
  harness: HarnessState;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onClosePanel: () => void;
  onChangeAiSettings: (next: AiSettings) => void;
  onChangeHarness: (next: HarnessState) => void;
  onOpenSettings: () => void;
  onOpenHarnessSettings: () => void;
  onRunAgentCommand: (command: string, workingDir: string) => Promise<void>;
}

const AGENT_SYSTEM_PROMPT = (
  workspace: string,
  skills: AgentSkill[],
  plugins: AgentPlugin[],
) => {
  const activeSkills = skills.filter((s) => s.enabled);
  const activePlugins = plugins.filter((p) => p.enabled);
  const skillsText =
    activeSkills.length > 0
      ? `\nАктивные скиллы (Skills):\n${activeSkills.map((s) => `- ${s.name}: ${s.instructions}`).join("\n")}`
      : "";
  const pluginsText =
    activePlugins.length > 0
      ? `\nДоступные плагины (вызывай через {"tool":"plugin","name":"<имя>"}):\n${activePlugins.map((p) => `- ${p.name}: ${p.commandTemplate}`).join("\n")}`
      : "";

  return `Ты — Obsidian Agent внутри LiquidTerm на Windows (оболочка Windows PowerShell).
ВАЖНО:
1. Всегда отвечай СТРОГО НА РУССКОМ ЯЗЫКЕ. НИКОГДА НЕ ИСПОЛЬЗУЙ ЭМОДЗИ.
2. Когда вызываешь инструмент — НЕ пиши вводные фразы с двоеточием ("Посмотрю...", "Прочитаю...:"). Сразу выводи блок \`\`\`tool и ОСТАНАВЛИВАЙСЯ, жди результат инструмента.
3. Не читай один и тот же файл повторно, если он уже был прочитан.
Текущая рабочая папка: ${workspace || "."}
У тебя есть реальные инструменты. Чтобы вызвать инструмент, выведи блок кода с языком "tool" и валидным JSON:
\`\`\`tool
{"tool":"list_dir","path":"."}
\`\`\`
Доступные инструменты:
1. {"tool":"list_dir","path":"<dir>"} — список файлов в папке
2. {"tool":"read_file","path":"<file>"} — прочитать текстовый файл
3. {"tool":"write_file","path":"<file>","content":"<text>"} — создать/перезаписать файл
4. {"tool":"edit_file","path":"<file>","target":"<old>","replacement":"<new>"} — точечно заменить фрагмент файла (с чекпоинтом)
5. {"tool":"find_by_name","pattern":"<name>"} — найти файлы по имени
6. {"tool":"grep_search","query":"<text>"} — быстрый поиск текста по всем файлам проекта
7. {"tool":"git_diff"} — посмотреть статус изменений Git
8. {"tool":"fetch_url","url":"https://..."} — загрузить веб-страницу/документацию
9. {"tool":"remember","fact":"<текст>"} — сохранить важный факт в долговременную память
10. {"tool":"run_terminal","command":"<powershell_cmd>"} — выполнить команду PowerShell в отдельной вкладке Agent Terminal и получить её stdout/stderr${skillsText}${pluginsText}
Кратко объясняй свои действия на русском языке.`;
};

function stripToolBlocks(text: string): string {
  return text
    .replace(/```tool[\s\S]*?(?:```|$)/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function renderInlineMarkdown(line: string, onOpenFile?: (file: string) => void) {
  const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`|\b[\w./\\-]+\.(?:rs|ts|tsx|js|jsx|json|toml|md|css|html|ps1):\d+\b)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={i} style={{ color: "#ffffff", fontWeight: 600 }}>
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={i}
          style={{
            fontFamily: "var(--font-mono)",
            fontSize: "12px",
            padding: "1px 6px",
            borderRadius: 6,
            background: "rgba(76, 141, 255, 0.14)",
            border: "1px solid rgba(76, 141, 255, 0.24)",
            color: "#d8e6ff",
          }}
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (onOpenFile && /^[\w./\\-]+\.(?:rs|ts|tsx|js|jsx|json|toml|md|css|html|ps1):\d+$/.test(part)) {
      const fileOnly = part.split(":")[0];
      return (
        <button
          key={i}
          onClick={() => onOpenFile(fileOnly)}
          style={{
            background: "rgba(110, 155, 255, 0.16)",
            border: "1px solid rgba(110, 155, 255, 0.35)",
            borderRadius: 6,
            color: "#9cc0ff",
            fontFamily: "var(--font-mono)",
            fontSize: 12,
            padding: "0 5px",
            cursor: "pointer",
          }}
          title={`Открыть ${fileOnly}`}
        >
          {part}
        </button>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

function FormattedMessage({
  content,
  onRunCode,
  onOpenFile,
}: {
  content: string;
  onRunCode?: (cmd: string) => void;
  onOpenFile?: (file: string) => void;
}) {
  const cleaned = stripToolBlocks(content);
  if (!cleaned) return null;

  const segments = cleaned.split(/(```[\w-]*\n[\s\S]*?```)/g);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {segments.map((seg, idx) => {
        const codeMatch = seg.match(/^```([\w-]*)\n([\s\S]*?)```$/);
        if (codeMatch) {
          const lang = codeMatch[1] || "code";
          const code = codeMatch[2].trimEnd();
          const isShell = ["powershell", "ps1", "bash", "sh", "cmd"].includes(
            lang.toLowerCase(),
          );
          return (
            <div
              key={idx}
              style={{
                borderRadius: 10,
                overflow: "hidden",
                border: "1px solid var(--glass-border)",
                background: "rgba(10, 10, 15, 0.9)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "4px 10px",
                  fontSize: 11,
                  color: "var(--muted-silver)",
                  borderBottom: "1px solid var(--glass-border)",
                  background: "rgba(22, 22, 32, 0.85)",
                  fontFamily: "var(--font-mono)",
                }}
              >
                <span>{lang}</span>
                <div style={{ display: "flex", gap: 4 }}>
                  {isShell && onRunCode && (
                    <button
                      className="liquid-btn"
                      style={{ padding: "2px 6px", fontSize: 10.5 }}
                      onClick={() => onRunCode(code)}
                      title="Выполнить в Agent Terminal"
                    >
                      <Play size={10} /> Run
                    </button>
                  )}
                  <button
                    className="liquid-btn"
                    style={{ padding: "2px 6px", fontSize: 10.5 }}
                    onClick={() => void navigator.clipboard.writeText(code)}
                    title="Копировать код"
                  >
                    <Copy size={10} />
                  </button>
                </div>
              </div>
              <pre
                style={{
                  margin: 0,
                  padding: "10px 12px",
                  overflowX: "auto",
                  fontFamily: "var(--font-mono)",
                  fontSize: 12,
                  lineHeight: 1.5,
                  color: "#e6e6f4",
                }}
              >
                {code}
              </pre>
            </div>
          );
        }

        const lines = seg.split("\n");
        return (
          <div key={idx} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            {lines.map((line, li) => {
              const trimmed = line.trim();
              if (!trimmed) return <div key={li} style={{ height: 4 }} />;
              if (trimmed.startsWith("### ")) {
                return (
                  <div key={li} style={{ fontSize: 14, fontWeight: 600, color: "#fff", marginTop: 4 }}>
                    {renderInlineMarkdown(trimmed.slice(4), onOpenFile)}
                  </div>
                );
              }
              if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
                return (
                  <div key={li} style={{ paddingLeft: 12 }}>
                    • {renderInlineMarkdown(trimmed.slice(2), onOpenFile)}
                  </div>
                );
              }
              return <div key={li}>{renderInlineMarkdown(line, onOpenFile)}</div>;
            })}
          </div>
        );
      })}
    </div>
  );
}

function extractAllToolCalls(text: string): Record<string, string>[] {
  const results: Record<string, string>[] = [];
  const regex = /```tool\s*([\s\S]*?)```/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    try {
      const parsed = JSON.parse(match[1].trim()) as Record<string, string>;
      if (parsed && parsed.tool) results.push(parsed);
    } catch {
      // ignore malformed block
    }
  }
  return results;
}

function looksLikeUnfinishedIntent(text: string): boolean {
  const cleaned = stripToolBlocks(text).toLowerCase();
  if (cleaned.length > 420) return false;
  return /(теперь прочитаю|сейчас прочитаю|сейчас проверю|сейчас посмотрю|давайте посмотрю|поищу |открою |изучу )/i.test(
    cleaned,
  );
}

export function AgentSidebar({
  aiSettings,
  harness,
  isFullscreen,
  onToggleFullscreen,
  onClosePanel,
  onChangeAiSettings,
  onChangeHarness,
  onOpenSettings,
  onOpenHarnessSettings,
  onRunAgentCommand,
}: AgentSidebarProps) {
  const activeSession =
    harness.sessions.find((s) => s.id === harness.activeSessionId) ??
    harness.sessions[0];
  const [messages, setMessages] = useState<SavedAgentMessage[]>(
    activeSession?.messages ?? [],
  );
  const [showSessions, setShowSessions] = useState(false);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [liveAction, setLiveAction] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [modelFilter, setModelFilter] = useState("");
  const [sessionFilter, setSessionFilter] = useState("");
  const [agentMode, setAgentMode] = useState<"agent" | "plan" | "ask">("agent");
  const [memory, setMemory] = useState<string[]>([]);
  const [pastedImages, setPastedImages] = useState<string[]>([]);
  const [taskPlan, setTaskPlan] = useState<string[]>([]);
  const [pinnedFiles, setPinnedFiles] = useState<string[]>([]);
  const [atSuggestions, setAtSuggestions] = useState<string[]>([]);
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  const [previewFile, setPreviewFile] = useState<{ path: string; content: string } | null>(null);
  const [pendingApproval, setPendingApproval] = useState<{
    title: string;
    detail: string;
    diff?: { oldText: string; newText: string };
    resolve: (ok: boolean) => void;
  } | null>(null);
  const activeReqRef = useRef<string | null>(null);

  useEffect(() => {
    void api.loadAgentMemory().then(setMemory).catch(() => {});
  }, []);

  const requestUserApproval = (
    title: string,
    detail: string,
    diff?: { oldText: string; newText: string },
  ): Promise<boolean> =>
    new Promise((resolve) => {
      setPendingApproval({ title, detail, diff, resolve });
    });
  const cancelledRef = useRef(false);
  const streamBufRef = useRef({ content: "", reasoning: "" });
  const shownBufRef = useRef({ content: "", reasoning: "" });
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const toolCacheRef = useRef<Map<string, string>>(new Map());

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && busy) {
        cancelledRef.current = true;
        activeReqRef.current = null;
        setBusy(false);
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "l") {
        e.preventDefault();
        textareaRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy]);

  useEffect(() => {
    const found = harness.sessions.find((s) => s.id === harness.activeSessionId);
    setMessages(found?.messages ?? []);
  }, [harness.activeSessionId]);

  const persistMessages = (nextMsgs: SavedAgentMessage[]) => {
    const firstUser = nextMsgs.find((m) => m.role === "user")?.content;
    const title = firstUser
      ? firstUser.slice(0, 34) + (firstUser.length > 34 ? "…" : "")
      : activeSession?.title ?? "Новая сессия";
    const updatedSessions = harness.sessions.map((s) =>
      s.id === harness.activeSessionId
        ? { ...s, title, updatedAt: new Date().toISOString(), messages: nextMsgs }
        : s,
    );
    onChangeHarness({ ...harness, sessions: updatedSessions });
  };

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 140;
    if (nearBottom) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, busy]);

  const buildProvider = (): ProviderConfig => ({
    id: `provider-${aiSettings.providerKind}`,
    name: aiSettings.providerKind,
    kind: aiSettings.providerKind,
    base_url: aiSettings.baseUrl.trim(),
    enabled: true,
    is_local: aiSettings.providerKind === "ollama",
    timeout_secs: 120,
  });

  const executeSingleTool = async (
    call: Record<string, string>,
  ): Promise<{ log: ToolLog; observation: string } | null> => {
    if (!call || !call.tool) return null;
    const rawBase = aiSettings.workspaceDir.trim().replace(/^\.(?=[A-Za-z]:)/, "") || ".";
    const resolvePath = (p?: string) => {
      const cleaned = p?.trim().replace(/^\.(?=[A-Za-z]:)/, "");
      if (!cleaned || cleaned === ".") return rawBase;
      if (/^[A-Za-z]:/.test(cleaned) || cleaned.startsWith("\\") || cleaned.startsWith("/")) {
        return cleaned;
      }
      return `${rawBase.replace(/[\\/]$/, "")}\\${cleaned}`;
    };

    if (call.tool === "plugin" && call.name) {
      const pl = harness.plugins.find((p) => p.enabled && p.name === call.name);
      if (pl) {
        await onRunAgentCommand(pl.commandTemplate, rawBase);
        const captured = await api
          .runPowershellCapture(pl.commandTemplate, rawBase)
          .catch((e) => String(e));
        return {
          log: { tool: "plugin", summary: `Плагин ${pl.name}: ${pl.commandTemplate}` },
          observation: `Plugin "${pl.name}" output:\n${captured}`,
        };
      }
    }
    if (call.tool === "run_terminal" && call.command) {
      const dangerous = /(remove-item|\brm\b|\bdel\b|git push.*--force|\bformat\b)/i.test(
        call.command,
      );
      if (dangerous) {
        const ok = await requestUserApproval(
          "Подтверждение опасной команды",
          call.command,
        );
        if (!ok) {
          return {
            log: { tool: "run_terminal", summary: `Отклонено пользователем: ${call.command}` },
            observation: "User denied execution of dangerous command.",
          };
        }
      }
      await onRunAgentCommand(call.command, rawBase);
      const captured = await api
        .runPowershellCapture(call.command, rawBase)
        .catch((e) => String(e));
      void api
        .appendAuditEntry({
          ts: new Date().toISOString(),
          tool: "run_terminal",
          command: call.command,
        })
        .catch(() => {});
      return {
        log: { tool: "run_terminal", summary: `Выполнено в Agent Terminal: ${call.command}` },
        observation: `PowerShell output for "${call.command}":\n${captured}`,
      };
    }
    if (call.tool === "subagent" && call.task) {
      const subResp = await api.aiChat(
        buildProvider(),
        aiSettings.apiKey.trim() ? aiSettings.apiKey.trim() : null,
        aiSettings.selectedModel.trim(),
        [
          { role: "system", content: "Ты — вспомогательный субагент. Отвечай кратко и по делу на русском." },
          { role: "user", content: call.task },
        ],
      );
      return {
        log: { tool: "subagent", summary: `Субагент: ${call.task.slice(0, 50)}` },
        observation: `Subagent result:\n${subResp.content}`,
      };
    }
    if (call.tool === "mcp_call" && call.command) {
      const argsList = call.args ? call.args.split(" ").filter(Boolean) : [];
      const reqJson = JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: call.method || "tools/list",
        params: {},
      });
      const out = await api.mcpStdioCall(call.command, argsList, reqJson);
      return {
        log: { tool: "mcp_call", summary: `MCP ${call.command}` },
        observation: `MCP response:\n${out.slice(0, 4000)}`,
      };
    }
    if (call.tool === "fetch_url" && call.url) {
      const html = await api.fetchUrl(call.url);
      return {
        log: { tool: "fetch_url", summary: `Загружен ${call.url}` },
        observation: `Content from ${call.url}:\n${html.slice(0, 6000)}`,
      };
    }
    if (call.tool === "update_plan" && call.steps) {
      const parsedSteps = String(call.steps)
        .split("|")
        .map((s) => s.trim())
        .filter(Boolean);
      setTaskPlan(parsedSteps);
      return {
        log: { tool: "update_plan", summary: `План обновлён (${parsedSteps.length} шагов)` },
        observation: `Task plan updated with ${parsedSteps.length} steps.`,
      };
    }
    if (call.tool === "remember" && call.fact) {
      const nextMem = Array.from(new Set([...memory, call.fact])).slice(-30);
      setMemory(nextMem);
      void api.saveAgentMemory(nextMem).catch(() => {});
      return {
        log: { tool: "remember", summary: `Запомнил: ${call.fact}` },
        observation: `Saved to long-term memory: ${call.fact}`,
      };
    }
    if (call.tool === "grep_search" && call.query) {
      const hits = await api.fsGrepSearch(rawBase, call.query);
      const formatted = hits
        .slice(0, 30)
        .map((h) => `${h.path}:${h.line}: ${h.text}`)
        .join("\n");
      return {
        log: { tool: "grep_search", summary: `Поиск "${call.query}" (${hits.length} совп.)` },
        observation: hits.length > 0 ? formatted : `No matches for "${call.query}"`,
      };
    }
    if (call.tool === "list_dir") {
      const target = resolvePath(call.path);
      const cacheKey = `list_dir:${target}`;
      if (toolCacheRef.current.has(cacheKey)) {
        return {
          log: { tool: "list_dir", summary: `${target} (cache)` },
          observation: `[CACHE HIT] Directory ${target} was already listed earlier in this session. Use that result and proceed.`,
        };
      }
      const entries = await api.fsListDir(target, false);
      const listing = entries
        .slice(0, 80)
        .map((e) => `${e.is_dir ? "[DIR]" : "[FILE]"} ${e.name}`)
        .join("\n");
      toolCacheRef.current.set(cacheKey, listing);
      return {
        log: { tool: "list_dir", summary: `${target} (${entries.length} объектов)` },
        observation: `Directory listing of ${target}:\n${listing}`,
      };
    }
    if (call.tool === "read_file" && call.path) {
      const target = resolvePath(call.path);
      const cacheKey = `read_file:${target}`;
      if (toolCacheRef.current.has(cacheKey)) {
        return {
          log: { tool: "read_file", summary: `${target} (cache)` },
          observation: `[CACHE HIT] File ${target} was already read earlier in this session. Do not re-read it; proceed with edits or final answer.`,
        };
      }
      const data = await api.fsReadFile(target);
      toolCacheRef.current.set(cacheKey, "1");
      return {
        log: { tool: "read_file", summary: `Прочитан ${target} (${data.length} симв.)` },
        observation: `Content of ${target}:\n${data.slice(0, 6000)}`,
      };
    }
    if (call.tool === "edit_file" && call.path && call.target !== undefined && call.replacement !== undefined) {
      const targetPath = resolvePath(call.path);
      const ok = await requestUserApproval(`Применить правку в ${targetPath}?`, targetPath, {
        oldText: call.target,
        newText: call.replacement,
      });
      if (!ok) {
        return {
          log: { tool: "edit_file", summary: `Отклонена правка ${targetPath}` },
          observation: `User rejected edit_file for ${targetPath}.`,
        };
      }
      const original = await api.fsEditFile(targetPath, call.target, call.replacement);
      toolCacheRef.current.delete(`read_file:${targetPath}`);
      void api
        .appendAuditEntry({
          ts: new Date().toISOString(),
          tool: "edit_file",
          path: targetPath,
        })
        .catch(() => {});
      const addedLines = call.replacement.split("\n").length;
      const removedLines = call.target.split("\n").length;
      return {
        log: {
          tool: "edit_file",
          summary: `Изменён ${targetPath.split(/[\\/]/).pop() ?? targetPath}`,
          undoPath: targetPath,
          undoContent: original,
          addedLines,
          removedLines,
        },
        observation: `Successfully patched ${targetPath} (+${addedLines}/-${removedLines} lines)`,
      };
    }
    if (call.tool === "find_by_name" && call.pattern) {
      const files = await api.fsFindByName(rawBase, call.pattern);
      return {
        log: { tool: "find_by_name", summary: `Файлы "${call.pattern}" (${files.length})` },
        observation: files.length > 0 ? files.join("\n") : `No files matching "${call.pattern}"`,
      };
    }
    if (call.tool === "git_diff") {
      const diff = await api.gitDiffStat(rawBase);
      return {
        log: { tool: "git_diff", summary: "Git diff" },
        observation: diff || "No unstaged git changes.",
      };
    }
    if (call.tool === "write_file" && call.path && call.content !== undefined) {
      const target = resolvePath(call.path);
      const prev = await api.fsReadFile(target).catch(() => undefined);
      await api.fsWriteFile(target, call.content);
      const addedLines = call.content.split("\n").length;
      const removedLines = prev ? prev.split("\n").length : 0;
      return {
        log: {
          tool: "write_file",
          summary: `Записан ${target.split(/[\\/]/).pop() ?? target}`,
          undoPath: prev !== undefined ? target : undefined,
          undoContent: prev,
          addedLines,
          removedLines,
        },
        observation: `Successfully wrote ${call.content.length} chars to ${target} (+${addedLines}/-${removedLines} lines)`,
      };
    }
    return null;
  };

  const handleSend = async (overridePrompt?: string) => {
    const prompt = (overridePrompt ?? input).trim();
    if (!prompt || !aiSettings.selectedModel.trim() || busy) return;

    if (prompt === "/compact") {
      setInput("");
      if (messages.length > 2) {
        const compacted: SavedAgentMessage[] = [
          {
            role: "assistant",
            content: `[Контекст сжат: предыдущие ${messages.length - 2} сообщений архивированы]`,
          },
          ...messages.slice(-2),
        ];
        setMessages(compacted);
        persistMessages(compacted);
      }
      return;
    }

    const userMsg: AgentMessage = { role: "user", content: prompt };
    const assistantPlaceholder: AgentMessage = {
      role: "assistant",
      content: "",
      reasoning: "",
      modelName: aiSettings.selectedModel,
    };

    const nextList = [...messages, userMsg, assistantPlaceholder];
    const assistantIdx = nextList.length - 1;
    setMessages(nextList);
    setInput("");
    setBusy(true);
    setError(null);

    const reqId = `req-${Date.now()}`;
    activeReqRef.current = reqId;
    cancelledRef.current = false;
    streamBufRef.current = { content: "", reasoning: "" };
    shownBufRef.current = { content: "", reasoning: "" };
    const t0 = performance.now();

    let streamDone = false;
    let rafId = 0;
    let frameTick = 0;

    const stepTypewriter = () => {
      frameTick += 1;
      let fullContent = streamBufRef.current.content;
      let fullReasoning = streamBufRef.current.reasoning;
      const thinkMatch = fullContent.match(/<think>([\s\S]*?)(?:<\/think>|$)/);
      if (thinkMatch) {
        fullReasoning = (fullReasoning + "\n" + thinkMatch[1]).trim();
        fullContent = fullContent.replace(/<think>[\s\S]*?(?:<\/think>|$)/, "").trim();
      }

      const advance = (shown: string, target: string) => {
        const pending = target.length - shown.length;
        if (pending <= 0) return target;
        // Slow & smooth (1 char every 2 frames) when few chars, adaptive speed when many
        if (pending <= 15) {
          return frameTick % 2 === 0 ? target.slice(0, shown.length + 1) : shown;
        }
        const step = pending <= 60 ? 2 : Math.ceil(pending / 14);
        return target.slice(0, shown.length + step);
      };

      const nextReasoning = advance(shownBufRef.current.reasoning, fullReasoning);
      const nextContent = advance(shownBufRef.current.content, fullContent);

      if (
        nextReasoning !== shownBufRef.current.reasoning ||
        nextContent !== shownBufRef.current.content
      ) {
        shownBufRef.current = { content: nextContent, reasoning: nextReasoning };
        setMessages((prev) =>
          prev.map((m, idx) =>
            idx === assistantIdx
              ? { ...m, content: nextContent, reasoning: nextReasoning }
              : m,
          ),
        );
      }

      const stillPending =
        nextReasoning.length < fullReasoning.length ||
        nextContent.length < fullContent.length;

      if (!streamDone || stillPending) {
        rafId = requestAnimationFrame(stepTypewriter);
      }
    };

    rafId = requestAnimationFrame(stepTypewriter);

    let unlisten: (() => void) | undefined;
    let stepNativeTools: NativeToolCall[] = [];
    try {
      unlisten = await api.onAiStream((ev) => {
        if (ev.request_id !== activeReqRef.current) return;
        streamBufRef.current.content += ev.delta;
        streamBufRef.current.reasoning += ev.reasoning_delta;
        if (ev.tool_calls && ev.tool_calls.length > 0) {
          stepNativeTools = ev.tool_calls;
        }
      });

      // Resolve @file mentions automatically
      let enrichedPrompt = redactClientSecrets(prompt);
      const mentions = Array.from(prompt.matchAll(/@([\w./\\-]+\.[A-Za-z0-9]+)/g)).map((m) => m[1]);
      if (mentions.length > 0) {
        const baseDir = aiSettings.workspaceDir.trim().replace(/^\.(?=[A-Za-z]:)/, "") || ".";
        const attached: string[] = [];
        for (const m of mentions.slice(0, 3)) {
          const full = m.includes(":") ? m : `${baseDir.replace(/[\\/]$/, "")}\\${m}`;
          const text = await api.fsReadFile(full).catch(() => null);
          if (text) {
            attached.push(`[Файл @${m}]\n${redactClientSecrets(text.slice(0, 6000))}`);
          }
        }
        if (attached.length > 0) {
          enrichedPrompt = `${enrichedPrompt}\n\n${attached.join("\n\n")}`;
        }
      }

      const projectInstr = await api
        .readProjectInstructions(
          aiSettings.workspaceDir.trim().replace(/^\.(?=[A-Za-z]:)/, "") || ".",
        )
        .catch(() => null);
      const extraSystem = [
        projectInstr ? `\n[Инструкции проекта AGENTS.md]\n${projectInstr}` : "",
        memory.length > 0 ? `\n[Долговременная память]\n${memory.map((m) => `- ${m}`).join("\n")}` : "",
      ].join("");

      const imagesToSend = pastedImages.length > 0 ? [...pastedImages] : undefined;
      if (imagesToSend) setPastedImages([]);

      let conversationPayload: ChatMessage[] = [
        {
          role: "system",
          content:
            AGENT_SYSTEM_PROMPT(
              aiSettings.workspaceDir,
              harness.skills,
              harness.plugins,
            ) + extraSystem,
        },
        ...messages.map((m) => ({ role: m.role, content: redactClientSecrets(m.content) })),
        { role: "user", content: enrichedPrompt, images: imagesToSend },
      ];

      const collectedTools: ToolLog[] = [];
      const maxSteps = agentMode === "agent" ? 10 : 1;
      let lastNonEmptyContent = "";
      let lastNonEmptyReasoning = "";
      let nudges = 0;

      for (let step = 0; step < maxSteps; step++) {
        while (pausedRef.current && !cancelledRef.current) {
          setLiveAction("Пауза...");
          await new Promise((r) => setTimeout(r, 200));
        }
        if (cancelledRef.current) break;
        const stepReqId = `${reqId}-s${step}`;
        activeReqRef.current = stepReqId;
        streamBufRef.current = { content: "", reasoning: "" };
        shownBufRef.current = { content: "", reasoning: "" };

        const chosenModel = resolveActiveModel(prompt);
        setLiveAction(step === 0 ? `Анализирую запрос (${chosenModel})...` : `Обрабатываю результаты (шаг ${step + 1})...`);
        stepNativeTools = [];
        await api.aiChatStream(
          stepReqId,
          buildProvider(),
          aiSettings.apiKey.trim() ? aiSettings.apiKey.trim() : null,
          chosenModel,
          conversationPayload,
          aiSettings.reasoningEffort ?? "medium",
          agentMode === "agent" ? NATIVE_TOOL_DEFINITIONS : null,
        );

        const stepOutput = streamBufRef.current.content;
        if (stepOutput.trim()) lastNonEmptyContent = stepOutput;
        if (streamBufRef.current.reasoning.trim()) {
          lastNonEmptyReasoning = streamBufRef.current.reasoning;
        }

        if (cancelledRef.current || agentMode !== "agent") break;

        // 1) Native OpenAI/DeepSeek tool_calls (ReactLoopAgent standard)
        if (stepNativeTools.length > 0) {
          conversationPayload = [
            ...conversationPayload,
            { role: "assistant", content: stepOutput, tool_calls: stepNativeTools },
          ];
          for (const tc of stepNativeTools) {
            if (cancelledRef.current) break;
            let parsedArgs: Record<string, string> = {};
            try {
              parsedArgs = JSON.parse(tc.arguments || "{}") as Record<string, string>;
            } catch {
              parsedArgs = {};
            }
            const callObj = { ...parsedArgs, tool: tc.name };
            setLiveAction(`Выполняю инструмент: ${tc.name}...`);
            try {
              const toolRes = await executeSingleTool(callObj);
              if (toolRes) {
                collectedTools.push(toolRes.log);
                conversationPayload.push({
                  role: "tool",
                  tool_call_id: tc.id,
                  content: toolRes.observation,
                });
              } else {
                conversationPayload.push({
                  role: "tool",
                  tool_call_id: tc.id,
                  content: `Unknown tool: ${tc.name}`,
                });
              }
            } catch (toolErr) {
              const errMsg = String(toolErr);
              collectedTools.push({ tool: tc.name, summary: `Ошибка ${tc.name}: ${errMsg.slice(0, 80)}` });
              conversationPayload.push({
                role: "tool",
                tool_call_id: tc.id,
                content: `Tool error: ${errMsg}`,
              });
            }
          }
          setMessages((prev) =>
            prev.map((m, idx) =>
              idx === assistantIdx ? { ...m, tools: [...collectedTools] } : m,
            ),
          );
          continue;
        }

        // 2) Fallback: markdown ```tool blocks for models without native tool_calls
        const calls = extractAllToolCalls(stepOutput);
        if (calls.length === 0) {
          // If the model announced an action ("Теперь прочитаю...") without calling a tool, nudge it to continue
          if (looksLikeUnfinishedIntent(stepOutput) && nudges < 2) {
            nudges += 1;
            conversationPayload = [
              ...conversationPayload,
              { role: "assistant", content: stepOutput },
              {
                role: "user",
                content:
                  "Ты написал, что сейчас выполнишь действие, но не вывел блок ```tool. Вызови нужный инструмент (например read_file) прямо сейчас или сразу дай полный структурированный итоговый ответ на русском языке.",
              },
            ];
            continue;
          }
          break;
        }

        const stepObservations: string[] = [];
        for (const c of calls) {
          if (cancelledRef.current) break;
          try {
            const toolRes = await executeSingleTool(c);
            if (toolRes) {
              collectedTools.push(toolRes.log);
              stepObservations.push(toolRes.observation);
            }
          } catch (toolErr) {
            const errMsg = String(toolErr);
            collectedTools.push({ tool: c.tool, summary: `Ошибка ${c.tool}: ${errMsg.slice(0, 80)}` });
            stepObservations.push(`Tool "${c.tool}" failed with error: ${errMsg}`);
          }
        }
        setMessages((prev) =>
          prev.map((m, idx) =>
            idx === assistantIdx ? { ...m, tools: [...collectedTools] } : m,
          ),
        );
        conversationPayload = [
          ...conversationPayload,
          { role: "assistant", content: stepOutput },
          {
            role: "user",
            content: `[Результаты инструментов]\n${stepObservations.join("\n---\n")}\nЕсли нужно — вызови следующие инструменты. Когда данных достаточно, дай полный, структурированный итоговый ответ на русском языке.`,
          },
        ];
      }

      streamDone = true;
      const elapsed = Number(Math.max(0.1, (performance.now() - t0) / 1000).toFixed(1));

      setMessages((prev) => {
        const finalized = prev.map((m, idx) =>
          idx === assistantIdx
            ? {
                ...m,
                content: lastNonEmptyContent || streamBufRef.current.content,
                reasoning: lastNonEmptyReasoning || streamBufRef.current.reasoning || m.reasoning,
                durationSec: elapsed,
                tools: collectedTools.length > 0 ? collectedTools : m.tools,
              }
            : m,
        );
        persistMessages(finalized);
        return finalized;
      });
    } catch (e) {
      streamDone = true;
      cancelAnimationFrame(rafId);
      setError(String(e));
    } finally {
      if (unlisten) unlisten();
      activeReqRef.current = null;
      setLiveAction("");
      setBusy(false);
    }
  };

  const handleCopy = (text: string, idx: number) => {
    void navigator.clipboard.writeText(text);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 1500);
  };

  const resolveActiveModel = (promptText: string): string => {
    if (aiSettings.selectedModel !== "auto") {
      return aiSettings.selectedModel.trim();
    }
    const list = aiSettings.discoveredModels.map((m) => m.id);
    if (list.length === 0) return "gpt-4o-mini";
    const isSimple = promptText.length < 90 && !/(исправ|рефактор|архитект|создай|перепиши|ошибк)/i.test(promptText);
    if (isSimple) {
      return list.find((m) => /(mini|flash|haiku|small|fast)/i.test(m)) ?? list[0];
    }
    return list.find((m) => /(sonnet|opus|pro|o1|o3|gpt-4o|gpt-5|gpt-6|deepseek)/i.test(m)) ?? list[0];
  };

  const modelOptions = Array.from(
    new Set([
      "auto",
      aiSettings.selectedModel,
      ...aiSettings.discoveredModels.map((m) => m.id),
    ].filter(Boolean)),
  );

  return (
    <div
      style={{ display: "flex", flexDirection: "column", height: "100%", gap: 12 }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const dropped = e.dataTransfer?.files;
        if (!dropped) return;
        for (const file of Array.from(dropped)) {
          if (file.type.startsWith("image/")) {
            const reader = new FileReader();
            reader.onload = () => {
              if (typeof reader.result === "string") {
                setPastedImages((prev) => [...prev, reader.result as string]);
              }
            };
            reader.readAsDataURL(file);
          } else {
            setInput((prev) => `${prev}${prev ? " " : ""}@${file.name} `);
          }
        }
      }}
    >
      <div className="ag-header" style={{ paddingBottom: 10 }}>
        <button
          className="liquid-btn"
          onClick={() => setShowSessions((v) => !v)}
          style={{
            border: "none",
            background: "transparent",
            padding: "4px 6px",
            color: "#ffffff",
            fontWeight: 600,
            fontSize: 13.5,
            maxWidth: "58%",
          }}
          title="Переключить сессию"
        >
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {activeSession?.title || "Obsidian Agent"}
          </span>
          <ChevronDown size={13} style={{ opacity: 0.6, flexShrink: 0 }} />
          {busy && <span className="ag-status-dot" />}
        </button>

        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          <button
            className="liquid-btn"
            onClick={() => {
              const id = `sess-${Date.now()}`;
              onChangeHarness({
                ...harness,
                activeSessionId: id,
                sessions: [
                  { id, title: "Новая сессия", updatedAt: new Date().toISOString(), messages: [] },
                  ...harness.sessions,
                ],
              });
              setMessages([]);
            }}
            title="Новый чат"
            style={{ padding: "5px 7px" }}
          >
            <Plus size={14} />
          </button>
          <button
            className="liquid-btn"
            onClick={onOpenHarnessSettings}
            title="Скиллы и Плагины"
            style={{ padding: "5px 7px" }}
          >
            <Puzzle size={14} />
          </button>
          <button
            className="liquid-btn"
            onClick={onOpenSettings}
            title="Настройки API"
            style={{ padding: "5px 7px" }}
          >
            <Settings size={14} />
          </button>
          <button
            className={`liquid-btn ${isFullscreen ? "active-nav" : ""}`}
            onClick={onToggleFullscreen}
            title={isFullscreen ? "Свернуть" : "На весь экран"}
            style={{ padding: "5px 7px" }}
          >
            {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>
          <button
            className="liquid-btn"
            onClick={onClosePanel}
            title="Закрыть панель"
            style={{ padding: "5px 7px" }}
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {showSessions && (
        <div className="ag-config-card" style={{ maxHeight: 200, overflowY: "auto" }}>
          <input
            className="liquid-input"
            value={sessionFilter}
            onChange={(e) => setSessionFilter(e.target.value)}
            placeholder="Поиск по сессиям..."
            style={{ padding: "5px 9px", fontSize: 12 }}
          />
          {harness.sessions
            .filter((s) => s.title.toLowerCase().includes(sessionFilter.toLowerCase()))
            .map((s) => (
            <div key={s.id} style={{ display: "flex", gap: 4 }}>
              <button
                className={`liquid-btn ${s.id === harness.activeSessionId ? "active-nav" : ""}`}
                onClick={() => {
                  onChangeHarness({ ...harness, activeSessionId: s.id });
                  setShowSessions(false);
                }}
                style={{ flex: 1, justifyContent: "space-between", fontSize: 12 }}
              >
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {s.title}
                </span>
                <span style={{ fontSize: 10.5, opacity: 0.6 }}>{s.messages.length}</span>
              </button>
              {harness.sessions.length > 1 && (
                <button
                  className="liquid-btn"
                  onClick={() => {
                    const remaining = harness.sessions.filter((x) => x.id !== s.id);
                    onChangeHarness({
                      ...harness,
                      sessions: remaining,
                      activeSessionId:
                        harness.activeSessionId === s.id
                          ? remaining[0].id
                          : harness.activeSessionId,
                    });
                  }}
                >
                  <Trash2 size={12} />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {taskPlan.length > 0 && (
        <div className="ag-config-card" style={{ borderColor: "rgba(110, 155, 255, 0.3)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11.5, fontWeight: 600, color: "#6e9bff" }}>
            <span>TASK PLAN ({taskPlan.length})</span>
            <button
              className="liquid-btn"
              style={{ padding: "1px 6px", fontSize: 10 }}
              onClick={() => setTaskPlan([])}
            >
              ×
            </button>
          </div>
          {taskPlan.map((stepText, idx) => (
            <div key={idx} style={{ fontSize: 12, color: "var(--text-secondary)" }}>
              • {stepText}
            </div>
          ))}
        </div>
      )}

      {pinnedFiles.length > 0 && (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {pinnedFiles.map((pf) => (
            <span
              key={pf}
              style={{
                fontSize: 11,
                padding: "2px 8px",
                borderRadius: 999,
                background: "rgba(110, 155, 255, 0.14)",
                border: "1px solid rgba(110, 155, 255, 0.3)",
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
              }}
            >
              📌 {pf}
              <button
                onClick={() => setPinnedFiles((prev) => prev.filter((x) => x !== pf))}
                style={{ background: "none", border: "none", color: "#fff", cursor: "pointer" }}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}

      {previewFile && (
        <div className="ag-config-card" style={{ maxHeight: 200, overflowY: "auto" }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11.5, fontWeight: 600 }}>
            <span>📄 {previewFile.path}</span>
            <button className="liquid-btn" style={{ padding: "1px 6px" }} onClick={() => setPreviewFile(null)}>
              ×
            </button>
          </div>
          <pre style={{ fontSize: 11, fontFamily: "var(--font-mono)", whiteSpace: "pre-wrap", color: "var(--text-secondary)" }}>
            {previewFile.content.slice(0, 3000)}
          </pre>
        </div>
      )}

      {pendingApproval && (
        <div className="ag-config-card" style={{ borderColor: "rgba(250, 204, 21, 0.45)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, color: "#fde047", fontSize: 12.5, fontWeight: 600 }}>
            <ShieldAlert size={14} /> {pendingApproval.title}
          </div>
          <div style={{ fontSize: 12, fontFamily: "var(--font-mono)", color: "var(--text-secondary)" }}>
            {pendingApproval.detail}
          </div>
          {pendingApproval.diff && (
            <div style={{ fontSize: 11.5, fontFamily: "var(--font-mono)", maxHeight: 140, overflowY: "auto" }}>
              <div style={{ background: "rgba(239,68,68,0.14)", color: "#fca5a5", padding: "4px 6px", whiteSpace: "pre-wrap" }}>
                - {pendingApproval.diff.oldText.slice(0, 400)}
              </div>
              <div style={{ background: "rgba(52,211,153,0.14)", color: "#6ee7b7", padding: "4px 6px", whiteSpace: "pre-wrap" }}>
                + {pendingApproval.diff.newText.slice(0, 400)}
              </div>
            </div>
          )}
          <div style={{ display: "flex", gap: 8 }}>
            <button
              className="liquid-btn active-nav"
              onClick={() => {
                pendingApproval.resolve(true);
                setPendingApproval(null);
              }}
            >
              Принять
            </button>
            <button
              className="liquid-btn"
              onClick={() => {
                pendingApproval.resolve(false);
                setPendingApproval(null);
              }}
            >
              Отклонить
            </button>
          </div>
        </div>
      )}

      {error && (
        <div
          style={{
            padding: "9px 12px",
            borderRadius: 10,
            background: "rgba(220, 75, 75, 0.14)",
            border: "1px solid rgba(220, 75, 75, 0.38)",
            color: "#ffb4b4",
            fontSize: 12,
            userSelect: "text",
          }}
        >
          {error}
        </div>
      )}

      <div className="panel-scroll" ref={scrollRef}>
        {messages.length === 0 && (
          <div
            style={{
              margin: "auto 0",
              textAlign: "center",
              padding: "24px 12px",
              color: "var(--muted-silver)",
              fontSize: 13,
            }}
          >
            <Sparkles size={22} color="#4c8dff" style={{ marginBottom: 10 }} />
            <div style={{ color: "var(--primary-text)", fontWeight: 600, marginBottom: 4 }}>
              Obsidian Agent готов
            </div>
            <div>
              Рабочая папка: <code>{aiSettings.workspaceDir || "."}</code>
            </div>
            <div style={{ marginTop: 6, fontSize: 12 }}>
              Настройки API и ключа находятся в окне «Настройки».
            </div>
          </div>
        )}

        {messages.map((msg, idx) =>
          msg.role === "user" ? (
            <div
              key={idx}
              onDoubleClick={() => {
                setInput(msg.content);
                const branched = messages.slice(0, idx);
                setMessages(branched);
                persistMessages(branched);
              }}
              title="Двойной клик — редактировать"
              style={{
                width: "100%",
                padding: "12px 0 8px",
                borderTop: idx > 0 ? "1px solid var(--border-subtle)" : "none",
                userSelect: "text",
                animation: "slideFadeUp 0.14s ease",
              }}
            >
              <div
                style={{
                  fontSize: 10.5,
                  fontFamily: "var(--font-mono)",
                  letterSpacing: "0.08em",
                  color: "var(--text-muted)",
                  marginBottom: 4,
                }}
              >
                YOU
              </div>
              <div style={{ fontSize: 14.5, fontWeight: 500, color: "#ffffff", lineHeight: 1.5 }}>
                {msg.content}
              </div>
            </div>
          ) : (
            <div key={idx} className="ag-msg-assistant">
              <div className="ag-meta">
                <span>
                  {msg.durationSec ? `Worked for ${msg.durationSec}s` : "Streaming..."} •{" "}
                  {msg.modelName ?? aiSettings.selectedModel}
                </span>
                <div style={{ display: "flex", gap: 4 }}>
                  {idx === messages.length - 1 && !busy && (
                    <button
                      className="liquid-btn"
                      style={{ padding: "2px 6px", fontSize: 11 }}
                      onClick={() => {
                        const lastUser = [...messages].reverse().find((m) => m.role === "user");
                        if (lastUser) void handleSend(lastUser.content);
                      }}
                      title="Перегенерировать ответ"
                    >
                      <RotateCcw size={11} />
                    </button>
                  )}
                  <button
                    className="liquid-btn"
                    style={{ padding: "2px 6px", fontSize: 11 }}
                    onClick={() => handleCopy(msg.content, idx)}
                  >
                    {copiedIdx === idx ? <Check size={11} /> : <Copy size={11} />}
                  </button>
                </div>
              </div>

              {busy && idx === messages.length - 1 && liveAction && (
                <div className="ag-live-activity">
                  <span className="ag-shimmer-label">{liveAction}</span>
                  <div className="ag-progress-track">
                    <div className="ag-progress-bar" />
                  </div>
                </div>
              )}

              {msg.reasoning && (
                <details open={!msg.durationSec} style={{ marginBottom: 10 }}>
                  <summary
                    style={{
                      cursor: "pointer",
                      fontSize: 11,
                      textTransform: "uppercase",
                      letterSpacing: "0.06em",
                      color: "var(--text-muted)",
                      marginBottom: 6,
                    }}
                  >
                    {msg.durationSec ? "THINKING" : "THINKING..."}
                  </summary>
                  <div
                    style={{
                      padding: "8px 10px",
                      borderLeft: "2px solid var(--accent)",
                      background: "var(--bg-elevated)",
                      fontSize: 12,
                      color: "var(--text-secondary)",
                      whiteSpace: "pre-wrap",
                    }}
                  >
                    {msg.reasoning}
                  </div>
                </details>
              )}

              {msg.tools && msg.tools.length > 0 && (
                <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 10 }}>
                  {msg.tools.map((tl, i) => (
                    <div key={i} className="ag-tool-card">
                      <Terminal size={13} color="#9aa2b2" style={{ flexShrink: 0 }} />
                      <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {tl.summary}
                      </span>
                      {(tl.addedLines !== undefined || tl.removedLines !== undefined) && (
                        <span style={{ display: "inline-flex", gap: 5, flexShrink: 0 }}>
                          {tl.addedLines ? <span className="diff-add">+{tl.addedLines}</span> : null}
                          {tl.removedLines ? <span className="diff-del">-{tl.removedLines}</span> : null}
                        </span>
                      )}
                      {tl.undoPath && tl.undoContent !== undefined && (
                        <button
                          className="liquid-btn"
                          style={{ padding: "2px 7px", fontSize: 11, flexShrink: 0 }}
                          onClick={async () => {
                            await api.fsWriteFile(tl.undoPath!, tl.undoContent!);
                          }}
                          title="Откатить изменение файла (Checkpoint Undo)"
                        >
                          <Undo2 size={11} /> Undo
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {msg.content ? (
                <FormattedMessage
                  content={msg.content}
                  onRunCode={(cmd) =>
                    void onRunAgentCommand(cmd, aiSettings.workspaceDir || ".")
                  }
                  onOpenFile={async (file) => {
                    const base = aiSettings.workspaceDir.trim().replace(/^\.(?=[A-Za-z]:)/, "") || ".";
                    const full = file.includes(":") ? file : `${base.replace(/[\\/]$/, "")}\\${file}`;
                    const content = await api.fsReadFile(full).catch(() => null);
                    if (content !== null) setPreviewFile({ path: full, content });
                  }}
                />
              ) : busy ? (
                "…"
              ) : null}
            </div>
          ),
        )}
      </div>

      <div className="ag-composer" style={{ position: "relative" }}>
        {atSuggestions.length > 0 && (
          <div
            className="glass-panel"
            style={{
              position: "absolute",
              bottom: "calc(100% + 6px)",
              left: 0,
              right: 0,
              borderRadius: 12,
              padding: 6,
              zIndex: 45,
              display: "flex",
              flexDirection: "column",
              gap: 3,
              background: "rgba(16,16,24,0.97)",
            }}
          >
            {atSuggestions.map((filePath) => {
              const shortName = filePath.split(/[\\/]/).pop() ?? filePath;
              return (
                <button
                  key={filePath}
                  className="liquid-btn"
                  style={{ justifyContent: "space-between", fontSize: 12, padding: "5px 8px" }}
                  onClick={() => {
                    setInput((prev) => prev.replace(/@[\w./\\-]*$/, `@${shortName} `));
                    setAtSuggestions([]);
                  }}
                >
                  <span>📄 {shortName}</span>
                  <span style={{ fontSize: 10, color: "var(--text-muted)" }}>@file</span>
                </button>
              );
            })}
          </div>
        )}
        {pastedImages.length > 0 && (
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {pastedImages.map((src, i) => (
              <div key={i} style={{ position: "relative" }}>
                <img
                  src={src}
                  alt="attachment"
                  style={{ width: 48, height: 48, objectFit: "cover", borderRadius: 8, border: "1px solid var(--border-medium)" }}
                />
                <button
                  onClick={() => setPastedImages((prev) => prev.filter((_, idx) => idx !== i))}
                  style={{
                    position: "absolute",
                    top: -4,
                    right: -4,
                    width: 16,
                    height: 16,
                    borderRadius: "50%",
                    border: "none",
                    background: "#ef4444",
                    color: "#fff",
                    fontSize: 10,
                    cursor: "pointer",
                  }}
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}
        <textarea
          ref={textareaRef}
          className="ag-textarea"
          value={input}
          onChange={(e) => {
            const val = e.target.value;
            setInput(val);
            const atMatch = val.match(/@([\w./\\-]{1,40})$/);
            if (atMatch) {
              const baseDir = aiSettings.workspaceDir.trim().replace(/^\.(?=[A-Za-z]:)/, "") || ".";
              void api
                .fsFindByName(baseDir, atMatch[1])
                .then((list) => setAtSuggestions(list.slice(0, 6)))
                .catch(() => setAtSuggestions([]));
            } else {
              setAtSuggestions([]);
            }
          }}
          onPaste={(e) => {
            const items = e.clipboardData?.items;
            if (!items) return;
            for (const item of Array.from(items)) {
              if (item.type.startsWith("image/")) {
                const file = item.getAsFile();
                if (file) {
                  const reader = new FileReader();
                  reader.onload = () => {
                    if (typeof reader.result === "string") {
                      setPastedImages((prev) => [...prev, reader.result as string]);
                    }
                  };
                  reader.readAsDataURL(file);
                }
              }
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void handleSend();
            }
          }}
          placeholder="Спросите Obsidian Agent... (@файл, /compact, Ctrl+V скриншот, Ctrl+L фокус)"
        />
        <div
          className="ag-composer-bar"
          style={{ position: "relative", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}
        >
          <div style={{ position: "relative", display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              style={{ display: "none" }}
              onChange={(e) => {
                const files = e.target.files;
                if (!files) return;
                for (const file of Array.from(files)) {
                  const reader = new FileReader();
                  reader.onload = () => {
                    if (typeof reader.result === "string") {
                      setPastedImages((prev) => [...prev, reader.result as string]);
                    }
                  };
                  reader.readAsDataURL(file);
                }
                e.target.value = "";
              }}
            />
            <button
              className="liquid-btn"
              onClick={() => fileInputRef.current?.click()}
              style={{ padding: "5px 7px", flexShrink: 0, borderRadius: 6 }}
              title="Прикрепить фото / скриншот"
            >
              <Paperclip size={13} />
            </button>
            <button
              className="liquid-btn"
              onClick={async () => {
                const picked = await api.pickFolder().catch(() => null);
                if (picked) {
                  onChangeAiSettings({ ...aiSettings, workspaceDir: picked });
                }
              }}
              style={{ padding: "5px 7px", flexShrink: 0, borderRadius: 6 }}
              title={`Рабочая папка: ${aiSettings.workspaceDir || "."}`}
            >
              <FolderOpen size={13} />
            </button>

            <button
              className="liquid-btn"
              onClick={() => setModelMenuOpen((v) => !v)}
              style={{
                borderRadius: 6,
                padding: "5px 9px",
                fontSize: 11.5,
                whiteSpace: "nowrap",
                maxWidth: 155,
                overflow: "hidden",
              }}
            >
              <Sparkles size={11} style={{ flexShrink: 0 }} />
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {aiSettings.selectedModel || "Модель"}
              </span>
              <ChevronDown size={11} style={{ flexShrink: 0 }} />
            </button>

            {modelMenuOpen && (
              <div
                className="glass-panel"
                style={{
                  position: "absolute",
                  bottom: "calc(100% + 8px)",
                  left: 0,
                  width: 250,
                  maxHeight: 240,
                  borderRadius: 8,
                  padding: 8,
                  zIndex: 40,
                  display: "flex",
                  flexDirection: "column",
                  gap: 6,
                  background: "#0d0f14",
                  animation: "slideFadeUp 0.16s ease",
                }}
              >
                <input
                  className="liquid-input"
                  value={modelFilter}
                  onChange={(e) => setModelFilter(e.target.value)}
                  placeholder="Поиск модели..."
                  style={{ padding: "5px 8px", fontSize: 12 }}
                />
                <div style={{ overflowY: "auto", display: "flex", flexDirection: "column", gap: 3 }}>
                  {modelOptions
                    .filter((m) => m.toLowerCase().includes(modelFilter.toLowerCase()))
                    .map((m) => (
                      <button
                        key={m}
                        className={`liquid-btn ${m === aiSettings.selectedModel ? "active-nav" : ""}`}
                        onClick={() => {
                          onChangeAiSettings({ ...aiSettings, selectedModel: m });
                          setModelMenuOpen(false);
                        }}
                        style={{ justifyContent: "space-between", fontSize: 12, padding: "5px 8px" }}
                      >
                        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{m}</span>
                        {m === aiSettings.selectedModel && <Check size={12} />}
                      </button>
                    ))}
                </div>
              </div>
            )}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
            <div className="nav-dock" style={{ padding: 2, borderRadius: 6 }}>
              {(["agent", "plan", "ask"] as const).map((m) => (
                <button
                  key={m}
                  className={`liquid-btn ${agentMode === m ? "active-nav" : ""}`}
                  onClick={() => setAgentMode(m)}
                  style={{ padding: "3px 7px", fontSize: 11, textTransform: "capitalize", borderRadius: 4, border: "none" }}
                >
                  {m}
                </button>
              ))}
            </div>

            {busy ? (
              <div style={{ display: "flex", gap: 4 }}>
                <button
                  className="liquid-btn"
                  style={{ padding: "4px 8px", fontSize: 11 }}
                  onClick={() => {
                    const next = !paused;
                    setPaused(next);
                    pausedRef.current = next;
                  }}
                  title={paused ? "Продолжить задачу" : "Пауза"}
                >
                  {paused ? "Resume" : "Pause"}
                </button>
                <button
                  className="ag-send-btn"
                  style={{ background: "rgba(239, 68, 68, 0.85)" }}
                  onClick={() => {
                    cancelledRef.current = true;
                    pausedRef.current = false;
                    setPaused(false);
                    activeReqRef.current = null;
                    setBusy(false);
                  }}
                  title="Остановить агента"
                >
                  <Square size={13} />
                </button>
              </div>
            ) : (
              <button
                className="ag-send-btn"
                disabled={!input.trim() || !aiSettings.selectedModel.trim()}
                onClick={() => void handleSend()}
                title="Отправить"
              >
                <ArrowRight size={16} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
