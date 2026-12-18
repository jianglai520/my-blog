"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { getServerSupabase, requireAdmin } from "@/lib/server/supabase";
import { getClientIp, hashIp } from "@/lib/server/ip";
import { checkRateLimit } from "@/lib/server/rate-limit";
import { guestbookSchema } from "@/lib/validations/guestbook";
import { getSiteSettings } from "@/lib/site";
import { logger } from "@/lib/logger";

export type GuestbookFormState = {
  message: string;
  success: boolean;
};

/** 限流：同一 IP 在窗口内的最大留言数 */
const RATE_LIMIT_MAX = 3;
const RATE_LIMIT_WINDOW_SECONDS = 60;

/**
 * 发表留言：限流 → zod 校验 → 写库 → 刷新留言板。
 * 匿名可发（与评论一致），仅博主可在后台删除。
 */
export async function createGuestbookMessage(
  _prev: GuestbookFormState,
  formData: FormData
): Promise<GuestbookFormState> {
  // ① 按 IP 哈希限流（防脚本刷留言；不保存明文 IP）
  const ipHash = hashIp(getClientIp(await headers()));
  const allowed = await checkRateLimit(
    "guestbook",
    ipHash,
    RATE_LIMIT_MAX,
    RATE_LIMIT_WINDOW_SECONDS,
  ).catch((error) => {
    logger.error("留言限流检查失败:", error);
    return true;
  });

  if (!allowed) {
    return { message: "❌ 留言太频繁了，请稍后再试", success: false };
  }

  const supabase = await getServerSupabase();

  // ② zod 校验
  const parsed = guestbookSchema.safeParse({
    name: String(formData.get("name") || ""),
    avatarData: String(formData.get("avatarData") || ""),
    content: String(formData.get("content") || ""),
  });

  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return { message: `❌ ${first?.message || "输入不合法"}`, success: false };
  }

  // ③ 写库
  const { error } = await supabase.from("guestbook_messages").insert({
    name: parsed.data.name,
    content: parsed.data.content,
    avatar_data: parsed.data.avatarData || null,
    ip: ipHash,
  });

  if (error) {
    logger.error("发表留言失败:", error);
    return { message: "❌ 留言失败，请稍后重试", success: false };
  }

  revalidatePath("/guestbook");
  revalidatePath("/guestbook/page/[page]", "page");
  return { message: "✅ 留言成功！", success: true };
}

/**
 * 博主主动发布留言（后台“留言板留言”入口）。
 * 与访客留言同表存储，用 is_admin = true 区分，前台据此显示“博主”标识；
 * 昵称取站点设置的博主名，头像由前台按 settings.avatar_url 渲染。
 */
export async function createAdminGuestbookMessage(
  _prev: GuestbookFormState,
  formData: FormData,
): Promise<GuestbookFormState> {
  try {
    await requireAdmin();
  } catch {
    return { message: "❌ 无权限执行此操作", success: false };
  }

  const content = String(formData.get("content") ?? "").trim();
  if (!content) return { message: "❌ 留言内容不能为空", success: false };
  if (content.length > 1000) return { message: "❌ 留言最长 1000 字", success: false };

  // 站点设置读取失败时退化为“博主”，不影响发布
  const settings = await getSiteSettings().catch(() => null);
  const ipHash = hashIp(getClientIp(await headers()));
  const supabase = await getServerSupabase();

  const { error } = await supabase.from("guestbook_messages").insert({
    name: settings?.author_name || "博主",
    content,
    ip: ipHash,
    is_admin: true,
  });

  if (error) {
    logger.error("发布博主留言失败:", error);
    return { message: "❌ 发布失败，请稍后重试", success: false };
  }

  revalidatePath("/guestbook");
  revalidatePath("/guestbook/page/[page]", "page");
  revalidatePath("/admin");
  return { message: "✅ 留言已发布", success: true };
}

export type GuestbookReplyState = {
  message: string;
  success: boolean;
};

/**
 * 博主回复留言。
 * reply 为空字符串时表示清除回复（reply/replied_at 置空）。
 */
export async function replyGuestbookMessage(
  _prev: GuestbookReplyState,
  formData: FormData,
): Promise<GuestbookReplyState> {
  try {
    await requireAdmin();
  } catch {
    return { message: "❌ 无权限执行此操作", success: false };
  }

  const messageId = Number(formData.get("messageId"));
  if (!Number.isFinite(messageId) || messageId <= 0) {
    return { message: "❌ 留言 ID 不合法", success: false };
  }

  const replyText = String(formData.get("reply") ?? "").trim();
  if (replyText.length > 1000) {
    return { message: "❌ 回复最长 1000 字", success: false };
  }

  const supabase = await getServerSupabase();
  const { error } = await supabase
    .from("guestbook_messages")
    .update({
      reply: replyText || null,
      replied_at: replyText ? new Date().toISOString() : null,
    })
    .eq("id", messageId);

  if (error) {
    logger.error("回复留言失败:", error);
    return { message: "❌ 保存失败，请稍后重试", success: false };
  }

  revalidatePath("/guestbook");
  revalidatePath("/guestbook/page/[page]", "page");
  revalidatePath("/admin");
  return {
    message: replyText ? "✅ 回复已保存" : "✅ 回复已清除",
    success: true,
  };
}

/** 删除留言（仅博主）：表单 action，成功后刷新缓存 */
export async function deleteGuestbookMessage(formData: FormData): Promise<void> {
  const messageId = Number(formData.get("messageId"));
  if (!Number.isFinite(messageId) || messageId <= 0) return;

  try {
    await requireAdmin();
  } catch {
    return; // 非博主：静默拒绝
  }

  const supabase = await getServerSupabase();
  // 先清理游客回复，再删留言
  await supabase
    .from("replies")
    .delete()
    .eq("target_type", "guestbook")
    .eq("target_id", messageId);
  const { error } = await supabase.from("guestbook_messages").delete().eq("id", messageId);
  if (error) {
    logger.error("删除留言失败:", error);
    return;
  }

  revalidatePath("/guestbook");
  revalidatePath("/guestbook/page/[page]", "page");
  revalidatePath("/admin");
}
