"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  CheckSquare,
  Edit3,
  FileText,
  Loader2,
  PenSquare,
  Pin,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { deletePost, batchDeletePosts, togglePin } from "@/app/actions/posts";
import { formatDate, postHref } from "@/lib/format";
import { btnPrimaryCls, compactInputCls, type AdminPost } from "./shared";
import {
  ConfirmDeleteButton,
  ConfirmDialog,
  EmptyState,
  StatusBadge,
  useAdminToast,
} from "./ui";

type StatusFilter = "all" | "published" | "draft" | "pinned";

/**
 * 文章管理列表：搜索 + 状态筛选 + 多选批量删除 + 乐观置顶 + 专注编辑入口。
 */
export default function PostList({
  posts,
  onEdit,
  onCreate,
  loadingId,
}: {
  posts: AdminPost[];
  onEdit: (post: AdminPost) => void;
  onCreate?: () => void;
  loadingId?: number | null;
}) {
  const router = useRouter();
  const toast = useAdminToast();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [selectMode, setSelectMode] = useState(false);
  const [batchConfirmOpen, setBatchConfirmOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  // 置顶：本地乐观状态（覆盖服务端 props，保证点击即反馈）
  const [pinOverrides, setPinOverrides] = useState<Record<number, boolean>>({});
  const [pinPendingId, setPinPendingId] = useState<number | null>(null);
  const [pinError, setPinError] = useState("");

  if (posts.length === 0) {
    return (
      <EmptyState
        icon={<FileText size={20} />}
        title="还没有文章～"
        description="点击下方按钮写下你的第一篇文章"
        action={
          onCreate && (
            <button type="button" onClick={onCreate} className={btnPrimaryCls}>
              <PenSquare size={15} />
              写新文章
            </button>
          )
        }
      />
    );
  }

  const normalizedQuery = query.trim().toLowerCase();
  const isPinnedFor = (post: AdminPost) =>
    pinOverrides[post.id] ?? Boolean(post.pinned);

  const counts = {
    all: posts.length,
    published: posts.filter((p) => p.status === "published").length,
    draft: posts.filter((p) => p.status === "draft").length,
    pinned: posts.filter((p) => isPinnedFor(p)).length,
  };

  const filtered = posts.filter((post) => {
    if (filter === "published" && post.status !== "published") return false;
    if (filter === "draft" && post.status !== "draft") return false;
    if (filter === "pinned" && !isPinnedFor(post)) return false;

    if (!normalizedQuery) return true;
    const tagMatch = post.post_tags?.some((pt) =>
      pt.tag.name.toLowerCase().includes(normalizedQuery),
    );
    return (
      post.title.toLowerCase().includes(normalizedQuery) ||
      (post.slug ?? "").toLowerCase().includes(normalizedQuery) ||
      Boolean(tagMatch)
    );
  });

  const allSelected =
    filtered.length > 0 && filtered.every((post) => selected.has(post.id));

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
        for (const p of filtered) next.delete(p.id);
        return next;
      });
    } else {
      setSelected((prev) => {
        const next = new Set(prev);
        for (const p of filtered) next.add(p.id);
        return next;
      });
    }
  }

  function confirmBatchDelete() {
    if (!selected.size) return;
    startTransition(async () => {
      try {
        await batchDeletePosts([...selected]);
        toast.push(`已删除 ${selected.size} 篇文章`, "success");
        setSelected(new Set());
        setBatchConfirmOpen(false);
        setSelectMode(false);
        router.refresh();
      } catch {
        toast.push("批量删除失败，请稍后重试", "error");
      }
    });
  }

  async function handleTogglePin(post: AdminPost) {
    const current = isPinnedFor(post);
    const next = !current;

    setPinOverrides((m) => ({ ...m, [post.id]: next }));
    setPinPendingId(post.id);
    setPinError("");

    try {
      const fd = new FormData();
      fd.set("postId", String(post.id));
      fd.set("pinned", String(next));
      const res = await togglePin(fd);

      if (!res.success) {
        setPinOverrides((m) => ({ ...m, [post.id]: current }));
        setPinError(res.message);
        toast.push(res.message, "error");
      } else {
        toast.push(res.message, "success");
        router.refresh();
      }
    } catch {
      setPinOverrides((m) => ({ ...m, [post.id]: current }));
      setPinError("操作失败，请稍后重试");
      toast.push("操作失败，请稍后重试", "error");
    } finally {
      setPinPendingId(null);
    }
  }

  const filterTabs: { key: StatusFilter; label: string; count: number }[] = [
    { key: "all", label: "全部", count: counts.all },
    { key: "published", label: "已发布", count: counts.published },
    { key: "draft", label: "草稿", count: counts.draft },
    { key: "pinned", label: "已置顶", count: counts.pinned },
  ];

  return (
    <div className="space-y-4">
      {/* 顶部工具条：搜索 + 状态筛选 + 批量/写新文章 */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1 sm:max-w-xs">
            <Search
              size={15}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-fg-faint"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索标题、slug 或标签…"
              aria-label="搜索文章"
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
            {filterTabs.map((item) => {
              const active = filter === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setFilter(item.key)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? "admin-badge-accent shadow-sm"
                      : "text-fg-muted hover:text-fg"
                  }`}
                >
                  {item.label}
                  <span className="ml-1 font-mono text-[10px] opacity-75">
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectMode ? (
            <>
              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-ink-600/80 px-3 py-1.5 text-xs text-fg-muted">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={toggleAll}
                  className="h-3.5 w-3.5 accent-brand-500"
                />
                全选当前
              </label>
              <span className="font-mono text-xs text-fg-faint">
                已选 {selected.size} 篇
              </span>
              <button
                type="button"
                onClick={() => setBatchConfirmOpen(true)}
                disabled={!selected.size || isPending}
                className="admin-badge-danger inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium transition-opacity disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Trash2 size={13} />
                {isPending ? "删除中…" : "批量删除"}
              </button>
              <button
                type="button"
                onClick={exitSelectMode}
                className="rounded-lg border border-ink-600/80 px-3 py-1.5 text-xs text-fg-muted transition-colors hover:text-fg"
              >
                完成
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setSelectMode(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-ink-600/80 px-3 py-1.5 text-xs font-medium text-fg-muted transition-colors hover:border-brand-500/50 hover:text-fg"
              >
                <CheckSquare size={14} />
                多选
              </button>
              {onCreate && (
                <button
                  type="button"
                  onClick={onCreate}
                  className={`${btnPrimaryCls} px-3.5 py-1.5 text-xs`}
                >
                  <PenSquare size={14} />
                  写新文章
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {pinError && <p className="admin-text-danger text-sm">{pinError}</p>}

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Search size={18} />}
          title="没有匹配筛选条件的文章"
          description="尝试清空搜索词或切换到「全部」"
          action={
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setFilter("all");
              }}
              className="rounded-lg border border-ink-600/80 px-3 py-1.5 text-xs text-fg-muted hover:text-fg"
            >
              重置筛选
            </button>
          }
        />
      ) : (
        <div className="space-y-2.5">
          {filtered.map((post) => {
            const isPinned = isPinnedFor(post);
            const isPinPending = pinPendingId === post.id;

            return (
              <div
                key={post.id}
                className="admin-card flex items-center justify-between gap-4 rounded-xl p-4 transition-colors hover:border-brand-500/40"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  {selectMode && (
                    <input
                      type="checkbox"
                      checked={selected.has(post.id)}
                      onChange={() => toggle(post.id)}
                      aria-label={`选择文章 ${post.title}`}
                      className="h-4 w-4 shrink-0 accent-brand-500"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={postHref(post)}
                        className="truncate text-base font-semibold text-fg transition-colors hover:text-brand-400"
                      >
                        {post.title}
                      </a>
                      {post.status === "draft" && (
                        <StatusBadge tone="warn">草稿</StatusBadge>
                      )}
                      {isPinned && (
                        <StatusBadge tone="accent">
                          <Pin size={10} className="rotate-45" /> 置顶
                        </StatusBadge>
                      )}
                      {post.status === "published" && post.index_status === "pending" && (
                        <StatusBadge tone="muted">待索引</StatusBadge>
                      )}
                      {post.status === "published" && post.index_status === "failed" && (
                        <StatusBadge tone="danger">索引失败</StatusBadge>
                      )}
                      {post.post_tags?.length ? (
                        <span className="hidden shrink-0 text-xs text-fg-faint sm:inline">
                          {post.post_tags.map((pt) => `#${pt.tag.name}`).join(" ")}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-xs text-fg-faint">
                      <span>{postHref(post)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatDate(post.created_at)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{post.word_count ?? 0} 字</span>
                      <span aria-hidden="true">·</span>
                      <span>{post.reading_minutes ?? 1} 分钟</span>
                      <span aria-hidden="true">·</span>
                      <span>{post.view_count ?? 0} 阅读</span>
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleTogglePin(post)}
                    disabled={isPinPending}
                    className={
                      isPinned
                        ? "admin-badge-accent inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-opacity hover:opacity-85 disabled:opacity-50"
                        : "inline-flex items-center gap-1.5 rounded-lg border border-ink-600/80 px-3 py-1.5 text-xs font-medium text-fg-muted transition-colors hover:border-brand-400/50 hover:text-fg disabled:opacity-50"
                    }
                  >
                    {isPinPending ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <Pin size={13} className="rotate-45" />
                    )}
                    <span className="hidden sm:inline">
                      {isPinned ? "取消置顶" : "置顶"}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onEdit(post)}
                    disabled={loadingId === post.id}
                    className="admin-badge-accent inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-opacity hover:opacity-85 disabled:opacity-50"
                  >
                    {loadingId === post.id ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <Edit3 size={13} />
                    )}
                    {loadingId === post.id ? "打开中…" : "编辑"}
                  </button>

                  <ConfirmDeleteButton
                    title={`删除文章「${post.title}」？`}
                    description="删除后文章正文、关联评论及 AI 索引分块将一并清理，无法恢复。"
                    fieldName="postId"
                    fieldValue={post.id}
                    action={deletePost}
                    successMessage="文章已删除"
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={batchConfirmOpen}
        title={`删除选中的 ${selected.size} 篇文章？`}
        description="此操作会同时清理这些文章下的评论与回复，且不可恢复。"
        pending={isPending}
        onConfirm={confirmBatchDelete}
        onCancel={() => setBatchConfirmOpen(false)}
      />
    </div>
  );
}
