alter table public.crm_lead_inbox
 add column processing_status text not null default 'pending' check (processing_status in ('pending','processed','educational')),
 add column processed_at timestamptz,
 add constraint crm_lead_inbox_processing_check check ((processing_status='pending')=(processed_at is null));
grant update(processing_status,processed_at) on public.crm_lead_inbox to service_role;
-- Only synthetic rows. The original CRM is never passed to crm_sync_save.
create function public.crm_lead_test_process(p_workspace uuid,p_actor uuid,p_case integer)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare l public.crm_lead_inbox%rowtype; w uuid; s jsonb; r jsonb; v jsonb;
begin
 if p_case is null or p_case not between 1 and 999 then raise exception using errcode='22023',message='INVALID_CASE'; end if;
 if not exists(select 1 from public.crm_members where workspace_id=p_workspace and user_id=p_actor and active and role='admin') then raise exception using errcode='42501',message='FORBIDDEN'; end if;
 select * into l from public.crm_lead_inbox where workspace_id=p_workspace and campaign='do-zero-ao-cnpj' and phone='5500'||lpad(p_case::text,9,'0') and is_test for update;
 if not found then return jsonb_build_object('status','not_found'); end if;
 if l.processing_status<>'pending' then return jsonb_build_object('status',l.processing_status,'repeated',true); end if;
 if l.interest='estudar' then
  update public.crm_lead_inbox set processing_status='educational',processed_at=now() where id=l.id;
  return jsonb_build_object('status','educational','repeated',false);
 end if;
 s:=jsonb_build_object('schemaVersion',5,'revision',0,'contacts','[]'::jsonb,'companies','[]'::jsonb,'opportunities','[]'::jsonb,'activities','[]'::jsonb,'settings',jsonb_build_object('staleDays',5,'goals',jsonb_build_object('clients',0,'mrr',0,'oneOff',0),'services','[]'::jsonb,'messages','{}'::jsonb,'commercialRules',jsonb_build_object('maxDiscountPercent',40)));
 begin
  insert into public.crm_workspaces(name,sync_enabled) values('Homologacao transacional descartavel',true) returning id into w;
  insert into public.crm_members(workspace_id,user_id,role) values(w,p_actor,'admin');
  v:=public.crm_sync_save(w,p_actor,0,s);
  if v->>'status' is distinct from 'saved' then raise exception 'INITIAL_SYNC_FAILED'; end if;
  r:=public.crm_lead_test_project(v->'state',to_jsonb(l));
  if r->>'status' is distinct from 'ready' then raise exception 'PROJECTION_FAILED'; end if;
  v:=public.crm_sync_save(w,p_actor,1,r->'state');
  if v->>'status' is distinct from 'saved' or (v->>'revision')::int<>2 then raise exception 'SYNC_FAILED'; end if;
  if (select count(*) from public.crm_contacts where workspace_id=w)<>1 or (select count(*) from public.crm_opportunities where workspace_id=w and stage='Novo lead')<>1 then raise exception 'MATERIALIZATION_FAILED'; end if;
  raise exception using errcode='P1235',message='rollback disposable workspace';
 exception when sqlstate 'P1235' then null;
 end;
 if exists(select 1 from public.crm_workspaces where id=w) then raise exception 'ROLLBACK_FAILED'; end if;
 update public.crm_lead_inbox set processing_status='processed',processed_at=now() where id=l.id;
 return jsonb_build_object('status','processed','repeated',false);
end $$;
revoke all on function public.crm_lead_test_process(uuid,uuid,integer) from public,anon,authenticated,service_role;
grant execute on function public.crm_lead_test_process(uuid,uuid,integer) to service_role;
comment on function public.crm_lead_test_process(uuid,uuid,integer) is 'Synthetic queue worker: locks each row, validates CRM sync in a rolled-back disposable workspace, records only test status.';
