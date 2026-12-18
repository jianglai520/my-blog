"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Database, Loader2, RefreshCw, Search, X } from "lucide-react";
import {
  getAdminPostChunks,
  retryAllFailedIndexes,
  retryPostIndex,
  testRetrieval,
  type AdminChunkRow,
  type RetrievalTestResult,
} from "@/app/actions/admin";
import { formatDateTime } from "@/lib/format";
import type { AdminIndexOverview } from "@/lib/admin-data";
import { btnPrimaryCls, compactInputCls, inputCls } from "./shared";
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
  const [testQuery, setTestQuery] = useState("");
  const [testResult, setTestResult] = useState<RetrievalTestResult | null>(null);
  const [testMode, setTestMode] = useState<"hybrid" | "vector" | "keyword">("hybrid");
  const [testPending, startTest] = useTransition();
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [chunksByPost, setChunksByPost] = useState<Record<number, AdminChunkRow[]>>({});
  const [chunkLoadingId, setChunkLoadingId] = useState<number | null>(null);

  const { summary, posts, eval: ragEval } = overview;
  const titleById = useMemo(
    () => new Map(posts.map((post) => [post.id, post.title])),
    [posts],
  );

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

  function toggleChunks(postId: number) {
    if (expandedId === postId) {
      setExpandedId(null);
      return;
    }
    setExpandedId(postId);
    if (chunksByPost[postId]) return;

    setChunkLoadingId(postId);
    getAdminPostChunks(postId)
      .then((res) => {
        if (res.success && res.chunks) {
          setChunksByPost((prev) => ({ ...prev, [postId]: res.chunks! }));
        } else {
          toast.push(res.message ?? "读取分块失败", "error");
        }
      })
      .catch(() => toast.push("读取分块失败，请稍后重试", "error"))
      .finally(() => setChunkLoadingId(null));
  }

  function handleRetryPost(postId: number) {
    setBusyId(postId);
    startTransition(async () => {
      const res = await retryPostIndex(postId);
      toast.push(res.message, res.success ? "success" : "error");
      setBusyId(null);
      if (res.success) router.refresh();
    });
  }

  function handleTest() {
    const q = testQuery.trim();
    if (!q) return;
    setTestMode("hybrid");
    startTest(async () => {
      const res = await testRetrieval(q);
      setTestResult(res);
      if (!res.success) toast.push(res.message ?? "检索失败", "error");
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
          <p className="mt-2 font-display text-2xl font-semibold tabular-nums text-fg">
            {summary.done}
            <span className="text-sm font-normal text-fg-faint">
              /{summary.published}
            </span>
          </p>
        </div>
        <div className="admin-panel rounded-2xl p-5">
          <p className="text-xs font-medium text-fg-muted">待索引</p>
          <p className="mt-2 font-display text-2xl font-semibold tabular-nums text-fg">
            {summary.pending}
          </p>
        </div>
        <div className="admin-panel rounded-2xl p-5">
          <p className="text-xs font-medium text-fg-muted">失败</p>
          <p
            className={`mt-2 font-display text-2xl font-semibold tabular-nums ${
              summary.failed > 0 ? "admin-text-danger" : "text-fg"
            }`}
          >
            {summary.failed}
          </p>
        </div>
        <div className="admin-panel rounded-2xl p-5">
          <p className="text-xs font-medium text-fg-muted">分块总数</p>
          <p className="mt-2 font-display text-2xl font-semibold tabular-nums text-fg">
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

      {/* 检索测试：只调用 embedding + 混合检索，不走 DeepSeek */}
      <section className="admin-panel rounded-2xl p-5 sm:p-6">
        <div>
          <h2 className="text-base font-semibold text-fg">检索测试</h2>
          <p className="mt-1 text-xs text-fg-faint">
            同时对比混合 / 仅向量 / 仅关键词三种召回，不调用 DeepSeek；每次测试消耗 1 次 bge-m3（免费模型）
          </p>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleTest();
          }}
          className="mt-4 flex flex-col gap-3 sm:flex-row"
        >
          <input
            type="text"
            value={testQuery}
            onChange={(e) => setTestQuery(e.target.value)}
            maxLength={200}
            placeholder="输入问题，例如：Agent 的上下文工程怎么做？"
            aria-label="检索测试问题"
            className={`${inputCls} flex-1`}
          />
          <button
            type="submit"
            disabled={testPending || !testQuery.trim()}
            className={btnPrimaryCls}
          >
            {testPending ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
            {testPending ? "检索中…" : "测试检索"}
          </button>
        </form>

        {testResult && (
          <div className="mt-4">
            {testResult.success ? (
              testResult.modes ? (
                <>
                  <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="检索模式">
                    {([
                      ["hybrid", "混合"],
                      ["vector", "仅向量"],
                      ["keyword", "仅关键词"],
                    ] as const).map(([mode, label]) => (
                      <button
                        key={mode}
                        type="button"
                        role="tab"
                        aria-selected={testMode === mode}
                        onClick={() => setTestMode(mode)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                          testMode === mode ? "admin-badge-accent" : "text-fg-muted hover:text-fg"
                        }`}
                      >
                        {label}
                        <span className="ml-1.5 font-mono opacity-75">
                          {testResult.modes![mode].elapsedMs}ms
                        </span>
                      </button>
                    ))}
                  </div>

                  {(() => {
                    const current = testResult.modes![testMode];
                    if (!current.chunks.length) {
                      return <p className="mt-3 text-xs text-fg-faint">该模式没有召回任何片段</p>;
                    }
                    return (
                      <ul className="mt-3 divide-y divide-ink-700/40">
                        {current.chunks.map((chunk, index) => (
                          <li key={`${chunk.postId}-${chunk.chunkIndex}`} className="py-3 first:pt-0 last:pb-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-xs text-fg-faint">#{index + 1}</span>
                              <Link
                                href={chunk.href}
                                className="text-sm font-medium text-fg transition-colors hover:text-brand-400"
                              >
                                {chunk.title}
                              </Link>
                              <StatusBadge
                                tone={
                                  chunk.source === "hybrid"
                                    ? "accent"
                                    : chunk.source === "vector"
                                      ? "ok"
                                      : "warn"
                                }
                              >
                                {chunk.source === "hybrid"
                                  ? "混合"
                                  : chunk.source === "vector"
                                    ? "向量"
                                    : "关键词"}
                              </StatusBadge>
                              <span className="font-mono text-xs text-fg-faint">
                                相似度 {chunk.similarity.toFixed(3)} · 关键词 {chunk.keywordScore.toFixed(3)} · 分块{" "}
                                {chunk.chunkIndex}
                              </span>
                            </div>
                            <p className="mt-1 line-clamp-3 whitespace-pre-wrap break-words text-xs leading-relaxed text-fg-muted">
                              {chunk.content}
                            </p>
                          </li>
                        ))}
                      </ul>
                    );
                  })()}

                  <p className="mt-2 font-mono text-xs text-fg-faint">
                    向量化 {testResult.embeddingMs}ms · 检索 {testResult.modes![testMode].elapsedMs}ms · 总耗时{" "}
                    {testResult.totalMs}ms
                  </p>
                </>
              ) : (
                <p className="text-xs text-fg-faint">没有召回任何片段</p>
              )
            ) : (
              <p className="admin-text-danger text-xs">{testResult.message}</p>
            )}
          </div>
        )}
      </section>

      {/* 离线评测结果：由 scripts/eval-rag.mjs --save 写入，不在页面里实时计算 */}
      <section className="admin-panel rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-fg">检索评测</h2>
            <p className="mt-1 text-xs text-fg-faint">
              离线脚本结果，不在页面实时计算；更新请运行 node scripts/eval-rag.mjs --save
            </p>
          </div>
          {ragEval && (
            <span className="font-mono text-xs text-fg-faint">
              评测时间 {formatDateTime(ragEval.evaluatedAt)}
            </span>
          )}
        </div>

        {!ragEval ? (
          <p className="mt-4 text-xs text-fg-faint">
            暂无评测结果。运行脚本后点击刷新即可看到数据。
          </p>
        ) : (
          <>
            <div className="mt-4 grid gap-4 sm:grid-cols-4">
              <div className="admin-card rounded-xl p-4">
                <p className="text-xs font-medium text-fg-muted">Recall@5</p>
                <p className="mt-1 font-display text-2xl font-semibold tabular-nums text-fg">
                  {(ragEval.recall5 * 100).toFixed(1)}%
                </p>
              </div>
              <div className="admin-card rounded-xl p-4">
                <p className="text-xs font-medium text-fg-muted">MRR@5</p>
                <p className="mt-1 font-display text-2xl font-semibold tabular-nums text-fg">
                  {ragEval.mrr5.toFixed(3)}
                </p>
              </div>
              <div className="admin-card rounded-xl p-4">
                <p className="text-xs font-medium text-fg-muted">检索延迟 P95</p>
                <p className="mt-1 font-display text-2xl font-semibold tabular-nums text-fg">
                  {ragEval.p95Ms} ms
                </p>
              </div>
              <div className="admin-card rounded-xl p-4">
                <p className="text-xs font-medium text-fg-muted">题目数</p>
                <p className="mt-1 font-display text-2xl font-semibold tabular-nums text-fg">
                  {ragEval.total}
                </p>
                <p className="mt-1 text-xs text-fg-faint">
                  可回答 {ragEval.answerable} · 拒答 {ragEval.refusal}
                </p>
              </div>
            </div>

            {ragEval.misses.length > 0 && (
              <div className="mt-4">
                <p className="text-xs font-medium text-fg-muted">
                  未命中题目（{ragEval.misses.length}）
                </p>
                <ul className="mt-2 space-y-2 text-xs text-fg-faint">
                  {ragEval.misses.map((miss) => (
                    <li key={miss.id}>
                      <p>
                        <span className="font-mono">{miss.id}</span> {miss.question}
                      </p>
                      <p className="mt-0.5">
                        期望：
                        {miss.expected.length > 0
                          ? miss.expected
                              .map((id) => `《${titleById.get(id) ?? `#${id}`}》`)
                              .join("、")
                          : "未记录"}
                        <span className="mx-1.5">·</span>
                        实际 Top：
                        {miss.top
                          .map((id) => `《${titleById.get(id) ?? `#${id}`}》`)
                          .join("、")}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <p className="mt-3 text-xs text-fg-faint">
              拒答题最高相似度均值：{ragEval.avgRefusalSimilarity.toFixed(3)}（仅作参考）
            </p>
          </>
        )}
      </section>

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
              className="admin-badge-danger inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors hover:opacity-85 disabled:opacity-50"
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

                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => toggleChunks(post.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-ink-600 px-3 py-1.5 text-xs font-medium text-fg-muted transition-colors hover:border-brand-400/50 hover:text-fg"
                      >
                        {expandedId === post.id ? "收起分块" : "查看分块"}
                      </button>
                      {post.index_status === "pending" ? (
                        <span className="text-xs text-fg-faint">等待定时任务…</span>
                      ) : (
                        <button
                          type="button"
                          disabled={pending || isBusy}
                          onClick={() => handleRetryPost(post.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-ink-600 px-3 py-1.5 text-xs font-medium text-fg-muted transition-colors hover:border-brand-400/50 hover:text-fg disabled:opacity-50"
                        >
                          <RefreshCw size={14} className={isBusy ? "animate-spin" : ""} />
                          {isBusy ? "提交中…" : "重新索引"}
                        </button>
                      )}
                    </div>
                  </div>

                  {expandedId === post.id && (
                    <div className="mt-3 rounded-xl border border-ink-700/50 bg-ink-900/40 p-3">
                      {chunkLoadingId === post.id ? (
                        <p className="flex items-center gap-2 text-xs text-fg-faint">
                          <Loader2 size={14} className="animate-spin" />
                          正在加载分块…
                        </p>
                      ) : !chunksByPost[post.id] ? null : chunksByPost[post.id].length === 0 ? (
                        <p className="text-xs text-fg-faint">这篇文章还没有分块</p>
                      ) : (
                        <ul className="divide-y divide-ink-700/40">
                          {chunksByPost[post.id].map((chunk) => (
                            <li key={chunk.index} className="py-2.5 first:pt-0 last:pb-0">
                              <p className="font-mono text-xs text-fg-faint">
                                #{chunk.index} · {chunk.length} 字
                              </p>
                              <p className="mt-1 whitespace-pre-wrap break-words text-xs leading-relaxed text-fg-muted">
                                {chunk.content}
                              </p>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
