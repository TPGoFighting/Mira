import React, { useEffect, useMemo, useState } from "react";
import {
  Bell,
  BookOpen,
  Bot,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  Clock3,
  FileText,
  FolderOpen,
  ListTodo,
  Loader2,
  Mic,
  Moon,
  NotebookPen,
  Paperclip,
  Plus,
  Search,
  Send,
  Settings,
  Sparkles,
  SunMedium,
  Trash2,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { api, hasActiveSession, setSessionProfile as persistSessionProfile } from "./api";
import { AccountAccessCard } from "./components/shared/AccountAccessCard";
import { MemoryPage } from "./components/memory/MemoryPage";
import { AgentSettingsPage } from "./components/settings/AgentSettingsPage";
import { SchedulePage } from "./components/schedule/SchedulePage";
import { SettingsPage } from "./components/settings/SettingsPage";
import { TasksPage } from "./components/tasks/TasksPage";
import { getAccountSession, loginAccount, logoutAccount, registerAccount, restoreAccountSession } from "./services/auth";
import { sendChatMessage } from "./services/chat";
import { createConversation, deleteConversation, getConversation } from "./services/conversations";

const sidebarNavItems = [
  { key: "today", label: "浠婃棩", icon: SunMedium, path: "/" },
  { key: "tasks", label: "浠诲姟", icon: ListTodo, path: "/tasks" },
];

const utilityNavItems = [
  { key: "memory", label: "璁板繂", icon: BookOpen, path: "/memory" },
  { key: "schedule", label: "鏃ョ▼", icon: CalendarDays, path: "/schedule" },
  { key: "settings", label: "璁剧疆", icon: Settings, path: "/settings" },
];

const navItems = [...sidebarNavItems, ...utilityNavItems];

const quickActions = [
  { label: "鎼滅储璧勬枡", icon: Search, prompt: "鎼滅储璧勬枡锛氶」鐩柟娉曡娌夋穩" },
  { label: "瀹夋帓鏃堕棿", icon: CalendarDays, prompt: "瀹夋帓鏃堕棿锛氫粖澶╀笅鍗堢暀鍑轰竴灏忔椂娣卞害鍐欎綔" },
  { label: "鎬荤粨椤甸潰", icon: FileText, prompt: "鎬荤粨椤甸潰锛氳姒傛嫭浠婂ぉ浠诲姟銆佹棩绋嬪拰璁板繂" },
  { label: "璇煶杈撳叆", icon: Mic, prompt: "璇煶杈撳叆" },
];

const emptyData = {
  profile: {
    name: "林小雨",
    email: "xiaoyu.lin@mira.ai",
    avatarUrl: "https://api.dicebear.com/9.x/avataaars/svg?seed=Lin-Xiaoyu&backgroundColor=b6e3f4,c0aede,ffd5dc",
  },
  tasks: [],
  schedule: [],
  memories: [],
  messages: [],
  conversations: [],
  targetActions: 8,
};

function conversationIdFromPath(pathname) {
  const match = pathname.match(/^\/chat\/([^/]+)/);
  return match ? decodeURIComponent(match[1]) : "";
}

function messageContent(message) {
  return message.content || message.text || "";
}

function formatClientTime(value) {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit", hour12: false });
}

function App() {
  const [data, setData] = useState(emptyData);
  const [path, setPath] = useState(() => window.location.pathname);
  const [status, setStatus] = useState("loading");
  const [apiError, setApiError] = useState("");
  const [activeNav, setActiveNav] = useState("today");
  const [mode, setMode] = useState("瀵硅瘽");
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState("");
  const [modal, setModal] = useState(null);
  const [toast, setToast] = useState("");
  const [busyAction, setBusyAction] = useState("");
  const [sessionProfile, setSessionProfile] = useState(() => getAccountSession());
  const [searchPayload, setSearchPayload] = useState({ query: "", source: "", error: "", results: [] });
  const [, setAiSource] = useState("not-configured");
  const [conversations, setConversations] = useState([]);
  const [currentConversationId, setCurrentConversationId] = useState(() => conversationIdFromPath(window.location.pathname));
  const [currentMessages, setCurrentMessages] = useState([]);
  const [messageStatus, setMessageStatus] = useState("idle");
  const [messageError, setMessageError] = useState("");

  useEffect(() => {
    loadBootstrap();
    // Bootstrap should run once; route changes are handled by the popstate/path effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const syncRoute = () => setPath(window.location.pathname);
    window.addEventListener("popstate", syncRoute);
    return () => window.removeEventListener("popstate", syncRoute);
  }, []);

  useEffect(() => {
    const routeConversationId = conversationIdFromPath(path);
    if (routeConversationId && routeConversationId !== currentConversationId) {
      openConversation(routeConversationId, { push: false });
    }
    if (path === "/" && conversations.length && status === "ready") {
      openConversation(conversations[0].id, { replace: true });
    }
    // This lightweight router intentionally reacts only to the path string.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(""), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  async function loadBootstrap() {
    await restoreAccountSession();
    if (!hasActiveSession()) {
      setSessionProfile(null);
      setStatus("ready");
      setApiError("");
      setConversations([]);
      setCurrentConversationId("");
      setCurrentMessages([]);
      return;
    }

    const currentSession = getAccountSession();
    setSessionProfile(currentSession);
    setStatus("loading");
    setApiError("");
    try {
      const payload = await api.bootstrap();
      setSessionProfile((current) => ({
        name: current?.name || payload.profile?.name || "",
        email: current?.email || payload.profile?.email || "",
        role: current?.role || payload.settings?.profile?.role || "",
        avatarUrl: current?.avatarUrl || payload.profile?.avatarUrl || "",
      }));
      setData(payload);
      const loadedConversations = payload.conversations || [];
      setConversations(loadedConversations);
      setStatus("ready");
      const routeConversationId = conversationIdFromPath(window.location.pathname);
      const existingConversation = loadedConversations.find((conversation) => conversation.id === routeConversationId);
      const nextConversationId = existingConversation?.id || loadedConversations[0]?.id;
      const pathname = window.location.pathname;
      if (routeConversationId && nextConversationId) {
        await openConversation(nextConversationId, { replace: !existingConversation });
      } else if (pathname === "/" && nextConversationId) {
        await openConversation(nextConversationId, { replace: true });
      } else if (pathname === "/" || pathname.startsWith("/chat/")) {
        await createNewConversation({ replace: true, quiet: true });
      } else if (nextConversationId) {
        setCurrentConversationId(nextConversationId);
      }
    } catch (error) {
      setApiError(error.message);
      setStatus("error");
    }
  }

  const filtered = useMemo(() => {
    const word = query.trim().toLowerCase();
    if (!word) return { ...data, messages: currentMessages };
    const hit = (text) => text.toLowerCase().includes(word);
    return {
      ...data,
      tasks: data.tasks.filter((item) => hit(item.title + " " + item.detail + " " + item.priority)),
      schedule: data.schedule.filter((item) => hit(item.time + " " + item.title + " " + item.detail)),
      memories: data.memories.filter((item) => hit(item.text + " " + item.date)),
      messages: currentMessages.filter((item) => hit(messageContent(item))),
    };
  }, [currentMessages, data, query]);

  const completed = data.tasks.filter((task) => task.done).length;
  const calculatedProgress = Math.round((completed / Math.max(data.tasks.length, 1)) * 100);
  const progress = data.progress ?? calculatedProgress;

  function showToast(message) {
    setToast(message);
  }

  function syncSessionProfilePreview(partial) {
    setSessionProfile((current) => {
      const next = {
        name: partial?.name ?? current?.name ?? data.profile?.name ?? "",
        email: partial?.email ?? current?.email ?? data.profile?.email ?? "",
        role: partial?.role ?? current?.role ?? data.profile?.role ?? "",
        avatarUrl: partial?.avatarUrl ?? current?.avatarUrl ?? data.profile?.avatarUrl ?? "",
      };
      persistSessionProfile(next);
      return next;
    });

    setData((current) => ({
      ...current,
      profile: {
        ...current.profile,
        ...partial,
      },
    }));
  }

  function navigate(nextPath, options = {}) {
    if (options.replace) window.history.replaceState({}, "", nextPath);
    else window.history.pushState({}, "", nextPath);
    setPath(nextPath);
    const nextItem = navItems.find((item) => item.path === nextPath);
    if (nextItem) setActiveNav(nextItem.key);
    else if (nextPath === "/" || nextPath.startsWith("/chat/")) setActiveNav("today");
  }

  async function openConversation(id, options = {}) {
    if (!id) return;
    setMessageStatus("loading");
    setMessageError("");
    try {
      const payload = await getConversation(id);
      setCurrentConversationId(payload.conversation.id);
      setCurrentMessages(payload.messages || []);
      setMessageStatus("ready");
      const nextPath = `/chat/${encodeURIComponent(payload.conversation.id)}`;
      if (options.push !== false && window.location.pathname !== nextPath) {
        navigate(nextPath, { replace: options.replace });
      }
    } catch (error) {
      setMessageStatus("error");
      setMessageError(error.message);
      if (!options.quiet) showToast(error.message);
      const fallback = conversations.find((conversation) => conversation.id !== id);
      if (fallback) {
        await openConversation(fallback.id, { replace: true, quiet: true });
      } else {
        await createNewConversation({ replace: true, quiet: true });
      }
    }
  }

  async function createNewConversation(options = {}) {
    setBusyAction("create-conversation");
    try {
      const payload = await createConversation({ title: "新对话" });
      setConversations(payload.conversations || [payload.conversation]);
      setCurrentConversationId(payload.conversation.id);
      setCurrentMessages([]);
      setMessageStatus("ready");
      setMessageError("");
      navigate(`/chat/${encodeURIComponent(payload.conversation.id)}`, { replace: options.replace });
      if (!options.quiet) showToast("鏂板璇濆凡鍒涘缓");
    } catch (error) {
      showToast(error.message);
    } finally {
      setBusyAction("");
    }
  }

  async function removeConversation(id) {
    if (!id) return;
    if (!window.confirm("鍒犻櫎鍚庤瀵硅瘽鐨勬秷鎭皢鏃犳硶鎭㈠锛岀‘璁ょ户缁紵")) return;
    setBusyAction(`delete-conversation-${id}`);
    try {
      const payload = await deleteConversation(id);
      setConversations(payload.conversations || []);
      const nextId = payload.activeConversationId || payload.conversations?.[0]?.id;
      showToast("对话已删除");
      if (nextId) await openConversation(nextId, { replace: true, quiet: true });
      else await createNewConversation({ replace: true, quiet: true });
    } catch (error) {
      showToast(error.message);
    } finally {
      setBusyAction("");
    }
  }

  async function runAction(label, fn) {
    setBusyAction(label);
    try {
      await fn();
    } catch (error) {
      showToast(error.message);
    } finally {
      setBusyAction("");
    }
  }

  async function toggleTask(task) {
    await runAction(`task-${task.id}`, async () => {
      const payload = await api.updateTask(task.id, { done: !task.done });
      setData((current) => ({ ...current, tasks: payload.tasks }));
      showToast(task.done ? "任务已恢复" : "任务已完成");
    });
  }

  async function deleteTask(id) {
    await runAction(`delete-task-${id}`, async () => {
      const payload = await api.deleteTask(id);
      setData((current) => ({ ...current, tasks: payload.tasks }));
      showToast("任务已删除");
    });
  }

  async function deleteSchedule(id) {
    await runAction(`delete-schedule-${id}`, async () => {
      const payload = await api.deleteSchedule(id);
      setData((current) => ({ ...current, schedule: payload.schedule }));
      showToast("日程已删除");
    });
  }

  async function deleteMemory(id) {
    await runAction(`delete-memory-${id}`, async () => {
      const payload = await api.deleteMemory(id);
      setData((current) => ({ ...current, memories: payload.memories }));
      showToast("记忆已删除");
    });
  }

  async function submitCreate(type, formData) {
    await runAction(`create-${type}`, async () => {
      if (type === "task") {
        const payload = await api.createTask(formData);
        setData((current) => ({ ...current, tasks: payload.tasks }));
      }
      if (type === "schedule") {
        const payload = await api.createSchedule(formData);
        setData((current) => ({ ...current, schedule: payload.schedule }));
      }
      if (type === "memory") {
        const payload = await api.createMemory(formData);
        setData((current) => ({ ...current, memories: payload.memories }));
      }
      setModal(null);
      showToast("已保存");
    });
  }

  async function submitLogin(formData) {
    await runAction("login", async () => {
      const action = formData.mode === "register" ? registerAccount : loginAccount;
      const payload = await action(formData);
      if (payload.session) {
        setSessionProfile(getAccountSession());
        setData((current) => ({ ...current, profile: payload.profile }));
        setModal(null);
        await loadBootstrap();
        showToast(formData.mode === "register" ? "璐︽埛宸插垱寤哄苟鍚屾" : "璐︽埛宸插垏鎹㈠苟鍚屾");
        return;
      }

      setModal({ type: "profile", title: "Account and login" });
      showToast("Registration created. Please confirm your email before logging in.");
    });
  }

  async function clearAccountSession() {
    await runAction("logout", async () => {
      await logoutAccount();
      setSessionProfile(null);
      setModal(null);
      await loadBootstrap();
      showToast("Logged out of the current account.");
    });
  }

  async function submitAssistant(event) {
    event?.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setDraft("");
    let targetConversationId = currentConversationId;
    if (!targetConversationId) {
      const payload = await createConversation({ title: "新对话" });
      targetConversationId = payload.conversation.id;
      setConversations(payload.conversations || [payload.conversation]);
      setCurrentConversationId(targetConversationId);
      navigate(`/chat/${encodeURIComponent(targetConversationId)}`, { replace: true });
    }

    const optimisticMessage = {
      id: `pending-${Date.now()}`,
      conversationId: targetConversationId,
      role: "user",
      content: text,
      createdAt: new Date().toISOString(),
    };
    setCurrentMessages((messages) => [...messages, optimisticMessage]);
    setMessageError("");

    await runAction("assistant", async () => {
      try {
        const payload = await sendChatMessage({
          conversationId: targetConversationId,
          content: text,
          messages: currentMessages,
        });
        setCurrentMessages(payload.messages || []);
        setConversations(payload.conversations || conversations);
        setAiSource(payload.source || "llm-api");
        showToast("AI API 已回复");
      } catch (error) {
        setMessageError(error.message);
        showToast(`鍙戦€佸け璐ワ細${error.message}`);
        try {
          const refreshed = await getConversation(targetConversationId);
          setCurrentMessages(refreshed.messages || []);
        } catch {
          setCurrentMessages((messages) => messages.filter((message) => message.id !== optimisticMessage.id));
        }
      }
    });
  }

  async function handleQuick(action) {
    if (action.label === "璇煶杈撳叆") {
      startVoice();
      return;
    }
    if (action.label === "鎼滅储璧勬枡") {
      await runAction("search", async () => {
        const payload = await api.search("椤圭洰鏂规硶璁烘矇娣€");
        setSearchPayload(payload);
        setModal({ type: "search", title: "鎼滅储璧勬枡" });
      });
      return;
    }
    setDraft(action.prompt);
  }

  function startVoice() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      showToast("褰撳墠娴忚鍣ㄤ笉鏀寔璇煶璇嗗埆");
      return;
    }
    const recognition = new SpeechRecognition();
    recognition.lang = "zh-CN";
    recognition.onresult = (event) => setDraft(event.results[0][0].transcript);
    recognition.onerror = () => showToast("璇煶璇嗗埆澶辫触");
    recognition.start();
    showToast("姝ｅ湪鑱嗗惉");
  }

  function exportData() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "mira-data.json";
    link.click();
    URL.revokeObjectURL(url);
    showToast("数据已导出");
  }

  const currentNavLabel = navItems.find((item) => item.key === activeNav)?.label || "浠婃棩";
  const routedPage = path === "/tasks" || path === "/schedule" || path === "/settings" || path === "/settings/mira" || path === "/memory";

  if (routedPage) {
    const PageComponent =
      path === "/tasks"
        ? TasksPage
        : path === "/schedule"
          ? SchedulePage
          : path === "/settings" || path === "/settings/mira"
            ? path === "/settings/mira"
              ? AgentSettingsPage
              : SettingsPage
            : MemoryPage;
    const routeKey = path.startsWith("/settings") ? "settings" : navItems.find((item) => item.path === path)?.key || "today";
    return (
      <main className="screen">
        <Sidebar
          profile={data.profile}
          activeNav={routeKey}
          onNavigate={navigate}
          conversations={conversations}
          activeConversationId={currentConversationId}
          onConversationSelect={(id) => openConversation(id)}
          onDeleteConversation={removeConversation}
          onCreate={() => createNewConversation()}
          onProfile={() => navigate("/settings")}
        />
        <section className="glass-frame route-frame">
          <TopUtilityTools activeNav={routeKey} onNavigate={navigate} showToast={showToast} />
          <PageComponent
            showToast={showToast}
            onNavigate={navigate}
            onOpenAccountDialog={() => setModal({ type: "profile", title: "账户与登录" })}
            sessionProfile={sessionProfile}
            onSessionProfileChange={syncSessionProfilePreview}
          />
        </section>
        {toast ? <div className="toast">{toast}</div> : null}
      </main>
    );
  }

  return (
    <main className="screen">
      <Sidebar
        profile={data.profile}
        activeNav={activeNav}
        onNavigate={navigate}
        conversations={conversations}
        activeConversationId={currentConversationId}
        onConversationSelect={(id) => openConversation(id)}
        onDeleteConversation={removeConversation}
        onCreate={() => createNewConversation()}
        onProfile={() => setModal({ type: "profile", title: "账户与登录" })}
      />

      <section className="glass-frame">
        <section className="work-area">
          <header className="top-row">
            <div>
              <h1>AI 指挥台</h1>
            </div>
            <TopUtilityTools activeNav={activeNav} onNavigate={navigate} showToast={showToast} />
          </header>

          <div className="tabs" role="tablist">
            {["瀵硅瘽", "璁″垝", "绗旇"].map((item) => (
              <button
                key={item}
                className={mode === item ? "tab active" : "tab"}
                onClick={() => setMode(item)}
                role="tab"
                aria-selected={mode === item}
              >
                {item}
              </button>
            ))}
          </div>

          {status === "loading" ? <StatePanel icon={<Loader2 className="spin" />} title="正在连接 API" text="正在加载任务、日程和记忆。" /> : null}
          {status === "error" ? <StatePanel icon={<Bot />} title="API 鍔犺浇澶辫触" text={apiError} action="閲嶈瘯" onAction={loadBootstrap} /> : null}

          {status === "ready" ? (
            <>
              <ProgressCard progress={progress} targetCount={data.targetActions ?? 8} onDetail={() => setModal({ type: "progress", title: "浠婃棩杩涘害" })} />

              {mode === "瀵硅瘽" ? (
                <ChatPanel
                  messages={filtered.messages}
                  draft={draft}
                  setDraft={setDraft}
                  onSubmit={submitAssistant}
                  onQuick={handleQuick}
                  busy={busyAction === "assistant"}
                  status={messageStatus}
                  error={messageError}
                  conversation={conversations.find((conversation) => conversation.id === currentConversationId)}
                />
              ) : null}

              {mode === "璁″垝" ? (
                <PlanPanel
                  onCreateTask={() => setModal({ type: "task", title: "鏂板缓浠诲姟" })}
                  onCreateSchedule={() => setModal({ type: "schedule", title: "鏂板缓鏃ョ▼" })}
                  onCreateMemory={() => setModal({ type: "memory", title: "鏂板缓璁板繂" })}
                />
              ) : null}

              {mode === "绗旇" ? <NotesPanel memories={filtered.memories} /> : null}
            </>
          ) : null}
        </section>

        <aside className="info-rail">
          <RailCard title="浠婃棩鏃ョ▼" icon={<Settings size={15} />} action="鏌ョ湅鏃ュ巻" onAction={() => setModal({ type: "calendar", title: "浠婃棩鏃ョ▼" })}>
            <ScheduleList items={filtered.schedule} onDetail={(item) => setModal({ type: "detail", title: item.title, item })} onDelete={deleteSchedule} />
          </RailCard>

          <RailCard title="浠诲姟娓呭崟" icon={<NotebookPen size={16} />} action="鏂板缓" onAction={() => setModal({ type: "task", title: "鏂板缓浠诲姟" })}>
            <TaskList items={filtered.tasks.slice(0, 4)} onToggle={toggleTask} onDelete={deleteTask} busyAction={busyAction} />
            <button className="view-all" onClick={() => setModal({ type: "tasks", title: "鍏ㄩ儴浠诲姟" })}>
              查看全部（{data.tasks.length}）
            </button>
          </RailCard>

          <RailCard title="璁板繂" action="鏌ョ湅鍏ㄩ儴" onAction={() => setModal({ type: "memories", title: "鍏ㄩ儴璁板繂" })}>
            <MemoryList items={filtered.memories.slice(0, 3)} onDelete={deleteMemory} compact />
          </RailCard>

          <RailCard title="蹇嵎鎿嶄綔">
            <div className="quick-actions">
              <button onClick={() => setModal({ type: "memory", title: "鏂板缓绗旇" })}><NotebookPen size={16} />鏂板缓绗旇</button>
              <button onClick={exportData}><FileText size={16} />淇濆瓨缃戦〉</button>
              <button onClick={startVoice}><Mic size={16} />褰曢煶绗旇</button>
              <button onClick={() => setModal({ type: "files", title: "打开文件夹" })}><FolderOpen size={16} />打开文件夹</button>
            </div>
          </RailCard>
        </aside>
      </section>

      <label className="global-search">
        <Search size={17} />
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={"在 " + currentNavLabel + " 中搜索"} />
      </label>

      {modal ? (
        <Modal
          modal={modal}
          data={data}
          sessionProfile={sessionProfile}
          searchPayload={searchPayload}
          onClose={() => setModal(null)}
          onSubmitCreate={submitCreate}
          onSubmitLogin={submitLogin}
          onLogoutAccount={clearAccountSession}
          onToggleTask={toggleTask}
          onDeleteTask={deleteTask}
          onDeleteSchedule={deleteSchedule}
          onDeleteMemory={deleteMemory}
          onSessionProfileChange={syncSessionProfilePreview}
          busyAction={busyAction}
        />
      ) : null}

      {toast ? <div className="toast">{toast}</div> : null}
    </main>
  );
}

function Sidebar({
  profile,
  activeNav,
  conversations = [],
  activeConversationId,
  onNavigate,
  onCreate,
  onProfile,
  onConversationSelect,
  onDeleteConversation,
}) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark"><Sparkles size={22} /></div>
        <strong>Mira</strong>
        <button onClick={onProfile} aria-label="灞曞紑鐢ㄦ埛鑿滃崟"><ChevronDown size={16} /></button>
      </div>

      <div className="device-art" aria-hidden="true">
        <div className="screws"><i /><i /><i /><i /></div>
        <div className="perforation">{Array.from({ length: 176 }).map((_, index) => <span key={index} />)}</div>
        <div className="dial">
          <div className="dial-line" />
          <div className="dial-window"><AudioBars /><small>Mira</small></div>
        </div>
      </div>

      <nav className="nav-list">
        {sidebarNavItems.map(({ key, label, icon: Icon, path }) => (
          <button key={key} className={activeNav === key ? "nav-item active" : "nav-item"} onClick={() => onNavigate(path)}>
            <Icon size={21} />
            <span>{label}</span>
          </button>
        ))}
      </nav>

      <section className="conversation-block">
        <header>
          <span>瀵硅瘽</span>
          <button onClick={onCreate} aria-label="鏂板缓瀵硅瘽"><Plus size={16} /></button>
        </header>
        <div className="conversation-list">
          {conversations.map((conversation) => (
            <article className={activeConversationId === conversation.id ? "conversation-item active" : "conversation-item"} key={conversation.id}>
              <button onClick={() => onConversationSelect?.(conversation.id)}>
                <strong>{conversation.title}</strong>
                <small>{conversation.updatedAt ? new Date(conversation.updatedAt).toLocaleString("zh-CN", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }) : "鍒氬垰"}</small>
              </button>
              <button className="conversation-delete" onClick={() => onDeleteConversation?.(conversation.id)} aria-label="鍒犻櫎瀵硅瘽"><Trash2 size={13} /></button>
            </article>
          ))}
        </div>
      </section>

      <button className="profile-card" onClick={onProfile}>
        <img
          src={profile.avatarUrl || "https://api.dicebear.com/9.x/avataaars/svg?seed=Lin-Xiaoyu&backgroundColor=b6e3f4,c0aede,ffd5dc"}
          alt={profile.name}
        />
        <span>
          <strong>{profile.name}</strong>
          <small>{profile.email}</small>
        </span>
        <ChevronRight size={18} />
      </button>
    </aside>
  );
}

function TopUtilityTools({ activeNav, onNavigate, showToast }) {
  return (
    <div className="top-tools">
      <IconButton label="閫氱煡" onClick={() => showToast("鏆傛棤鏂伴€氱煡")}>
        <Bell size={18} />
      </IconButton>
      <IconButton label="鏃ラ棿妯″紡" onClick={() => showToast("褰撳墠涓洪珮淇濈湡娴呰壊妯″紡")}>
        <SunMedium size={18} />
      </IconButton>
      {utilityNavItems.map(({ key, label, icon: Icon, path }) => (
        <IconButton key={key} label={label} active={activeNav === key} onClick={() => onNavigate(path)}>
          <Icon size={18} />
        </IconButton>
      ))}
    </div>
  );
}

function ProgressCard({ progress, targetCount, onDetail }) {
  return (
    <section className="progress-card">
      <span className="fake-screw top-left" />
      <span className="fake-screw top-right" />
      <span className="fake-screw bottom-left" />
      <span className="fake-screw bottom-right" />
      <div className="progress-head">
        <div>
          <h2>浠婃棩杩涘害</h2>
          <p>一切进展顺利，继续保持专注。</p>
        </div>
        <div className="mini-line" aria-hidden="true" />
      </div>
      <div className="progress-row">
        <div className="progress-track">
          <div style={{ width: String(progress) + "%" }}>{progress}% 完成</div>
        </div>
        <span className="target">鐩爣 {targetCount} 涓鍔ㄩ」</span>
        <button onClick={onDetail}>鏌ョ湅璇︽儏 <ChevronRight size={15} /></button>
      </div>
    </section>
  );
}

function ChatPanel({ messages, draft, setDraft, onSubmit, onQuick, busy, status, error, conversation }) {
  const messagesRef = React.useRef(null);

  React.useEffect(() => {
    if (messagesRef.current) {
      messagesRef.current.scrollTop = messagesRef.current.scrollHeight;
    }
  }, [messages]);

  return (
    <section className="chat-zone">
      <div className="chat-context">
        <span>{conversation?.title || "新对话"}</span>
        <small>{status === "loading" ? "姝ｅ湪鍔犺浇娑堟伅" : "鐙珛浼氳瘽"}</small>
      </div>
      <div className="messages" ref={messagesRef}>
        {status === "loading" ? <EmptyLine text="姝ｅ湪鍔犺浇褰撳墠瀵硅瘽..." /> : null}
        {status !== "loading" && messages.length === 0 ? <EmptyLine text="这个对话还没有消息。" /> : null}
        {messages.map((message) => <MessageBubble key={message.id} message={message} />)}
        {busy ? (
          <article className="message assistant thinking">
            <div className="message-avatar"><Sparkles size={18} /></div>
            <div className="bubble-wrap">
              <div className="message-meta"><strong>Mira</strong><span>鎬濊€冧腑</span></div>
              <div className="bubble"><p><Loader2 className="spin inline-spin" size={15} /> Mira 姝ｅ湪鎬濊€?..</p></div>
            </div>
          </article>
        ) : null}
        {error ? <p className="chat-error">{error}</p> : null}
      </div>
      <div className="quick-row">
        {quickActions.map(({ label, icon: Icon, prompt }) => (
          <button key={label} onClick={() => onQuick({ label, prompt })}>
            <Icon size={18} />
            {label}
          </button>
        ))}
      </div>
      <form className="composer" onSubmit={onSubmit}>
        <button type="button" aria-label="闄勪欢"><Paperclip size={20} /></button>
        <input value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="鍛婅瘔 Mira 浣犳兂鎺ㄨ繘浠€涔?.." />
        <button className="send" type="submit" aria-label="发送" disabled={busy}>
          {busy ? <Loader2 className="spin" size={20} /> : <Send size={20} />}
        </button>
      </form>
      <p className="fine-print">Mira 可能会犯错，请核对重要信息。</p>
    </section>
  );
}

function MessageBubble({ message }) {
  const assistant = message.role === "assistant";
  const text = messageContent(message);
  const time = message.time || formatClientTime(message.createdAt);
  return (
    <article className={assistant ? "message assistant" : "message user"}>
      <div className="message-avatar">{assistant ? <Sparkles size={18} /> : "你"}</div>
      <div className="bubble-wrap">
        <div className="message-meta"><strong>{assistant ? "Mira" : "你"}</strong><span>{time}</span></div>
        <div className="bubble">
          <MarkdownContent text={text} />
          {message.actions?.length ? (
            <div className="bubble-actions">
              {message.actions.map((action) => <button key={action}>{action}</button>)}
            </div>
          ) : null}
        </div>
      </div>
    </article>
  );
}

function MarkdownContent({ text }) {
  return (
    <div className="markdown-content">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ ...props }) => <a {...props} target="_blank" rel="noreferrer" />,
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}

function RailCard({ title, icon, action, onAction, children }) {
  return (
    <section className="rail-card">
      <header>
        <div>{icon}<h2>{title}</h2></div>
        {action ? <button onClick={onAction}>{action}</button> : null}
      </header>
      {children}
    </section>
  );
}

function ScheduleList({ items, onDetail, onDelete }) {
  if (!items.length) return <EmptyLine text="暂无日程。" />;
  return (
    <div className="schedule-list">
      {items.map((item) => (
        <article className={"schedule-item " + (item.color || "cyan")} key={item.id}>
          <button className="schedule-main" onClick={() => onDetail(item)}>
            <time>{item.time}</time>
            <span><strong>{item.title}</strong><small>{item.detail}</small></span>
            <ChevronRight size={16} />
          </button>
          <button className="row-delete" onClick={() => onDelete(item.id)} aria-label="鍒犻櫎鏃ョ▼"><Trash2 size={14} /></button>
        </article>
      ))}
    </div>
  );
}

function TaskList({ items, onToggle, onDelete, busyAction }) {
  if (!items.length) return <EmptyLine text="暂无任务。" />;
  return (
    <div className="task-list">
      {items.map((task) => (
        <article className={task.done ? "task-line done" : "task-line"} key={task.id}>
          <button className="task-check" onClick={() => onToggle(task)} disabled={busyAction === ("task-" + task.id)}>
            {task.done ? <Check size={12} /> : null}
          </button>
          <button className="task-copy" onClick={() => onToggle(task)}>
            <span>{task.title}</span>
          </button>
          <strong className={"priority p-" + task.priority}>{task.priority}</strong>
          <span className="task-time">{task.detail}</span>
          <button className="row-delete" onClick={() => onDelete(task.id)} aria-label="鍒犻櫎浠诲姟"><Trash2 size={14} /></button>
        </article>
      ))}
    </div>
  );
}

function MemoryList({ items, onDelete, compact }) {
  if (!items.length) return <EmptyLine text="暂无记忆。" />;
  return (
    <div className={compact ? "memory-list compact" : "memory-list"}>
      {items.map((item) => (
        <article key={item.id}>
          <p>{item.text}</p>
          <time>{item.date}</time>
          {onDelete ? <button className="row-delete" onClick={() => onDelete(item.id)} aria-label="鍒犻櫎璁板繂"><Trash2 size={14} /></button> : null}
        </article>
      ))}
    </div>
  );
}

function PlanPanel({ onCreateTask, onCreateSchedule, onCreateMemory }) {
  return (
    <section className="plan-panel">
      <button onClick={onCreateTask}><ListTodo size={20} />鍒涘缓浠诲姟</button>
      <button onClick={onCreateSchedule}><Clock3 size={20} />瀹夋帓鏃ョ▼</button>
      <button onClick={onCreateMemory}><BookOpen size={20} />淇濆瓨璁板繂</button>
    </section>
  );
}

function NotesPanel({ memories }) {
  return (
    <section className="notes-panel">
      <h2>璁板繂鎽樿</h2>
      <MemoryList items={memories} />
    </section>
  );
}

function Modal({
  modal,
  data,
  sessionProfile,
  searchPayload,
  onClose,
  onSubmitCreate,
  onSubmitLogin,
  onLogoutAccount,
  onToggleTask,
  onDeleteTask,
  onDeleteSchedule,
  onDeleteMemory,
  onSessionProfileChange,
  busyAction,
}) {
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <section className={modal.type === "profile" ? "modal-card account-modal" : "modal-card"} onMouseDown={(event) => event.stopPropagation()}>
        <header>
          <h2>{modal.title}</h2>
          <button onClick={onClose}>鍏抽棴</button>
        </header>
        {modal.type === "task" ? <CreateForm type="task" busy={busyAction === "create-task"} onSubmit={onSubmitCreate} /> : null}
        {modal.type === "schedule" ? <CreateForm type="schedule" busy={busyAction === "create-schedule"} onSubmit={onSubmitCreate} /> : null}
        {modal.type === "memory" ? <CreateForm type="memory" busy={busyAction === "create-memory"} onSubmit={onSubmitCreate} /> : null}
        {modal.type === "profile" ? (
          <AccountAccessCard
            profile={data.profile}
            sessionProfile={sessionProfile}
            busy={busyAction === "login" || busyAction === "logout"}
            onSubmit={onSubmitLogin}
            onLogout={onLogoutAccount}
            onSessionProfileChange={onSessionProfileChange}
          />
        ) : null}
        {modal.type === "calendar" ? <ScheduleList items={data.schedule} onDetail={() => {}} onDelete={onDeleteSchedule} /> : null}
        {modal.type === "tasks" ? (
          <TaskManager tasks={data.tasks} onToggle={onToggleTask} onDelete={onDeleteTask} busyAction={busyAction} />
        ) : null}
        {modal.type === "memories" ? <MemoryList items={data.memories} onDelete={onDeleteMemory} /> : null}
        {modal.type === "progress" ? <ProgressDetail tasks={data.tasks} /> : null}
        {modal.type === "detail" ? <Detail item={modal.item} /> : null}
        {modal.type === "search" ? <SearchResults payload={searchPayload} /> : null}
        {modal.type === "files" ? (
          <StatePanel
            icon={<FolderOpen />}
            title="文件"
            text="浏览器无法直接打开本地文件夹。这里保留操作反馈，真实文件上传可在下一步接入。"
          />
        ) : null}
        {modal.type === "settings" ? <SettingsPanel /> : null}
      </section>
    </div>
  );
}

function TaskManager({ tasks, onToggle, onDelete, busyAction }) {
  const [filter, setFilter] = useState("all");
  const [visibleCount, setVisibleCount] = useState(6);
  const filters = ["all", "pending", "completed", "high", "medium", "low"];
  const filteredTasks = tasks.filter((task) => {
    if (filter === "pending") return !task.done;
    if (filter === "completed") return task.done;
    if (["high", "medium", "low"].includes(filter)) return task.priority === filter;
    return true;
  });
  const visibleTasks = filteredTasks.slice(0, visibleCount);

  return (
    <section className="task-manager">
      <div className="filter-row" role="tablist" aria-label="任务筛选">
        {filters.map((item) => (
          <button
            key={item}
            className={filter === item ? "active" : ""}
            onClick={() => {
              setFilter(item);
              setVisibleCount(6);
            }}
          >
            {item}
          </button>
        ))}
      </div>
      <TaskList items={visibleTasks} onToggle={onToggle} onDelete={onDelete} busyAction={busyAction} />
      {visibleTasks.length < filteredTasks.length ? (
        <button className="load-more" onClick={() => setVisibleCount((count) => count + 6)}>
          加载更多（{filteredTasks.length - visibleTasks.length}）
        </button>
      ) : null}
    </section>
  );
}

function CreateForm({ type, onSubmit, busy }) {
  const [title, setTitle] = useState("");
  const [detail, setDetail] = useState("");
  const [time, setTime] = useState("15:00");
  const label = type === "task" ? "浠诲姟" : type === "schedule" ? "鏃ョ▼" : "璁板繂";
  return (
    <form className="modal-form" onSubmit={(event) => {
      event.preventDefault();
      if (type === "memory") onSubmit(type, { text: title });
      else if (type === "schedule") onSubmit(type, { time, title, detail });
      else onSubmit(type, { title, detail, priority: "medium" });
    }}>
      {type === "schedule" ? <input value={time} onChange={(event) => setTime(event.target.value)} placeholder="鏃堕棿锛屽 15:00" /> : null}
      <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder={label + "标题"} required />
      {type !== "memory" ? <input value={detail} onChange={(event) => setDetail(event.target.value)} placeholder="琛ュ厖淇℃伅" /> : null}
      <button type="submit" disabled={busy}>{busy ? "淇濆瓨涓?.." : "淇濆瓨"}</button>
    </form>
  );
}

function SearchResults({ payload }) {
  const results = payload?.results || [];
  return (
    <section className="search-panel">
      <div className={payload?.error ? "search-status error" : "search-status"}>
        <strong>{payload?.source || "search"}</strong>
        <span>
          {payload?.error
            ? "外部搜索暂不可用：" + payload.error
            : "关键词：" + (payload?.query || "项目方法论研究")}
        </span>
      </div>
      {!results.length ? <EmptyLine text="没有搜索结果，已显示 fallback 状态。" /> : null}
      {results.length ? (
        <div className="search-results">
          {results.map((result) => (
            <a key={result.url} href={result.url} target="_blank" rel="noreferrer">
              <strong>{result.title}</strong>
              <span>{result.description}</span>
            </a>
          ))}
        </div>
      ) : null}
    </section>
  );
}

function ProgressDetail({ tasks }) {
  return (
    <div className="progress-detail">
      {tasks.map((task) => (
        <p key={task.id}>{task.done ? "已完成" : "待推进"} · {task.title}</p>
      ))}
    </div>
  );
}

function Detail({ item }) {
  return <div className="detail"><p>{item.time ? item.time + " 路 " : ""}{item.detail || item.text}</p></div>;
}

function SettingsPanel() {
  return <StatePanel icon={<Moon />} title="设置" text="通知、主题、AI 模型和授权配置已预留在环境变量与 API 层。" />;
}

function StatePanel({ icon, title, text, action, onAction }) {
  return (
    <section className="state-panel">
      {icon}
      <h2>{title}</h2>
      <p>{text}</p>
      {action ? <button onClick={onAction}>{action}</button> : null}
    </section>
  );
}

function EmptyLine({ text }) {
  return <p className="empty-line">{text}</p>;
}

function IconButton({ label, onClick, children, active = false }) {
  return <button className={active ? "icon-button active" : "icon-button"} onClick={onClick} aria-label={label} title={label}>{children}</button>;
}

function AudioBars() {
  return <span className="audio-bars">{Array.from({ length: 18 }).map((_, index) => <i key={index} />)}</span>;
}

export default App;
