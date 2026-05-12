import { api } from "../../api";

function normalizeMemory(memory) {
  return {
    ...memory,
    title: memory.title || "新的记忆",
    category: memory.category || "工作",
    content: memory.content || memory.text || "",
    source: memory.source || "手动",
    updatedAt: memory.updatedAt || memory.date || "刚刚",
    enabled: memory.enabled ?? true,
    privacy: memory.privacy || "后端保存，可随时禁用或删除。",
  };
}

function unwrap(payload) {
  return (payload.memories || []).map(normalizeMemory);
}

export async function listMemories({ signal } = {}) {
  return unwrap(await api.listMemories({ signal }));
}

export async function saveMemory(memory, { signal } = {}) {
  const payload = {
    ...normalizeMemory(memory),
    text: memory.content || memory.text || memory.title || "新的记忆",
  };
  if (payload.id) {
    return unwrap(await api.updateMemory(payload.id, payload, { signal }));
  }
  return unwrap(await api.createMemory(payload, { signal }));
}

export async function removeMemory(id, { signal } = {}) {
  return unwrap(await api.deleteMemory(id, { signal }));
}
