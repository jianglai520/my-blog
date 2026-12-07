import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Clock, Eye, Pin } from "lucide-react";
import HomeSearch from "@/app/components/HomeSearch";
import PostListItem from "@/app/components/PostListItem";
import PageJump from "@/app/components/PageJump";
import { getPublishedPosts, getSiteStats, getTags } from "@/lib/posts";
import { getVisitStats } from "@/lib/visits";
import { formatDate, postHref, readingMinutes, stripMarkdown } from "@/lib/format";

const PAGE_SIZE = 10;

/** 首页内容（`/` 与 `/page/N` 共用），保持静态 ISR 与路径分页。 */
export default async function HomeContent({ page }: { page: number }) {
  const [{ posts, total }, tags, stats, visits] = await Promise.all([
    getPublishedPosts(page, PAGE_SIZE),
    getTags(),
    getSiteStats(),
    getVisitStats(),
  ]);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const featured = page === 1 ? posts[0] : undefined;
  const listPosts = featured ? posts.slice(1) : posts;
  const featuredExcerpt = featured
    ? featured.excerpt || (featured.content ? stripMarkdown(featured.content).slice(0, 180) : "")
    : "";
  const featuredMinutes = featured
    ? featured.reading_minutes ?? (featured.content ? readingMinutes(featured.content) : null)
    : null;

  return (
    <section className="mx-auto max-w-4xl px-4 pb-16 pt-8 sm:pt-10">
      <h1 className="sr-only">jianglai520 博客</h1>
      <HomeSearch />
      <div className="mt-4 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-fg-muted">
        <span><strong className="mr-1 text-base text-fg">{stats.postCount}</strong>篇文章</span>
        <span><strong className="mr-1 text-base text-fg">{stats.commentCount}</strong>条评论</span>
        <span><strong className="mr-1 text-base text-fg">{stats.totalViews >= 1000 ? `${(stats.totalViews / 1000).toFixed(1)}k` : stats.totalViews}</strong>次浏览</span>
        <span><strong className="mr-1 text-base text-fg">{visits.totalUv >= 1000 ? `${(visits.totalUv / 1000).toFixed(1)}k` : visits.totalUv}</strong>位访客</span>
      </div>

      {featured && (
        <article className="glass group relative mt-6 overflow-hidden rounded-2xl">
          <div className="grid sm:grid-cols-2">
            <div className="relative aspect-[2/1] overflow-hidden sm:aspect-auto sm:min-h-64">
              {featured.cover_image ? (
                <Image
                  src={featured.cover_image}
                  alt={featured.title}
                  fill
                  sizes="(max-width: 640px) 100vw, 448px"
                  priority
                  className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                />
              ) : (
                <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-brand-500 to-glow-500 font-display text-6xl text-white">
                  {featured.title.charAt(0)}
                </div>
              )}
            </div>
            <div className="flex flex-col justify-center p-6 sm:p-7">
              <div className="flex items-center gap-2 text-xs font-semibold tracking-widest text-brand-700">
                {featured.pinned && <Pin size={13} className="rotate-45" aria-hidden="true" />}
                FEATURED · {featured.pinned ? "置顶文章" : "最新精选"}
              </div>
              <h2 className="mt-3 text-2xl font-bold leading-snug text-fg transition-colors group-hover:text-brand-600">
                <Link href={postHref(featured)} className="after:absolute after:inset-0">
                  {featured.title}
                </Link>
              </h2>
              <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-fg-muted">
                {featuredExcerpt}
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-fg-faint">
                <span>{formatDate(featured.created_at)}</span>
                {featuredMinutes != null && (
                  <span className="inline-flex items-center gap-1">
                    <Clock size={13} aria-hidden="true" /> {featuredMinutes} 分钟
                  </span>
                )}
                {featured.view_count != null && featured.view_count > 0 && (
                  <span className="inline-flex items-center gap-1" aria-label="阅读数">
                    <Eye size={13} aria-hidden="true" /> {featured.view_count}
                  </span>
                )}
              </div>
              <span className="mt-5 inline-flex w-fit items-center gap-2 rounded-lg bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors group-hover:bg-brand-600">
                开始阅读 <ArrowRight size={15} aria-hidden="true" />
              </span>
            </div>
          </div>
        </article>
      )}

      {tags.length > 0 && (
        <section className="mt-8" aria-labelledby="topics-heading">
          <div className="mb-4 flex items-center justify-between">
            <h2 id="topics-heading" className="page-heading flex items-center gap-3 font-display text-xl font-semibold text-fg">
              <span className="h-5 w-1 rounded bg-gradient-to-b from-glow-400 to-brand-500" />
              按主题探索
            </h2>
            {tags.length > 6 && <span className="text-xs text-fg-faint">共 {tags.length} 个主题</span>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {tags.slice(0, 6).map((tag) => (
              <Link
                key={tag.slug}
                href={`/tags/${tag.slug}`}
                className="rounded-full border border-ink-600 bg-ink-800/40 px-3 py-1.5 text-xs text-fg-muted transition-colors hover:border-brand-500/50 hover:bg-brand-500/10 hover:text-brand-600"
              >
                #{tag.name}<span className="ml-1 text-fg-faint">{tag.count}</span>
              </Link>
            ))}
            {tags.length > 6 && (
              <details className="group relative">
                <summary className="cursor-pointer list-none rounded-full border border-dashed border-ink-600 px-3 py-1.5 text-xs text-fg-muted transition-colors hover:border-brand-500/50 hover:text-brand-600">
                  全部标签 +
                </summary>
                <div className="absolute left-0 z-20 mt-2 flex w-64 flex-wrap gap-2 rounded-xl border border-ink-600 bg-ink-900 p-3 shadow-xl">
                  {tags.slice(6).map((tag) => (
                    <Link
                      key={tag.slug}
                      href={`/tags/${tag.slug}`}
                      className="rounded-full border border-ink-600 px-2.5 py-1 text-xs text-fg-muted hover:border-brand-500/50 hover:text-brand-600"
                    >
                      #{tag.name} {tag.count}
                    </Link>
                  ))}
                </div>
              </details>
            )}
          </div>
        </section>
      )}

      <section className="mt-9" aria-labelledby="latest-heading">
        <div className="mb-5 flex items-center justify-between">
          <h2 id="latest-heading" className="page-heading flex items-center gap-3 font-display text-xl font-semibold text-fg">
            <span className="h-5 w-1 rounded bg-gradient-to-b from-glow-400 to-brand-500" />
            {page === 1 ? "最新发布" : `第 ${page} 页`}
          </h2>
          <span className="text-xs text-fg-faint">共 {total} 篇</span>
        </div>

        {listPosts.length === 0 ? (
          <div className="rounded-2xl border border-ink-700/60 bg-ink-900/50 py-16 text-center">
            <p className="text-lg text-fg-muted">这一页没有其他文章</p>
            <p className="mt-2 text-sm text-fg-faint">可以从上方搜索或按主题查找</p>
          </div>
        ) : (
          <div className="grid min-w-0 grid-cols-1 gap-3">
            {listPosts.map((post) => <PostListItem key={post.id} post={post} />)}
          </div>
        )}
      </section>

      {totalPages > 1 && (
        <nav className="mt-10 flex flex-wrap items-center justify-center gap-3 text-sm" aria-label="分页">
          {page > 1 ? (
            <Link href={page === 2 ? "/" : `/page/${page - 1}`} className="rounded-lg border border-ink-600 px-4 py-2 text-fg-muted transition-colors hover:border-brand-500/50 hover:text-fg">
              ← 上一页
            </Link>
          ) : (
            <span className="rounded-lg border border-ink-700/50 px-4 py-2 text-fg-faint">← 上一页</span>
          )}
          <span className="text-fg-faint">{page} / {totalPages}</span>
          {page < totalPages ? (
            <Link href={`/page/${page + 1}`} className="rounded-lg border border-ink-600 px-4 py-2 text-fg-muted transition-colors hover:border-brand-500/50 hover:text-fg">
              下一页 →
            </Link>
          ) : (
            <span className="rounded-lg border border-ink-700/50 px-4 py-2 text-fg-faint">下一页 →</span>
          )}
          <PageJump key={page} current={page} total={totalPages} hrefTemplate="/page/{page}" page1Href="/" />
        </nav>
      )}
    </section>
  );
}
