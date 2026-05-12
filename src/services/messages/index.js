import { api } from "../../api";

export function listMessages(conversationId, { signal } = {}) {
  return api.listMessages(conversationId, { signal });
}

export function createMessage(conversationId, payload, { signal } = {}) {
  return api.createMessage(conversationId, payload, { signal });
}
