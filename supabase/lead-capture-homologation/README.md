# Homologação da captação — V0.2

A tabela crm_lead_inbox aceita somente dados sintéticos. A função crm-lead-capture-test exige autenticação e associação administrativa ativa ao CRM. A função SQL crm_lead_test_project transforma um cadastro sintético em um estado schema 5, sem gravar no CRM. O servidor deve utilizar crm_sync_save com revisão esperada; nunca inserir diretamente nas tabelas comerciais.

Testes SQL executados em 11/12/2026: área descartável criada dentro de subtransação, sincronização inicial, fila sintética, projeção de contato/empresa provisória/oportunidade, preservação de configurações e atividades, duplicidade, ausência de autorização, interesse apenas educativo, sincronização com revisão 2, materialização de contato/oportunidade/histórico, conflito de revisão antiga, rollback da área descartável. Nenhum dado de produção deve ser usado no teste.

Decisões: telefone já existente exige revisão em vez de alteração automática; interesse apenas educativo não abre oportunidade; nenhuma oferta/preço inferido; autorização comercial opcional.

Não liberado ao público. Pendências: teste HTTP autenticado, compatibilidade do frontend, processamento transacional da fila com marcação idempotente, antispam, origem permitida, fluxo de revogação e retenção de dados, landing page e aprovação editorial. Não alterar main nem publicar em produção antes da validação.