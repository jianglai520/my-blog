"use client";

import {
  ArrowRight,
  Database,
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
import { btnPrimaryCls, btnSecondaryCls, type AdminComment, type AdminGuestbookMessage, type AdminPost, type AdminTab, type InboxSubTab, type ShowcaseSubTab } from "./shared";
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
  onOpenShowcase,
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
  onOpenShowcase: (subTab: ShowcaseSubTab) => void;
}) {
  const publishedPosts = posts.filter((p) => p.status === "published");
  const draftPosts = posts.filter((p) => p.status === "draft");
  const pinnedCount = posts.filter((p) => p.pinned).length;

  const indexedCount = publishedPosts.filter((p) => p.index_status === "done").length;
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
  const storageLimitBytes = 1024 * 1024 * 1024; // 1 GB Supabase 免费桶参考容量
  const storagePct = Math.min(100, Math.round((storageUsage.bytes / storageLimitBytes) * 100));

  return (
    <div className="space-y-6">
      {/* 欢迎条与快捷动作 */}
      <div className="admin-panel flex flex-col justify-between gap-4 rounded-2xl p-6 sm:flex-row sm:items-center">
        <div>
          <p className="admin-text-accent inline-flex items-center gap-1.5 text-xs font-medium tracking-wide">
            <Sparkles size={13} />
            工作台概览
          </p>
          <h2 className="mt-1 text-xl font-bold text-fg">
            内容生产与站点运营一览
          </h2>
          <p className="mt-1 text-sm text-fg-muted">
            当前共 {publishedPosts.length} 篇已发布文章、{draftPosts.length} 篇草稿
            {pendingInboxTotal > 0
              ? `，有 ${pendingInboxTotal} 条互动待处理。`
              : "，互动收件箱已清空。"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onNewPost}
            className={btnPrimaryCls}
          >
            <PenSquare size={15} />
            写新文章
          </button>
          <button
            type="button"
            onClick={() => onOpenInbox("comments")}
            className={btnSecondaryCls}
          >
            <Inbox size={15} />
            处理收件箱
          </button>
        </div>
      </div>

      {/* 4 个核心指标卡 */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigate("posts")}
          className="admin-panel group rounded-2xl p-5 text-left transition-all hover:border-brand-400/50"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-fg-muted">文章总量</span>
            <span className="admin-badge-accent flex h-8 w-8 items-center justify-center rounded-lg">
              <FileText size={15} />
            </span>
          </div>
          <p className="mt-3 font-mono text-2xl font-bold tabular-nums text-fg">
            {posts.length}
          </p>
          <p className="mt-1.5 text-xs text-fg-faint">
            {publishedPosts.length} 发布 · {draftPosts.length} 草稿 · {pinnedCount} 置顶
          </p>
        </button>

        <div className="admin-panel rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-fg-muted">阅读与访客</span>
            <span className="admin-badge-ok flex h-8 w-8 items-center justify-center rounded-lg">
              <Eye size={15} />
            </span>
          </div>
          <p className="mt-3 font-mono text-2xl font-bold tabular-nums text-fg">
            {totalViews.toLocaleString("zh-CN")}
          </p>
          <p className="mt-1.5 font-mono text-xs tabular-nums text-fg-faint">
            累计 UV {visitStats.totalUv} · 今日 {visitStats.todayUv}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onOpenInbox("comments")}
          className="admin-panel group rounded-2xl p-5 text-left transition-all hover:border-brand-400/50"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-fg-muted">待处理互动</span>
            <span
              className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                pendingInboxTotal > 0 ? "admin-badge-warn" : "admin-badge-ok"
              }`}
            >
              <Inbox size={15} />
            </span>
          </div>
          <p className="mt-3 font-mono text-2xl font-bold tabular-nums text-fg">
            {pendingInboxTotal}
          </p>
          <p className="mt-1.5 text-xs text-fg-faint">
            评论 {pendingCounts.comments} 待回 · 留言 {pendingCounts.guestbook} 待回 · 私信{" "}
            {pendingCounts.messages}
          </p>
        </button>

        <div className="admin-panel rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-fg-muted">AI 索引与存储</span>
            <span className="admin-badge-accent flex h-8 w-8 items-center justify-center rounded-lg">
              <Database size={15} />
            </span>
          </div>
          <p className="mt-3 font-mono text-2xl font-bold tabular-nums text-fg">
            {indexedCount}
            <span className="text-sm font-normal text-fg-faint">
              /{publishedPosts.length}
            </span>
          </p>
          <div className="mt-2">
            <div className="flex items-center justify-between text-[11px] text-fg-faint">
              <span>
                {pendingIndexCount > 0 ? `${pendingIndexCount} 待索引` : "索引已同步"}
                {failedIndexCount > 0 ? ` · ${failedIndexCount} 失败` : ""}
              </span>
              <span className="font-mono tabular-nums">
                {formatBytes(storageUsage.bytes)}
              </span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-ink-700/70">
              <div
                className="h-full rounded-full bg-gradient-to-r from-brand-500 to-glow-400"
                style={{ width: `${Math.max(storageUsage.bytes > 0 ? 4 : 0, storagePct)}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* 下半区双栏：最近文章 + 待处理互动 */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="admin-panel rounded-2xl p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-fg">最近文章与草稿</h3>
              <p className="text-xs text-fg-faint">点击直接进入专注编辑</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("posts")}
              className="admin-text-accent inline-flex items-center gap-1 text-xs font-medium hover:underline"
            >
              全部文章 <ArrowRight size={13} />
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
            <ul className="space-y-2.5">
              {recentPosts.map((post) => {
                const isEditingLoading = loadingId === post.id;
                return (
                  <li
                    key={post.id}
                    className="admin-card flex items-center justify-between gap-3 rounded-xl px-3.5 py-3 transition-colors hover:border-brand-500/40"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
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
                            <Pin size={10} className="rotate-45" /> 置顶
                          </StatusBadge>
                        )}
                      </div>
                      <p className="mt-1 font-mono text-[11px] text-fg-faint">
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
                        <Loader2 size={13} className="animate-spin" />
                      ) : (
                        "编辑"
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="admin-panel rounded-2xl p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-fg">待处理互动</h3>
              <p className="text-xs text-fg-faint">未回复的评论、留言与站内私信</p>
            </div>
            <button
              type="button"
              onClick={() => onOpenInbox("comments")}
              className="admin-text-accent inline-flex items-center gap-1 text-xs font-medium hover:underline"
            >
              进入收件箱 <ArrowRight size={13} />
            </button>
          </div>

          {pendingQueue.length === 0 ? (
            <EmptyState
              icon={<Inbox size={18} />}
              title="暂时没有待回复的互动"
              description="所有访客评论和留言都已经回复完毕"
            />
          ) : (
            <ul className="space-y-2.5">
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
                      className="admin-card flex w-full items-start justify-between gap-3 rounded-xl px-3.5 py-3 text-left transition-colors hover:border-brand-500/40"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge
                            tone={item.kind === "messages" ? "accent" : "warn"}
                          >
                            <KindIcon size={10} />
                            {item.kindLabel}
                          </StatusBadge>
                          <span className="text-xs font-medium text-fg">
                            {item.author}
                          </span>
                          {item.hint && (
                            <span className="truncate text-[11px] text-fg-faint">
                              · {item.hint}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 line-clamp-1 text-xs text-fg-muted">
                          {item.content}
                        </p>
                      </div>
                      <span className="shrink-0 font-mono text-[10px] text-fg-faint">
                        {formatDateTime(item.createdAt).split(" ")[0]}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* 底部展示与设置快捷入口 */}
      <div className="grid gap-3 sm:grid-cols-3">
        <button
          type="button"
          onClick={() => onOpenShowcase("projects")}
          className="admin-card flex items-center justify-between rounded-xl px-4 py-3 text-left text-sm transition-colors hover:border-brand-500/40"
        >
          <div>
            <p className="font-medium text-fg">项目管理</p>
            <p className="text-xs text-fg-faint">维护 /projects 展示卡片与封面裁剪</p>
          </div>
          <ArrowRight size={15} className="text-fg-faint" />
        </button>
        <button
          type="button"
          onClick={() => onOpenShowcase("skills")}
          className="admin-card flex items-center justify-between rounded-xl px-4 py-3 text-left text-sm transition-colors hover:border-brand-500/40"
        >
          <div>
            <p className="font-medium text-fg">技能图谱</p>
            <p className="text-xs text-fg-faint">分组排序、核心技能标记与实时预览</p>
          </div>
          <ArrowRight size={15} className="text-fg-faint" />
        </button>
        <button
          type="button"
          onClick={() => onNavigate("settings")}
          className="admin-card flex items-center justify-between rounded-xl px-4 py-3 text-left text-sm transition-colors hover:border-brand-500/40"
        >
          <div>
            <p className="font-medium text-fg">站点与简历</p>
            <p className="text-xs text-fg-faint">博主信息、头像与 /resume 在线简历</p>
          </div>
          <ArrowRight size={15} className="text-fg-faint" />
        </button>
      </div>
    </div>
  );
}
