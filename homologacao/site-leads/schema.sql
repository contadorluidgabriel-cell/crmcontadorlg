-- DRAFT: isolated local PostgreSQL test only. Not an applied Supabase migration.
-- Requires existing crm_workspaces and crm_members tables.
begin;
create table public.crm_website_leads (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.crm_workspaces(id) on delete restrict,
 request_id uuid not null,
 received_at timestamptz not null default now(),
 channel text not null check(channel in ('site','ebook')),
 name text not null check(length(btrim(name)) between 1 and 100),
 phone text not null check(phone ~ '^[1-9][0-9][2-9][0-9]{7,8}$'),
 email text not null default '' check(length(email)<=200),
 interest text not null,
 has_cnpj boolean,
 ebook_slug text,
 ebook_version text,
 contact_permission boolean not null,
 marketing_permission boolean not null default false,
 notice_version text not null check(notice_version='website-capture-v2'),
 unique(workspace_id,request_id),
 check (
  (channel='ebook' and interest='conteudo' and contact_permission=false
    and has_cnpj is not null and email<>'' and ebook_slug is not null
    and ebook_slug='do-zero-ao-cnpj' and ebook_version is not null and ebook_version='1.0.0')
  or
  (channel='site' and interest in ('abrir','ativo','regularizar','crescer','contabilidade','outro')
    and contact_permission=true and has_cnpj is null and ebook_slug is null and ebook_version is null)
 )
);
create index crm_website_leads_inbox_idx on public.crm_website_leads(workspace_id,received_at desc);
alter table public.crm_website_leads enable row level security;
revoke all on table public.crm_website_leads from public, anon, authenticated, service_role;
grant select on table public.crm_website_leads to authenticated;
grant select,insert on table public.crm_website_leads to service_role;
create policy website_leads_read on public.crm_website_leads for select to authenticated using (
 exists (select 1 from public.crm_members m
 where m.workspace_id=crm_website_leads.workspace_id
 and m.user_id=(select auth.uid()) and m.active and m.role in ('admin','editor'))
);
commit;
