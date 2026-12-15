-- A thread can be marked done and reopened, always by a person's click. Done threads fold away in the sidebar.
alter table public.threads add column if not exists done_at timestamptz;
alter table public.threads add column if not exists done_by uuid references public.profiles (id) on delete set null;

create or replace function public.set_thread_done(p_thread uuid, p_done boolean) returns void
language plpgsql security definer set search_path = public as $$
declare t record;
begin
  select id, project_id, root_message_id into t from threads where id = p_thread;
  if t.id is null or public.project_role_of(t.project_id) is null or public.project_role_of(t.project_id) not in ('member', 'project_manager') then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  update threads set done_at = case when p_done then now() end, done_by = case when p_done then auth.uid() end where id = p_thread;
  perform write_audit(t.project_id, case when p_done then 'thread_done' else 'thread_reopened' end, 'threads', p_thread, t.root_message_id);
end;
$$;
revoke all on function public.set_thread_done(uuid, boolean) from public, anon;
grant execute on function public.set_thread_done(uuid, boolean) to authenticated;
