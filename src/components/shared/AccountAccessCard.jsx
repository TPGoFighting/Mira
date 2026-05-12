import React, { useEffect, useMemo, useState } from "react";
import { LogOut, LockKeyhole, Mail, Shield, UserRound } from "lucide-react";
import { AvatarUploadField } from "./AvatarUploadField";

export function AccountAccessCard({
  profile,
  sessionProfile,
  busy = false,
  submitLabel = "登录账户",
  onSubmit,
  onLogout,
  onSessionProfileChange,
  compact = false,
}) {
  const [draft, setDraft] = useState(() => createInitialDraft(profile, sessionProfile));
  const [mode, setMode] = useState("login");

  useEffect(() => {
    setDraft(createInitialDraft(profile, sessionProfile));
  }, [profile, sessionProfile]);

  const errors = useMemo(() => {
    const next = {};
    if (mode === "register" && !draft.name.trim()) next.name = "请输入显示名称";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email)) next.email = "请输入有效邮箱";
    if (!draft.password.trim()) next.password = "请输入密码";
    if (draft.password && draft.password.length < 8) next.password = "密码至少 8 位";
    if (mode === "register" && draft.password !== draft.confirmPassword) next.confirmPassword = "两次输入的密码不一致";
    return next;
  }, [draft.email, draft.name, draft.password, draft.confirmPassword, mode]);

  const avatarPreview = draft.avatarUrl || buildDicebearAvatar(draft.name || draft.email || "Mira");

  function patch(key, value) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  function handleAvatarChange(nextValue) {
    patch("avatarUrl", nextValue);
    onSessionProfileChange?.({ avatarUrl: nextValue });
  }

  function switchMode(nextMode) {
    setMode(nextMode);
    setDraft((current) => ({ ...current, password: "", confirmPassword: "" }));
  }

  function handleSubmit(event) {
    event.preventDefault();
    if (Object.keys(errors).length) return;

    onSubmit?.({
      mode,
      name: draft.name.trim(),
      email: draft.email.trim().toLowerCase(),
      role: draft.role.trim(),
      avatarUrl: draft.avatarUrl.trim(),
      password: draft.password,
    });
  }

  const isLoggedIn = Boolean(sessionProfile?.email);

  return (
    <section className={compact ? "account-card compact" : "account-card"}>
      <div className="account-card-preview">
        <img src={avatarPreview} alt={draft.name || "account avatar"} />
        <div>
          <strong>{sessionProfile?.name || draft.name || "未识别账户"}</strong>
          <span>{sessionProfile?.email || draft.email || "未登录"}</span>
          <small>{sessionProfile?.role || draft.role || "登录后将按邮箱隔离对话、设置与数据库数据"}</small>
        </div>
        <AvatarUploadField
          compact
          value={draft.avatarUrl}
          onChange={handleAvatarChange}
          seed={draft.name || draft.email || "Mira"}
          label="账户头像"
        />
      </div>

      {isLoggedIn ? (
        <div className="account-logged-in">
          <p className="account-logged-in-hint">已登录为 <strong>{sessionProfile.email}</strong></p>
          <div className="account-form-actions">
            {onLogout ? (
              <button type="button" className="account-secondary" onClick={onLogout} disabled={busy}>
                <LogOut size={16} />
                {busy ? "退出中..." : "退出登录"}
              </button>
            ) : null}
          </div>
        </div>
      ) : (
        <>
          <div className="page-segmented account-mode-switch">
            <button className={mode === "login" ? "active" : ""} type="button" onClick={() => switchMode("login")}>登录</button>
            <button className={mode === "register" ? "active" : ""} type="button" onClick={() => switchMode("register")}>注册</button>
          </div>

          <form className="account-form" onSubmit={handleSubmit}>
            {mode === "register" ? (
              <label className="setting-field">
                <span>
                  <UserRound size={15} />
                  显示名称
                </span>
                <input
                  value={draft.name}
                  onChange={(event) => patch("name", event.target.value)}
                  placeholder="例如：唐潇"
                />
                {errors.name ? <small>{errors.name}</small> : null}
              </label>
            ) : null}

            <label className="setting-field">
              <span>
                <Mail size={15} />
                邮箱
              </span>
              <input
                value={draft.email}
                onChange={(event) => patch("email", event.target.value)}
                placeholder="name@example.com"
              />
              {errors.email ? <small>{errors.email}</small> : null}
            </label>

            <label className="setting-field">
              <span>
                <LockKeyhole size={15} />
                密码
              </span>
              <input
                type="password"
                value={draft.password}
                onChange={(event) => patch("password", event.target.value)}
                placeholder="至少 8 位"
              />
              {errors.password ? <small>{errors.password}</small> : null}
            </label>

            {mode === "register" ? (
              <>
                <label className="setting-field">
                  <span>
                    <LockKeyhole size={15} />
                    确认密码
                  </span>
                  <input
                    type="password"
                    value={draft.confirmPassword}
                    onChange={(event) => patch("confirmPassword", event.target.value)}
                    placeholder="再次输入密码"
                  />
                  {errors.confirmPassword ? <small>{errors.confirmPassword}</small> : null}
                </label>

                <label className="setting-field">
                  <span>
                    <Shield size={15} />
                    角色 / 职位
                  </span>
                  <input
                    value={draft.role}
                    onChange={(event) => patch("role", event.target.value)}
                    placeholder="产品经理"
                  />
                </label>
              </>
            ) : null}

            <div className="account-form-actions">
              <button type="submit" disabled={busy || Object.keys(errors).length > 0}>
                {busy ? "同步中..." : mode === "login" ? submitLabel : "注册并登录"}
              </button>
            </div>
          </form>
        </>
      )}
    </section>
  );
}

export function AccountSessionPanel({ sessionProfile, onOpen }) {
  return (
    <section className="account-session-panel">
      <div>
        <strong>{sessionProfile?.name || "当前未识别账户"}</strong>
        <span>{sessionProfile?.email || "将使用默认账户上下文"}</span>
      </div>
      <button type="button" onClick={onOpen}>
        管理账户
      </button>
    </section>
  );
}

function createInitialDraft(profile, sessionProfile) {
  return {
    name: sessionProfile?.name || profile?.name || "",
    email: sessionProfile?.email || profile?.email || "",
    role: sessionProfile?.role || "",
    avatarUrl: sessionProfile?.avatarUrl || profile?.avatarUrl || "",
    password: "",
    confirmPassword: "",
  };
}

function buildDicebearAvatar(seed) {
  return `https://api.dicebear.com/9.x/avataaars/svg?seed=${encodeURIComponent(seed)}&backgroundColor=b6e3f4,c0aede,ffd5dc`;
}
