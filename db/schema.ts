import {
  pgTable,
  bigint,
  text,
  boolean,
  uuid,
  timestamp,
  date,
  integer,
  primaryKey,
} from "drizzle-orm/pg-core";
import { relations, sql } from "drizzle-orm";

/**
 * 数据库 schema（镜像现有表结构，由 0001~0005 迁移建立）。
 * schema 即类型真相：`typeof posts.$inferSelect` 自动推断行类型。
 *
 * ⚠️ 属性名与数据库列名保持一致（snake_case），
 * 使推断出的类型与现有页面代码的字段命名（post.cover_image 等）兼容，页面零改动。
 * 后续表结构变更：改这里 → `drizzle-kit generate` 生成迁移。
 */

/** 文章 */
export const posts = pgTable("posts", {
  id: bigint("id", { mode: "number" }).primaryKey().generatedByDefaultAsIdentity(),
  author_id: uuid("author_id"),
  slug: text("slug").unique(),
  title: text("title").notNull(),
  content: text("content").notNull(),
  excerpt: text("excerpt"),
  cover_image: text("cover_image"),
  status: text("status").notNull().default("published"),
  published: boolean("published").notNull().default(false),
  // 是否置顶（首页优先展示）
  pinned: boolean("pinned").notNull().default(false),
  view_count: bigint("view_count", { mode: "number" }).notNull().default(0),
  // 预计阅读时长（分钟），发布/编辑时计算，列表页直接使用
  reading_minutes: integer("reading_minutes").notNull().default(1),
  // 正文字数（中文按字、英文按词），归档页直接使用
  word_count: integer("word_count").notNull().default(0),
  // AI 索引状态：pending（待同步）/ done（已索引）/ failed（失败可重试）
  index_status: text("index_status").notNull().default("pending"),
  // 最后一次成功索引时间与最近一次失败摘要（仅后台展示）
  indexed_at: timestamp("indexed_at", { withTimezone: true, mode: "string" }),
  index_error: text("index_error"),
  created_at: timestamp("created_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
});

/** 评论 */
export const comments = pgTable("comments", {
  id: bigint("id", { mode: "number" }).primaryKey().generatedByDefaultAsIdentity(),
  post_id: bigint("post_id", { mode: "number" })
    .notNull()
    .references(() => posts.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  content: text("content").notNull(),
  status: text("status").notNull().default("approved"),
  // 访客头像：小尺寸 WebP data URL（不开放匿名 Storage 写权限）
  avatar_data: text("avatar_data"),
  // true = 博主以管理员身份发表的评论（前台显示「博主」徽标）
  is_admin: boolean("is_admin").notNull().default(false),
  // 博主回复：reply 为空表示未回复
  reply: text("reply"),
  replied_at: timestamp("replied_at", { withTimezone: true, mode: "string" }),
  // 博主手动标记已处理（null = 未处理）；待处理 = 未回复且未标记
  handled_at: timestamp("handled_at", { withTimezone: true, mode: "string" }),
  created_at: timestamp("created_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
});

/** 留言板留言 */
export const guestbookMessages = pgTable("guestbook_messages", {
  id: bigint("id", { mode: "number" }).primaryKey().generatedByDefaultAsIdentity(),
  name: text("name").notNull(),
  content: text("content").notNull(),
  ip: text("ip"),
  // 访客头像：小尺寸 WebP data URL
  avatar_data: text("avatar_data"),
  // true = 博主主动发布的留言（后台入口发布），前台据此显示“博主”标识
  is_admin: boolean("is_admin").notNull().default(false),
  // 博主回复：reply 为空表示未回复
  reply: text("reply"),
  replied_at: timestamp("replied_at", { withTimezone: true, mode: "string" }),
  // 博主手动标记已处理（null = 未处理）；待处理 = 未回复且未标记
  handled_at: timestamp("handled_at", { withTimezone: true, mode: "string" }),
  created_at: timestamp("created_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
});

/** 游客回复（评论 / 留言），与博主回复分开存储 */
export const replies = pgTable("replies", {
  id: bigint("id", { mode: "number" }).primaryKey().generatedByDefaultAsIdentity(),
  target_type: text("target_type").notNull(),
  target_id: bigint("target_id", { mode: "number" }).notNull(),
  name: text("name").notNull().default("匿名"),
  avatar_data: text("avatar_data"),
  content: text("content").notNull(),
  ip: text("ip"),
  created_at: timestamp("created_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
});

/** 站内私信（关于页表单，匿名可发；仅博主可读/删） */
export const messages = pgTable("messages", {
  id: bigint("id", { mode: "number" }).primaryKey().generatedByDefaultAsIdentity(),
  name: text("name").notNull(),
  contact: text("contact"), // 可选联系方式（邮箱/微信等）
  content: text("content").notNull(),
  ip: text("ip"),
  // 博主手动标记已处理（null = 未处理）
  handled_at: timestamp("handled_at", { withTimezone: true, mode: "string" }),
  created_at: timestamp("created_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
});

/** 用户资料（关联 auth.users，仅本 schema 内管理博主标记） */
export const profiles = pgTable("profiles", {
  id: uuid("id").primaryKey(),
  is_admin: boolean("is_admin").notNull().default(false),
  created_at: timestamp("created_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
});

/** 标签 */
export const tags = pgTable("tags", {
  id: bigint("id", { mode: "number" }).primaryKey().generatedByDefaultAsIdentity(),
  name: text("name").notNull().unique(),
  slug: text("slug").notNull().unique(),
  created_at: timestamp("created_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
});

/** 文章-标签关联（多对多） */
export const postTags = pgTable(
  "post_tags",
  {
    post_id: bigint("post_id", { mode: "number" })
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    tag_id: bigint("tag_id", { mode: "number" })
      .notNull()
      .references(() => tags.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.post_id, t.tag_id] })],
);

/** 站点配置（key-value，管理员后台可改，前台读取） */
export const siteSettings = pgTable("site_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull().default(""),
  updated_at: timestamp("updated_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
});

/**
 * 全站访客（按天去重）。
 * visitor_hash = sha256(ip | user-agent | salt)，不存原始 IP/UA；
 * unique (visit_date, visitor_hash) 由迁移脚本 0016 建立。
 */
export const siteVisits = pgTable("site_visits", {
  id: bigint("id", { mode: "number" }).primaryKey().generatedByDefaultAsIdentity(),
  visit_date: date("visit_date", { mode: "string" })
    .notNull()
    .default(sql`((now() at time zone 'Asia/Shanghai')::date)`),
  visitor_hash: text("visitor_hash").notNull(),
  path: text("path"),
  created_at: timestamp("created_at", { withTimezone: true, mode: "string" })
    .notNull()
    .defaultNow(),
});

/**
 * 通用限流事件（数据库限流，serverless 多实例可用）。
 * bucket + identifier + created_at 构成窗口计数依据；identifier 用 IP 哈希。
 */
export const rateLimitEvents = pgTable("rate_limit_events", {
  id: bigint("id", { mode: "number" }).primaryKey().generatedByDefaultAsIdentity(),
  bucket: text("bucket").notNull(),
  identifier: text("identifier").notNull(),
  created_at: timestamp("created_at", { withTimezone: true, mode: "string" })
    .notNull()
    .defaultNow(),
});

/* ================= relations（供 db.query 嵌套查询） ================= */

export const postsRelations = relations(posts, ({ many }) => ({
  postTags: many(postTags),
}));

export const tagsRelations = relations(tags, ({ many }) => ({
  postTags: many(postTags),
}));

export const postTagsRelations = relations(postTags, ({ one }) => ({
  post: one(posts, { fields: [postTags.post_id], references: [posts.id] }),
  tag: one(tags, { fields: [postTags.tag_id], references: [tags.id] }),
}));

/* ================= 类型导出 ================= */

export type Post = typeof posts.$inferSelect;
export type NewPost = typeof posts.$inferInsert;
export type Comment = typeof comments.$inferSelect;
export type GuestbookMessage = typeof guestbookMessages.$inferSelect;
export type Reply = typeof replies.$inferSelect;
export type Message = typeof messages.$inferSelect;
export type NewComment = typeof comments.$inferInsert;
export type Profile = typeof profiles.$inferSelect;
export type Tag = typeof tags.$inferSelect;
export type PostTag = typeof postTags.$inferSelect;
export type SiteSetting = typeof siteSettings.$inferSelect;
