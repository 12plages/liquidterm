import { useEffect, useRef, useState } from "react";
import { EditorState } from "@codemirror/state";
import { EditorView, keymap, placeholder } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import {
  autocompletion,
  type CompletionContext,
  type CompletionResult,
} from "@codemirror/autocomplete";
import { Play, Sparkles } from "lucide-react";

const KNOWN_COMMANDS = [
  "git",
  "cargo",
  "npm",
  "npx",
  "node",
  "powershell",
  "pwsh",
  "Get-ChildItem",
  "Get-Process",
  "Get-Service",
  "Get-NetAdapter",
  "Set-Location",
  "Clear-Host",
  "dashboard",
  "settings",
  "monitor",
  "network",
  "files",
  "docker",
  "python",
  "pip",
  "rustc",
  "code",
];

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

function findCorrections(input: string): string[] {
  const firstWord = input.trim().split(/\s+/)[0];
  if (!firstWord || firstWord.length < 2) return [];
  const lower = firstWord.toLowerCase();
  if (KNOWN_COMMANDS.some((c) => c.toLowerCase() === lower)) return [];

  return KNOWN_COMMANDS.map((cmd) => ({
    cmd,
    dist: levenshtein(lower, cmd.toLowerCase()),
  }))
    .filter((x) => x.dist > 0 && x.dist <= Math.max(2, Math.floor(firstWord.length / 2)))
    .sort((a, b) => a.dist - b.dist)
    .slice(0, 3)
    .map((x) => x.cmd);
}

interface SmartCommandEditorProps {
  suggestions: string[];
  onExecute: (command: string) => void;
  onAskAi?: (command: string) => void;
}

export function SmartCommandEditor({
  suggestions,
  onExecute,
  onAskAi,
}: SmartCommandEditorProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const suggestionsRef = useRef<string[]>(suggestions);
  const onExecuteRef = useRef(onExecute);
  const onAskAiRef = useRef(onAskAi);
  const [corrections, setCorrections] = useState<string[]>([]);

  suggestionsRef.current = suggestions;
  onExecuteRef.current = onExecute;
  onAskAiRef.current = onAskAi;

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;

    const completionSource = (
      context: CompletionContext,
    ): CompletionResult | null => {
      const word = context.matchBefore(/[\w\-/.:]+/);
      if (!word || (word.from === word.to && !context.explicit)) return null;
      const q = word.text.toLowerCase();
      const options = suggestionsRef.current
        .filter((s) => s.toLowerCase().includes(q))
        .slice(0, 12)
        .map((label) => ({ label, type: "keyword" }));
      if (options.length === 0) return null;
      return { from: word.from, options };
    };

    const submitKeymap = keymap.of([
      {
        key: "Enter",
        run: (view) => {
          const text = view.state.doc.toString().trim();
          if (text.length > 0) {
            onExecuteRef.current(text);
            view.dispatch({
              changes: { from: 0, to: view.state.doc.length, insert: "" },
            });
          }
          return true;
        },
      },
      {
        key: "Mod-k",
        run: (view) => {
          const text = view.state.doc.toString().trim();
          if (onAskAiRef.current) {
            onAskAiRef.current(text || "Помоги составить команду PowerShell");
          }
          return true;
        },
      },
    ]);

    const theme = EditorView.theme(
      {
        "&": {
          backgroundColor: "rgba(16, 16, 21, 0.72)",
          color: "#f0f0f5",
          fontSize: "13px",
          fontFamily: "'Cascadia Code', 'JetBrains Mono', Consolas, monospace",
          borderRadius: "10px",
          border: "1px solid rgba(192, 192, 206, 0.18)",
        },
        ".cm-content": {
          padding: "8px 10px",
          caretColor: "#e5e5ef",
        },
        ".cm-focused": {
          outline: "none",
        },
        ".cm-tooltip-autocomplete": {
          backgroundColor: "#19191f",
          border: "1px solid rgba(192, 192, 206, 0.25)",
          color: "#f0f0f5",
        },
      },
      { dark: true },
    );

    const state = EditorState.create({
      doc: "",
      extensions: [
        history(),
        submitKeymap,
        keymap.of([...defaultKeymap, ...historyKeymap]),
        autocompletion({ override: [completionSource] }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            setCorrections(findCorrections(update.state.doc.toString()));
          }
        }),
        placeholder("Smart Command Editor (CodeMirror 6) — Enter выполнить, Shift+Enter новая строка..."),
        theme,
      ],
    });

    const view = new EditorView({ state, parent: el });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
  }, []);

  const handleClickRun = () => {
    const view = viewRef.current;
    if (!view) return;
    const text = view.state.doc.toString().trim();
    if (text.length > 0) {
      onExecute(text);
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: "" },
      });
    }
  };

  const applyCorrection = (correctedCmd: string) => {
    const view = viewRef.current;
    if (!view) return;
    const full = view.state.doc.toString();
    const rest = full.trim().split(/\s+/).slice(1).join(" ");
    const nextDoc = rest ? `${correctedCmd} ${rest}` : `${correctedCmd} `;
    view.dispatch({
      changes: { from: 0, to: full.length, insert: nextDoc },
      selection: { anchor: nextDoc.length },
    });
    setCorrections([]);
    view.focus();
  };

  return (
    <div style={{ position: "relative" }}>
      {corrections.length > 0 && (
        <div
          style={{
            position: "absolute",
            bottom: "100%",
            left: 10,
            marginBottom: 6,
            padding: "6px 10px",
            borderRadius: 8,
            background: "#111318",
            border: "1px solid #303645",
            display: "flex",
            alignItems: "center",
            gap: 6,
            zIndex: 30,
            animation: "slideFadeUp 0.14s ease",
          }}
        >
          <span style={{ fontSize: 11.5, color: "var(--text-muted)" }}>Автоисправление:</span>
          {corrections.map((cmd) => (
            <button
              key={cmd}
              className="liquid-btn active-nav"
              style={{ padding: "3px 9px", fontSize: 12, fontFamily: "var(--font-mono)" }}
              onClick={() => applyCorrection(cmd)}
            >
              {cmd}
            </button>
          ))}
        </div>
      )}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "8px 10px",
          borderTop: "1px solid var(--glass-border)",
          background: "rgba(16, 16, 21, 0.55)",
        }}
      >
      <div ref={hostRef} style={{ flex: 1, minWidth: 0 }} />
      {onAskAi && (
        <button
          className="liquid-btn"
          onClick={() => {
            const text = viewRef.current?.state.doc.toString().trim() ?? "";
            onAskAi(text ? `Исправь или объясни команду: ${text}` : "Помоги с командой PowerShell");
          }}
          title="Исправить / сгенерировать с AI (Ctrl+K)"
        >
          <Sparkles size={13} color="#6e9bff" />
          <span>AI</span>
        </button>
      )}
      <button
        className="liquid-btn"
        onClick={handleClickRun}
        title="Выполнить команду в активной сессии"
      >
        <Play size={13} />
        <span>Run</span>
      </button>
      </div>
    </div>
  );
}
