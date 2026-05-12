import React from "react";
import { Loader2, Plus, Search } from "lucide-react";

export function PageScaffold({ title, subtitle, actionLabel, onAction, children, side }) {
  return (
    <section className={side ? "page-frame" : "page-frame no-side"}>
      <div className="page-main">
        <header className="page-header">
          <div>
            <h1>{title}</h1>
            <p>{subtitle}</p>
          </div>
          {actionLabel ? (
            <button className="page-primary" onClick={onAction}>
              <Plus size={18} />
              {actionLabel}
            </button>
          ) : null}
        </header>
        {children}
      </div>
      {side ? <aside className="page-side">{side}</aside> : null}
    </section>
  );
}

export function Toolbar({ search, setSearch, children, placeholder = "搜索" }) {
  return (
    <div className="page-toolbar">
      <label>
        <Search size={17} />
        <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={placeholder} />
      </label>
      <div>{children}</div>
    </div>
  );
}

export function Segmented({ value, onChange, options }) {
  return (
    <div className="page-segmented">
      {options.map((option) => (
        <button key={option.value} className={value === option.value ? "active" : ""} onClick={() => onChange(option.value)}>
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function PageState({ status, error, empty, onRetry }) {
  if (status === "loading") {
    return (
      <section className="page-state">
        <Loader2 className="spin" />
        <strong>正在加载</strong>
      </section>
    );
  }
  if (status === "error") {
    return (
      <section className="page-state">
        <strong>加载失败</strong>
        <p>{error}</p>
        <button onClick={onRetry}>重试</button>
      </section>
    );
  }
  if (empty) {
    return (
      <section className="page-state">
        <strong>暂无内容</strong>
        <p>可以新建一条记录开始。</p>
      </section>
    );
  }
  return null;
}

export function ConfirmDialog({ title, text, onCancel, onConfirm, confirmLabel = "确认删除" }) {
  return (
    <div className="modal-backdrop" onMouseDown={onCancel}>
      <section className="modal-card confirm-card" onMouseDown={(event) => event.stopPropagation()}>
        <header>
          <h2>{title}</h2>
          <button onClick={onCancel}>取消</button>
        </header>
        <p>{text}</p>
        <div className="confirm-actions">
          <button onClick={onCancel}>保留</button>
          <button className="danger-action" onClick={onConfirm}>{confirmLabel}</button>
        </div>
      </section>
    </div>
  );
}
