"use server";

import { requireAdmin } from "@/lib/server/supabase";
import { getAdminInbox } from "@/lib/admin-data";

/**
 * 按需加载完整收件箱（评论 / 留言 / 私信）。
 * 只有博主进入「互动收件箱」视图时才调用，避免首次进入后台就加载全部互动数据。
 */
export async function loadAdminInbox() {
  await requireAdmin();
  return getAdminInbox();
}
