import { api } from "../../api";

export function sendChatMessage({ conversationId, content, messages, modelConfig }, { signal } = {}) {
  return api.chat(
    {
      conversationId,
      content,
      messages,
      modelConfig,
    },
    { signal },
  );
}
