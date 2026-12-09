alter table public.crm_workspaces add column sync_enabled boolean not null default false;
create table public.crm_sync_state(
 workspace_id uuid primary key references public.crm_workspaces(id) on delete restrict,
 revision bigint not null check(revision>0),
 payload jsonb not null check(jsonb_typeof(payload)='object'),
 updated_at timestamptz not null default now(),
 updated_by uuid references auth.users(id) on delete set null
);
create index crm_sync_state_updated_by_idx on public.crm_sync_state(updated_by);
alter table public.crm_sync_state enable row level security;
revoke all on public.crm_sync_state from public,anon,authenticated,service_role;
grant select on public.crm_sync_state to authenticated;
grant select,insert,update,delete on public.crm_sync_state to service_role;
create policy crm_sync_read_member on public.crm_sync_state for select to authenticated using (
 exists(select 1 from public.crm_members m where m.workspace_id=crm_sync_state.workspace_id and m.user_id=(select auth.uid()) and m.active)
);
-- Full snapshot is retained losslessly for schema-5 compatibility. Relational projections
-- are refreshed in the same transaction; only this server-side RPC may save them.
create function public.crm_sync_save(p_workspace uuid,p_actor uuid,p_expected_revision bigint,p_state jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $crm$
declare
 enabled boolean; member_role text; old_revision bigint; old_payload jsonb;
 next_revision bigint; next_payload jsonb; v jsonb; o jsonb; pr jsonb; h jsonb; i jsonb;
 d numeric; base numeric; cap numeric; prior jsonb; current_record jsonb;
begin
 if p_actor is null or p_workspace is null or p_expected_revision is null or p_expected_revision<0 then
  raise exception using errcode='22023',message='CRM_INVALID_REQUEST';
 end if;
 select w.sync_enabled into enabled from public.crm_workspaces w where w.id=p_workspace for update;
 if not found then raise exception using errcode='42501',message='CRM_FORBIDDEN'; end if;
 select m.role into member_role from public.crm_members m where m.workspace_id=p_workspace and m.user_id=p_actor and m.active for share;
 if not found or member_role not in ('admin','editor') then raise exception using errcode='42501',message='CRM_FORBIDDEN'; end if;
 if not enabled then raise exception using errcode='55000',message='CRM_SYNC_DISABLED'; end if;
 select revision,payload into old_revision,old_payload from public.crm_sync_state where workspace_id=p_workspace;
 old_revision:=coalesce(old_revision,0);
 if old_revision<>p_expected_revision then
  return jsonb_build_object('status','conflict','revision',old_revision);
 end if;
 if jsonb_typeof(p_state) is distinct from 'object' or p_state->'schemaVersion' is distinct from '5'::jsonb or octet_length(p_state::text)>2000000 or coalesce(p_state#>>'{recovery,blocked}','false')='true'
 then raise exception using errcode='22023',message='CRM_INVALID_STATE'; end if;
 foreach v in array array[p_state->'contacts',p_state->'companies',p_state->'opportunities',p_state->'activities',p_state#>'{settings,services}'] loop
  if jsonb_typeof(v) is distinct from 'array' then raise exception using errcode='22023',message='CRM_INVALID_COLLECTION'; end if;
 end loop;
 if jsonb_typeof(p_state->'settings') is distinct from 'object' or jsonb_typeof(p_state#>'{settings,goals}') is distinct from 'object' or jsonb_typeof(p_state#>'{settings,messages}') is distinct from 'object' then raise exception using errcode='22023',message='CRM_INVALID_SETTINGS'; end if;
 if coalesce((p_state#>>'{settings,staleDays}')::numeric,0)<1 or mod((p_state#>>'{settings,staleDays}')::numeric,1)<>0 then raise exception using errcode='22023',message='CRM_INVALID_SETTINGS'; end if;
 cap:=coalesce((p_state#>>'{settings,commercialRules,maxDiscountPercent}')::numeric,40);
 if cap<0 or cap>40 then raise exception using errcode='22023',message='CRM_INVALID_DISCOUNT_LIMIT'; end if;
 foreach v in array array[p_state#>'{settings,goals,clients}',p_state#>'{settings,goals,mrr}',p_state#>'{settings,goals,oneOff}'] loop
  if jsonb_typeof(v) is distinct from 'number' or (v::text)::numeric<0 then raise exception using errcode='22023',message='CRM_INVALID_GOAL'; end if;
 end loop;
 for o in select value from jsonb_array_elements(p_state->'opportunities') loop
  if jsonb_typeof(o->'items') is distinct from 'array' or jsonb_typeof(o->'proposals') is distinct from 'array' or jsonb_typeof(o->'history') is distinct from 'array' then raise exception using errcode='22023',message='CRM_INVALID_OPPORTUNITY'; end if;
  for i in select value from jsonb_array_elements(o->'items') loop
   if jsonb_typeof(i->'oneOff') is distinct from 'number' or jsonb_typeof(i->'mrr') is distinct from 'number' or (i->>'oneOff')::numeric<0 or (i->>'mrr')::numeric<0 or coalesce((i->>'tableOneOff')::numeric,0)<0 or coalesce((i->>'tableMrr')::numeric,0)<0 then raise exception using errcode='22023',message='CRM_INVALID_ITEM_AMOUNT'; end if;
  end loop;
  for pr in select value from jsonb_array_elements(o->'proposals') loop
   if jsonb_typeof(pr->'items') is distinct from 'array' or jsonb_typeof(pr->'pricing') is distinct from 'object' then raise exception using errcode='22023',message='CRM_INVALID_PROPOSAL'; end if;
   for i in select value from jsonb_array_elements(pr->'items') loop
    if jsonb_typeof(i->'oneOff') is distinct from 'number' or jsonb_typeof(i->'mrr') is distinct from 'number' or (i->>'oneOff')::numeric<0 or (i->>'mrr')::numeric<0 or coalesce((i->>'tableOneOff')::numeric,0)<0 or coalesce((i->>'tableMrr')::numeric,0)<0 then raise exception using errcode='22023',message='CRM_INVALID_ITEM_AMOUNT'; end if;
   end loop;
   select coalesce(sum((x->>'oneOff')::numeric),0) into base from jsonb_array_elements(pr->'items') x;
   d:=coalesce((pr#>>'{pricing,oneOffDiscountValue}')::numeric,0);
   if d<0 or (pr#>>'{pricing,oneOffDiscountType}'='percent' and d>40) or (pr#>>'{pricing,oneOffDiscountType}'='amount' and d>base*0.4+0.000001)
    or coalesce((pr#>>'{pricing,mrrDiscountPercent}')::numeric,0) not between 0 and 40
    or coalesce(pr#>>'{pricing,oneOffDiscountType}','') not in ('percent','amount')
    or coalesce(pr#>>'{pricing,mrrDiscountType}','') not in ('permanent','temporary')
    or (pr#>>'{pricing,mrrDiscountType}'='temporary' and (coalesce((pr#>>'{pricing,mrrDiscountMonths}')::numeric,0)<1 or mod((pr#>>'{pricing,mrrDiscountMonths}')::numeric,1)<>0))
   then raise exception using errcode='22023',message='CRM_INVALID_DISCOUNT'; end if;
  end loop;
  if o->>'stage'='Ganho' then
   if jsonb_typeof(o->'wonSnapshot') is distinct from 'object' or jsonb_typeof(o#>'{wonSnapshot,oneOff}') is distinct from 'number' or jsonb_typeof(o#>'{wonSnapshot,mrr}') is distinct from 'number' or (o#>>'{wonSnapshot,oneOff}')::numeric<0 or (o#>>'{wonSnapshot,mrr}')::numeric<0 or nullif(o->>'wonAt','') is null then raise exception using errcode='22023',message='CRM_INVALID_WON_SNAPSHOT'; end if;
  end if;
 end loop;
 -- No destructive import/reset through the ordinary synchronization endpoint.
 -- Existing historical events, proposals and closed sales cannot be silently removed.
 if old_payload is not null then
  for prior in select value from jsonb_array_elements(old_payload->'opportunities') loop
   select value into current_record from jsonb_array_elements(p_state->'opportunities') where value->>'id'=prior->>'id';
   if not found then raise exception using errcode='22023',message='CRM_OPPORTUNITY_REMOVAL_BLOCKED'; end if;
   if prior->>'stage'='Ganho' and (current_record->>'stage' is distinct from 'Ganho' or current_record->'wonSnapshot' is distinct from prior->'wonSnapshot' or current_record->>'wonAt' is distinct from prior->>'wonAt') then raise exception using errcode='22023',message='CRM_CLOSED_SALE_IMMUTABLE'; end if;
   if not (current_record->'history' @> prior->'history') then raise exception using errcode='22023',message='CRM_HISTORY_IMMUTABLE'; end if;
   for pr in select value from jsonb_array_elements(prior->'proposals') loop
    if not exists(select 1 from jsonb_array_elements(current_record->'proposals') p where p->>'id'=pr->>'id' and p->'version'=pr->'version' and (pr->>'status'='Rascunho' or (p-'status'-'acceptedAt')=(pr-'status'-'acceptedAt'))) then raise exception using errcode='22023',message='CRM_PROPOSAL_HISTORY_IMMUTABLE'; end if;
   end loop;
  end loop;
 end if;
 next_revision:=old_revision+1;
 next_payload:=jsonb_set(jsonb_set(p_state-'recovery','{revision}',to_jsonb(next_revision),true),'{updatedAt}',to_jsonb(now()),true);
 -- Child-first replacement, all atomic. Composite FKs and uniqueness reject inconsistent data.
 delete from public.crm_history where workspace_id=p_workspace;
 delete from public.crm_activities where workspace_id=p_workspace;
 delete from public.crm_proposals where workspace_id=p_workspace;
 delete from public.crm_opportunities where workspace_id=p_workspace;
 delete from public.crm_contacts where workspace_id=p_workspace;
 delete from public.crm_companies where workspace_id=p_workspace;
 delete from public.crm_services where workspace_id=p_workspace;
 insert into public.crm_contacts(workspace_id,id,name,phone,email,payload,created_at,updated_at)
 select p_workspace,x->>'id',x->>'name',coalesce(x->>'phone',''),coalesce(x->>'email',''),x,coalesce(nullif(x->>'createdAt','')::timestamptz,now()),now() from jsonb_array_elements(next_payload->'contacts') x;
 insert into public.crm_companies(workspace_id,id,name,document,payload)
 select p_workspace,x->>'id',coalesce(x->>'name',''),coalesce(x->>'doc',''),x from jsonb_array_elements(next_payload->'companies') x;
 insert into public.crm_services(workspace_id,id,name,base_one_off,base_mrr,payload)
 select p_workspace,x->>'id',x->>'name',(x->>'baseOneOff')::numeric,(x->>'baseMrr')::numeric,x from jsonb_array_elements(next_payload#>'{settings,services}') x;
 insert into public.crm_opportunities(workspace_id,id,contact_id,company_id,stage,items,diagnosis,won_snapshot,won_on,lost_on,reactivation_on,payload,created_at,updated_at)
 select p_workspace,x->>'id',x->>'contactId',x->>'companyId',x->>'stage',x->'items',coalesce(x->'diagnosis','{}'::jsonb),nullif(x->'wonSnapshot','null'::jsonb),nullif(x->>'wonAt','')::date,nullif(x->>'lostAt','')::date,nullif(x->>'reactivationAt','')::date,x-'proposals'-'history',coalesce(nullif(x->>'createdAt','')::timestamptz,now()),coalesce(nullif(x->>'updatedAt','')::timestamptz,now()) from jsonb_array_elements(next_payload->'opportunities') x;
 insert into public.crm_proposals(workspace_id,id,opportunity_id,version,code,status,items,pricing,valid_until,sent_on,payload,created_at,updated_at)
 select p_workspace,p->>'id',x->>'id',(p->>'version')::integer,coalesce(p->>'code',''),p->>'status',p->'items',p->'pricing',nullif(p->>'validity','')::date,nullif(p->>'sentAt','')::date,p,coalesce(nullif(p->>'createdAt','')::timestamptz,now()),now() from jsonb_array_elements(next_payload->'opportunities') x cross join lateral jsonb_array_elements(x->'proposals') p;
 insert into public.crm_activities(workspace_id,id,opportunity_id,type,due_on,due_time,done,completed_at,payload,created_at,updated_at)
 select p_workspace,x->>'id',x->>'opportunityId',x->>'type',(x->>'date')::date,nullif(x->>'time','')::time,coalesce((x->>'done')::boolean,false),nullif(x->>'completedAt','')::timestamptz,x,coalesce(nullif(x->>'createdAt','')::timestamptz,now()),now() from jsonb_array_elements(next_payload->'activities') x;
 insert into public.crm_history(workspace_id,id,opportunity_id,type,label,occurred_at,payload)
 select p_workspace,hx->>'id',x->>'id',hx->>'type',coalesce(hx->>'label',''),(hx->>'at')::timestamptz,hx from jsonb_array_elements(next_payload->'opportunities') x cross join lateral jsonb_array_elements(x->'history') hx;
 insert into public.crm_settings(workspace_id,payload,revision,updated_at) values(p_workspace,next_payload->'settings',next_revision,now()) on conflict(workspace_id) do update set payload=excluded.payload,revision=excluded.revision,updated_at=excluded.updated_at;
 insert into public.crm_sync_state(workspace_id,revision,payload,updated_by,updated_at) values(p_workspace,next_revision,next_payload,p_actor,now()) on conflict(workspace_id) do update set revision=excluded.revision,payload=excluded.payload,updated_by=excluded.updated_by,updated_at=excluded.updated_at;
 return jsonb_build_object('status','saved','revision',next_revision,'state',next_payload);
end
$crm$;
revoke all on function public.crm_sync_save(uuid,uuid,bigint,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.crm_sync_save(uuid,uuid,bigint,jsonb) to service_role;
comment on function public.crm_sync_save(uuid,uuid,bigint,jsonb) is 'Server-only compare-and-swap snapshot + relational projection. Actor must be verified by the authenticated Edge Function. Disabled per workspace until explicit migration.';
