"use client";

import Avatar from "@/app/components/Avatar";
import { deleteVisitorReply } from "@/app/actions/replies";
import { formatDateTime } from "@/lib/format";
import type { Reply } from "@/db/schema";
import { ConfirmDeleteButton } from "./ui";

/**
 * 游客回复列表（后台评论 / 留言管理共用）。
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
    <div className="mt-3 rounded-xl border border-ink-700/60 bg-ink-900/45 px-4 py-3">
      <p className="mb-2 text-[11px] font-medium tracking-wide text-fg-faint">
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
                <span className="font-medium text-fg-muted">{reply.name}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{formatDateTime(reply.created_at)}</span>
              </p>
              <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-fg-muted">
                {reply.content}
              </p>
            </div>
            <ConfirmDeleteButton
              title={`删除 ${reply.name} 的这条回复？`}
              fieldName="replyId"
              fieldValue={reply.id}
              action={deleteVisitorReply}
              successMessage="回复已删除"
              iconOnly
              className="shrink-0 rounded-lg p-1.5 text-fg-faint transition-colors hover:bg-red-500/10 hover:text-red-400"
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
