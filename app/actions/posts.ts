"use server";

import { revalidatePath, updateTag } from "next/cache";
import { getServerSupabase, requireAdmin } from "@/lib/server/supabase";
import { postSchema, type PostFormInput } from "@/lib/validations/posts";
import { slugify, readingMinutes, countWords } from "@/lib/format";
import { deletePostChunks } from "@/lib/rag";
import { logger } from "@/lib/logger";

export type PostFormState = {
  message: string;
  success: boolean;
};

/** 解析表单并统一校验（返回错误消息或解析后的数据） */
function parseForm(formData: FormData):
  | { ok: true; data: PostFormInput }
  | { ok: false; message: string } {
  const parsed = postSchema.safeParse({
    title: String(formData.get("title") || ""),
    slug: String(formData.get("slug") || ""),
    excerpt: String(formData.get("excerpt") || ""),
    coverImage: String(formData.get("coverImage") || ""),
    content: String(formData.get("content") || ""),
    status: String(formData.get("status") || "published"),
    tags: String(formData.get("tags") || ""),
  });

  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return { ok: false, message: `❌ ${first?.message || "输入不合法"}` };
  }
  return { ok: true, data: parsed.data };
}

/**
 * slug 唯一化：若候选 slug 已被其他文章占用，自动追加 -2、-3… 后缀。
 * 避免自动生成的 slug（slugify 基于标题）与已有文章冲突报 23505。
 * 返回最终唯一 slug；excludeId 用于编辑时排除自身。
 */
async function ensureUniqueSlug(
  supabase: Awaited<ReturnType<typeof getServerSupabase>>,
  slug: string,
  excludeId?: number,
): Promise<string> {
  let candidate = slug;
  let i = 2;
  for (;;) {
    const { data } = await supabase
      .from("posts")
      .select("id")
      .eq("slug", candidate)
      .maybeSingle();
    const taken = data && data.id !== excludeId;
    if (!taken) return candidate;
    candidate = `${slug}-${i++}`;
  }
}

/**
 * 同步文章的标签关联（tags + post_tags）。
 * 输入逗号分隔的标签名（自动去重）；不存在则创建（slug 冲突自动加后缀）；
 * 先清空旧关联再插入新关联。
 */
async function syncPostTags(
  supabase: Awaited<ReturnType<typeof getServerSupabase>>,
  postId: number,
  tagsInput: string,
): Promise<void> {
  const names = [...new Set(tagsInput.split(/[,，]/).map((t) => t.trim()).filter(Boolean))];

  if (names.length === 0) {
    await supabase.from("post_tags").delete().eq("post_id", postId);
    return;
  }

  // 生成唯一 slug（避免不同名称 slugify 后撞车）
  const slugs = names.map((n) => slugify(n)).filter(Boolean);
  const { data: existing } = await supabase.from("tags").select("slug").in("slug", slugs);
  const taken = new Set((existing ?? []).map((t: { slug: string }) => t.slug));
  const rows = names.map((name) => {
    const base = slugify(name);
    let s = base;
    let i = 2;
    while (taken.has(s)) s = `${base}-${i++}`;
    taken.add(s);
    return { name, slug: s };
  });

  // 只插入新标签（name 已存在的忽略，保留原 slug）
  await supabase.from("tags").upsert(rows, { onConflict: "name", ignoreDuplicates: true });

  // 取所有相关 tag id 后重建关联
  const { data: tagRows } = await supabase.from("tags").select("id").in("name", names);
  if (!tagRows?.length) return;

  await supabase.from("post_tags").delete().eq("post_id", postId);
  const { error } = await supabase
    .from("post_tags")
    .insert(tagRows.map((t: { id: number }) => ({ post_id: postId, tag_id: t.id })));
  if (error) logger.error("同步标签失败:", error.message);
}

/** 发布新文章：zod 校验 → 博主鉴权 → 写库 → 同步索引/标签 → 刷新缓存 */
export async function createPost(
  _prev: PostFormState,
  formData: FormData
): Promise<PostFormState> {
  const parsed = parseForm(formData);
  if (!parsed.ok) return { message: parsed.message, success: false };

  try {
    let admin;
    try {
      admin = await requireAdmin();
    } catch (e) {
      return {
        message: `❌ ${e instanceof Error ? e.message : "无权限执行此操作"}`,
        success: false,
      };
    }

    const { title, slug, excerpt, coverImage, content, status, tags } = parsed.data;
    const supabase = await getServerSupabase();
    const finalSlug = slug ? await ensureUniqueSlug(supabase, slug) : null;
    const { data: created, error } = await supabase
      .from("posts")
      .insert({
        title,
        slug: finalSlug,
        excerpt: excerpt || null,
        cover_image: coverImage || null,
        content,
        reading_minutes: readingMinutes(content),
        word_count: countWords(content),
        status,
        published: status === "published",
        author_id: admin.id,
        // 发布/编辑只标记待索引，embedding 由后台定时任务批量处理（发布不再等待外部 API）
        index_status: status === "published" ? "pending" : "done",
      })
      .select("id")
      .single();

    if (error) {
      return { message: `❌ 发布失败：${error.message}`, success: false };
    }

    await syncPostTags(supabase, created.id, tags ?? "");

    // 草稿不影响任何公开页面：只刷新后台列表；
    // 只有发布态才失效首页/分页/标签/归档/sitemap，避免无意义的 ISR 写入。
    if (status === "published") {
      revalidatePath("/");
      revalidatePath("/page/[page]", "page");
      revalidatePath("/tags/[slug]", "page");
      revalidatePath("/tags/[slug]/page/[page]", "page");
      revalidatePath("/archives");
      revalidatePath("/sitemap.xml");
      updateTag("posts");
    }
    revalidatePath("/admin");
    return {
      message: status === "published" ? "✅ 发布成功！" : "✅ 草稿已保存！",
      success: true,
    };
  } catch (e) {
    // 兜底：任何异常都转为错误消息，绝不抛给前端（否则 action reject → 表单闪回）
    logger.error("createPost 异常:", e);
    return {
      message: `❌ 发布失败：${e instanceof Error ? e.message : "未知错误，请稍后重试"}`,
      success: false,
    };
  }
}

/** 编辑已有文章（含草稿续写 / 发布）：校验 → 博主鉴权 → 更新 → 同步索引/标签 → 刷新缓存 */
export async function updatePost(
  _prev: PostFormState,
  formData: FormData
): Promise<PostFormState> {
  const postId = Number(formData.get("postId"));
  if (!Number.isFinite(postId) || postId <= 0) {
    return { message: "❌ 文章 ID 不合法", success: false };
  }

  const parsed = parseForm(formData);
  if (!parsed.ok) return { message: parsed.message, success: false };

  try {
    try {
      await requireAdmin();
    } catch (e) {
      return {
        message: `❌ ${e instanceof Error ? e.message : "无权限执行此操作"}`,
        success: false,
      };
    }

    const { title, slug, excerpt, coverImage, content, status, tags } = parsed.data;
    const supabase = await getServerSupabase();
    // 记录更新前状态：用于判断“已发布 → 草稿”这种需要清理公开页面的情况
    const { data: before } = await supabase
      .from("posts")
      .select("id, slug, status")
      .eq("id", postId)
      .maybeSingle();
    const finalSlug = slug ? await ensureUniqueSlug(supabase, slug, postId) : null;
    const { data: updated, error } = await supabase
      .from("posts")
      .update({
        title,
        slug: finalSlug,
        excerpt: excerpt || null,
        cover_image: coverImage || null,
        content,
        reading_minutes: readingMinutes(content),
        word_count: countWords(content),
        status,
        published: status === "published",
        // 编辑后标记待索引，embedding 由后台定时任务批量处理
        index_status: status === "published" ? "pending" : "done",
      })
      .eq("id", postId)
      .select("id, slug, status")
      .maybeSingle();

    if (error) {
      return { message: `❌ 保存失败：${error.message}`, success: false };
    }

    await syncPostTags(supabase, postId, tags ?? "");

    // 公开页面只在「当前发布」或「原本已发布（下架）」时需要失效。
    // 草稿之间的保存不影响公开页面，只刷新后台列表。
    const affectsPublic = status === "published" || before?.status === "published";
    if (affectsPublic) {
      revalidatePath("/");
      revalidatePath("/page/[page]", "page");
      revalidatePath("/tags/[slug]", "page");
      revalidatePath("/tags/[slug]/page/[page]", "page");
      revalidatePath("/archives");
      revalidatePath("/sitemap.xml");
      updateTag("posts");

      // 兼容旧数字 id 链接；slug 变更时新旧路径都失效
      const beforeIdentifier = before
        ? before.slug && !/^\d+$/.test(before.slug)
          ? before.slug
          : String(before.id)
        : null;
      const afterIdentifier = updated
        ? updated.slug && !/^\d+$/.test(updated.slug)
          ? updated.slug
          : String(updated.id)
        : null;

      if (beforeIdentifier) revalidatePath(`/posts/${beforeIdentifier}`);
      if (afterIdentifier && afterIdentifier !== beforeIdentifier) {
        revalidatePath(`/posts/${afterIdentifier}`);
      }
    }
    revalidatePath("/admin");
    return {
      message: status === "published" ? "✅ 已发布！" : "✅ 草稿已更新！",
      success: true,
    };
  } catch (e) {
    // 兜底：任何异常都转为错误消息，绝不抛给前端
    logger.error("updatePost 异常:", e);
    return {
      message: `❌ 保存失败：${e instanceof Error ? e.message : "未知错误，请稍后重试"}`,
      success: false,
    };
  }
}

/** 删除文章：博主鉴权 → 删除 → 刷新缓存 */
export async function deletePost(formData: FormData): Promise<void> {
  const postId = Number(formData.get("postId"));
  if (!Number.isFinite(postId) || postId <= 0) return;

  try {
    await requireAdmin();
  } catch {
    return; // 非博主：静默拒绝
  }

  try {
    const supabase = await getServerSupabase();
    // 先删该文章下的游客回复 + 评论 + AI 索引分块（外键已级联，此处为应用层兜底保险）
    const { data: commentRows } = await supabase
      .from("comments")
      .select("id")
      .eq("post_id", postId);
    const commentIds = (commentRows ?? []).map((row) => row.id);
    if (commentIds.length) {
      await supabase
        .from("replies")
        .delete()
        .eq("target_type", "comment")
        .in("target_id", commentIds);
    }
    await supabase.from("comments").delete().eq("post_id", postId);
    await deletePostChunks(supabase, postId);
    const { error } = await supabase.from("posts").delete().eq("id", postId);
    if (error) {
      logger.error("删除文章失败:", error);
      return;
    }

    revalidatePath("/admin");
    revalidatePath("/");
    revalidatePath("/page/[page]", "page");
    revalidatePath("/tags/[slug]", "page");
    revalidatePath("/tags/[slug]/page/[page]", "page");
    revalidatePath("/archives");
    revalidatePath("/sitemap.xml");
    updateTag("posts");
  } catch (e) {
    logger.error("deletePost 异常:", e);
  }
}

/** 批量删除文章（仅博主）：先删评论（兜底）再删文章，一次刷新缓存 */
export async function batchDeletePosts(ids: number[]): Promise<void> {
  if (!ids.length) return;

  try {
    await requireAdmin();
  } catch {
    return; // 非博主：静默拒绝
  }

  const supabase = await getServerSupabase();
  // 先清理这些文章下的游客回复，再删评论与文章
  const { data: commentRows } = await supabase
    .from("comments")
    .select("id")
    .in("post_id", ids);
  const commentIds = (commentRows ?? []).map((row) => row.id);
  if (commentIds.length) {
    await supabase
      .from("replies")
      .delete()
      .eq("target_type", "comment")
      .in("target_id", commentIds);
  }
  await supabase.from("comments").delete().in("post_id", ids);
  const { error } = await supabase.from("posts").delete().in("id", ids);
  if (error) {
    logger.error("批量删除文章失败:", error);
    return;
  }

  revalidatePath("/admin");
  revalidatePath("/");
  revalidatePath("/page/[page]", "page");
  revalidatePath("/tags/[slug]", "page");
  revalidatePath("/tags/[slug]/page/[page]", "page");
  revalidatePath("/archives");
  revalidatePath("/sitemap.xml");
  updateTag("posts");
}

export type PinState = { success: boolean; message: string };

/** 置顶 / 取消置顶（仅博主）：更新 pinned 并刷新首页缓存 */
export async function togglePin(formData: FormData): Promise<PinState> {
  const postId = Number(formData.get("postId"));
  const pinned = String(formData.get("pinned")) === "true";
  if (!Number.isFinite(postId) || postId <= 0) {
    return { success: false, message: "文章 ID 不合法" };
  }

  try {
    await requireAdmin();
  } catch (e) {
    return {
      success: false,
      message: e instanceof Error ? e.message : "无权限执行此操作",
    };
  }

  try {
    const supabase = await getServerSupabase();
    let query = supabase.from("posts").update({ pinned }).eq("id", postId);
    // 只有已发布文章才允许置顶；取消置顶不受 status 限制
    if (pinned) query = query.eq("status", "published");
    const { data, error } = await query.select("id").maybeSingle();

    if (error) {
      logger.error("置顶操作失败:", error);
      return { success: false, message: error.message };
    }
    if (!data) {
      return {
        success: false,
        message: pinned ? "仅已发布文章可置顶" : "文章不存在",
      };
    }

    revalidatePath("/");
    revalidatePath("/page/[page]", "page");
    revalidatePath("/tags/[slug]", "page");
    revalidatePath("/tags/[slug]/page/[page]", "page");
    revalidatePath("/admin");
    updateTag("posts");
    return { success: true, message: pinned ? "已置顶" : "已取消置顶" };
  } catch (e) {
    logger.error("togglePin 异常:", e);
    return {
      success: false,
      message: e instanceof Error ? e.message : "操作失败，请稍后重试",
    };
  }
}

/**
 * 后台编辑时按需读取正文。
 * 列表只传元数据，避免一次性把所有文章全文发给客户端。
 */
export async function getPostContent(postId: number): Promise<string | null> {
  if (!Number.isFinite(postId) || postId <= 0) return null;

  try {
    await requireAdmin();
  } catch {
    return null;
  }

  const supabase = await getServerSupabase();
  const { data, error } = await supabase
    .from("posts")
    .select("content")
    .eq("id", postId)
    .maybeSingle();

  if (error || !data) return null;
  return typeof data.content === "string" ? data.content : "";
}
