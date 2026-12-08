"use server";

import { headers } from "next/headers";
import { revalidatePath, updateTag } from "next/cache";
import { getServerSupabase, requireAdmin } from "@/lib/server/supabase";
import { getClientIp, hashIp } from "@/lib/server/ip";
import { checkRateLimit } from "@/lib/server/rate-limit";
import { replySchema } from "@/lib/validations/replies";
import { logger } from "@/lib/logger";

export type ReplyFormState = {
  message: string;
  success: boolean;
};

const RATE_LIMIT_MAX = 3;
const RATE_LIMIT_WINDOW_SECONDS = 60;

/**
 * 游客回复评论 / 留言。
 * - 按 IP 哈希限流（3 次/分）
 * - 与博主回复分开存 `replies` 表，前端不会显示成「博主回复」
 * - 头像随回复以 data URL 存 DB，不开放匿名 Storage 写
 */
export async function createReply(
  _prev: ReplyFormState,
  formData: FormData,
): Promise<ReplyFormState> {
  const ipHash = hashIp(getClientIp(await headers()));
  const allowed = await checkRateLimit(
    "replies",
    ipHash,
    RATE_LIMIT_MAX,
    RATE_LIMIT_WINDOW_SECONDS,
  ).catch((error) => {
    logger.error("回复限流检查失败:", error);
    return true;
  });

  if (!allowed) {
    return { message: "❌ 回复太频繁了，请稍后再试", success: false };
  }

  const supabase = await getServerSupabase();

  const parsed = replySchema.safeParse({
    targetType: String(formData.get("targetType") || ""),
    targetId: formData.get("targetId"),
    identifier: String(formData.get("identifier") || ""),
    name: String(formData.get("name") || ""),
    avatarData: String(formData.get("avatarData") || ""),
    content: String(formData.get("content") || ""),
  });

  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return { message: `❌ ${first?.message || "输入不合法"}`, success: false };
  }

  const { targetType, targetId, identifier, name, avatarData, content } = parsed.data;

  const { error } = await supabase.from("replies").insert({
    target_type: targetType,
    target_id: targetId,
    name,
    avatar_data: avatarData || null,
    content,
    ip: ipHash,
  });

  if (error) {
    logger.error("发表回复失败:", error);
    return { message: "❌ 回复失败，请稍后重试", success: false };
  }

  if (targetType === "comment") {
    if (identifier) revalidatePath(`/posts/${identifier}`);
    revalidatePath("/");
    updateTag("comments");
  } else {
    revalidatePath("/guestbook");
  }

  return { message: "✅ 回复成功", success: true };
}

/**
 * 博主删除游客回复（后台管理）。
 * 先读取 target 以便主动失效对应页面；非博主静默拒绝。
 */
export async function deleteVisitorReply(formData: FormData): Promise<void> {
  const replyId = Number(formData.get("replyId"));
  if (!Number.isFinite(replyId) || replyId <= 0) return;

  try {
    await requireAdmin();
  } catch {
    return;
  }

  const supabase = await getServerSupabase();

  const { data: reply, error: readError } = await supabase
    .from("replies")
    .select("target_type, target_id")
    .eq("id", replyId)
    .maybeSingle();

  if (readError || !reply) {
    if (readError) logger.error("读取待删除回复失败:", readError.message);
    return;
  }

  const { error } = await supabase.from("replies").delete().eq("id", replyId);
  if (error) {
    logger.error("删除游客回复失败:", error.message);
    return;
  }

  if (reply.target_type === "guestbook") {
    revalidatePath("/guestbook");
  } else if (reply.target_type === "comment") {
    revalidatePath("/");
    updateTag("comments");

    // 主动失效对应文章页，避免删除后页面仍显示旧回复
    const { data: comment } = await supabase
      .from("comments")
      .select("post_id")
      .eq("id", reply.target_id)
      .maybeSingle();

    if (comment?.post_id) {
      const { data: post } = await supabase
        .from("posts")
        .select("slug, id")
        .eq("id", comment.post_id)
        .maybeSingle();

      if (post) {
        const identifier =
          post.slug && !/^\d+$/.test(post.slug) ? post.slug : String(post.id);
        revalidatePath(`/posts/${identifier}`);
      }
    }
  }

  revalidatePath("/admin");
}
