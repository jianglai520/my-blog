"use server";

import { revalidatePath } from "next/cache";
import { getServerSupabase, requireAdmin } from "@/lib/server/supabase";
import { getAdminInbox } from "@/lib/admin-data";
import { logger } from "@/lib/logger";

/**
 * 按需加载完整收件箱（评论 / 留言 / 私信）。
 * 只有博主进入「互动收件箱」视图时才调用，避免首次进入后台就加载全部互动数据。
 */
export async function loadAdminInbox() {
  await requireAdmin();
  return getAdminInbox();
}

const HANDLED_TABLES = {
  comment: "comments",
  guestbook: "guestbook_messages",
  message: "messages",
} as const;

/**
 * 博主手动标记 / 恢复「已处理」。
 * 待处理 = 未回复且未标记已处理；与回复字段相互独立。
 */
export async function setInboxHandled(formData: FormData): Promise<void> {
  try {
    await requireAdmin();
  } catch {
    return;
  }

  const kind = String(formData.get("kind") ?? "");
  const id = Number(formData.get("id"));
  const handled = String(formData.get("handled") ?? "") === "1";
  const table = HANDLED_TABLES[kind as keyof typeof HANDLED_TABLES];

  if (!table || !Number.isInteger(id) || id <= 0) return;

  const supabase = await getServerSupabase();
  const { error } = await supabase
    .from(table)
    .update({ handled_at: handled ? new Date().toISOString() : null })
    .eq("id", id);

  if (error) {
    logger.error("标记互动已处理失败:", error.message);
    return;
  }

  revalidatePath("/admin");
}
