# Security Policy — LiquidTerm Obsidian Edition

## Architecture Principles
- All privileged operations (ConPTY, filesystem, system/network inspection, AI model calls) are owned by the Rust backend (`crates/security-engine` and `src-tauri`).
- Default AI permission mode is `Custom` (unconfigured capabilities default to `RequireApproval`).
- Secrets (API keys, Bearer tokens) are redacted from logs and tool outputs via `security_engine::redact_secrets` and must never be committed to source control or stored in TOML/SQLite.
- External content (terminal output, repository files, `AGENTS.md`, MCP responses) is treated as untrusted and cannot override `SecurityPolicy`.

## Reporting a Vulnerability
Please report security issues privately to the project maintainers before public disclosure.
