import "server-only";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  comments,
  guestbookMessages,
  messages,
  posts,
  replies as repliesTable,
  siteVisits,
  type Comment,
  type Reply,
} from "@/db/schema";
import type { VisitStats } from "@/lib/visits";

/**
 * 后台数据读取（Drizzle 直连，一次往返拿完）。
 * 后台鉴权在页面/Server Action 层完成，这里只负责读，避免走多次 Supabase REST。
 */

export type AdminPostRow = {
  id: number;
  slug: string | null;
  title: string;
  excerpt: string | null;
  cover_image: string | null;
  created_at: string;
  published: boolean;
  status: string;
  pinned: boolean;
  view_count: number;
  reading_minutes: number;
  word_count: number;
  index_status: string;
  post_tags: { tag: { name: string } }[];
};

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

type RawPostRow = Omit<AdminPostRow, "post_tags"> & {
  post_tags: { tag: { name: string } }[] | null;
};

/** 文章元数据（不含正文）+ 计数，两个查询并发 */
export async function getAdminPostsAndCounts(): Promise<{
  posts: AdminPostRow[];
  counts: AdminCounts;
}> {
  const [postsResult, countsResult] = await Promise.all([
    db.execute(sql`
      select
        p.id,
        p.slug,
        p.title,
        p.excerpt,
        p.cover_image,
        p.created_at,
        p.published,
        p.status,
        p.pinned,
        p.view_count,
        p.reading_minutes,
        p.word_count,
        p.index_status,
        coalesce(
          json_agg(json_build_object('tag', json_build_object('name', t.name)))
            filter (where t.id is not null),
          '[]'::json
        ) as post_tags
      from posts p
      left join post_tags pt on pt.post_id = p.id
      left join tags t on t.id = pt.tag_id
      group by p.id
      order by p.created_at desc
    `),
    db.execute(sql`
      select
        (select count(*)::int from posts) as posts,
        (select count(*)::int from comments) as comments,
        (select count(*)::int from guestbook_messages) as guestbook,
        (select count(*)::int from messages) as messages,
        (
          select count(*)::int from comments
          where coalesce(btrim(reply), '') = '' and is_admin = false and handled_at is null
        ) as pending_comments,
        (
          select count(*)::int from guestbook_messages
          where coalesce(btrim(reply), '') = '' and is_admin = false and handled_at is null
        ) as pending_guestbook,
        (
          select count(*)::int from messages where handled_at is null
        ) as pending_messages
    `),
  ]);

  const posts = (postsResult.rows ?? []).map((row) => {
    const raw = row as RawPostRow;
    return {
      ...raw,
      id: Number(raw.id),
      view_count: Number(raw.view_count ?? 0),
      reading_minutes: Number(raw.reading_minutes ?? 1),
      word_count: Number(raw.word_count ?? 0),
      index_status: String(raw.index_status ?? "pending"),
      post_tags: raw.post_tags ?? [],
    };
  });

  const countsRow = (countsResult.rows?.[0] ?? {}) as Record<string, unknown>;
  return {
    posts,
    counts: {
      posts: Number(countsRow.posts ?? 0),
      comments: Number(countsRow.comments ?? 0),
      guestbook: Number(countsRow.guestbook ?? 0),
      messages: Number(countsRow.messages ?? 0),
      pendingComments: Number(countsRow.pending_comments ?? 0),
      pendingGuestbook: Number(countsRow.pending_guestbook ?? 0),
      pendingMessages: Number(countsRow.pending_messages ?? 0),
    },
  };
}

/** 完整收件箱：只在进入「互动收件箱」时按需加载（Server Action 调用） */
export async function getAdminInbox(): Promise<{
  comments: (Comment & { replies: Reply[] })[];
  guestbook: ((typeof guestbookMessages.$inferSelect) & { replies: Reply[] })[];
  messages: (typeof messages.$inferSelect)[];
}> {
  const [commentRows, guestbookRows, messageRows, replyRows] = await Promise.all([
    db.select().from(comments).orderBy(desc(comments.created_at)).limit(200),
    db
      .select()
      .from(guestbookMessages)
      .orderBy(desc(guestbookMessages.created_at))
      .limit(200),
    db.select().from(messages).orderBy(desc(messages.created_at)).limit(100),
    // 游客回复量远小于评论/留言本身，一次取回后在内存分组
    db
      .select()
      .from(repliesTable)
      .where(inArray(repliesTable.target_type, ["comment", "guestbook"]))
      .orderBy(asc(repliesTable.created_at))
      .limit(2000),
  ]);

  const byTarget = new Map<string, Reply[]>();
  for (const reply of replyRows) {
    const key = `${reply.target_type}:${reply.target_id}`;
    byTarget.set(key, [...(byTarget.get(key) ?? []), reply]);
  }

  return {
    comments: commentRows.map((comment) => ({
      ...comment,
      replies: byTarget.get(`comment:${comment.id}`) ?? [],
    })),
    guestbook: guestbookRows.map((message) => ({
      ...message,
      replies: byTarget.get(`guestbook:${message.id}`) ?? [],
    })),
    messages: messageRows,
  };
}

/**
 * 概览页只需要少量待处理样本，不加载完整收件箱。
 * 返回结构兼容 OverviewPanel（replies 留空，队列展示用不到）。
 */
export async function getAdminPendingInbox(): Promise<{
  comments: (Comment & { replies: Reply[] })[];
  guestbook: ((typeof guestbookMessages.$inferSelect) & { replies: Reply[] })[];
  messages: (typeof messages.$inferSelect)[];
}> {
  const [commentRows, guestbookRows, messageRows] = await Promise.all([
    db
      .select()
      .from(comments)
      .where(
        and(
          sql`coalesce(btrim(${comments.reply}), '') = ''`,
          eq(comments.is_admin, false),
          sql`${comments.handled_at} is null`,
        ),
      )
      .orderBy(desc(comments.created_at))
      .limit(6),
    db
      .select()
      .from(guestbookMessages)
      .where(
        and(
          sql`coalesce(btrim(${guestbookMessages.reply}), '') = ''`,
          eq(guestbookMessages.is_admin, false),
          sql`${guestbookMessages.handled_at} is null`,
        ),
      )
      .orderBy(desc(guestbookMessages.created_at))
      .limit(6),
    db
      .select()
      .from(messages)
      .where(sql`${messages.handled_at} is null`)
      .orderBy(desc(messages.created_at))
      .limit(6),
  ]);

  return {
    comments: commentRows.map((comment) => ({ ...comment, replies: [] })),
    guestbook: guestbookRows.map((message) => ({ ...message, replies: [] })),
    messages: messageRows,
  };
}

/**
 * 后台概览实时指标：绕过公开页面的 24 小时缓存，只有博主进入后台时才查询。
 */
export async function getAdminLiveMetrics(): Promise<{
  totalViews: number;
  visitStats: VisitStats;
}> {
  const [viewRows, visitResult] = await Promise.all([
    db.select({ n: sql<number>`coalesce(sum(${posts.view_count}), 0)` }).from(posts),
    db.execute(sql`
      select
        (select count(distinct visitor_hash) from ${siteVisits}) as total_uv,
        (
          select count(distinct visitor_hash)
          from ${siteVisits}
          where visit_date = (now() at time zone 'Asia/Shanghai')::date
        ) as today_uv
    `),
  ]);

  const row = visitResult.rows?.[0] as
    | { total_uv?: string | number; today_uv?: string | number }
    | undefined;

  return {
    totalViews: Number(viewRows[0]?.n ?? 0),
    visitStats: {
      totalUv: Number(row?.total_uv ?? 0),
      todayUv: Number(row?.today_uv ?? 0),
    },
  };
}

export type AdminIndexPostRow = {
  id: number;
  title: string;
  index_status: string;
  word_count: number;
  chunk_count: number;
  indexed_at: string | null;
  index_error: string | null;
  created_at: string;
};

export type AdminRagEval = {
  evaluatedAt: string;
  total: number;
  answerable: number;
  refusal: number;
  recall5: number;
  mrr5: number;
  p95Ms: number;
  avgRefusalSimilarity: number;
  misses: { id: string; question: string; expected: number[]; top: number[] }[];
};

function parseRagEval(raw: unknown): AdminRagEval | null {
  try {
    const value = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (!value || typeof value !== "object") return null;
    const v = value as Record<string, unknown>;
    if (typeof v.recall5 !== "number" || typeof v.mrr5 !== "number") return null;
    return {
      evaluatedAt: String(v.evaluatedAt ?? ""),
      total: Number(v.total ?? 0),
      answerable: Number(v.answerable ?? 0),
      refusal: Number(v.refusal ?? 0),
      recall5: Number(v.recall5),
      mrr5: Number(v.mrr5),
      p95Ms: Number(v.p95Ms ?? 0),
      avgRefusalSimilarity: Number(v.avgRefusalSimilarity ?? 0),
      misses: Array.isArray(v.misses)
        ? (v.misses as Record<string, unknown>[]).map((m) => ({
            id: String(m.id ?? ""),
            question: String(m.question ?? ""),
            expected: Array.isArray(m.expected) ? m.expected.map(Number) : [],
            top: Array.isArray(m.top) ? m.top.map(Number) : [],
          }))
        : [],
    };
  } catch {
    return null;
  }
}

export type AdminIndexOverview = {
  summary: {
    published: number;
    done: number;
    pending: number;
    failed: number;
    totalChunks: number;
    /** done 但没有任何分块的异常文章数 */
    doneWithoutChunks: number;
    lastIndexedAt: string | null;
  };
  posts: AdminIndexPostRow[];
  /** 最近一次离线评测结果（site_settings.rag_eval） */
  eval: AdminRagEval | null;
};

/**
 * 后台「AI 索引」视图数据（实时查询，仅博主访问后台时执行）。
 * 一次 left join 拿到每篇文章的分块数，避免逐篇查询。
 */
export async function getAdminIndexOverview(): Promise<AdminIndexOverview> {
  const [result, evalResult] = await Promise.all([
    db.execute(sql`
    select
      p.id,
      p.title,
      p.index_status,
      p.word_count,
      p.indexed_at,
      p.index_error,
      p.created_at,
      count(c.id)::int as chunk_count
    from posts p
    left join article_chunks c on c.post_id = p.id
    where p.status = 'published'
    group by p.id
    order by
      case p.index_status when 'failed' then 0 when 'pending' then 1 else 2 end,
      p.created_at desc
  `),
    db.execute(sql`select value from site_settings where key = 'rag_eval' limit 1`),
  ]);

  const posts: AdminIndexPostRow[] = (result.rows ?? []).map((row) => {
    const raw = row as Record<string, unknown>;
    return {
      id: Number(raw.id),
      title: String(raw.title ?? ""),
      index_status: String(raw.index_status ?? "pending"),
      word_count: Number(raw.word_count ?? 0),
      chunk_count: Number(raw.chunk_count ?? 0),
      indexed_at: (raw.indexed_at as string | null) ?? null,
      index_error: (raw.index_error as string | null) ?? null,
      created_at: String(raw.created_at ?? ""),
    };
  });

  const doneRows = posts.filter((post) => post.index_status === "done");
  const lastIndexedAt =
    doneRows
      .map((post) => post.indexed_at)
      .filter((value): value is string => Boolean(value))
      .sort()
      .at(-1) ?? null;

  return {
    summary: {
      published: posts.length,
      done: doneRows.length,
      pending: posts.filter((post) => post.index_status === "pending").length,
      failed: posts.filter((post) => post.index_status === "failed").length,
      totalChunks: posts.reduce((sum, post) => sum + post.chunk_count, 0),
      doneWithoutChunks: doneRows.filter((post) => post.chunk_count === 0).length,
      lastIndexedAt,
    },
    posts,
    eval: parseRagEval(
      ((evalResult.rows?.[0] as { value?: unknown } | undefined)?.value) ?? null,
    ),
  };
}
