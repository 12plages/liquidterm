use shared_types::{ShellKind, ShellProfile};
use std::env;
use std::path::{Path, PathBuf};

fn find_in_path(binary: &str) -> Option<PathBuf> {
    let path_var = env::var_os("PATH")?;
    for dir in env::split_paths(&path_var) {
        let candidate = dir.join(binary);
        if candidate.is_file() {
            return Some(candidate);
        }
    }
    None
}

fn first_existing(candidates: &[&str]) -> Option<String> {
    for c in candidates {
        if Path::new(c).is_file() {
            return Some((*c).to_string());
        }
        if let Some(found) = find_in_path(c) {
            return Some(found.to_string_lossy().to_string());
        }
    }
    None
}

/// Discovers real installed shells on Windows.
pub fn discover_shells() -> Vec<ShellProfile> {
    let mut profiles = Vec::new();

    // PowerShell 7 (pwsh)
    let pwsh_path = first_existing(&[
        "pwsh.exe",
        r"C:\Program Files\PowerShell\7\pwsh.exe",
    ]);
    let has_pwsh = pwsh_path.is_some();
    profiles.push(ShellProfile {
        id: "pwsh7".to_string(),
        name: "PowerShell 7".to_string(),
        kind: ShellKind::PowerShell7,
        executable: pwsh_path.unwrap_or_else(|| "pwsh.exe".to_string()),
        args: vec!["-NoLogo".to_string()],
        working_dir: None,
        available: has_pwsh,
        is_default: has_pwsh,
    });

    // Windows PowerShell 5.1
    let ps5_path = first_existing(&[
        r"C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe",
        "powershell.exe",
    ]);
    let has_ps5 = ps5_path.is_some();
    profiles.push(ShellProfile {
        id: "powershell5".to_string(),
        name: "Windows PowerShell 5.1".to_string(),
        kind: ShellKind::PowerShell5,
        executable: ps5_path.unwrap_or_else(|| "powershell.exe".to_string()),
        args: vec!["-NoLogo".to_string()],
        working_dir: None,
        available: has_ps5,
        is_default: !has_pwsh && has_ps5,
    });

    // Command Prompt (cmd.exe)
    let cmd_path = first_existing(&[r"C:\Windows\System32\cmd.exe", "cmd.exe"]);
    let has_cmd = cmd_path.is_some();
    profiles.push(ShellProfile {
        id: "cmd".to_string(),
        name: "Command Prompt".to_string(),
        kind: ShellKind::Cmd,
        executable: cmd_path.unwrap_or_else(|| "cmd.exe".to_string()),
        args: vec![],
        working_dir: None,
        available: has_cmd,
        is_default: !has_pwsh && !has_ps5 && has_cmd,
    });

    // WSL
    let wsl_path = first_existing(&[r"C:\Windows\System32\wsl.exe", "wsl.exe"]);
    profiles.push(ShellProfile {
        id: "wsl".to_string(),
        name: "WSL".to_string(),
        kind: ShellKind::Wsl,
        executable: wsl_path.clone().unwrap_or_else(|| "wsl.exe".to_string()),
        args: vec![],
        working_dir: None,
        available: wsl_path.is_some(),
        is_default: false,
    });

    // Git Bash
    let git_bash = first_existing(&[
        r"C:\Program Files\Git\bin\bash.exe",
        r"C:\Program Files (x86)\Git\bin\bash.exe",
    ]);
    profiles.push(ShellProfile {
        id: "git-bash".to_string(),
        name: "Git Bash".to_string(),
        kind: ShellKind::GitBash,
        executable: git_bash.clone().unwrap_or_else(|| "bash.exe".to_string()),
        args: vec!["--login".to_string(), "-i".to_string()],
        working_dir: None,
        available: git_bash.is_some(),
        is_default: false,
    });

    // Python REPL
    let python = first_existing(&["python.exe", "python3.exe"]);
    profiles.push(ShellProfile {
        id: "python".to_string(),
        name: "Python REPL".to_string(),
        kind: ShellKind::PythonRepl,
        executable: python.clone().unwrap_or_else(|| "python.exe".to_string()),
        args: vec!["-i".to_string()],
        working_dir: None,
        available: python.is_some(),
        is_default: false,
    });

    // Node.js REPL
    let node = first_existing(&["node.exe", r"C:\Program Files\nodejs\node.exe"]);
    profiles.push(ShellProfile {
        id: "node".to_string(),
        name: "Node.js REPL".to_string(),
        kind: ShellKind::NodeRepl,
        executable: node.clone().unwrap_or_else(|| "node.exe".to_string()),
        args: vec![],
        working_dir: None,
        available: node.is_some(),
        is_default: false,
    });

    profiles
}

pub fn default_shell() -> Option<ShellProfile> {
    let shells = discover_shells();
    shells
        .iter()
        .find(|s| s.is_default && s.available)
        .or_else(|| shells.iter().find(|s| s.available))
        .cloned()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn discovers_at_least_one_windows_shell() {
        let shells = discover_shells();
        assert!(!shells.is_empty());
        assert!(
            shells.iter().any(|s| s.available),
            "Expected at least one available shell on Windows"
        );
    }

    #[test]
    fn default_shell_is_available() {
        let def = default_shell().expect("default shell should exist");
        assert!(def.available);
    }
}
