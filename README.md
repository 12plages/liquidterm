# LiquidTerm — Obsidian Edition

**Beyond the Terminal.**

Модульный Windows-терминал и интеллектуальное рабочее пространство с AI-агентом на базе **Rust + Tauri 2 + React/TypeScript + xterm.js + WebGL 2 GLSL**.

## Архитектура

- `crates/shared-types` — общие типизированные IPC-контракты.
- `crates/shell-engine` — обнаружение установленных оболочек Windows (PowerShell 7, Windows PowerShell 5.1, CMD, WSL, Git Bash, Python, Node.js).
- `crates/terminal-core` — реальный ConPTY-движок (`portable-pty`) с многопоточным чтением вывода и управлением сессиями.
- `crates/command-engine` — реестр встроенных команд и Command Dashboard.
- `crates/security-engine` — Obsidian Security Engine (режим `Custom` по умолчанию, проверка границ workspace, маскирование секретов).
- `crates/storage-engine` — SQLite (WAL) + атомарная запись TOML-конфигурации.
- `crates/system-engine` — реальный мониторинг CPU, RAM и процессов (`sysinfo`).
- `crates/network-engine` — реальный DNS lookup и Ping с парсингом EN/RU вывода Windows.
- `crates/model-engine` — провайдеры Ollama, OpenRouter и OpenAI-compatible + автообнаружение моделей.
- `crates/agent-harness` — Obsidian AI Agent Harness с обязательной проверкой прав.
- `src-tauri` — приложение Tauri 2 с типизированным IPC и стримингом событий PTY.
- `frontend` — React + TypeScript (strict) + xterm.js + WebGL 2 GLSL Aurora Flow.

## Лицензия

Apache License 2.0 — см. [LICENSE](LICENSE).
