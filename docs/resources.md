# Mira 资源与 API

## 美术资源

- Lucide Icons: https://lucide.dev/  
  用于所有线性界面图标。Lucide 图标仓库许可证为 MIT。
- DiceBear Avataaars HTTP API: https://www.dicebear.com/introduction/  
  用于用户头像，URL：`https://api.dicebear.com/9.x/avataaars/svg?...`。DiceBear 说明支持 HTTP API，Avataaars 样式可用于个人和商业用途。

## API

- 本地数据 API: `server/index.js`
  - `GET /api/bootstrap`
  - `POST /api/tasks`
  - `PATCH /api/tasks/:id`
  - `DELETE /api/tasks/:id`
  - `POST /api/schedule`
  - `DELETE /api/schedule/:id`
  - `POST /api/memories`
  - `DELETE /api/memories/:id`
  - `POST /api/assistant`
  - `POST /api/auth/login`
- OpenAI Responses API: https://platform.openai.com/docs/api-reference/responses  
  配置 `OPENAI_API_KEY` 后，`POST /api/assistant` 会真实调用 `/v1/responses`。
- MediaWiki OpenSearch API: https://www.mediawiki.org/wiki/API:Opensearch  
  `GET /api/search?q=` 会真实请求中文维基百科 OpenSearch。

## 启动

```bash
npm install
npm run dev
```

前端默认地址：`http://127.0.0.1:5173/`  
API 默认地址：`http://127.0.0.1:8787/api`
