-- Additive: preserve numeric legacy index, enforce canonical identity for both formats.
CREATE UNIQUE INDEX IF NOT EXISTS crm_company_cnpj_alphanumeric_unique_idx
ON public.crm_companies (workspace_id, (upper(regexp_replace(document,'[./[:space:]-]','','g'))))
WHERE upper(regexp_replace(document,'[./[:space:]-]','','g')) ~ '^[A-Z0-9]{12}[0-9]{2}$';
