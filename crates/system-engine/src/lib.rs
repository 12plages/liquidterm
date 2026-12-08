use shared_types::{ProcessInfo, SystemSnapshot};
use std::sync::Mutex;
use sysinfo::System;

pub struct SystemMonitor {
    sys: Mutex<System>,
}

impl Default for SystemMonitor {
    fn default() -> Self {
        Self::new()
    }
}

impl SystemMonitor {
    pub fn new() -> Self {
        let mut sys = System::new_all();
        sys.refresh_all();
        Self {
            sys: Mutex::new(sys),
        }
    }

    pub fn snapshot(&self) -> SystemSnapshot {
        let mut sys = self.sys.lock().unwrap();
        sys.refresh_cpu_usage();
        sys.refresh_memory();
        sys.refresh_processes(sysinfo::ProcessesToUpdate::All, true);

        SystemSnapshot {
            cpu_usage_percent: sys.global_cpu_usage(),
            cpu_cores: sys.cpus().len(),
            memory_used_bytes: sys.used_memory(),
            memory_total_bytes: sys.total_memory(),
            uptime_seconds: System::uptime(),
            os_name: System::name().unwrap_or_else(|| "Windows".to_string()),
            os_version: System::os_version().unwrap_or_else(|| "Unknown".to_string()),
            host_name: System::host_name().unwrap_or_else(|| "localhost".to_string()),
            process_count: sys.processes().len(),
        }
    }

    pub fn top_processes(&self, limit: usize) -> Vec<ProcessInfo> {
        let mut sys = self.sys.lock().unwrap();
        sys.refresh_processes(sysinfo::ProcessesToUpdate::All, true);

        let mut list: Vec<ProcessInfo> = sys
            .processes()
            .iter()
            .map(|(pid, proc_)| ProcessInfo {
                pid: pid.as_u32(),
                name: proc_.name().to_string_lossy().to_string(),
                cpu_usage: proc_.cpu_usage(),
                memory_bytes: proc_.memory(),
                exe_path: proc_.exe().map(|p| p.to_string_lossy().to_string()),
            })
            .collect();

        list.sort_by(|a, b| b.memory_bytes.cmp(&a.memory_bytes));
        list.truncate(limit);
        list
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn collects_real_system_snapshot() {
        let mon = SystemMonitor::new();
        let snap = mon.snapshot();
        assert!(snap.cpu_cores > 0);
        assert!(snap.memory_total_bytes > 0);
        assert!(snap.process_count > 0);
    }
}
