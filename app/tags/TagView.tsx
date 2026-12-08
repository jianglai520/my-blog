import Link from "next/link";
import { notFound } from "next/navigation";
import PostCard from "@/app/components/PostCard";
import PageJump from "@/app/components/PageJump";
import { getPostsByTag } from "@/lib/posts";

const PAGE_SIZE = 10;

/** Next 16 的 path 参数不自动解码，中文 slug 需显式 decodeURIComponent */
export function decodeTagSlug(slug: string): string {
  try {
    return decodeURIComponent(slug);
  } catch {
    return slug;
  }
}

/**
 * 标签页共用渲染：`/tags/[slug]`（第 1 页）与 `/tags/[slug]/page/[n]`（第 n 页）。
 * 把分页从 query 移到 path，页面才能被静态化/ISR，避免爬虫每次访问都触发函数渲染。
 */
export default async function TagView({
  slug,
  page,
}: {
  slug: string;
  page: number;
}) {
  const { tag, posts, total } = await getPostsByTag(decodeTagSlug(slug), page, PAGE_SIZE);
  if (!tag) notFound();

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const base = `/tags/${encodeURIComponent(tag.slug)}`;
  const hrefFor = (n: number) => (n <= 1 ? base : `${base}/page/${n}`);

  return (
    <div className="mx-auto max-w-4xl px-4 py-12">
      <Link
        href="/"
        className="mb-6 inline-block text-sm text-fg-muted transition-colors hover:text-brand-300"
      >
        ← 返回首页
      </Link>
      <h1 className="mb-2 text-3xl font-bold text-fg">
        标签：<span className="text-gradient-brand font-display">#{tag.name}</span>
      </h1>
      <p className="mb-10 text-sm text-fg-faint">共 {total} 篇文章</p>

      {posts.length === 0 ? (
        <p className="rounded-2xl border border-ink-700/60 bg-ink-900/50 py-16 text-center text-fg-muted">
          该标签下还没有文章
        </p>
      ) : (
        <div className="grid auto-rows-fr gap-5 md:grid-cols-2">
          {posts.map((post) => (
            <PostCard key={post.id} post={post} />
          ))}
        </div>
      )}

      {/* 分页：路径式，便于静态化 */}
      {totalPages > 1 && (
        <nav
          className="mt-10 flex flex-wrap items-center justify-center gap-3 text-sm"
          aria-label="分页"
        >
          {page > 1 ? (
            <Link
              href={hrefFor(page - 1)}
              className="rounded-lg border border-ink-600 px-4 py-2 text-fg-muted transition-colors hover:border-brand-500/50 hover:text-fg"
            >
              ← 上一页
            </Link>
          ) : (
            <span className="rounded-lg border border-ink-700/50 px-4 py-2 text-fg-faint opacity-50">
              ← 上一页
            </span>
          )}
          <span className="text-fg-faint">
            {page} / {totalPages}
          </span>
          {page < totalPages ? (
            <Link
              href={hrefFor(page + 1)}
              className="rounded-lg border border-ink-600 px-4 py-2 text-fg-muted transition-colors hover:border-brand-500/50 hover:text-fg"
            >
              下一页 →
            </Link>
          ) : (
            <span className="rounded-lg border border-ink-700/50 px-4 py-2 text-fg-faint opacity-50">
              下一页 →
            </span>
          )}
          <PageJump
            key={page}
            current={page}
            total={totalPages}
            hrefTemplate={`${base}/page/{page}`}
            page1Href={base}
          />
        </nav>
      )}
    </div>
  );
}
