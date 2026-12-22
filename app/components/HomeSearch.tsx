"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Search, Sparkles, X } from "lucide-react";

type Citation = {
  post_id: number;
  title: string;
  href: string;
  similarity: number;
};

/** 行内渲染：**粗体** 与 `行内代码`（React 元素安全渲染，防 XSS） */
function inline(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return <strong key={i} className="font-semibold text-fg">{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code key={i} className="rounded bg-ink-800 px-1.5 py-0.5 font-mono text-[0.88em] text-fg">
          {part.slice(1, -1)}
        </code>
      );
    }
    return part;
  });
}

function renderAnswer(text: string): ReactNode[] {
  const lines = text.split("\n");
  const nodes: ReactNode[] = [];
  let list: string[] = [];
  const flushList = () => {
    if (!list.length) return;
    nodes.push(
      <ul key={nodes.length} className="my-2 list-disc space-y-1 pl-5 marker:text-accent-text">
        {list.map((item, i) => (
          <li key={i}>{inline(item)}</li>
        ))}
      </ul>,
    );
    list = [];
  };
  for (const raw of lines) {
    const t = raw.trim();
    if (/^#{1,4}\s+/.test(t)) {
      flushList();
      nodes.push(
        <p key={nodes.length} className="mt-3 text-[15px] font-bold text-fg">
          {inline(t.replace(/^#{1,4}\s+/, ""))}
        </p>,
      );
    } else if (/^[-*•]\s+/.test(t)) {
      list.push(t.replace(/^[-*•]\s+/, ""));
    } else if (!t) {
      flushList();
    } else {
      flushList();
      nodes.push(<p key={nodes.length}>{inline(t)}</p>);
    }
  }
  flushList();
  return nodes;
}

const QUICK_PROMPTS = ["RAG 检索流程", "ISR 缓存怎么省 CPU", "Supabase RLS 怎么配"];

/**
 * 首页 RAG 提问框（方案 D 极简大搜索）：
 * - 提交问题 → 调 /api/ai（不带 identifier，全站检索）→ SSE 流式回答 + 引用
 * - 复用接口自带 IP 限流（3 次/分钟）；支持 Esc / 遮罩关闭，关闭时中止请求
 */
export default function HomeSearch() {
  const inputRef = useRef<HTMLInputElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [value, setValue] = useState("");
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [citations, setCitations] = useState<Citation[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const editing =
        target?.matches("input, textarea, select") || target?.isContentEditable;
      const commandSearch = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k";
      if (event.altKey || (editing && !commandSearch)) return;

      if ((event.key === "/" && !editing) || commandSearch) {
        event.preventDefault();
        inputRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") closeDialog();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => () => abortRef.current?.abort(), []);

  function closeDialog() {
    abortRef.current?.abort();
    abortRef.current = null;
    setOpen(false);
    setLoading(false);
    inputRef.current?.focus();
  }

  async function ask(raw: string) {
    const q = raw.trim();
    if (!q || loading) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setQuestion(q);
    setAnswer("");
    setCitations([]);
    setError("");
    setOpen(true);
    setLoading(true);

    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || "请求失败，请稍后再试");
      }
      if (!res.body) throw new Error("浏览器不支持流式响应");

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let full = "";

      while (true) {
        const { done, value: chunk } = await reader.read();
        if (done) break;
        buffer += decoder.decode(chunk, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith("data:")) continue;
          const payload = trimmed.slice(5).trim();
          if (!payload || payload === "[DONE]") continue;
          let event: { type?: string; text?: string; error?: string; citations?: Citation[] };
          try {
            event = JSON.parse(payload);
          } catch {
            continue;
          }
          if (event.type === "citations") {
            setCitations(event.citations ?? []);
          } else if (event.type === "delta" && event.text) {
            full += event.text;
            setAnswer(full);
          } else if (event.type === "error") {
            throw new Error(event.error || "回答生成中断，请重试");
          }
        }
      }
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
      setError(e instanceof Error ? e.message : "请求失败，请稍后再试");
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setLoading(false);
      }
    }
  }

  return (
    <>
      <form
        role="search"
        className="home-search flex w-full items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (value.trim()) {
            void ask(value);
          }
        }}
      >
        <label htmlFor="home-search" className="sr-only">
          向博客提问
        </label>
        <div className="home-search-field flex min-w-0 flex-1 items-center border px-3">
          <Search size={15} className="shrink-0 text-fg-faint" aria-hidden="true" />
          <input
            ref={inputRef}
            id="home-search"
            type="search"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            placeholder="问一个关于博客的问题，例如：RAG 检索是怎么做的？"
            maxLength={500}
            className="min-w-0 flex-1 bg-transparent px-2.5 py-2.5 text-sm text-fg outline-none placeholder:text-fg-faint"
          />
          <kbd className="hidden shrink-0 rounded border border-ink-700 px-1.5 py-0.5 font-sans text-meta text-fg-faint sm:inline">
            ⌘K
          </kbd>
        </div>
        <button type="submit" className="shrink-0" disabled={loading}>
          {loading ? "回答中…" : "问一下"}
        </button>
      </form>

      <div className="bento-ai-links">
        {QUICK_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            className="bento-ai-link"
            disabled={loading}
            onClick={() => {
              setValue(prompt);
              void ask(prompt);
            }}
          >
            {prompt}
          </button>
        ))}
      </div>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) closeDialog();
          }}
        >
          <div className="rag-backdrop absolute inset-0" onClick={closeDialog} aria-hidden="true" />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="home-ai-title"
            className="rag-spot z-10"
          >
            <div className="rag-spot-head">
              <span className="rag-spot-icon" aria-hidden="true">
                <Sparkles size={16} />
              </span>
              <h2 id="home-ai-title" className="rag-spot-q">
                {question}
              </h2>
              <button
                ref={closeRef}
                type="button"
                onClick={closeDialog}
                aria-label="关闭回答"
                className="rag-close-orb"
              >
                <X size={15} />
              </button>
            </div>

            <div className="rag-spot-body">
              {error ? (
                <div className="rounded-xl border border-red-500/30 bg-red-500/5 px-4 py-3 text-sm text-red-400">
                  {error}
                </div>
              ) : loading && !answer ? (
                <div>
                  <div className="flex items-center gap-2.5 text-sm text-fg-muted">
                    <span className="flex items-center gap-1" aria-hidden="true">
                      <span className="rag-dot" />
                      <span className="rag-dot" />
                      <span className="rag-dot" />
                    </span>
                    正在检索站内文章并整理回答…
                  </div>
                  <div className="mt-5 space-y-2.5" aria-hidden="true">
                    <div className="h-3 w-11/12 animate-pulse rounded-full bg-ink-800" />
                    <div className="h-3 w-full animate-pulse rounded-full bg-ink-800" />
                    <div className="h-3 w-4/5 animate-pulse rounded-full bg-ink-800" />
                  </div>
                </div>
              ) : answer ? (
                <div className="rag-answer space-y-2.5 text-[15px] leading-[1.85] text-fg-muted">
                  {renderAnswer(answer)}
                </div>
              ) : (
                <p className="text-sm text-fg-faint">暂无回答</p>
              )}

              {citations.length > 0 && (
                <div className="rag-cites">
                  {citations.map((c, index) => (
                    <a key={c.post_id} href={c.href} className="cite-chip">
                      <em>{String(index + 1).padStart(2, "0")}</em>
                      <span className="truncate max-w-[15rem] sm:max-w-[21rem]">
                        {c.title}
                      </span>
                      <em>{Math.round(c.similarity * 100)}%</em>
                    </a>
                  ))}
                </div>
              )}
            </div>

            <div className="rag-spot-foot">
              <span>回答基于站内文章 · 可核对原文</span>
              <span>3 次/分钟 · 20 次/天</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
