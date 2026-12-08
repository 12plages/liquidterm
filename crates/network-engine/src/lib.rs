use serde::{Deserialize, Serialize};
use std::net::ToSocketAddrs;
use std::time::Instant;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum NetworkError {
    #[error("DNS resolution failed for {0}: {1}")]
    DnsFailed(String, String),
    #[error("Ping command failed: {0}")]
    PingFailed(String),
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DnsLookupResult {
    pub host: String,
    pub addresses: Vec<String>,
    pub elapsed_ms: u128,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PingResult {
    pub target: String,
    pub reachable: bool,
    pub latency_ms: Option<f64>,
    pub raw_output: String,
}

pub fn dns_lookup(host: &str) -> Result<DnsLookupResult, NetworkError> {
    let start = Instant::now();
    let addrs = (host, 80)
        .to_socket_addrs()
        .map_err(|e| NetworkError::DnsFailed(host.to_string(), e.to_string()))?;
    let mut unique = Vec::new();
    for a in addrs {
        let ip = a.ip().to_string();
        if !unique.contains(&ip) {
            unique.push(ip);
        }
    }
    Ok(DnsLookupResult {
        host: host.to_string(),
        addresses: unique,
        elapsed_ms: start.elapsed().as_millis(),
    })
}

pub async fn ping_once(target: &str) -> Result<PingResult, NetworkError> {
    let output = tokio::process::Command::new("ping")
        .args(["-n", "1", "-w", "1500", target])
        .output()
        .await
        .map_err(|e| NetworkError::PingFailed(e.to_string()))?;

    let raw = String::from_utf8_lossy(&output.stdout).to_string();
    let reachable = output.status.success();
    let latency_ms = parse_windows_ping_ms(&raw);

    Ok(PingResult {
        target: target.to_string(),
        reachable,
        latency_ms,
        raw_output: raw,
    })
}

fn parse_windows_ping_ms(output: &str) -> Option<f64> {
    for token in output.split_whitespace() {
        let lower = token.to_lowercase();
        if let Some(val) = lower
            .strip_prefix("time=")
            .or_else(|| lower.strip_prefix("time<"))
            .or_else(|| lower.strip_prefix("время="))
            .or_else(|| lower.strip_prefix("время<"))
        {
            let num = val.trim_end_matches("ms").trim_end_matches("мс");
            if let Ok(ms) = num.parse::<f64>() {
                return Some(ms);
            }
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_english_and_russian_ping_latency() {
        assert_eq!(
            parse_windows_ping_ms("Reply from 127.0.0.1: bytes=32 time<1ms TTL=128"),
            Some(1.0)
        );
        assert_eq!(
            parse_windows_ping_ms("Ответ от 127.0.0.1: число байт=32 время=4мс TTL=128"),
            Some(4.0)
        );
    }
}
