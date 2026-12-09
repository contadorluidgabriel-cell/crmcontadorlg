create table public.crm_revision_backups(
 workspace_id uuid not null references public.crm_workspaces(id) on delete restrict,
 revision bigint not null check(revision>0),
 payload jsonb not null check(jsonb_typeof(payload)='object'),
 saved_at timestamptz not null default now(),
 primary key(workspace_id,revision)
);
alter table public.crm_revision_backups enable row level security;
revoke all on public.crm_revision_backups from public,anon,authenticated,service_role;
grant select on public.crm_revision_backups to authenticated;
grant select,insert,delete on public.crm_revision_backups to service_role;
create policy crm_backup_admin_read on public.crm_revision_backups for select to authenticated using (
 exists(select 1 from public.crm_members m where m.workspace_id=crm_revision_backups.workspace_id and m.user_id=(select auth.uid()) and m.active and m.role='admin')
);
create function public.crm_capture_revision() returns trigger language plpgsql security invoker set search_path='' as $body$
begin
 insert into public.crm_revision_backups(workspace_id,revision,payload,saved_at) values(new.workspace_id,new.revision,new.payload,new.updated_at);
 -- Keep the initial import plus the 10 most recent revisions; no cross-workspace deletion.
 delete from public.crm_revision_backups b where b.workspace_id=new.workspace_id and b.revision<>1 and b.revision not in
  (select x.revision from public.crm_revision_backups x where x.workspace_id=new.workspace_id order by x.revision desc limit 10);
 return new;
end
$body$;
revoke all on function public.crm_capture_revision() from public,anon,authenticated,service_role;
grant execute on function public.crm_capture_revision() to service_role;
create trigger crm_capture_revision after insert or update on public.crm_sync_state for each row execute function public.crm_capture_revision();
-- A new workspace can only be initialized by an administrator.
create function public.crm_guard_initial_revision() returns trigger language plpgsql security invoker set search_path='' as $body$
begin
 if new.revision=1 and not exists(select 1 from public.crm_members m where m.workspace_id=new.workspace_id and m.user_id=new.updated_by and m.active and m.role='admin') then
 raise exception using errcode='42501',message='CRM_INITIAL_ADMIN_REQUIRED';
 end if;
 return new;
end
$body$;
revoke all on function public.crm_guard_initial_revision() from public,anon,authenticated,service_role;
grant execute on function public.crm_guard_initial_revision() to service_role;
create trigger crm_guard_initial_revision before insert on public.crm_sync_state for each row execute function public.crm_guard_initial_revision();
comment on table public.crm_revision_backups is 'Automatic in-database revision copies, first plus latest ten; not an independent disaster recovery backup.';
