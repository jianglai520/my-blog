-- ============================================================
-- 0028_comment_admin_flag.sql — 博主以管理员身份发表评论
-- 执行方式：Supabase 控制台 → SQL Editor 粘贴执行（幂等）
--
-- 背景：
--   博主登录后在文章页提交评论，原先会被当作普通访客评论（名称取表单、无博主标识）。
--   增加 is_admin 标记后，前台以「博主」徽标展示，头像使用站点设置。
--
-- 权限：
--   0026 的匿名列级 SELECT 不包含 is_admin，公开页面走 Drizzle（DATABASE_URL），
--   不需要把该列暴露给 PostgREST。
-- ============================================================

alter table public.comments
  add column if not exists is_admin boolean not null default false;

comment on column public.comments.is_admin is
  'true = 博主以管理员身份发表的评论（沿用评论线程，展示博主徽标）';
