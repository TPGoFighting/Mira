import React, { useEffect, useMemo, useState } from "react";
import { Bell, Bot, CheckCircle2, Database, Eye, EyeOff, Globe2, Loader2, Shield, User } from "lucide-react";
import { getSessionProfile, setSessionProfile } from "../../api";
import { useAsyncResource } from "../../hooks/useAsyncResource";
import { getAgentConfig, saveAgentConfig } from "../../services/agentConfig";
import { getSettings, resetSettings, saveSettings } from "../../services/settings";
import { AccountSessionPanel } from "../shared/AccountAccessCard";
import { AvatarUploadField } from "../shared/AvatarUploadField";
import { ConfirmDialog, PageScaffold, PageState } from "../shared/PageScaffold";

export function SettingsPage({
  showToast,
  onOpenAccountDialog,
  sessionProfile: externalSessionProfile,
  onSessionProfileChange,
}) {
  const { data: settings, setData: setSettings, status, error, reload } = useAsyncResource(getSettings);
  const { data: agentConfig, setData: setAgentConfig, status: agentStatus, error: agentError, reload: reloadAgent } = useAsyncResource(getAgentConfig);
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [savingAgent, setSavingAgent] = useState(false);
  const [saveState, setSaveState] = useState("idle");
  const [agentDraft, setAgentDraft] = useState(null);
  const [showKey, setShowKey] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [sessionProfile, setSessionState] = useState(() => externalSessionProfile || getSessionProfile());

  useEffect(() => {
    if (status === "ready") setDraft(settings);
  }, [settings, status]);

  useEffect(() => {
    if (agentStatus === "ready") setAgentDraft(agentConfig);
  }, [agentConfig, agentStatus]);

  useEffect(() => {
    setSessionState(externalSessionProfile || getSessionProfile());
  }, [externalSessionProfile]);

  const dirty = useMemo(() => {
    if (!draft || status !== "ready") return false;
    return JSON.stringify(draft) !== JSON.stringify(settings);
  }, [draft, settings, status]);

  const errors = useMemo(() => {
    if (!draft) return {};
    const next = {};
    if (!draft.profile?.name?.trim()) next.name = "昵称不能为空";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.profile?.email || "")) next.email = "邮箱格式不正确";
    return next;
  }, [draft]);

  const agentDirty = useMemo(() => {
    if (!agentDraft || agentStatus !== "ready") return false;
    return JSON.stringify({ ...agentDraft, apiKey: "" }) !== JSON.stringify({ ...agentConfig, apiKey: "" }) || Boolean(agentDraft.apiKey);
  }, [agentConfig, agentDraft, agentStatus]);

  const agentErrors = useMemo(() => {
    if (!agentDraft) return {};
    const next = {};
    if (!agentDraft.baseUrl?.trim()) next.baseUrl = "Base URL 不能为空";
    if (!agentDraft.model?.trim()) next.model = "模型不能为空";
    return next;
  }, [agentDraft]);

  function patch(path, value) {
    setSaveState("idle");
    setDraft((current) => {
      const next = structuredClone(current);
      const [section, key] = path;
      if (key) next[section][key] = value;
      else next[section] = value;
      return next;
    });
  }

  function patchAgent(path, value) {
    setSaveState("idle");
    setAgentDraft((current) => {
      const next = structuredClone(current);
      if (path.length === 1) next[path[0]] = value;
      if (path.length === 2) next[path[0]][path[1]] = value;
      return next;
    });
  }

  function switchProvider(provider) {
    const preset = agentDraft.providers.find((item) => item.value === provider);
    setAgentDraft((current) => ({
      ...current,
      provider,
      baseUrl: preset?.baseUrl || current.baseUrl,
      model: preset?.model || current.model,
      apiKey: "",
      clearApiKey: false,
    }));
  }

  async function saveAll() {
    if (!draft || Object.keys(errors).length) {
      showToast?.("请先修正表单错误");
      return;
    }
    setSaving(true);
    setSaveState("saving");
    try {
      const saved = await saveSettings(draft);
      setSettings(saved);
      setSessionProfile({
        name: saved.profile?.name,
        email: saved.profile?.email,
        role: saved.profile?.role,
        avatarUrl: saved.profile?.avatarUrl,
      });
      setSessionState({
        name: saved.profile?.name,
        email: saved.profile?.email,
        role: saved.profile?.role,
        avatarUrl: saved.profile?.avatarUrl,
      });
      onSessionProfileChange?.({
        name: saved.profile?.name,
        email: saved.profile?.email,
        role: saved.profile?.role,
        avatarUrl: saved.profile?.avatarUrl,
      });

      if (agentStatus === "ready" && agentConfig) {
        const nextAgent = {
          ...agentConfig,
          enableMemory: saved.privacy.saveMemory,
          memorySettings: {
            ...agentConfig.memorySettings,
            longTerm: saved.privacy.saveMemory,
          },
        };
        const savedAgent = await saveAgentConfig(nextAgent);
        setAgentConfig(savedAgent);
      }

      setSaveState("saved");
      showToast?.("设置已保存");
    } catch (saveError) {
      setSaveState("error");
      showToast?.(saveError.message);
    } finally {
      setSaving(false);
    }
  }

  async function saveModelConfig() {
    if (!agentDraft || Object.keys(agentErrors).length) {
      showToast?.("请先修正模型配置");
      return;
    }
    setSavingAgent(true);
    try {
      const savedAgent = await saveAgentConfig(agentDraft);
      setAgentConfig(savedAgent);
      setAgentDraft(savedAgent);
      showToast?.("Mira 模型配置已保存");
    } catch (saveError) {
      showToast?.(saveError.message);
    } finally {
      setSavingAgent(false);
    }
  }

  async function resetAll() {
    setSaving(true);
    try {
      const saved = await resetSettings();
      setSettings(saved);
      setDraft(saved);
      setSessionProfile({
        name: saved.profile?.name,
        email: saved.profile?.email,
        role: saved.profile?.role,
        avatarUrl: saved.profile?.avatarUrl,
      });
      setSessionState({
        name: saved.profile?.name,
        email: saved.profile?.email,
        role: saved.profile?.role,
        avatarUrl: saved.profile?.avatarUrl,
      });
      onSessionProfileChange?.({
        name: saved.profile?.name,
        email: saved.profile?.email,
        role: saved.profile?.role,
        avatarUrl: saved.profile?.avatarUrl,
      });
      setConfirmReset(false);
      setSaveState("saved");
      showToast?.("设置已重置");
    } catch (resetError) {
      showToast?.(resetError.message);
    } finally {
      setSaving(false);
    }
  }

  const ready = status === "ready" && draft;
  const modelReady = agentStatus === "ready" && agentDraft;

  return (
    <PageScaffold title="设置" subtitle="管理个人资料、模型、通知和数据隐私。">
      <PageState status={status} error={error} empty={false} onRetry={reload} />
      {agentStatus === "error" ? <PageState status="error" error={agentError} empty={false} onRetry={reloadAgent} /> : null}
      {ready ? (
        <section className="settings-shell">
          <div className="settings-savebar">
            <span className={dirty ? "dirty" : "clean"}>
              {saveState === "saving" ? <Loader2 className="spin" size={15} /> : <CheckCircle2 size={15} />}
              {saveState === "saving" ? "正在保存" : dirty ? "有未保存修改" : saveState === "saved" ? "已保存" : "配置来自后端"}
            </span>
            <button onClick={saveAll} disabled={saving || !dirty || Object.keys(errors).length > 0}>
              {saving ? "保存中..." : "保存设置"}
            </button>
          </div>

          <div className="settings-grid polished">
            <SettingGroup icon={<User />} title="个人资料" note="这些信息会出现在侧边栏和 Mira 的上下文中。">
              <AccountSessionPanel sessionProfile={sessionProfile} onOpen={onOpenAccountDialog} />
              <Field label="昵称" error={errors.name}>
                <input value={draft.profile.name} onChange={(event) => patch(["profile", "name"], event.target.value)} placeholder="你的昵称" />
              </Field>
              <Field label="邮箱" error={errors.email}>
                <input value={draft.profile.email} onChange={(event) => patch(["profile", "email"], event.target.value)} placeholder="name@example.com" />
              </Field>
              <Field label="角色 / 职位">
                <input value={draft.profile.role} onChange={(event) => patch(["profile", "role"], event.target.value)} placeholder="产品经理" />
              </Field>
              <AvatarUploadField
                value={draft.profile.avatarUrl || ""}
                onChange={(nextValue) => {
                  patch(["profile", "avatarUrl"], nextValue);
                  onSessionProfileChange?.({ avatarUrl: nextValue });
                }}
                seed={draft.profile.name || draft.profile.email || "Mira"}
                label="个人头像"
              />
            </SettingGroup>

            <SettingGroup icon={<Bot />} title="AI 大模型接口" note="当前聊天会读取 Mira 智能体配置。API Key 只显示配置状态。">
              {modelReady ? (
                <div className="model-config-editor">
                  <Field label="Provider">
                    <select value={agentDraft.provider} onChange={(event) => switchProvider(event.target.value)}>
                      {agentDraft.providers.map((provider) => <option key={provider.value} value={provider.value}>{provider.label}</option>)}
                    </select>
                  </Field>
                  <Field label="Base URL" error={agentErrors.baseUrl}>
                    <input value={agentDraft.baseUrl} onChange={(event) => patchAgent(["baseUrl"], event.target.value)} placeholder="https://api.openai.com/v1" />
                  </Field>
                  <Field label="Model" error={agentErrors.model}>
                    <input value={agentDraft.model} onChange={(event) => patchAgent(["model"], event.target.value)} placeholder="gpt-5.1-mini" />
                  </Field>
                  <Field label="Stream">
                    <select value={agentDraft.stream ? "on" : "off"} onChange={(event) => patchAgent(["stream"], event.target.value === "on")}>
                      <option value="off">关闭</option>
                      <option value="on">开启</option>
                    </select>
                  </Field>
                  <Field label="API Key">
                    <div className="secret-field compact">
                      <input
                        type={showKey ? "text" : "password"}
                        value={agentDraft.apiKey || ""}
                        onChange={(event) => patchAgent(["apiKey"], event.target.value)}
                        placeholder={agentDraft.hasApiKey ? "已配置，留空继续使用" : "未配置"}
                      />
                      <button type="button" onClick={() => setShowKey((value) => !value)} aria-label={showKey ? "隐藏 API Key" : "显示 API Key"}>
                        {showKey ? <EyeOff size={17} /> : <Eye size={17} />}
                      </button>
                    </div>
                  </Field>
                  <p className="model-config-hint">
                    API Key 保存后不会从后端明文返回。更多 System Prompt、工具和记忆能力可在 `/settings/mira` 完整配置。
                  </p>
                </div>
              ) : (
                <div className="model-summary-card">
                  <SummaryLine label="状态" value={agentStatus === "loading" ? "正在加载" : "加载失败"} />
                </div>
              )}
              <button className="agent-link-button primary" onClick={saveModelConfig} disabled={!modelReady || savingAgent || !agentDirty || Object.keys(agentErrors).length > 0}>
                {savingAgent ? "保存中..." : "保存配置"}
              </button>
            </SettingGroup>

            <SettingGroup icon={<Globe2 />} title="语言" note="切换后会影响 Mira 的默认回复语言提示。">
              <Field label="界面语言">
                <select value={draft.language} onChange={(event) => patch(["language"], event.target.value)}>
                  <option value="zh-CN">简体中文</option>
                  <option value="en-US">English</option>
                  <option value="ja-JP">日本語</option>
                </select>
              </Field>
            </SettingGroup>

            <SettingGroup icon={<Bell />} title="通知" note="控制桌面提醒、每日摘要和声音提示。">
              <Toggle label="桌面提醒" checked={draft.notifications.desktop} onChange={(value) => patch(["notifications", "desktop"], value)} />
              <Toggle label="每日摘要" checked={draft.notifications.dailyDigest} onChange={(value) => patch(["notifications", "dailyDigest"], value)} />
              <Toggle label="声音提示" checked={draft.notifications.sound} onChange={(value) => patch(["notifications", "sound"], value)} />
            </SettingGroup>

            <SettingGroup icon={<Shield />} title="数据与隐私" note="长期记忆开关会同步影响 Mira 智能体的记忆能力。">
              <Toggle label="保存长期记忆" checked={draft.privacy.saveMemory} onChange={(value) => patch(["privacy", "saveMemory"], value)} />
              <Toggle label="允许匿名分析" checked={draft.privacy.analytics} onChange={(value) => patch(["privacy", "analytics"], value)} />
            </SettingGroup>

            <SettingGroup icon={<Database />} title="危险操作" note="重置会恢复默认设置，但不会删除对话历史。">
              <button className="danger-action setting-danger" onClick={() => setConfirmReset(true)}>重置全部设置</button>
            </SettingGroup>
          </div>
        </section>
      ) : null}
      {confirmReset ? <ConfirmDialog title="重置设置" text="这会恢复所有设置，确认继续？" onCancel={() => setConfirmReset(false)} onConfirm={resetAll} /> : null}
    </PageScaffold>
  );
}

function SettingGroup({ icon, title, note, children }) {
  return (
    <section className="setting-group">
      <header className="setting-group-head">
        <h2>{icon}{title}</h2>
        {note ? <p>{note}</p> : null}
      </header>
      {children}
    </section>
  );
}

function Field({ label, error, children }) {
  return (
    <label className="setting-field">
      <span>{label}</span>
      {children}
      {error ? <small>{error}</small> : null}
    </label>
  );
}

function Toggle({ label, checked, onChange }) {
  return (
    <label className="setting-toggle">
      <span>{label}</span>
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
    </label>
  );
}

function SummaryLine({ label, value }) {
  return (
    <p className="summary-line">
      <span>{label}</span>
      <strong>{value}</strong>
    </p>
  );
}
