import { and, asc, count, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  guestbookMessages,
  replies as repliesTable,
  type GuestbookMessage,
  type Reply,
} from "@/db/schema";

export type GuestbookMessageWithReplies = GuestbookMessage & { replies: Reply[] };

/** 留言板每页条数（路径分页 /guestbook/page/N） */
export const GUESTBOOK_PAGE_SIZE = 20;

export type GuestbookPageResult = {
  messages: GuestbookMessageWithReplies[];
  total: number;
};

/** 留言板留言（公开读，时间倒序，分页，附带游客回复） */
export async function getGuestbookMessages(
  page = 1,
): Promise<GuestbookPageResult> {
  const safePage = Math.max(1, Math.floor(page) || 1);
  const offset = (safePage - 1) * GUESTBOOK_PAGE_SIZE;

  const [rows, [countRow]] = await Promise.all([
    db
      .select()
      .from(guestbookMessages)
      .orderBy(desc(guestbookMessages.created_at))
      .limit(GUESTBOOK_PAGE_SIZE)
      .offset(offset),
    db.select({ value: count() }).from(guestbookMessages),
  ]);
  const total = Number(countRow?.value ?? 0);

  if (!rows.length) return { messages: [], total };

  const replyRows = await db
    .select()
    .from(repliesTable)
    .where(
      and(
        eq(repliesTable.target_type, "guestbook"),
        inArray(
          repliesTable.target_id,
          rows.map((row) => row.id),
        ),
      ),
    )
    .orderBy(asc(repliesTable.created_at));

  const byTarget = new Map<number, Reply[]>();
  for (const reply of replyRows) {
    const list = byTarget.get(reply.target_id) ?? [];
    list.push(reply);
    byTarget.set(reply.target_id, list);
  }

  return {
    messages: rows.map((message) => ({
      ...message,
      replies: byTarget.get(message.id) ?? [],
    })),
    total,
  };
}
