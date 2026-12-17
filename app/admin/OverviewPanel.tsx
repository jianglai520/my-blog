"use client";

import {
  ArrowRight,
  Eye,
  FileText,
  Inbox,
  Loader2,
  Mail,
  MessageSquare,
  MessagesSquare,
  PenSquare,
  Pin,
  Sparkles,
} from "lucide-react";
import type { Message } from "@/db/schema";
import { formatBytes, formatDate, formatDateTime } from "@/lib/format";
import type { VisitStats } from "@/lib/visits";
import { btnPrimaryCls, btnSecondaryCls, type AdminComment, type AdminGuestbookMessage, type AdminPost, type AdminTab, type InboxSubTab } from "./shared";
import { EmptyState, StatusBadge } from "./ui";

type PendingInboxItem = {
  id: string;
  kind: InboxSubTab;
  kindLabel: string;
  author: string;
  content: string;
  createdAt: string;
  hint?: string;
};

/**
 * 工作台概览面板：展示全站核心指标、AI 索引/存储健康度、最近文章与待处理互动。
 */
export default function OverviewPanel({
  posts,
  comments,
  guestbookMessages,
  messages,
  pendingCounts,
  storageUsage,
  visitStats,
  totalViews,
  loadingId,
  onNavigate,
  onNewPost,
  onEditPost,
  onOpenInbox,
}: {
  posts: AdminPost[];
  comments: AdminComment[];
  guestbookMessages: AdminGuestbookMessage[];
  messages: Message[];
  pendingCounts: { comments: number; guestbook: number; messages: number };
  storageUsage: { files: number; bytes: number };
  visitStats: VisitStats;
  totalViews: number;
  loadingId: number | null;
  onNavigate: (tab: AdminTab) => void;
  onNewPost: () => void;
  onEditPost: (post: AdminPost) => void;
  onOpenInbox: (subTab: InboxSubTab) => void;
}) {
  const publishedPosts = posts.filter((p) => p.status === "published");
  const draftPosts = posts.filter((p) => p.status === "draft");
  const pinnedCount = posts.filter((p) => p.pinned).length;

  const pendingIndexCount = publishedPosts.filter((p) => p.index_status === "pending").length;
  const failedIndexCount = publishedPosts.filter((p) => p.index_status === "failed").length;

  const unrepliedComments = comments.filter((c) => !c.reply?.trim() && !c.is_admin);
  const unrepliedGuestbook = guestbookMessages.filter(
    (g) => !g.reply?.trim() && !g.is_admin,
  );
  // 总数用服务端计数（样本数组最多各 6 条，不能拿来算总数）；私信无已读状态，不计入待处理
  const pendingInboxTotal = pendingCounts.comments + pendingCounts.guestbook;

  const postTitleById = new Map(posts.map((p) => [p.id, p.title]));

  // 合并待回复评论、待回复留言与最新私信，按时间倒序取前 6 条
  const pendingQueue: PendingInboxItem[] = [
    ...unrepliedComments.map((c) => ({
      id: `c-${c.id}`,
      kind: "comments" as const,
      kindLabel: "评论待回",
      author: c.name,
      content: c.content,
      createdAt: c.created_at,
      hint: postTitleById.get(c.post_id) ?? "文章已删除",
    })),
    ...unrepliedGuestbook.map((g) => ({
      id: `g-${g.id}`,
      kind: "guestbook" as const,
      kindLabel: "留言待回",
      author: g.name,
      content: g.content,
      createdAt: g.created_at,
    })),
    ...messages.slice(0, 6).map((m) => ({
      id: `m-${m.id}`,
      kind: "messages" as const,
      kindLabel: "站内私信",
      author: m.name,
      content: m.content,
      createdAt: m.created_at,
      hint: m.contact || undefined,
    })),
  ]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 6);

  const recentPosts = posts.slice(0, 5);

  return (
    <div className="space-y-6">
      {/* 页面头部：不再套一层卡片 */}
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="admin-text-accent inline-flex items-center gap-2 text-xs font-medium tracking-wide">
            <Sparkles size={14} />
            工作台概览
          </p>
          <h2 className="mt-1 text-base font-bold text-fg">内容生产与站点运营一览</h2>
          <p className="mt-1 text-sm text-fg-muted">
            当前共 {publishedPosts.length} 篇已发布文章、{draftPosts.length} 篇草稿
            {pendingInboxTotal > 0
              ? `，有 ${pendingInboxTotal} 条互动待处理。`
              : "，互动收件箱已清空。"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={onNewPost} className={btnPrimaryCls}>
            <PenSquare size={14} />
            写新文章
          </button>
          <button
            type="button"
            onClick={() => onOpenInbox("comments")}
            className={btnSecondaryCls}
          >
            <Inbox size={14} />
            处理收件箱
          </button>
        </div>
      </header>

      {/* 3 个核心指标 */}
      <div className="grid gap-4 sm:grid-cols-3">
        <button
          type="button"
          onClick={() => onNavigate("posts")}
          className="admin-panel group rounded-2xl p-5 text-left transition-colors hover:border-brand-400/50"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-fg-muted">文章总量</span>
            <span className="admin-badge-accent flex h-8 w-8 items-center justify-center rounded-lg">
              <FileText size={16} />
            </span>
          </div>
          <p className="mt-3 font-mono text-2xl font-bold tabular-nums text-fg">
            {posts.length}
          </p>
          <p className="mt-2 text-xs text-fg-faint">
            {publishedPosts.length} 发布 · {draftPosts.length} 草稿 · {pinnedCount} 置顶
          </p>
          <p className="mt-1 text-xs text-fg-faint">
            {pendingIndexCount > 0 ? `${pendingIndexCount} 篇待索引` : "AI 索引已同步"}
            {failedIndexCount > 0 ? ` · ${failedIndexCount} 失败` : ""} · 存储{" "}
            {formatBytes(storageUsage.bytes)}
          </p>
        </button>

        <div className="admin-panel rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-fg-muted">阅读与访客</span>
            <span className="admin-badge-ok flex h-8 w-8 items-center justify-center rounded-lg">
              <Eye size={16} />
            </span>
          </div>
          <p className="mt-3 font-mono text-2xl font-bold tabular-nums text-fg">
            {totalViews.toLocaleString("zh-CN")}
          </p>
          <p className="mt-2 font-mono text-xs tabular-nums text-fg-faint">
            累计 UV {visitStats.totalUv} · 今日 {visitStats.todayUv}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onOpenInbox("comments")}
          className="admin-panel group rounded-2xl p-5 text-left transition-colors hover:border-brand-400/50"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-fg-muted">待处理互动</span>
            <span
              className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                pendingInboxTotal > 0 ? "admin-badge-warn" : "admin-badge-ok"
              }`}
            >
              <Inbox size={16} />
            </span>
          </div>
          <p className="mt-3 font-mono text-2xl font-bold tabular-nums text-fg">
            {pendingInboxTotal}
          </p>
          <p className="mt-2 text-xs text-fg-faint">
            评论 {pendingCounts.comments} 待回 · 留言 {pendingCounts.guestbook} 待回 · 私信{" "}
            {pendingCounts.messages}
          </p>
        </button>
      </div>

      {/* 一个面板承载两个列表：最近文章 + 待处理互动 */}
      <section className="admin-panel rounded-2xl p-5 sm:p-6">
        <div className="grid gap-6 lg:grid-cols-2 lg:gap-8">
          {/* 最近文章 */}
          <div className="min-w-0">
            <div className="mb-3 flex items-end justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-fg">最近文章</h3>
                <p className="mt-1 text-xs text-fg-faint">点击直接进入编辑</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate("posts")}
                className="admin-text-accent inline-flex shrink-0 items-center gap-1 text-xs font-medium hover:underline"
              >
                全部文章 <ArrowRight size={14} />
              </button>
            </div>

            {recentPosts.length === 0 ? (
              <EmptyState
                icon={<FileText size={18} />}
                title="还没有文章"
                description="写下第一篇技术笔记或生活随想吧"
                action={
                  <button type="button" onClick={onNewPost} className={btnPrimaryCls}>
                    <PenSquare size={14} /> 写新文章
                  </button>
                }
              />
            ) : (
              <ul className="divide-y divide-ink-700/40">
                {recentPosts.map((post) => {
                  const isEditingLoading = loadingId === post.id;
                  return (
                    <li
                      key={post.id}
                      className="-mx-2 flex items-center justify-between gap-3 rounded-lg px-2 py-3 transition-colors hover:bg-ink-800/40"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-sm font-medium text-fg">
                            {post.title}
                          </span>
                          {post.status === "draft" ? (
                            <StatusBadge tone="warn">草稿</StatusBadge>
                          ) : (
                            <StatusBadge tone="ok">已发布</StatusBadge>
                          )}
                          {post.pinned && (
                            <StatusBadge tone="accent">
                              <Pin size={14} className="rotate-45" /> 置顶
                            </StatusBadge>
                          )}
                        </div>
                        <p className="mt-1 font-mono text-xs text-fg-faint">
                          {formatDate(post.created_at)} · {post.word_count} 字 ·{" "}
                          {post.view_count} 阅读
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={isEditingLoading}
                        onClick={() => onEditPost(post)}
                        className="shrink-0 rounded-lg border border-ink-600/80 px-3 py-1.5 text-xs font-medium text-fg-muted transition-colors hover:border-brand-400/50 hover:text-fg disabled:opacity-50"
                      >
                        {isEditingLoading ? (
                          <Loader2 size={14} className="animate-spin" />
                        ) : (
                          "编辑"
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* 待处理互动 */}
          <div className="min-w-0 lg:border-l lg:border-ink-700/40 lg:pl-8">
            <div className="mb-3 flex items-end justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-fg">待处理互动</h3>
                <p className="mt-1 text-xs text-fg-faint">未回复的评论、留言与站内私信</p>
              </div>
              <button
                type="button"
                onClick={() => onOpenInbox("comments")}
                className="admin-text-accent inline-flex shrink-0 items-center gap-1 text-xs font-medium hover:underline"
              >
                进入收件箱 <ArrowRight size={14} />
              </button>
            </div>

            {pendingQueue.length === 0 ? (
              <EmptyState
                icon={<Inbox size={18} />}
                title="暂时没有待回复的互动"
                description="所有访客评论和留言都已经回复完毕"
              />
            ) : (
              <ul className="divide-y divide-ink-700/40">
                {pendingQueue.map((item) => {
                  const KindIcon =
                    item.kind === "comments"
                      ? MessageSquare
                      : item.kind === "guestbook"
                        ? MessagesSquare
                        : Mail;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => onOpenInbox(item.kind)}
                        className="-mx-2 flex w-full items-start justify-between gap-3 rounded-lg px-2 py-3 text-left transition-colors hover:bg-ink-800/40"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <StatusBadge
                              tone={item.kind === "messages" ? "accent" : "warn"}
                            >
                              <KindIcon size={14} />
                              {item.kindLabel}
                            </StatusBadge>
                            <span className="text-xs font-medium text-fg">
                              {item.author}
                            </span>
                            {item.hint && (
                              <span className="truncate text-xs text-fg-faint">
                                · {item.hint}
                              </span>
                            )}
                          </div>
                          <p className="mt-1 line-clamp-1 text-xs text-fg-muted">
                            {item.content}
                          </p>
                        </div>
                        <span className="shrink-0 font-mono text-xs text-fg-faint">
                          {formatDateTime(item.createdAt).split(" ")[0]}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
