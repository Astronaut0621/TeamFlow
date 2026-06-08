# TeamFlow 小组任务与协作管理平台

面向课程项目小组、学生团队和轻量级项目团队的协作管理平台。

## 技术栈

| 层次 | 技术 |
|------|------|
| 前端 | Vue 3 + Vite + Element Plus + Pinia + ECharts |
| 后端 | Node.js + Express + SQLite（内置 node:sqlite） |
| 认证 | JWT |
| 部署 | Docker + Nginx |

## 快速开始（本地）

### 后端

要求 Node.js **22.5+**（使用内置 `node:sqlite`，无需编译原生模块）。

```bash
cd backend
cp .env.example .env   # 可选
npm install
npm run seed           # 首次初始化演示数据
npm run dev
```

API：http://localhost:3000

### 前端

```bash
cd frontend
npm install
npm run dev
```

访问：http://localhost:5173

### 演示账号

| 用户名 | 密码 | 说明 |
|--------|------|------|
| zhangsan | 123456 | 项目负责人 |
| lisi / wangwu | 123456 | 普通成员 |
| admin | 123456 | 系统管理员 |

## Docker 部署

```bash
docker compose up -d --build
docker compose exec backend npm run seed   # 首次
```

访问：http://localhost:8080

## 功能清单

- 用户注册登录、个人设置、JWT 认证
- 工作台（项目数、待办、通知、截止提醒）
- 团队 / 项目 / 任务全流程管理
- 任务看板、评论、统计分析
- 操作日志、系统管理后台
- 权限控制、延期自动标记、截止前提醒

## 测试

```bash
cd backend
npm install
npm run seed          # 首次初始化演示数据
npm test              # 运行 API 与任务一测试
```

API 文档：启动后端后访问 http://localhost:3000/api/docs

强制重新初始化演示数据：

```bash
SEED_FORCE=1 npm run seed
```

## 项目结构

```
TeamFlow/
├── backend/          # Express API
│   ├── src/
│   │   ├── controllers/   # 请求响应层
│   │   ├── services/      # 业务逻辑层
│   │   ├── repositories/  # 数据访问层
│   │   ├── events/        # 项目事件流
│   │   ├── middleware/    # 认证与权限
│   │   ├── routes/        # 路由注册
│   │   ├── swagger/       # OpenAPI 文档
│   │   └── db/            # 数据库 schema 与迁移
│   └── test/
├── frontend/         # Vue 3 前端
├── docker-compose.yml
├── project.md        # 项目说明
└── README.md
```

## API 概览

| 模块 | 路径 |
|------|------|
| 认证 | `/api/auth/*`, `/api/user/*` |
| 团队 | `/api/teams` |
| 项目 | `/api/projects` |
| 里程碑 | `/api/projects/:id/milestones`, `/api/milestones/:id` |
| 任务 | `/api/tasks` |
| 任务依赖 | `/api/tasks/:id/dependencies`, `/api/projects/:id/dependency-graph` |
| 任务验收 | `/api/tasks/:id/submit-review`, `/accept`, `/reject` |
| 文件 | `/api/projects/:id/files`, `/api/files/:id/*` |
| 事件流 | `/api/projects/:id/events` |
| 项目纪要 | `/api/projects/:id/notes` |
| 通知 | `/api/notifications` |
| 风险统计 | `/api/projects/:id/health`, `/risk-radar`, ... |
| 日志 | `/api/logs/projects/:id` |
| 管理 | `/api/admin/*` |
| 文档 | `/api/docs`, `/api/openapi.json` |

完整设计见设计手册。
