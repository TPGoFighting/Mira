export const TASK_STATUS = ["todo", "doing", "done"];
export const TASK_STATUS_LABEL = {
  todo: "待办",
  doing: "进行中",
  done: "已完成",
};

export const PRIORITIES = ["高", "中", "低"];

export const SCHEDULE_VIEWS = ["today", "week", "calendar"];
export const SCHEDULE_VIEW_LABEL = {
  today: "今日",
  week: "本周",
  calendar: "日历",
};

export const MEMORY_CATEGORIES = ["工作", "个人", "偏好", "学习", "关系"];

export const AGENT_PROVIDERS = ["openai", "anthropic", "gemini", "ollama", "openrouter", "custom", "compatible"];

export const AGENT_TOOL_KEYS = ["webSearch", "fileRead", "tasks", "schedule", "memory", "custom"];

export const AGENT_TOOL_LABEL = {
  webSearch: "Web Search",
  fileRead: "文件读取",
  tasks: "日程 / 任务",
  schedule: "日程管理",
  memory: "记忆管理",
  custom: "自定义工具",
};

export const MESSAGE_ROLES = ["user", "assistant", "system"];
