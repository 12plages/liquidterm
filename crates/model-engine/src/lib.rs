use serde::{Deserialize, Serialize};
use std::time::Duration;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum ModelError {
    #[error("HTTP request failed: {0}")]
    Http(#[from] reqwest::Error),
    #[error("Provider returned error status {0}: {1}")]
    ProviderStatus(u16, String),
    #[error("Invalid base URL: {0}")]
    InvalidUrl(String),
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum ProviderKind {
    Ollama,
    OpenRouter,
    OpenAiCompatible,
    Anthropic,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProviderConfig {
    pub id: String,
    pub name: String,
    pub kind: ProviderKind,
    pub base_url: String,
    pub enabled: bool,
    pub is_local: bool,
    pub timeout_secs: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DiscoveredModel {
    pub id: String,
    pub provider_id: String,
    pub display_name: String,
    pub is_local: bool,
}

/// Normalizes provider base URL to the model discovery endpoint without duplicating `/v1`.
pub fn build_models_endpoint(kind: &ProviderKind, base_url: &str) -> Result<String, ModelError> {
    let trimmed = base_url.trim().trim_end_matches('/');
    if trimmed.is_empty() || (!trimmed.starts_with("http://") && !trimmed.starts_with("https://")) {
        return Err(ModelError::InvalidUrl(base_url.to_string()));
    }

    match kind {
        ProviderKind::Ollama => {
            let root = trimmed.strip_suffix("/api").unwrap_or(trimmed);
            Ok(format!("{}/api/tags", root))
        }
        ProviderKind::OpenRouter | ProviderKind::OpenAiCompatible | ProviderKind::Anthropic => {
            if trimmed.ends_with("/models") {
                Ok(trimmed.to_string())
            } else if trimmed.ends_with("/v1") {
                Ok(format!("{}/models", trimmed))
            } else {
                Ok(format!("{}/v1/models", trimmed))
            }
        }
    }
}

#[derive(Deserialize)]
struct OllamaTagsResponse {
    models: Vec<OllamaModel>,
}

#[derive(Deserialize)]
struct OllamaModel {
    name: String,
}

#[derive(Deserialize)]
struct OpenAiModelsResponse {
    data: Vec<OpenAiModel>,
}

#[derive(Deserialize)]
struct OpenAiModel {
    id: String,
}

pub async fn discover_models(
    provider: &ProviderConfig,
    api_key: Option<&str>,
) -> Result<Vec<DiscoveredModel>, ModelError> {
    let endpoint = build_models_endpoint(&provider.kind, &provider.base_url)?;
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(provider.timeout_secs.max(3)))
        .build()?;

    let mut req = client.get(&endpoint);
    if let Some(key) = api_key {
        let k = key.trim();
        if !k.is_empty() {
            if provider.kind == ProviderKind::Anthropic {
                req = req
                    .header("x-api-key", k)
                    .header("anthropic-version", "2023-06-01");
            } else {
                req = req.bearer_auth(k);
            }
        }
    }

    let resp = req.send().await?;
    let status = resp.status();
    if !status.is_success() {
        let body = resp.text().await.unwrap_or_default();
        return Err(ModelError::ProviderStatus(status.as_u16(), body));
    }

    match provider.kind {
        ProviderKind::Ollama => {
            let parsed: OllamaTagsResponse = resp.json().await?;
            Ok(parsed
                .models
                .into_iter()
                .map(|m| DiscoveredModel {
                    id: m.name.clone(),
                    provider_id: provider.id.clone(),
                    display_name: m.name,
                    is_local: true,
                })
                .collect())
        }
        ProviderKind::OpenRouter | ProviderKind::OpenAiCompatible | ProviderKind::Anthropic => {
            let parsed: OpenAiModelsResponse = resp.json().await?;
            Ok(parsed
                .data
                .into_iter()
                .map(|m| DiscoveredModel {
                    id: m.id.clone(),
                    provider_id: provider.id.clone(),
                    display_name: m.id,
                    is_local: provider.is_local,
                })
                .collect())
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NativeToolCall {
    pub id: String,
    pub name: String,
    pub arguments: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChatMessage {
    pub role: String,
    pub content: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub images: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tool_call_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tool_calls: Option<Vec<NativeToolCall>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChatResponse {
    pub model: String,
    pub content: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AiStreamEvent {
    pub request_id: String,
    pub delta: String,
    pub reasoning_delta: String,
    pub done: bool,
    pub error: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tool_calls: Option<Vec<NativeToolCall>>,
}

pub fn build_chat_endpoint(kind: &ProviderKind, base_url: &str) -> Result<String, ModelError> {
    let trimmed = base_url.trim().trim_end_matches('/');
    if trimmed.is_empty() || (!trimmed.starts_with("http://") && !trimmed.starts_with("https://")) {
        return Err(ModelError::InvalidUrl(base_url.to_string()));
    }
    match kind {
        ProviderKind::Ollama => {
            let root = trimmed.strip_suffix("/api").unwrap_or(trimmed);
            Ok(format!("{}/api/chat", root))
        }
        ProviderKind::Anthropic => {
            if trimmed.ends_with("/messages") {
                Ok(trimmed.to_string())
            } else if trimmed.ends_with("/v1") {
                Ok(format!("{}/messages", trimmed))
            } else {
                Ok(format!("{}/v1/messages", trimmed))
            }
        }
        ProviderKind::OpenRouter | ProviderKind::OpenAiCompatible => {
            if trimmed.ends_with("/chat/completions") {
                Ok(trimmed.to_string())
            } else if trimmed.ends_with("/v1") {
                Ok(format!("{}/chat/completions", trimmed))
            } else {
                Ok(format!("{}/v1/chat/completions", trimmed))
            }
        }
    }
}

#[derive(Deserialize)]
struct OllamaChatResp {
    message: OllamaChatMsg,
}

#[derive(Deserialize)]
struct OllamaChatMsg {
    content: String,
}

#[derive(Deserialize)]
struct OpenAiChatResp {
    choices: Vec<OpenAiChoice>,
}

#[derive(Deserialize)]
struct OpenAiChoice {
    message: OpenAiChoiceMsg,
}

#[derive(Deserialize)]
struct OpenAiChoiceMsg {
    content: Option<String>,
}

#[derive(Deserialize)]
struct AnthropicChatResp {
    content: Vec<AnthropicContentBlock>,
}

#[derive(Deserialize)]
struct AnthropicContentBlock {
    text: Option<String>,
}

pub async fn chat_completion(
    provider: &ProviderConfig,
    api_key: Option<&str>,
    model: &str,
    messages: &[ChatMessage],
) -> Result<ChatResponse, ModelError> {
    let endpoint = build_chat_endpoint(&provider.kind, &provider.base_url)?;
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(provider.timeout_secs.max(30)))
        .build()?;

    let mut req = client.post(&endpoint);
    if let Some(key) = api_key {
        let k = key.trim();
        if !k.is_empty() {
            if provider.kind == ProviderKind::Anthropic {
                req = req
                    .header("x-api-key", k)
                    .header("anthropic-version", "2023-06-01");
            } else {
                req = req.bearer_auth(k);
            }
        }
    }

    let body = match provider.kind {
        ProviderKind::Ollama | ProviderKind::OpenRouter | ProviderKind::OpenAiCompatible => {
            serde_json::json!({
                "model": model,
                "messages": messages,
                "stream": false
            })
        }
        ProviderKind::Anthropic => {
            let system_prompt: String = messages
                .iter()
                .filter(|m| m.role == "system")
                .map(|m| m.content.as_str())
                .collect::<Vec<_>>()
                .join("\n");
            let chat_msgs: Vec<&ChatMessage> = messages
                .iter()
                .filter(|m| m.role != "system")
                .collect();
            let mut payload = serde_json::json!({
                "model": model,
                "max_tokens": 4096,
                "messages": chat_msgs
            });
            if !system_prompt.is_empty() {
                payload["system"] = serde_json::json!(system_prompt);
            }
            payload
        }
    };

    let resp = req.json(&body).send().await?;
    let status = resp.status();
    if !status.is_success() {
        let err_body = resp.text().await.unwrap_or_default();
        return Err(ModelError::ProviderStatus(status.as_u16(), err_body));
    }

    let content = match provider.kind {
        ProviderKind::Ollama => {
            let parsed: OllamaChatResp = resp.json().await?;
            parsed.message.content
        }
        ProviderKind::Anthropic => {
            let parsed: AnthropicChatResp = resp.json().await?;
            parsed
                .content
                .into_iter()
                .filter_map(|b| b.text)
                .collect::<Vec<_>>()
                .join("\n")
        }
        ProviderKind::OpenRouter | ProviderKind::OpenAiCompatible => {
            let parsed: OpenAiChatResp = resp.json().await?;
            parsed
                .choices
                .into_iter()
                .next()
                .and_then(|c| c.message.content)
                .unwrap_or_default()
        }
    };

    Ok(ChatResponse {
        model: model.to_string(),
        content,
    })
}

pub async fn chat_completion_stream<F>(
    request_id: &str,
    provider: &ProviderConfig,
    api_key: Option<&str>,
    model: &str,
    messages: &[ChatMessage],
    reasoning_effort: Option<&str>,
    tools: Option<Vec<serde_json::Value>>,
    mut on_event: F,
) -> Result<(), ModelError>
where
    F: FnMut(AiStreamEvent),
{
    let endpoint = build_chat_endpoint(&provider.kind, &provider.base_url)?;
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(provider.timeout_secs.max(120)))
        .build()?;

    let mut req = client.post(&endpoint);
    if let Some(key) = api_key {
        let k = key.trim();
        if !k.is_empty() {
            if provider.kind == ProviderKind::Anthropic {
                req = req
                    .header("x-api-key", k)
                    .header("anthropic-version", "2023-06-01");
            } else {
                req = req.bearer_auth(k);
            }
        }
    }

    let body = match provider.kind {
        ProviderKind::Ollama => {
            let msgs: Vec<serde_json::Value> = messages
                .iter()
                .map(|m| {
                    if let Some(imgs) = &m.images {
                        if !imgs.is_empty() {
                            let stripped: Vec<String> = imgs
                                .iter()
                                .map(|s| s.split(',').last().unwrap_or(s).to_string())
                                .collect();
                            return serde_json::json!({
                                "role": m.role,
                                "content": m.content,
                                "images": stripped
                            });
                        }
                    }
                    serde_json::json!({ "role": m.role, "content": m.content })
                })
                .collect();
            serde_json::json!({ "model": model, "messages": msgs, "stream": true })
        }
        ProviderKind::OpenRouter | ProviderKind::OpenAiCompatible => {
            let msgs: Vec<serde_json::Value> = messages
                .iter()
                .map(|m| {
                    if m.role == "tool" {
                        return serde_json::json!({
                            "role": "tool",
                            "tool_call_id": m.tool_call_id.clone().unwrap_or_default(),
                            "content": m.content
                        });
                    }
                    if let Some(tcs) = &m.tool_calls {
                        if !tcs.is_empty() {
                            let formatted: Vec<serde_json::Value> = tcs
                                .iter()
                                .map(|tc| {
                                    serde_json::json!({
                                        "id": tc.id,
                                        "type": "function",
                                        "function": {
                                            "name": tc.name,
                                            "arguments": tc.arguments
                                        }
                                    })
                                })
                                .collect();
                            return serde_json::json!({
                                "role": "assistant",
                                "content": if m.content.is_empty() { serde_json::Value::Null } else { serde_json::json!(m.content) },
                                "tool_calls": formatted
                            });
                        }
                    }
                    if let Some(imgs) = &m.images {
                        if !imgs.is_empty() {
                            let mut parts = vec![serde_json::json!({ "type": "text", "text": m.content })];
                            for url in imgs {
                                parts.push(serde_json::json!({
                                    "type": "image_url",
                                    "image_url": { "url": url }
                                }));
                            }
                            return serde_json::json!({ "role": m.role, "content": parts });
                        }
                    }
                    serde_json::json!({ "role": m.role, "content": m.content })
                })
                .collect();
            let mut payload = serde_json::json!({ "model": model, "messages": msgs, "stream": true });
            if let Some(tool_defs) = tools {
                if !tool_defs.is_empty() {
                    payload["tools"] = serde_json::json!(tool_defs);
                    payload["tool_choice"] = serde_json::json!("auto");
                }
            }
            if let Some(effort) = reasoning_effort {
                if matches!(effort, "low" | "medium" | "high") {
                    payload["reasoning_effort"] = serde_json::json!(effort);
                }
            }
            payload
        }
        ProviderKind::Anthropic => {
            let system_prompt: String = messages
                .iter()
                .filter(|m| m.role == "system")
                .map(|m| m.content.as_str())
                .collect::<Vec<_>>()
                .join("\n");
            let chat_msgs: Vec<&ChatMessage> = messages
                .iter()
                .filter(|m| m.role != "system")
                .collect();
            let budget = match reasoning_effort {
                Some("low") => Some(1024),
                Some("medium") => Some(4096),
                Some("high") => Some(8192),
                _ => None,
            };
            let mut payload = serde_json::json!({
                "model": model,
                "max_tokens": budget.map(|b| b + 2048).unwrap_or(4096),
                "stream": true,
                "messages": chat_msgs
            });
            if let Some(b) = budget {
                payload["thinking"] = serde_json::json!({
                    "type": "enabled",
                    "budget_tokens": b
                });
            }
            if !system_prompt.is_empty() {
                payload["system"] = serde_json::json!(system_prompt);
            }
            payload
        }
    };

    let mut resp = req.json(&body).send().await?;
    let status = resp.status();
    if !status.is_success() {
        let err_body = resp.text().await.unwrap_or_default();
        return Err(ModelError::ProviderStatus(status.as_u16(), err_body));
    }

    let mut buffer = String::new();
    let mut accumulated_tools: std::collections::BTreeMap<usize, NativeToolCall> =
        std::collections::BTreeMap::new();

    while let Some(chunk) = resp.chunk().await? {
        buffer.push_str(&String::from_utf8_lossy(&chunk));
        while let Some(pos) = buffer.find('\n') {
            let line = buffer[..pos].trim().to_string();
            buffer.drain(..=pos);
            if line.is_empty() || line.starts_with(':') {
                continue;
            }
            let json_str = line.strip_prefix("data:").map(str::trim).unwrap_or(&line);
            if json_str == "[DONE]" {
                continue;
            }
            if let Ok(val) = serde_json::from_str::<serde_json::Value>(json_str) {
                let mut delta = String::new();
                let mut reasoning = String::new();

                // OpenAI / OpenRouter / DeepSeek SSE format
                if let Some(d) = val
                    .get("choices")
                    .and_then(|c| c.get(0))
                    .and_then(|c| c.get("delta"))
                {
                    if let Some(s) = d.get("content").and_then(|x| x.as_str()) {
                        delta.push_str(s);
                    }
                    if let Some(r) = d
                        .get("reasoning_content")
                        .or_else(|| d.get("reasoning"))
                        .and_then(|x| x.as_str())
                    {
                        reasoning.push_str(r);
                    }
                    // Accumulate native OpenAI tool_calls by index
                    if let Some(arr) = d.get("tool_calls").and_then(|x| x.as_array()) {
                        for tc in arr {
                            let idx = tc.get("index").and_then(|x| x.as_u64()).unwrap_or(0) as usize;
                            let entry = accumulated_tools.entry(idx).or_insert_with(|| NativeToolCall {
                                id: format!("call_{}", idx),
                                name: String::new(),
                                arguments: String::new(),
                            });
                            if let Some(id) = tc.get("id").and_then(|x| x.as_str()) {
                                if !id.is_empty() {
                                    entry.id = id.to_string();
                                }
                            }
                            if let Some(func) = tc.get("function") {
                                if let Some(name) = func.get("name").and_then(|x| x.as_str()) {
                                    entry.name.push_str(name);
                                }
                                if let Some(args) = func.get("arguments").and_then(|x| x.as_str()) {
                                    entry.arguments.push_str(args);
                                }
                            }
                        }
                    }
                }
                // Anthropic SSE format
                if let Some(d) = val.get("delta") {
                    if let Some(s) = d.get("text").and_then(|x| x.as_str()) {
                        delta.push_str(s);
                    }
                    if let Some(r) = d.get("thinking").and_then(|x| x.as_str()) {
                        reasoning.push_str(r);
                    }
                }
                // Ollama NDJSON stream format
                if let Some(m) = val.get("message") {
                    if let Some(s) = m.get("content").and_then(|x| x.as_str()) {
                        delta.push_str(s);
                    }
                    if let Some(r) = m.get("thinking").and_then(|x| x.as_str()) {
                        reasoning.push_str(r);
                    }
                }

                if !delta.is_empty() || !reasoning.is_empty() {
                    on_event(AiStreamEvent {
                        request_id: request_id.to_string(),
                        delta,
                        reasoning_delta: reasoning,
                        done: false,
                        error: None,
                        tool_calls: None,
                    });
                }
            }
        }
    }

    let final_tools: Vec<NativeToolCall> = accumulated_tools
        .into_values()
        .filter(|t| !t.name.is_empty())
        .collect();

    on_event(AiStreamEvent {
        request_id: request_id.to_string(),
        delta: String::new(),
        reasoning_delta: String::new(),
        done: true,
        error: None,
        tool_calls: if final_tools.is_empty() {
            None
        } else {
            Some(final_tools)
        },
    });
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalizes_openai_and_ollama_endpoints_without_double_v1() {
        assert_eq!(
            build_models_endpoint(&ProviderKind::OpenAiCompatible, "https://api.example.com/v1")
                .unwrap(),
            "https://api.example.com/v1/models"
        );
        assert_eq!(
            build_models_endpoint(&ProviderKind::OpenAiCompatible, "https://api.example.com/v1/")
                .unwrap(),
            "https://api.example.com/v1/models"
        );
        assert_eq!(
            build_models_endpoint(&ProviderKind::OpenRouter, "https://openrouter.ai/api/v1")
                .unwrap(),
            "https://openrouter.ai/api/v1/models"
        );
        assert_eq!(
            build_models_endpoint(&ProviderKind::Ollama, "http://localhost:11434").unwrap(),
            "http://localhost:11434/api/tags"
        );
    }
}
