"use client";

import { useState, useEffect, useRef, useActionState } from "react";
import { useRouter } from "next/navigation";
import {
  Edit3,
  Loader2,
  MessagesSquare,
  PenLine,
  Reply as ReplyIcon,
  Search,
  Send,
  X,
} from "lucide-react";
import {
  createAdminGuestbookMessage,
  deleteGuestbookMessage,
  replyGuestbookMessage,
  type GuestbookFormState,
  type GuestbookReplyState,
} from "@/app/actions/guestbook";
import { setInboxHandled } from "@/app/actions/admin";
import { formatDateTime } from "@/lib/format";
import type { GuestbookMessage } from "@/db/schema";
import {
  btnPrimaryCls,
  cleanActionMessage,
  compactInputCls,
  type AdminGuestbookMessage,
} from "./shared";
import {
  ConfirmDeleteButton,
  HandledToggleButton,
  EmptyState,
  StatusBadge,
  useAdminToast,
} from "./ui";
import VisitorReplyList from "./VisitorReplyList";

const initialState: GuestbookReplyState = { message: "", success: false };
const formInitialState: GuestbookFormState = { message: "", success: false };

type ReplyFilter = "all" | "pending" | "replied";

/**
 * 博主主动发布留言：与访客留言同表，is_admin = true，前台显示“博主”标识。
 */
function AdminComposer() {
  const toast = useAdminToast();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<GuestbookFormState, FormData>(
    createAdminGuestbookMessage,
    formInitialState,
  );
  const formRef = useRef<HTMLFormElement>(null);
  const lastHandled = useRef<GuestbookFormState | null>(null);

  useEffect(() => {
    if (!state.message || state === lastHandled.current) return;
    lastHandled.current = state;
    if (state.success) {
      formRef.current?.reset();
      toast.push(cleanActionMessage(state.message), "success");
      queueMicrotask(() => setOpen(false));
      router.refresh();
    } else {
      toast.push(cleanActionMessage(state.message), "error");
    }
  }, [state, toast, router]);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={btnPrimaryCls}
      >
        <PenLine size={14} />
        以博主身份发布留言
      </button>
    );
  }

  return (
    <form
      ref={formRef}
      action={action}
      className="admin-card rounded-xl border border-brand-400/25 p-4"
    >
      <div className="mb-2 flex items-center justify-between">
        <label
          htmlFor="admin-guestbook-content"
          className="text-xs font-medium text-fg-muted"
        >
          以博主身份发布公开留言
        </label>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="text-xs text-fg-faint hover:text-fg"
        >
          收起
        </button>
      </div>
      <textarea
        id="admin-guestbook-content"
        name="content"
        rows={3}
        maxLength={1000}
        autoFocus
        placeholder="写一条公开留言，会出现在前台留言板顶部…"
        className={`${compactInputCls} resize-y leading-relaxed`}
      />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className={`${btnPrimaryCls} px-3.5 py-1.5 text-xs`}
        >
          {pending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
          {pending ? "发布中…" : "发布留言"}
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="text-xs text-fg-faint hover:text-fg"
        >
          取消
        </button>
      </div>
    </form>
  );
}

/** 单条留言的博主回复：默认收起，编辑时展开 */
function ReplyForm({ message }: { message: GuestbookMessage }) {
  const toast = useAdminToast();
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [state, action, pending] = useActionState<GuestbookReplyState, FormData>(
    replyGuestbookMessage,
    initialState,
  );
  const lastHandled = useRef<GuestbookReplyState | null>(null);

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
        {message.reply ? (
          <div className="rounded-xl border border-brand-400/20 bg-brand-500/[0.06] px-4 py-3">
            <div className="mb-1 flex items-center justify-between gap-3">
              <span className="admin-text-accent text-xs font-medium tracking-wide">
                博主回复
              </span>
              <div className="flex items-center gap-3">
                {message.replied_at && (
                  <span className="font-mono text-xs text-fg-faint">
                    {formatDateTime(message.replied_at)}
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
              {message.reply}
            </p>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setEditing(true)}
            aria-expanded={editing}
            className="admin-text-accent inline-flex items-center gap-2 text-xs font-medium transition-opacity hover:opacity-80"
          >
            <ReplyIcon size={14} /> 回复这封来信
          </button>
        )}
      </div>
    );
  }

  return (
    <form action={action} className="admin-card mt-3 rounded-xl p-3.5">
      <input type="hidden" name="messageId" value={message.id} />
      <label
        htmlFor={`reply-${message.id}`}
        className="mb-2 block text-xs text-fg-faint"
      >
        博主回复
        {message.reply && message.replied_at
          ? ` · 上次回复 ${formatDateTime(message.replied_at)}`
          : ""}
      </label>
      <textarea
        id={`reply-${message.id}`}
        name="reply"
        defaultValue={message.reply ?? ""}
        rows={3}
        maxLength={1000}
        autoFocus
        placeholder="写一封回信…"
        className={`${compactInputCls} resize-y leading-relaxed`}
      />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className={`${btnPrimaryCls} px-3.5 py-1.5 text-xs`}
        >
          {pending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
          {pending ? "保存中…" : message.reply ? "更新回复" : "发送回复"}
        </button>
        <button
          type="button"
          onClick={() => setEditing(false)}
          className="text-xs text-fg-faint transition-colors hover:text-fg"
        >
          取消
        </button>
        {message.reply && (
          <span className="text-xs text-fg-faint">
            清空内容后保存可删除回复
          </span>
        )}
      </div>
    </form>
  );
}

/**
 * 后台留言管理：博主发留言 + 筛选搜索 + 博主回复 + 删除。
 */
export default function GuestbookManager({
  messages,
}: {
  messages: AdminGuestbookMessage[];
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ReplyFilter>("all");

  const normalizedQuery = query.trim().toLowerCase();
  const isPending = (m: AdminGuestbookMessage) =>
    !m.reply?.trim() && !m.is_admin && !m.handled_at;

  const filtered = messages.filter((msg) => {
    if (filter === "pending" && !isPending(msg)) return false;
    if (filter === "replied" && isPending(msg)) return false;
    if (!normalizedQuery) return true;
    return (
      msg.name.toLowerCase().includes(normalizedQuery) ||
      msg.content.toLowerCase().includes(normalizedQuery)
    );
  });

  const filterTabs: { key: ReplyFilter; label: string; count: number }[] = [
    { key: "all", label: "全部", count: messages.length },
    { key: "pending", label: "待处理", count: messages.filter(isPending).length },
    { key: "replied", label: "已处理", count: messages.filter((m) => !isPending(m)).length },
  ];

  return (
    <div className="space-y-4">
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
              placeholder="搜索留言者或内容…"
              aria-label="搜索留言"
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

        <AdminComposer />
      </div>

      {messages.length === 0 ? (
        <EmptyState
          icon={<MessagesSquare size={18} />}
          title="还没有留言～"
          description="可以在上方以博主身份发一条欢迎留言"
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Search size={18} />}
          title="没有匹配的留言"
          description="尝试调整筛选条件或清空关键词"
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((message) => {
            const unreplied = isPending(message);
            return (
              <div
                key={message.id}
                className={`admin-card rounded-xl p-4 ${
                  unreplied ? "border-l-2 border-l-brand-400" : ""
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-semibold text-fg">{message.name}</span>
                      {message.is_admin && <StatusBadge tone="accent">博主</StatusBadge>}
                      {unreplied && <StatusBadge tone="warn">待处理</StatusBadge>}
                      {message.handled_at && !message.reply?.trim() && (
                        <StatusBadge tone="muted">已处理</StatusBadge>
                      )}
                      <span className="font-mono text-xs text-fg-faint">
                        {formatDateTime(message.created_at)}
                      </span>
                    </div>
                    <p className="whitespace-pre-wrap text-sm leading-relaxed text-fg-muted">
                      {message.content}
                    </p>

                    <ReplyForm message={message} />
                    <VisitorReplyList replies={message.replies} />
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {!message.is_admin && !message.reply?.trim() && (
                      <HandledToggleButton
                        handled={Boolean(message.handled_at)}
                        kind="guestbook"
                        id={message.id}
                        action={setInboxHandled}
                      />
                    )}
                    <ConfirmDeleteButton
                      title={`删除 ${message.name} 的留言？`}
                      description="关联的游客回复也将一并删除。"
                      fieldName="messageId"
                      fieldValue={message.id}
                      action={deleteGuestbookMessage}
                      successMessage="留言已删除"
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
