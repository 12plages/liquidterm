use shared_types::RegisteredCommand;

pub struct CommandRegistry {
    commands: Vec<RegisteredCommand>,
}

impl Default for CommandRegistry {
    fn default() -> Self {
        Self::new()
    }
}

impl CommandRegistry {
    pub fn new() -> Self {
        let commands = vec![
            cmd("dashboard", "dashboard", &["/dashboard", "lt dashboard"], "Open Command Dashboard", "Workspace", &["dashboard"], Some("dashboard")),
            cmd("help", "help", &["/help", "lt help"], "Show command help", "General", &["help"], Some("dashboard")),
            cmd("settings", "settings", &["/settings", "lt settings", ":settings"], "Open application settings", "Settings", &["settings", "settings graphics"], Some("settings")),
            cmd("settings.ai", "settings ai", &["/settings ai"], "Open AI settings", "Settings", &["settings ai"], Some("settings:ai")),
            cmd("settings.graphics", "settings graphics", &["/settings graphics"], "Open Liquid Glass graphics settings", "Settings", &["settings graphics"], Some("settings:graphics")),
            cmd("settings.security", "settings security", &["/settings security"], "Open Obsidian Security permissions", "Settings", &["settings security"], Some("settings:security")),
            cmd("ai", "ai", &["/ai", "lt ai"], "Open Obsidian AI Agent panel", "AI", &["ai"], Some("agent")),
            cmd("ai.reset", "ai reset", &["/ai reset"], "Start a new AI conversation", "AI", &["ai reset"], Some("agent:reset")),
            cmd("ai.stop", "ai stop", &["/ai stop"], "Stop an active AI task", "AI", &["ai stop"], Some("agent:stop")),
            cmd("models", "models", &["/models", "lt models"], "Open AI model manager", "AI", &["models", "models list"], Some("models")),
            cmd("models.list", "models list", &["/models list"], "List discovered AI models", "AI", &["models list"], Some("models")),
            cmd("models.refresh", "models refresh", &["/models refresh"], "Refresh provider model discovery", "AI", &["models refresh"], Some("models:refresh")),
            cmd("theme", "theme", &["/theme"], "Open theme settings", "Appearance", &["theme"], Some("settings:appearance")),
            cmd("glass", "glass", &["/glass"], "Open Liquid Glass Engine settings", "Appearance", &["glass", "glass reset"], Some("settings:graphics")),
            cmd("sysinfo", "sysinfo", &["/sysinfo", "lt sysinfo"], "Display real system information", "System", &["sysinfo"], Some("system")),
            cmd("monitor", "monitor", &["/monitor", "lt monitor"], "Open resource monitor", "System", &["monitor"], Some("system")),
            cmd("network", "network", &["/network", "lt network"], "Open network diagnostics toolkit", "Network", &["network", "network diagnose"], Some("network")),
            cmd("tasks", "tasks", &["/tasks", "lt tasks"], "Open process manager", "System", &["tasks"], Some("system:processes")),
            cmd("files", "files", &["/files", "lt files"], "Open integrated file explorer", "Workspace", &["files"], Some("files")),
            cmd("history", "history", &["/history", "lt history"], "Open command history", "Terminal", &["history"], Some("history")),
            cmd("performance", "performance", &["/performance"], "Open Adaptive Performance Engine settings", "Performance", &["performance ultra", "performance gaming"], Some("settings:performance")),
            cmd("about", "about", &["/about", "lt about"], "Show LiquidTerm Obsidian Edition information", "General", &["about"], Some("about")),
        ];
        Self { commands }
    }

    pub fn list(&self) -> &[RegisteredCommand] {
        &self.commands
    }

    pub fn search(&self, query: &str) -> Vec<RegisteredCommand> {
        let q = query.trim().to_lowercase();
        if q.is_empty() {
            return self.commands.clone();
        }
        self.commands
            .iter()
            .filter(|c| {
                c.name.to_lowercase().contains(&q)
                    || c.description.to_lowercase().contains(&q)
                    || c.category.to_lowercase().contains(&q)
                    || c.aliases.iter().any(|a| a.to_lowercase().contains(&q))
            })
            .cloned()
            .collect()
    }

    pub fn resolve_explicit(&self, input: &str) -> Option<RegisteredCommand> {
        let trimmed = input.trim();
        let normalized = trimmed
            .strip_prefix('/')
            .or_else(|| trimmed.strip_prefix(':'))
            .or_else(|| trimmed.strip_prefix("lt "))
            .map(str::trim)?;

        self.commands
            .iter()
            .find(|c| c.name.eq_ignore_ascii_case(normalized))
            .cloned()
    }
}

fn cmd(
    id: &str,
    name: &str,
    aliases: &[&str],
    description: &str,
    category: &str,
    examples: &[&str],
    panel_target: Option<&str>,
) -> RegisteredCommand {
    RegisteredCommand {
        id: id.to_string(),
        name: name.to_string(),
        aliases: aliases.iter().map(|s| (*s).to_string()).collect(),
        description: description.to_string(),
        category: category.to_string(),
        examples: examples.iter().map(|s| (*s).to_string()).collect(),
        panel_target: panel_target.map(str::to_string),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn resolves_explicit_prefix_commands_without_intercepting_shell() {
        let reg = CommandRegistry::new();
        assert!(reg.resolve_explicit("/settings").is_some());
        assert!(reg.resolve_explicit("lt sysinfo").is_some());
        assert!(reg.resolve_explicit(":settings").is_some());
        assert!(reg.resolve_explicit("git status").is_none());
    }
}
