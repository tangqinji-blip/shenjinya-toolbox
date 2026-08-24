# 轻巧工具箱

一套基于 uni-app 的个人工具箱，支持发布为微信小程序、Android App 和 iOS App。第一版包含文档转换、云端备忘录和极简用户资料。

## 功能

- PDF 转 Word；
- Word 转 PDF；
- PDF 转图片；
- 图片转 PDF；
- 转换任务状态、记录、重试和下载；
- 云端备忘录的新建、编辑、自动保存、搜索、置顶和软删除；
- 微信小程序登录和移动 App 微信登录；
- 用户头像与昵称。

## 工程结构

```text
apps/miniprogram/   uni-app、Vue 3、TypeScript、Pinia
apps/api/           NestJS、Prisma、PostgreSQL、BullMQ
apps/worker/        LibreOffice、Poppler、Sharp、PDFLib
packages/contracts/ 前后端共享 DTO、状态和错误码
deploy/             Docker Compose 和 Nginx 配置
docs/               产品技术文档和页面预览图
```

## 环境要求

- Node.js 20 或更高版本；
- pnpm 11；
- PostgreSQL 17；
- Redis 7；
- Worker 运行环境需要 LibreOffice 和 Poppler。

最简单的本地方式是先用 Docker 启动 PostgreSQL 和 Redis，再分别启动 API、Worker 和小程序开发构建。

## 安装

```bash
pnpm install
pnpm prisma:generate
```

复制环境变量：

```text
apps/api/.env.example -> apps/api/.env
apps/worker/.env.example -> apps/worker/.env
apps/miniprogram/.env.example -> apps/miniprogram/.env
```

本地开发可以保留：

```text
WECHAT_MOCK_LOGIN=true
VITE_USE_MOCK_LOGIN=true
```

生产环境必须关闭模拟登录，并填写微信小程序和移动应用各自的 AppID、AppSecret。AppSecret 只允许存放在服务端。

## 数据库

生成 Prisma Client 并执行迁移：

```bash
pnpm prisma:generate
pnpm prisma:migrate:dev
```

生产部署使用：

```bash
pnpm --filter @toolbox/api prisma:migrate:deploy
```

## 开发命令

```bash
pnpm dev:api
pnpm dev:worker
pnpm dev:mp-weixin
```

微信开发者工具导入：

```text
apps/miniprogram/dist/dev/mp-weixin
```

Worker 的 PDF 和 Word 转换依赖系统命令：

```text
SOFFICE_BIN=soffice
PDFTOPPM_BIN=pdftoppm
PDFINFO_BIN=pdfinfo
ZIPINFO_BIN=zipinfo
```

Windows 本地未安装这些程序时，可以使用 `docker compose` 运行 Worker。

## 验证

```bash
pnpm test
pnpm typecheck
pnpm build
```

## Docker 部署

复制 `deploy/.env.example` 为 `deploy/.env`，填写密码与微信配置，然后执行：

```bash
docker compose --env-file deploy/.env -f deploy/docker-compose.yml up --build -d
```

Docker Compose 包含 PostgreSQL、每日数据库备份、Redis、API 和转换 Worker。API 与 Worker 共享受控的数据卷，源文件和结果文件默认保留 24 小时，数据库备份默认保留 14 天。

## 文件存储说明

当前 MVP 使用抽象在 `StorageService` 后的服务端受控数据目录，便于本地开发和单机 Docker 部署。上线为多实例或文件量增大前，应将该实现替换为腾讯云 COS 私有桶直传：客户端申请短期凭证、直接上传 COS，API 只保存元数据，Worker 使用临时凭证下载和上传。

## 微信登录

小程序和移动 App 使用不同的微信 AppID 与 openid。应把两者绑定到同一个微信开放平台账号，并通过 UnionID 关联到项目内同一个用户。iOS 上线时还应根据 App Store 审核规则提供符合要求的等效登录方式，并支持用户注销账号。

## App 文件选择

当前 uni-app 编译版本可以在 Android App 中调用系统文件选择器。传统 uni-app 的 iOS App 选择 PDF、Word 等非媒体文件仍需要接入原生文件选择插件；未接入时页面会明确提示当前平台不可选择该类文件，不会静默失败。图片转 PDF 在 Android 和 iOS 上都使用系统图片选择能力。

## 文档

- [项目设计文档](docs/toolbox-project-design.md)
- [工具箱页面预览](docs/previews/toolbox-home.png)
- [我的页面预览](docs/previews/profile.png)
