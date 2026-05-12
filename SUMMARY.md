# Mira 项目总结

## 1. 项目概览

- 项目名称：`mira-personal-ai-assistant`
- 目标：构建一个拟物 / 玻璃拟态风格的个人 AI 助理 Web App，包含聊天、多会话、任务、日程、记忆、设置、智能体配置等能力。
- 当前前端技术栈：
  - React
  - Vite
  - Lucide React
  - `react-markdown` + `remark-gfm`
- 当前后端技术栈：
  - Node.js
  - Express 风格 API 服务
  - Supabase 作为主数据存储
- 部署：
  - 已接入并部署到 Vercel

---

## 2. 项目推进主线

### 阶段 A：视觉方向与首页搭建

- 基于用户提供的参考图，确定整体设计语言：
  - 浅色拟物 / 玻璃拟态
  - 深海军蓝主强调色
  - 橙色 CTA
  - 大圆角、轻外阴影、轻内阴影
  - 左侧固定 Sidebar + 中间主工作区 + 右侧信息栏
- 首页实现了以下主要区域：
  - Sidebar 品牌区、设备视觉卡片、导航区、对话列表区、用户卡片
  - 顶部工具按钮区
  - 聊天主区
  - 今日进度卡片
  - 右侧任务 / 日程 / 记忆 / 快捷操作卡片

关键文件：
- `src/App.jsx`
- `src/styles.css`

---

### 阶段 B：多页面扩展

- 新增并接入了以下页面：
  - `/tasks`
  - `/schedule`
  - `/memory`
  - `/settings`
  - `/settings/mira`
- 页面保持与首页一致的视觉风格和组件体系。

新增/重要目录：
- `src/components/tasks`
- `src/components/schedule`
- `src/components/memory`
- `src/components/settings`
- `src/services/tasks`
- `src/services/schedule`
- `src/services/memory`
- `src/services/settings`

---

### 阶段 C：聊天与多会话架构升级

- 将单会话聊天升级为多会话系统：
  - 每个会话独立 `conversationId`
  - 独立消息列表
  - 独立路由 `/chat/:conversationId`
  - 支持新建会话、切换会话、删除会话
- 修复了“新建对话后仍显示旧消息”的问题：
  - 原因：聊天区在无搜索条件时错误使用了全局消息数据
  - 解决：统一使用当前会话的 `currentMessages`
- 修复了“对话内容过长撑开页面”的布局问题：
  - 页面保持固定视口高度
  - 只有消息列表可滚动
  - 长文本 / Markdown / 代码块支持换行或滚动，不再撑开页面
- 优化了消息气泡宽度：
  - 根据内容自适应
  - 避免固定宽度造成大片空白

关键文件：
- `src/App.jsx`
- `src/services/conversations/*`
- `src/services/chat/*`
- `src/styles.css`

---

### 阶段 D：Mira 智能体配置

- 将 Mira 从固定助手升级为“可自定义大模型配置的智能体”。
- 新增 / 完善能力：
  - Provider 选择
    - OpenAI
    - Anthropic
    - Gemini
    - Ollama
    - OpenRouter
    - Custom OpenAI-Compatible
  - Base URL / Model / API Key / Stream / Timeout
  - Temperature / Max Tokens / Top P
  - System Prompt
  - 工具开关
  - 记忆与上下文开关
  - 测试连接
  - 配置保存 / 重置
- 设置页中的“AI 大模型接口”卡片改为可直接编辑并保存。

关键文件：
- `src/components/settings/SettingsPage.jsx`
- `src/components/settings/AgentSettingsPage.jsx`
- `src/services/agentConfig/*`
- `server/index.js`

---

### 阶段 E：真实 AI API 接入

- 默认聊天路径改为真实 LLM API。
- 已对接 OpenRouter / OpenAI-Compatible 等路径。
- 修复过的关键问题：
  1. OpenRouter Base URL 归一化
     - `https://openrouter.ai/api` 自动归一为 `https://openrouter.ai/api/v1`
  2. “已配置模型但仍提示未配置”的误判
     - 原因：服务端响应解析与配置识别逻辑有误
     - 解决：修正 provider/baseUrl 归一化和错误处理逻辑

关键文件：
- `server/index.js`
- `src/services/agentConfig/index.js`
- `src/services/chat/*`

---

### 阶段 F：后端存储升级为 Supabase

- 项目最初使用：
  - 本地 `server/data.json`
  - Vercel `/tmp/mira-data.json`
- 后续升级为 Supabase 主存储，并保留 JSON fallback 作为开发兜底。
- 新增统一持久化层：
  - 根据环境变量决定走 Supabase 还是本地 JSON
  - 首次空库支持从 `server/data.json` 导入 seed
- 数据表覆盖：
  - 账户
  - App 状态
  - 任务
  - 日程
  - 记忆
  - 对话
  - 消息

关键文件：
- `server/persistence.js`
- `server/supabase-schema.sql`
- `server/index.js`
- `.env.example`

相关环境变量：
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `MIRA_ACCOUNT_EMAIL`

---

### 阶段 G：账户隔离与登录前端

- 新增账户 / 登录前端能力：
  - 账户与登录弹窗
  - 账户切换
  - 会话识别
  - 个人资料同步
- 账户隔离逻辑：
  - 不同邮箱对应不同数据空间
  - 对话、消息、任务、日程、记忆、设置按账户隔离
- 当前并未接入完整 Supabase Auth，只实现了：
  - 前端本地 session
  - 请求头账户上下文
  - 后端按账户上下文读写数据

关键文件：
- `src/components/shared/AccountAccessCard.jsx`
- `src/services/auth/index.js`
- `src/api.js`
- `server/persistence.js`
- `server/index.js`

---

### 阶段 H：账户与头像能力优化

- 将账户头像从“图片 URL 输入”改为“本地上传”。
- 新增头像上传组件：
  - 本地文件选择
  - 文件类型限制
  - 文件大小限制（2MB）
  - 恢复默认头像
- 调整“账户与登录”弹窗：
  - 顶部头像右侧仅保留两个按钮：
    - `上传头像`
    - `使用默认头像`
  - 删除下方重复头像区域
- 上传头像后已实现全局同步：
  - 弹窗头部预览
  - Sidebar 底部用户卡片
  - 设置页相关资料区域
  - 本地会话存储

关键文件：
- `src/components/shared/AvatarUploadField.jsx`
- `src/components/shared/AccountAccessCard.jsx`
- `src/components/settings/SettingsPage.jsx`
- `src/App.jsx`

---

### 阶段 I：Markdown 渲染与移动端适配

- 聊天消息已支持 Markdown：
  - 标题
  - 列表
  - 粗体 / 斜体
  - 代码块
  - 表格
  - 引用
  - 链接
- 增加了对应的聊天 Markdown 样式。
- 完成了移动端适配：
  - 顶部工具区压缩
  - Sidebar 缩短并优化对话列表
  - 主区 / 设置页 / 任务页 / 日程页单列化
  - 输入区与卡片间距调整

关键文件：
- `src/App.jsx`
- `src/styles.css`

新增依赖：
- `react-markdown`
- `remark-gfm`

---

## 3. 重要视觉与交互调整

### Sidebar 与顶栏

- 删除了顶部“三个点”按钮。
- 将“记忆 / 日程 / 设置”从左侧导航移到顶部工具区。
- 删除左侧大按钮式“新建对话”，改为对话区右上角紧凑 `+`。
- 给侧栏对话列表腾出更大的滚动区域。

### 设置页

- 统一卡片、输入框、按钮、checkbox 风格。
- 通知 / 隐私勾选框改为绿色拟物玻璃风正方形。
- “重置全部设置”按钮圆角化，贴合全局风格。

### 任务列表

- 调整左侧任务完成标记：
  - 未完成：单个圆圈
  - 已完成：圆圈内带勾

关键文件：
- `src/App.jsx`
- `src/styles.css`

---

## 4. 遇到的主要问题与解决方案

### 4.1 新建会话后不是空会话

- 问题：新建对话后仍显示旧消息。
- 原因：消息展示层错误使用全局消息。
- 解决：统一切换到当前会话 `currentMessages`。

### 4.2 聊天长内容撑开页面

- 问题：消息过长导致页面整体被拉长，输入框被挤走。
- 解决：
  - 固定页面高度
  - 仅消息区滚动
  - 长文本、链接、代码块做溢出处理

### 4.3 `Failed to read the 'headers' property ... non ISO-8859-1`

- 问题：中文账户信息放进 header 导致请求失败。
- 解决：
  - 前端 header 值统一 `encodeURIComponent`
  - 后端统一 `decodeURIComponent`

关键文件：
- `src/api.js`
- `server/index.js`

### 4.4 `Failed to execute 'text' on 'Response': body stream already read`

- 问题：请求层先 `json()` 再 `text()`，重复读取响应流。
- 解决：统一先 `response.text()`，再尝试 JSON 解析。

关键文件：
- `src/api.js`

### 4.5 `API 431`

- 问题：上传本地头像后，base64 `avatarUrl` 被塞进请求头 `X-Mira-Account-Avatar`，导致 header 过大。
- 解决：移除头像 header，仅保留账户识别必要 header。

关键文件：
- `src/api.js`

### 4.6 账户串数据风险

- 问题：新邮箱账户不存在时可能回退到最近账户。
- 解决：明确邮箱上下文时，找不到即创建独立账户，不再回退。

关键文件：
- `server/persistence.js`

---

## 5. 关键文件清单

### 前端核心

- `src/App.jsx`
- `src/styles.css`
- `src/api.js`

### 共享组件

- `src/components/shared/AccountAccessCard.jsx`
- `src/components/shared/AvatarUploadField.jsx`
- `src/components/shared/PageScaffold.jsx`

### 页面组件

- `src/components/tasks/TasksPage.jsx`
- `src/components/schedule/SchedulePage.jsx`
- `src/components/memory/MemoryPage.jsx`
- `src/components/settings/SettingsPage.jsx`
- `src/components/settings/AgentSettingsPage.jsx`

### 服务层

- `src/services/auth/index.js`
- `src/services/chat/*`
- `src/services/conversations/*`
- `src/services/settings/*`
- `src/services/agentConfig/*`
- `src/services/tasks/*`
- `src/services/schedule/*`
- `src/services/memory/*`

### 后端核心

- `server/index.js`
- `server/persistence.js`
- `server/supabase-schema.sql`
- `server/data.json`

### 配置

- `.env.example`

---

## 6. 当前状态

- 已完成：
  - 首页与主视觉搭建
  - 多页面接入
  - 多会话聊天
  - Mira 智能体配置
  - 真实 AI API 路径接入
  - Supabase 主存储接入
  - 账户级数据隔离
  - 账户与登录弹窗
  - 本地头像上传与同步
  - Markdown 渲染
  - 移动端适配
  - 多个请求 / 布局 / header / 会话问题修复

- 当前架构特征：
  - 前端：React + Vite
  - 后端：Node API
  - 数据：Supabase + fallback JSON
  - 登录：本地 session + 请求头账户上下文
  - 还未使用完整 Supabase Auth

---

## 7. 当前已知限制

- 还没有完整接入 Supabase Auth：
  - 无正式注册 / 登录 / 退出
  - 无 JWT / session 校验
  - 当前仍是轻量账户识别方案
- 头像当前以 `data URL` 形式保存在现有资料字段中：
  - 适合当前功能联调
  - 不适合长期生产存储
- 部分历史中文文案在早期文件中曾出现编码混乱，已逐步清理，但仍建议后续统一巡检一次。
- 线上真实模型能力依赖环境变量和有效 API Key。

---

## 8. 下一步建议 / TODO

### 高优先级

1. 接入 Supabase Auth
   - 注册 / 登录 / 登出
   - 前端持有正式 session
   - 后端校验 JWT
   - 数据按真实用户 ID 隔离

2. 头像升级为对象存储方案
   - 不再保存 base64 到资料字段
   - 上传到 Supabase Storage / Vercel Blob / S3
   - 前端只保存可访问 URL

3. 聊天链路继续完善
   - 流式输出
   - 更明确的错误态与重试
   - 第一条消息自动生成会话标题

### 中优先级

4. 智能体配置与聊天能力进一步联动
   - 工具开关真正影响可用能力
   - 记忆开关真正影响读写流程
   - system prompt / model 参数完整透传

5. 设置与个人资料统一体验
   - 昵称 / 职位 / 邮箱也支持即时全局同步
   - 统一各入口的数据来源

6. 增强任务 / 日程 / 记忆能力
   - 编辑体验
   - 更细的筛选器
   - 更完善的冲突校验与详情展示

### 低优先级

7. 做一次样式清理
   - 收敛重复样式
   - 清理历史残留 class
   - 统一中文文案编码

8. 增加自动化验证
   - 聊天多会话切换
   - 设置页保存
   - 头像上传同步
   - 移动端关键页面快照

---

## 9. 交接建议

- 新 agent 接手时优先阅读：
  1. `src/App.jsx`
  2. `src/api.js`
  3. `src/components/settings/SettingsPage.jsx`
  4. `src/components/shared/AccountAccessCard.jsx`
  5. `server/index.js`
  6. `server/persistence.js`
- 若要继续推进产品可用性，推荐从以下方向开始：
  - `Supabase Auth`
  - 头像对象存储
  - 聊天流式返回
  - Mira 配置与聊天服务深度联动
