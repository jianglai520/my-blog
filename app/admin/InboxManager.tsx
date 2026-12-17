"use client";

import { Mail, MessageSquare, MessagesSquare, Loader2 } from "lucide-react";
import type { Message } from "@/db/schema";
import CommentManager from "./CommentManager";
import GuestbookManager from "./GuestbookManager";
import MessageManager from "./MessageManager";
import type {
  AdminComment,
  AdminCounts,
  AdminGuestbookMessage,
  AdminPost,
  InboxSubTab,
} from "./shared";

/**
 * 互动收件箱：集中切换「文章评论 / 留言板 / 站内私信」，展示总条数与待回复数。
 * 数据在进入收件箱时按需加载；加载期间用服务端计数先展示标签与徽标。
 */
export default function InboxManager({
  activeTab,
  onTabChange,
  comments,
  posts,
  guestbookMessages,
  messages,
  counts,
  loading = false,
}: {
  activeTab: InboxSubTab;
  onTabChange: (next: InboxSubTab) => void;
  comments: AdminComment[];
  posts: AdminPost[];
  guestbookMessages: AdminGuestbookMessage[];
  messages: Message[];
  counts: AdminCounts;
  loading?: boolean;
}) {
  const subTabs: {
    key: InboxSubTab;
    label: string;
    total: number;
    pending?: number;
    icon: typeof MessageSquare;
  }[] = [
    {
      key: "comments",
      label: "文章评论",
      total: counts.comments,
      pending: counts.pendingComments,
      icon: MessageSquare,
    },
    {
      key: "guestbook",
      label: "留言板",
      total: counts.guestbook,
      pending: counts.pendingGuestbook,
      icon: MessagesSquare,
    },
    {
      key: "messages",
      label: "站内私信",
      total: counts.messages,
      pending: counts.pendingMessages,
      icon: Mail,
    },
  ];

  return (
    <div className="space-y-6">
      {/* 二级分段导航 */}
      <div className="admin-panel flex flex-wrap gap-2 rounded-xl p-1.5 sm:inline-flex">
        {subTabs.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => onTabChange(item.key)}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
                active ? "admin-badge-accent shadow-sm" : "text-fg-muted hover:text-fg"
              }`}
            >
              <Icon size={16} />
              <span>{item.label}</span>
              <span className="font-mono text-xs opacity-75">{item.total}</span>
              {item.pending != null && item.pending > 0 && (
                <span className="admin-badge-warn rounded-full px-1.5 py-0.5 font-mono text-xs leading-none">
                  {item.pending} 待处理
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="admin-panel rounded-2xl p-5 sm:p-7">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-fg-faint">
            <Loader2 size={16} className="animate-spin" />
            正在加载收件箱…
          </div>
        ) : (
          <>
            {activeTab === "comments" && (
              <CommentManager comments={comments} posts={posts} />
            )}
            {activeTab === "guestbook" && (
              <GuestbookManager messages={guestbookMessages} />
            )}
            {activeTab === "messages" && <MessageManager messages={messages} />}
          </>
        )}
      </div>
    </div>
  );
}
