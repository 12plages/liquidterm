import { useEffect, useRef } from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import "@xterm/xterm/css/xterm.css";
import { api } from "../services/tauri";

interface TerminalViewProps {
  sessionId: string;
  active: boolean;
}

export function TerminalView({ sessionId, active }: TerminalViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitRef = useRef<FitAddon | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const term = new Terminal({
      cursorBlink: true,
      cursorStyle: "bar",
      fontFamily: "'JetBrains Mono', 'Cascadia Mono', Consolas, monospace",
      fontSize: 13.5,
      lineHeight: 1.42,
      allowTransparency: true,
      theme: {
        background: "#0a0b0e00",
        foreground: "#eef0f6",
        cursor: "#38bdf8",
        selectionBackground: "rgba(56, 189, 248, 0.24)",
        black: "#0f1116",
        brightBlack: "#646c80",
        blue: "#38bdf8",
        magenta: "#c084fc",
        cyan: "#2dd4bf",
        green: "#34d399",
        yellow: "#fbbf24",
        red: "#fb7185",
        white: "#eef0f6",
      },
    });

    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(el);
    fit.fit();

    termRef.current = term;
    fitRef.current = fit;

    const disposable = term.onData((data) => {
      void api.writeTerminalInput(sessionId, data);
    });

    const onResize = () => {
      fit.fit();
      void api.resizeTerminal(sessionId, term.cols, term.rows);
    };

    const observer = new ResizeObserver(onResize);
    observer.observe(el);

    let unlisten: (() => void) | undefined;
    void api.onTerminalOutput((ev) => {
      if (ev.session_id === sessionId) {
        term.write(ev.data);
      }
    }).then((fn) => {
      unlisten = fn;
    });

    return () => {
      disposable.dispose();
      observer.disconnect();
      if (unlisten) unlisten();
      term.dispose();
    };
  }, [sessionId]);

  useEffect(() => {
    if (active && fitRef.current && termRef.current) {
      fitRef.current.fit();
      termRef.current.focus();
    }
  }, [active]);

  return (
    <div
      ref={containerRef}
      style={{
        display: active ? "block" : "none",
        width: "100%",
        height: "100%",
        padding: "8px 12px",
      }}
    />
  );
}
