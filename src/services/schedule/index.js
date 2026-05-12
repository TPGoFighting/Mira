import { api } from "../../api";

function formatDateInput(value) {
  return value.toISOString().slice(0, 10);
}

function getToday() {
  return formatDateInput(new Date());
}

function normalizeEvent(event) {
  return {
    ...event,
    type: event.type || "工作",
    date: event.date || getToday(),
    start: event.start || event.time || "15:00",
    end: event.end || "16:00",
    location: event.location || "",
    note: event.note || event.detail || "",
  };
}

function unwrap(payload) {
  return (payload.schedule || []).map(normalizeEvent);
}

export function hasTimeConflict(events, candidate) {
  return events.some((event) => {
    if (event.id === candidate.id || event.date !== candidate.date) return false;
    return candidate.start < event.end && candidate.end > event.start;
  });
}

export async function listEvents({ signal } = {}) {
  return unwrap(await api.listSchedule({ signal }));
}

export async function saveEvent(event, { signal } = {}) {
  const events = await listEvents({ signal });
  const normalized = normalizeEvent(event);
  if (!normalized.start || !normalized.end || normalized.start >= normalized.end) {
    throw new Error("结束时间必须晚于开始时间");
  }
  if (hasTimeConflict(events, normalized)) {
    throw new Error("该时间段与已有日程冲突");
  }
  if (normalized.id) {
    return unwrap(await api.updateSchedule(normalized.id, normalized, { signal }));
  }
  return unwrap(await api.createSchedule(normalized, { signal }));
}

export async function removeEvent(id, { signal } = {}) {
  return unwrap(await api.deleteSchedule(id, { signal }));
}
