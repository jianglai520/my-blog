"use client";

import { useState } from "react";
import { Copy, Mail, Search, X } from "lucide-react";
import { deleteMessage } from "@/app/actions/messages";
import { setInboxHandled } from "@/app/actions/admin";
import { formatDateTime } from "@/lib/format";
import type { Message } from "@/db/schema";
import { compactInputCls } from "./shared";
import {
  ConfirmDeleteButton,
  EmptyState,
  HandledToggleButton,
  StatusBadge,
  useAdminToast,
} from "./ui";

/**
 * 后台私信管理：站内私信列表（含联系方式，仅博主可见）+ 搜索 + 复制联系方式 + 删除。
 */
export default function MessageManager({ messages }: { messages: Message[] }) {
  const toast = useAdminToast();
  const [query, setQuery] = useState("");

  if (messages.length === 0) {
    return (
      <EmptyState
        icon={<Mail size={18} />}
        title="还没有站内私信～"
        description="读者在关于页发送的私信会显示在这里，仅你本人可见"
      />
    );
  }

  const normalizedQuery = query.trim().toLowerCase();
  const filtered = messages.filter((msg) => {
    if (!normalizedQuery) return true;
    return (
      msg.name.toLowerCase().includes(normalizedQuery) ||
      (msg.contact ?? "").toLowerCase().includes(normalizedQuery) ||
      msg.content.toLowerCase().includes(normalizedQuery)
    );
  });

  async function copyContact(contact: string) {
    try {
      await navigator.clipboard.writeText(contact);
      toast.push("已复制联系方式", "success");
    } catch {
      toast.push("复制失败，请手动选中复制", "error");
    }
  }

  return (
    <div className="space-y-4">
      <div className="relative max-w-xs">
        <Search
          size={16}
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-fg-faint"
        />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="搜索发件人、联系方式或正文…"
          aria-label="搜索私信"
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

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Search size={18} />}
          title="没有匹配的私信"
          description="尝试更换搜索词"
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((message) => (
            <div
              key={message.id}
              className="admin-card rounded-xl border-l-2 border-l-brand-400 p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-semibold text-fg">{message.name}</span>
                    {message.handled_at && <StatusBadge tone="muted">已处理</StatusBadge>}
                    {message.contact && (
                      <button
                        type="button"
                        onClick={() => copyContact(message.contact!)}
                        title="点击复制联系方式"
                        className="inline-flex items-center gap-1"
                      >
                        <StatusBadge tone="accent">
                          <Mail size={14} />
                          {message.contact}
                          <Copy size={14} className="opacity-70" />
                        </StatusBadge>
                      </button>
                    )}
                    <span className="font-mono text-xs text-fg-faint">
                      {formatDateTime(message.created_at)}
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-fg-muted">
                    {message.content}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <HandledToggleButton
                    handled={Boolean(message.handled_at)}
                    kind="message"
                    id={message.id}
                    action={setInboxHandled}
                  />
                  <ConfirmDeleteButton
                    title={`删除来自 ${message.name} 的私信？`}
                    description="删除后无法恢复。"
                    fieldName="messageId"
                    fieldValue={message.id}
                    action={deleteMessage}
                    successMessage="私信已删除"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
