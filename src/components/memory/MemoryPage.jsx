import React, { useMemo, useState } from "react";
import { Pencil, Shield, Trash2 } from "lucide-react";
import { useAsyncResource } from "../../hooks/useAsyncResource";
import { listMemories, removeMemory, saveMemory } from "../../services/memory";
import { MEMORY_CATEGORIES } from "../../types";
import { ConfirmDialog, PageScaffold, PageState, Segmented, Toolbar } from "../shared/PageScaffold";

const emptyMemory = {
  title: "",
  category: "工作",
  content: "",
  source: "手动",
  enabled: true,
  privacy: "仅本地保存，可随时禁用或删除。",
};

export function MemoryPage({ showToast }) {
  const { data: memories, setData: setMemories, status, error, reload } = useAsyncResource(listMemories);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("全部");
  const [editing, setEditing] = useState(null);
  const [confirmId, setConfirmId] = useState(null);

  const filtered = useMemo(() => {
    return memories.filter((memory) => {
      const hitSearch = `${memory.title} ${memory.content} ${memory.source}`.toLowerCase().includes(search.toLowerCase());
      const hitCategory = category === "全部" || memory.category === category;
      return hitSearch && hitCategory;
    });
  }, [category, memories, search]);

  async function persist(memory) {
    const saved = await saveMemory(memory);
    setMemories(saved);
    setEditing(null);
    showToast?.("记忆已保存");
  }

  async function toggle(memory) {
    const saved = await saveMemory({ ...memory, enabled: !memory.enabled });
    setMemories(saved);
    showToast?.(memory.enabled ? "记忆已禁用" : "记忆已启用");
  }

  async function removeConfirmed() {
    const saved = await removeMemory(confirmId);
    setMemories(saved);
    setConfirmId(null);
    showToast?.("记忆已删除");
  }

  return (
    <PageScaffold title="记忆" subtitle="管理 Mira 可使用的长期上下文。" actionLabel="新增记忆" onAction={() => setEditing(emptyMemory)}>
      <Toolbar search={search} setSearch={setSearch} placeholder="搜索记忆内容、来源">
        <Segmented
          value={category}
          onChange={setCategory}
          options={["全部", ...MEMORY_CATEGORIES].map((item) => ({ value: item, label: item }))}
        />
      </Toolbar>
      <PageState status={status} error={error} empty={status === "ready" && filtered.length === 0} onRetry={reload} />
      <div className="memory-page-grid">
        {filtered.map((memory) => (
          <article className={memory.enabled ? "memory-card enabled" : "memory-card"} key={memory.id}>
            <header>
              <span>{memory.category}</span>
              <button onClick={() => toggle(memory)}>{memory.enabled ? "启用" : "禁用"}</button>
            </header>
            <h2>{memory.title}</h2>
            <p>{memory.content}</p>
            <footer>
              <span>来源：{memory.source}</span>
              <span>更新：{memory.updatedAt}</span>
            </footer>
            <small><Shield size={13} />{memory.privacy}</small>
            <div className="card-actions">
              <button onClick={() => setEditing(memory)}><Pencil size={15} />编辑</button>
              <button onClick={() => setConfirmId(memory.id)}><Trash2 size={15} />删除</button>
            </div>
          </article>
        ))}
      </div>
      {editing ? <MemoryDrawer memory={editing} onClose={() => setEditing(null)} onSave={persist} /> : null}
      {confirmId ? <ConfirmDialog title="删除记忆" text="确认删除这条记忆？" onCancel={() => setConfirmId(null)} onConfirm={removeConfirmed} /> : null}
    </PageScaffold>
  );
}

function MemoryDrawer({ memory, onClose, onSave }) {
  const [form, setForm] = useState(memory);
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <section className="modal-card drawer-card" onMouseDown={(event) => event.stopPropagation()}>
        <header><h2>{memory.id ? "编辑记忆" : "新增记忆"}</h2><button onClick={onClose}>关闭</button></header>
        <form className="modal-form" onSubmit={(event) => { event.preventDefault(); onSave(form); }}>
          <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="标题" required />
          <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
            {MEMORY_CATEGORIES.map((item) => <option key={item}>{item}</option>)}
          </select>
          <textarea value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} placeholder="记忆内容" required />
          <input value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} placeholder="来源" />
          <input value={form.privacy} onChange={(e) => setForm({ ...form, privacy: e.target.value })} placeholder="隐私说明" />
          <label className="setting-toggle"><span>启用记忆</span><input type="checkbox" checked={form.enabled} onChange={(e) => setForm({ ...form, enabled: e.target.checked })} /></label>
          <button type="submit">保存记忆</button>
        </form>
      </section>
    </div>
  );
}
