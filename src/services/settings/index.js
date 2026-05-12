import { api } from "../../api";

export function getSettings({ signal } = {}) {
  return api.getSettings({ signal });
}

export function saveSettings(settings, { signal } = {}) {
  return api.saveSettings(settings, { signal });
}

export function resetSettings({ signal } = {}) {
  return api.resetSettings({ signal });
}
