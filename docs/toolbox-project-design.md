# 工具箱 App 项目设计文档

## 1. 文档说明

本文档定义工具箱 App 第一版的产品范围、页面结构、视觉方向、客户端与服务端架构、文件转换流程、备忘录数据模型、接口协议、安全要求、部署方式和验收标准。

项目需要使用同一套业务代码发布为微信小程序，并为后续发布 Android、iOS 和 H5 保留能力。工程架构参考 `E:\tf\shenjinya-scoreboard` 的 npm workspaces、uni-app、NestJS、Prisma、共享 contracts、微信登录、腾讯云 COS 和 Docker 部署方式，但不复用计分业务代码、牌局模型或 WebSocket 模块。

## 2. 产品定位

工具箱是一款轻量、简洁、跨端的个人效率应用。第一版只聚焦两个核心模块：

- 文档转换：完成 PDF、Word 和图片之间的常用格式转换，并保留用户的转换记录。
- 备忘录：提供跨设备同步的个人文本记录能力。

产品界面采用克制的苹果风视觉语言，强调清晰层级、充分留白、大圆角卡片和稳定的操作反馈，不直接复制 Apple 的商标、系统图标或受保护素材。

## 3. 第一版范围

### 3.1 包含功能

#### 文档转换

- PDF 转 Word；
- Word 转 PDF；
- PDF 转图片；
- 图片转 PDF；
- 文件选择、上传进度、转换进度和结果状态；
- 转换结果预览或下载；
- 转换记录列表；
- 失败任务重试；
- 后端自动清理过期源文件和结果文件。

#### 备忘录

- 新建备忘录；
- 编辑标题和正文；
- 自动保存；
- 备忘录列表；
- 置顶；
- 搜索；
- 删除；
- 登录用户跨设备同步。

#### 用户

- 微信小程序登录；
- 查看和修改头像；
- 查看和修改昵称。

### 3.2 暂不包含

- OCR 图片识别；
- PDF 合并、拆分、加密、解密和签名；
- 富文本、Markdown 和附件型备忘录；
- 备忘录分类、标签、分享和多人协作；
- 会员、支付、广告和次数套餐；
- 独立的文件管理中心；
- 独立的设置、隐私政策和关于页面；
- PC 桌面客户端。

## 4. 信息架构

底部导航只保留两个一级入口：

```text
工具箱 | 我的
```

完整页面结构：

```text
工具箱
├─ 文档转换
│  ├─ PDF 转 Word
│  ├─ Word 转 PDF
│  ├─ PDF 转图片
│  ├─ 图片转 PDF
│  └─ 转换记录
└─ 备忘录
   ├─ 备忘录列表
   ├─ 新建备忘录
   └─ 编辑备忘录

我的
├─ 头像
└─ 昵称
```

建议页面路由：

```text
pages/
├─ toolbox/index
├─ profile/index
├─ document-tools/index
├─ conversion/index
├─ conversion-records/index
├─ notes/index
└─ note-editor/index
```

## 5. 页面设计

### 5.1 工具箱首页

工具箱首页只承担模块导航，不直接展示全部转换子功能。

从上到下包含：

1. 安全区和页面大标题“工具箱”；
2. 简短说明“常用工具，触手可及”；
3. “文档转换”主卡片；
4. “备忘录”主卡片；
5. 底部双入口导航栏。

“文档转换”卡片展示文件转换图标、模块名称和说明“PDF、Word 与图片格式转换”。点击整张卡片进入文档转换页面。

“备忘录”卡片展示便签图标、模块名称和说明“随时记录，云端同步”。点击整张卡片进入备忘录列表。

### 5.2 文档转换页

页面包含四个转换入口和转换记录：

- PDF 转 Word；
- Word 转 PDF；
- PDF 转图片；
- 图片转 PDF；
- 最近转换记录；
- “查看全部”入口。

转换入口使用二列卡片网格。最近记录展示文件名、转换类型、创建时间和状态，不提供独立的底部导航入口。

### 5.3 单项转换页

统一交互流程：

```text
选择文件
→ 校验格式和大小
→ 配置转换参数
→ 上传文件
→ 创建转换任务
→ 查询任务进度
→ 展示转换结果
→ 预览或下载
```

任务状态：

| 状态 | 含义 | 用户可执行操作 |
| --- | --- | --- |
| `UPLOADING` | 文件正在上传 | 取消 |
| `QUEUED` | 已进入任务队列 | 返回列表 |
| `PROCESSING` | Worker 正在转换 | 返回列表 |
| `SUCCEEDED` | 转换完成 | 预览、下载 |
| `FAILED` | 转换失败 | 查看原因、重试 |
| `EXPIRED` | 文件已被清理 | 重新选择文件 |

### 5.4 备忘录列表

列表按“置顶优先、更新时间倒序”排列，包含：

- 页面大标题“备忘录”；
- 搜索框；
- 新建按钮；
- 备忘录卡片列表；
- 标题、正文摘要和更新时间；
- 置顶和删除操作。

### 5.5 备忘录编辑页

编辑页包含标题输入框和正文输入区。内容变化后延迟自动保存，并明确展示以下状态：

- 正在保存；
- 已保存；
- 保存失败，点击重试。

离开页面前如果仍有未提交内容，应尝试完成保存；失败时必须提醒用户，不能静默丢失。

### 5.6 我的页面

“我的”页面保持极简，只展示和编辑用户资料：

- 头像；
- 昵称。

页面不展示转换记录、文件清理设置、隐私政策、关于、会员或统计信息。

## 6. 视觉设计

### 6.1 视觉原则

- 浅灰页面背景；
- 白色或轻微半透明卡片；
- 大标题和清晰的次级文字；
- 16px 至 24px 连续圆角；
- 极弱边框和阴影；
- 蓝色主操作色；
- 充分留白；
- 适配微信小程序安全区；
- 不依赖背景模糊才能保持可读性；
- 不使用高饱和大面积渐变和厚重投影。

### 6.2 设计 Token

```scss
$color-bg-primary: #f5f5f7;
$color-bg-secondary: #ffffff;
$color-surface: rgba(255, 255, 255, 0.94);
$color-text-primary: #1d1d1f;
$color-text-secondary: #6e6e73;
$color-text-tertiary: #aeaeb2;
$color-separator: rgba(60, 60, 67, 0.16);
$color-accent: #007aff;
$color-success: #34c759;
$color-danger: #ff3b30;
$color-warning: #ff9500;

$radius-small: 10px;
$radius-medium: 16px;
$radius-large: 22px;
$radius-pill: 999px;

$space-1: 4px;
$space-2: 8px;
$space-3: 12px;
$space-4: 16px;
$space-5: 20px;
$space-6: 24px;
$space-8: 32px;
```

字体使用系统字体栈：

```scss
font-family: -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif;
```

### 6.3 图标要求

- 使用原创或许可明确的统一线性图标；
- 线宽、圆角和视觉尺寸保持一致；
- 不直接复制 Apple SF Symbols 资源；
- 文档转换使用“文件与双向箭头”语义；
- 备忘录使用“便签与笔”语义；
- 我的使用“用户轮廓”语义。

## 7. 技术架构

### 7.1 工程结构

```text
shenjinya-toolbox/
├─ apps/
│  ├─ miniprogram/          uni-app、Vue 3、TypeScript、Pinia
│  ├─ api/                  NestJS、Prisma、PostgreSQL
│  └─ worker/               文件转换与清理任务
├─ packages/
│  └─ contracts/            共享 DTO、状态、错误码
├─ deploy/                  Docker Compose、Nginx、备份配置
├─ docs/                    项目文档与页面预览图
├─ package.json
└─ tsconfig.base.json
```

### 7.2 客户端职责

- 页面展示和导航；
- 微信登录；
- 文件选择；
- 文件格式和大小的前置校验；
- 图片预览、排序和旋转；
- 上传进度；
- 创建转换任务；
- 定时查询转换进度；
- 结果预览和下载；
- 备忘录编辑和自动保存；
- 必要的短期缓存。

客户端不得把本地缓存作为备忘录或转换记录的最终可信数据。

### 7.3 API 职责

- 登录与用户身份；
- 文件元数据和上传授权；
- 转换任务创建、状态查询和权限校验；
- 转换记录；
- 备忘录增删改查；
- 对象存储签名 URL；
- 统一异常、请求校验和限流。

### 7.4 Worker 职责

- 消费异步转换任务；
- 调用 LibreOffice、Poppler 和 Sharp；
- 隔离临时工作目录；
- 限制 CPU、内存、执行时间和输出体积；
- 上传转换结果；
- 更新任务状态；
- 失败重试；
- 定期清理过期源文件、结果文件和临时文件。

### 7.5 转换引擎

| 转换类型 | 建议实现 |
| --- | --- |
| Word 转 PDF | LibreOffice Headless |
| PDF 转 Word | 独立转换服务或经过验证的转换引擎 |
| PDF 转图片 | Poppler |
| 图片转 PDF | Sharp 配合 PDF 生成库 |
| 图片旋转、压缩和格式规范化 | Sharp |

PDF 转 Word 的版式还原难度最高，正式上线前必须使用真实文档样本验证。若开源方案无法达到验收要求，应将该能力封装为可替换的 Provider，以便切换第三方服务。

## 8. 文件上传与转换流程

大文件不经过 API 内存中转，推荐采用对象存储直传：

```text
客户端申请上传凭证
→ API 创建 StoredFile 记录并返回临时上传信息
→ 客户端直传腾讯云 COS 私有桶
→ 客户端通知 API 上传完成
→ API 校验对象信息并创建 ConversionJob
→ Worker 下载到独立临时目录
→ Worker 转换并上传结果
→ API 返回限时下载地址
```

转换任务采用 Redis + BullMQ。API 与 Worker 分离部署，避免 LibreOffice 或 PDF 任务阻塞普通接口。

源文件和结果文件默认保留 24 小时。数据库保留转换记录元数据，但过期记录不再提供下载，并显示为 `EXPIRED`。

## 9. 数据模型

### 9.1 User

```text
User
├─ id: UUID
├─ openId: string, unique
├─ nickname: string
├─ avatarUrl: string | null
├─ createdAt: datetime
└─ updatedAt: datetime
```

### 9.2 StoredFile

```text
StoredFile
├─ id: UUID
├─ userId: UUID
├─ objectKey: string
├─ originalName: string
├─ mimeType: string
├─ extension: string
├─ size: bigint
├─ sha256: string | null
├─ purpose: SOURCE | OUTPUT
├─ status: PENDING | READY | DELETED
├─ expiresAt: datetime
├─ createdAt: datetime
└─ updatedAt: datetime
```

### 9.3 ConversionJob

```text
ConversionJob
├─ id: UUID
├─ userId: UUID
├─ sourceFileId: UUID
├─ type: PDF_TO_WORD | WORD_TO_PDF | PDF_TO_IMAGES | IMAGES_TO_PDF
├─ status: QUEUED | PROCESSING | SUCCEEDED | FAILED | EXPIRED
├─ progress: integer
├─ errorCode: string | null
├─ errorMessage: string | null
├─ startedAt: datetime | null
├─ finishedAt: datetime | null
├─ expiresAt: datetime
├─ createdAt: datetime
└─ updatedAt: datetime
```

一个转换任务可以关联一个或多个输出文件。图片转 PDF 允许一个任务包含多个源文件，需要单独的任务输入关联表保存图片顺序。

### 9.4 Note

```text
Note
├─ id: UUID
├─ userId: UUID
├─ title: string
├─ content: text
├─ isPinned: boolean
├─ deletedAt: datetime | null
├─ version: integer
├─ createdAt: datetime
└─ updatedAt: datetime
```

`version` 用于乐观并发控制，防止用户在多个设备编辑同一条备忘录时静默覆盖较新的内容。

## 10. API 设计

统一前缀：

```text
/v1
```

### 10.1 登录与用户

```text
POST  /v1/auth/wechat/login
GET   /v1/me
PATCH /v1/me
POST  /v1/me/avatar/upload-session
```

### 10.2 文件与转换

```text
POST /v1/files/upload-sessions
POST /v1/files/:id/complete
POST /v1/conversions
GET  /v1/conversions
GET  /v1/conversions/:id
POST /v1/conversions/:id/retry
GET  /v1/conversions/:id/downloads
```

### 10.3 备忘录

```text
GET    /v1/notes
GET    /v1/notes/:id
POST   /v1/notes
PATCH  /v1/notes/:id
DELETE /v1/notes/:id
```

备忘录列表支持：

```text
GET /v1/notes?query=关键词&cursor=游标&limit=20
```

排序固定为：

```text
isPinned DESC, updatedAt DESC, id DESC
```

### 10.4 错误响应

```json
{
  "code": "CONVERSION_FAILED",
  "message": "Document conversion failed",
  "requestId": "request-id",
  "details": null
}
```

客户端根据稳定错误码映射多语言文案，不直接向用户展示服务端内部错误。

## 11. 多语言

所有用户可见文本必须集中到多语言资源文件，页面和组件不得硬编码中文或英文，包括：

- 页面标题；
- 卡片标题和说明；
- 按钮；
- 上传与转换状态；
- 备忘录保存状态；
- 空状态；
- 确认弹窗；
- 错误提示。

首版可只提供简体中文资源，但代码结构必须支持后续增加其他语言。

## 12. 安全与隐私要求

- 所有用户数据接口必须验证 JWT；
- 用户只能访问自己的文件、转换任务和备忘录；
- 对象存储使用私有桶；
- 上传和下载 URL 必须短时有效；
- 不信任文件名、扩展名和客户端 MIME；
- 服务端校验文件签名、真实格式、体积和页面数量；
- 文件名只用于展示，不用于拼接本地路径；
- Worker 每个任务使用独立随机临时目录；
- 禁止 LibreOffice 宏和外部链接执行；
- 为转换进程配置执行超时、内存和 CPU 限制；
- 防止压缩炸弹、超大图片和异常 PDF 消耗资源；
- 错误日志不得记录 JWT、微信密钥、对象存储密钥或备忘录正文；
- 用户删除备忘录后先软删除，后台按保留策略永久清除；
- 源文件和结果文件过期后必须从对象存储和临时磁盘删除。

## 13. 部署架构

建议 Docker Compose 服务：

```text
toolbox-api
toolbox-worker
toolbox-postgres
toolbox-redis
toolbox-postgres-backup
shared-nginx
```

部署原则：

- API 和 Worker 使用不同镜像；
- 只有 Nginx 对外开放；
- PostgreSQL 和 Redis 仅存在于内部网络；
- Worker 镜像安装 LibreOffice、Poppler 和字体包；
- API、Worker、PostgreSQL 和 Redis 都配置健康检查；
- 生产发布使用 Prisma migration；
- 数据库每天备份，并定期执行恢复演练；
- 微信小程序配置合法 HTTPS 域名和文件下载域名。

## 14. 开发阶段

### 阶段一：工程骨架与静态页面

- 创建 npm workspaces；
- 创建 uni-app、NestJS、Worker 和 contracts；
- 完成工具箱、我的、文档转换和备忘录静态页面；
- 建立苹果风 Token 和多语言结构。

### 阶段二：用户与备忘录

- 微信登录；
- 用户资料；
- 备忘录增删改查；
- 自动保存；
- 搜索、置顶和软删除；
- 多设备并发版本校验。

### 阶段三：上传与转换任务

- 对象存储直传；
- 转换任务和记录；
- Redis + BullMQ；
- Worker 隔离和进度更新；
- Word 转 PDF、PDF 转图片、图片转 PDF。

### 阶段四：PDF 转 Word与生产加固

- 接入并验证 PDF 转 Word Provider；
- 文件安全校验；
- 任务超时和重试；
- 过期清理；
- Docker 部署、备份和监控；
- 微信小程序真机和审核检查。

## 15. 第一版验收标准

### 工具箱和我的

- 底部只有“工具箱”和“我的”两个入口；
- 工具箱首页只展示“文档转换”和“备忘录”两个模块；
- 点击模块后才进入具体功能；
- 我的页面只展示头像和昵称；
- 页面适配微信小程序安全区；
- 所有用户可见文本来自多语言资源。

### 文档转换

- 四类转换均有清晰入口；
- 上传、排队、转换、成功、失败和过期状态可区分；
- 大文件不经过 API 内存中转；
- 用户只能查看自己的转换记录和下载结果；
- 转换失败不会残留无限期临时文件；
- 过期文件不能继续下载；
- PDF 转 Word 的常见排版样本达到上线前约定的还原标准。

### 备忘录

- 备忘录保存在后端数据库；
- 重新登录或更换设备后数据仍可访问；
- 用户只能访问自己的备忘录；
- 支持新建、编辑、搜索、置顶和删除；
- 自动保存状态清晰；
- 网络失败时不会错误显示“已保存”；
- 多设备编辑冲突不会静默覆盖较新内容。

### 工程质量

- API 请求使用 DTO 校验和统一异常格式；
- contracts 可以被前端和后端共同引用；
- API、Worker 和数据库具备健康检查；
- 数据库 migration、备份与恢复流程可执行；
- 构建、类型检查和测试通过。

## 16. 页面预览图

- 工具箱页面：`docs/previews/toolbox-home.png`
- 我的页面：`docs/previews/profile.png`

预览图用于确认信息层级、视觉方向和页面密度。正式开发时应使用项目内统一 Token、组件和许可明确的图标重新实现，不应直接把预览图作为页面背景切图。

## 17. 当前实现说明

当前 MVP 已按本文档建立 uni-app、NestJS、Prisma、PostgreSQL、BullMQ 和独立转换 Worker。为了让本地开发和单机 Docker 部署可以直接运行，第一版文件存储使用服务端受控数据目录与 Docker 共享数据卷，并通过 `StorageService` 隔离具体实现。

生产环境需要横向扩容或文件量增大时，将 `StorageService` 替换为腾讯云 COS 私有桶直传实现，转换业务、数据库元数据、任务队列和前端流程保持不变。

Android App 使用当前 uni-app 系统文件选择能力。iOS App 选择 PDF、Word 等非媒体文件需要在正式打包前配置许可明确的原生文件选择插件；图片选择不受此限制。
