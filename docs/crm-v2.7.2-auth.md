# V2.7.2 — Autenticação (prévia isolada)

A conta existente do proprietário confirmado do MED recebeu um único vínculo admin no workspace comercial independente, sem modificar permissões do MED. Nenhum parceiro recebe acesso automático.

A prévia usa Supabase Auth por e-mail/senha, valida usuário no servidor e consulta a autorização de workspace protegida por RLS. Encerramento de sessão local, sem revogar sessões dos demais dispositivos; não abre dados locais nem grava no banco. Não disponibiliza autocadastro. Em erro de autorização, acesso bloqueado. A aplicação V2.6 permanece em produção.

Variáveis de compilação: VITE_CRM_AUTH_PREVIEW=true, VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY (somente chave publicável). Nunca utilizar service_role no frontend. Testes de navegador usam API simulada, sem credenciais reais. Próxima fase: API transacional de persistência, migração e testes reais de autenticação.

Tratamento de indisponibilidade: limite de quatro segundos para a validação de autorização, cancelamento da consulta PostgREST e descarte de respostas tardias. Erros de rede bloqueiam o acesso e permitem nova tentativa. Dependências fixadas no package-lock.json; CI usa npm ci.
