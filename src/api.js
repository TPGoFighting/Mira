const API_BASE = import.meta.env.VITE_API_BASE || "/api";
const SESSION_STORAGE_KEY = "mira-account-profile";
const AUTH_TOKEN_STORAGE_KEY = "mira-auth-token";

export function getSessionProfile() {
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setSessionProfile(profile) {
  if (!profile) return;
  window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(profile));
}

export function clearSessionProfile() {
  window.localStorage.removeItem(SESSION_STORAGE_KEY);
}

export function getAuthToken() {
  try {
    const localToken = window.localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
    if (localToken) return localToken;
    const sessionToken = window.sessionStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
    if (sessionToken) {
      window.localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, sessionToken);
      window.sessionStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
      return sessionToken;
    }
    return "";
  } catch {
    return "";
  }
}

export function setAuthToken(token) {
  if (!token) return;
  window.localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token);
  try {
    window.sessionStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
  } catch (error) {
    void error;
  }
}

export function clearAuthToken() {
  window.localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
  try {
    window.sessionStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
  } catch (error) {
    void error;
  }
}

export function hasActiveSession() {
  const profile = getSessionProfile();
  return Boolean(profile?.email && getAuthToken());
}

function sessionHeaders() {
  const profile = getSessionProfile();
  const token = getAuthToken();
  const headers = {};
  if (profile?.email) headers["X-Mira-Account-Email"] = encodeURIComponent(profile.email);
  if (profile?.name) headers["X-Mira-Account-Name"] = encodeURIComponent(profile.name);
  if (profile?.role) headers["X-Mira-Account-Role"] = encodeURIComponent(profile.role);
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
    headers.authorization = `Bearer ${token}`;
  }
  return headers;
}

export async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...sessionHeaders(), ...(options.headers || {}) },
  });

  const rawText = await response.text();
  let payload = null;
  if (rawText) {
    try {
      payload = JSON.parse(rawText);
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const message =
      payload?.error ||
      payload?.message ||
      rawText ||
      `API ${response.status}`;

    if (response.status === 401) {
      clearSessionProfile();
      clearAuthToken();
    }

    const error = new Error(message);
    error.statusCode = response.status;
    error.payload = payload;
    throw error;
  }

  return payload;
}

export const api = {
  bootstrap: () => request("/bootstrap"),
  health: () => request("/health"),
  getSettings: (options) => request("/settings", options),
  saveSettings: (payload, options) => request("/settings", { method: "PUT", body: JSON.stringify(payload), ...(options || {}) }),
  resetSettings: (options) => request("/settings", { method: "DELETE", ...(options || {}) }),
  login: (payload, options) => request("/auth/login", { method: "POST", body: JSON.stringify(payload), ...(options || {}) }),
  register: (payload, options) => request("/auth/register", { method: "POST", body: JSON.stringify(payload), ...(options || {}) }),
  getAgentConfig: () => request("/agent-config"),
  saveAgentConfig: (payload) => request("/agent-config", { method: "PUT", body: JSON.stringify(payload) }),
  resetAgentConfig: () => request("/agent-config", { method: "DELETE" }),
  testAgentConfig: (payload) => request("/agent-config/test", { method: "POST", body: JSON.stringify(payload) }),
  clearAgentMemory: () => request("/agent-config/memory/clear", { method: "POST" }),
  listConversations: (options) => request("/conversations", options),
  createConversation: (payload = {}, options) => request("/conversations", { method: "POST", body: JSON.stringify(payload), ...(options || {}) }),
  getConversation: (id, options) => request(`/conversations/${id}`, options),
  deleteConversation: (id, options) => request(`/conversations/${id}`, { method: "DELETE", ...(options || {}) }),
  listMessages: (conversationId, options) => request(`/conversations/${conversationId}/messages`, options),
  createMessage: (conversationId, payload, options) =>
    request(`/conversations/${conversationId}/messages`, { method: "POST", body: JSON.stringify(payload), ...(options || {}) }),
  chat: (payload, options) => request("/chat", { method: "POST", body: JSON.stringify(payload), ...(options || {}) }),
  search: (q) => request(`/search?q=${encodeURIComponent(q)}`),
  assistant: (text, options) => request("/assistant", { method: "POST", body: JSON.stringify({ text }), ...(options || {}) }),
  listTasks: (options) => request("/tasks", options),
  createTask: (payload, options) => request("/tasks", { method: "POST", body: JSON.stringify(payload), ...(options || {}) }),
  updateTask: (id, payload, options) => request(`/tasks/${id}`, { method: "PATCH", body: JSON.stringify(payload), ...(options || {}) }),
  deleteTask: (id, options) => request(`/tasks/${id}`, { method: "DELETE", ...(options || {}) }),
  listSchedule: (options) => request("/schedule", options),
  createSchedule: (payload, options) => request("/schedule", { method: "POST", body: JSON.stringify(payload), ...(options || {}) }),
  updateSchedule: (id, payload, options) => request(`/schedule/${id}`, { method: "PATCH", body: JSON.stringify(payload), ...(options || {}) }),
  deleteSchedule: (id, options) => request(`/schedule/${id}`, { method: "DELETE", ...(options || {}) }),
  listMemories: (options) => request("/memories", options),
  createMemory: (payload, options) => request("/memories", { method: "POST", body: JSON.stringify(payload), ...(options || {}) }),
  updateMemory: (id, payload, options) => request(`/memories/${id}`, { method: "PATCH", body: JSON.stringify(payload), ...(options || {}) }),
  deleteMemory: (id, options) => request(`/memories/${id}`, { method: "DELETE", ...(options || {}) }),
};
