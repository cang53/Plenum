-- A lesson remembers the project it was written from, so other projects can see where an inherited lesson comes from.
alter table public.library_documents add column if not exists source_project_id uuid references public.projects (id) on delete set null;

-- The source project, like the project, must be in the document's workspace.
create or replace function public.check_library_document() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.project_id is not null and not exists (select 1 from projects where id = new.project_id and workspace_id = new.workspace_id) then
    raise exception 'the project is not in this workspace';
  end if;
  if new.source_project_id is not null and not exists (select 1 from projects where id = new.source_project_id and workspace_id = new.workspace_id) then
    raise exception 'the source project is not in this workspace';
  end if;
  return new;
end;
$$;
revoke execute on function public.check_library_document() from public, anon, authenticated;
