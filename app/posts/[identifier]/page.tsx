import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import CommentForm from "./CommentForm";
import Markdown from "@/app/components/Markdown";
import ViewCounter from "@/app/components/ViewCounter";
import AttachmentEnhancer from "@/app/components/AttachmentEnhancer";
import CodeBlockCopy from "@/app/components/CodeBlockCopy";
import ReadingProgress from "@/app/components/ReadingProgress";
import {
  Toc,
  ImageLightbox,
  AIChatButton,
} from "@/app/components/ArticleClientWidgets";
import ShareButton from "@/app/components/ShareButton";
import Avatar from "@/app/components/Avatar";
import ReplyForm from "@/app/components/ReplyForm";
import { getComments, getPostByIdentifier, getPublishedPostIdentifiers } from "@/lib/posts";
import { getSiteSettings } from "@/lib/site";
import { formatDateTime, postHref, readingMinutes } from "@/lib/format";

const SITE_URL = "https://jianglai520.com";

/**
 * 文章页 ISR：1 天。
 * - 构建时预渲染全部已发布文章，首访直接命中 CDN，不再每次走 Serverless
 * - 新文章按需渲染并缓存；发文/编辑/删除/评论都会 revalidatePath 主动失效
 * - 60 秒会让爬虫每次访问都触发 Markdown + Shiki 全量重渲染，CPU 成本极高
 * - 预渲染失败时返回空数组，不影响构建（退化为按需渲染）
 */
export const revalidate = 86400;

export async function generateStaticParams() {
  try {
    const identifiers = await getPublishedPostIdentifiers();
    return identifiers.map((identifier) => ({ identifier }));
  } catch (error) {
    console.error("预渲染文章失败，回退按需渲染:", error);
    return [];
  }
}

type Props = {
  params: Promise<{ identifier: string }>;
};

/** 从文章生成语义化 URL（有非数字 slug 用 slug，否则回退 id；纯数字 slug 视为无效） */
function postUrl(post: { slug: string | null; id: number }): string {
  return `${SITE_URL}${postHref(post)}`;
}

/** Next 16 的 path 参数不自动解码，中文 slug 需显式 decodeURIComponent */
function decodeIdentifier(id: string): string {
  try {
    return decodeURIComponent(id);
  } catch {
    return id;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { identifier: rawIdentifier } = await params;
  const identifier = decodeIdentifier(rawIdentifier);
  const post = await getPostByIdentifier(identifier);
  if (!post) return { title: "文章未找到" };

  return {
    title: post.title,
    description:
      post.excerpt ||
      post.content?.substring(0, 150) ||
      post.title,
    alternates: { canonical: postUrl(post) },
    openGraph: {
      title: post.title,
      description: post.excerpt || post.title,
      url: postUrl(post),
      type: "article",
      images: [
        {
          // 动态 OG 图：标题走 query（edge 运行时无法查库）
          url: `/og?title=${encodeURIComponent(post.title)}`,
          width: 1200,
          height: 630,
          alt: post.title,
        },
      ],
      publishedTime: post.created_at,
    },
  };
}

export default async function PostPage({ params }: Props) {
  const { identifier: rawIdentifier } = await params;
  const identifier = decodeIdentifier(rawIdentifier);
  const post = await getPostByIdentifier(identifier);

  if (!post) {
    notFound();
  }

  // 兼容旧链接：访问 /posts/<数字id> 时，若文章有非数字 slug，永久重定向到语义化 URL。
  // 纯数字 slug 不做此重定向（slug 形如 "5" 会与 /posts/<id> 冲突引发重定向循环）。
  if (/^\d+$/.test(identifier) && post.slug && !/^\d+$/.test(post.slug)) {
    permanentRedirect(`/posts/${post.slug}`);
  }

  const [comments, settings] = await Promise.all([
    getComments(post.id),
    getSiteSettings(),
  ]);
  const minutes = post.content ? readingMinutes(post.content) : null;

  // 文章级结构化数据（Article）
  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: post.title,
    description: post.excerpt || undefined,
    datePublished: post.created_at,
    author: { "@type": "Person", name: "江来" },
    image: post.cover_image || `${SITE_URL}/og?title=${encodeURIComponent(post.title)}`,
    mainEntityOfPage: { "@type": "WebPage", "@id": postUrl(post) },
    url: postUrl(post),
  };

  return (
    <article className="mx-auto max-w-3xl px-4 py-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(articleJsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <Link
        href="/"
        className="mb-6 inline-flex items-center gap-1 text-sm text-fg-muted transition-colors hover:text-brand-300"
      >
        ← 返回首页
      </Link>

      {/* 封面图（如有） */}
      {post.cover_image ? (
        <div className="relative mb-8 aspect-[2/1] w-full overflow-hidden rounded-2xl border border-ink-700/60">
          <Image
            src={post.cover_image}
            alt={post.title}
            fill
            className="object-cover"
            sizes="(max-width: 768px) 100vw, 48rem"
          />
        </div>
      ) : null}

      <header className="mb-8">
        <h1 className="text-3xl font-bold leading-tight text-fg sm:text-4xl">
          {post.title}
        </h1>
        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-fg-faint">
          <span>发布于 {formatDateTime(post.created_at)}</span>
          {minutes != null && <span>⏱ {minutes} 分钟阅读</span>}
          <ViewCounter postId={post.id} initialCount={post.view_count ?? 0} />
        </div>
        <div className="mt-3">
          <ShareButton title={post.title} />
        </div>
        {post.tags.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {post.tags.map((tag) => (
              <Link
                key={tag.slug}
                href={`/tags/${tag.slug}`}
                className="rounded-full border border-brand-400/30 bg-brand-500/10 px-2.5 py-0.5 text-xs text-brand-300 transition-colors hover:bg-brand-500/20"
              >
                #{tag.name}
              </Link>
            ))}
          </div>
        )}
        {post.excerpt ? (
          <p className="mt-4 border-l-2 border-glow-500/60 pl-4 text-fg-muted">
            {post.excerpt}
          </p>
        ) : null}
      </header>

      {/* 文章目录 TOC（扫描 h2/h3 生成） */}
      <Toc />
      {/* 正文：Markdown 渲染（标题/列表/代码高亮/表格/图片） */}
      <Markdown source={post.content} />
      {/* 附件链接增强：PDF 新窗口预览、Office 文档加在线预览按钮 */}
      <AttachmentEnhancer />
      {/* 代码块复制按钮 */}
      <CodeBlockCopy />
      {/* 阅读进度条（顶部） */}
      <ReadingProgress />

      {/* ===== 评论区 ===== */}
      <section className="mt-14">
        <h2 className="mb-6 flex items-center gap-3 text-2xl font-semibold text-fg">
          <span className="h-5 w-1 rounded bg-gradient-to-b from-glow-400 to-brand-500" />
          评论 ({comments.length})
        </h2>

        {comments.length === 0 ? (
          <p className="rounded-2xl border border-ink-700/60 bg-ink-900/50 py-10 text-center text-fg-muted">
            还没有评论，来写第一条吧～
          </p>
        ) : (
          <div className="space-y-4">
            {comments.map((comment) => (
              <div
                key={comment.id}
                className="rounded-2xl border border-ink-700/60 bg-ink-900/60 p-5"
              >
                <div className="mb-2 flex items-center gap-2">
                  <Avatar
                    name={comment.name}
                    avatarUrl={
                      comment.is_admin ? settings.avatar_url : (comment.avatar_data ?? "")
                    }
                    size={32}
                  />
                  <span className="font-medium text-fg">{comment.name}</span>
                  {comment.is_admin && (
                    <span className="rounded-full bg-brand-500/15 px-1.5 py-0.5 text-[10px] text-brand-300">
                      博主
                    </span>
                  )}
                  <span className="text-xs text-fg-faint">
                    {formatDateTime(comment.created_at)}
                  </span>
                </div>
                <p className="text-fg-muted">{comment.content}</p>

                {/* 博主回复（与游客回复分开；头像不加描边/对号） */}
                {comment.reply && (
                  <div className="mt-4 rounded-xl border-l-2 border-brand-400/50 bg-brand-500/[0.06] px-4 py-3">
                    <div className="mb-2 flex items-center gap-2">
                      <Avatar
                        name={settings.author_name}
                        avatarUrl={settings.avatar_url}
                        size={22}
                      />
                      <span className="text-[11px] tracking-wide text-brand-300">
                        博主回复
                      </span>
                      {comment.replied_at && (
                        <span className="ml-auto font-mono text-[10px] text-fg-faint">
                          {formatDateTime(comment.replied_at)}
                        </span>
                      )}
                    </div>
                    <p className="whitespace-pre-wrap text-sm leading-relaxed text-fg-muted">
                      {comment.reply}
                    </p>
                    <p className="mt-1.5 text-right font-serif text-xs text-fg-faint">
                      — {settings.author_name}
                    </p>
                  </div>
                )}

                {/* 游客回复 */}
                {comment.replies.length > 0 && (
                  <div className="mt-4 space-y-3 border-l-2 border-ink-600/60 pl-4">
                    {comment.replies.map((reply) => (
                      <div key={reply.id} className="flex gap-3">
                        <Avatar
                          name={reply.name}
                          avatarUrl={reply.avatar_data ?? ""}
                          size={26}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-medium text-fg">{reply.name}</span>
                            <span className="text-fg-faint">
                              {formatDateTime(reply.created_at)}
                            </span>
                          </div>
                          <p className="mt-1 whitespace-pre-wrap text-sm text-fg-muted">
                            {reply.content}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <ReplyForm
                  targetType="comment"
                  targetId={comment.id}
                  identifier={identifier}
                />
              </div>
            ))}
          </div>
        )}

        <CommentForm postId={post.id} identifier={identifier} />
      </section>

      <ImageLightbox />
      <AIChatButton identifier={identifier} />
    </article>
  );
}
