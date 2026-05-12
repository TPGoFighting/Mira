import { api } from "../../api";

function defaultDueAt() {
  const next = new Date();
  next.setHours(18, 0, 0, 0);
  return next.toISOString().slice(0, 16);
}

function normalizeTask(task) {
  return {
    ...task,
    status: task.status || (task.done ? "done" : "todo"),
    description: task.description || task.detail || "",
    dueAt: task.dueAt || "",
    tags: Array.isArray(task.tags) ? task.tags : String(task.tags || "").split(/[,，\s]+/).filter(Boolean),
  };
}

function normalizePayload(task) {
  const normalized = normalizeTask(task);
  return {
    ...normalized,
    dueAt: normalized.dueAt || defaultDueAt(),
    done: normalized.status === "done",
    detail: normalized.description || normalized.detail || "今天",
  };
}

function unwrap(payload) {
  return (payload.tasks || []).map(normalizeTask);
}

export async function listTasks({ signal } = {}) {
  return unwrap(await api.listTasks({ signal }));
}

export async function saveTask(task, { signal } = {}) {
  const payload = normalizePayload(task);
  if (payload.id) {
    return unwrap(await api.updateTask(payload.id, payload, { signal }));
  }
  return unwrap(await api.createTask(payload, { signal }));
}

export async function removeTask(id, { signal } = {}) {
  return unwrap(await api.deleteTask(id, { signal }));
}
