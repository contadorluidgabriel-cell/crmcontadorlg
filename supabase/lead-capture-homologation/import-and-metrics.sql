-- V0.5: real-shaped intake processing, restricted to service and admin actor.
-- Campaign must remain disabled until UI, HTTP and privacy release gates pass.
alter table public.crm_lead_intake drop constraint crm_lead_intake_status_check,
 add constraint crm_lead_intake_status_check check (status in ('pending','educational','review','imported','revoked')),
 add column imported_at timestamptz,
 add column opportunity_id text,
 add constraint crm_lead_intake_import_link check ((imported_at is null)=(opportunity_id is null)),
 add constraint crm_lead_intake_imported_check check (status<>'imported' or opportunity_id is not null);
grant update(imported_at,opportunity_id) on public.crm_lead_intake to service_role;

create function public.crm_lead_import(p_workspace uuid,p_actor uuid,p_id uuid,p_expected_revision bigint)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare l public.crm_lead_intake%rowtype; s jsonb; rev bigint; result jsonb; enabled boolean;
 ct jsonb; co jsonb; op jsonb; x text; dt text; stamp text; label text:='E-book — Do Zero ao CNPJ';
begin
 if p_expected_revision is null or p_expected_revision<0 then raise exception using errcode='22023',message='INVALID_REVISION'; end if;
 select sync_enabled into enabled from public.crm_workspaces where id=p_workspace for update;
 if not found or not exists(select 1 from public.crm_members where workspace_id=p_workspace and user_id=p_actor and active and role='admin') then raise exception using errcode='42501',message='FORBIDDEN'; end if;
 select * into l from public.crm_lead_intake where workspace_id=p_workspace and id=p_id for update;
 if not found then return jsonb_build_object('status','not_found'); end if;
 if l.status<>'pending' then return jsonb_build_object('status',l.status,'repeated',true); end if;
 if not enabled or not exists(select 1 from public.crm_lead_capture_config where campaign=l.campaign and workspace_id=p_workspace and enabled) then return jsonb_build_object('status','disabled'); end if;
 select revision,payload into rev,s from public.crm_sync_state where workspace_id=p_workspace;
 if not found then return jsonb_build_object('status','not_initialized'); end if;
 if rev<>p_expected_revision then return jsonb_build_object('status','conflict','revision',rev); end if;
 -- Existing contacts require review; do not modify or duplicate a client's data.
 if exists(select 1 from jsonb_array_elements(s->'contacts') c where regexp_replace(coalesce(c->>'phone',''),'[^0-9]','','g') in(l.phone,substring(l.phone from 3),'00'||l.phone)) then
  update public.crm_lead_intake set status='review' where id=l.id;
  return jsonb_build_object('status','review','repeated',false);
 end if;
 if l.interest='estudar' then update public.crm_lead_intake set status='educational' where id=l.id; return jsonb_build_object('status','educational'); end if;
 x:=l.id::text; stamp:=to_char(l.consent_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'); dt:=(l.consent_at at time zone 'America/Belem')::date::text;
 ct:=jsonb_build_object('id','ct_lead_'||x,'name',l.name,'phone',l.phone,'email','','city','','source',label,'createdAt',dt);
 co:=jsonb_build_object('id','co_lead_'||x,'name','Empresa a identificar','doc','','type','A definir','city','');
 op:=jsonb_build_object('id','op_lead_'||x,'contactId',ct->>'id','companyId',co->>'id','stage','Novo lead','temp','cold','source',label,'primaryServiceId','','items','[]'::jsonb,'createdAt',dt,'updatedAt',dt,'stageEnteredAt',dt,'wonAt','','wonSnapshot',null,'lostAt','','lostReason','','lostNote','','reactivationAt','','diagnosis','{}'::jsonb,'proposals','[]'::jsonb,'history',jsonb_build_array(jsonb_build_object('id','evt_lead_'||x,'type','created','at',stamp,'label','Captação autorizada — e-book')),'note','Interesse informado: '||l.interest||'. Qualificar antes de oferecer serviço.','importMeta',jsonb_build_object('campaign',l.campaign,'captureId',x,'consentVersion',l.consent_version,'consentAt',stamp,'contactAllowed',true));
 s:=jsonb_set(jsonb_set(jsonb_set(s,'{contacts}',(s->'contacts')||jsonb_build_array(ct)),'{companies}',(s->'companies')||jsonb_build_array(co)),'{opportunities}',(s->'opportunities')||jsonb_build_array(op));
 result:=public.crm_sync_save(p_workspace,p_actor,rev,s);
 if result->>'status' is distinct from 'saved' then raise exception 'CRM_SAVE_FAILED'; end if;
 update public.crm_lead_intake set status='imported',imported_at=now(),opportunity_id=op->>'id' where id=l.id;
 return jsonb_build_object('status','imported','revision',result->'revision','repeated',false);
end $$;

-- Preserve the previous signature. Revoke even if the campaign is disabled.
-- Do not change commercial stage, values or historical events.
create or replace function public.crm_lead_capture_revoke(p_workspace uuid,p_actor uuid,p_id uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare l public.crm_lead_intake%rowtype; s jsonb; rev bigint; r jsonb; op jsonb; ops jsonb; stamp text; dt text; enabled boolean;
begin
 select sync_enabled into enabled from public.crm_workspaces where id=p_workspace for update;
 if not found or not exists(select 1 from public.crm_members where workspace_id=p_workspace and user_id=p_actor and active and role='admin') then raise exception using errcode='42501',message='FORBIDDEN'; end if;
 select * into l from public.crm_lead_intake where workspace_id=p_workspace and id=p_id for update;
 if not found or l.revoked_at is not null then return jsonb_build_object('status','handled'); end if;
 -- Queue is authoritative; if sync is unavailable, retain revoked state and report UI propagation pending.
 update public.crm_lead_intake set status='revoked',revoked_at=now(),revoked_by=p_actor where id=l.id;
 if l.opportunity_id is null then return jsonb_build_object('status','handled','crmPropagation','not_applicable'); end if;
 if not enabled then return jsonb_build_object('status','handled','crmPropagation','pending'); end if;
 select revision,payload into rev,s from public.crm_sync_state where workspace_id=p_workspace;
 if not found then return jsonb_build_object('status','handled','crmPropagation','pending'); end if;
 select value into op from jsonb_array_elements(s->'opportunities') where value->>'id'=l.opportunity_id;
 if not found then return jsonb_build_object('status','handled','crmPropagation','pending'); end if;
 stamp:=to_char(now() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'); dt:=(now() at time zone 'America/Belem')::date::text;
 op:=jsonb_set(op,'{importMeta}',coalesce(op->'importMeta','{}'::jsonb)||jsonb_build_object('contactAllowed',false,'consentRevokedAt',stamp),true);
 op:=jsonb_set(op,'{history}',(op->'history')||jsonb_build_array(jsonb_build_object('id','evt_revoke_'||l.id::text,'type','note','at',stamp,'label','Autorização comercial do e-book revogada — não abordar por esta campanha')),true);
 op:=jsonb_set(op,'{note}',to_jsonb('NÃO CONTATAR por esta campanha: autorização revogada.'||chr(10)||coalesce(op->>'note','')),true);
 op:=jsonb_set(op,'{updatedAt}',to_jsonb(dt),true);
 select jsonb_agg(case when value->>'id'=l.opportunity_id then op else value end order by ordinality) into ops from jsonb_array_elements(s->'opportunities') with ordinality;
 begin
  r:=public.crm_sync_save(p_workspace,p_actor,rev,jsonb_set(s,'{opportunities}',ops));
  if r->>'status' is distinct from 'saved' then raise exception 'CRM_SAVE_FAILED'; end if;
 exception when others then return jsonb_build_object('status','handled','crmPropagation','pending'); end;
 return jsonb_build_object('status','handled','crmPropagation','saved');
end $$;

create function public.crm_lead_metrics(p_workspace uuid,p_actor uuid)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare result jsonb;
begin
 if not exists(select 1 from public.crm_members where workspace_id=p_workspace and user_id=p_actor and active and role='admin') then raise exception using errcode='42501',message='FORBIDDEN'; end if;
 select jsonb_build_object('authorized',count(*) filter(where l.revoked_at is null),'revoked',count(*) filter(where l.revoked_at is not null),'pending',count(*) filter(where l.status='pending'),'review',count(*) filter(where l.status='review'),'educational',count(*) filter(where l.status='educational'),'imported',count(l.opportunity_id),'wonOpportunities',count(*) filter(where o.stage='Ganho'),'visits',null,'downloads',null)
 into result from public.crm_lead_intake l left join public.crm_opportunities o on o.workspace_id=l.workspace_id and o.id=l.opportunity_id where l.workspace_id=p_workspace and l.campaign='do-zero-ao-cnpj';
 return result;
end $$;
revoke all on function public.crm_lead_import(uuid,uuid,uuid,bigint),public.crm_lead_capture_revoke(uuid,uuid,uuid),public.crm_lead_metrics(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.crm_lead_import(uuid,uuid,uuid,bigint),public.crm_lead_capture_revoke(uuid,uuid,uuid),public.crm_lead_metrics(uuid,uuid) to service_role;
