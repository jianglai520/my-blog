import type { Post } from "@/lib/posts";
import type { Comment, GuestbookMessage, Reply } from "@/db/schema";

/** 后台共用输入框样式（适配深浅色与柔和焦点光晕） */
export const inputCls =
  "admin-input w-full rounded-lg border border-ink-600/80 bg-ink-800/75 px-3.5 py-2.5 text-sm text-fg placeholder:text-fg-faint";

/** 后台共用小号输入框样式 */
export const compactInputCls =
  "admin-input w-full rounded-lg border border-ink-600/80 bg-ink-800/75 px-3 py-2 text-sm text-fg placeholder:text-fg-faint";

/** 后台主按钮样式 */
export const btnPrimaryCls =
  "inline-flex items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-brand-600 to-brand-500 px-4 py-2 text-sm font-medium text-white shadow-sm transition-all hover:from-brand-500 hover:to-glow-400 disabled:cursor-not-allowed disabled:opacity-50";

/** 后台次级按钮样式 */
export const btnSecondaryCls =
  "inline-flex items-center justify-center gap-1.5 rounded-lg border border-ink-600 bg-ink-800/50 px-3.5 py-2 text-sm font-medium text-fg-muted transition-colors hover:border-brand-400/50 hover:text-fg disabled:cursor-not-allowed disabled:opacity-45";

/** 后台紧凑次级按钮（行内操作 / 工具条） */
export const btnSecondarySmCls =
  "inline-flex items-center gap-2 rounded-lg border border-ink-600 bg-ink-800/50 px-3 py-1.5 text-xs font-medium text-fg-muted transition-colors hover:border-brand-400/50 hover:text-fg disabled:cursor-not-allowed disabled:opacity-45";

/** 后台危险操作按钮样式 */
export const btnDangerCls =
  "admin-badge-danger inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-opacity hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-45";

/** 后台导航 Tab */
export type AdminTab = "overview" | "posts" | "inbox" | "showcase" | "index" | "settings";
export type InboxSubTab = "comments" | "guestbook" | "messages";
export type ShowcaseSubTab = "projects" | "skills";

export type AdminCounts = {
  posts: number;
  comments: number;
  guestbook: number;
  messages: number;
  /** 未回复、未处理且非博主的评论数 */
  pendingComments: number;
  /** 未回复、未处理且非博主的留言数 */
  pendingGuestbook: number;
  /** 未标记已处理的私信数 */
  pendingMessages: number;
};

/** 从 `?tab=` 参数解析后台初始视图（服务端页面与浏览器前进/后退共用） */
export function resolveAdminRoute(rawTab?: string | null): {
  tab: AdminTab;
  inboxTab?: InboxSubTab;
  showcaseTab?: ShowcaseSubTab;
} {
  switch (rawTab) {
    case "posts":
      return { tab: "posts" };
    case "inbox":
    case "comments":
      return { tab: "inbox", inboxTab: "comments" };
    case "guestbook":
      return { tab: "inbox", inboxTab: "guestbook" };
    case "messages":
      return { tab: "inbox", inboxTab: "messages" };
    case "showcase":
    case "projects":
      return { tab: "showcase", showcaseTab: "projects" };
    case "skills":
      return { tab: "showcase", showcaseTab: "skills" };
    case "index":
      return { tab: "index" };
    case "settings":
      return { tab: "settings" };
    case "overview":
    default:
      return { tab: "overview" };
  }
}

/** 后台文章类型（带标签嵌套） */
export type AdminPost = Post & { post_tags?: { tag: { name: string } }[] };

/** 后台评论 / 留言：附带游客回复，供管理端展示与删除 */
export type AdminComment = Comment & { replies: Reply[] };
export type AdminGuestbookMessage = GuestbookMessage & { replies: Reply[] };

/** 清理历史前缀 emoji，让服务端返回的提示文案在 Toast 中更利落 */
export function cleanActionMessage(msg: string): string {
  return msg.replace(/^[✅❌⚠️💾🚀📝]+\s*/, "").trim();
}
