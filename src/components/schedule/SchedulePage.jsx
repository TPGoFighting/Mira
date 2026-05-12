import React, { useMemo, useState } from "react";
import { CalendarDays, Clock3, MapPin, Pencil, Trash2 } from "lucide-react";
import { useAsyncResource } from "../../hooks/useAsyncResource";
import { listEvents, removeEvent, saveEvent } from "../../services/schedule";
import { SCHEDULE_VIEW_LABEL } from "../../types";
import { ConfirmDialog, PageScaffold, PageState, Segmented, Toolbar } from "../shared/PageScaffold";

function formatDateInput(value) {
  return value.toISOString().slice(0, 10);
}

function getToday() {
  return formatDateInput(new Date());
}

function getWeekDates(anchor = new Date()) {
  const base = new Date(anchor);
  const day = base.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  base.setDate(base.getDate() + diff);
  return Array.from({ length: 7 }, (_, index) => {
    const next = new Date(base);
    next.setDate(base.getDate() + index);
    return formatDateInput(next);
  });
}

function createEmptyEvent() {
  return {
    title: "",
    type: "工作",
    date: getToday(),
    start: "15:00",
    end: "16:00",
    location: "",
    note: "",
  };
}

export function SchedulePage({ showToast }) {
  const { data: events, setData: setEvents, status, error, reload } = useAsyncResource(listEvents);
  const today = useMemo(() => getToday(), []);
  const weekDates = useMemo(() => getWeekDates(), []);
  const [view, setView] = useState("today");
  const [selectedDate, setSelectedDate] = useState(today);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState(null);
  const [confirmId, setConfirmId] = useState(null);

  const filtered = useMemo(() => {
    return events
      .filter((event) => {
        const hitSearch = `${event.title} ${event.type} ${event.location} ${event.note}`.toLowerCase().includes(search.toLowerCase());
        const hitView = view === "today" ? event.date === today : view === "calendar" ? event.date === selectedDate : weekDates.includes(event.date);
        return hitSearch && hitView;
      })
      .sort((a, b) => `${a.date}${a.start}`.localeCompare(`${b.date}${b.start}`));
  }, [events, search, selectedDate, today, view, weekDates]);

  async function persist(event) {
    try {
      const saved = await saveEvent(event);
      setEvents(saved);
      setEditing(null);
      showToast?.("日程已保存");
    } catch (saveError) {
      showToast?.(saveError.message);
    }
  }

  async function removeConfirmed() {
    const saved = await removeEvent(confirmId);
    setEvents(saved);
    setConfirmId(null);
    showToast?.("日程已删除");
  }

  return (
    <PageScaffold
      title="日程"
      subtitle="查看今日、本周和日历视图。"
      actionLabel="新建日程"
      onAction={() => setEditing(createEmptyEvent())}
      side={<CalendarMini dates={weekDates} selectedDate={selectedDate} setSelectedDate={(date) => { setSelectedDate(date); setView("calendar"); }} events={events} />}
    >
      <Toolbar search={search} setSearch={setSearch} placeholder="搜索类型、地点、备注">
        <Segmented
          value={view}
          onChange={setView}
          options={Object.entries(SCHEDULE_VIEW_LABEL).map(([value, label]) => ({ value, label }))}
        />
      </Toolbar>

      <PageState status={status} error={error} empty={status === "ready" && filtered.length === 0} onRetry={reload} />

      <div className="timeline-list">
        {filtered.map((event) => (
          <article className="timeline-row" key={event.id}>
            <time>{event.start}<span>{event.end}</span></time>
            <button className="entity-copy" onClick={() => setEditing(event)}>
              <strong>{event.title}</strong>
              <span><Clock3 size={14} />{event.type} · {event.date}</span>
              <small><MapPin size={13} />{event.location || "未设置地点"} · {event.note || "无备注"}</small>
            </button>
            <button className="row-delete" onClick={() => setEditing(event)} aria-label="编辑日程"><Pencil size={14} /></button>
            <button className="row-delete" onClick={() => setConfirmId(event.id)} aria-label="删除日程"><Trash2 size={14} /></button>
          </article>
        ))}
      </div>

      {editing ? <ScheduleDrawer event={editing} onClose={() => setEditing(null)} onSave={persist} /> : null}
      {confirmId ? <ConfirmDialog title="删除日程" text="确认删除这个日程？" onCancel={() => setConfirmId(null)} onConfirm={removeConfirmed} /> : null}
    </PageScaffold>
  );
}

function CalendarMini({ dates, selectedDate, setSelectedDate, events }) {
  return (
    <section className="rail-card page-stat">
      <h2><CalendarDays size={18} /> 日历</h2>
      <div className="calendar-grid">
        {dates.map((date) => (
          <button key={date} className={selectedDate === date ? "active" : ""} onClick={() => setSelectedDate(date)}>
            <span>{date.slice(5)}</span>
            <small>{events.filter((event) => event.date === date).length}</small>
          </button>
        ))}
      </div>
    </section>
  );
}

function ScheduleDrawer({ event, onClose, onSave }) {
  const [form, setForm] = useState(event);
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <section className="modal-card drawer-card" onMouseDown={(domEvent) => domEvent.stopPropagation()}>
        <header><h2>{event.id ? "编辑日程" : "新建日程"}</h2><button onClick={onClose}>关闭</button></header>
        <form className="modal-form" onSubmit={(submitEvent) => { submitEvent.preventDefault(); onSave(form); }}>
          <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="标题" required />
          <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
            <option>工作</option><option>会议</option><option>专注</option><option>生活</option>
          </select>
          <input type="date" value={form.date || getToday()} onChange={(e) => setForm({ ...form, date: e.target.value })} required />
          <div className="form-grid-two">
            <input type="time" value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value })} required />
            <input type="time" value={form.end} onChange={(e) => setForm({ ...form, end: e.target.value })} required />
          </div>
          <input value={form.location || ""} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="地点" />
          <textarea value={form.note || ""} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="备注" />
          <button type="submit">保存日程</button>
        </form>
      </section>
    </div>
  );
}
