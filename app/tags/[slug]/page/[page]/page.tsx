import type { Metadata } from "next";
import { getTags } from "@/lib/posts";
import TagView, { decodeTagSlug } from "../../../TagView";

const PAGE_SIZE = 10;

/** 标签第 n 页：构建期预渲染已有分页，之后 1 天 ISR。 */
export const revalidate = 86400;

type Props = {
  params: Promise<{ slug: string; page: string }>;
};

export async function generateStaticParams() {
  const tags = await getTags();
  const params: { slug: string; page: string }[] = [];

  for (const tag of tags) {
    const totalPages = Math.max(1, Math.ceil(tag.count / PAGE_SIZE));
    for (let page = 2; page <= totalPages; page++) {
      params.push({ slug: tag.slug, page: String(page) });
    }
  }

  return params;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, page } = await params;
  return { title: `标签 #${decodeTagSlug(slug)} · 第 ${page} 页` };
}

export default async function TagPageN({ params }: Props) {
  const { slug, page } = await params;
  const n = Number(page);
  return <TagView slug={slug} page={Number.isInteger(n) && n > 1 ? n : 1} />;
}
