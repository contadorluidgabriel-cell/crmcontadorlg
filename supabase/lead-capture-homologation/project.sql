-- Homologacao: transformacao pura de lead sintetico, sem gravar no CRM.
create function public.crm_lead_test_project(p_state jsonb,p_lead jsonb)
returns jsonb language plpgsql immutable set search_path='' as $$
declare
 k text; tel text; interest text; lead_id text; dt text; ts text; source_label text := 'E-book — Do Zero ao CNPJ';
 ct jsonb; co jsonb; op jsonb;
begin
 if p_state->'schemaVersion' is distinct from '5'::jsonb then raise exception 'CRM_INVALID_STATE'; end if;
 foreach k in array array['contacts','companies','opportunities','activities'] loop
  if jsonb_typeof(p_state->k) is distinct from 'array' then raise exception 'CRM_INVALID_STATE'; end if;
 end loop;
 if p_lead->'is_test' is distinct from 'true'::jsonb or p_lead->>'campaign' is distinct from 'do-zero-ao-cnpj'
 or coalesce(p_lead->>'name','') not like 'Teste homologacao %'
 or coalesce(p_lead->>'phone','') !~ '^5500[0-9]{9}$'
 or coalesce(p_lead->>'id','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
 then raise exception 'CRM_TEST_ONLY'; end if;
 if p_lead->'contact_allowed' is distinct from 'true'::jsonb then return jsonb_build_object('status','download_only','state',p_state); end if;
 interest:=p_lead->>'interest';
 if interest is null or interest not in ('abrir','ativo','regularizar','crescer','estudar') then raise exception 'CRM_INVALID_INTEREST'; end if;
 if interest='estudar' then return jsonb_build_object('status','educational','state',p_state); end if;
 tel:=p_lead->>'phone'; lead_id:=p_lead->>'id'; ts:=p_lead->>'created_at';
 if ts is null or ts !~ '^\d{4}-\d{2}-\d{2}' then raise exception 'CRM_INVALID_DATE'; end if;
 dt:=left(ts,10);
 -- Preserve existing data: any matching phone requires manual review, no new opportunity.
 if exists(select 1 from jsonb_array_elements(p_state->'contacts') c where regexp_replace(coalesce(c->>'phone',''),'[^0-9]','','g') in (tel,substring(tel from 3))) then
 return jsonb_build_object('status','existing_contact','state',p_state); end if;
 ct:=jsonb_build_object('id','ct_lead_'||lead_id,'name',p_lead->>'name','phone',tel,'email','','city','','source',source_label,'createdAt',dt);
 co:=jsonb_build_object('id','co_lead_'||lead_id,'name','Empresa a identificar','doc','','type','A definir','city','');
 op:=jsonb_build_object('id','op_lead_'||lead_id,'contactId',ct->>'id','companyId',co->>'id','stage','Novo lead','temp','cold','source',source_label,'primaryServiceId','','items','[]'::jsonb,'createdAt',dt,'updatedAt',dt,'stageEnteredAt',dt,'wonAt','','wonSnapshot',null,'lostAt','','lostReason','','lostNote','','reactivationAt','','diagnosis','{}'::jsonb,'proposals','[]'::jsonb,'history',jsonb_build_array(jsonb_build_object('id','evt_lead_'||lead_id,'type','created','at',ts,'label','Captação de teste — e-book')),'note','Interesse informado: '||interest||'. Qualificar antes de oferecer serviço.','importMeta',jsonb_build_object('campaign','do-zero-ao-cnpj','captureId',lead_id,'consentVersion',p_lead->>'consent_version','consentAt',p_lead->>'consent_at','isTest',true));
 return jsonb_build_object('status','ready','state',jsonb_set(jsonb_set(jsonb_set(p_state,'{contacts}',(p_state->'contacts')||jsonb_build_array(ct)),'{companies}',(p_state->'companies')||jsonb_build_array(co)),'{opportunities}',(p_state->'opportunities')||jsonb_build_array(op)));
end $$;
revoke all on function public.crm_lead_test_project(jsonb,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.crm_lead_test_project(jsonb,jsonb) to service_role;
comment on function public.crm_lead_test_project(jsonb,jsonb) is 'Homologacao: projeta dados exclusivamente sinteticos; nao grava estado nem altera revisao.';
