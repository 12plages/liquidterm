#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    // Use a per-process WebView2 user data folder to prevent HRESULT 0x800700AA lock conflicts.
    if std::env::var_os("WEBVIEW2_USER_DATA_FOLDER").is_none() {
        let base = std::env::var_os("LOCALAPPDATA")
            .map(std::path::PathBuf::from)
            .unwrap_or_else(std::env::temp_dir);
        let path = base
            .join("LiquidTerm")
            .join(format!("WebView2-{}", std::process::id()));
        let _ = std::fs::create_dir_all(&path);
        std::env::set_var("WEBVIEW2_USER_DATA_FOLDER", path);
    }

    liquidterm_lib::run();
}
