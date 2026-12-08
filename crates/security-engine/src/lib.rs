use serde::{Deserialize, Serialize};
use shared_types::PermissionMode;
use std::collections::HashSet;
use std::path::{Path, PathBuf};
use thiserror::Error;

#[derive(Debug, Error)]
pub enum SecurityError {
    #[error("Action denied by security policy: {0}")]
    Denied(String),
    #[error("Path escapes authorized workspace boundary: {0}")]
    PathEscape(String),
    #[error("Invalid path: {0}")]
    InvalidPath(String),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ToolCapability {
    FileRead,
    FileWrite,
    FileDelete,
    TerminalExecute,
    SystemInspect,
    NetworkInspect,
    SettingsModify,
    ExternalAiSend,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PolicyDecision {
    Allow,
    RequireApproval,
    Deny,
}

#[derive(Debug, Clone)]
pub struct SecurityPolicy {
    pub mode: PermissionMode,
    pub workspace_root: Option<PathBuf>,
    pub custom_allowed: HashSet<ToolCapability>,
    pub custom_denied: HashSet<ToolCapability>,
}

impl Default for SecurityPolicy {
    fn default() -> Self {
        Self {
            mode: PermissionMode::Custom,
            workspace_root: None,
            custom_allowed: HashSet::new(),
            custom_denied: HashSet::new(),
        }
    }
}

impl SecurityPolicy {
    pub fn evaluate(&self, cap: ToolCapability) -> PolicyDecision {
        match self.mode {
            PermissionMode::ReadOnly => match cap {
                ToolCapability::FileRead
                | ToolCapability::SystemInspect
                | ToolCapability::NetworkInspect => PolicyDecision::Allow,
                _ => PolicyDecision::Deny,
            },
            PermissionMode::Ask => PolicyDecision::RequireApproval,
            PermissionMode::Smart => match cap {
                ToolCapability::FileRead
                | ToolCapability::SystemInspect
                | ToolCapability::NetworkInspect => PolicyDecision::Allow,
                ToolCapability::FileDelete | ToolCapability::TerminalExecute => {
                    PolicyDecision::RequireApproval
                }
                _ => PolicyDecision::RequireApproval,
            },
            PermissionMode::Workspace => match cap {
                ToolCapability::FileRead | ToolCapability::FileWrite => PolicyDecision::Allow,
                _ => PolicyDecision::RequireApproval,
            },
            PermissionMode::FullAccess => match cap {
                ToolCapability::FileDelete => PolicyDecision::RequireApproval,
                _ => PolicyDecision::Allow,
            },
            PermissionMode::Custom => {
                if self.custom_denied.contains(&cap) {
                    PolicyDecision::Deny
                } else if self.custom_allowed.contains(&cap) {
                    PolicyDecision::Allow
                } else {
                    // Unconfigured permissions default to explicit approval
                    PolicyDecision::RequireApproval
                }
            }
        }
    }

    /// Resolves canonical path and enforces workspace boundary.
    pub fn validate_workspace_path(&self, target: &Path) -> Result<PathBuf, SecurityError> {
        let root = self
            .workspace_root
            .as_ref()
            .ok_or_else(|| SecurityError::Denied("No workspace root configured".into()))?;

        let canon_root = std::fs::canonicalize(root)
            .map_err(|e| SecurityError::InvalidPath(format!("Workspace root: {}", e)))?;

        let canon_target = std::fs::canonicalize(target)
            .map_err(|e| SecurityError::InvalidPath(format!("Target path: {}", e)))?;

        if !canon_target.starts_with(&canon_root) {
            return Err(SecurityError::PathEscape(
                canon_target.to_string_lossy().to_string(),
            ));
        }

        Ok(canon_target)
    }
}

/// Redacts common secret patterns from logs and displayed output.
pub fn redact_secrets(input: &str) -> String {
    let mut out = input.to_string();
    for prefix in ["sk-", "sk-or-", "ghp_", "gho_", "Bearer "] {
        let mut search_from = 0;
        while let Some(idx) = out[search_from..].find(prefix) {
            let start = search_from + idx + prefix.len();
            let end = out[start..]
                .find(|c: char| c.is_whitespace() || c == '"' || c == '\'' || c == ',' || c == '}')
                .map(|rel| start + rel)
                .unwrap_or(out.len());
            if end > start + 4 {
                out.replace_range(start..end, "[REDACTED]");
                search_from = start + "[REDACTED]".len();
            } else {
                search_from = end;
            }
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn custom_mode_defaults_to_require_approval() {
        let policy = SecurityPolicy::default();
        assert_eq!(policy.mode, PermissionMode::Custom);
        assert_eq!(
            policy.evaluate(ToolCapability::TerminalExecute),
            PolicyDecision::RequireApproval
        );
    }

    #[test]
    fn read_only_blocks_writes_and_execution() {
        let policy = SecurityPolicy {
            mode: PermissionMode::ReadOnly,
            ..Default::default()
        };
        assert_eq!(policy.evaluate(ToolCapability::FileRead), PolicyDecision::Allow);
        assert_eq!(policy.evaluate(ToolCapability::FileWrite), PolicyDecision::Deny);
        assert_eq!(
            policy.evaluate(ToolCapability::TerminalExecute),
            PolicyDecision::Deny
        );
    }

    #[test]
    fn redacts_api_keys() {
        let raw = "Authorization: Bearer sk-or-v1-1234567890abcdef token";
        let redacted = redact_secrets(raw);
        assert!(!redacted.contains("1234567890abcdef"));
        assert!(redacted.contains("[REDACTED]"));
    }
}
