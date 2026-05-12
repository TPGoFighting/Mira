import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  ArrowLeft,
  Bot,
  Brain,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  FlaskConical,
  KeyRound,
  Loader2,
  RotateCcw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Upload,
  Wrench,
} from "lucide-react";
import { useAsyncResource } from "../../hooks/useAsyncResource";
import { AGENT_TOOL_LABEL } from "../../types";
import {
  clearAgentMemory,
  DEFAULT_SYSTEM_PROMPT,
  exportableAgentConfig,
  getAgentConfig,
  PROVIDER_LABELS,
  resetAgentConfig,
  RESPONSE_STYLES,
  saveAgentConfig,
  testAgentConfig,
} from "../../services/agentConfig";
import { ConfirmDialog, PageScaffold, PageState } from "../shared/PageScaffold";

const toolKeys = ["webSearch", "fileRead", "tasks", "schedule", "memory", "custom"];
const toolNotes = {
  webSearch: "允许 Mira 基于联网搜索补充资料。",
  fileRead: "为后续文件问答预留能力开关。",
  tasks: "允许读取和生成任务行动项。",
  schedule: "允许读取日程并安排时间块。",
  memory: "允许读取记忆页面中的长期记忆。",
  custom: "为自定义工具调用预留开关。",
};

export function AgentSettingsPage({ showToast, onNavigate }) {
  const { data: config, setData: setConfig, status, error, reload } = useAsyncResource(getAgentConfig);
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const importRef = useRef(null);

  useEffect(() => {
    if (config) setDraft(config);
  }, [config]);

  const dirty = useMemo(() => {
    if (!draft || status !== "ready") return false;
    return JSON.stringify({ ...draft, apiKey: "" }) !== JSON.stringify({ ...config, apiKey: "" }) || Boolean(draft.apiKey);
  }, [config, draft, status]);

  const errors = useMemo(() => {
    if (!draft) return {};
    const next = {};
    if (!draft.name?.trim()) next.name = "Agent 名称不能为空";
    if (!draft.model?.trim()) next.model = "模型名称不能为空";
    if (!draft.baseUrl?.trim()) next.baseUrl = "Base URL 不能为空";
    if (!draft.systemPrompt?.trim()) next.systemPrompt = "System Prompt 不能为空";
    if (Number(draft.temperature) < 0 || Number(draft.temperature) > 2) next.temperature = "范围 0 - 2";
    if (Number(draft.topP) < 0 || Number(draft.topP) > 1) next.topP = "范围 0 - 1";
    if (Number(draft.maxTokens) < 256 || Number(draft.maxTokens) > 32768) next.maxTokens = "范围 256 - 32768";
    return next;
  }, [draft]);

  function patch(path, value) {
    setTestResult(null);
    setDraft((current) => {
      const next = structuredClone(current);
      if (path.length === 1) next[path[0]] = value;
      if (path.length === 2) next[path[0]][path[1]] = value;
      return next;
    });
  }

  function switchProvider(provider) {
    const preset = draft.providers.find((item) => item.value === provider);
    setDraft((current) => ({
      ...current,
      provider,
      baseUrl: preset?.baseUrl || current.baseUrl,
      model: preset?.model || current.model,
      apiKey: "",
      clearApiKey: false,
    }));
    setTestResult(null);
  }

  async function save() {
    if (Object.keys(errors).length) {
      showToast?.("请先修正配置错误");
      return;
    }
    setSaving(true);
    try {
      const saved = await saveAgentConfig(draft);
      setConfig(saved);
      setDraft(saved);
      showToast?.("Mira 智能体配置已保存");
    } catch (saveError) {
      showToast?.(saveError.message);
    } finally {
      setSaving(false);
    }
  }

  async function testConnection() {
    if (Object.keys(errors).length) {
      showToast?.("请先修正配置错误");
      return;
    }
    setTesting(true);
    setTestResult(null);
    try {
      const result = await testAgentConfig(draft);
      setTestResult(result);
      showToast?.(result.ok ? "模型连接成功" : "模型未连通");
    } catch (testError) {
      setTestResult({ ok: false, error: testError.message });
      showToast?.(`模型测试失败：${testError.message}`);
    } finally {
      setTesting(false);
    }
  }

  async function clearMemory() {
    try {
      await clearAgentMemory();
      setConfirmClear(false);
      showToast?.("长期记忆已清空");
    } catch (clearError) {
      showToast?.(clearError.message);
    }
  }

  async function resetDefaults() {
    setSaving(true);
    try {
      const saved = await resetAgentConfig();
      setConfig(saved);
      setDraft(saved);
      setConfirmReset(false);
      setTestResult(null);
      showToast?.("Mira 配置已恢复默认");
    } catch (resetError) {
      showToast?.(resetError.message);
    } finally {
      setSaving(false);
    }
  }

  function exportConfig() {
    const blob = new Blob([JSON.stringify(exportableAgentConfig(draft), null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "mira-agent-config.json";
    link.click();
    URL.revokeObjectURL(url);
    showToast?.("Agent 配置已导出（不含 API Key）");
  }

  async function importConfig(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const imported = JSON.parse(await file.text());
      setDraft((current) => ({
        ...current,
        ...imported,
        apiKey: "",
        hasApiKey: current.hasApiKey,
        providers: current.providers,
      }));
      showToast?.("配置已导入，请检查后保存");
    } catch {
      showToast?.("配置文件无法解析");
    } finally {
      event.target.value = "";
    }
  }

  const ready = status === "ready" && draft;

  return (
    <PageScaffold title="配置 Mira 智能体" subtitle="自定义模型、人格、工具和记忆能力。">
      <PageState status={status} error={error} empty={false} onRetry={reload} />
      {ready ? (
        <section className="agent-settings refined">
          <div className="agent-command-bar">
            <button className="ghost-action" onClick={() => onNavigate?.("/settings")}><ArrowLeft size={17} />返回设置</button>
            <span className={dirty ? "agent-dirty dirty" : "agent-dirty clean"}>
              {saving ? <Loader2 className="spin" size={15} /> : <CheckCircle2 size={15} />}
              {saving ? "正在保存" : dirty ? "有未保存修改" : "配置已同步"}
            </span>
            <button onClick={testConnection} disabled={testing}><FlaskConical size={17} />{testing ? "测试中..." : "测试连接"}</button>
            <button className="primary-action" onClick={save} disabled={saving || !dirty || Object.keys(errors).length > 0}>
              <Save size={17} />{saving ? "保存中..." : "保存配置"}
            </button>
          </div>

          <section className="agent-hero-card">
            <div className="agent-avatar-preview">
              {draft.avatarUrl ? <img src={draft.avatarUrl} alt={draft.name} /> : <Sparkles size={34} />}
            </div>
            <div>
              <p>当前智能体</p>
              <h2>{draft.name || "Mira"}</h2>
              <span>{PROVIDER_LABELS[draft.provider] || draft.provider} · {draft.model}</span>
            </div>
            <div className="agent-hero-stats">
              <Stat label="上下文" value={`${draft.memorySettings.contextWindow} 条`} />
              <Stat label="工具" value={draft.enableTools ? "启用" : "关闭"} />
              <Stat label="密钥" value={draft.hasApiKey || draft.apiKey ? "已配置" : draft.provider === "ollama" ? "无需" : "未配置"} />
            </div>
          </section>

          {testResult ? (
            <div className={testResult.ok ? "agent-test ok" : "agent-test error"}>
              <strong>{testResult.ok ? "连接可用" : "连接未通过"}</strong>
              <span>{testResult.reply || testResult.error}</span>
            </div>
          ) : null}

          <div className="agent-grid refined">
            <AgentSection icon={<Bot />} title="Agent 基础信息" note="决定 Mira 在产品中的身份、默认语言和回复气质。">
              <Field label="Agent 名称" error={errors.name}><input value={draft.name} onChange={(event) => patch(["name"], event.target.value)} /></Field>
              <Field label="Agent 头像 URL"><input value={draft.avatarUrl || ""} onChange={(event) => patch(["avatarUrl"], event.target.value)} placeholder="https://..." /></Field>
              <Field label="Agent 简介"><textarea className="compact-textarea" value={draft.description || ""} onChange={(event) => patch(["description"], event.target.value)} placeholder="私人 AI 指挥台..." /></Field>
              <Field label="默认语言">
                <select value={draft.language} onChange={(event) => patch(["language"], event.target.value)}>
                  <option value="zh-CN">简体中文</option>
                  <option value="en-US">English</option>
                  <option value="ja-JP">日本語</option>
                </select>
              </Field>
              <Field label="回复风格">
                <select value={draft.responseStyle} onChange={(event) => patch(["responseStyle"], event.target.value)}>
                  {RESPONSE_STYLES.map((style) => <option key={style} value={style}>{style}</option>)}
                </select>
              </Field>
            </AgentSection>

            <AgentSection icon={<KeyRound />} title="模型服务商配置" note="API Key 默认隐藏，保存后后端只返回是否已配置。">
              <Field label="Provider">
                <select value={draft.provider} onChange={(event) => switchProvider(event.target.value)}>
                  {draft.providers.map((provider) => <option key={provider.value} value={provider.value}>{provider.label}</option>)}
                </select>
              </Field>
              <Field label="Model" error={errors.model}><input value={draft.model} onChange={(event) => patch(["model"], event.target.value)} /></Field>
              <Field label="API Base URL" error={errors.baseUrl}><input value={draft.baseUrl} onChange={(event) => patch(["baseUrl"], event.target.value)} /></Field>
              <Field label="API Key">
                <div className="secret-field">
                  <input
                    type={showKey ? "text" : "password"}
                    value={draft.apiKey || ""}
                    onChange={(event) => patch(["apiKey"], event.target.value)}
                    placeholder={draft.hasApiKey ? "已保存密钥，留空继续使用" : "输入 API Key"}
                  />
                  <button type="button" onClick={() => setShowKey((value) => !value)} aria-label={showKey ? "隐藏 API Key" : "显示 API Key"}>
                    {showKey ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </Field>
              <Toggle label="Stream 开关" detail="保存配置；当前 UI 保持完整响应模式。" checked={draft.stream} onChange={(value) => patch(["stream"], value)} />
              <Field label="Timeout ms"><input type="number" value={draft.timeoutMs} min="3000" max="120000" step="1000" onChange={(event) => patch(["timeoutMs"], Number(event.target.value))} /></Field>
            </AgentSection>

            <AgentSection icon={<SlidersHorizontal />} title="模型参数" note="参数会随聊天请求发送到后端模型调用层。">
              <RangeField label="Temperature" value={draft.temperature} min={0} max={2} step={0.1} error={errors.temperature} onChange={(value) => patch(["temperature"], value)} />
              <RangeField label="Max Tokens" value={draft.maxTokens} min={256} max={32768} step={256} error={errors.maxTokens} onChange={(value) => patch(["maxTokens"], value)} />
              <RangeField label="Top P" value={draft.topP} min={0} max={1} step={0.05} error={errors.topP} onChange={(value) => patch(["topP"], value)} />
              <RangeField label="Frequency Penalty" value={draft.frequencyPenalty ?? 0} min={-2} max={2} step={0.1} onChange={(value) => patch(["frequencyPenalty"], value)} />
              <RangeField label="Presence Penalty" value={draft.presencePenalty ?? 0} min={-2} max={2} step={0.1} onChange={(value) => patch(["presencePenalty"], value)} />
            </AgentSection>

            <AgentSection icon={<Brain />} title="System Prompt" note="保存后 Mira 聊天会使用这段系统提示词。">
              <Field label="系统提示词" error={errors.systemPrompt}>
                <textarea className="prompt-editor" value={draft.systemPrompt} onChange={(event) => patch(["systemPrompt"], event.target.value)} />
              </Field>
              <div className="prompt-meta">
                <span>{draft.systemPrompt.length} 字符</span>
                <button onClick={() => patch(["systemPrompt"], DEFAULT_SYSTEM_PROMPT)}><RotateCcw size={15} />恢复默认提示词</button>
              </div>
            </AgentSection>

            <AgentSection icon={<Wrench />} title="工具能力" note="关闭工具后，Mira 的聊天上下文不会暴露对应能力。">
              <Toggle label="允许联网搜索" detail="控制 Web Search 能力。" checked={draft.allowWebSearch} onChange={(value) => patch(["allowWebSearch"], value)} />
              <Toggle label="启用工具调用" detail="总开关，关闭后仅保留普通对话。" checked={draft.enableTools} onChange={(value) => patch(["enableTools"], value)} />
              {toolKeys.map((key) => (
                <Toggle
                  key={key}
                  label={AGENT_TOOL_LABEL[key]}
                  detail={toolNotes[key]}
                  checked={draft.toolToggles[key]}
                  onChange={(value) => patch(["toolToggles", key], value)}
                />
              ))}
            </AgentSection>

            <AgentSection icon={<ShieldCheck />} title="记忆与上下文" note="与记忆页面共享后端数据。清空记忆需要确认。">
              <Toggle label="启用长期记忆" detail="控制记忆是否进入 Mira 上下文。" checked={draft.enableMemory} onChange={(value) => patch(["enableMemory"], value)} />
              <Toggle label="长期记忆开关" detail="关闭后不会继续读取长期记忆。" checked={draft.memorySettings.longTerm} onChange={(value) => patch(["memorySettings", "longTerm"], value)} />
              <RangeField label="最大上下文消息数" value={draft.memorySettings.contextWindow} min={2} max={30} step={1} onChange={(value) => patch(["memorySettings", "contextWindow"], value)} />
              <Toggle label="自动摘要历史对话" detail="为长对话压缩上下文预留。" checked={draft.memorySettings.autoSummary} onChange={(value) => patch(["memorySettings", "autoSummary"], value)} />
              <Toggle label="允许保存用户偏好" detail="用于后续自动沉淀偏好记忆。" checked={draft.memorySettings.saveUserPreferences ?? true} onChange={(value) => patch(["memorySettings", "saveUserPreferences"], value)} />
              <button className="danger-action setting-danger" onClick={() => setConfirmClear(true)}>清空记忆</button>
            </AgentSection>

            <AgentSection icon={<Activity />} title="连接测试" note="使用当前表单配置向后端发起最小模型测试请求。">
              <div className="connection-card">
                <SummaryLine label="测试 Prompt" value="ping" />
                <SummaryLine label="测试目标" value={`${PROVIDER_LABELS[draft.provider] || draft.provider} / ${draft.model}`} />
                <SummaryLine label="密钥状态" value={draft.hasApiKey || draft.apiKey ? "已配置" : draft.provider === "ollama" ? "本地模型" : "未配置"} />
              </div>
              <button onClick={testConnection} disabled={testing}><FlaskConical size={17} />{testing ? "测试中..." : "测试连接"}</button>
              <button className="soft-danger" onClick={() => setConfirmReset(true)}><RotateCcw size={16} />重置默认</button>
              <button onClick={exportConfig}><Download size={17} />导出配置</button>
              <button onClick={() => importRef.current?.click()}><Upload size={17} />导入配置</button>
              <input ref={importRef} type="file" accept="application/json" onChange={importConfig} hidden />
            </AgentSection>
          </div>
        </section>
      ) : null}
      {confirmClear ? (
        <ConfirmDialog title="清除长期记忆" text="这会删除当前记忆列表，确认继续？" onCancel={() => setConfirmClear(false)} onConfirm={clearMemory} confirmLabel="确认清空" />
      ) : null}
      {confirmReset ? (
        <ConfirmDialog title="恢复默认配置" text="这会覆盖当前 Mira 智能体配置，但不会删除对话。" onCancel={() => setConfirmReset(false)} onConfirm={resetDefaults} confirmLabel="恢复默认" />
      ) : null}
    </PageScaffold>
  );
}

function AgentSection({ icon, title, note, children }) {
  return (
    <section className="agent-section">
      <header className="agent-section-head">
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

function Toggle({ label, detail, checked, onChange }) {
  return (
    <label className="setting-toggle rich">
      <span>
        <strong>{label}</strong>
        {detail ? <small>{detail}</small> : null}
      </span>
      <input type="checkbox" checked={Boolean(checked)} onChange={(event) => onChange(event.target.checked)} />
    </label>
  );
}

function RangeField({ label, value, min, max, step, error, onChange }) {
  return (
    <label className="agent-range">
      <span>{label}<strong>{value}</strong></span>
      <input type="range" value={value} min={min} max={max} step={step} onChange={(event) => onChange(Number(event.target.value))} />
      <input type="number" value={value} min={min} max={max} step={step} onChange={(event) => onChange(Number(event.target.value))} />
      {error ? <small>{error}</small> : null}
    </label>
  );
}

function Stat({ label, value }) {
  return (
    <p>
      <span>{label}</span>
      <strong>{value}</strong>
    </p>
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
