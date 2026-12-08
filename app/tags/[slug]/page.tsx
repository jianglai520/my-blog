import type { Metadata } from "next";
import { getTags } from "@/lib/posts";
import TagView, { decodeTagSlug } from "../TagView";

/**
 * 标签第 1 页：构建期按标签预渲染，之后 1 天 ISR。
 * 这是爬虫访问最集中的路由（12 小时 900+ 次），静态化后再走 CDN。
 */
export const revalidate = 86400;

type Props = {
  params: Promise<{ slug: string }>;
};

export async function generateStaticParams() {
  const tags = await getTags();
  return tags.map((tag) => ({ slug: tag.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug: rawSlug } = await params;
  return { title: `标签 #${decodeTagSlug(rawSlug)}` };
}

export default async function TagPage({ params }: Props) {
  const { slug } = await params;
  return <TagView slug={slug} page={1} />;
}
