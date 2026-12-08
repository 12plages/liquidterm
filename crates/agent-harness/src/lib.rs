use chrono::{DateTime, Utc};
use security_engine::{PolicyDecision, SecurityPolicy, ToolCapability};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AgentMode {
    Ask,
    Plan,
    Edit,
    Agent,
    Auto,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AgentTaskState {
    Idle,
    Planning,
    AwaitingApproval,
    Executing,
    Completed,
    Cancelled,
    Failed,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentTaskRecord {
    pub id: Uuid,
    pub prompt: String,
    pub mode: AgentMode,
    pub state: AgentTaskState,
    pub created_at: DateTime<Utc>,
}

pub struct ObsidianAgentHarness {
    pub policy: SecurityPolicy,
}

impl Default for ObsidianAgentHarness {
    fn default() -> Self {
        Self {
            policy: SecurityPolicy::default(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "tool", rename_all = "snake_case")]
pub enum AgentToolCall {
    ListDirectory { path: String },
    ReadFile { path: String, max_bytes: Option<usize> },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentToolResult {
    pub allowed: bool,
    pub decision: PolicyDecision,
    pub output: String,
}

impl ObsidianAgentHarness {
    pub fn check_tool_permission(&self, mode: AgentMode, cap: ToolCapability) -> PolicyDecision {
        // Interaction modes must never bypass the security permission engine.
        let base = self.policy.evaluate(cap);
        if matches!(mode, AgentMode::Ask | AgentMode::Plan) {
            match cap {
                ToolCapability::FileRead
                | ToolCapability::SystemInspect
                | ToolCapability::NetworkInspect => base,
                _ => PolicyDecision::Deny,
            }
        } else {
            base
        }
    }

    pub fn execute_tool(&self, mode: AgentMode, call: AgentToolCall) -> AgentToolResult {
        let decision = self.check_tool_permission(mode, ToolCapability::FileRead);
        if decision != PolicyDecision::Allow {
            return AgentToolResult {
                allowed: false,
                decision,
                output: "Operation requires explicit approval or is denied by Obsidian Security Engine.".to_string(),
            };
        }

        match call {
            AgentToolCall::ListDirectory { path } => {
                let p = std::path::Path::new(&path);
                let target = if self.policy.workspace_root.is_some() {
                    match self.policy.validate_workspace_path(p) {
                        Ok(valid) => valid,
                        Err(e) => {
                            return AgentToolResult {
                                allowed: false,
                                decision: PolicyDecision::Deny,
                                output: e.to_string(),
                            }
                        }
                    }
                } else {
                    p.to_path_buf()
                };

                match std::fs::read_dir(&target) {
                    Ok(entries) => {
                        let names: Vec<String> = entries
                            .filter_map(|e| e.ok())
                            .take(200)
                            .map(|e| e.file_name().to_string_lossy().to_string())
                            .collect();
                        AgentToolResult {
                            allowed: true,
                            decision,
                            output: names.join("\n"),
                        }
                    }
                    Err(e) => AgentToolResult {
                        allowed: true,
                        decision,
                        output: format!("Failed to read directory: {}", e),
                    },
                }
            }
            AgentToolCall::ReadFile { path, max_bytes } => {
                let p = std::path::Path::new(&path);
                let target = if self.policy.workspace_root.is_some() {
                    match self.policy.validate_workspace_path(p) {
                        Ok(valid) => valid,
                        Err(e) => {
                            return AgentToolResult {
                                allowed: false,
                                decision: PolicyDecision::Deny,
                                output: e.to_string(),
                            }
                        }
                    }
                } else {
                    p.to_path_buf()
                };

                match std::fs::read(&target) {
                    Ok(bytes) => {
                        let limit = max_bytes.unwrap_or(16_384).min(131_072);
                        let slice = &bytes[..bytes.len().min(limit)];
                        let text = security_engine::redact_secrets(&String::from_utf8_lossy(slice));
                        AgentToolResult {
                            allowed: true,
                            decision,
                            output: text,
                        }
                    }
                    Err(e) => AgentToolResult {
                        allowed: true,
                        decision,
                        output: format!("Failed to read file: {}", e),
                    },
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ask_mode_never_allows_terminal_execution() {
        let harness = ObsidianAgentHarness::default();
        assert_eq!(
            harness.check_tool_permission(AgentMode::Ask, ToolCapability::TerminalExecute),
            PolicyDecision::Deny
        );
    }
}
