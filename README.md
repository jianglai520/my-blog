# ✨ jianglai520 — My Personal Blog

A full-stack personal blog built with **Next.js 16 + React 19 + Supabase + Vercel**, featuring article publishing, an admin dashboard, auth, comments, and SEO.

- 🌐 Live site: **https://jianglai520.com**
- 📦 Repository: `git@github.com:jianglai520/my-blog.git`
- 🎨 Visual style: **Scheme D · Bento Studio business-card style** (restrained solids + 1px hairlines + unified Noto Serif SC + mono meta; light warm-white `#f6f6f3` with **moss accent `#185c49`**, dark graphite `#111211` / cards `#181a18` with muted moss `#2e6b55` / light moss `#9fd0b5`, dot-grid background and paper-like cards; admin keeps its separate black-and-white workbench theme)

> 📖 中文版：[README.zh-CN.md](./README.zh-CN.md)

---

## 🛠️ Tech Stack

| Tech | Version | Purpose |
|------|---------|---------|
| **Next.js** | 16.4.6 | Frontend framework (App Router + Turbopack) |
| **React** | 19.2.4 | UI components |
| **TypeScript** | ^5 | Type safety |
| **Tailwind CSS** | ^4 | Styling (CSS-first `@theme` design system) |
| **Supabase** | ^2.108 | Auth + writes (RLS defense) |
| **Drizzle ORM** | ^0.45 | Public-read data layer (schema as type truth, direct Postgres) |
| **pgvector / pg_trgm** | — | Vector + keyword hybrid retrieval for RAG / fuzzy search |
| **KaTeX** | ^0.19 | Server-side LaTeX math (`$$...$$` block, `$...$` inline) |
| **AI** | — | BGE-M3 embeddings (SiliconFlow) + DeepSeek streaming |
| **Vercel** | — | Hosting / deployment (functions pinned to `sin1`, same region as Supabase) |
| **Fonts** | Noto Serif SC + JetBrains Mono | Runtime-loaded from `fonts.googleapis.cn`; unified Noto Serif SC site-wide, mono for code and meta (no build-time fetch; graceful fallback) |

> Runtime requirement: Node.js ≥ 20.9 (dev environment uses Node 24.14.0).

---

## 🧪 Engineering Quality (Phase 4)

| Capability | Description |
|-----------|-------------|
| Unit tests | **Vitest** (122 cases): `lib/format`, zod validation, Server Actions auth branches, pure data-layer functions with mocked queries, Markdown/KaTeX pipeline, image scaling, env validation, pagination jump, logger, component rendering (RTL) |
| Coverage | `npm run test:coverage` (v8); CI enforces statements **48** / branches **43** / functions **38** / lines **50** |
| E2E tests | **Playwright** (24 cases): homepage/post/search/RSS/login, admin draft create+delete, pagination jump, cover images, light-mode search contrast, and axe accessibility checks |
| Accessibility | Playwright + **axe** (WCAG 2.1 A/AA); the global page scan excludes color contrast as a documented design trade-off, while search keywords and tags have a dedicated light-mode contrast test |
| Observability | Structured JSON logger (`lib/logger.ts`) + `GET /api/health` (DB probe, `503` when down) |
| Ops automation | `uptime.yml` probes `/api/health` every 15 min and opens an issue on failure; `lighthouse.yml` runs a weekly performance budget |
| Pre-commit | `simple-git-hooks` + `lint-staged` run ESLint on staged files (`prepare` no-ops outside git) |
| CI pipeline | **GitHub Actions** (`.github/workflows/ci.yml`): lint + tsc + unit tests + build + E2E on push/PR; **fails instead of silently skipping** when `DATABASE_URL` is missing on `main` |
| Config validation | `lib/env.ts` fails fast with the missing variable name (no more scattered `process.env.X!`) |
| Dependency hygiene | **Dependabot** weekly for npm + GitHub Actions; `katex` pinned via npm `overrides`; Node pinned with `.nvmrc` + `engines`; Dependabot branch previews disabled via `vercel.json` (test-tooling majors have peer conflicts) |
| Error monitoring | **Sentry** (active once `SENTRY_DSN` is set) + custom `error.tsx` / `global-error.tsx` |
| Analytics | **Vercel Analytics** (`@vercel/analytics`, enable in dashboard) |
| Data backup | See **`BACKUP.md`**: `scripts/backup.mjs` exports JSON + `scripts/restore-drill.mjs` restore drill (temporary schema validation, verified) |
| Performance | **ISR/CDN first**: homepage, post pages, and project detail are ISR (`revalidate=86400`, with `updateTag` / `revalidatePath` for on-demand invalidation); the data layer uses `unstable_cache` for 1 day plus tag invalidation; `generateStaticParams` pre-renders 34 posts + 5 projects at build. Heavy admin widgets lazy-loaded (`next/dynamic`); Vercel functions pinned to `sin1` (same region as Supabase) — admin login 5.3s → **1.0s**, article first paint ~**0.2s** (CDN hit) |

```bash
npm test          # unit tests
npx tsc --noEmit  # type check
npm run test:e2e  # E2E tests (requires build first)
npm run lint      # ESLint
npm run eval:rag  # RAG retrieval eval (Recall@5 / MRR / P95)
```

> CI build/E2E requires GitHub Secrets: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `DATABASE_URL`, and `TEST_EMAIL`/`TEST_PASSWORD` (E2E login and the monthly storage-cleanup workflow need them).

---

## ✅ Features

| Feature | Description |
|---------|-------------|
| 📄 Homepage (Scheme D · Bento) | **Bento grid**: profile card (avatar / status / greeting / intro / start reading / resume / GitHub) + **8-col featured post** (pinned badge, ~332×249 cover, `FEATURED` meta) + **minimal big-search card** (indexed-count badge, borderless soft-fill question field with neutral focus + ⌘K + ask button, quick-question buttons, BGE-M3/DeepSeek meta; submits to `/api/ai` for site-wide RAG retrieval, answers stream in a **Spotlight overlay** with citation chips, IP rate-limited to 3/min + 20/day) + site pulse (posts / projects / views / visitors) + recent logs (single GitHub API request, 3 entries) + selected projects + topic pills (first 8, rest expanded via native `<details>`); below is an editorial **latest posts** stream (category tag, date, reading time, title/excerpt, 128px thumbnail) + **path pagination** (prev/next + direct page jump); list queries fetch only a **500-char content snippet**; ISR and data caches remain **1 day** |
| 📖 Post detail | **ISR-cached and served from CDN**; semantic slug links (legacy numeric id compatible, 301 redirect); tags, **view count (once per visitor per day)**, **reading time**; reading progress bar + TOC (expanded on desktop, collapsed on mobile, reduced-motion aware); wide tables and code scroll locally without overflowing the mobile page |
| 📝 **Markdown body** | Headings / lists / **code highlighting (shiki light-dark themes, auto fallback for unlabeled blocks)** / tables / blockquotes / images; **LaTeX math via KaTeX (`$$...$$` block, `$...$` inline, single-line `$$...$$` normalized)**; professional typography; inline code rendered clean |
| 🔍 **Image lightbox** | Click body images to zoom (click overlay / ✕ / Esc to close) |
| 📋 **Code copy** | One-click copy button on code blocks |
| 🖊️ **Rich text editor** | TipTap WYSIWYG, saved as Markdown; **source mode (MD) is the default** for raw Markdown, preserving tables/code fences; images/attachments/emoji are inserted at the cursor of the **active** mode; **toolbar formatting writes Markdown syntax in source mode**, with undo/redo |
| 📥 **Drafts & editing** | Save draft / publish / edit, drafts never public; **1s-debounced localStorage autosave** with restore/discard prompt on re-entry |
| 🖼️ **Image upload** | Editor images are **compressed in-browser (WebP, max 1600px)** then **directly uploaded** to Supabase Storage → auto insert |
| 🖼️ **Cover upload** | Local cover upload (≤5MB, compressed in-browser, direct upload, auto-fills URL) or paste external URL |
| 🖼️ **Image pipeline** | Vercel Image Optimization disabled (Hobby 5K/month quota exhausted → `402`); images served directly from Supabase CDN; existing library batch-compressed **47.4MB → 25.5MB (46%)** |
| 📎 **Attachment upload** | Insert PDF/Word/Excel/zip (**multi-select batch**, ≤20MB each, direct browser upload); rendered as a **file card with online preview + download** (PDF/txt/md inline, Office via Office Online Viewer); insertion works in both source and WYSIWYG modes |
| 😀 **Emoji insertion** | Editor toolbar emoji panel, grouped emojis inserted at cursor |
| 🏷️ **Tag system** | Tag posts; `/tags/xxx` tag pages (**two-column card grid**); tags on cards; empty tags hidden on homepage |
| 🔍 **Search** | Nav search box (debounced), **relevance-ranked search** (title 3 / excerpt 2 / content 1 + trgm similarity), trgm GIN indexes; **1-day result cache** (invalidated by tag on publish/delete), only a 500-char content snippet is fetched (avoids transferring full articles) |
| 🤖 **AI Q&A (RAG)** | Floating "Ask AI" on post pages: **hybrid retrieval** (pgvector Top8 + trgm keyword Top8 → fused Top5, max 2 chunks per post), **streaming SSE**, **clickable citations**, prompt-injection guard, DB-backed rate limit, and an **eval script** (`npm run eval:rag`) |
| 📡 **RSS** | `/feed.xml` (Atom), injected into layout |
| 🕒 **Uptime & changelog** | Footer shows **live site uptime** (days HH:MM:SS, ticks every second, hydration-safe); `/logs` renders a **commit-driven changelog** (GitHub API, 1-day ISR cache, test/merge commits filtered, type badges + commit links), **grouped by month and collapsible** |
| 👣 **Visitor stats** | Self-hosted **cumulative UV + today UV**: SHA-256 hashed IP/UA, one row per visitor per day, no raw IP stored; shown in footer and homepage stats |
| 🧹 **Storage hygiene** | Admin shows bucket usage (`files · size`); `npm run cleanup:storage` scans references and reports orphan files (dry-run by default); monthly GitHub Action removes unreferenced files older than 45 days |
| 🗂 **Archives / About** | Timeline archive page (gradient timeline, collapsible month groups, changelog-style commit rows with mono date/short hash/reading time/word count); **developer-profile about page** (sticky profile card, pinned projects, skills, experience, private-message form, display limits) |
| ⚙️ **Site settings** | Edit author name/intro/**now ("正在做" status pill on the homepage)**/GitHub/email/**avatar (upload or URL)**/ICP from admin, instant effect |
| 🌗 **Light/dark theme** | Front-end header toggle; follows system + manual choice persisted (localStorage); the admin sidebar also has a toggle and keeps its own light/dark palette |
| 🎨 **Site icons** | Generated from the blog avatar (center crop): `app/favicon.ico` (16/32/48/64), `app/icon.png` (512×512), `app/apple-icon.png` (180×180); injected automatically via Next.js metadata file conventions with hashed `<link>` tags (no manual `icons` config in layout) |
| 🎨 **Admin visual theme** | A separate **black-and-white minimal** light/dark pair: light `#ffffff` bg / `#111111` text / `#171717` accent, dark `#0a0a0a` bg (`#141414` panels, `#1c1c1c` cards) / `#ededed` text / `#e5e5e5` accent; typography split: page titles and KPI numbers in serif, panel headings/body in sans, timestamps/IDs in mono. Implemented by overriding design tokens inside `.admin-shell`, so the public site is untouched; the login page shares it |
| 💬 Comments | Name + content, **optional visitor avatar upload** (96×96 WebP, stored as data URL), instant display; **owner can reply** from admin; **the owner can also post a comment while logged in** (badged as owner); **visitors can reply** in a separate thread (never labeled as owner); admin single delete / **bulk delete** (60s IP rate limit) |
| 💬 **Guestbook** | Standalone `/guestbook` page in **letter/editorial style** (letter cards, signature line, decorative quote), **path pagination of 20 messages per page** (`/guestbook/page/N`, with page jump), anonymous + IP rate limit; **optional avatar upload**; the form shows a pending spinner and an accessible status message, and clears on success; **owner can publish a message** from admin (badged as owner); **owner can reply**; **visitors can reply** in a separate thread (visible and deletable from admin); admin delete |
| ✉️ **Private messages** | About-page message form (name/contact optional, **content only visible to owner**), anonymous + IP rate limit, admin view/delete |
| 🏷️ **Skills page** | `/skills` **Bento + radar chart** (ability distribution by group, average-score rings), **core skills** showcase, level labels; admin supports **per-skill save/delete**, group reordering, live preview, and optional description/years/icon/featured fields |
| 📁 **Projects** | `/projects` list (**compact glass cards**, click into `/projects/[slug]` detail page with full description); each project is **saved/deleted independently** in admin (no batch overwrite); name/year/description/tech/links, **local cover upload or URL**, **16:9 crop preview with position sliders** |
| 📄 **Online resume** | `/resume` one-page resume (reuses profile/skills/projects + experience config, **print to PDF**, footer entry) |
| 📄 **llms.txt (GEO)** | Root `llms.txt` outputs AI-readable article index (llmstxt.org); `robots.txt` allows GPTBot/ClaudeBot/Google-Extended |
| 🔝 **Back to top** | Floating button after scroll (smooth scroll, above AI button) |
| 🎭 **404 page** | Custom 404 (large gradient + quick links), also for missing posts/tags |
| 📤 **Share button** | Post sharing: copy link / Weibo / QQ / X |
| 🔍 **Search enhancement** | In-page query input + **keyword highlighting** + compact list |
| 🔐 Login | Supabase Auth email login (single admin) |
| 🛡️ Admin dashboard | Server-side auth; **overview** (live metrics / AI index & storage / pending queue), **posts** (publish/edit/delete/draft/**bulk delete**/**pin-unpin**), **inbox** (comments / guestbook / messages, loaded on demand; pending items can be marked handled/restored), **projects & skills**, **AI index** (chunks / last indexed / error / retry / retrieval test / eval metrics), **site & resume**; editor and project/skill panels lazy-loaded, writing autosaves to localStorage (1s debounce) |
| 🌐 Custom domain | jianglai520.com bound to Vercel |

---

## 📁 Project Structure

```
my-blog/
├── app/
│   ├── actions/                    # Server Actions: server-side business logic (single write entry)
│   │   ├── auth.ts                 # login / signup / logout
│   │   ├── posts.ts                # create / edit / delete posts (zod + admin auth)
│   │   ├── comments.ts             # create comment
│   │   ├── guestbook.ts            # guestbook message (rate limited)
│   │   └── messages.ts             # private messages (rate limited + zod)
│   ├── layout.tsx                  # global layout (fonts / metadata / theme)
│   ├── globals.css                 # global styles + Tailwind v4 @theme design system
│   ├── page.tsx                    # homepage ISR entry (HomeContent)
│   ├── HomeContent.tsx             # Option B homepage (search + featured + topics + compact list)
│   ├── components/
│   │   ├── HomeSearch.tsx          # homepage search and keyboard shortcuts (client)
│   │   ├── PostListItem.tsx        # compact homepage post row
│   │   ├── SiteHeader.tsx          # top nav (glass)
│   │   ├── SiteFooter.tsx          # footer (about / social / copyright)
│   │   ├── Markdown.tsx            # Markdown → HTML (RSC, shiki dual-theme highlight)
│   │   ├── ImageLightbox.tsx       # image lightbox
│   │   ├── CodeBlockCopy.tsx       # code copy button
│   │   ├── ReadingProgress.tsx     # reading progress bar
│   │   ├── Toc.tsx                 # table of contents
│   │   ├── ThemeToggle.tsx         # light/dark toggle
│   │   ├── MessageForm.tsx         # private message form (about page, client)
│   │   └── Editor.tsx              # TipTap rich editor (client, emoji toolbar + Markdown source mode)
│   ├── posts/
│   │   └── [identifier]/
│   │       ├── page.tsx            # post detail (slug/id resolution)
│   │       └── CommentForm.tsx     # comment form (calls Server Action)
│   ├── projects/
│   │   ├── page.tsx                # project list (compact cards, fully clickable)
│   │   └── [slug]/page.tsx         # project detail (full description + links)
│   ├── admin/
│   │   ├── page.tsx                # admin entry (server auth, redirect if not admin)
│   │   ├── AdminClient.tsx         # admin workspace shell (sidebar + topbar + views)
│   │   ├── OverviewPanel.tsx       # overview dashboard (KPIs, AI index status, pending queue)
│   │   ├── InboxManager.tsx        # unified inbox tabs (comments / guestbook / messages)
│   │   ├── PostForm.tsx            # distraction-free 2-col editor + metadata sidebar
│   │   ├── PostList.tsx            # post management list (search/filter/pin/edit/delete)
│   │   ├── CommentManager.tsx      # comment management
│   │   ├── GuestbookManager.tsx    # guestbook management
│   │   ├── MessageManager.tsx      # private message management (with contact)
│   │   ├── VisitorReplyList.tsx    # visitor reply list
│   │   ├── ProjectManager.tsx      # project management (collapsible cards + cover crop)
│   │   ├── SkillManager.tsx        # skills management (collapsible rows, group order, preview)
│   │   ├── SettingsForm.tsx        # site settings & resume editor
│   │   ├── ui.tsx                  # shared toast, confirm dialog, badges, empty states
│   │   └── shared.ts               # shared styles, route tabs & admin types
│   ├── login/
│   │   └── page.tsx                # login page (useActionState → Server Actions)
│   ├── tags/[slug]/                # tag page (filter posts by tag)
│   ├── archives/                   # timeline archive page (year/month timeline + changelog rows)
│   ├── about/                      # about page (developer profile + pinned projects + skills + message form)
│   ├── guestbook/                  # letter-style guestbook (write a letter + letter cards)
│   ├── skills/                     # Bento + radar skills page
│   ├── search/                     # search page
│   ├── feed.xml/                   # RSS feed (Atom)
│   ├── og/                         # dynamic OpenGraph image (edge, next/og)
│   ├── robots.ts                   # search engine + AI crawler rules
│   ├── llms.txt/                   # AI-readable site index (llmstxt.org)
│   ├── sitemap.ts                  # dynamic sitemap
│   ├── favicon.ico                 # multi-size site icon (16/32/48/64)
│   ├── icon.png                    # 512×512 site icon
│   └── apple-icon.png              # 180×180 iOS home screen icon
├── db/
│   └── schema.ts                    # Drizzle schema (type truth, DB structure entry)
├── lib/
│   ├── server/
│   │   └── supabase.ts             # server client + auth helpers (server-only)
│   ├── browser/
│   │   ├── supabase.ts             # browser client (cookie session, Storage direct upload)
│   │   └── upload.ts               # direct-to-Storage upload (images/attachments, RLS)
│   ├── db.ts                       # Drizzle client (pool singleton, server read path only)
│   ├── posts.ts                    # public-read data layer (Drizzle, forced status='published')
│   ├── projects.ts                 # project JSON parse / slug generation / serialize
│   ├── skills.ts                   # skill JSON parse / grouping / group reorder / level labels
│   ├── validations/                # zod schemas (posts/comments/auth, shared client/server)
│   ├── format.ts                   # Chinese date format / slugify / stripMarkdown / postHref
├── proxy.ts                        # route guard (Next 16 renamed middleware)
├── drizzle.config.ts               # drizzle-kit config (schema → migration SQL)
├── supabase/
│   └── migrations/                 # DB migration SQL (0001~0025, run manually in SQL Editor)
├── scripts/
│   ├── generate-og.mjs             # one-off: generate public/og.png
│   ├── backup.mjs                  # DB backup script (export all tables to backups/)
│   ├── restore-drill.mjs           # restore drill (temp schema rebuild + row count check)
│   ├── render-docs.mjs             # Markdown docs → styled HTML (desktop docs folder)
│   └── check-markdown.mjs          # scan posts for flattened tables / broken Markdown
├── e2e/                            # Playwright E2E tests (homepage/post/search/rss/auth)
├── public/
│   └── og.png                      # OpenGraph share image (1200×630)
├── next.config.ts                  # Turbopack root / remote image allowlist
└── package.json
```

---

## 🚀 Local Development

```bash
# 1. Install dependencies (Node ≥ 20.9)
npm install

# 2. Configure environment variables (see .env.local below)
# 3. Start the dev server
npm run dev
```

Open http://localhost:3000; visit `/admin` for the dashboard (login required).

### Other Commands

```bash
npm run build   # production build (Next 16 removed `next lint`, build includes type check)
npm start       # start production server
npm run lint    # ESLint
npm run test:coverage  # unit tests + coverage threshold
npm run check:markdown  # scan posts for flattened tables / broken Markdown
npm run check:migrations # migration numbering / idempotency static check
npm run cleanup:storage # report orphan files in Supabase Storage (dry-run)
node scripts/optimize-storage-images.mjs           # image compression dry-run
node scripts/optimize-storage-images.mjs --apply   # backup originals, then overwrite compressed
```

---

## 🔑 Environment Variables (`.env.local`)

| Variable | Description | Where to get it |
|----------|-------------|-----------------|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL | Supabase console → Project Settings → API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public anon key | Same as above |
| `DATABASE_URL` | **Server-only** DB connection string (for Drizzle direct connection, **no `NEXT_PUBLIC_` prefix**) | Supabase → Project Settings → Database → Connection string → **Transaction pooler** (port 6543) |
| `DEEPSEEK_API_KEY` | **Server-only** AI answer key (**no `NEXT_PUBLIC_` prefix**) | DeepSeek platform → API Keys |
| `EMBEDDING_API_KEY` | **Server-only** embedding key (RAG, BGE-M3, **no `NEXT_PUBLIC_` prefix**) | SiliconFlow → API Keys |
| `VISIT_HASH_SALT` | Salt for visitor UV hashing (falls back to a built-in value if unset) | A high-entropy random string |
| `IP_HASH_SALT` | Salt for rate-limit / view IP hashing (falls back to `VISIT_HASH_SALT`, then a built-in value) | A high-entropy random string |
| `INTERNAL_HEADER_SECRET` | HMAC secret for signed internal identity headers (`>=32` chars). **Server-only**; without it admin auth falls back to `getUser()` | A high-entropy random string |
| `GITHUB_TOKEN` | Read-only token for `/logs` changelog (optional) | GitHub → Settings → Developer settings → Fine-grained token |
| `SENTRY_DSN` / `NEXT_PUBLIC_SENTRY_DSN` | Server / client Sentry DSN (optional) | Sentry project settings |

> ⚠️ `DATABASE_URL` is a server-only secret that can connect directly to the DB: keep it in `.env.local` / Vercel server env only, and **never expose it to the browser** (do **not** check "Expose to Client" in Vercel).

Example:

```env
NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOi...
```

> ⚠️ `.env.local` is gitignored and never committed. Configure it separately in Vercel → Environment Variables when deploying.

---

## 🗄️ Database Schema (Supabase)

> Guest avatars are stored as `avatar_data` (96×96 WebP data URL) on `comments` / `guestbook_messages`; visitor replies live in `replies` (`target_type` + `target_id`), separate from the owner reply fields.

### Table `posts`

| Column | Type | Description |
|--------|------|-------------|
| `id` | int8 / PK | Primary key |
| `author_id` | uuid (nullable) | Author, references `auth.users.id` |
| `slug` | text / unique (nullable) | Semantic link, e.g. `my-first-post` |
| `title` | text | Title |
| `content` | text | Body (**Markdown**) |
| `excerpt` | text (nullable) | Summary for cards and sharing |
| `cover_image` | text (nullable) | Cover image URL |
| `status` | text | `published` / `draft` (drafts never public) |
| `view_count` | int | View count (RPC `record_post_view`, deduplicated per visitor per day via `post_views`) |
| `index_status` | text | Vector index status (`pending`/`done`/`failed`, async publishing) |
| `created_at` | timestamptz | Creation time |
| `published` | boolean | Legacy field (redundant with `status`) |
| `reading_minutes` | int (nullable) | Precomputed reading time (written on publish/edit) |
| `word_count` | int (nullable) | Precomputed word count |

### Table `comments`

| Column | Type | Description |
|--------|------|-------------|
| `id` | int8 / PK | Primary key |
| `post_id` | int8 | References `posts.id` |
| `name` | text | Commenter nickname |
| `content` | text | Comment content |
| `status` | text | Status (currently all `approved`, reserved for moderation) |
| `ip` | text (nullable) | Commenter IP hash (60s rate limit, added in 0009) |
| `reply` | text (nullable) | Owner reply (null = not replied) |
| `replied_at` | timestamptz (nullable) | Reply time |
| `created_at` | timestamptz | Creation time |

### Table `guestbook_messages`

| Column | Type | Description |
|--------|------|-------------|
| `id` | int8 / PK | Primary key |
| `name` | text | Nickname |
| `content` | text | Message content |
| `ip` | text (nullable) | IP hash (60s rate limit) |
| `is_admin` | boolean | `true` = message published by the owner; rendered with an "owner" badge |
| `reply` | text (nullable) | Owner reply (null = not replied) |
| `replied_at` | timestamptz (nullable) | Reply time |
| `created_at` | timestamptz | Creation time |

### Table `messages` (private messages)

| Column | Type | Description |
|--------|------|-------------|
| `id` | int8 / PK | Primary key |
| `name` | text | Sender nickname (blank = anonymous) |
| `contact` | text (nullable) | Contact info (email/WeChat, owner-only) |
| `content` | text | Message content |
| `ip` | text (nullable) | IP (60s rate limit) |
| `created_at` | timestamptz | Creation time |

### Table `article_chunks` (RAG chunks)

| Column | Type | Description |
|--------|------|-------------|
| `id` | int8 / PK | Primary key |
| `post_id` | int8 | References `posts.id` (cascade delete) |
| `chunk_index` | int | Chunk order |
| `content` | text | Chunk text (~500 chars, 50 overlap) |
| `embedding` | vector(1024) | BGE-M3 vector (pgvector, cosine index) |

### Table `site_settings`

Site config (key-value, editable from admin, instant effect):
| key | Description |
|-----|-------------|
| `author_name` | Author name (default "江来") |
| `intro` / `bio` | One-line intro / about-page bio |
| `github` / `email` | Social links |
| `school` | School (shown on about page, optional) |
| `school_url` | School website URL (optional, clickable) |
| `avatar_url` | Avatar image URL |
| `icp` | ICP filing number |
| `skills` | Skills list (JSON: group/name/level + optional description/years/icon/featured; edited in admin, shown on `/skills`) |
| `projects` | Projects list (JSON, edited in admin, shown on `/projects`, cover upload supported) |

### Tables `tags` / `post_tags`

| Table | Description |
|-------|-------------|
| `tags` | Tags (`name` / `slug` unique) |
| `post_tags` | Post-tag association (many-to-many, composite PK) |

### Table `profiles`

| Column | Type | Description |
|--------|------|-------------|
| `id` | uuid / PK | References `auth.users.id` |
| `is_admin` | boolean | Whether the user is the owner (only owner can publish/delete) |
| `created_at` | timestamptz | Creation time |

### Storage bucket `post-images`

Public-read image bucket (INSERT / DELETE / UPDATE restricted to the owner via RLS; project covers reuse the `projects/` folder). The UPDATE policy (`0024_storage_admin_update.sql`) is required for `upsert` overwrites, e.g. the image-compression script.

> All create-table / add-column / RLS / bucket scripts live in `supabase/migrations/` (0001~0031). Run them manually in the Supabase SQL Editor; they are idempotent and do not affect existing data.
>
> **0026** revokes table-level `SELECT` from `anon` on `comments` / `guestbook_messages` / `replies` and re-grants only public columns, excluding `ip`. Public pages read through Drizzle (`DATABASE_URL`), so they are unaffected. When adding a new publicly readable column later, update the column lists in `0026_column_privileges.sql`.
>
> **0027** adds `guestbook_messages.is_admin` (default `false`) to mark messages published by the owner. The column is **not** granted to `anon`; the public page reads it through Drizzle, so it never needs to be exposed via PostgREST.
>
> **0028** adds `comments.is_admin` (default `false`) to mark comments posted by the owner while logged in; rendered with an "owner" badge and the site avatar. It is likewise **not** granted to `anon`.
>
> **0029** adds `handled_at` to `comments` / `guestbook_messages` / `messages` so the owner can mark items handled/restore them; pending = no reply and not handled. **0030** grants admins UPDATE on `messages` for this flow.
>
> **0031** adds `indexed_at` and `index_error` to `posts`; the admin "AI index" view shows last index time and failure reasons.

---

## 🛡️ Security Architecture

All **write operations** (publish, delete, comment, login/signup) go through server-side **Server Actions**; the browser never touches the database directly:

```
Browser form ──▶ Server Action (zod validation → server session auth → DB write → revalidatePath)
                     │
                     ▼
              Supabase (RLS row-level security: second line of defense)
```

| Defense | Purpose |
|---------|---------|
| `proxy.ts` route guard | Runs **only on `/admin`**: verifies the session with `auth.getClaims()` (local ES256/JWKS verification, falls back to `getUser()`), redirects unauthenticated visits to `/login`, and forwards a **signed** identity header so the page does not call Auth twice |
| Server Action auth | `requireAdmin()`: only `profiles.is_admin = true` can publish/delete |
| RLS policies | Even with the public anon key, non-owners cannot modify `posts`; comments can be created anonymously but only the owner can delete |
| zod validation | All form input validated server-side (required title/content, slug format, comment length); external link fields such as cover/avatar are restricted to `http(s)://`, rejecting `javascript:` / `data:` |
| Rate limiting | DB-backed per-IP-hash counters (`rate_limit_events`) for AI 3/min, comments/guestbook/replies/messages 3/min, downloads 30/min; IP is stored as SHA-256 only. All interactions share `lib/server/rate-limit.ts` — never count rows with the anon client |
| Internal identity headers | `proxy.ts` runs only on `/admin` and deletes client-supplied `x-admin-id` / `x-admin-email` first. It then forwards the verified identity with an **HMAC-signed** header (`INTERNAL_HEADER_SECRET`); `requireAdmin()` only trusts a valid signature + fresh timestamp, otherwise falls back to `getUser()`. Forged headers on public routes are therefore useless |
| Download proxy | `/api/download` compares the parsed `hostname` against the project's own Supabase host and requires the `/storage/v1/object/public/post-images/` prefix; 30 req/min per IP; rejects files over 20MB with 413 (SSRF-safe, no open proxy) |
| Security headers | `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options: DENY`, `Permissions-Policy`, plus `Content-Security-Policy-Report-Only` (observing violations; not enforced yet) |
| Storage hardening | Bucket-level MIME whitelist + 20MB file limit on `post-images` (direct browser uploads) |

On first deployment, run in the Supabase console:

```sql
-- 1. In the SQL Editor, run supabase/migrations/0001_init.sql, 0002_rls.sql in order
-- 2. Mark your own account as the owner:
INSERT INTO profiles (id, is_admin)
SELECT id, true FROM auth.users WHERE email = 'your-login-email'
ON CONFLICT (id) DO UPDATE SET is_admin = true;
-- 3. (Recommended) Disable public signups: Authentication → Sign In / Up → disable "Allow new users to sign up"
```

---

## 🌐 Deployment

After pushing to GitHub (`main`), Vercel builds and deploys automatically:

```bash
git add .
git commit -m "update"
git push origin main
```

- Domain: Vercel project → Settings → Domains → bind `jianglai520.com`
- Environment variables: Vercel project → Settings → Environment Variables
- Functions region: **`sin1` (Singapore)**, matching Supabase `ap-southeast-1`; changing it requires a redeploy
- Image optimization: **disabled** (`images.unoptimized`) because the Hobby 5K/month quota was exhausted and returned `402`; uploads are compressed in-browser instead
- Repository visibility: `my-blog` remote uses SSH

> 🩺 Troubleshooting: if GitHub Actions passes after push but **Vercel does not auto-deploy**, check Vercel project → Settings → Git → **Require Verified Commits** (when enabled, only GPG-signed commits deploy; ordinary commits are silently skipped). Also check usage limits and the Git connection status.

---

## 📚 Related Docs

| Doc | Content |
|-----|---------|
| `FRONTEND_OPTIMIZATION.md` | Previous frontend visual/SEO optimization plan, implementation log, and pitfalls |
| Optimization plan (desktop `my-blog搭建/` folder) | Full-stack refactor analysis and phased roadmap |
| Git rollback cheat sheet (desktop `my-blog搭建/`) | Commands for undoing uncommitted/unpushed/pushed changes (revert vs reset+force) |

---

## ⚠️ Known Limitations

The current version is an MVP with the following remaining items (see the optimization plan doc):

1. ~~**Security**: browser-side writes using Supabase anon key~~ ✅ **Resolved (Phase 0)**
2. ~~**Content**: plain text only, no Markdown / rich text / code highlighting~~ ✅ **Resolved (Phase 1)**: Markdown rendering + TipTap editor + drafts/editing + image upload
3. ~~**Features**: no tags, search, pagination, view counts, RSS~~ ✅ **Resolved (Phase 3)**: tags + search + pagination + views + RSS + archives + about + comment management
4. ~~**Engineering**: no automated tests, CI, error monitoring, backup strategy~~ ✅ **Resolved (Phase 4)**: Vitest (77 cases) + Playwright E2E (9 cases) + GitHub Actions CI + Sentry + Vercel Analytics + backup & restore drill (see `BACKUP.md`)
5. **Visual style**: the owner was dissatisfied with the frontend ("too amateur"); code block dual themes, image lightbox, reading progress, and TOC are shipped; the visual direction was changed on 2026-12-22 to **Scheme D · Bento Studio**: restrained solids, 1px hairlines, unified Noto Serif SC UI/display, mono meta, a Bento homepage grid (profile / featured / AI search / site pulse / recent logs / projects / topics) and an editorial article stream; it previously used teal glassmorphism (referencing lvyovo-wiki.tech); on 2026-12-07 the homepage had adopted Option B (search + featured post + topics + compact list); projects are split into list + detail
6. **Image delivery**: Vercel Image Optimization is disabled (Hobby 5K/month quota exhausted); images are served at stored size from Supabase without responsive `srcset`. Size control relies on upload-time compression.
7. **Dynamic routes**: `/search` is still rendered per request. `/tags/[slug]` and `/tags/[slug]/page/[n]` are now ISR (path-based pagination, prerendered at build) so crawler traffic hits the CDN instead of functions.
8. **Mainland network**: some campus/ISP networks block specific Vercel anycast IPs; the domain may need an A record pointing to a reachable Vercel anycast (see the desktop network guide).
9. **CSP not enforced yet**: headers ship `Content-Security-Policy-Report-Only`, which observes but does not block. Verify in the browser console / real traffic (Vercel Analytics, Supabase Realtime, KaTeX fonts) before switching the header key to an enforcing `Content-Security-Policy`.
