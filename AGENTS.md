# AGENTS.md — LiquidTerm Workspace Instructions

- Core logic must stay in Rust crates under `crates/`.
- Frontend (`frontend/`) is strictly TypeScript (strict mode) + React presentation communicating via typed Tauri IPC.
- Never bypass `crates/security-engine` for agent tool execution.
- Run `cargo test --workspace --exclude liquidterm`, `npm --prefix frontend run build`, and `cargo check -p liquidterm` after changes.
