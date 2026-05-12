import { api } from "../../api";

export function listConversations({ signal } = {}) {
  return api.listConversations({ signal });
}

export function createConversation(payload = {}, { signal } = {}) {
  return api.createConversation(payload, { signal });
}

export function getConversation(id, { signal } = {}) {
  return api.getConversation(id, { signal });
}

export function deleteConversation(id, { signal } = {}) {
  return api.deleteConversation(id, { signal });
}
