-- ============================================================
-- 0029_inbox_handled.sql — 互动收件箱“手动标记已处理”
-- 执行方式：Supabase 控制台 → SQL Editor 粘贴执行（幂等）
--
-- 背景：
--   待处理原来按“没有回复”计算，历史评论/留言只要没回就一直挂着，不合理。
--   增加 handled_at：未回复且未标记已处理的才进入待处理队列；
--   博主可以把不需要回复的条目标记为已处理，也可以恢复。
-- ============================================================

alter table public.comments
  add column if not exists handled_at timestamptz;

alter table public.guestbook_messages
  add column if not exists handled_at timestamptz;

alter table public.messages
  add column if not exists handled_at timestamptz;

comment on column public.comments.handled_at is
  '博主标记已处理的时间（null = 未处理）；仅后台可见';
comment on column public.guestbook_messages.handled_at is
  '博主标记已处理的时间（null = 未处理）；仅后台可见';
comment on column public.messages.handled_at is
  '博主标记已处理的时间（null = 未处理）；仅后台可见';
