# V2.7.3 — Persistência transacional

Supabase: 11 tabelas CRM, 10 originais + crm_sync_state. Snapshot schema 5 preserva campos/ordenação; projeções normalizadas são refeitas atomicamente. Bloqueio por workspace, CAS revision, RLS de leitura, RPC de gravação invoker exclusiva de service_role. Edge crm-sync valida o token no Auth e deriva actor do usuário autenticado; RPC revalida vínculo ativo admin/editor. Viewer lê, mas não grava. Sem permissões de gravação direta no browser. Sem mudança nas tabelas do MED.

O workspace real continua sync_enabled=false; nenhuma migração ou inicialização automática de dados. Limite provisório de 2 MB de JSON por snapshot, política de descontos máximos de 40%, validação de histórico/versões/vendas fechadas, referências e valores. Bases legadas incompatíveis exigem pré-validação. Não é backup externo. Testes SQL com registros fictícios revertidos; primeira gravação, atualização, revisão antiga, rollback, desconto/valor inválido, permissão, histórico e fechamento. A API foi instalada com JWT e verificação interna; o teste de ponta a ponta com credenciais reais e o fluxo de migração ainda são pendentes.

Prévia: leitura e gravação explícita, sem uso do armazenamento CRM local, revisão exibida, conflito não sobrescreve. A sincronização automática e o rascunho durável serão finalizados junto da migração. Não publicar em produção.
