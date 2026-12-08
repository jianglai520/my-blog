"use client";

import Avatar from "@/app/components/Avatar";
import { deleteVisitorReply } from "@/app/actions/replies";
import { formatDateTime } from "@/lib/format";
import type { Reply } from "@/db/schema";

/**
 * 游客回复列表（后台评论 / 留言管理共用）。
 * 游客回复存在 replies 表，与博主回复字段（reply/replied_at）分开；
 * 这里只负责展示与删除，权限由 deleteVisitorReply 内的 requireAdmin() 保证。
 */
export default function VisitorReplyList({
  replies,
  label = "游客回复",
}: {
  replies: Reply[];
  label?: string;
}) {
  if (!replies.length) return null;

  return (
    <div className="mt-3 rounded-xl border border-ink-700/50 bg-ink-900/40 px-4 py-3">
      <p className="mb-2 text-[11px] tracking-wide text-fg-faint">
        {label}（{replies.length}）
      </p>
      <ul className="space-y-2.5">
        {replies.map((reply) => (
          <li key={reply.id} className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="mb-0.5 flex items-center gap-1.5 text-[11px] text-fg-faint">
                <Avatar
                  name={reply.name}
                  avatarUrl={reply.avatar_data ?? ""}
                  size={18}
                />
                {reply.name}
                <span aria-hidden="true">·</span>
                <span className="font-mono">{formatDateTime(reply.created_at)}</span>
              </p>
              <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-fg-muted">
                {reply.content}
              </p>
            </div>
            <form
              action={deleteVisitorReply}
              className="shrink-0"
              onSubmit={(e) => {
                if (!confirm("确定删除这条游客回复吗？")) e.preventDefault();
              }}
            >
              <input type="hidden" name="replyId" value={reply.id} />
              <button
                type="submit"
                className="text-[11px] text-fg-faint transition-colors hover:text-red-400"
              >
                删除
              </button>
            </form>
          </li>
        ))}
      </ul>
    </div>
  );
}
