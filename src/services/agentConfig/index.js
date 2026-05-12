import { api } from "../../api";

export const PROVIDER_LABELS = {
  openai: "OpenAI",
  anthropic: "Anthropic",
  gemini: "Google Gemini",
  ollama: "Ollama / 本地模型",
  openrouter: "OpenRouter",
  compatible: "自定义 OpenAI-Compatible API",
  custom: "自定义 OpenAI-Compatible API",
};

export const RESPONSE_STYLES = ["简洁、可靠、行动导向", "温暖、有解释、有陪伴感", "专业、结构化、像执行秘书", "创意、发散、善于提案"];

export const DEFAULT_SYSTEM_PROMPT =
  "你是 Mira，一个温柔、聪明、可靠的个人 AI 智能体。你会根据用户配置的模型、工具和记忆能力提供帮助。请保持清晰、真诚、有条理，并在需要时主动给出可执行建议。";

function normalizeAgentConfigPayload(config = {}) {
  const next = { ...config };
  const baseUrl = String(next.baseUrl || "").trim().replace(/\/$/, "");
  if (next.provider === "openrouter") {
    if (baseUrl === "https://openrouter.ai" || baseUrl === "https://openrouter.ai/api") {
      next.baseUrl = "https://openrouter.ai/api/v1";
    }
  }
  return next;
}

export function getAgentConfig() {
  return api.getAgentConfig();
}

export function saveAgentConfig(config) {
  return api.saveAgentConfig(normalizeAgentConfigPayload(config));
}

export function resetAgentConfig() {
  return api.resetAgentConfig();
}

export function testAgentConfig(config) {
  return api.testAgentConfig(normalizeAgentConfigPayload(config));
}

export function clearAgentMemory() {
  return api.clearAgentMemory();
}

export function exportableAgentConfig(config) {
  const { apiKey, hasApiKey, providers, ...rest } = config;
  void apiKey;
  void hasApiKey;
  void providers;
  return {
    ...rest,
    exportedAt: new Date().toISOString(),
    note: "API Key 不会随配置导出，请在导入后重新填写。",
  };
}
