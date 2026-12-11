create table public.crm_lead_inbox (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.crm_workspaces(id),
 campaign text not null check (campaign = 'do-zero-ao-cnpj'),
 name text not null check (char_length(name) between 3 and 120),
 phone text not null check (phone ~ '^55[0-9]{10,11}$'),
 interest text not null check (interest in ('abrir','ativo','regularizar','crescer','estudar')),
 contact_allowed boolean not null check (contact_allowed),
 consent_version text not null check (char_length(consent_version) between 1 and 64),
 consent_at timestamptz not null default now(),
 is_test boolean not null default true check (is_test),
 created_at timestamptz not null default now(),
 unique (workspace_id,campaign,phone,is_test),
 check (phone ~ '^5500[0-9]{9}$' and name like 'Teste homologacao %')
);
alter table public.crm_lead_inbox enable row level security;
revoke all on table public.crm_lead_inbox from public, anon, authenticated, service_role;
grant select,insert on table public.crm_lead_inbox to service_role;
comment on table public.crm_lead_inbox is 'Homologacao somente: fila de captacao com dados sinteticos, isolada de crm_sync_state. Sem acesso anon/authenticated; uso pelo servidor.';
