# TeamFlow 小组任务与协作管理平台

面向课程项目小组、学生团队和轻量级项目团队的协作管理平台。

## 技术栈

| 层次 | 技术 |
|------|------|
| 前端 | Vue 3 + Vite + Element Plus + Pinia + ECharts |
| 后端 | Node.js + Express + SQLite |
| 认证 | JWT |
| 部署 | Docker + Nginx |

## 快速开始（本地）

### 后端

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
npm test
```

## 项目结构

```
TeamFlow/
├── backend/          # Express API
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
| 任务 | `/api/tasks` |
| 通知 | `/api/notifications` |
| 日志 | `/api/logs/projects/:id` |
| 管理 | `/api/admin/*` |

完整设计见设计手册。
