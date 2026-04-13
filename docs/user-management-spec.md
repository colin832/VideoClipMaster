# VideoClipMaster 用户管理与 API Key 池系统设计规范

> ⚠️ **注意**: 这是设计文档，尚未实现。当前系统使用简单的 JWT 登录（src/components/UserManagement/UserLogin.tsx）和 localStorage 存储。

## 1. 项目概述

### 1.1 目标
为 VideoClipMaster 设计并实现一套完整的用户管理系统和 API Key 池系统，支持多用户、角色权限控制、用户自定义 API Key 池及智能 Key 轮换机制。

### 1.2 技术栈
- **前端**: Next.js 14 + React + Tailwind CSS + TypeScript (现有)
- **后端**: 腾讯云函数 (SCF) + API Gateway
- **数据库**: 腾讯云 JSON-RPC API 或 CFS 文件存储 (可选 PostgreSQL/MongoDB)
- **用户认证**: JWT Token 简单认证
- **静态网站**: 腾讯云 COS + CDN

### 1.3 现有系统对接
- 现有 `src/lib/director/ai_client.ts` - AI 客户端，支持自定义 API Key
- 现有 `.env.local` - 当前系统级 API Key 配置
- 现有 `src/app/api/` - 现有 API 路由

---

## 2. 数据模型

### 2.1 User (用户)
- id: string (UUID)
- username: string (唯一)
- email?: string
- passwordHash: string (bcrypt)
- role: 'admin' | 'user'
- createdAt/updatedAt: string (ISO 8601)
- lastLoginAt?: string
- isActive: boolean
- apiKeyPool: ApiKey[]
- usageLogs: UsageLog[]

### 2.2 ApiKey (API Key)
- id: string (UUID)
- userId: string
- keyName: string
- encryptedKey: string
- provider: 'anthropic' | 'openai' | 'gemini' | 'minimax'
- isActive: boolean
- priority: number (1-10)
- maxRequestsPerDay?: number
- currentRequestsToday: number
- totalRequests: number
- lastUsedAt?: string
- createdAt: string
- rotationMode: 'round_robin' | 'least_used' | 'priority'

### 2.3 UsageLog (使用日志)
- id: string
- userId: string
- apiKeyId: string
- endpoint: string
- model: string
- inputTokens/outputTokens: number
- status: 'success' | 'failed' | 'rate_limited'
- errorMessage?: string
- ipAddress?: string
- userAgent?: string
- createdAt: string

### 2.4 UserSession (用户会话)
- id: string
- userId: string
- token: string (JWT)
- expiresAt: string
- createdAt: string
- ipAddress?: string

---

## 3. 数据库存储方案

### 3.1 腾讯云 SCF + JSON 文件存储 (轻量级)
```
/data/users.json      - 用户列表
/data/apikeys.json    - API Key 列表
/data/sessions.json   - 会话列表
/data/usagelogs.json  - 使用日志
```

### 3.2 腾讯云 PostgreSQL (推荐生产环境)
使用腾讯云 PostgreSQL 或 TencentDB for MySQL 存储结构化数据。

---

## 4. API 端点设计

### 4.1 认证相关
- POST /api/auth/register - 注册新用户
- POST /api/auth/login - 用户登录
- POST /api/auth/logout - 用户登出
- GET /api/auth/me - 获取当前用户信息

### 4.2 用户管理 (Admin only)
- GET /api/admin/users - 获取所有用户列表
- PUT /api/admin/users/:userId - 更新用户信息
- DELETE /api/admin/users/:userId - 删除用户

### 4.3 API Key 管理
- GET /api/keys - 获取当前用户的 API Key 列表
- POST /api/keys - 添加新的 API Key
- PUT /api/keys/:keyId - 更新 API Key 信息
- DELETE /api/keys/:keyId - 删除 API Key
- POST /api/keys/:keyId/test - 测试 API Key 可用性

### 4.4 API Key 池调用
- POST /api/pool/chat - 使用 Key 池进行聊天请求
- GET /api/pool/status - 获取 Key 池状态

### 4.5 使用统计
- GET /api/usage - 获取当前用户的使用统计
- GET /api/admin/usage - 获取所有用户的使用统计 (Admin only)

---

## 5. API Key 池轮换算法

### 5.1 三种轮换模式

#### Round Robin (轮询)
按顺序依次使用每个 Key，简单高效。

#### Least Used (最少使用)
选择今日使用次数最少的 Key，平衡负载。

#### Priority (优先级)
优先使用高优先级 Key，优先级相同时使用最少使用策略。

### 5.2 速率限制处理
- 检查 maxRequestsPerDay 限制
- 429 错误后标记 Key 为受限状态
- 自动切换到其他可用 Key

### 5.3 失败重试与 Key 标记
- 遇到 429 标记 Key 并重试
- 遇到可重试错误 (网络超时等) 自动重试
- 所有 Key 均失败后返回错误

---

## 6. 前端组件设计

### 6.1 页面结构
- /login - 登录页面
- /register - 注册页面
- /dashboard - 用户仪表盘 (含 Key 池概览)
- /settings - 用户设置
- /keys - API Key 管理页面
- /usage - 使用统计页面
- /admin/users - 用户管理 (Admin only)
- /admin/keys - 全局 Key 池管理 (Admin only)

### 6.2 核心组件
- ApiKeyManager - API Key 管理器
- KeyPoolMonitor - Key 池监控
- UsageChart - 使用统计图表
- UserTable - 用户表格 (Admin)
- LoginForm/RegisterForm - 认证表单

---

## 7. 腾讯云函数 (SCF) 结构

### 7.1 函数列表
- video-clip-master-auth - 认证相关函数
- video-clip-master-users - 用户管理函数
- video-clip-master-keys - API Key 管理函数
- video-clip-master-pool - API Key 池调用函数
- video-clip-master-usage - 使用统计函数

### 7.2 目录结构
```
scf/
  auth/          - index.js, handler.js, jwt.js, password.js
  users/        - index.js, handler.js, repository.js
  keys/         - index.js, handler.js, repository.js, encryption.js
  pool/         - index.js, handler.js, selector.js, ratelimit.js
  usage/        - index.js, handler.js, aggregator.js
  shared/       - db.js, response.js, middleware.js, config.js
  package.json
```

### 7.3 API Gateway 路由配置
```
POST   /auth/register       -> video-clip-master-auth
POST   /auth/login          -> video-clip-master-auth
POST   /auth/logout         -> video-clip-master-auth
GET    /auth/me             -> video-clip-master-auth
GET    /admin/users         -> video-clip-master-users
PUT    /admin/users/:id     -> video-clip-master-users
DELETE /admin/users/:id     -> video-clip-master-users
GET    /keys                -> video-clip-master-keys
POST   /keys                -> video-clip-master-keys
PUT    /keys/:id            -> video-clip-master-keys
DELETE /keys/:id            -> video-clip-master-keys
POST   /keys/:id/test       -> video-clip-master-keys
POST   /pool/chat           -> video-clip-master-pool
GET    /pool/status         -> video-clip-master-pool
GET    /usage               -> video-clip-master-usage
GET    /admin/usage         -> video-clip-master-usage
```

### 7.4 SCF 依赖
- jsonwebtoken: ^9.0.0
- bcryptjs: ^2.4.3
- uuid: ^9.0.0

---

## 8. 前端对接改造

### 8.1 现有 ai_client.ts 改造
新增 getKeyFromPool() 函数从用户 Key 池获取 Key，支持 streamTextWithUserKey() 使用用户 Key。

### 8.2 新增 Store
- user-store.ts - 用户状态管理 (Zustand)
- apikeys-store.ts - API Key 状态管理

### 8.3 认证流程
使用 JWT Token，存储在 localStorage，支持自动登录状态恢复。

---

## 9. 安全考虑

### 9.1 密码安全
- bcryptjs 哈希 (cost factor: 12)
- 密码最小长度: 8 字符

### 9.2 API Key 安全
- AES-256-GCM 加密存储
- 密钥存储在环境变量或腾讯云 SSM
- HTTPS 传输

### 9.3 JWT Token 安全
- Token 过期时间: 24 小时
- 可选 HTTP-only Cookie

### 9.4 权限控制
- Admin 角色验证
- 用户只能操作自己的 Key
- 速率限制: 每 IP 100 请求/分钟

---

## 10. 部署架构

### 10.1 腾讯云部署
- API Gateway 统一入口
- SCF 函数处理业务逻辑
- CFS/PostgreSQL 存储数据
- COS 存储静态文件

### 10.2 前端部署
- npm run build 构建
- 上传至 COS 静态网站托管
- 配置 CDN 加速

---

## 11. 实现优先级

### Phase 1: 核心功能 (MVP)
1. 用户注册/登录 (JWT)
2. API Key 的 CRUD
3. 简单的 Key 池 (Round Robin)
4. 基本前端 UI

### Phase 2: 增强功能
1. 三种轮换策略
2. 使用统计
3. Admin 用户管理
4. Key 速率限制

### Phase 3: 生产优化
1. 数据库迁移 (PostgreSQL)
2. 完善的错误处理
3. 监控和告警
4. 文档完善

---

## 12. 测试计划

### 12.1 单元测试
- Key 轮换算法测试
- JWT 验证测试
- 密码哈希测试

### 12.2 集成测试
- 用户注册/登录流程
- Key 添加/使用/删除流程
- API Key 池轮换测试

### 12.3 E2E 测试
- 完整用户流程测试
- 并发请求测试
- 速率限制测试
