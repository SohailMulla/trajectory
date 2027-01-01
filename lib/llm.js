const { mockFor } = require("./mock");

const BASE = (process.env.ADAPTION_BASE_URL || "https://api.prod.adaptionlabs.ai/api/v1").replace(/\/+$/, "");
const KEY = process.env.ADAPTION_API_KEY || "";
const MODELS = (process.env.ADAPTION_MODEL || "glm-5.2,deepseek-v4.1-flash-1017,qwen3.5-397b")
  .split(",")
  .map((m) => m.trim())
  .filter(Boolean);

class LlmError extends Error {
  constructor(message, status, detail) {
    super(message);
    this.status = status || 502;
    this.detail = detail || "";
  }
}

function llmStatus() {
  return {
    configured: Boolean(KEY),
    provider: "adaption",
    base: BASE,
    models: MODELS,
    mock: process.env.TRAJECTORY_MOCK === "1"
  };
}

function extractJson(text) {
  const trimmed = String(text).trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  try {
    return JSON.parse(trimmed);
  } catch (e) {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) return JSON.parse(trimmed.slice(start, end + 1));
    throw new Error("model did not return JSON");
  }
}

async function callOnce(model, messages, temperature, maxTokens, jsonMode, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.max(8000, timeoutMs));
  try {
    const res = await fetch(BASE + "/chat/completions", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer " + KEY },
      body: JSON.stringify(Object.assign({ model, messages, temperature, max_tokens: maxTokens }, jsonMode === false ? {} : { response_format: { type: "json_object" } })),
      signal: controller.signal
    });
    const raw = await res.text();
    if (!res.ok) {
      const message = res.status === 401 || res.status === 403 ? "The AI provider rejected the API key." : "AI provider error (" + res.status + ").";
      throw new LlmError(message, res.status, raw.slice(0, 400));
    }
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (e) {
      throw new LlmError("AI provider returned an unreadable response.", 502, raw.slice(0, 200));
    }
    const message = parsed && parsed.choices && parsed.choices[0] && parsed.choices[0].message;
    let content = message && typeof message.content === "string" ? message.content : "";
    if (!content.trim() && message && typeof message.reasoning_content === "string") content = message.reasoning_content;
    if (!content.trim()) throw new LlmError("AI provider returned an empty response.", 502, raw.slice(0, 200));
    return content;
  } finally {
    clearTimeout(timer);
  }
}

async function generateJson(action, system, user, validate, options) {
  const opts = options || {};
  if (process.env.TRAJECTORY_MOCK === "1") return validate(mockFor(action, user));
  if (!KEY) throw new LlmError("No AI provider key is configured on the server.", 503);
  const temperature = typeof opts.temperature === "number" ? opts.temperature : 0.3;
  const maxTokens = opts.maxTokens || 2600;
  let lastError = null;
  const deadline = Date.now() + 52000;

  for (const model of MODELS) {
    const remaining = deadline - Date.now();
    if (remaining < 9000) break;
    try {
      let first;
      try {
        first = await callOnce(model, [{ role: "system", content: system }, { role: "user", content: user }], temperature, maxTokens, true, Math.min(48000, deadline - Date.now()));
      } catch (emptyError) {
        if (!(emptyError instanceof LlmError) || emptyError.status !== 502) throw emptyError;
        first = await callOnce(model, [{ role: "system", content: system }, { role: "user", content: user }], temperature, maxTokens, false, Math.min(48000, deadline - Date.now()));
      }
      try {
        return validate(extractJson(first));
      } catch (validationError) {
        const repair = await callOnce(
          model,
          [
            { role: "system", content: system },
            { role: "user", content: user },
            { role: "assistant", content: String(first).slice(0, 6000) },
            { role: "user", content: "That response failed: " + String(validationError.message || validationError).slice(0, 300) + ". The answer was probably cut off. Return ONLY the corrected JSON object, and make it shorter: fewer words in every field, same structure." }
          ],
          temperature,
          Math.round(maxTokens * 1.5),
          true,
          Math.min(48000, Math.max(9000, deadline - Date.now()))
        );
        return validate(extractJson(repair));
      }
    } catch (error) {
      lastError = error;
      if (error instanceof LlmError && (error.status === 401 || error.status === 403)) break;
    }
  }
  if (lastError instanceof LlmError) throw lastError;
  throw new LlmError("The AI step failed: " + String((lastError && lastError.message) || lastError).slice(0, 300), 502, String(lastError && lastError.stack || lastError).slice(0, 400));
}

module.exports = { generateJson, llmStatus, LlmError };
