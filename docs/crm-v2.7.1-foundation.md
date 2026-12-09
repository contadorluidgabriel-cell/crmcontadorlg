# V2.7.1 — Fundação do banco CRM

Migração aplicada em 09/12/2026 ao projeto Supabase existente do MED. Não reaplicar ao mesmo banco.

- Dez tabelas public.crm_*; workspaces comerciais independentes e vínculos explícitos.
- Sem herança automática das permissões MED; sem usuários ou dados de produção provisionados.
- RLS ativa; anon sem acesso; authenticated apenas SELECT com vínculo ativo ao workspace; service_role com CRUD. Escritas pelo navegador bloqueadas.
- Chaves estrangeiras compostas isolam workspaces, CNPJ normalizado único por workspace, versão de proposta única por oportunidade e valores não negativos no catálogo.
- Testes PostgreSQL com dados fictícios revertidos: acesso membro A/B, inativo/não membro, anon, bloqueio de gravação/escalada de função, referência entre workspaces, duplicidade de CNPJ/versão e valor negativo. Nenhum workspace/membro de teste permaneceu.
- Advisors: nenhum novo aviso de segurança CRM; índices novos inicialmente sem uso. Alertas anteriores do MED permanecem.
- Aplicativo V2.6.0 permanece usando armazenamento local. Login, sincronização, migração de dados e backup externo não incluídos nesta etapa.
- Próximo: autorização explícita do proprietário, login e sessão, API transacional de gravação/importação com controle de revisão e backup/restauração. Validar valores de itens e snapshots históricos no servidor antes de liberar gravação.
