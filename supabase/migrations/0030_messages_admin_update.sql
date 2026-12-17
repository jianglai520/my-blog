-- ============================================================
-- 0030_messages_admin_update.sql — 私信支持博主标记已处理
-- 执行方式：Supabase 控制台 → SQL Editor 粘贴执行（幂等）
-- ============================================================

drop policy if exists "messages_update_admin" on public.messages;
create policy "messages_update_admin" on public.messages
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

grant update on public.messages to authenticated;
