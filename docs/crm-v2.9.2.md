# MCD V2.9.2
Consolida 2.8.7–2.9.2. MED permanece fora do escopo.
- Meu Dia: até 5 oportunidades distintas, ordenação transparente por urgência, data e score; não prevê probabilidade.
- Relatórios: mediana de dias até fechamento, ticket avulso e inicial mensal com snapshots, desconto efetivo estimado em 12 meses, serviços vendidos e conversão por canal na coorte. Sem inferência causal. Exportação agregada sem identificadores de clientes.
- Analista: conferência de faixa, DP, pró-labore, notas excedentes, planos alternativos, preços sob revisão. Alertas não são decisões fiscais. Atualize instruções e catálogo no GPT manualmente.
- Backup externo criptografado AES-GCM 256, PBKDF2 SHA256 600 mil iterações, salt e IV aleatórios, autenticação do conteúdo e validação de schema. Exportação manual no navegador; nenhum destino externo automático conectado. Verificação sem alterar base; recuperação integral somente em workspace vazio e administrador autorizado, revisão CAS 0. Não há restauração destrutiva de workspace existente. Senha não recuperável. Sem migração do banco.

Os 30 casos de referência (`scripts/analyst-benchmark.mjs`) são uma auditoria de decisões comerciais elaboradas para as instruções e o catálogo, não uma execução do GPT personalizado. A homologação dele requer atualização manual das instruções e comparação independente com os resultados esperados. 22 cenários de proposta e 8 de revisão humana. Não há envio automático de dados ao GPT nem backup automatizado para destino externo.
