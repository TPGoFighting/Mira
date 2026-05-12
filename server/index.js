import cors from "cors";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import dotenv from "dotenv";
import express from "express";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createPersistence } from "./persistence.js";

dotenv.config();

const JWT_SECRET = process.env.JWT_SECRET || "default-secret";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const seedDataPath = path.join(__dirname, "data.json");
const dataPath = process.env.DATA_PATH
  ? path.resolve(process.env.DATA_PATH)
  : process.env.VERCEL
    ? path.join("/tmp", "mira-data.json")
    : seedDataPath;
const app = express();
const port = Number(process.env.PORT || 8787);

app.use(cors());
app.use(express.json({ limit: "1mb" }));

function authMiddleware(req, _res, next) {
  const rawAuthorization = req.get?.("authorization") || req.headers.authorization || "";
  const authHeader = Array.isArray(rawAuthorization) ? rawAuthorization[0] : rawAuthorization;
  const token = typeof authHeader === "string" && authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";

  if (!token) {
    req.auth = null;
    next();
    return;
  }

  try {
    req.auth = jwt.verify(token, JWT_SECRET);
  } catch (error) {
    req.auth = null;
    if (process.env.NODE_ENV !== "production") {
      console.warn("[auth] token verification failed", error?.message || error);
    }
  }

  next();
}

app.use(authMiddleware);

class ApiError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

function nextId(items) {
  return Math.max(0, ...items.map((item) => Number(item.id) || 0)) + 1;
}

function nowTime() {
  return new Intl.DateTimeFormat("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Hong_Kong",
  }).format(new Date());
}

function nowIso() {
  return new Date().toISOString();
}

function messageTime(value) {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return nowTime();
  return new Intl.DateTimeFormat("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Hong_Kong",
  }).format(date);
}

function normalizeData(data) { // Include password_hash for authentication

  const normalized = {
    profile: data.profile || {},
    progress: data.progress,
    targetActions: data.targetActions ?? 8,
    tasks: Array.isArray(data.tasks) ? data.tasks : [],
    schedule: Array.isArray(data.schedule) ? data.schedule : [],
    memories: Array.isArray(data.memories) ? data.memories : [],
    settings: data.settings || settingsDefaults,
    agentConfig: data.agentConfig,
    conversations: Array.isArray(data.conversations) ? data.conversations : [],
    messages: Array.isArray(data.messages) ? data.messages : [],
  };

  const hasConversationMessages = normalized.messages.some((message) => message.conversationId && (message.content || message.text));

  if (!normalized.conversations.length) {
    const createdAt = data.messages?.[0]?.createdAt || "2026-04-29T01:15:00.000Z";
    const updatedAt = data.messages?.[data.messages.length - 1]?.createdAt || nowIso();
    normalized.conversations = [
      {
        id: "conv-default",
        title: "今日指挥台",
        createdAt,
        updatedAt,
        modelConfigId: "mira-default",
      },
    ];
  }

  if (!hasConversationMessages) {
    const conversationId = normalized.conversations[0].id;
    const baseCreatedAt = new Date("2026-04-29T01:15:00.000Z").getTime();
    normalized.messages = normalized.messages.map((message, index) => ({
      id: String(message.id || randomUUID()),
      conversationId,
      role: ["user", "assistant", "system"].includes(message.role) ? message.role : "assistant",
      content: String(message.content || message.text || ""),
      createdAt: message.createdAt || new Date(baseCreatedAt + index * 60000).toISOString(),
      actions: message.actions || [],
    }));
  } else {
    normalized.messages = normalized.messages.map((message) => ({
      ...message,
      id: String(message.id || randomUUID()),
      content: String(message.content || message.text || ""),
      createdAt: message.createdAt || nowIso(),
      conversationId: String(message.conversationId),
    }));
  }

  normalized.conversations = normalized.conversations.map((conversation) => ({
    id: String(conversation.id),
    title: String(conversation.title || "新对话"),
    createdAt: conversation.createdAt || nowIso(),
    updatedAt: conversation.updatedAt || conversation.createdAt || nowIso(),
    modelConfigId: conversation.modelConfigId || "mira-default",
  }));

  return normalized;
}

function serializeMessage(message) {
  return {
    ...message,
    text: message.content,
    time: messageTime(message.createdAt),
  };
}

function listConversations(data) {
  return [...data.conversations].sort((left, right) => new Date(right.updatedAt) - new Date(left.updatedAt));
}

function getConversationOrThrow(data, id) {
  const conversation = data.conversations.find((item) => item.id === id);
  if (!conversation) throw new ApiError(404, "Conversation 不存在");
  return conversation;
}

function getConversationMessages(data, conversationId) {
  return data.messages
    .filter((message) => message.conversationId === conversationId)
    .sort((left, right) => new Date(left.createdAt) - new Date(right.createdAt))
    .map(serializeMessage);
}

function createConversationRecord(title = "新对话") {
  const timestamp = nowIso();
  return {
    id: randomUUID(),
    title: String(title || "新对话").trim() || "新对话",
    createdAt: timestamp,
    updatedAt: timestamp,
    modelConfigId: "mira-default",
  };
}

function createMessageRecord({ conversationId, role, content }) {
  return {
    id: randomUUID(),
    conversationId,
    role,
    content: String(content || "").trim(),
    createdAt: nowIso(),
  };
}

function maybeTitleFromFirstMessage(conversation, content) {
  if (conversation.title !== "新对话") return conversation.title;
  const compact = String(content || "").replace(/\s+/g, " ").trim();
  return compact ? compact.slice(0, 22) : conversation.title;
}

function normalizePriority(value = "中") {
  return ["高", "中", "低"].includes(value) ? value : "中";
}

const providerDefaults = {
  openai: {
    label: "OpenAI",
    baseUrl: "https://api.openai.com/v1",
    model: process.env.OPENAI_MODEL || "gpt-5.1-mini",
    apiKey: process.env.OPENAI_API_KEY || "",
  },
  anthropic: {
    label: "Anthropic",
    baseUrl: "https://api.anthropic.com",
    model: process.env.ANTHROPIC_MODEL || "claude-3-5-sonnet-latest",
    apiKey: process.env.ANTHROPIC_API_KEY || "",
  },
  gemini: {
    label: "Google Gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
    model: process.env.GEMINI_MODEL || "gemini-1.5-flash",
    apiKey: process.env.GEMINI_API_KEY || "",
  },
  ollama: {
    label: "Ollama / 本地模型",
    baseUrl: process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434",
    model: process.env.OLLAMA_MODEL || "llama3.1",
    apiKey: "",
  },
  openrouter: {
    label: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    model: process.env.OPENROUTER_MODEL || "openai/gpt-4o-mini",
    apiKey: process.env.OPENROUTER_API_KEY || "",
  },
  compatible: {
    label: "OpenAI-Compatible API",
    baseUrl: process.env.CUSTOM_AI_BASE_URL || process.env.OPENAI_BASE_URL || "https://api.openai.com/v1",
    model: process.env.CUSTOM_AI_MODEL || process.env.OPENAI_MODEL || "gpt-5.1-mini",
    apiKey: process.env.CUSTOM_AI_API_KEY || process.env.OPENAI_API_KEY || "",
  },
  custom: {
    label: "自定义 OpenAI-Compatible API",
    baseUrl: process.env.CUSTOM_AI_BASE_URL || process.env.OPENAI_BASE_URL || "https://api.openai.com/v1",
    model: process.env.CUSTOM_AI_MODEL || process.env.OPENAI_MODEL || "gpt-5.1-mini",
    apiKey: process.env.CUSTOM_AI_API_KEY || process.env.OPENAI_API_KEY || "",
  },
};

const defaultSystemPrompt =
  "你是 Mira，一个温柔、聪明、可靠的个人 AI 智能体。你会根据用户配置的模型、工具和记忆能力提供帮助。请保持清晰、真诚、有条理，并在需要时主动给出可执行建议。";

const settingsDefaults = {
  profile: {
    name: "林小雨",
    email: "xiaoyu.lin@mira.ai",
    role: "产品经理",
  },
  ai: {
    provider: "OpenAI-compatible",
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-5.1-mini",
    temperature: 0.4,
  },
  language: "zh-CN",
  notifications: {
    desktop: true,
    dailyDigest: true,
    sound: false,
  },
  privacy: {
    saveMemory: true,
    analytics: false,
  },
};

function defaultAgentConfig() {
  const provider = process.env.MIRA_PROVIDER || "compatible";
  const providerPreset = providerDefaults[provider] || providerDefaults.compatible;
  return {
    provider,
    id: "mira-default",
    model: providerPreset.model,
    baseUrl: providerPreset.baseUrl,
    apiKey: providerPreset.apiKey,
    temperature: 0.4,
    maxTokens: 800,
    topP: 1,
    frequencyPenalty: 0,
    presencePenalty: 0,
    stream: false,
    timeoutMs: 30000,
    name: "Mira",
    avatarUrl: "",
    description: "私人 AI 指挥台，连接你的任务、日程、记忆与模型能力。",
    systemPrompt: defaultSystemPrompt,
    responseStyle: "简洁、可靠、行动导向",
    language: "zh-CN",
    allowWebSearch: true,
    enableMemory: true,
    enableTools: true,
    toolToggles: {
      webSearch: true,
      fileRead: false,
      tasks: true,
      schedule: true,
      memory: true,
      custom: false,
    },
    memorySettings: {
      longTerm: true,
      contextWindow: 8,
      autoSummary: false,
      saveUserPreferences: true,
    },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

const persistence = createPersistence({
  seedDataPath,
  fileDataPath: dataPath,
  normalizeData,
  settingsDefaults,
  defaultAgentConfig,
});

const { readData, writeData } = persistence;

function accountContextFromRequest(request) { // Prefer JWT payload if present
  if (request.auth) {
    const { email, name, role, avatarUrl } = request.auth;
    return { email: String(email || "").trim().toLowerCase(), name: String(name || "").trim(), role: String(role || "").trim(), avatarUrl: String(avatarUrl || "").trim() };
  }
  const header = (name) => {
    const raw = request.headers[name];
    return Array.isArray(raw) ? raw[0] : raw;
  };
  const decodeHeader = (value) => {
    try {
      return decodeURIComponent(String(value || ""));
    } catch {
      return String(value || "");
    }
  };
  return {
    email: String(decodeHeader(header("x-mira-account-email")) || request.body?.email || "").trim().toLowerCase(),
    name: String(decodeHeader(header("x-mira-account-name")) || request.body?.name || "").trim(),
    role: String(decodeHeader(header("x-mira-account-role")) || request.body?.role || "").trim(),
    avatarUrl: String(decodeHeader(header("x-mira-account-avatar")) || request.body?.avatarUrl || "").trim(),
  };
}

function resolveAgentConfig(agentConfig = {}) {
  const defaults = defaultAgentConfig();
  const provider = agentConfig.provider || defaults.provider;
  const providerPreset = providerDefaults[provider] || providerDefaults.compatible;
  const normalizedBaseUrl = normalizeProviderBaseUrl(provider, agentConfig.baseUrl || providerPreset.baseUrl);
  return {
    ...defaults,
    ...agentConfig,
    provider,
    baseUrl: normalizedBaseUrl,
    model: agentConfig.model || providerPreset.model,
    apiKey: agentConfig.apiKey || providerPreset.apiKey || "",
    toolToggles: {
      ...defaults.toolToggles,
      ...(agentConfig.toolToggles || {}),
    },
    memorySettings: {
      ...defaults.memorySettings,
      ...(agentConfig.memorySettings || {}),
    },
  };
}

function normalizeProviderBaseUrl(provider, baseUrl) {
  const trimmed = String(baseUrl || "").trim().replace(/\/$/, "");
  if (!trimmed) return trimmed;
  if (provider === "openrouter") {
    if (trimmed === "https://openrouter.ai/api") return "https://openrouter.ai/api/v1";
    if (trimmed === "https://openrouter.ai") return "https://openrouter.ai/api/v1";
  }
  return trimmed;
}

function sanitizeAgentConfig(agentConfig) {
  const resolved = resolveAgentConfig(agentConfig);
  return {
    ...resolved,
    apiKey: "",
    hasApiKey: Boolean(resolved.apiKey),
    providers: Object.entries(providerDefaults).map(([value, item]) => ({
      value,
      label: item.label,
      baseUrl: item.baseUrl,
      model: item.model,
      requiresKey: value !== "ollama",
    })),
  };
}

function mergeAgentConfig(current, incoming = {}) {
  const resolved = resolveAgentConfig(current);
  const nextProvider = incoming.provider || resolved.provider;
  const providerPreset = providerDefaults[nextProvider] || providerDefaults.compatible;
  const apiKey =
    incoming.clearApiKey === true ? "" : typeof incoming.apiKey === "string" && incoming.apiKey.trim() ? incoming.apiKey.trim() : resolved.apiKey;

  return resolveAgentConfig({
    ...resolved,
    ...incoming,
    provider: nextProvider,
    baseUrl: normalizeProviderBaseUrl(nextProvider, incoming.baseUrl || providerPreset.baseUrl),
    model: incoming.model || providerPreset.model,
    apiKey,
    temperature: Number(incoming.temperature ?? resolved.temperature),
    maxTokens: Number(incoming.maxTokens ?? resolved.maxTokens),
    topP: Number(incoming.topP ?? resolved.topP),
    frequencyPenalty: Number(incoming.frequencyPenalty ?? resolved.frequencyPenalty ?? 0),
    presencePenalty: Number(incoming.presencePenalty ?? resolved.presencePenalty ?? 0),
    timeoutMs: Number(incoming.timeoutMs ?? resolved.timeoutMs),
    stream: typeof incoming.stream === "boolean" ? incoming.stream : resolved.stream,
    allowWebSearch: typeof incoming.allowWebSearch === "boolean" ? incoming.allowWebSearch : resolved.allowWebSearch,
    enableMemory: typeof incoming.enableMemory === "boolean" ? incoming.enableMemory : resolved.enableMemory,
    enableTools: typeof incoming.enableTools === "boolean" ? incoming.enableTools : resolved.enableTools,
    toolToggles: {
      ...resolved.toolToggles,
      ...(incoming.toolToggles || {}),
    },
    memorySettings: {
      ...resolved.memorySettings,
      ...(incoming.memorySettings || {}),
    },
    updatedAt: new Date().toISOString(),
  });
}

function buildAgentMessages({ text, data, agentConfig, conversationId }) {
  const sourceMessages = conversationId ? data.messages.filter((message) => message.conversationId === conversationId) : data.messages;
  const recentMessages = sourceMessages.slice(-Number(agentConfig.memorySettings.contextWindow || 8)).map((message) => ({
    role: message.role,
    content: message.content || message.text || "",
    createdAt: message.createdAt,
  }));
  const toolNotes = [
    agentConfig.toolToggles.tasks ? "任务管理" : "",
    agentConfig.toolToggles.schedule ? "日程管理" : "",
    agentConfig.toolToggles.memory && agentConfig.enableMemory ? "记忆管理" : "",
    agentConfig.toolToggles.webSearch && agentConfig.allowWebSearch ? "联网搜索" : "",
    agentConfig.toolToggles.fileRead ? "文件读取" : "",
  ].filter(Boolean);
  const system = [
    agentConfig.systemPrompt,
    `Agent 名称：${agentConfig.name}`,
    `Agent 简介：${agentConfig.description || "未设置"}`,
    `回复风格：${agentConfig.responseStyle}`,
    `默认语言：${agentConfig.language}`,
    `可用工具：${toolNotes.length ? toolNotes.join("、") : "仅对话"}`,
    "当你不能真实调用某项工具时，请明确说明限制，并给出下一步建议。",
  ].join("\n");
  const context = {
    tasks: agentConfig.enableTools && agentConfig.toolToggles.tasks ? data.tasks : [],
    schedule: agentConfig.enableTools && agentConfig.toolToggles.schedule ? data.schedule : [],
    memories: agentConfig.enableMemory && agentConfig.toolToggles.memory ? data.memories : [],
    recentMessages,
  };
  return {
    system,
    user: `当前上下文：${JSON.stringify(context)}\n\n用户输入：${text}`,
  };
}

async function fetchWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.max(3000, Number(timeoutMs) || 30000));
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function postJson(url, { headers = {}, body, timeoutMs }) {
  const response = await fetchWithTimeout(
    url,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...headers,
      },
      body: JSON.stringify(body),
    },
    timeoutMs,
  );
  const raw = await response.text();
  let payload;
  try {
    payload = raw ? JSON.parse(raw) : {};
  } catch {
    payload = { raw };
  }
  if (!response.ok) {
    throw new Error(`${response.status}: ${raw.slice(0, 220)}`);
  }
  return payload;
}

async function callOpenAiCompatible({ baseUrl, apiKey, model, agentConfig, messages }) {
  if (!apiKey) return null;
  const payload = await postJson(`${baseUrl.replace(/\/$/, "")}/chat/completions`, {
    timeoutMs: agentConfig.timeoutMs,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      ...(agentConfig.provider === "openrouter"
        ? {
            "HTTP-Referer": "http://127.0.0.1",
            "X-Title": "Mira Personal AI Assistant",
          }
        : {}),
    },
    body: {
      model,
      messages: [
        { role: "system", content: messages.system },
        { role: "user", content: messages.user },
      ],
      temperature: agentConfig.temperature,
      max_tokens: agentConfig.maxTokens,
      top_p: agentConfig.topP,
      frequency_penalty: agentConfig.frequencyPenalty,
      presence_penalty: agentConfig.presencePenalty,
      stream: false,
    },
  });
  if (typeof payload?.choices?.[0]?.message?.content !== "string") {
    const unexpected = typeof payload?.raw === "string" ? payload.raw.slice(0, 140) : JSON.stringify(payload).slice(0, 220);
    throw new Error(`模型服务返回了非预期响应：${unexpected}`);
  }
  return payload.choices?.[0]?.message?.content || null;
}

async function callOpenAiResponses({ baseUrl, apiKey, model, agentConfig, messages }) {
  if (!apiKey) return null;
  const payload = await postJson(`${baseUrl.replace(/\/$/, "")}/responses`, {
    timeoutMs: agentConfig.timeoutMs,
    headers: { Authorization: `Bearer ${apiKey}` },
    body: {
      model,
      input: [
        { role: "system", content: messages.system },
        { role: "user", content: messages.user },
      ],
      temperature: agentConfig.temperature,
      max_output_tokens: agentConfig.maxTokens,
      top_p: agentConfig.topP,
    },
  });
  return payload.output_text || payload.output?.[0]?.content?.[0]?.text || null;
}

async function callAnthropic({ baseUrl, apiKey, model, agentConfig, messages }) {
  if (!apiKey) return null;
  const payload = await postJson(`${baseUrl.replace(/\/$/, "")}/v1/messages`, {
    timeoutMs: agentConfig.timeoutMs,
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: {
      model,
      system: messages.system,
      messages: [{ role: "user", content: messages.user }],
      temperature: agentConfig.temperature,
      max_tokens: agentConfig.maxTokens,
      top_p: agentConfig.topP,
      stream: false,
    },
  });
  return payload.content?.find((item) => item.type === "text")?.text || null;
}

async function callGemini({ baseUrl, apiKey, model, agentConfig, messages }) {
  if (!apiKey) return null;
  const payload = await postJson(`${baseUrl.replace(/\/$/, "")}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`, {
    timeoutMs: agentConfig.timeoutMs,
    body: {
      systemInstruction: { parts: [{ text: messages.system }] },
      contents: [{ role: "user", parts: [{ text: messages.user }] }],
      generationConfig: {
        temperature: agentConfig.temperature,
        maxOutputTokens: agentConfig.maxTokens,
        topP: agentConfig.topP,
      },
    },
  });
  return payload.candidates?.[0]?.content?.parts?.map((part) => part.text || "").join("") || null;
}

async function callOllama({ baseUrl, model, agentConfig, messages }) {
  const payload = await postJson(`${baseUrl.replace(/\/$/, "")}/api/chat`, {
    timeoutMs: agentConfig.timeoutMs,
    body: {
      model,
      stream: false,
      messages: [
        { role: "system", content: messages.system },
        { role: "user", content: messages.user },
      ],
      options: {
        temperature: agentConfig.temperature,
        top_p: agentConfig.topP,
        num_predict: agentConfig.maxTokens,
      },
    },
  });
  return payload.message?.content || null;
}

async function callAiProvider({ text, data, agentConfig, conversationId }) {
  const config = resolveAgentConfig(agentConfig);
  const baseUrl = config.baseUrl;
  const apiKey = config.apiKey;
  const model = config.model;
  const messages = buildAgentMessages({ text, data, agentConfig: config, conversationId });

  if (!apiKey && config.provider !== "ollama") return null;

  if (config.provider === "anthropic") return callAnthropic({ baseUrl, apiKey, model, agentConfig: config, messages });
  if (config.provider === "gemini") return callGemini({ baseUrl, apiKey, model, agentConfig: config, messages });
  if (config.provider === "ollama") return callOllama({ baseUrl, model, agentConfig: config, messages });

  try {
    return await callOpenAiCompatible({ baseUrl, apiKey, model, agentConfig: config, messages });
  } catch (error) {
    if (config.provider !== "openai" && config.provider !== "compatible") throw error;
    return callOpenAiResponses({ baseUrl, apiKey, model, agentConfig: config, messages });
  }
}

async function appendChatResponse({ conversationId, content, accountContext = {} }) {
  const text = String(content || "").trim();
  if (!text) throw new ApiError(400, "消息内容不能为空");

  const data = await readData(accountContext);
  const conversation = getConversationOrThrow(data, conversationId);
  const agentConfig = resolveAgentConfig(data.agentConfig);
  const userMessage = createMessageRecord({ conversationId, role: "user", content: text });

  conversation.title = maybeTitleFromFirstMessage(conversation, text);
  conversation.updatedAt = userMessage.createdAt;
  data.messages.push(userMessage);
  await writeData(data, accountContext);

  let reply;
  try {
    reply = await callAiProvider({ text, data, agentConfig, conversationId });
  } catch (error) {
    throw new ApiError(502, `LLM 请求失败：${error.message}`);
  }

  if (!reply) {
    throw new ApiError(503, "未配置可用的大模型 API，请先在 Mira 智能体设置中配置 API Key 或本地 Ollama。");
  }

  const assistantMessage = createMessageRecord({ conversationId, role: "assistant", content: reply });
  const nextData = await readData(accountContext);
  const nextConversation = getConversationOrThrow(nextData, conversationId);
  nextConversation.title = maybeTitleFromFirstMessage(nextConversation, text);
  nextConversation.updatedAt = assistantMessage.createdAt;
  nextData.messages.push(assistantMessage);
  await writeData(nextData, accountContext);

  return {
    conversation: nextConversation,
    conversations: listConversations(nextData),
    userMessage: serializeMessage(userMessage),
    assistantMessage: serializeMessage(assistantMessage),
    messages: getConversationMessages(nextData, conversationId),
  };
}

app.get("/api/health", async (request, response, next) => {
  try {
    const data = await readData(accountContextFromRequest(request));
    const agentConfig = resolveAgentConfig(data.agentConfig);
    response.json({
      ok: true,
      storage: persistence.storageMode,
      supabaseEnabled: persistence.isSupabaseEnabled,
      accountEmail: data.profile?.email || "",
      aiConfigured: Boolean(agentConfig.apiKey || agentConfig.provider === "ollama"),
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/bootstrap", requireAuth, async (request, response, next) => {
  try {
    const data = await readData(accountContextFromRequest(request));
    response.json({
      ...data,
      agentConfig: sanitizeAgentConfig(data.agentConfig),
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/conversations", requireAuth, async (request, response, next) => {
  try {
    const data = await readData(accountContextFromRequest(request));
    response.json({ conversations: listConversations(data) });
  } catch (error) {
    next(error);
  }
});

app.post("/api/conversations", requireAuth, async (request, response, next) => {
  try {
    const body = request.body || {};
    const context = accountContextFromRequest(request);
    const data = await readData(context);
    const conversation = createConversationRecord(body.title);
    data.conversations.unshift(conversation);
    await writeData(data, context);
    response.status(201).json({ conversation, conversations: listConversations(data), messages: [] });
  } catch (error) {
    next(error);
  }
});

app.get("/api/conversations/:id", requireAuth, async (request, response, next) => {
  try {
    const data = await readData(accountContextFromRequest(request));
    const conversation = getConversationOrThrow(data, request.params.id);
    response.json({ conversation, messages: getConversationMessages(data, conversation.id) });
  } catch (error) {
    next(error);
  }
});

app.delete("/api/conversations/:id", requireAuth, async (request, response, next) => {
  try {
    const context = accountContextFromRequest(request);
    const data = await readData(context);
    getConversationOrThrow(data, request.params.id);
    data.conversations = data.conversations.filter((conversation) => conversation.id !== request.params.id);
    data.messages = data.messages.filter((message) => message.conversationId !== request.params.id);
    if (!data.conversations.length) {
      data.conversations.push(createConversationRecord("新对话"));
    }
    await writeData(data, context);
    response.json({ conversations: listConversations(data), activeConversationId: listConversations(data)[0]?.id });
  } catch (error) {
    next(error);
  }
});

app.get("/api/conversations/:id/messages", requireAuth, async (request, response, next) => {
  try {
    const data = await readData(accountContextFromRequest(request));
    getConversationOrThrow(data, request.params.id);
    response.json({ messages: getConversationMessages(data, request.params.id) });
  } catch (error) {
    next(error);
  }
});

app.post("/api/conversations/:id/messages", requireAuth, async (request, response, next) => {
  try {
    const context = accountContextFromRequest(request);
    const data = await readData(context);
    const conversation = getConversationOrThrow(data, request.params.id);
    const message = createMessageRecord({
      conversationId: conversation.id,
      role: ["user", "assistant", "system"].includes(request.body.role) ? request.body.role : "user",
      content: request.body.content || request.body.text,
    });
    if (!message.content) throw new ApiError(400, "消息内容不能为空");
    conversation.updatedAt = message.createdAt;
    data.messages.push(message);
    await writeData(data, context);
    response.status(201).json({ message: serializeMessage(message), messages: getConversationMessages(data, conversation.id) });
  } catch (error) {
    next(error);
  }
});

app.post("/api/chat", requireAuth, async (request, response, next) => {
  try {
    const accountContext = accountContextFromRequest(request);
    const conversationId = String(request.body.conversationId || "").trim();
    const providedMessages = Array.isArray(request.body.messages) ? request.body.messages : [];
    const lastMessage = [...providedMessages].reverse().find((message) => message.role === "user");
    const content = request.body.content || request.body.text || lastMessage?.content || lastMessage?.text;
    const payload = await appendChatResponse({ conversationId, content, accountContext });
    response.json({ ...payload, source: "llm-api" });
  } catch (error) {
    next(error);
  }
});

app.get("/api/agent-config", requireAuth, async (request, response, next) => {
  try {
    const data = await readData(accountContextFromRequest(request));
    response.json(sanitizeAgentConfig(data.agentConfig));
  } catch (error) {
    next(error);
  }
});

app.put("/api/agent-config", requireAuth, async (request, response, next) => {
  try {
    const context = accountContextFromRequest(request);
    const data = await readData(context);
    data.agentConfig = mergeAgentConfig(data.agentConfig, request.body);
    await writeData(data, context);
    response.json(sanitizeAgentConfig(data.agentConfig));
  } catch (error) {
    next(error);
  }
});

app.delete("/api/agent-config", requireAuth, async (request, response, next) => {
  try {
    const context = accountContextFromRequest(request);
    const data = await readData(context);
    data.agentConfig = defaultAgentConfig();
    await writeData(data, context);
    response.json(sanitizeAgentConfig(data.agentConfig));
  } catch (error) {
    next(error);
  }
});

app.post("/api/agent-config/test", requireAuth, async (request, response, _next) => {
  try {
    const data = await readData(accountContextFromRequest(request));
    const agentConfig = mergeAgentConfig(data.agentConfig, request.body);
    const reply = await callAiProvider({
      text: "ping",
      data,
      agentConfig,
    });
    response.json({
      ok: Boolean(reply),
      source: reply ? "ai-api" : "not-configured",
      reply: reply || "未检测到 API Key 或模型服务不可用。默认聊天不会使用本地模拟回复。",
    });
  } catch (error) {
    response.status(502).json({ ok: false, source: "ai-error", error: error.message, code: 502 });
  }
});

app.post("/api/agent-config/memory/clear", requireAuth, async (request, response, next) => {
  try {
    const context = accountContextFromRequest(request);
    const data = await readData(context);
    data.memories = [];
    await writeData(data, context);
    response.json({ memories: data.memories });
  } catch (error) {
    next(error);
  }
});

app.get("/api/settings", requireAuth, async (request, response, next) => {
  try {
    const data = await readData(accountContextFromRequest(request));
    response.json(data.settings || settingsDefaults);
  } catch (error) {
    next(error);
  }
});

app.put("/api/settings", requireAuth, async (request, response, next) => {
  try {
    const context = accountContextFromRequest(request);
    const data = await readData(context);
    data.settings = {
      ...settingsDefaults,
      ...(data.settings || {}),
      ...request.body,
      profile: { ...settingsDefaults.profile, ...(data.settings?.profile || {}), ...(request.body.profile || {}) },
      ai: { ...settingsDefaults.ai, ...(data.settings?.ai || {}), ...(request.body.ai || {}) },
      notifications: { ...settingsDefaults.notifications, ...(data.settings?.notifications || {}), ...(request.body.notifications || {}) },
      privacy: { ...settingsDefaults.privacy, ...(data.settings?.privacy || {}), ...(request.body.privacy || {}) },
    };
    await writeData(data, context);
    response.json(data.settings);
  } catch (error) {
    next(error);
  }
});

app.delete("/api/settings", requireAuth, async (request, response, next) => {
  try {
    const context = accountContextFromRequest(request);
    const data = await readData(context);
    data.settings = settingsDefaults;
    await writeData(data, context);
    response.json(data.settings);
  } catch (error) {
    next(error);
  }
});

function requireAuth(req, _res, next) {
  if (!req.auth) {
    next(new ApiError(401, "未登录"));
    return;
  }
  next();
}

function validateEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || "").trim());
}

function validatePassword(password) {
  return typeof password === "string" && password.length >= 8;
}

app.post("/api/auth/login", async (request, response, next) => {
  try {
    const { email, password } = request.body || {};
    const trimmedEmail = String(email || "").trim().toLowerCase();
    if (!trimmedEmail || !password) throw new ApiError(400, "Email and password are required");
    if (!validateEmail(trimmedEmail)) throw new ApiError(400, "邮箱格式不正确");

    const context = { email: trimmedEmail };
    const data = await readData(context);
    const accountPasswordHash = String(data.profile?.password_hash || "").trim();
    if (!accountPasswordHash) throw new ApiError(401, "Invalid credentials");

    const match = await bcrypt.compare(password, accountPasswordHash);
    if (!match) throw new ApiError(401, "Invalid credentials");

    const role = data.settings?.profile?.role || settingsDefaults.profile.role;
    const avatarUrl =
      data.profile?.avatarUrl ||
      `https://api.dicebear.com/9.x/avataaars/svg?seed=${encodeURIComponent(data.profile?.name || trimmedEmail)}&backgroundColor=b6e3f4,c0aede,ffd5dc`;
    const profile = {
      name: data.profile?.name || trimmedEmail,
      email: trimmedEmail,
      avatarUrl,
    };
    const token = jwt.sign({ email: trimmedEmail, name: profile.name, role, avatarUrl }, JWT_SECRET, { expiresIn: "7d" });
    response.json({ profile, token });
  } catch (error) {
    next(error);
  }
});

app.post("/api/auth/register", async (request, response, next) => {
  try {
    const { name, email, password } = request.body || {};
    const trimmedName = String(name || "").trim();
    const trimmedEmail = String(email || "").trim().toLowerCase();
    if (!trimmedName || !trimmedEmail || !password) throw new ApiError(400, "Name, email and password are required");
    if (!validateEmail(trimmedEmail)) throw new ApiError(400, "邮箱格式不正确");
    if (!validatePassword(password)) throw new ApiError(400, "密码长度不能少于 8 位");

    const existing = await readData({ email: trimmedEmail });
    if (String(existing.profile?.email || "").trim().toLowerCase() === trimmedEmail && String(existing.profile?.password_hash || "").trim()) {
      throw new ApiError(409, "Account already exists");
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const avatarUrl = `https://api.dicebear.com/9.x/avataaars/svg?seed=${encodeURIComponent(trimmedName)}&backgroundColor=b6e3f4,c0aede,ffd5dc`;
    const role = settingsDefaults.profile.role;
    const data = await readData({ email: trimmedEmail, name: trimmedName, role, avatarUrl });
    data.profile = {
      ...(data.profile || {}),
      name: trimmedName,
      email: trimmedEmail,
      avatarUrl,
      password_hash: passwordHash,
    };
    data.settings = {
      ...settingsDefaults,
      ...(data.settings || {}),
      profile: {
        ...settingsDefaults.profile,
        ...(data.settings?.profile || {}),
        name: trimmedName,
        email: trimmedEmail,
        role,
        avatarUrl,
      },
    };
    await writeData(data, { email: trimmedEmail, name: trimmedName, role, avatarUrl });

    const profile = { name: trimmedName, email: trimmedEmail, avatarUrl };
    const token = jwt.sign({ email: trimmedEmail, name: trimmedName, role, avatarUrl }, JWT_SECRET, { expiresIn: "7d" });
    response.status(201).json({ profile, token });
  } catch (error) {
    next(error);
  }
});

app.get("/api/tasks", requireAuth, async (request, response, next) => {
  try {
    const data = await readData(accountContextFromRequest(request));
    response.json({ tasks: data.tasks });
  } catch (error) {
    next(error);
  }
});

app.post("/api/tasks", requireAuth, async (request, response, next) => {
  try {
    const context = accountContextFromRequest(request);
    const data = await readData(context);
    const task = {
      id: nextId(data.tasks),
      title: String(request.body.title || "新任务").trim(),
      detail: String(request.body.detail || "今天").trim(),
      description: String(request.body.description || request.body.detail || "").trim(),
      status: request.body.status || (request.body.done ? "done" : "todo"),
      priority: normalizePriority(request.body.priority),
      dueAt: request.body.dueAt || "2026-04-29T18:00",
      tags: Array.isArray(request.body.tags) ? request.body.tags : [],
      done: false,
    };
    data.tasks.unshift(task);
    await writeData(data, context);
    response.status(201).json({ task, tasks: data.tasks });
  } catch (error) {
    next(error);
  }
});

app.patch("/api/tasks/:id", requireAuth, async (request, response, next) => {
  try {
    const context = accountContextFromRequest(request);
    const data = await readData(context);
    const id = Number(request.params.id);
    data.tasks = data.tasks.map((task) => (task.id === id ? { ...task, ...request.body } : task));
    await writeData(data, context);
    response.json({ tasks: data.tasks });
  } catch (error) {
    next(error);
  }
});

app.delete("/api/tasks/:id", requireAuth, async (request, response, next) => {
  try {
    const context = accountContextFromRequest(request);
    const data = await readData(context);
    data.tasks = data.tasks.filter((task) => task.id !== Number(request.params.id));
    await writeData(data, context);
    response.json({ tasks: data.tasks });
  } catch (error) {
    next(error);
  }
});

app.get("/api/schedule", requireAuth, async (request, response, next) => {
  try {
    const data = await readData(accountContextFromRequest(request));
    response.json({ schedule: data.schedule });
  } catch (error) {
    next(error);
  }
});

app.post("/api/schedule", requireAuth, async (request, response, next) => {
  try {
    const context = accountContextFromRequest(request);
    const data = await readData(context);
    const item = {
      id: nextId(data.schedule),
      time: String(request.body.time || "15:00").trim(),
      title: String(request.body.title || "新日程").trim(),
      detail: String(request.body.detail || "稍后调整").trim(),
      color: request.body.color || "cyan",
      type: request.body.type || "工作",
      date: request.body.date,
      start: request.body.start || request.body.time || "15:00",
      end: request.body.end || "16:00",
      location: request.body.location || "",
      note: request.body.note || request.body.detail || "",
    };
    data.schedule.push(item);
    await writeData(data, context);
    response.status(201).json({ item, schedule: data.schedule });
  } catch (error) {
    next(error);
  }
});

app.patch("/api/schedule/:id", requireAuth, async (request, response, next) => {
  try {
    const context = accountContextFromRequest(request);
    const data = await readData(context);
    const id = Number(request.params.id);
    data.schedule = data.schedule.map((item) => (item.id === id ? { ...item, ...request.body } : item));
    await writeData(data, context);
    response.json({ schedule: data.schedule });
  } catch (error) {
    next(error);
  }
});

app.delete("/api/schedule/:id", requireAuth, async (request, response, next) => {
  try {
    const context = accountContextFromRequest(request);
    const data = await readData(context);
    data.schedule = data.schedule.filter((item) => item.id !== Number(request.params.id));
    await writeData(data, context);
    response.json({ schedule: data.schedule });
  } catch (error) {
    next(error);
  }
});

app.get("/api/memories", requireAuth, async (request, response, next) => {
  try {
    const data = await readData(accountContextFromRequest(request));
    response.json({ memories: data.memories });
  } catch (error) {
    next(error);
  }
});

app.post("/api/memories", requireAuth, async (request, response, next) => {
  try {
    const context = accountContextFromRequest(request);
    const data = await readData(context);
    const memory = {
      id: nextId(data.memories),
      text: String(request.body.text || "新的记忆").trim(),
      date: "刚刚",
      title: request.body.title || "新的记忆",
      category: request.body.category || "工作",
      content: request.body.content || request.body.text || "",
      source: request.body.source || "手动",
      enabled: request.body.enabled ?? true,
      privacy: request.body.privacy || "后端保存，可随时禁用或删除。",
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    data.memories.unshift(memory);
    await writeData(data, context);
    response.status(201).json({ memory, memories: data.memories });
  } catch (error) {
    next(error);
  }
});

app.patch("/api/memories/:id", requireAuth, async (request, response, next) => {
  try {
    const context = accountContextFromRequest(request);
    const data = await readData(context);
    const id = Number(request.params.id);
    data.memories = data.memories.map((item) =>
      item.id === id ? { ...item, ...request.body, updatedAt: new Date().toISOString().slice(0, 10) } : item,
    );
    await writeData(data, context);
    response.json({ memories: data.memories });
  } catch (error) {
    next(error);
  }
});

app.delete("/api/memories/:id", requireAuth, async (request, response, next) => {
  try {
    const context = accountContextFromRequest(request);
    const data = await readData(context);
    data.memories = data.memories.filter((item) => item.id !== Number(request.params.id));
    await writeData(data, context);
    response.json({ memories: data.memories });
  } catch (error) {
    next(error);
  }
});

app.get("/api/search", requireAuth, async (request, response, next) => {
  try {
    const q = String(request.query.q || "").trim();
    if (!q) {
      response.json({ results: [] });
      return;
    }
    const url = `https://zh.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(q)}&limit=5&namespace=0&format=json&origin=*`;
    let query = q;
    let titles = [];
    let descriptions = [];
    let links = [];
    let source = "wikipedia-opensearch";
    let error = "";
    try {
      const wiki = await fetch(url);
      if (!wiki.ok) throw new Error(`Wikipedia API ${wiki.status}`);
      [query, titles, descriptions, links] = await wiki.json();
    } catch (searchError) {
      source = "wikipedia-opensearch-error";
      error = searchError.message || "Search unavailable";
    }
    response.json({
      query,
      source,
      error,
      results: titles.map((title, index) => ({
        title,
        description: descriptions[index] || "暂无摘要",
        url: links[index],
      })),
    });
  } catch (error) {
    next(error);
  }
});

app.post("/api/assistant", requireAuth, async (request, response, next) => {
  try {
    const accountContext = accountContextFromRequest(request);
    const text = String(request.body.text || "").trim();
    const data = await readData(accountContext);
    const conversationId = request.body.conversationId || listConversations(data)[0]?.id;
    const payload = await appendChatResponse({ conversationId, content: text, accountContext });
    response.json({
      reply: payload.assistantMessage.content,
      aiSource: "ai-api",
      data: {
        ...data,
        conversations: payload.conversations,
        messages: payload.messages,
        agentConfig: sanitizeAgentConfig(data.agentConfig),
      },
    });
  } catch (error) {
    next(error);
  }
});

app.use((error, _request, response, _next) => {
  const statusCode = error.statusCode || 500;
  response.status(statusCode).json({
    error: error.message || "Internal Server Error",
    code: statusCode,
  });
});

if (!process.env.VERCEL) {
  app.listen(port, () => {
    console.log(`Mira API listening on http://127.0.0.1:${port}`);
  });
}

export default app;
