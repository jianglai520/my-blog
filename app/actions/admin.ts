"use server";

import { revalidatePath } from "next/cache";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { getServerSupabase, requireAdmin } from "@/lib/server/supabase";
import { getAdminInbox } from "@/lib/admin-data";
import { logger } from "@/lib/logger";
import { embedText } from "@/lib/ai";
import { searchChunks } from "@/lib/rag";
import { postHref } from "@/lib/format";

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

export type IndexActionState = { success: boolean; message: string };

/** 将单篇文章重新加入待索引队列（由 GitHub Actions 定时任务处理，不在请求内调用 embedding） */
export async function retryPostIndex(postId: number): Promise<IndexActionState> {
  try {
    await requireAdmin();
  } catch {
    return { success: false, message: "无权限执行此操作" };
  }
  if (!Number.isInteger(postId) || postId <= 0) {
    return { success: false, message: "文章 ID 不合法" };
  }

  const supabase = await getServerSupabase();
  const { error } = await supabase
    .from("posts")
    .update({ index_status: "pending", index_error: null })
    .eq("id", postId)
    .eq("status", "published");

  if (error) {
    logger.error("重置文章索引状态失败:", error.message);
    return { success: false, message: "操作失败，请稍后重试" };
  }

  revalidatePath("/admin");
  return { success: true, message: "已加入待索引队列，定时任务将自动处理" };
}

/** 将所有失败文章重新加入待索引队列 */
export async function retryAllFailedIndexes(): Promise<IndexActionState> {
  try {
    await requireAdmin();
  } catch {
    return { success: false, message: "无权限执行此操作" };
  }

  const supabase = await getServerSupabase();
  const { data, error } = await supabase
    .from("posts")
    .update({ index_status: "pending", index_error: null })
    .eq("status", "published")
    .eq("index_status", "failed")
    .select("id");

  if (error) {
    logger.error("批量重置索引状态失败:", error.message);
    return { success: false, message: "操作失败，请稍后重试" };
  }

  revalidatePath("/admin");
  const count = data?.length ?? 0;
  return {
    success: true,
    message: count > 0 ? `已将 ${count} 篇文章加入待索引队列` : "没有失败的文章",
  };
}


export type RetrievalTestChunk = {
  postId: number;
  title: string;
  href: string;
  content: string;
  chunkIndex: number;
  similarity: number;
  keywordScore: number;
  source: "vector" | "keyword" | "hybrid";
};

export type RetrievalModeResult = {
  elapsedMs: number;
  chunks: RetrievalTestChunk[];
};

export type RetrievalTestResult = {
  success: boolean;
  message?: string;
  embeddingMs?: number;
  totalMs?: number;
  modes?: {
    hybrid: RetrievalModeResult;
    vector: RetrievalModeResult;
    keyword: RetrievalModeResult;
  };
};

/**
 * 后台检索测试：只做问题向量化 + 混合/仅向量/仅关键词三种检索，不调用 DeepSeek。
 * 每次测试消耗 1 次 bge-m3 embedding（硅基流动免费模型），仅博主手动触发。
 */
export async function testRetrieval(question: string): Promise<RetrievalTestResult> {
  try {
    await requireAdmin();
  } catch {
    return { success: false, message: "无权限执行此操作" };
  }

  const q = String(question ?? "").trim();
  if (!q) return { success: false, message: "请输入测试问题" };
  if (q.length > 200) return { success: false, message: "问题请控制在 200 字以内" };

  const startedAt = performance.now();
  try {
    const embeddingStart = performance.now();
    const embedding = await embedText(q);
    const embeddingMs = Math.round(performance.now() - embeddingStart);

    const mapChunks = (chunks: Awaited<ReturnType<typeof searchChunks>>) =>
      chunks.map((chunk) => ({
        postId: chunk.post_id,
        title: chunk.title,
        href: postHref({ id: chunk.post_id, slug: chunk.slug }),
        content: chunk.content,
        chunkIndex: chunk.chunk_index,
        similarity: Math.round(chunk.similarity * 1000) / 1000,
        keywordScore: Math.round(chunk.keyword_score * 1000) / 1000,
        source: chunk.source,
      }));

    const runMode = async (mode: "hybrid" | "vector" | "keyword") => {
      const start = performance.now();
      const chunks = await searchChunks(embedding, q, 5, mode);
      return {
        elapsedMs: Math.round(performance.now() - start),
        chunks: mapChunks(chunks),
      };
    };

    const [hybrid, vector, keyword] = await Promise.all([
      runMode("hybrid"),
      runMode("vector"),
      runMode("keyword"),
    ]);

    return {
      success: true,
      embeddingMs,
      totalMs: Math.round(performance.now() - startedAt),
      modes: { hybrid, vector, keyword },
    };
  } catch (error) {
    logger.error("检索测试失败:", error);
    return {
      success: false,
      message: "检索失败，请检查向量化密钥（EMBEDDING_API_KEY）或稍后重试",
    };
  }
}


export type AdminChunkRow = {
  index: number;
  length: number;
  content: string;
};

export type AdminChunksResult = {
  success: boolean;
  message?: string;
  chunks?: AdminChunkRow[];
};

/** 后台按需读取某篇文章的分块列表（仅用于查看切块效果） */
export async function getAdminPostChunks(postId: number): Promise<AdminChunksResult> {
  try {
    await requireAdmin();
  } catch {
    return { success: false, message: "无权限执行此操作" };
  }
  if (!Number.isInteger(postId) || postId <= 0) {
    return { success: false, message: "文章 ID 不合法" };
  }

  try {
    const result = await db.execute(sql`
      select chunk_index, content
      from article_chunks
      where post_id = ${postId}
      order by chunk_index asc
    `);
    const rows = (result.rows ?? []) as { chunk_index: number | string; content: string }[];
    return {
      success: true,
      chunks: rows.map((row) => ({
        index: Number(row.chunk_index),
        length: String(row.content).length,
        content: String(row.content),
      })),
    };
  } catch (error) {
    logger.error("读取文章分块失败:", error);
    return { success: false, message: "读取分块失败，请稍后重试" };
  }
}
