import { notFound, permanentRedirect } from "next/navigation";
import HomeContent from "@/app/HomeContent";
import { getPublishedPosts } from "@/lib/posts";

// 分页页同样是 ISR；写操作会主动失效 `/` 与 `/page/[page]`，深层分页不再长期滞后。
export const revalidate = 86400;

/**
 * 构建期预渲染已有分页，避免爬虫访问 `/page/N` 时每次触发服务端渲染。
 * 新增文章导致的新分页仍可按需生成（dynamicParams 默认 true）。
 */
export async function generateStaticParams() {
  const { total } = await getPublishedPosts(1, 10);
  const totalPages = Math.max(1, Math.ceil(total / 10));
  return Array.from({ length: Math.max(0, totalPages - 1) }, (_, i) => ({
    page: String(i + 2),
  }));
}

/**
 * 首页分页：/page/2、/page/3…
 * 把分页从 `/?page=N` 移到路径上，首页 `/` 才能保持静态 ISR。
 */
export default async function HomePage({
  params,
}: {
  params: Promise<{ page: string }>;
}) {
  const { page: raw } = await params;
  const page = Number(raw);

  if (!Number.isInteger(page) || page < 1) notFound();
  if (page === 1) permanentRedirect("/");

  return <HomeContent page={page} />;
}
