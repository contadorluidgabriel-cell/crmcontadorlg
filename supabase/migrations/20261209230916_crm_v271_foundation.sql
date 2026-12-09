create table public.crm_workspaces (
 id uuid primary key default gen_random_uuid(),
 name text not null check (length(btrim(name)) between 1 and 200),
 created_at timestamptz not null default now()
);
create table public.crm_members (
 workspace_id uuid not null references public.crm_workspaces(id) on delete restrict,
 user_id uuid not null references auth.users(id) on delete cascade,
 role text not null check (role in ('admin','editor','viewer')),
 active boolean not null default true,
 created_at timestamptz not null default now(),
 primary key(workspace_id,user_id)
);
create index crm_members_user_idx on public.crm_members(user_id,workspace_id) where active;
create table public.crm_settings (
 workspace_id uuid primary key references public.crm_workspaces(id) on delete restrict,
 payload jsonb not null default '{}'::jsonb check(jsonb_typeof(payload)='object'),
 revision bigint not null default 0 check(revision>=0),
 updated_at timestamptz not null default now()
);
create table public.crm_services (
 workspace_id uuid not null references public.crm_workspaces(id) on delete restrict,
 id text not null check(length(btrim(id))>0),
 name text not null check(length(btrim(name))>0),
 base_one_off numeric(14,2) not null default 0 check(base_one_off>=0),
 base_mrr numeric(14,2) not null default 0 check(base_mrr>=0),
 active boolean not null default true,
 payload jsonb not null default '{}'::jsonb check(jsonb_typeof(payload)='object'),
 primary key(workspace_id,id)
);
create table public.crm_contacts (
 workspace_id uuid not null references public.crm_workspaces(id) on delete restrict,
 id text not null check(length(btrim(id))>0),
 name text not null check(length(btrim(name))>0),
 phone text not null default '',
 email text not null default '',
 payload jsonb not null default '{}'::jsonb check(jsonb_typeof(payload)='object'),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 primary key(workspace_id,id)
);
create table public.crm_companies (
 workspace_id uuid not null references public.crm_workspaces(id) on delete restrict,
 id text not null check(length(btrim(id))>0),
 name text not null default '',
 document text not null default '',
 payload jsonb not null default '{}'::jsonb check(jsonb_typeof(payload)='object'),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 primary key(workspace_id,id)
);
create unique index crm_company_cnpj_unique_idx on public.crm_companies(workspace_id,regexp_replace(document,'[^0-9]','','g')) where length(regexp_replace(document,'[^0-9]','','g'))=14;
create table public.crm_opportunities (
 workspace_id uuid not null references public.crm_workspaces(id) on delete restrict,
 id text not null check(length(btrim(id))>0),
 contact_id text not null,
 company_id text not null,
 stage text not null default 'Novo lead' check(stage in ('Novo lead','Contato','Qualificação','Diagnóstico','Proposta','Negociação','Follow-up','Ganho','Perdido','Adiado')),
 items jsonb not null default '[]'::jsonb check(jsonb_typeof(items)='array'),
 diagnosis jsonb not null default '{}'::jsonb check(jsonb_typeof(diagnosis)='object'),
 won_snapshot jsonb check(won_snapshot is null or jsonb_typeof(won_snapshot)='object'),
 won_on date,
 lost_on date,
 reactivation_on date,
 payload jsonb not null default '{}'::jsonb check(jsonb_typeof(payload)='object'),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 primary key(workspace_id,id),
 foreign key(workspace_id,contact_id) references public.crm_contacts(workspace_id,id) on delete restrict,
 foreign key(workspace_id,company_id) references public.crm_companies(workspace_id,id) on delete restrict
);
create index crm_opportunities_contact_idx on public.crm_opportunities(workspace_id,contact_id);
create index crm_opportunities_company_idx on public.crm_opportunities(workspace_id,company_id);
create index crm_opportunities_stage_idx on public.crm_opportunities(workspace_id,stage);
create index crm_opportunities_reactivation_idx on public.crm_opportunities(workspace_id,reactivation_on) where reactivation_on is not null;
create table public.crm_proposals (
 workspace_id uuid not null,
 id text not null check(length(btrim(id))>0),
 opportunity_id text not null,
 version integer not null check(version>0),
 code text not null default '',
 status text not null check(status in ('Rascunho','Enviada','Negociação','Aceita','Recusada')),
 items jsonb not null default '[]'::jsonb check(jsonb_typeof(items)='array'),
 pricing jsonb not null default '{}'::jsonb check(jsonb_typeof(pricing)='object'),
 valid_until date,
 sent_on date,
 payload jsonb not null default '{}'::jsonb check(jsonb_typeof(payload)='object'),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 primary key(workspace_id,id),
 unique(workspace_id,opportunity_id,version),
 foreign key(workspace_id,opportunity_id) references public.crm_opportunities(workspace_id,id) on delete restrict
);
create table public.crm_activities (
 workspace_id uuid not null,
 id text not null check(length(btrim(id))>0),
 opportunity_id text not null,
 type text not null check(length(btrim(type))>0),
 due_on date not null,
 due_time time,
 done boolean not null default false,
 completed_at timestamptz,
 payload jsonb not null default '{}'::jsonb check(jsonb_typeof(payload)='object'),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 primary key(workspace_id,id),
 foreign key(workspace_id,opportunity_id) references public.crm_opportunities(workspace_id,id) on delete restrict
);
create index crm_activities_opportunity_idx on public.crm_activities(workspace_id,opportunity_id);
create index crm_activities_pending_idx on public.crm_activities(workspace_id,due_on,due_time) where not done;
create table public.crm_history (
 workspace_id uuid not null,
 id text not null check(length(btrim(id))>0),
 opportunity_id text not null,
 type text not null check(length(btrim(type))>0),
 label text not null default '',
 occurred_at timestamptz not null default now(),
 payload jsonb not null default '{}'::jsonb check(jsonb_typeof(payload)='object'),
 primary key(workspace_id,id),
 foreign key(workspace_id,opportunity_id) references public.crm_opportunities(workspace_id,id) on delete restrict
);
create index crm_history_opportunity_idx on public.crm_history(workspace_id,opportunity_id,occurred_at desc);
create index crm_history_date_idx on public.crm_history(workspace_id,occurred_at desc);

-- Restrict access at both the grant and row-policy layers. Browser writes are deliberately disabled at this stage.
do $crm$
declare t text; tenant_column text;
begin
 foreach t in array array['crm_workspaces','crm_members','crm_settings','crm_services','crm_contacts','crm_companies','crm_opportunities','crm_proposals','crm_activities','crm_history']
 loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all privileges on table public.%I from public, anon, authenticated, service_role',t);
  execute format('grant select on table public.%I to authenticated',t);
  execute format('grant select,insert,update,delete on table public.%I to service_role',t);
  if t='crm_members' then
   execute 'create policy crm_member_read_own on public.crm_members for select to authenticated using (user_id=(select auth.uid()) and active)';
  else
   tenant_column:=case when t='crm_workspaces' then 'id' else 'workspace_id' end;
   execute format('create policy crm_read_member on public.%I for select to authenticated using (exists (select 1 from public.crm_members m where m.workspace_id=%I.%I and m.user_id=(select auth.uid()) and m.active))',t,t,tenant_column);
  end if;
 end loop;
end
$crm$;
comment on table public.crm_workspaces is 'Independent commercial workspace; no implicit MED membership or access.';
comment on table public.crm_members is 'Explicit CRM membership. Managed server-side only; no user can enroll themselves.';
comment on table public.crm_settings is 'Commercial settings and revision; client write/sync API is not enabled in phase 2.7.1.';
comment on table public.crm_proposals is 'Versioned proposals scoped by commercial workspace; financial rules and transactional import are implemented in subsequent phases.';
