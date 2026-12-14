
\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('11111111-0000-4000-8000-000000000001'),('11111111-0000-4000-8000-000000000002'),('11111111-0000-4000-8000-000000000003'),('11111111-0000-4000-8000-000000000004'),('11111111-0000-4000-8000-000000000005');
insert into crm_workspaces(id,name) values ('22222222-0000-4000-8000-000000000001','Fixture A'),('22222222-0000-4000-8000-000000000002','Fixture B');
insert into crm_members(workspace_id,user_id,role,active) values
('22222222-0000-4000-8000-000000000001','11111111-0000-4000-8000-000000000001','admin',true),
('22222222-0000-4000-8000-000000000002','11111111-0000-4000-8000-000000000002','editor',true),
('22222222-0000-4000-8000-000000000001','11111111-0000-4000-8000-000000000003','viewer',true),
('22222222-0000-4000-8000-000000000001','11111111-0000-4000-8000-000000000004','editor',false);
set local role service_role;
insert into crm_website_leads(workspace_id,request_id,channel,name,phone,email,interest,has_cnpj,ebook_slug,ebook_version,contact_permission,marketing_permission,notice_version) values
('22222222-0000-4000-8000-000000000001','33333333-0000-4000-8000-000000000001','ebook','Fictício A','91999999999','a@example.test','conteudo',false,'do-zero-ao-cnpj','1.0.0',false,false,'website-capture-v2'),
('22222222-0000-4000-8000-000000000002','33333333-0000-4000-8000-000000000001','site','Fictício B','91999999998','','abrir',null,null,null,true,false,'website-capture-v2');
do $$begin
 if (select count(*) from crm_website_leads)<>2 then raise exception 'Service read/insert failed';end if;
 begin
 insert into crm_website_leads(workspace_id,request_id,channel,name,phone,email,interest,has_cnpj,ebook_slug,ebook_version,contact_permission,marketing_permission,notice_version)
 select workspace_id,request_id,channel,name,phone,email,interest,has_cnpj,ebook_slug,ebook_version,contact_permission,marketing_permission,notice_version from crm_website_leads limit 1;
 raise exception 'Duplicate accepted'; exception when unique_violation then null;end;
 begin
 insert into crm_website_leads(workspace_id,request_id,channel,name,phone,email,interest,has_cnpj,ebook_slug,ebook_version,contact_permission,marketing_permission,notice_version)
 values('22222222-0000-4000-8000-000000000001',gen_random_uuid(),'ebook','Fictício','91999999999','','conteudo',null,null,null,false,false,'website-capture-v2');
 raise exception 'Invalid ebook accepted'; exception when check_violation then null;end;
 begin update crm_website_leads set marketing_permission=true;raise exception 'Service update allowed';exception when insufficient_privilege then null;end;
end$$;
reset role;
set local role anon;
do $$begin
 begin perform count(*) from crm_website_leads;raise exception 'Anon read allowed';exception when insufficient_privilege then null;end;
 begin insert into crm_website_leads default values;raise exception 'Anon insert allowed';exception when insufficient_privilege then null;end;
end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','11111111-0000-4000-8000-000000000001',true);
do $$begin
 if (select count(*) from crm_website_leads)<>1 or not exists(select 1 from crm_website_leads where name='Fictício A' and marketing_permission=false) then raise exception 'Admin scope failed';end if;
 begin insert into crm_website_leads default values;raise exception 'Client insert allowed';exception when insufficient_privilege then null;end;
 begin update crm_website_leads set marketing_permission=true;raise exception 'Client update allowed';exception when insufficient_privilege then null;end;
 begin delete from crm_website_leads;raise exception 'Client delete allowed';exception when insufficient_privilege then null;end;
end$$;
select set_config('request.jwt.claim.sub','11111111-0000-4000-8000-000000000002',true);
do $$begin if (select count(*) from crm_website_leads)<>1 or not exists(select 1 from crm_website_leads where name='Fictício B') then raise exception 'Editor scope failed';end if;end$$;
select set_config('request.jwt.claim.sub','11111111-0000-4000-8000-000000000003',true);
do $$begin if exists(select 1 from crm_website_leads) then raise exception 'Viewer read allowed';end if;end$$;
select set_config('request.jwt.claim.sub','11111111-0000-4000-8000-000000000004',true);
do $$begin if exists(select 1 from crm_website_leads) then raise exception 'Inactive member read allowed';end if;end$$;
select set_config('request.jwt.claim.sub','11111111-0000-4000-8000-000000000005',true);
do $$begin if exists(select 1 from crm_website_leads) then raise exception 'Nonmember read allowed';end if;end$$;
reset role;
rollback;
select 'PostgreSQL real: isolamento, grants, RLS, unicidade e integridade aprovados' as result;
