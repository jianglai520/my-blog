import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  Clock,
  Eye,
  FileText,
  GitFork,
  Mail,
  Pin,
  Sparkles,
} from "lucide-react";
import HomeSearch from "@/app/components/HomeSearch";
import PageJump from "@/app/components/PageJump";
import { getPublishedPosts, getSiteStats, getTags } from "@/lib/posts";
import { getVisitStats } from "@/lib/visits";
import { getSiteSettings } from "@/lib/site";
import { parseProjects, projectSlug, splitTech } from "@/lib/projects";
import { getLatestChangelog } from "@/lib/changelog";
import { dateParts } from "@/app/logs/meta";
import { formatDate, postHref, readingMinutes, stripMarkdown } from "@/lib/format";
import type { PostWithTags } from "@/lib/posts";

const PAGE_SIZE = 10;

/** 从 GitHub 链接推导 @handle；失败回退站点名 */
function githubHandle(url: string): string {
  if (!url) return "jianglai520";
  try {
    const seg = new URL(url).pathname.split("/").filter(Boolean)[0];
    return seg || "jianglai520";
  } catch {
    return "jianglai520";
  }
}

function formatCount(value: number): string {
  return value >= 1000 ? `${(value / 1000).toFixed(1)}k` : String(value);
}

/** 文章流行：干净编辑式排版，去卡片化 */
function BentoPostRow({ post }: { post: PostWithTags }) {
  const postUrl = postHref(post);
  const excerpt =
    post.excerpt || (post.content ? stripMarkdown(post.content).slice(0, 150) : "");
  const minutes =
    post.reading_minutes ?? (post.content ? readingMinutes(post.content) : null);
  const firstTag = post.tags[0];

  return (
    <article className="bento-post-row">
      <div className="min-w-0">
        <div className="bento-post-meta">
          {firstTag && <span className="bento-cat-tag">#{firstTag.name}</span>}
          <span>{formatDate(post.created_at)}</span>
          {minutes != null && (
            <span className="inline-flex items-center gap-1">
              <Clock size={12} aria-hidden="true" /> {minutes} min read
            </span>
          )}
          {post.view_count != null && post.view_count > 0 && (
            <span className="inline-flex items-center gap-1">
              <Eye size={12} aria-hidden="true" /> {post.view_count} views
            </span>
          )}
        </div>
        <h3 className="bento-post-title">
          <Link href={postUrl} className="after:absolute after:inset-0">
            {post.title}
          </Link>
        </h3>
        <p className="bento-post-excerpt">{excerpt || "\u00a0"}</p>
      </div>

      {post.cover_image ? (
        <div className="bento-post-thumb">
          <Image
            src={post.cover_image}
            alt=""
            fill
            sizes="(max-width: 680px) 0px, 128px"
            className="object-cover"
          />
        </div>
      ) : (
        <div className="bento-post-thumb" aria-hidden="true">
          {post.title.charAt(0)}
        </div>
      )}
    </article>
  );
}

/** 首页内容（`/` 与 `/page/N` 共用），保持静态 ISR 与路径分页。 */
export default async function HomeContent({ page }: { page: number }) {
  const [{ posts, total }, tags, stats, visits, settings, recentLogs] =
    await Promise.all([
      getPublishedPosts(page, PAGE_SIZE),
      getTags(),
      getSiteStats(),
      getVisitStats(),
      getSiteSettings(),
      getLatestChangelog(3),
    ]);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const featured = page === 1 ? posts[0] : undefined;
  const listPosts = featured ? posts.slice(1) : posts;
  const projects = parseProjects(settings.projects);
  const featuredProject = projects[0];
  const handle = githubHandle(settings.github);
  const featuredExcerpt = featured
    ? featured.excerpt ||
      (featured.content ? stripMarkdown(featured.content).slice(0, 180) : "")
    : "";
  const featuredMinutes = featured
    ? featured.reading_minutes ??
      (featured.content ? readingMinutes(featured.content) : null)
    : null;
  const featuredTag = featured?.tags[0];
  const TOPIC_LIMIT = 8;
  const visibleTags = tags.slice(0, TOPIC_LIMIT);
  const hiddenTags = tags.slice(TOPIC_LIMIT);
  const nowText = settings.now.trim();
  const statusText = nowText
    ? nowText.startsWith("正在")
      ? nowText
      : `正在做 ${nowText}`
    : featuredProject
      ? `正在做 ${featuredProject.name}`
      : settings.intro || "正在写代码与文字";

  return (
    <div className="bento-page">
      <h1 className="sr-only">jianglai520 博客</h1>

      <section className="bento-grid" aria-label="个人主页概览">
        {/* 1. Profile */}
        <article className="bento-card bento-card-profile">
          <div>
            <div className="bento-profile-top">
              <div className="bento-avatar">
                {settings.avatar_url ? (
                  <Image
                    src={settings.avatar_url}
                    alt={settings.author_name}
                    width={64}
                    height={64}
                    className="h-full w-full object-cover"
                    priority
                  />
                ) : (
                  <span>{settings.author_name.charAt(0)}</span>
                )}
              </div>
              <span className="bento-status" title={statusText}>
                <span className="bento-status-dot" aria-hidden="true" />
                {statusText}
              </span>
            </div>

            <div className="mt-5">
              <p className="bento-profile-name">你好，我是{settings.author_name}</p>
              <div className="bento-profile-handle">
                @{handle} · {settings.intro}
              </div>
              <p className="bento-profile-bio">{settings.bio}</p>
            </div>
          </div>

          <div className="bento-profile-actions">
            <a href="#writing" className="bento-btn-primary">
              开始阅读 <ArrowRight size={14} aria-hidden="true" />
            </a>
            <Link href="/resume" className="bento-btn-ghost">
              <FileText size={13} aria-hidden="true" /> 在线简历
            </Link>
            {settings.github ? (
              <a
                href={settings.github}
                target="_blank"
                rel="noreferrer noopener"
                className="bento-btn-ghost"
              >
                <GitFork size={13} aria-hidden="true" /> GitHub
              </a>
            ) : settings.email ? (
              <a href={`mailto:${settings.email}`} className="bento-btn-ghost">
                <Mail size={13} aria-hidden="true" /> 邮箱
              </a>
            ) : null}
          </div>
        </article>

        {/* 2. Featured */}
        {featured && (
          <article
            className="bento-card bento-card-featured bento-card-interactive"
            aria-label={`阅读精选文章：${featured.title}`}
          >
            <Link
              href={postHref(featured)}
              className="absolute inset-0 z-10"
              aria-label={featured.title}
            />
            <div className="flex items-center justify-between gap-2.5">
              <span className="bento-pin-badge">
                <Pin size={12} className="rotate-45" aria-hidden="true" />
                {featured.pinned ? "置顶精选" : "最新精选"}
              </span>
              <span className="bento-eyebrow">
                {featuredTag ? `#${featuredTag.name}` : "Writing"} ·{" "}
                {new Date(featured.created_at).getFullYear()}
              </span>
            </div>

            <div className="bento-featured-inner">
              <div className="min-w-0">
                <h2 className="bento-featured-title">{featured.title}</h2>
                <p className="bento-featured-excerpt">{featuredExcerpt}</p>
              </div>
              <div className="bento-featured-art">
                {featured.cover_image ? (
                  <Image
                    src={featured.cover_image}
                    alt=""
                    fill
                    sizes="(max-width: 680px) 100vw, 320px"
                    priority
                    className="object-cover"
                  />
                ) : (
                  <span className="font-serif text-6xl font-bold text-fg-faint">
                    {featured.title.charAt(0)}
                  </span>
                )}
              </div>
            </div>

            <div className="bento-featured-footer">
              <div className="bento-meta">
                <span>FEATURED</span>
                <span>{formatDate(featured.created_at)}</span>
                {featuredMinutes != null && <span>{featuredMinutes} min read</span>}
                {featured.view_count != null && featured.view_count > 0 && (
                  <span>{featured.view_count.toLocaleString()} views</span>
                )}
              </div>
              <span className="bento-read-link">
                阅读全文 <ArrowRight size={14} aria-hidden="true" />
              </span>
            </div>
          </article>
        )}

        {/* 3. Ask AI / Search（方案 D · 极简大搜索） */}
        <article className="bento-card bento-card-ai">
          <span className="bento-ai-badge">
            <Sparkles size={11} aria-hidden="true" />
            已收录 {total} 篇文章
          </span>
          <h2>今天想问博客什么？</h2>
          <HomeSearch />
          <div className="bento-ai-links">
            {["RAG 检索", "ISR 缓存", "Supabase RLS"].map((q) => (
              <Link
                key={q}
                href={`/search?q=${encodeURIComponent(q)}`}
                className="bento-ai-link"
              >
                {q}
              </Link>
            ))}
          </div>
          <div className="bento-ai-meta">
            BGE-M3 混合检索 · DeepSeek 流式 · 引用可溯源
          </div>
        </article>

        {/* 4. Stats */}
        <article className="bento-card bento-card-stats">
          <div className="bento-card-head">
            <span className="bento-eyebrow">Site Pulse</span>
            <span className="font-mono text-[11px] text-accent-dot">● 运行中</span>
          </div>
          <div className="bento-stats-grid">
            <div>
              <div className="bento-stat-num">{stats.postCount}</div>
              <div className="bento-stat-label">已发布文章</div>
            </div>
            <div>
              <div className="bento-stat-num">{projects.length}</div>
              <div className="bento-stat-label">个人项目</div>
            </div>
            <div>
              <div className="bento-stat-num">{formatCount(stats.totalViews)}</div>
              <div className="bento-stat-label">累计阅读</div>
            </div>
            <div>
              <div className="bento-stat-num">{formatCount(visits.totalUv)}</div>
              <div className="bento-stat-label">独立访客</div>
            </div>
          </div>
          <div className="bento-stats-foot">
            <span>
              {featured ? `更新于 ${formatDate(featured.created_at)}` : "持续更新中"}
            </span>
            <svg
              className="bento-sparkline"
              viewBox="0 0 96 24"
              fill="none"
              aria-hidden="true"
            >
              <polyline
                points="2,20 14,17 26,18 38,12 50,14 62,8 74,10 86,4 94,6"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="94" cy="6" r="2.5" fill="currentColor" />
            </svg>
          </div>
        </article>

        {/* 5. Recent logs */}
        <article className="bento-card bento-card-now">
          <div className="bento-card-head">
            <span className="bento-eyebrow">Recent Logs</span>
            <Link
              href="/logs"
              className="font-mono text-[11px] text-fg-faint transition-colors hover:text-fg"
            >
              /logs
            </Link>
          </div>
          {recentLogs.length > 0 ? (
            <ul className="bento-log-list">
              {recentLogs.map((entry) => {
                const { month, day } = dateParts(entry.date);
                return (
                  <li key={entry.sha}>
                    <span className="line-clamp-2">{entry.message}</span>
                    <span className="bento-log-date">
                      {month}-{day} · {entry.type}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-xs leading-relaxed text-fg-faint">
              更新日志暂不可用，可前往 <Link href="/logs" className="underline">/logs</Link> 查看。
            </p>
          )}
        </article>

        {/* 6. Projects */}
        {projects.length > 0 && (
          <article className="bento-card bento-card-projects" id="projects">
            <div className="bento-card-head">
              <div>
                <span className="bento-eyebrow">Selected Work</span>
                <h2>精选项目</h2>
              </div>
              <Link
                href="/projects"
                className="bento-btn-ghost bento-btn-sm"
              >
                全部 {projects.length} 个 →
              </Link>
            </div>
            <div className="bento-projects-inner">
              {projects.slice(0, 2).map((project, index) => (
                <Link
                  key={`${project.name}-${index}`}
                  href={`/projects/${projectSlug(project, index)}`}
                  className="bento-project-tile"
                >
                  <div className="bento-project-top">
                    <span className="bento-project-name">{project.name}</span>
                    {project.year && (
                      <span className="bento-project-year">{project.year}</span>
                    )}
                  </div>
                  {project.description && (
                    <p className="bento-project-desc">{project.description}</p>
                  )}
                  {project.tech && (
                    <div className="bento-tech-row">
                      {splitTech(project.tech)
                        .slice(0, 3)
                        .map((tech) => (
                          <span key={tech} className="bento-tech-tag">
                            {tech}
                          </span>
                        ))}
                    </div>
                  )}
                </Link>
              ))}
            </div>
          </article>
        )}

        {/* 7. Topics */}
        {tags.length > 0 && (
          <article className="bento-card bento-card-topics" id="topics">
            <div>
              <div className="bento-card-head">
                <div>
                  <span className="bento-eyebrow">Explore Topics</span>
                  <h2>按主题筛选文章</h2>
                </div>
              </div>
              <div className="bento-topic-pills">
                {visibleTags.map((tag) => (
                  <Link
                    key={tag.slug}
                    href={`/tags/${tag.slug}`}
                    className="bento-topic-pill"
                  >
                    #{tag.name}
                    <span className="bento-topic-count">{tag.count}</span>
                  </Link>
                ))}
                {hiddenTags.length > 0 && (
                  <details className="bento-topics-more">
                    <summary className="bento-topic-pill cursor-pointer list-none">
                      更多主题 +{hiddenTags.length}
                    </summary>
                    <div className="bento-topic-more-list">
                      {hiddenTags.map((tag) => (
                        <Link
                          key={tag.slug}
                          href={`/tags/${tag.slug}`}
                          className="bento-topic-pill"
                        >
                          #{tag.name}
                          <span className="bento-topic-count">{tag.count}</span>
                        </Link>
                      ))}
                    </div>
                  </details>
                )}
              </div>
            </div>
            <div className="bento-stack-strip">
              <span>当前架构</span>
              <code>Next 16 · Supabase · ISR 24h</code>
            </div>
          </article>
        )}
      </section>

      {/* ===== 最新发布 ===== */}
      <section className="bento-writing" id="writing" aria-labelledby="writingTitle">
        <div className="bento-section-head">
          <div>
            <span className="bento-eyebrow">Writing</span>
            <h2 className="bento-section-title" id="writingTitle">
              {page === 1 ? "最新发布" : `第 ${page} 页`}
            </h2>
          </div>
          <span className="bento-count-note">共 {total} 篇</span>
        </div>

        {listPosts.length === 0 ? (
          <div className="py-16 text-center">
            <p className="text-base text-fg-muted">这一页还没有文章</p>
            <p className="mt-2 text-sm text-fg-faint">
              可以从上方搜索或按主题查找
            </p>
          </div>
        ) : (
          <div className="bento-article-list">
            {listPosts.map((post) => (
              <BentoPostRow key={post.id} post={post} />
            ))}
          </div>
        )}

        {totalPages > 1 && (
          <nav className="bento-pagination" aria-label="分页">
            {page > 1 ? (
              <Link
                href={page === 2 ? "/" : `/page/${page - 1}`}
                className="bento-btn-ghost"
              >
                ← 上一页
              </Link>
            ) : (
              <span className="bento-btn-ghost pointer-events-none opacity-45">
                ← 上一页
              </span>
            )}
            <span className="bento-page-info">
              {page} / {totalPages}
            </span>
            {page < totalPages ? (
              <Link href={`/page/${page + 1}`} className="bento-btn-ghost">
                下一页 →
              </Link>
            ) : (
              <span className="bento-btn-ghost pointer-events-none opacity-45">
                下一页 →
              </span>
            )}
            <PageJump
              key={page}
              current={page}
              total={totalPages}
              hrefTemplate="/page/{page}"
              page1Href="/"
            />
          </nav>
        )}
      </section>
    </div>
  );
}
