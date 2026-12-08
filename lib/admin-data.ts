import "server-only";
import { asc, desc, inArray, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  comments,
  guestbookMessages,
  messages,
  replies as repliesTable,
  type Comment,
  type Reply,
} from "@/db/schema";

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
  post_tags: { tag: { name: string } }[];
};

export type AdminCounts = {
  posts: number;
  comments: number;
  guestbook: number;
  messages: number;
};

type RawPostRow = Omit<AdminPostRow, "post_tags"> & {
  post_tags: { tag: { name: string } }[] | null;
};

/** 文章元数据（不含正文）+ 四个计数，两个查询并发 */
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
        (select count(*)::int from messages) as messages
    `),
  ]);

  const posts = (postsResult.rows ?? []).map((row) => {
    const raw = row as RawPostRow;
    return {
      ...raw,
      id: Number(raw.id),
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
    },
  };
}

/** 评论 / 留言 / 私信只在进入评论 Tab 时加载；评论与留言附带游客回复 */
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
