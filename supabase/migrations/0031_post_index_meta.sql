-- ============================================================
-- 0031_post_index_meta.sql — AI 索引时间与失败原因
-- 执行方式：Supabase 控制台 → SQL Editor 粘贴执行（幂等）
--
-- 用途：后台「AI 索引」视图展示每篇文章最后一次成功索引时间与失败原因；
-- 仅在后台读取，不暴露给前台。
-- ============================================================

alter table public.posts
  add column if not exists indexed_at timestamptz;

alter table public.posts
  add column if not exists index_error text;

comment on column public.posts.indexed_at is
  '最后一次成功写入向量的时间（仅后台展示）';
comment on column public.posts.index_error is
  '最近一次索引失败的错误摘要（成功时清空，仅后台展示）';
