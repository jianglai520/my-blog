# my-blog 前端优化 · 规划与实施记录

> 项目：`C:\Users\如玧\Desktop\my-blog`
> 域名：https://jianglai520.com
> 技术栈：Next.js 16.2.9 (Turbopack) · React 19 · Tailwind CSS 4 · Supabase
> 状态：**已实施，`npm run build` 通过**

本文档保留历次前端优化记录；下方为最新实施状态。

## 2026-12-07：首页 B 方案

- 首页改为全站搜索、站点统计、首篇精选、热门主题与紧凑列表，保留青绿毛玻璃与深浅主题。
- `HomeSearch.tsx` 支持 `/`、Ctrl/Cmd+K 聚焦，提交后跳转 `/search`；不在输入过程中请求。
- `PostListItem.tsx` 使用固定缩略图槽位与单行文本截断，修复真实长摘要造成的网格横向溢出。
- 标签默认显示 6 个，其余折叠；文章目录桌面展开、移动折叠；宽表格与长代码改为局部滚动。
- 浅色模式次级文字提高对比度，首页 axe 自动检查无违规项。
- 用户已在本地确认视觉与交互符合要求。lint、TypeScript、118 单测、迁移/缓存检查与生产构建通过。
- 首页及 `/page/N` 保持 86400 秒 ISR，图片优化保持关闭，未新增成本风险。

### 移动端复核与修复

- 最新发布的封面缩略图在移动端显示为 80px，桌面为 112px，不再隐藏。
- 全量检查 36 篇文章，修复 6 篇长代码或宽表格导致的整页横向溢出；正文裁切越界绘制，代码和表格仍可在自身容器内横向滚动。
- 更新日志长提交信息改为移动端独占一行并允许换行，页面宽度不再被撑到 535px。
- 新增移动端封面、长代码滚动和更新日志宽度 E2E；全量 23 条 E2E 通过。

### 2026-12-09：搜索可读性与聚焦反馈

- 首页搜索框移除突兀的 2px ring，改为 160ms 边框与柔和青绿光晕。
- 搜索结果关键词由浅色文字改为深青字配浅青底；`#标签` 和搜索词标题同步使用浅色模式深青字。
- 新增浅色模式搜索结果 axe 对比度 E2E，自动检查无违规项。
- 回归：122 个 Vitest、生产构建与全量 24 条 E2E 通过。

---

---

## 一、优化方向（用户确认）

用户选定了全部五个方向：

1. **视觉重设计**：现代紫 → 深色渐变霓虹风。
2. **UX 与交互**：首页英雄区自介绍 + 卡片 hover 发光，后台表单增强。
3. **SEO 与分享**：metadataBase、OG 图、sitemap、robots、语义化 slug 链接。
4. **性能与可访问性**：静态预生成、减少运行时依赖、`prefers-reduced-motion` 尊重。
5. **装饰**：品牌色、顶部渐变细线、发光阴影（用户明确放弃粒子动画背景）。

---

## 二、已完成的改动

### 1. 设计系统（全局）

- **`app/globals.css`**（Tailwind v4 `@theme`，CSS-first，无 config 文件）：
  - 品牌紫 `--color-brand-*`、霓虹 `--color-glow-*`、深色墨阶 `--color-ink-*`、前景 `--color-fg` / `--color-fg-muted` / `--color-fg-faint`。
  - 发光阴影 `--shadow-glow` / `--shadow-glow-lg`，字体变量 `--font-sans` / `--font-display`。
  - `<body>` 深色底 + 固定紫色径向渐变氛围（`body::before`）。
  - 工具类：`.text-gradient-brand`、`.glow-hover`、`.gradient-top-line`、`:focus-visible`。
  - 全局 `prefers-reduced-motion` 关闭动画。

- **`app/layout.tsx`**：
  - `next/font/google`：`Noto_Sans_SC` + `Space_Grotesk`（变量 `--font-noto-sans-sc` / `--font-space-grotesk`）。
  - 完整 `metadata`：`metadataBase` = `https://jianglai520.com`、`title.template`、`openGraph`（`/og.png`）、`icons`。
  - `viewport` 导出（themeColor `#07070f`、dark）。
  - 包一层 `SiteHeader` / `SiteFooter`。

### 2. 布局组件

- **`app/components/SiteHeader.tsx`**（新增）：毛玻璃深色导航、品牌标记「J」、首页链接、顶部渐变细线；**移除后台入口**（后台仅通过直接访问 `/admin`）。
- **`app/components/SiteFooter.tsx`**（新增）：About / 社交占位链接 / 版权 + 备案号占位。

### 3. 首页（`app/page.tsx`）

- 英雄区：头像圆形占位（TODO：替换为真实头像）+ 自我介绍「你好，我是航酱」+ 渐变品牌标题。
- 文章卡片：hover 发光、`next/image` 封面（若有）、摘要或正文截断。
- 链接到 `/posts/<slug 或 id>`，**移除「写文章」后台按钮**。

### 4. 路由与文章页

- 将动态段统一为单个 `app/posts/[identifier]/page.tsx`（原 `[slug]` 与 `[id]` 冲突，需合并，见 §五-2）。
- `generateMetadata` 输出 canonical + OG；旧数字 id URL 用 `permanentRedirect`（301）跳到 slug。
- 评论表单 `CommentForm.tsx` 改深色主题、补全 label、修复错误提示。

### 5. 数据层（`lib/`）

- **`lib/posts.ts`**：统一 `Post` / `Comment` 类型；`getPublishedPosts()`、`getPostByIdentifier()`（先 slug 后 id 兜底）、`getComments()`；显式 `POST_SELECT`，并对数据库缺少新列时自动降级到旧列（`code 42703`），站点不因未跑迁移而报错。
- **`lib/format.ts`**：`formatDate` / `formatDateTime`（中文）、`slugify`（由标题生成 slug 建议）。

### 6. SEO / 分享

- **`app/robots.ts`**：`userAgent: "*"`，disallow `/admin`、`/login`、`/api/`；声明 sitemap。
- **`app/sitemap.ts`**：首页 + 全部已发布文章（lastModified、priority、frequency）。
- **`public/og.png`**（1200×630）：由 `scripts/generate-og.mjs`（sharp 渲染品牌 SVG）一次性生成，用于分享卡片。

### 7. 工程配置

- **`next.config.ts`**：设置 `turbopack.root`（避免把用户主目录的 `package-lock.json` 误判为工作区根）、`images.remotePatterns`（`**.supabase.co`、`images.unsplash.com`、`cdn.jsdelivr.net`）。
- **Node 版本**：Next 16 需 Node ≥ 20.9；当前开发环境用 `nvm use 24.14.0` + `$env:Path += ";C:\nvm4w\nodejs"`。

---

## 三、验证结果

```
✓ Compiled successfully
✓ TypeScript 通过
Route (app)
├ ○ /                         （静态）
├ ○ /_not-found
├ ○ /admin
├ ○ /login
├ ƒ /posts/[identifier]       （按需服务端渲染）
└ ○ /robots.txt   ○ /sitemap.xml
```

`npm run build` 通过；`robots.txt` / `sitemap.xml` 均已静态生成。

---

## 四、待办 / 提醒

1. **数据库迁移（需用户手动在 Supabase 执行）**：向 `posts` 表添加
   `slug text unique`、`excerpt text`、`cover_image text` 三列，
   并给 `slug` 建唯一索引。前端已做好列降级，**不迁移也不会报错**，
   但 slug 相关能力（语义化链接、封面图、摘要）需要字段存在后才能生效。
2. **替换真实头像**：首页英雄区当前为「J」字母圆形占位（`app/page.tsx` 内含 TODO）。
3. **备案号 / 社交链接**：`SiteFooter.tsx` 目前为占位，需替换为真实信息。
4. **后台表单已扩展**：写新文章时可填 slug / 摘要 / 封面图 URL（封面图源需在 `next.config.ts` 允许）。
5. `scripts/generate-og.mjs` 为一次性脚本，改品牌色后可重新运行以再生成 og 图。

---

## 五、踩坑记录

1. **Node 版本**：Next 16 需要 Node ≥ 20.9，默认 nvm 为 16.20.2 无法构建；
   `nvm use 24.14.0` 后当前 shell 的 PATH 不会自动刷新，需手动追加 `C:\nvm4w\nodejs`。
2. **App Router 动态段冲突**：同一父目录下不能同时存在 `[id]` 与 `[slug]` 两个动态段（构建报错）。
   方案：合并为 `[identifier]`，按字母先 slug 后 id 解析，数字 id 旧链接 301 到 slug。
3. **Turbopack 工作区根误判**：误读主目录的 `package-lock.json` 为 root，用 `turbopack.root` 显式指定项目根解决。
4. **PowerShell 方括号路径**：`[id]` / `[slug]` 会被当作通配字符类，
   删除/重命名必须用 `-LiteralPath`，否则静默不做任何操作。
5. **`next lint` 已移除**：Next 16 中 lint 改由 `eslint` 命令直跑（`package.json` 的 `"lint": "eslint"`）。

## 2026-12-18：后台管理重构（工作台 + 收件箱 + 统一 UI）

- 后台壳层改为「侧边栏 + 顶栏 + 5 个视图」：工作台概览、文章管理、互动收件箱、项目与技能、站点与简历；支持 `?tab=` URL 恢复与移动端抽屉导航。
- 新增：
  - `OverviewPanel.tsx`：文章/评论/访客/浏览量指标、AI 索引待处理数、Storage 用量、待处理队列。
  - `InboxManager.tsx`：评论 / 留言板 / 站内私信分段切换，带总数与待处理徽标。
  - `ui.tsx`：Toast、ConfirmDialog（替代原生 confirm）、空状态与统一按钮/徽章样式。
- 各管理器改为折叠摘要卡片；`PostForm` 改为双栏专注写作台；`PostList` 支持搜索/状态筛选/置顶/批量删除；`Editor.tsx` 同步调整。
- 数据层：`lib/admin-data.ts` 增加 `view_count / reading_minutes / word_count / index_status`；后台页面加载 `getSiteStats` 与 `getVisitStats`（复用 24 小时缓存）。

### 验证

- `npx tsc --noEmit`、`npm run lint`：通过
- `npm test`：17 个测试文件 / 125 个用例通过
- `npm run build`：通过
- E2E：`admin.spec.ts` 创建草稿 → 删除通过；临时冒烟测试覆盖 5 个主视图 + 收件箱 3 个子标签 + 展示 2 个子视图，无真实控制台错误（仅本地生产模式缺少 `/_vercel` 脚本的 404 噪音）

### 复查结论与后续建议

1. **概览页指标有 24 小时滞后**：`visitStats` 与 `totalViews` 来自共享 `unstable_cache`（86400s），后台打开时可能显示昨天的数字。若希望后台实时，可在 admin 内使用独立未缓存查询（仅后台触发，成本极低）。
2. **首屏仍加载全部收件箱数据**：`getAdminInbox` 每次进入后台都会查 200 条评论 + 200 条留言 + 100 条私信 + 最多 2000 条游客回复，即使默认停在概览页。优点是切 Tab 即时；若后台首屏偏慢，可改为打开收件箱时再按需加载，代价是切 Tab 需要一次请求。
3. **URL 状态只写不读**：`history.replaceState` 同步了 `?tab=`，但没有监听 `popstate`，浏览器后退不会切回上一个视图；可补监听或改用 `router.replace`。
4. **ConfirmDialog 无障碍可加强**：已有 `role="dialog"`、`aria-modal`、Escape 与遮罩关闭，但缺少焦点陷阱和关闭后的焦点归还。
5. **私信“待处理”等于全部私信**：没有已读/未读字段，徽标上显示 `messages.length` 待处理可能误导；可加已读字段或改称“未归档”。

成本：本次没有新增公开请求、数据库查询或公开缓存变化；后台 `force-dynamic` 仅博主访问，新增统计复用已有 24h 缓存。

### 复查整改（2026-12-18）

1. **概览指标实时化**：新增 `getAdminLiveMetrics()`，后台直接查询总浏览量、累计 UV、今日 UV，不再走公开页面的 24 小时缓存；仅在博主进入后台时执行。
2. **收件箱按需加载**：首屏只取「待处理样本」（评论/留言各 6 条、私信 6 条）用于概览队列；完整收件箱（最多 200 评论 + 200 留言 + 100 私信 + 2000 回复）改由 Server Action `loadAdminInbox()` 在进入「互动收件箱」时加载。标签计数与待处理徽标改用服务端 `AdminCounts`（`pendingComments` / `pendingGuestbook`），不依赖加载完整数据。操作后 `router.refresh()` 更新计数，客户端随之重新拉取收件箱。
3. **Tab 前进/后退**：`?tab=` 从 `replaceState` 改为 `pushState`，并监听 `popstate` 恢复视图（解析逻辑抽到 `resolveAdminRoute`，服务端与客户端共用）。
4. **确认弹窗焦点管理**：打开时把焦点移入弹窗（默认「取消」），Tab/Shift+Tab 在弹窗内循环，关闭后焦点归还触发元素；回调与 pending 用 ref 同步，避免 effect 因父级内联函数重复执行。
5. **私信“待处理”文案**：私信没有已读状态，不再显示“待处理”徽标；侧边栏与概览的待处理总数只统计未回复的评论与留言，私信单独展示总数。

验证：tsc、lint、125 单测、build 通过；`admin.spec.ts` 创建草稿 → 删除通过；临时 E2E 验证 Tab back/forward、收件箱懒加载与私信徽标，全部通过。

### 第一轮视觉收敛（2026-12-18）

目标：不改功能逻辑，只收敛后台的视觉 token 与组件层级。

- **概览页瘦身**：由「欢迎卡 + 4 指标卡 + 2 列表卡 + 3 快捷入口卡」收敛为「页面头部（无边框）+ 3 个核心指标 + 1 个双栏列表面板」。AI 索引状态与存储用量并入「文章总量」副文案；3 个快捷入口移除（侧边栏已有）。
- **列表去卡片化**：最近文章与待处理互动改为分隔线列表（`divide-y` + hover 浅底），不再在面板里再套卡片边框。
- **字号收敛**：删除全部 `10px` / `11px` 小字（31 处），正文统一 `text-xs(12)` / `text-sm(14)` / `text-base(16)`；页面标题与 KPI 数字保留大字号。
- **图标收敛**：从 10/11/12/13/14/15/16/18/20/24 收敛为 4 档：14（行内）/ 16（按钮与区块）/ 18（空状态）/ 24（品牌位）。
- **间距收敛**：`gap-1.5/2.5/5` → `2/3/6`，`mb/mt` 半档 → 整数档，`space-y-2.5/5` → `3/6`；次级按钮 hover 边框统一为 `brand-400/50`。
- **面板质感**：`admin-panel` 阴影收敛为更轻的 `0 8px 24px`（浅色 `0 6px 20px`），`admin-card` 背景与边框更淡，减少双重边框的厚重感。
- **按钮**：主按钮已全部使用 `btnPrimaryCls` / `btnSecondaryCls`；仍有约 28 处紧凑次级按钮是内联 class（尺寸小于常量），留待第二轮抽 `btnSecondarySmCls`。

验证：tsc、lint、125 单测、build 通过；`admin.spec.ts` 草稿创建/删除通过。

### 第二轮：组件原语与表单区块收敛（2026-12-18）

- 新增 `SectionHeader`（标题 + 说明 + 右侧操作，支持 h2/h3）与 `FormSection`（统一 `admin-panel`、圆角、内边距、头部）到 `app/admin/ui.tsx`。
- 新增 `btnSecondarySmCls` 紧凑次级按钮常量；统一 `btnSecondaryCls` 的边框与 hover token。
- `SettingsForm`：3 个区块（基本资料与头像 / 社交与站点信息 / 简历经历）改为 `FormSection`，头部与操作按钮通过 props 传入。
- `ProjectManager` / `SkillManager`：顶部标题区改为 `SectionHeader`；技能「实时预览」按钮改用 `btnSecondarySmCls`。
- `OverviewPanel` 编辑按钮改用 `btnSecondarySmCls`；后台范围内 `border-ink-600/80` 统一为 `border-ink-600`。
- 验证：tsc、lint、125 单测、build 通过；临时 E2E 覆盖项目列表、技能列表、设置三个区块渲染与无控制台错误。
- 剩余：PostList / PostForm / CommentManager / AdminClient 中仍有若干带差异的紧凑次级按钮（宽度、图标位置不同），后续按需继续替换或抽变体。

### 第三轮：收件箱次级操作统一（2026-12-18）

- 目标：评论 / 留言 / 私信 / 游客回复的“回复、删除、批量删除”操作观感一致，且不依赖 hover（键盘与触屏同样可见）。
- 紧凑次级按钮：`PostList`、`PostForm`、`CommentManager`、`ProjectManager`、`SettingsForm` 中约 17 处内联样式替换为 `btnSecondarySmCls`；剩余 13 处是复选框、分页箭头、纯图标按钮等变体，保留独立尺寸。
- 删除操作：游客回复的删除按钮从图标-only 改为与评论/留言/私信一致的 `ConfirmDeleteButton`（Trash 图标 +「删除」文字），统一走 `ConfirmDialog` 二次确认。
- 交互一致性：所有删除都经过同一个确认弹窗（含焦点管理），批量删除沿用 `CommentManager` 的 `ConfirmDialog`；没有改成悬浮菜单，避免触屏与键盘用户找不到操作。
- 验证：tsc、lint、125 单测、build 通过；`admin.spec.ts` 草稿创建/删除通过。

### 成本复核（2026-12-18）

- 后台三轮收敛（`10b7d8e`、`214a7c7`、`a5f64ca`）为纯样式/组件调整，无 fetch、无数据库查询、无缓存变化。
- 后台重构（`b9cfc57`）没有新增公开链路请求；`/admin` 仍是 `force-dynamic` 且仅博主登录后执行。概览实时指标每次后台加载多 2 个查询；首屏收件箱查询从最多 200+200+100+2000 行降到 6+6+6 行，完整数据进入收件箱时再加载。
- 草稿保存优化（`6deb554`）减少 ISR 写入。整体对免费额度为正向或中性。

### 待处理互动逻辑调整（2026-12-18）

- 原口径：评论/留言只要没有回复就永远算“待处理”，历史内容一直挂着，不合理。
- 新口径：**待处理 = 未回复且未被博主手动标记已处理**（评论/留言还需非博主本人）；私信 = 未标记已处理。
- 数据：迁移 `0029_inbox_handled.sql` 为 `comments` / `guestbook_messages` / `messages` 增加 `handled_at`；`0030_messages_admin_update.sql` 补私信的管理员 UPDATE 策略。
- 后台：概览、侧边栏、收件箱子标签的待处理计数统一使用 `AdminCounts.pendingComments / pendingGuestbook / pendingMessages`；评论/留言筛选标签改为「待处理 / 已处理」；每条增加「标记已处理 / 恢复待处理」按钮与「已处理」徽标。
- 验证：tsc、lint、125 单测、30 个迁移检查、build 通过；临时 E2E 走通留言「待处理 → 标记已处理 → 恢复 → 删除」，残留数据 0。

### AI 索引后台第一阶段（2026-12-18）

- 迁移 `0031_post_index_meta.sql`：`posts` 增加 `indexed_at`、`index_error`。
- 索引脚本：成功写入 `indexed_at = now()` 并清空 `index_error`；失败写入截断到 500 字符的 `index_error`。
- 后台新增侧边栏「AI 索引」视图：`getAdminIndexOverview()` 一次 left join 统计每篇分块数；展示已索引/待索引/失败/总分块数、最近索引时间、`done` 但 0 分块异常提示；列表支持状态筛选（全部/待索引/失败/已索引）与搜索。
- 重试操作：`retryPostIndex` / `retryAllFailedIndexes` 只把 `index_status` 改回 `pending` 并清空错误，不调用 embedding；由 GitHub Actions 定时任务处理。
- 成本：全部为后台按需查询/操作（`force-dynamic`，仅博主）；无公开请求与缓存变化；无新增付费 API 调用。
- 验证：tsc、lint、125 单测、31 迁移、build 通过；临时 E2E 验证「AI 索引」视图渲染与无控制台错误。
- 说明：迁移前已索引的文章 `indexed_at` 为空，界面显示“未记录”；点击「重新索引」或重新索引后写入。

### AI 索引后台第二阶段：检索测试（2026-12-18）

- 在「AI 索引」视图新增检索测试面板：输入问题 → `testRetrieval()` Server Action → `embedText()` + `searchChunks()`，返回 Top 5 片段。
- 展示：排名、文章标题（可跳转）、来源（向量 / 关键词 / 混合）、相似度、关键词分、分块序号、片段预览、总耗时。
- 成本：仅 `requireAdmin()` 后的手动触发；每次 1 次 bge-m3 embedding（免费模型）+ 两条检索 SQL，不调用 DeepSeek；无公开请求/缓存变化。
- 验证：tsc、lint、125 单测、build 通过；临时 E2E 验证检索测试返回结果并显示耗时。

### AI 索引后台第三阶段：离线评测结果（2026-12-18）

- `scripts/eval-rag.mjs` 新增 `--save`：把 Recall@5、MRR@5、P95 延迟、题目数、未命中题目写入 `site_settings.rag_eval`（upsert）。
- 「AI 索引」页新增「检索评测」面板：展示 Recall@5、MRR@5、P95、题目数（可回答/拒答）、评测时间、未命中列表与拒答相似度均值。
- 不在页面里实时计算：仅读取最近一次离线评测结果，避免每次打开后台都消耗 embedding 调用。
- 成本：脚本一次批量向量化 31 个问题（免费 bge-m3），不调用 DeepSeek；后台只读一行 `site_settings`。
- 验证：tsc、lint、125 单测、build 通过；临时 E2E 验证评测面板渲染 Recall@5 与未命中列表。

### AI 索引后台三项细节优化（2026-12-18）

1. **评测未命中显示标题**：`eval-rag.mjs` 记录 `expected` 文章 ID；后台用已加载的文章列表映射为「期望：《标题》 · 实际 Top：《标题》」，不再只显示数字 ID。
2. **检索测试三模式 + 耗时拆解**：`searchChunks` 新增 `mode = hybrid | vector | keyword`；`testRetrieval` 只做 1 次 embedding，并行跑三种模式，返回 `embeddingMs` / 各模式 `elapsedMs` / `totalMs`；界面用标签切换查看三种召回结果。
3. **分块按需展开**：`getAdminPostChunks(postId)` 按需读取单篇文章的 `chunk_index` 与内容；列表行增加「查看分块 / 收起分块」，首次展开时加载并缓存，避免首屏传输全部分块正文。
- 验证：tsc、lint、125 单测、build 通过；临时 E2E 分别验证三模式切换、耗时展示与分块展开。
