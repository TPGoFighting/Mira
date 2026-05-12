# Mira 个人 AI 助理高保真复刻

这是一个基于参考效果图实现的个人 AI 助理 Web App。项目包含 React 前端、Express API 服务、可选 OpenAI-compatible AI 接入、MediaWiki 搜索接口、真实头像资源和完整交互反馈。

## 启动

```bash
npm install
npm run dev
```

前端地址：`http://127.0.0.1:5173/`  
API 地址：`http://127.0.0.1:8787/api`

## 环境变量

复制 `.env.example` 为 `.env` 后按需填写：

```bash
PORT=8787
VITE_API_BASE=/api
OPENAI_API_KEY=
OPENAI_MODEL=gpt-5.1-mini
OPENAI_BASE_URL=https://api.openai.com/v1
CUSTOM_AI_BASE_URL=
CUSTOM_AI_API_KEY=
CUSTOM_AI_MODEL=
```

未配置 AI key 时，`/api/assistant` 会返回明确的本地 fallback，不伪装成真实模型。

## API 列表

- `GET /api/health`
- `GET /api/bootstrap`
- `POST /api/auth/login`
- `POST /api/tasks`
- `PATCH /api/tasks/:id`
- `DELETE /api/tasks/:id`
- `POST /api/schedule`
- `DELETE /api/schedule/:id`
- `POST /api/memories`
- `DELETE /api/memories/:id`
- `GET /api/search?q=...`
- `POST /api/assistant`

## 美术资源

- Lucide Icons: https://lucide.dev/
- DiceBear Avatars API: https://www.dicebear.com/

更详细的资源和 API 说明在 `docs/resources.md`。

## 已实现功能

- 参考图玻璃拟物 UI：左侧设备栏、圆形旋钮、孔阵、青蓝发光进度条、深蓝选中态、橙色主按钮。
- 导航切换、tab 切换、弹窗、toast、loading、error、empty、fallback。
- 任务：新建、勾选、删除、筛选、加载更多。
- 日程：查看、详情弹窗、删除、新建。
- 记忆：查看、删除、新建。
- 搜索：真实请求 MediaWiki OpenSearch，失败时展示可见 fallback。
- AI：可选 OpenAI-compatible Responses API；无 key 时使用本地 fallback。
- 用户资料更新：通过 API 写入本地数据。
- 响应式：桌面和移动端均已验证。

## 已知差异

- 参考图中的用户头像不是原始真人图，项目使用 DiceBear 真实生成头像。
- 左侧硬件设备是 CSS 复刻，不是位图素材。
- 外部 Wikipedia 搜索可能受当前网络环境影响，失败时展示 error/fallback 状态。
- 真实 AI 需要配置环境变量；未配置时不会假装联网生成。
