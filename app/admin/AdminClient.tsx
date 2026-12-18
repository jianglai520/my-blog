"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Database,
  ExternalLink,
  FileText,
  FolderKanban,
  HardDrive,
  Inbox,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  PenSquare,
  Settings,
  Sparkles,
  X,
} from "lucide-react";
import { logout } from "@/app/actions/auth";
import { getPostContent } from "@/app/actions/posts";
import { loadAdminInbox } from "@/app/actions/admin";
import ThemeToggle from "@/app/components/ThemeToggle";
import OverviewPanel from "./OverviewPanel";
import IndexManager from "./IndexManager";
import PostList from "./PostList";
import InboxManager from "./InboxManager";
import SettingsForm from "./SettingsForm";
import {
  resolveAdminRoute,
  type AdminComment,
  type AdminCounts,
  type AdminGuestbookMessage,
  type AdminPost,
  type AdminTab,
  type InboxSubTab,
  type ShowcaseSubTab,
} from "./shared";
import { btnPrimaryCls } from "./shared";
import { AdminToastProvider, useAdminToast } from "./ui";
import type { SiteSettings } from "@/lib/site";
import type { AdminIndexOverview } from "@/lib/admin-data";
import type { VisitStats } from "@/lib/visits";
import type { Message } from "@/db/schema";
import { formatBytes } from "@/lib/format";

/** 懒加载占位：只在对应视图首次打开时短暂出现，避免布局跳动 */
function LazyPlaceholder({ label }: { label: string }) {
  return (
    <div
      aria-busy="true"
      className="admin-panel rounded-2xl p-8 text-sm text-fg-faint"
    >
      {label}
    </div>
  );
}

/**
 * 重组件按需加载：
 * - PostForm → 编辑器（TipTap）是后台最大的依赖
 * - ProjectManager / SkillManager → 只有切到对应 Tab 才下载
 */
const PostForm = dynamic(() => import("./PostForm"), {
  ssr: false,
  loading: () => <LazyPlaceholder label="正在加载专注写作台…" />,
});
const ProjectManager = dynamic(() => import("./ProjectManager"), {
  ssr: false,
  loading: () => <LazyPlaceholder label="正在加载项目管理…" />,
});
const SkillManager = dynamic(() => import("./SkillManager"), {
  ssr: false,
  loading: () => <LazyPlaceholder label="正在加载技能管理…" />,
});

type EditorMode =
  | { kind: "closed" }
  | { kind: "create" }
  | { kind: "edit"; post: AdminPost };

const TAB_META: Record<AdminTab, { title: string; subtitle: string }> = {
  overview: { title: "工作台概览", subtitle: "全站内容指标、AI 索引与待处理事项" },
  posts: { title: "文章管理", subtitle: "筛选、置顶、批量管理与专注写作" },
  inbox: { title: "互动收件箱", subtitle: "集中回复与审核评论、留言板和站内私信" },
  showcase: { title: "项目与技能", subtitle: "维护作品集项目卡片与技能熟练度" },
  index: { title: "AI 索引", subtitle: "文章分块、索引状态与失败重试" },
  settings: { title: "站点与简历", subtitle: "博客基础信息、社交链接与在线简历经历" },
};

export default function AdminClient(props: {
  userEmail: string;
  posts: AdminPost[];
  pendingInbox: {
    comments: AdminComment[];
    guestbook: AdminGuestbookMessage[];
    messages: Message[];
  };
  siteSettings: SiteSettings;
  storageUsage: { files: number; bytes: number };
  visitStats: VisitStats;
  totalViews: number;
  indexOverview: AdminIndexOverview;
  initialTab: AdminTab;
  initialInboxTab?: InboxSubTab;
  initialShowcaseTab?: ShowcaseSubTab;
  counts: AdminCounts;
}) {
  return (
    <AdminToastProvider>
      <AdminWorkspace {...props} />
    </AdminToastProvider>
  );
}

function AdminWorkspace({
  userEmail,
  posts,
  pendingInbox,
  siteSettings,
  storageUsage,
  visitStats,
  totalViews,
  indexOverview,
  initialTab,
  initialInboxTab = "comments",
  initialShowcaseTab = "projects",
  counts,
}: {
  userEmail: string;
  posts: AdminPost[];
  pendingInbox: {
    comments: AdminComment[];
    guestbook: AdminGuestbookMessage[];
    messages: Message[];
  };
  siteSettings: SiteSettings;
  storageUsage: { files: number; bytes: number };
  visitStats: VisitStats;
  totalViews: number;
  indexOverview: AdminIndexOverview;
  initialTab: AdminTab;
  initialInboxTab?: InboxSubTab;
  initialShowcaseTab?: ShowcaseSubTab;
  counts: AdminCounts;
}) {
  const router = useRouter();
  const toast = useAdminToast();
  const [tab, setTab] = useState<AdminTab>(initialTab);
  const [inboxTab, setInboxTab] = useState<InboxSubTab>(initialInboxTab);
  const [showcaseTab, setShowcaseTab] = useState<ShowcaseSubTab>(initialShowcaseTab);
  const [editorMode, setEditorMode] = useState<EditorMode>({ kind: "closed" });
  const [formVersion, setFormVersion] = useState(0);
  const [editLoadingId, setEditLoadingId] = useState<number | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [inbox, setInbox] = useState<{
    comments: AdminComment[];
    guestbook: AdminGuestbookMessage[];
    messages: Message[];
  } | null>(null);

  const isEditorOpen = tab === "posts" && editorMode.kind !== "closed";

  // 待处理 = 未回复且未手动标记已处理的评论/留言 + 未处理的私信
  const pendingInboxCount =
    counts.pendingComments + counts.pendingGuestbook + counts.pendingMessages;

  // 按需加载收件箱：进入收件箱视图或计数变化（操作后 router.refresh）时重新拉取
  useEffect(() => {
    if (tab !== "inbox") return;
    let cancelled = false;
    loadAdminInbox()
      .then((data) => {
        if (!cancelled) setInbox(data);
      })
      .catch(() => {
        if (!cancelled) {
          // 结束 loading，避免一直转圈；切走再回来会重新请求
          setInbox({ comments: [], guestbook: [], messages: [] });
          toast.push("加载收件箱失败，请稍后重试", "error");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [
    tab,
    counts.pendingComments,
    counts.pendingGuestbook,
    counts.pendingMessages,
    counts.comments,
    counts.guestbook,
    counts.messages,
    toast,
  ]);

  // 浏览器前进/后退时同步视图（URL 由 pushState 写入）
  useEffect(() => {
    function onPopState() {
      const raw = new URLSearchParams(window.location.search).get("tab") ?? undefined;
      const route = resolveAdminRoute(raw);
      setTab(route.tab);
      if (route.inboxTab) setInboxTab(route.inboxTab);
      if (route.showcaseTab) setShowcaseTab(route.showcaseTab);
      if (route.tab !== "posts") setEditorMode({ kind: "closed" });
      setMobileNavOpen(false);
    }
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  function syncUrl(nextTab: string) {
    const next = `/admin?tab=${nextTab}`;
    const current = `${window.location.pathname}${window.location.search}`;
    if (current !== next) window.history.pushState(null, "", next);
  }

  function selectTab(next: AdminTab) {
    setTab(next);
    setMobileNavOpen(false);
    if (next !== "posts") setEditorMode({ kind: "closed" });
    syncUrl(next);
  }

  function openNewPost() {
    setTab("posts");
    setEditorMode({ kind: "create" });
    setFormVersion((v) => v + 1);
    setMobileNavOpen(false);
    syncUrl("posts");
  }

  function openInbox(subTab: InboxSubTab) {
    setInboxTab(subTab);
    setTab("inbox");
    setEditorMode({ kind: "closed" });
    setMobileNavOpen(false);
    syncUrl(subTab === "comments" ? "inbox" : subTab);
  }

  function openShowcase(subTab: ShowcaseSubTab) {
    setShowcaseTab(subTab);
    setTab("showcase");
    setEditorMode({ kind: "closed" });
    setMobileNavOpen(false);
    syncUrl(subTab);
  }

  function handleSaved() {
    setEditorMode({ kind: "closed" });
    setFormVersion((v) => v + 1);
    router.refresh();
  }

  async function handleEdit(post: AdminPost) {
    setEditLoadingId(post.id);
    try {
      const content = await getPostContent(post.id);
      if (content == null) {
        toast.push("读取文章正文失败，请检查网络或重新登录", "error");
        return;
      }
      setTab("posts");
      setEditorMode({ kind: "edit", post: { ...post, content } });
      syncUrl("posts");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      toast.push("读取文章正文失败，请稍后重试", "error");
    } finally {
      setEditLoadingId(null);
    }
  }

  const navItems: {
    key: AdminTab;
    label: string;
    icon: typeof LayoutDashboard;
    badge?: number;
    badgeTone?: "warn" | "muted";
  }[] = [
    { key: "overview", label: "工作台概览", icon: LayoutDashboard },
    {
      key: "posts",
      label: "文章管理",
      icon: FileText,
      badge: counts.posts,
      badgeTone: "muted",
    },
    {
      key: "inbox",
      label: "互动收件箱",
      icon: Inbox,
      badge: pendingInboxCount > 0 ? pendingInboxCount : undefined,
      badgeTone: "warn",
    },
    {
      key: "index",
      label: "AI 索引",
      icon: Database,
      badge: indexOverview.summary.failed > 0 ? indexOverview.summary.failed : undefined,
      badgeTone: "warn",
    },
    { key: "showcase", label: "项目与技能", icon: Layers },
    { key: "settings", label: "站点与简历", icon: Settings },
  ];

  const storageLimitBytes = 1024 * 1024 * 1024;
  const storagePct = Math.min(100, Math.round((storageUsage.bytes / storageLimitBytes) * 100));

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between p-4">
      <div>
        {/* 品牌区 */}
        <div className="flex items-center justify-between gap-2 px-1.5 py-1">
          <Link href="/admin" onClick={() => selectTab("overview")} className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-glow-500 text-base font-bold text-white shadow-glow">
              J
            </span>
            <div>
              <p className="text-sm font-bold leading-tight text-fg">jianglai520</p>
              <p className="text-xs text-fg-faint">后台管理</p>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="关闭侧边栏"
            className="rounded-lg p-1.5 text-fg-faint hover:bg-ink-800 hover:text-fg lg:hidden"
          >
            <X size={18} />
          </button>
        </div>

        {/* 主行动按钮 */}
        <button
          type="button"
          onClick={openNewPost}
          className={`${btnPrimaryCls} mt-4 w-full py-2.5`}
        >
          <PenSquare size={16} />
          写新文章
        </button>

        {/* 导航菜单 */}
        <nav aria-label="后台导航" className="mt-6 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => selectTab(item.key)}
                aria-current={active ? "page" : undefined}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? "admin-badge-accent shadow-sm"
                    : "text-fg-muted hover:bg-ink-800/70 hover:text-fg"
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon size={16} />
                  {item.label}
                </span>
                {item.badge != null && (
                  <span
                    className={`rounded-full px-2 py-0.5 font-mono text-xs tabular-nums ${
                      item.badgeTone === "warn"
                        ? "admin-badge-warn"
                        : "bg-ink-800/80 text-fg-faint"
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* 底部存储 + 账号与退出 */}
      <div className="space-y-3 border-t border-ink-700/60 pt-4">
        <div className="admin-card rounded-xl p-3">
          <div className="flex items-center justify-between text-xs text-fg-muted">
            <span className="inline-flex items-center gap-2">
              <HardDrive size={14} className="admin-text-accent" />
              媒体存储
            </span>
            <span className="font-mono text-xs tabular-nums text-fg-faint">
              {storageUsage.files} 个
            </span>
          </div>
          <p className="mt-1 font-mono text-xs font-medium tabular-nums text-fg">
            {formatBytes(storageUsage.bytes)}
          </p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ink-700/70">
            <div
              className="h-full rounded-full bg-gradient-to-r from-brand-500 to-glow-400"
              style={{ width: `${Math.max(storageUsage.bytes > 0 ? 4 : 0, storagePct)}%` }}
            />
          </div>
        </div>

        <div className="px-1">
          <p className="truncate font-mono text-xs text-fg-faint" title={userEmail}>
            {userEmail}
          </p>
        </div>

        <div className="flex items-center justify-between gap-2">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-lg border border-ink-600 px-2.5 py-1.5 text-xs text-fg-muted transition-colors hover:border-brand-400/50 hover:text-fg"
          >
            <ExternalLink size={14} />
            前台
          </Link>
          <div className="flex items-center gap-1">
            <ThemeToggle />
            <form action={logout}>
              <button
                type="submit"
                className="admin-text-danger inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors hover:bg-red-500/10"
              >
                <LogOut size={14} />
                退出登录
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );

  const meta = TAB_META[tab];

  return (
    <div className="admin-shell flex min-h-screen text-fg">
      {/* 桌面固定侧边栏 */}
      <aside className="admin-sidebar hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-64 lg:shrink-0 lg:flex-col lg:border-r">
        {sidebarContent}
      </aside>

      {/* 移动端抽屉侧边栏 */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="presentation"
          onClick={() => setMobileNavOpen(false)}
        >
          <div className="fixed inset-0 bg-black/55 backdrop-blur-sm" />
          <aside
            className="admin-sidebar relative z-10 flex h-full w-72 max-w-[85vw] flex-col border-r shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* 右侧主工作区 */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* 顶部栏（进入专注写作模式时自动让位给编辑器粘性条） */}
        {!isEditorOpen && (
          <header className="sticky top-0 z-30 border-b border-ink-700/60 bg-ink-950/75 px-4 py-3.5 backdrop-blur-xl sm:px-8">
            <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(true)}
                  aria-label="打开导航菜单"
                  className="rounded-lg border border-ink-600 p-2 text-fg-muted hover:text-fg lg:hidden"
                >
                  <Menu size={18} />
                </button>
                <div className="min-w-0">
                  <h1 className="truncate text-lg font-bold text-fg sm:text-xl">
                    {meta.title}
                  </h1>
                  <p className="hidden truncate text-xs text-fg-faint sm:block">
                    {meta.subtitle}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {tab !== "posts" && (
                  <button
                    type="button"
                    onClick={openNewPost}
                    className={`${btnPrimaryCls} px-3.5 py-1.5 text-xs sm:text-sm`}
                  >
                    <PenSquare size={14} />
                    <span className="hidden sm:inline">写新文章</span>
                    <span className="sm:hidden">写文章</span>
                  </button>
                )}
                <Link
                  href="/"
                  className="inline-flex items-center gap-1 rounded-lg border border-ink-600 px-3 py-1.5 text-xs text-fg-muted transition-colors hover:border-brand-400/50 hover:text-fg lg:hidden"
                >
                  <ExternalLink size={14} />
                  前台
                </Link>
              </div>
            </div>
          </header>
        )}

        <div
          className={`mx-auto w-full flex-1 ${
            isEditorOpen
              ? "max-w-7xl px-4 py-4 sm:px-6 lg:px-8"
              : "max-w-6xl px-4 py-6 sm:px-8 sm:py-8"
          }`}
        >
          {tab === "overview" && (
            <OverviewPanel
              posts={posts}
              comments={pendingInbox.comments}
              guestbookMessages={pendingInbox.guestbook}
              messages={pendingInbox.messages}
              pendingCounts={{
                comments: counts.pendingComments,
                guestbook: counts.pendingGuestbook,
                messages: counts.pendingMessages,
              }}
              storageUsage={storageUsage}
              visitStats={visitStats}
              totalViews={totalViews}
              loadingId={editLoadingId}
              onNavigate={selectTab}
              onNewPost={openNewPost}
              onEditPost={handleEdit}
              onOpenInbox={openInbox}
            />
          )}

          {tab === "posts" &&
            (isEditorOpen ? (
              <PostForm
                key={`${editorMode.kind === "edit" ? editorMode.post.id : "new"}-${formVersion}`}
                initial={editorMode.kind === "edit" ? editorMode.post : null}
                onSaved={handleSaved}
                onCancel={() => setEditorMode({ kind: "closed" })}
              />
            ) : (
              <div className="admin-panel rounded-2xl p-5 sm:p-7">
                <PostList
                  posts={posts}
                  onEdit={handleEdit}
                  onCreate={openNewPost}
                  loadingId={editLoadingId}
                />
              </div>
            ))}

          {tab === "inbox" && (
            <InboxManager
              activeTab={inboxTab}
              onTabChange={(next) => {
                setInboxTab(next);
                syncUrl(next === "comments" ? "inbox" : next);
              }}
              comments={inbox?.comments ?? []}
              posts={posts}
              guestbookMessages={inbox?.guestbook ?? []}
              messages={inbox?.messages ?? []}
              counts={counts}
              loading={inbox === null}
            />
          )}

          {tab === "showcase" && (
            <div className="space-y-6">
              {/* 分段开关：项目 / 技能 */}
              <div className="admin-panel inline-flex rounded-xl p-1">
                <button
                  type="button"
                  onClick={() => openShowcase("projects")}
                  className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                    showcaseTab === "projects"
                      ? "admin-badge-accent shadow-sm"
                      : "text-fg-muted hover:text-fg"
                  }`}
                >
                  <FolderKanban size={16} />
                  项目管理
                </button>
                <button
                  type="button"
                  onClick={() => openShowcase("skills")}
                  className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                    showcaseTab === "skills"
                      ? "admin-badge-accent shadow-sm"
                      : "text-fg-muted hover:text-fg"
                  }`}
                >
                  <Sparkles size={16} />
                  技能图谱
                </button>
              </div>

              <div className="admin-panel rounded-2xl p-5 sm:p-7">
                {showcaseTab === "projects" ? (
                  <ProjectManager initialData={siteSettings.projects} />
                ) : (
                  <SkillManager initialData={siteSettings.skills} />
                )}
              </div>
            </div>
          )}

          {tab === "index" && <IndexManager overview={indexOverview} />}

          {tab === "settings" && <SettingsForm settings={siteSettings} />}
        </div>
      </div>
    </div>
  );
}
