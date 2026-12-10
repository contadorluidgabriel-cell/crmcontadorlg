# V2.8.1 — Correções da auditoria
- Propostas novas gravam identificação do destinatário em cada versão; PDFs históricos anteriores à mudança sinalizam ausência de snapshot.
- Proteção de formulários contra descarte no modal/drawer, aviso ao recarregar/sair e alteração de cadastro compartilhado. Não substitui persistência de formulário não salvo após queda de energia.
- Atividades de oportunidades adiadas permanecem pausadas e visíveis; reativação devolve pendências à fila. Novas atividades apenas em oportunidades ativas. Atividades concluídas protegidas na interface/contexto.
- Recuperação de gravação incerta consulta a nuvem antes de liberar tentativa manual, sem sobrescrever outra revisão. Conflitos ainda exigem exportação/conferência; sem merge automático.
- Alerta de contatos homônimos e bloqueio quando telefone/e-mail coincidem com múltiplos contatos. MRR inicial e posterior à promoção em relatório, sem confundir com faturamento realizado.
- Ajustes pontuais de acessibilidade/responsividade. Não altera schema nem autenticação do MED. Backup externo, restauração integral e auditoria visual ampla permanecem pendentes.
