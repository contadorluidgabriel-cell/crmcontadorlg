# CRM Comercial — Contador Luid Gabriel

## V2.4.0 — integridade e operação

Versão oficial atual do CRM comercial do Contador Luid Gabriel.

O sistema é focado em captação, qualificação, diagnóstico, propostas, negociação, follow-up, reativação, fechamento e acompanhamento de indicadores comerciais. Depois do fechamento, a operação do cliente segue para o Meu Escritório Digital.

### Modelo comercial

```text
Contato
  └─ Empresa
      └─ Oportunidade
          ├─ Serviços
          ├─ Diagnóstico
          ├─ Propostas V1, V2, V3...
          ├─ Atividades / Follow-ups
          ├─ Histórico
          └─ Snapshot imutável da venda fechada
```

### V2.3.1 — funcionalidades preservadas

- Cadastro rápido com cadastro completo opcional.
- Busca global por cliente, telefone, e-mail, empresa, CNPJ, serviço ou etapa.
- Central Comercial com pipeline, prioridades, metas e leads parados.
- Pipeline por etapas com receita avulsa e MRR separados.
- Atividades e follow-ups com conclusão + próximo passo.
- Reativação de oportunidades perdidas ou adiadas.
- Propostas versionadas com escopo, exclusões, prazo, validade, valores e condições.
- Preço de tabela e preço final separados.
- Desconto avulso e mensal estruturado, permanente ou temporário, com teto comercial de 40%.
- PDF/A4 comercial com preço-base, desconto e preço final.
- Vendas ganhas congelam valores em `wonSnapshot`, preservando o histórico financeiro.
- Transições comerciais protegidas contra estados contraditórios.
- Relatórios por produção e por coorte.
- Catálogo com IDs estáveis compatíveis com o futuro Analista de Proposta.
- Schema 5 com migração segura do schema 4.
- Backups validados e modo de recuperação para formatos não reconhecidos.
- Proteção adicional contra sobrescrita entre abas.

### Stack

- React + JSX
- Vite
- Lucide React
- Fontsource Inter
- `localStorage` como persistência local atual

### Desenvolvimento

```bash
npm install
npm run dev
```

### Testes

```bash
npm test
```

### Build

```bash
npm run build
```

## Branches

- `main`: **versão oficial atual — V2.3.1**.
- `v2.3.1-integrity`: branch histórica da estabilização da V2.3.1.
- `v2.3-sales-ux`: branch histórica da V2.3.
- `v2.2-react`: fundação React anterior.

## Próximas evoluções

1. Importador JSON do **Analista de Proposta**.
2. Validação funcional completa desktop/mobile da versão oficial.
3. Publicação Vercel oficial conectada à `main`.
4. Persistência em banco quando o modelo comercial estiver consolidado.

### Regra de evolução

Mudanças que afetem preços, propostas, etapas, migração ou dados históricos devem incluir teste de domínio antes de chegar à `main`.

## V2.4.0

Correções de validação de backup, preços, agenda, datas, criação de oportunidade, PDF de versões antigas e confirmação de fechamento. A chave local e o schema 5 foram preservados. Novas instalações iniciam vazias; bases existentes não são apagadas. A sincronização entre abas é defensiva, não transacional.

## Testes de navegador (E2E)

O GitHub Actions executa os testes de domínio, a compilação e o Playwright em Chromium em cada PR e push para main. A suíte usa exclusivamente o servidor local de preview (127.0.0.1:4173), contextos descartáveis e dados fictícios. Não usa o CRM publicado nem dados reais. Para executar localmente: `npm install`, `npx playwright install chromium`, `npm run build`, `npm run test:e2e`. O relatório HTML fica em `playwright-report/` e é anexado ao workflow. A aprovação de CI deve anteceder a publicação de novas versões.

## V2.5.0 — Meu Dia Comercial

Central operacional com pendências acionáveis, retornos de hoje e atrasados, propostas a enviar ou vencer, negociações sem retorno, reativações previstas e produção diária. As oportunidades com compromisso futuro não aparecem como pendência imediata, salvo proposta cuja validade termina antes do retorno agendado. Atividades concluídas automaticamente por encerramento da venda não contam como trabalho manual. Metas mensais e filtros de período ficam em Relatórios. Mantém schema 5 e armazenamento anterior. Novos testes de domínio e navegador cobrem classificação e execução pela agenda.

## V2.5.1 — Atendimento simplificado

Registro direto pela agenda, opções rápidas de retorno (hoje, amanhã, 3 ou 7 dias, data livre ou nenhum novo retorno), ajuste explícito de follow-up existente, prevenção de duplicidade por oportunidade/tipo/data, resultado opcional da conclusão e histórico persistente. Primeiro contato move Novo lead para Contato. Nenhum envio automático, IA ou migração de dados. Mantém schema 5.

## V2.6.0 — Fluxo comercial

Pipeline simplificado com opção detalhada, sem migração de etapas. Contatos expansíveis e reutilização explícita de empresas. Busca tolerante a acentos e pontuação; filtros de propostas e atividades, separação de reativações sem data, simulação de 12 meses e histórico de perdas após reativação. Não altera o schema 5. Banco de dados e autenticação ainda não fazem parte desta versão.

## V2.7 — CRM em nuvem

Login Supabase, autorização comercial independente, gravação transacional com revisão, autosave, migração inicial explícita e cópias automáticas de revisões. Consulte docs/crm-v2.7-release.md. O armazenamento local antigo não é apagado. O backup externo deve ser exportado para local seguro.
