-- ============================================================
-- 0027_guestbook_admin_message.sql — 留言板支持博主主动发布留言
-- 执行方式：Supabase 控制台 → SQL Editor 粘贴执行（幂等）
--
-- 背景：
--   后台原先只能“回复访客留言”，无法以博主身份发布一条顶层留言。
--   博主留言仍存 guestbook_messages，用 is_admin = true 区分，
--   前台据此展示“博主”标识，而不是靠昵称比对（昵称可被访客伪造）。
--
-- 权限：
--   0026 的匿名列级 SELECT 不包含 is_admin，公开页面读 Drizzle（DATABASE_URL）
--   不受影响，也不需要把该列暴露给 PostgREST。若未来要匿名经 PostgREST 读取，
--   需在列级授权中显式补上。
-- ============================================================

alter table public.guestbook_messages
  add column if not exists is_admin boolean not null default false;

comment on column public.guestbook_messages.is_admin is
  'true = 博主主动发布的留言（区别于访客留言）';
