import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AdminClient from "./AdminClient";
import { resolveAdminRoute, type AdminPost } from "./shared";
import { requireAdmin } from "@/lib/server/supabase";
import { getSiteSettings } from "@/lib/site";
import { getStorageUsage } from "@/lib/storage";
import {
  getAdminIndexOverview,
  getAdminLiveMetrics,
  getAdminPendingInbox,
  getAdminPostsAndCounts,
} from "@/lib/admin-data";

export const metadata: Metadata = {
  title: "后台管理",
  robots: { index: false, follow: false },
};

// 后台始终读最新数据，不做静态缓存
export const dynamic = "force-dynamic";

/** 后台首屏数据：收件箱只取待处理样本，完整数据进入收件箱时再按需加载 */
async function loadAdminData() {
  const [postsAndCounts, siteSettings, storageUsage, pendingInbox, live, indexOverview] =
    await Promise.all([
      getAdminPostsAndCounts(),
      getSiteSettings(),
      getStorageUsage(),
      getAdminPendingInbox(),
      getAdminLiveMetrics(),
      getAdminIndexOverview(),
    ]);

  return {
    ...postsAndCounts,
    siteSettings,
    storageUsage,
    pendingInbox,
    live,
    indexOverview,
  };
}

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const { tab: rawTab } = await searchParams;
  const initialRoute = resolveAdminRoute(rawTab);

  // 鉴权与数据并行：数据查询不等认证完成，认证失败时直接丢弃结果
  const dataPromise = loadAdminData();
  dataPromise.catch(() => {}); // 防止 redirect 时出现未处理的 rejection

  const admin = await requireAdmin().catch(() => null);
  if (!admin) redirect("/login?next=/admin");

  const data = await dataPromise;

  // 列表不传正文；编辑时由 getPostContent 按需取
  const adminPosts = data.posts.map((post) => ({
    ...post,
    author_id: null,
    content: "",
  })) as AdminPost[];

  return (
    <AdminClient
      userEmail={admin.email}
      posts={adminPosts}
      pendingInbox={data.pendingInbox}
      siteSettings={data.siteSettings}
      storageUsage={data.storageUsage}
      visitStats={data.live.visitStats}
      totalViews={data.live.totalViews}
      indexOverview={data.indexOverview}
      initialTab={initialRoute.tab}
      initialInboxTab={initialRoute.inboxTab}
      initialShowcaseTab={initialRoute.showcaseTab}
      counts={data.counts}
    />
  );
}
