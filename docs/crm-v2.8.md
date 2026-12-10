# V2.8 — refinamento comercial
- Entrada direta quando há exatamente um vínculo autorizado; múltiplos escritórios mantêm seleção.
- Consulta de revisão a cada 20 segundos com página visível e ao voltar ao foco/online; busca do snapshot completo apenas quando necessário. Não aplica enquanto existe edição local pendente, modal/drawer aberto, campo em foco ou Configurações. CAS protege gravações concorrentes. Não é atualização instantânea nem merge automático.
- Lead exige nome, serviço opcional (sem serviço fictício), retorno e observação rápida opcionais. Não fecha venda sem serviço.
- Prévia separada do PDF salvo. Alterações não salvas bloqueiam PDF definitivo e fechamento pelo editor. Validade rápida, desconto promocional explícito, notas internas excluídas, identidade do escritório em texto. PDF via impressão do navegador.
- Indicador transversal de oportunidades ativas sem contato/retorno programado, sem duplicar o total da agenda. Filtros no Pipeline e Leads.
- Sem alterações de schema ou de dados de produção. Testes de navegador simulam API; não utilizam credenciais reais.
