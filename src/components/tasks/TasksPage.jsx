import React, { useMemo, useState } from "react";
import { CalendarClock, Check, Circle, Pencil, Trash2 } from "lucide-react";
import { useAsyncResource } from "../../hooks/useAsyncResource";
import { removeTask, saveTask, listTasks } from "../../services/tasks";
import { PRIORITIES, TASK_STATUS_LABEL } from "../../types";
import { ConfirmDialog, PageScaffold, PageState, Segmented, Toolbar } from "../shared/PageScaffold";

function defaultDueAt() {
  const next = new Date();
  next.setHours(18, 0, 0, 0);
  return next.toISOString().slice(0, 16);
}

const emptyForm = {
  title: "",
  status: "todo",
  priority: "中",
  dueAt: defaultDueAt(),
  tags: "",
  description: "",
};

export function TasksPage({ showToast }) {
  const { data: tasks, setData: setTasks, status, error, reload } = useAsyncResource(listTasks);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [editing, setEditing] = useState(null);
  const [detail, setDetail] = useState(null);
  const [confirmId, setConfirmId] = useState(null);

  const filtered = useMemo(() => {
    return tasks.filter((task) => {
      const hitSearch = `${task.title} ${task.description} ${task.tags?.join(" ")}`.toLowerCase().includes(search.toLowerCase());
      const hitStatus = statusFilter === "all" || task.status === statusFilter;
      const hitPriority = priorityFilter === "all" || task.priority === priorityFilter;
      return hitSearch && hitStatus && hitPriority;
    });
  }, [priorityFilter, search, statusFilter, tasks]);

  async function persist(task) {
    const saved = await saveTask(task);
    setTasks(saved);
    setEditing(null);
    showToast?.("任务已保存");
  }

  async function complete(task) {
    const saved = await saveTask({ ...task, status: task.status === "done" ? "todo" : "done" });
    setTasks(saved);
    showToast?.(task.status === "done" ? "已恢复任务" : "已完成任务");
  }

  async function removeConfirmed() {
    const saved = await removeTask(confirmId);
    setTasks(saved);
    setConfirmId(null);
    showToast?.("任务已删除");
  }

  return (
    <PageScaffold
      title="任务"
      subtitle="管理待办、进行中和已完成事项。"
      actionLabel="新建任务"
      onAction={() => setEditing({ ...emptyForm, dueAt: defaultDueAt() })}
      side={<TaskStats tasks={tasks} />}
    >
      <Toolbar search={search} setSearch={setSearch} placeholder="搜索任务、标签、详情">
        <Segmented
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: "all", label: "全部" },
            { value: "todo", label: "待办" },
            { value: "doing", label: "进行中" },
            { value: "done", label: "已完成" },
          ]}
        />
        <Segmented
          value={priorityFilter}
          onChange={setPriorityFilter}
          options={[{ value: "all", label: "优先级" }, ...PRIORITIES.map((item) => ({ value: item, label: item }))]}
        />
      </Toolbar>

      <PageState status={status} error={error} empty={status === "ready" && filtered.length === 0} onRetry={reload} />

      <div className="entity-list">
        {filtered.map((task) => (
          <article className="entity-row task-page-row" key={task.id}>
            <button className="task-check" onClick={() => complete(task)}>
              {task.status === "done" ? <Check size={14} /> : <Circle size={14} />}
            </button>
            <button className="entity-copy" onClick={() => setDetail(task)}>
              <strong>{task.title}</strong>
              <span>{TASK_STATUS_LABEL[task.status]} · {task.description || task.detail || "未填写详情"}</span>
              <small>{task.tags?.length ? task.tags.join(" / ") : "无标签"}</small>
            </button>
            <span className={`priority p-${task.priority}`}>{task.priority}</span>
            <time><CalendarClock size={14} />{task.dueAt?.replace("T", " ") || "未设置时间"}</time>
            <button className="row-delete" onClick={() => setEditing(task)} aria-label="编辑任务"><Pencil size={14} /></button>
            <button className="row-delete" onClick={() => setConfirmId(task.id)} aria-label="删除任务"><Trash2 size={14} /></button>
          </article>
        ))}
      </div>

      {editing ? <TaskDrawer task={editing} onClose={() => setEditing(null)} onSave={persist} /> : null}
      {detail ? <TaskDetail task={detail} onClose={() => setDetail(null)} /> : null}
      {confirmId ? <ConfirmDialog title="删除任务" text="删除后无法恢复，确认继续？" onCancel={() => setConfirmId(null)} onConfirm={removeConfirmed} /> : null}
    </PageScaffold>
  );
}

function TaskStats({ tasks }) {
  return (
    <section className="rail-card page-stat">
      <h2>任务概览</h2>
      <p>待办 {tasks.filter((task) => task.status === "todo").length}</p>
      <p>进行中 {tasks.filter((task) => task.status === "doing").length}</p>
      <p>已完成 {tasks.filter((task) => task.status === "done").length}</p>
    </section>
  );
}

function TaskDrawer({ task, onClose, onSave }) {
  const [form, setForm] = useState({ ...task, tags: Array.isArray(task.tags) ? task.tags.join("，") : task.tags });
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <section className="modal-card drawer-card" onMouseDown={(event) => event.stopPropagation()}>
        <header><h2>{task.id ? "编辑任务" : "新建任务"}</h2><button onClick={onClose}>关闭</button></header>
        <form className="modal-form" onSubmit={(event) => { event.preventDefault(); onSave(form); }}>
          <input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder="任务标题" required />
          <select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>
            <option value="todo">待办</option>
            <option value="doing">进行中</option>
            <option value="done">已完成</option>
          </select>
          <select value={form.priority} onChange={(event) => setForm({ ...form, priority: event.target.value })}>
            <option>高</option><option>中</option><option>低</option>
          </select>
          <input type="datetime-local" value={form.dueAt || ""} onChange={(event) => setForm({ ...form, dueAt: event.target.value })} />
          <input value={form.tags || ""} onChange={(event) => setForm({ ...form, tags: event.target.value })} placeholder="标签，用逗号分隔" />
          <textarea value={form.description || ""} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="任务详情" />
          <button type="submit">保存任务</button>
        </form>
      </section>
    </div>
  );
}

function TaskDetail({ task, onClose }) {
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <section className="modal-card" onMouseDown={(event) => event.stopPropagation()}>
        <header><h2>{task.title}</h2><button onClick={onClose}>关闭</button></header>
        <p>{task.description || task.detail || "暂无详情"}</p>
        <p>状态：{TASK_STATUS_LABEL[task.status]} · 优先级：{task.priority}</p>
        <p>截止：{task.dueAt?.replace("T", " ") || "未设置时间"}</p>
        <p>标签：{task.tags?.length ? task.tags.join(" / ") : "无标签"}</p>
      </section>
    </div>
  );
}
