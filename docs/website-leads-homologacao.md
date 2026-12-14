# Integração do site — preparação privada

Base CRM V2.9.2: 62d2ea262bddecbda0e1bc9648f5e6ffa860d56f. O contrato de entrada usa os campos mínimos definidos no projeto do site (V3.5.0 Conversão). `src/lib/websiteLead.js` normaliza e classifica uma solicitação previamente recebida por servidor confiável, sem gravar, enviar ou alterar contatos. Não está conectado à interface, à produção, à rede ou ao Supabase.

Executar `node --test scripts/website-lead.test.mjs`. Casos sintéticos cobrem formato, chaves indevidas, permissão específica, conflito de identidade, homônimo, reenvio e base bloqueada. A origem comercial sugerida é Site e o canal site/ebook é distinto. O identificador de aviso é provisório, a revisar antes da publicação. Não é autorização de marketing. A verificação de ID em histórico é preliminar, não uma garantia transacional.

Próximas etapas: endpoint público dedicado com controle de abuso, armazenamento isolado e leitura por membro autorizado, revisão autenticada, persistência com CAS e idempotência confirmada; testes concorrentes, permissões e fluxo completo. Não usar crm-sync como endpoint anônimo. Preservar versão do CRM em produção e MED fora do escopo.
