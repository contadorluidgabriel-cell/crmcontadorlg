-- Production intake candidate: closed by default. No writes to CRM state.
create table public.crm_lead_capture_config (
 campaign text primary key check (campaign='do-zero-ao-cnpj'),
 workspace_id uuid references public.crm_workspaces(id),
 enabled boolean not null default false,
 minute_start timestamptz not null default date_trunc('minute',now()),
 minute_count integer not null default 0 check (minute_count between 0 and 10),
 hour_start timestamptz not null default date_trunc('hour',now()),
 hour_count integer not null default 0 check (hour_count between 0 and 100),
 check (not enabled or workspace_id is not null)
);
insert into public.crm_lead_capture_config(campaign) values ('do-zero-ao-cnpj');
create table public.crm_lead_intake (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.crm_workspaces(id),
 campaign text not null references public.crm_lead_capture_config(campaign),
 name text not null check (char_length(name) between 3 and 120),
 phone text not null check (phone ~ '^55[1-9][0-9]([2-5][0-9]{7}|9[0-9]{8})$'),
 interest text not null check (interest in ('abrir','ativo','regularizar','crescer','estudar')),
 consent_version text not null check (consent_version='ebook-contact-v1'),
 consent_at timestamptz not null default now(),
 revoked_at timestamptz,
 revoked_by uuid,
 status text not null default 'pending' check (status in ('pending','educational','revoked')),
 unique(workspace_id,campaign,phone),
 check ((status='revoked')=(revoked_at is not null)),
 check ((revoked_at is null)=(revoked_by is null))
);
alter table public.crm_lead_capture_config enable row level security;
alter table public.crm_lead_intake enable row level security;
revoke all on public.crm_lead_capture_config,public.crm_lead_intake from public,anon,authenticated,service_role;
grant select on public.crm_lead_capture_config to service_role;
grant update(minute_start,minute_count,hour_start,hour_count) on public.crm_lead_capture_config to service_role;
grant select,insert on public.crm_lead_intake to service_role;
grant update(status,revoked_at,revoked_by) on public.crm_lead_intake to service_role;
create function public.crm_lead_capture_submit(p_name text,p_phone text,p_interest text,p_consent boolean,p_version text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare c public.crm_lead_capture_config%rowtype; t timestamptz:=clock_timestamp(); m integer; h integer;
begin
 if p_consent is distinct from true then return jsonb_build_object('status','download_only'); end if;
 if p_name is null or char_length(trim(p_name)) not between 3 and 120 or p_name ~ '[[:cntrl:]]'
 or p_phone is null or p_phone !~ '^55[1-9][0-9]([2-5][0-9]{7}|9[0-9]{8})$'
 or p_interest is null or p_interest not in ('abrir','ativo','regularizar','crescer','estudar')
 or p_version is distinct from 'ebook-contact-v1' then raise exception using errcode='22023',message='INVALID_INPUT'; end if;
 select * into c from public.crm_lead_capture_config where campaign='do-zero-ao-cnpj' for update;
 if not found or not c.enabled or c.workspace_id is null then return jsonb_build_object('status','disabled'); end if;
 if not exists(select 1 from public.crm_workspaces where id=c.workspace_id and sync_enabled) then return jsonb_build_object('status','disabled'); end if;
 m:=case when c.minute_start=date_trunc('minute',t) then c.minute_count else 0 end;
 h:=case when c.hour_start=date_trunc('hour',t) then c.hour_count else 0 end;
 if m>=10 or h>=100 then return jsonb_build_object('status','rate_limited'); end if;
 update public.crm_lead_capture_config set minute_start=date_trunc('minute',t),minute_count=m+1,hour_start=date_trunc('hour',t),hour_count=h+1 where campaign=c.campaign;
 insert into public.crm_lead_intake(workspace_id,campaign,name,phone,interest,consent_version,status)
 values(c.workspace_id,c.campaign,trim(p_name),p_phone,p_interest,p_version,case when p_interest='estudar' then 'educational' else 'pending' end)
 on conflict(workspace_id,campaign,phone) do nothing;
 -- Never reveal whether a phone exists, or overwrite earlier consent/revocation.
 return jsonb_build_object('status','accepted');
end $$;
create function public.crm_lead_capture_revoke(p_workspace uuid,p_actor uuid,p_id uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
begin
 if not exists(select 1 from public.crm_members where workspace_id=p_workspace and user_id=p_actor and active and role='admin') then raise exception using errcode='42501',message='FORBIDDEN'; end if;
 update public.crm_lead_intake set status='revoked',revoked_at=now(),revoked_by=p_actor where id=p_id and workspace_id=p_workspace and revoked_at is null;
 return jsonb_build_object('status','handled');
end $$;
revoke all on function public.crm_lead_capture_submit(text,text,text,boolean,text),public.crm_lead_capture_revoke(uuid,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.crm_lead_capture_submit(text,text,text,boolean,text),public.crm_lead_capture_revoke(uuid,uuid,uuid) to service_role;
comment on table public.crm_lead_intake is 'Closed release candidate for consented contacts; does not import into CRM. Revocation must propagate before production release.';
