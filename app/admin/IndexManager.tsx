"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Database, RefreshCw, Search, X } from "lucide-react";
import {
  retryAllFailedIndexes,
  retryPostIndex,
} from "@/app/actions/admin";
import { formatDateTime } from "@/lib/format";
import type { AdminIndexOverview } from "@/lib/admin-data";
import { compactInputCls } from "./shared";
import {
  EmptyState,
  StatusBadge,
  useAdminToast,
} from "./ui";

type IndexFilter = "all" | "pending" | "failed" | "done";

const STATUS_META: Record<string, { label: string; tone: "ok" | "warn" | "danger" | "muted" }> = {
  done: { label: "已索引", tone: "ok" },
  pending: { label: "待索引", tone: "warn" },
  failed: { label: "索引失败", tone: "danger" },
};

/**
 * AI 索引管理：展示每篇文章的分块数、最后索引时间、失败原因，并支持重新索引。
 * 重试只把状态改回 pending，真正的 embedding 仍由 GitHub Actions 定时任务完成（不消耗后台请求预算）。
 */
export default function IndexManager({
  overview,
}: {
  overview: AdminIndexOverview;
}) {
  const router = useRouter();
  const toast = useAdminToast();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<IndexFilter>("all");
  const [pending, startTransition] = useTransition();
  const [busyId, setBusyId] = useState<number | null>(null);

  const { summary, posts } = overview;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return posts.filter((post) => {
      if (filter !== "all" && post.index_status !== filter) return false;
      if (!q) return true;
      return (
        post.title.toLowerCase().includes(q) ||
        (post.index_error ?? "").toLowerCase().includes(q)
      );
    });
  }, [posts, filter, query]);

  const filterTabs: { key: IndexFilter; label: string; count: number }[] = [
    { key: "all", label: "全部", count: summary.published },
    { key: "pending", label: "待索引", count: summary.pending },
    { key: "failed", label: "失败", count: summary.failed },
    { key: "done", label: "已索引", count: summary.done },
  ];

  function handleRetryPost(postId: number) {
    setBusyId(postId);
    startTransition(async () => {
      const res = await retryPostIndex(postId);
      toast.push(res.message, res.success ? "success" : "error");
      setBusyId(null);
      if (res.success) router.refresh();
    });
  }

  function handleRetryAll() {
    startTransition(async () => {
      const res = await retryAllFailedIndexes();
      toast.push(res.message, res.success ? "success" : "error");
      if (res.success) router.refresh();
    });
  }

  return (
    <div className="space-y-5">
      {/* 概览指标 */}
      <div className="grid gap-4 sm:grid-cols-4">
        <div className="admin-panel rounded-2xl p-5">
          <p className="text-xs font-medium text-fg-muted">已索引</p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-fg">
            {summary.done}
            <span className="text-sm font-normal text-fg-faint">
              /{summary.published}
            </span>
          </p>
        </div>
        <div className="admin-panel rounded-2xl p-5">
          <p className="text-xs font-medium text-fg-muted">待索引</p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-fg">
            {summary.pending}
          </p>
        </div>
        <div className="admin-panel rounded-2xl p-5">
          <p className="text-xs font-medium text-fg-muted">失败</p>
          <p
            className={`mt-2 font-mono text-2xl font-bold tabular-nums ${
              summary.failed > 0 ? "admin-text-danger" : "text-fg"
            }`}
          >
            {summary.failed}
          </p>
        </div>
        <div className="admin-panel rounded-2xl p-5">
          <p className="text-xs font-medium text-fg-muted">分块总数</p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-fg">
            {summary.totalChunks}
          </p>
          <p className="mt-1 text-xs text-fg-faint">
            最近索引 {summary.lastIndexedAt ? formatDateTime(summary.lastIndexedAt) : "未记录"}
          </p>
        </div>
      </div>

      {/* 异常提示 */}
      {summary.doneWithoutChunks > 0 && (
        <p className="admin-panel admin-text-danger rounded-xl px-4 py-3 text-xs">
          有 {summary.doneWithoutChunks} 篇文章状态为已索引但没有分块，建议点击「重新索引」。
        </p>
      )}

      {/* 工具条 */}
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
              placeholder="搜索标题或错误信息…"
              aria-label="搜索索引记录"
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

          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="索引状态筛选">
            {filterTabs.map((tab) => {
              const active = filter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(tab.key)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    active ? "admin-badge-accent" : "text-fg-muted hover:text-fg"
                  }`}
                >
                  {tab.label}
                  <span className="ml-1.5 font-mono opacity-75">{tab.count}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {summary.failed > 0 && (
            <button
              type="button"
              disabled={pending}
              onClick={handleRetryAll}
              className="inline-flex items-center gap-2 rounded-lg border border-red-400/40 px-3 py-1.5 text-xs font-medium text-red-400 transition-colors hover:bg-red-400/10 disabled:opacity-50"
            >
              <RefreshCw size={14} />
              {pending ? "提交中…" : `重试全部失败（${summary.failed}）`}
            </button>
          )}
          <button
            type="button"
            disabled={pending}
            onClick={() => router.refresh()}
            className="inline-flex items-center gap-2 rounded-lg border border-ink-600 px-3 py-1.5 text-xs font-medium text-fg-muted transition-colors hover:border-brand-400/50 hover:text-fg disabled:opacity-50"
          >
            <RefreshCw size={14} />
            刷新
          </button>
        </div>
      </div>

      {/* 文章索引列表 */}
      <div className="admin-panel rounded-2xl p-5 sm:p-6">
        {filtered.length === 0 ? (
          <EmptyState
            icon={<Database size={18} />}
            title={query || filter !== "all" ? "没有匹配的索引记录" : "还没有已发布文章"}
            description="发布文章后会自动进入索引队列"
          />
        ) : (
          <ul className="divide-y divide-ink-700/40">
            {filtered.map((post) => {
              const meta = STATUS_META[post.index_status] ?? STATUS_META.pending;
              const noChunks = post.index_status === "done" && post.chunk_count === 0;
              const isBusy = busyId === post.id;
              return (
                <li key={post.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-medium text-fg">
                          {post.title}
                        </span>
                        <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
                        {noChunks && <StatusBadge tone="danger">无分块</StatusBadge>}
                      </div>
                      <p className="mt-1 font-mono text-xs text-fg-faint">
                        分块 {post.chunk_count} · {post.word_count} 字 · 最后索引{" "}
                        {post.indexed_at ? formatDateTime(post.indexed_at) : "未记录"}
                      </p>
                      {post.index_error && (
                        <p className="admin-text-danger mt-1 line-clamp-2 text-xs">
                          {post.index_error}
                        </p>
                      )}
                    </div>

                    {post.index_status === "pending" ? (
                      <span className="shrink-0 text-xs text-fg-faint">等待定时任务…</span>
                    ) : (
                      <button
                        type="button"
                        disabled={pending || isBusy}
                        onClick={() => handleRetryPost(post.id)}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-ink-600 px-3 py-1.5 text-xs font-medium text-fg-muted transition-colors hover:border-brand-400/50 hover:text-fg disabled:opacity-50"
                      >
                        <RefreshCw size={14} className={isBusy ? "animate-spin" : ""} />
                        {isBusy ? "提交中…" : "重新索引"}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
