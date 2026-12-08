use serde::{Deserialize, Serialize};
use std::path::Path;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum FsError {
    #[error("IO error: {0}")]
    Io(#[from] std::io::Error),
    #[error("Path does not exist: {0}")]
    NotFound(String),
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FileEntry {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub size_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GitStatusSummary {
    pub available: bool,
    pub branch: Option<String>,
    pub changed_files: Vec<String>,
}

pub fn list_directory(path: &str, include_hidden: bool) -> Result<Vec<FileEntry>, FsError> {
    let dir = Path::new(path);
    if !dir.exists() {
        return Err(FsError::NotFound(path.to_string()));
    }
    let mut entries = Vec::new();
    for item in std::fs::read_dir(dir)? {
        let item = item?;
        let name = item.file_name().to_string_lossy().to_string();
        if !include_hidden && name.starts_with('.') {
            continue;
        }
        let meta = item.metadata()?;
        entries.push(FileEntry {
            name,
            path: item.path().to_string_lossy().to_string(),
            is_dir: meta.is_dir(),
            size_bytes: if meta.is_dir() { 0 } else { meta.len() },
        });
    }
    entries.sort_by(|a, b| b.is_dir.cmp(&a.is_dir).then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase())));
    Ok(entries)
}

pub fn read_text_file(path: &str, max_bytes: usize) -> Result<String, FsError> {
    let bytes = std::fs::read(path)?;
    let slice = &bytes[..bytes.len().min(max_bytes.min(512 * 1024))];
    Ok(String::from_utf8_lossy(slice).to_string())
}

pub fn write_text_file(path: &str, content: &str) -> Result<(), FsError> {
    std::fs::write(path, content.as_bytes())?;
    Ok(())
}

pub fn inspect_git_status(dir: &str) -> GitStatusSummary {
    let branch_out = std::process::Command::new("git")
        .args(["rev-parse", "--abbrev-ref", "HEAD"])
        .current_dir(dir)
        .output();

    let Ok(branch_out) = branch_out else {
        return GitStatusSummary {
            available: false,
            branch: None,
            changed_files: vec![],
        };
    };

    if !branch_out.status.success() {
        return GitStatusSummary {
            available: true,
            branch: None,
            changed_files: vec![],
        };
    }

    let branch = String::from_utf8_lossy(&branch_out.stdout).trim().to_string();
    let status_out = std::process::Command::new("git")
        .args(["status", "--short"])
        .current_dir(dir)
        .output()
        .ok()
        .map(|o| {
            String::from_utf8_lossy(&o.stdout)
                .lines()
                .map(str::to_string)
                .collect::<Vec<_>>()
        })
        .unwrap_or_default();

    GitStatusSummary {
        available: true,
        branch: Some(branch),
        changed_files: status_out,
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GrepMatch {
    pub path: String,
    pub line: usize,
    pub text: String,
}

pub fn grep_search(root: &str, query: &str, max_results: usize) -> Result<Vec<GrepMatch>, FsError> {
    let q = query.to_lowercase();
    if q.is_empty() {
        return Ok(vec![]);
    }
    let mut matches = Vec::new();
    let mut stack = vec![std::path::PathBuf::from(root)];
    let limit = max_results.min(100);

    while let Some(dir) = stack.pop() {
        if matches.len() >= limit {
            break;
        }
        let Ok(entries) = std::fs::read_dir(&dir) else {
            continue;
        };
        for entry in entries.flatten() {
            let path = entry.path();
            let name = entry.file_name().to_string_lossy().to_string();
            if name.starts_with('.') || name == "node_modules" || name == "target" || name == "dist" {
                continue;
            }
            if path.is_dir() {
                stack.push(path);
            } else if path.is_file() {
                if let Ok(meta) = entry.metadata() {
                    if meta.len() > 256 * 1024 {
                        continue;
                    }
                }
                if let Ok(content) = std::fs::read_to_string(&path) {
                    for (idx, line) in content.lines().enumerate() {
                        if line.to_lowercase().contains(&q) {
                            matches.push(GrepMatch {
                                path: path.to_string_lossy().to_string(),
                                line: idx + 1,
                                text: line.trim().chars().take(160).collect(),
                            });
                            if matches.len() >= limit {
                                break;
                            }
                        }
                    }
                }
            }
        }
    }
    Ok(matches)
}

pub fn edit_file_patch(path: &str, target: &str, replacement: &str) -> Result<String, FsError> {
    let original = std::fs::read_to_string(path)?;
    if !original.contains(target) {
        return Err(FsError::NotFound(format!(
            "Target text not found in {}",
            path
        )));
    }
    let updated = original.replacen(target, replacement, 1);
    std::fs::write(path, updated.as_bytes())?;
    Ok(original)
}

pub fn find_by_name(root: &str, pattern: &str, max_results: usize) -> Result<Vec<String>, FsError> {
    let q = pattern.to_lowercase();
    let mut found = Vec::new();
    let mut stack = vec![std::path::PathBuf::from(root)];
    let limit = max_results.min(100);

    while let Some(dir) = stack.pop() {
        if found.len() >= limit {
            break;
        }
        let Ok(entries) = std::fs::read_dir(&dir) else {
            continue;
        };
        for entry in entries.flatten() {
            let path = entry.path();
            let name = entry.file_name().to_string_lossy().to_string();
            if name.starts_with('.') || name == "node_modules" || name == "target" || name == "dist" {
                continue;
            }
            if name.to_lowercase().contains(&q) {
                found.push(path.to_string_lossy().to_string());
                if found.len() >= limit {
                    break;
                }
            }
            if path.is_dir() {
                stack.push(path);
            }
        }
    }
    Ok(found)
}

pub fn git_diff(dir: &str) -> String {
    std::process::Command::new("git")
        .args(["diff", "--stat"])
        .current_dir(dir)
        .output()
        .ok()
        .map(|o| String::from_utf8_lossy(&o.stdout).to_string())
        .unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lists_and_reads_temp_file() {
        let dir = std::env::temp_dir().join("liquidterm-fs-test");
        let _ = std::fs::create_dir_all(&dir);
        let file = dir.join("sample.txt");
        write_text_file(file.to_str().unwrap(), "obsidian").expect("write");
        let entries = list_directory(dir.to_str().unwrap(), false).expect("list");
        assert!(entries.iter().any(|e| e.name == "sample.txt"));
        let text = read_text_file(file.to_str().unwrap(), 1024).expect("read");
        assert_eq!(text, "obsidian");
        let _ = std::fs::remove_dir_all(&dir);
    }
}
