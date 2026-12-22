<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# 项目约定（jianglai520 博客）

> 全栈个人博客：https://jianglai520.com ｜ AI 助手进入本项目请遵守以下规则。

## 技术栈

- **Next.js 16.4.6**（App Router + Turbopack）+ **React 19** + **TypeScript** + **Tailwind CSS 4**
- 编辑器：**TipTap 3.34**（默认源码模式，保存 Markdown）
- **Drizzle ORM**（公开读，直连 Postgres）+ **Supabase**（Auth + 写操作 + Storage）
- AI：**BGE-M3**（1024 维 embedding）+ **pgvector** + **pg_trgm** + **DeepSeek**（流式）
- 部署：**Vercel**；测试：**Vitest** + **Playwright**；CI：**GitHub Actions**

## 数据访问（安全约定，必须遵守）

- **公开读**：`lib/posts.ts` / `lib/rag.ts` 用 Drizzle 直连（绕过 RLS），**必须显式过滤 `status = 'published'`**（草稿永不公开）；评论只返回 `approved`
- **写操作**：一律走 **Server Actions**（`app/actions/`），服务端 `requireAdmin()` 鉴权 + 数据库 RLS 双保险
- **浏览器端零数据库写权限**；**绝不使用 `service_role` key**（会绕过 RLS）
- 连接池：`lib/db.ts` 用 `pg` 驱动 + globalThis 缓存（生产模式也必须复用）；`next build` 默认多 worker，构建期连接池 `max=2`，并在 `next.config.ts` 限制 `experimental.cpus=4`，避免并发静态页打满 Supabase 连接池
- **列表/搜索不要查整篇正文**：只 select 必要列；无摘要时的兜底用 `left(content, 500)`；阅读时长读 `posts.reading_minutes`、字数读 `posts.word_count`（发布/编辑时写入，历史数据用 `scripts/backfill-reading-time.mjs` 回填）
- **后台列表只传文章元数据**：编辑时通过 `getPostContent` Server Action 按需取正文；后台视图切换用客户端状态（`pushState` 同步 `?tab=`，监听 `popstate`）；首屏只传待处理样本，完整收件箱由 `loadAdminInbox()` 在进入收件箱时按需加载，计数来自服务端 `AdminCounts`
- **页面默认用 ISR**（`export const revalidate = 86400`）；只有必须读取 cookie / 实时请求数据时才用 `force-dynamic`。不要为了“数据最新”滥用 `force-dynamic`，也不要缩短到 60 秒：爬虫会把每次过期访问都变成一次完整重渲染，直接烧 Fluid CPU 与 ISR 写入额度。内容变更应靠 `revalidatePath` / `updateTag` 主动失效
- **分页优先用路径参数**（`/page/N`、`/tags/[slug]/page/N`、`/guestbook/page/N`）；不要让页面读取 `searchParams`，否则会失去静态化与预取，爬虫访问会直接消耗函数 CPU
- **外部字体 CSS 不得阻塞渲染**：等页面 `load` 后再异步注入（`media="print"` → `onload` 切 `all`），不要把 Google Fonts 的 `<link rel="stylesheet">` 直接放 `<head>`
- **首页（方案 D · Bento 名片风）**：`app/HomeContent.tsx` 为 Bento 网格（个人名片 4 列 + 精选 8 列 / 极简大搜索卡 / Site Pulse / Recent Logs / 精选项目 / 主题前 8 + `<details>` 其余），下方为编辑式「最新发布」文章流（`BentoPostRow`，每篇最多 4 个标签 pill）与路径分页；首页与 `/page/N` 保持 ISR 86400。
- **搜索高亮与标签**：关键词用 `.search-highlight`（透明底 + `accent-text` 700 粗体 + 2px 下划线 offset 4px）；搜索结果标签 `.search-result-tag` 与首页文章标签 `.bento-post-tag` 统一为 6px 小圆角、`accent-soft` 底 + `accent-text` 字，hover 加 `accent` 描边。首页 RAG 输入框 `.bento-card-ai .home-search-field` 默认无边框浅灰底，聚焦只变浅/深底色 + 中性柔和阴影，并显式给内层 `input:focus-visible` 设 `outline: none`（否则全局 `:focus-visible` 会画出绿色 outline），**不要加绿色边框或绿色 focus 光晕**。
- **列表卡片固定内容槽位**：标签页卡片封面统一 2:1，标题预留 2 行、摘要预留 1 行，标签最多 3 个且单行（元信息行不换行），网格用 `auto-rows-fr`；首页紧凑列表用 `grid-cols-1 min-w-0` 与文本截断避免长摘要撑宽页面，封面缩略图移动端 80px、桌面 112px，不隐藏。避免字体切换或内容长度导致高度跳动
- **文章目录响应式**：`Toc.tsx` 桌面默认展开、移动端默认折叠，尊重 `prefers-reduced-motion`；Markdown 正文用 `overflow-x: clip` 限制越界绘制，表格与代码在自身容器横向滚动，不能撑破整页；更新日志长提交信息在移动端独占一行并允许换行
- **后台数据用 Drizzle 一次查询**：不要为文章/评论/留言/私信分别走多次 Supabase REST；鉴权与数据查询并行；`profiles.is_admin` 缓存 30 秒
- **正文图片必须懒加载**：Markdown 图片统一补 `loading="lazy"` + `decoding="async"`
- **重服务端渲染必须缓存**：Markdown + Shiki 的 HTML 用 `unstable_cache` 按正文内容缓存（tag `posts`），文章/评论查询各加 86400s 缓存（tag `posts` / `comments`）
- **IP 不落明文**：统一 `sha256(IP | salt)`（`lib/server/ip.ts`），用于限流、浏览量、访客统计
- **限流**：`rate_limit_events` 表 + `lib/server/rate-limit.ts`；不要用进程内 Map（Vercel 多实例失效）。评论 / 留言 / 游客回复 / 私信 / 附件下载都必须走 `checkRateLimit(bucket, hashIp(...), max, windowSeconds)`，不要再用 anon 客户端 `select count(*)`（anon 对 `comments.ip` 已无 SELECT 权限，会静默失效）
- **浏览量**：`record_post_view` RPC + `post_views` 表，同一访客每天每篇只计一次
- **访客 UV**：`site_visits` + `/api/visit`，按天去重；站长登录态与爬虫不计入
- **留言板分页**：`/guestbook`（第 1 页）与 `/guestbook/page/N` 共用 `app/guestbook/GuestbookView.tsx`，每页 20 条；增加/回复/删除留言后需同时 `revalidatePath("/guestbook")` 与 `revalidatePath("/guestbook/page/[page]", "page")`

## 前端加载与草稿

- **导航响应式**：桌面导航在 `app/components/SiteHeader.tsx`（`hidden md:flex`），小屏折叠面板在 `app/components/MobileNav.tsx`（`md:hidden`，含搜索框与主题切换）。改动导航项时两处同步，桌面端视觉必须保持不变。
- **重组件按需加载**：文章页的 TOC / 图片灯箱 / AI 按钮统一从 `app/components/ArticleClientWidgets.tsx` 导入（内部 `next/dynamic` + `ssr:false`）；后台 `PostForm` / `ProjectManager` / `SkillManager` 用 `next/dynamic`。不要再把它们静态 import 进 Server Component（Server Component 不支持 `ssr:false`）。
- **草稿自动保存**：`app/admin/PostForm.tsx` 以 1 秒防抖写 localStorage（`draft:new` / `draft:edit:<id>`）；发布成功、主动丢弃、手动清除时必须删除；恢复提示未处理前禁止写入，避免覆盖旧草稿。
- **Markdown 渲染管线**：渲染逻辑在 `lib/markdown.ts`（纯函数，可单测，含 `remark-math` + `rehype-katex`、单行 `$$...$$` 规范化、图片 `no-referrer`）；`app/components/Markdown.tsx` 只负责 `unstable_cache`，管线变化时必须递增其 key 前缀（当前 `markdown-html-v4`）。
- **图片优化**：Vercel Hobby 的 Image Optimization 额度（5K/月）已用满，`next.config.ts` 设了 `images.unoptimized = true`，`next/image` 直接输出 Supabase 原图；新上传图片在 `lib/browser/upload.ts` 浏览器端压缩（最长边 1600px、WebP q=0.82）。重新开启优化前先确认额度或改用自托管 + sharp。

## AI / RAG 约定

- 检索：**向量 Top8 + 关键词 Top8 → 融合 0.7/0.3 → 单篇最多 2 段 → Top5**
- 关键词提取：英文术语整词 + 中文双字滑窗（`lib/rag.ts → extractKeywords`），不要整句 ILIKE
- 生成：DeepSeek `stream: true`，API 返回 **SSE**（`citations → delta → done`）
- 检索内容视为**不可信数据**：`<untrusted_articles>` 包裹、清洗边界标签、System Prompt 明确忽略资料内指令
- 改动检索逻辑后必须跑 `npm run eval:rag`，并在文档中更新 Recall@5 / MRR / P95
- 索引异步：发布只标记 `index_status='pending'`，由 `scripts/index-posts.mjs` / GitHub Actions 补偿

## 常用命令

```bash
npm run dev            # 开发（localhost:3000）
npm run build          # 生产构建
npm run start          # 生产服务器
npm run lint           # ESLint
npx tsc --noEmit       # 类型检查（CI 门禁，必须保持全绿）
npm test               # Vitest 单测
npm run test:coverage  # 单测 + 覆盖率阈值（CI 门禁）
npm run test:e2e       # Playwright E2E（生产模式，需先 build）
npm run eval:rag       # RAG 检索评测（Recall@5 / MRR / P95）
npm run cleanup:storage # Storage 孤儿文件扫描（默认预演，不删除）
npm run check:migrations # 迁移编号与幂等静态检查
npm run check:cache    # 缓存周期护栏（revalidate/unstable_cache 不得低于 600s）
node scripts/optimize-storage-images.mjs           # 图片压缩预演（dry-run）
node scripts/optimize-storage-images.mjs --apply   # 备份原图后覆盖压缩
```

## 数据库迁移

- 迁移脚本在 `supabase/migrations/`（**0001~0031**，幂等），**手动在 Supabase SQL Editor 执行**
- **新表必须同时配「表级 GRANT + RLS 策略」**；公开读/写路径要用 **anon（未登录）身份**测试，不能只用登录态
- **匿名列级权限**：0026 已收回 anon 对 `comments` / `guestbook_messages` / `replies` 的表级 SELECT，改为按列授权（排除 `ip`），**已在生产库执行**。给这三张表新增「匿名可读」列时，必须同步改 `0026_column_privileges.sql` 的列清单；公开页面本身走 Drizzle，不依赖该授权。校验时只筛 `privilege_type = 'SELECT'`，否则 INSERT/REFERENCES 会被按列展开造成误报
- 旧表结构变更：`create table if not exists` 不补已存在表，需显式 `ALTER TABLE`
- 涉及安全函数（RPC）时：`security definer` + `set search_path = public`，并 `revoke ... from public` 后只 grant 必要角色
- 近期新增：`site_visits`（UV）、`rate_limit_events`（限流）、`post_views`（浏览量去重）、trgm 检索索引（0019）；0024 为 `post-images` 增加管理员 UPDATE 策略（覆盖上传）；0025 增加评论/留言头像 `avatar_data` 与 `replies` 表（游客回复）；0027 增加 `guestbook_messages.is_admin`（博主主动发布的留言，前台显示「博主」标识）；0028 增加 `comments.is_admin`（博主登录后发表的评论，前台显示「博主」徽标，头像取站点设置）；0029 增加 `handled_at`（互动手动已处理状态）；0030 为 `messages` 增加管理员 UPDATE 策略；0031 为 `posts` 增加 `indexed_at` / `index_error`（后台 AI 索引视图用）

## 安全约定

- **鉴权快速路径**：`proxy.ts` 用 `auth.getClaims()` 本地验签（ES256 + JWKS 缓存，失败回退 `getUser()`），并通过 `x-admin-id` / `x-admin-email` 内部请求头传递身份；`requireAdmin()` 优先读该头，无头时回退 `getUser()`。
- **内部身份头必须签名**：`proxy.ts` 只匹配 `/admin`，用 `INTERNAL_HEADER_SECRET` 对 `id|email|timestamp` 做 HMAC-SHA256；`requireAdmin()` 验签失败/过期/未配置 secret 时回退 `getUser()`。**不要再退回「明文头 + 全站 matcher」的模式**：matcher 收窄的前提就是头不可伪造，否则会重新打开 `x-admin-id` 伪造漏洞
- **proxy matcher 小的代价是旧跳转移除**：`/?page=N`、`/tags/x?page=N` 的 308 重定向已删掉（它们会让 middleware 重新覆盖全站）；新增重定向请优先用 `next.config.ts` 的静态 `redirects()`，不要为单个跳转扩 matcher
- **文章/项目详情页是 ISR**：`revalidate = 86400` + `generateStaticParams` 预渲染；修改数据后靠 `updateTag("posts")` 与 `revalidatePath` 立即失效，不要再改成每次请求 SSR，也不要把周期缩回 60 秒（会显著放大 Fluid CPU 与 ISR 写入）
- **缓存周期护栏**：`npm run check:cache` 会扫描 `app/**/{page,layout}.tsx` 与 `lib/**`，任何 `revalidate` / `unstable_cache` 低于 600 秒直接失败（管理端短缓存需在脚本 ALLOWLIST 中显式豁免）。调阈值必须同步 README 与本文档
- **草稿不触发公开失效**：`createPost` / `updatePost` 只在 `status === "published"` 或「原本已发布后改为草稿」时 revalidate 首页/分页/标签/归档/sitemap；草稿保存只刷新 `/admin`。新增写操作时保持这个判断，避免草稿消耗 ISR 写入

- 安全响应头在 `next.config.ts`（nosniff / Referrer-Policy / X-Frame-Options / Permissions-Policy），CSP 目前是 **Report-Only**（只观察不拦截）；确认无遗漏后再改成强制的 `Content-Security-Policy`
- `/api/download` 必须用 `new URL()` 与**本站 Supabase hostname 精确比对**，并要求路径以 `/storage/v1/object/public/post-images/` 开头，**禁止用 `includes` / `endsWith(".supabase.co")` 做白名单**；接口按 IP 限流（30 次/分）并拒绝 >20MB 文件
- **URL 输入只看 `.url()` 不够**：zod 的 `.url()` 底层是 WHATWG `new URL()`，`javascript:alert(1)` 也能通过。`coverImage` / `avatar_url` 这类要展示到前端的字段必须再加 `/^https?:\/\//i` refine；访客头像的 data URL 仍由 `avatarDataSchema` 单独限制 MIME 与长度
- **博主评论**：`createComment` 仅在请求带 `-auth-token` cookie 时才调用 `requireAdmin()`，匿名评论不增加 Auth 请求；识别为博主后跳过 3 次/分钟限流、名称取站点设置、写入 `is_admin = true`。`comments.is_admin` 不授权给 `anon`
- Storage 桶 `post-images` 有 MIME 白名单 + 20MB 单文件上限；上传失败必须给出明确提示
- **首页「正在做」状态**：`site_settings.now`（后台「站点与简历 → 正在做（首页状态胶囊）」，最长 40 字，可留空）；首页优先显示 `正在做 {now}`，留空回退到第一个项目名，再回退简介。该项复用现有键值表，不加表/查询；保存设置后会 `revalidatePath("/")` 与 `/page/[page]`
- 访客头像不走 Storage：客户端压成 96×96 WebP data URL 存 DB，服务端限制 `webp/png/jpeg` 且 ≤ 48k 字符，避免匿名 Storage 写入被刷
- 依赖升级后必须跑 `npm audit`（官方 registry）并回归 lint/tsc/test/build
- 服务端环境变量统一走 `lib/env.ts` 的 `getServerEnv()` / `getPublicEnv()`（缺失立即报错）；客户端仍直接读 `process.env.NEXT_PUBLIC_*`，**不要 import `lib/env.ts`**

## 设计系统

- 颜色/字体用**语义变量**（`--color-ink-*` / `--color-fg-*` / `--color-brand-*`，Tailwind `@theme`），支持深浅色主题（`[data-theme="light"]` 覆盖变量）
- **后台黑白灰双主题**：后台与登录页在 `.admin-shell` 作用域内覆盖 `--color-*` / `--font-*` / `--admin-*` 变量，浅色（纯白底 `#ffffff` / 黑灰字 `#111111` / 强调 `#171717`）与深色（`:root[data-theme="dark"] .admin-shell`，底 `#0a0a0a` / 面板 `#141414` / 卡片 `#1c1c1c` / 字 `#ededed` / 强调 `#e5e5e5`）各一套，均不使用蓝调；面板/卡片走 `--admin-surface*` / `--admin-border*` / `--admin-shadow` 变量。字体分工：`h1`（含登录页标题）与 KPI 数字（`font-display`）用思源宋体，`h2/h3` 与正文用思源黑体，时间戳/ID 用 `font-mono`。改后台配色只动 `app/globals.css` 的 `.admin-shell` 段，不要改全局 `@theme`，也不要在后台组件里写死 hex
- **首页成本治理**：首页「Recent Logs」使用 `getLatestChangelog()` 只抓 GitHub API 第一页少量提交（单次请求、1 天缓存），不要改成 `getSiteChangelog()` 全量翻页；首页只复用已有 24h 缓存（`getSiteSettings`/`getSiteStats`/`getTags`/`getVisitStats`）与静态封面，不新增数据库查询或图片优化调用
- **设计系统（方案 D · Bento Studio + Moss 墨绿，前台）**：`@theme` 定义浅色基准（画布 `#f6f6f3` / 卡片 `#ffffff` / 强调 `#185c49`），`:root[data-theme="dark"]` 覆盖墨灰（画布 `#111211` / 卡片 `#181a18` / 边框 `#2d312d` / 强调 `#2e6b55` / 浅墨绿文字 `#9fd0b5` / 反向卡片 `#1c2a23`）；语义 token `--color-accent`、`--color-accent-fg`、`--color-accent-soft`、`--color-accent-text`、`--color-accent-dot`、`--color-surface-inverse`、`--color-fg-inverse`、`--color-inverse-border`，品牌色 `brand-*` 映射到 Moss 色阶。字体：**全站统一思源宋体**（Noto Serif SC，`--font-sans/display/serif/brush` 同一栈），只有代码/元信息用等宽；不要再引入 Inter/Noto Sans/毛笔等第二套正文字体；首页使用 `.bento-*` 类网格（AI/搜索卡采用方案 D 极简大搜索：`.bento-card-ai` 居中、徽标 + `HomeSearch` + `.bento-ai-link` 快捷问题 + `.bento-ai-meta`；`HomeSearch` 提交调用 `/api/ai` 不传 identifier 做全站 RAG；回答以方案 B Spotlight 浮层（`.rag-spot`，660px、28px 圆角、无硬边框）流式展示 + 胶囊引用；所有 AI 请求 3 次/分钟 IP 限流，首页全站问答额外 20 次/天（bucket `ai-home`），不要在页面加载时自动触发）；其他页面靠语义 token 自适应；浅色状态色 300/400 档映射深色；后台 `.admin-shell` 仍独立黑白主题
- **前台小字号 token**：元信息 / 辅助文字统一用 `text-meta`（`@theme` 中 `--text-meta: 0.75rem`，12px / 行高 1.5），不要再用 `text-[10px]`、`text-[10.5px]`、`text-[11px]` 这类任意值；引入新字号前先复用 `text-xs` / `text-sm` / `text-meta`
- 新样式**优先用语义类**（`bg-ink-900`/`text-fg`），**不要写死 hex 色值**（否则浅色模式不适配）
- 图标用 `lucide-react`（注意品牌图标已移除，如 `Github` → 用 `GitFork`）
- **站点图标**：`app/favicon.ico`（16/32/48/64）、`app/icon.png`（512）、`app/apple-icon.png`（180）由 Next.js 元数据文件约定自动注入，不要在 `layout.tsx` 手写 `icons`；更换时三个文件一起更新，ICO 内嵌 PNG 必须是 RGBA（否则 Turbopack 构建报 `PNG is not in RGBA format`）

## 测试

- 单测聚焦**纯逻辑 + 权限分支**（mock `@/lib/server/supabase`；mock 清理用 `vi.resetAllMocks()`）
- E2E **必须用生产模式**（`build + start`，不用 dev）；登录测试凭据走 `TEST_EMAIL`/`TEST_PASSWORD` 环境变量（未配置跳过）
- CI 门禁：lint → `tsc --noEmit` → `check:migrations` → `check:cache` → `test:coverage`（语句 48 / 分支 43 / 函数 38 / 行 50）→ build → E2E；`main` 分支缺 `DATABASE_URL` 时构建/E2E **直接失败**，不允许静默跳过；类型错误必须当场修掉
- E2E 包含 **axe 无障碍**（关闭 `color-contrast`，属于已知设计取舍）；新增公开页面时同步加入 `e2e/a11y.spec.ts` 的 `PAGES`
- 服务端日志统一用 `lib/logger.ts`（单行 JSON）；健康检查是 `GET /api/health`
- Dependabot 分支不触发 Vercel 预览部署（`vercel.json` → `git.deploymentEnabled`）；测试工具链 major 在 `dependabot.yml` 中忽略
- RAG 相关改动：同步更新 `data/eval/rag-qa.jsonl` 或在文档记录评测结果

## 文档

- `README.md` / `README.zh-CN.md`：使用、部署、安全架构、功能清单
- `supabase/migrations/`：数据库档案；`scripts/`：索引、备份、清理、评测脚本
- 桌面 `my-blog搭建/`：
  - `文档总索引.md`：全部文档导航与推荐阅读路径（先看这篇）
  - `整体技术栈与架构.md`：全景图、技术栈、四条核心链路、选型取舍
  - `项目优化方案.md`：每批改动的实施记录
  - `前端视觉与交互优化方案.html`：首页 A/B/C 可交互原型（本次已落地 B）
  - `开发经验与踩坑合集.md`：可复用经验
  - `AI问答RAG实战详解.md`：架构、指标、面试追问
  - `面试准备与项目总结.md`：项目亮点与问答
  - `后端架构详解.md`：后端技术栈、请求链路、面试话术
  - `简历项目经历-AI应用方向.md`：简历可直接使用的项目经历
  - `服务器网络与备案指南.md`：DNS、托管形态、备案、方案对比
  - `Vercel部署全流程.md`：构建、路由渲染、环境变量、缓存、区域、排障
  - `存储孤儿文件说明.md`：Storage 生命周期
- 每次功能或修复后，同步更新对应文档（工程化可交付）
- **互动待处理口径**：待处理 = 评论/留言未回复且未标记 `handled_at` 且非博主 + 私信 `handled_at` 为空；`AdminCounts.pendingComments / pendingGuestbook / pendingMessages` 与后台筛选必须保持同一口径
- **后台数据按需加载**：后台首屏只传`getAdminPendingInbox()`的待处理样本与 `AdminCounts`（含 `pendingComments` / `pendingGuestbook`）；完整收件箱由 Server Action `loadAdminInbox()` 在进入收件箱时加载。概览实时指标用 `getAdminLiveMetrics()`，不要改回公开页的 24h 缓存
- **后台视觉 token**：正文只用 `text-xs`(12) / `text-sm`(14) / `text-base`(16)，图标只用 `size={14/16/18}`；面板用 `admin-panel`，列表项用分隔线不再套卡片；新增组件优先复用 `shared.ts` 的按钮常量与 `ui.tsx` 的 `EmptyState` / `StatusBadge`
- **后台表单原语**：新区块用 `ui.tsx` 的 `SectionHeader`（标题/说明/操作）与 `FormSection`（面板 + 内边距 + 头部）；紧凑次级按钮用 `shared.ts` 的 `btnSecondarySmCls`，不要继续手写 border-ink + px/py 组合
- **后台行内操作**：紧凑次级按钮统一 `btnSecondarySmCls`；删除统一用 `ConfirmDeleteButton`（Icon + 文案，不做 hover-only），需要批量操作时复用 `ConfirmDialog`
- **RAG 评测**：`node scripts/eval-rag.mjs --save` 将 Recall@5 / MRR@5 / P95 结果写入 `site_settings.rag_eval`；后台只读取展示，不在页面实时跑评测
- **检索模式**：`searchChunks(embedding, query, topK, mode?)` 支持 `hybrid | vector | keyword`；后台每次测试只做 1 次 embedding，并行跑三种模式
- **分块查看**：`getAdminPostChunks(postId)` 按需返回单篇文章分块，不要在首屏查询全部 `article_chunks.content`
- **检索测试**：`testRetrieval` 仅调用 `embedText` + `searchChunks`（1 次免费 embedding），不调用 DeepSeek，必须 `requireAdmin()`；结果包含相似度、关键词分与来源
- **AI 索引视图**：`getAdminIndexOverview()` 一次 left join 取分块数；重试只把 `index_status` 改回 `pending` 并清空 `index_error`，embedding 仍由 GitHub Actions 执行，不要在 Server Action 里直接调 embedding
- **AI 索引任务**：`scripts/index-posts.mjs --incremental` 处理 `index_status in ('pending','failed')`；失败会自动重试。GitHub Actions 使用仓库 Secrets 的 `EMBEDDING_API_KEY`（与 Vercel 环境变量是两套，换 key 时必须两边都更新）
