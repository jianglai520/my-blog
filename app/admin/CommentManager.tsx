"use client";

import { useEffect, useRef, useState, useTransition, useActionState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckSquare,
  Edit3,
  ExternalLink,
  Loader2,
  MessageSquare,
  Reply as ReplyIcon,
  Search,
  Send,
  Trash2,
  X,
} from "lucide-react";
import {
  deleteComment,
  batchDeleteComments,
  replyComment,
  type CommentReplyState,
} from "@/app/actions/comments";
import { setInboxHandled } from "@/app/actions/admin";
import { formatDateTime, postHref } from "@/lib/format";
import type { Comment } from "@/lib/posts";
import {
  btnPrimaryCls,
  btnSecondarySmCls,
  cleanActionMessage,
  compactInputCls,
  type AdminComment,
  type AdminPost,
} from "./shared";
import {
  ConfirmDeleteButton,
  ConfirmDialog,
  HandledToggleButton,
  EmptyState,
  StatusBadge,
  useAdminToast,
} from "./ui";
import VisitorReplyList from "./VisitorReplyList";

const initialReplyState: CommentReplyState = { message: "", success: false };

type ReplyFilter = "all" | "pending" | "replied";

/** 单条评论的博主回复：默认收起，编辑时展开 */
function CommentReplyForm({ comment }: { comment: Comment }) {
  const toast = useAdminToast();
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [state, action, pending] = useActionState<CommentReplyState, FormData>(
    replyComment,
    initialReplyState,
  );
  const lastHandled = useRef<CommentReplyState | null>(null);

  useEffect(() => {
    if (!state.message || state === lastHandled.current) return;
    lastHandled.current = state;
    if (state.success) {
      toast.push(cleanActionMessage(state.message), "success");
      queueMicrotask(() => setEditing(false));
      router.refresh();
    } else {
      toast.push(cleanActionMessage(state.message), "error");
    }
  }, [state, toast, router]);

  if (!editing) {
    return (
      <div className="mt-3">
        {comment.reply ? (
          <div className="rounded-xl border border-brand-400/20 bg-brand-500/[0.06] px-4 py-3">
            <div className="mb-1 flex items-center justify-between gap-3">
              <span className="admin-text-accent text-xs font-medium tracking-wide">
                博主回复
              </span>
              <div className="flex items-center gap-3">
                {comment.replied_at && (
                  <span className="font-mono text-xs text-fg-faint">
                    {formatDateTime(comment.replied_at)}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  aria-expanded={editing}
                  className="inline-flex items-center gap-1 text-xs text-fg-faint transition-colors hover:text-fg"
                >
                  <Edit3 size={14} /> 编辑
                </button>
              </div>
            </div>
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-fg-muted">
              {comment.reply}
            </p>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setEditing(true)}
            aria-expanded={editing}
            className="admin-text-accent inline-flex items-center gap-2 text-xs font-medium transition-opacity hover:opacity-80"
          >
            <ReplyIcon size={14} /> 回复这条评论
          </button>
        )}
      </div>
    );
  }

  return (
    <form
      action={action}
      className="admin-card mt-3 rounded-xl p-3.5"
    >
      <input type="hidden" name="commentId" value={comment.id} />
      <label
        htmlFor={`reply-${comment.id}`}
        className="mb-2 block text-xs text-fg-faint"
      >
        博主回复
        {comment.reply && comment.replied_at
          ? ` · 上次回复 ${formatDateTime(comment.replied_at)}`
          : ""}
      </label>
      <textarea
        id={`reply-${comment.id}`}
        name="reply"
        defaultValue={comment.reply ?? ""}
        rows={3}
        maxLength={1000}
        autoFocus
        placeholder="写一条回复…"
        className={`${compactInputCls} resize-y leading-relaxed`}
      />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className={`${btnPrimaryCls} px-3.5 py-1.5 text-xs`}
        >
          {pending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
          {pending ? "保存中…" : comment.reply ? "更新回复" : "发送回复"}
        </button>
        <button
          type="button"
          onClick={() => setEditing(false)}
          className="text-xs text-fg-faint transition-colors hover:text-fg"
        >
          取消
        </button>
        {comment.reply && (
          <span className="text-xs text-fg-faint">
            清空内容后保存可删除回复
          </span>
        )}
      </div>
    </form>
  );
}

/**
 * 评论管理列表：搜索 + 回复状态筛选 + 勾选批量删除 + 弹窗确认。
 */
export default function CommentManager({
  comments,
  posts,
}: {
  comments: AdminComment[];
  posts: AdminPost[];
}) {
  const router = useRouter();
  const toast = useAdminToast();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ReplyFilter>("all");
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [selectMode, setSelectMode] = useState(false);
  const [batchConfirmOpen, setBatchConfirmOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  const postById = new Map(posts.map((p) => [p.id, p]));

  if (comments.length === 0) {
    return (
      <EmptyState
        icon={<MessageSquare size={18} />}
        title="还没有评论～"
        description="文章下产生读者评论后，会集中显示在这里"
      />
    );
  }

  const normalizedQuery = query.trim().toLowerCase();
  const isPendingComment = (c: AdminComment) =>
    !c.reply?.trim() && !c.is_admin && !c.handled_at;

  const filtered = comments.filter((comment) => {
    if (filter === "pending" && !isPendingComment(comment)) return false;
    if (filter === "replied" && isPendingComment(comment)) return false;
    if (!normalizedQuery) return true;
    const postTitle = postById.get(comment.post_id)?.title ?? "";
    return (
      comment.name.toLowerCase().includes(normalizedQuery) ||
      comment.content.toLowerCase().includes(normalizedQuery) ||
      postTitle.toLowerCase().includes(normalizedQuery)
    );
  });

  const allSelected =
    filtered.length > 0 && filtered.every((c) => selected.has(c.id));

  function exitSelectMode() {
    setSelectMode(false);
    setSelected(new Set());
  }

  function toggle(id: number) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    if (allSelected) {
      setSelected((prev) => {
        const next = new Set(prev);
        for (const c of filtered) next.delete(c.id);
        return next;
      });
    } else {
      setSelected((prev) => {
        const next = new Set(prev);
        for (const c of filtered) next.add(c.id);
        return next;
      });
    }
  }

  function confirmBatchDelete() {
    if (!selected.size) return;
    startTransition(async () => {
      try {
        await batchDeleteComments([...selected]);
        toast.push(`已删除 ${selected.size} 条评论`, "success");
        setSelected(new Set());
        setBatchConfirmOpen(false);
        setSelectMode(false);
        router.refresh();
      } catch {
        toast.push("批量删除失败，请稍后重试", "error");
      }
    });
  }

  const filterTabs: { key: ReplyFilter; label: string; count: number }[] = [
    { key: "all", label: "全部", count: comments.length },
    { key: "pending", label: "待处理", count: comments.filter(isPendingComment).length },
    { key: "replied", label: "已处理", count: comments.filter((c) => !isPendingComment(c)).length },
  ];

  return (
    <div className="space-y-4">
      {/* 头部工具条 */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1 sm:max-w-xs">
            <Search
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-fg-faint"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索评论者、内容或文章…"
              aria-label="搜索评论"
              className={`${compactInputCls} pl-9 pr-8`}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="清空搜索"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-fg-faint hover:text-fg"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-1 rounded-xl border border-ink-700/70 bg-ink-800/45 p-1">
            {filterTabs.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setFilter(item.key)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                  filter === item.key
                    ? "admin-badge-accent shadow-sm"
                    : "text-fg-muted hover:text-fg"
                }`}
              >
                {item.label}
                <span className="ml-1 font-mono text-xs opacity-75">
                  {item.count}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectMode ? (
            <>
              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-ink-600 px-3 py-1.5 text-xs text-fg-muted">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={toggleAll}
                  className="h-3.5 w-3.5 accent-brand-500"
                />
                全选
              </label>
              <span className="font-mono text-xs text-fg-faint">
                已选 {selected.size} 条
              </span>
              <button
                type="button"
                onClick={() => setBatchConfirmOpen(true)}
                disabled={!selected.size || isPending}
                className="admin-badge-danger inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium transition-opacity disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Trash2 size={14} />
                {isPending ? "删除中…" : "批量删除"}
              </button>
              <button
                type="button"
                onClick={exitSelectMode}
                className={btnSecondarySmCls}
              >
                完成
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setSelectMode(true)}
              className={btnSecondarySmCls}
            >
              <CheckSquare size={14} />
              多选
            </button>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Search size={18} />}
          title="没有匹配的评论"
          description="尝试调整筛选条件或清空关键词"
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((comment) => {
            const post = postById.get(comment.post_id);
            const unreplied = isPendingComment(comment);

            return (
              <div
                key={comment.id}
                className={`admin-card rounded-xl p-4 transition-colors ${
                  unreplied ? "border-l-2 border-l-brand-400" : ""
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-semibold text-fg">{comment.name}</span>
                      {comment.is_admin && <StatusBadge tone="accent">博主</StatusBadge>}
                      {unreplied && <StatusBadge tone="warn">待处理</StatusBadge>}
                      {comment.handled_at && !comment.reply?.trim() && (
                        <StatusBadge tone="muted">已处理</StatusBadge>
                      )}
                      <span className="font-mono text-xs text-fg-faint">
                        {formatDateTime(comment.created_at)}
                      </span>
                      {post ? (
                        <a
                          href={postHref(post)}
                          className="admin-text-accent inline-flex items-center gap-1 text-xs hover:underline"
                        >
                          《{post.title}》
                          <ExternalLink size={14} />
                        </a>
                      ) : (
                        <span className="text-xs text-fg-faint">（文章已删除）</span>
                      )}
                    </div>
                    <p className="whitespace-pre-wrap text-sm leading-relaxed text-fg-muted">
                      {comment.content}
                    </p>
                    <CommentReplyForm comment={comment} />
                    <VisitorReplyList replies={comment.replies} />
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {selectMode && (
                      <input
                        type="checkbox"
                        checked={selected.has(comment.id)}
                        onChange={() => toggle(comment.id)}
                        aria-label={`选择 ${comment.name} 的评论`}
                        className="h-4 w-4 accent-brand-500"
                      />
                    )}
                    {!comment.is_admin && !comment.reply?.trim() && (
                      <HandledToggleButton
                        handled={Boolean(comment.handled_at)}
                        kind="comment"
                        id={comment.id}
                        action={setInboxHandled}
                      />
                    )}
                    <ConfirmDeleteButton
                      title={`删除 ${comment.name} 的评论？`}
                      description="关联的游客回复也将一并删除。"
                      fieldName="commentId"
                      fieldValue={comment.id}
                      action={deleteComment}
                      successMessage="评论已删除"
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={batchConfirmOpen}
        title={`删除选中的 ${selected.size} 条评论？`}
        description="关联的游客回复将同步清除，操作不可恢复。"
        pending={isPending}
        onConfirm={confirmBatchDelete}
        onCancel={() => setBatchConfirmOpen(false)}
      />
    </div>
  );
}
