import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Clock, Eye, Pin } from "lucide-react";
import { formatDate, postHref, readingMinutes, stripMarkdown } from "@/lib/format";
import type { PostWithTags } from "@/lib/posts";

export default function PostListItem({ post }: { post: PostWithTags }) {
  const postUrl = postHref(post);
  const excerpt = post.excerpt || (post.content ? stripMarkdown(post.content).slice(0, 120) : "");
  const minutes = post.reading_minutes ?? (post.content ? readingMinutes(post.content) : null);

  return (
    <article className="glass group relative min-w-0 rounded-xl transition-all duration-200 hover:translate-x-1 hover:border-brand-400/50">
      <div className="flex items-center gap-3 p-3 sm:gap-5 sm:p-4">
        {post.cover_image && (
          <div className="relative aspect-[16/10] w-20 shrink-0 overflow-hidden rounded-lg sm:w-28">
            <Image
              src={post.cover_image}
              alt=""
              fill
              sizes="(max-width: 640px) 80px, 112px"
              className="object-cover transition-transform duration-300 group-hover:scale-105"
            />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="mb-1.5 flex items-center gap-2 text-xs text-fg-faint">
            {post.pinned && <Pin size={12} className="rotate-45 text-brand-400" aria-label="置顶" />}
            <span>{formatDate(post.created_at)}</span>
            {minutes != null && (
              <span className="inline-flex items-center gap-1">
                <Clock size={12} aria-hidden="true" /> {minutes} 分钟
              </span>
            )}
            {post.view_count != null && post.view_count > 0 && (
              <span className="hidden items-center gap-1 sm:inline-flex" aria-label="阅读数">
                <Eye size={12} aria-hidden="true" /> {post.view_count}
              </span>
            )}
          </div>
          <h3 className="truncate text-base font-semibold text-fg transition-colors group-hover:text-brand-600 sm:text-lg">
            <Link href={postUrl} className="after:absolute after:inset-0">
              {post.title}
            </Link>
          </h3>
          <p className="mt-1 truncate text-xs text-fg-muted sm:text-sm">{excerpt || "\u00a0"}</p>
        </div>
        <ArrowRight
          className="mr-1 shrink-0 text-brand-500 transition-transform group-hover:translate-x-1"
          size={18}
          aria-hidden="true"
        />
      </div>
    </article>
  );
}
