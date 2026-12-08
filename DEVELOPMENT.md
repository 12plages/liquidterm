# DEVELOPMENT.md — LiquidTerm Obsidian Edition

## Среда разработки (инспекция)
- **OS**: Windows 11 (NT 10.0.26300.0)
- **Rust**: `rustc 1.100.1`, `cargo 1.100.1`, target `x86_64-pc-windows-msvc`
- **Node.js**: `v26.14.0`, `npm.cmd 11.21.3` (политика PowerShell блокирует `npm.ps1`, используется `npm.cmd`)
- **WebView2**: `158.0.4370.61`
- **Обнаруженные оболочки**: Windows PowerShell 5.1, CMD, WSL
- **Git**: отсутствует в `PATH`

## Статус фаз и матрица функций

| Фаза | Область | Статус | Реализация | Валидация |
|---|---|---|---|---|
| Phase 1 | Foundation, Cargo Workspace, Tauri 2, React/TS | Tested | `Cargo.toml`, `src-tauri/`, `frontend/` | `tsc --noEmit && vite build` (OK, 2.35s), `cargo check -p liquidterm` (OK, 6.60s) |
| Phase 2 | ConPTY & xterm.js & Shell Discovery | Tested | `crates/terminal-core`, `crates/shell-engine`, `frontend/src/terminal/` | `cargo test`: `spawns_real_cmd_and_receives_output`, `default_shell_is_available`, `discovers_at_least_one_windows_shell` (OK) |
| Phase 3 | Workspace, Tabs, Command Registry & Dashboard | Tested (Base) | `crates/command-engine`, `frontend/src/app/App.tsx` | `cargo test`: `resolves_explicit_prefix_commands_without_intercepting_shell` (OK) |
| Phase 4 | Liquid Glass Engine (WebGL 2 GLSL + Obsidian UI) | Implemented (Base) | `frontend/src/glass-engine/AuroraCanvas.tsx`, `obsidian.css` | Сборка фронтенда (OK); интеграция Glisse в плане |
| Phase 5 | Storage (SQLite + TOML) & Settings | Tested (Base) | `crates/storage-engine` | `cargo test`: `persists_config_and_command_history` (OK) |
| Phase 6 | AI Model Engine & Auto-Discovery | Tested (Base) | `crates/model-engine` | `cargo test`: `normalizes_openai_and_ollama_endpoints_without_double_v1` (OK) |
| Phase 7 | Obsidian Security Engine | Tested (Base) | `crates/security-engine` | `cargo test`: 3/3 passed (`custom_mode_defaults_to_require_approval`, `read_only_blocks_writes_and_execution`, `redacts_api_keys`) |
| Phase 8 | Obsidian AI Agent Harness | Tested (Base) | `crates/agent-harness` | `cargo test`: `ask_mode_never_allows_terminal_execution` (OK) |
| Phase 9 | Attachments, Indexing & MCP | Planned | — | — |
| Phase 10 | System & Network Toolkits | Tested (Base) | `crates/system-engine`, `crates/network-engine` | `cargo test`: `collects_real_system_snapshot`, `parses_english_and_russian_ping_latency` (OK) |
| Phase 11 | WASM Plugins & Adaptive Performance | Planned | — | — |
| Phase 12 | Liquid Welcome Engine, Installer & Releases | Planned | — | — |
| Phase 13 | Final Audit & Benchmarks | Planned | — | — |

## Ограничения и заметки
- `Glisse` (`0kzh/glisse`) требует проверки доступности пакета при наличии сетевого доступа; базовый слой рендеринга реализован на WebGL 2 GLSL (`AuroraCanvas.tsx`) с единой конфигурацией `GlassSettings`.
- Windows Credential Manager для хранения API-ключей и полная интеграция CodeMirror 6 запланированы на следующие итерации.
