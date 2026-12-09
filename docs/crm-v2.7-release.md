# CRM V2.7 — migração, gravação e backups

A primeira importação é explícita, somente por administrador e somente quando a nuvem está vazia (CAS revisão 0). O usuário localiza a base do navegador ou escolhe JSON, confere totais, baixa a cópia original e confirma. A versão anterior do localStorage nunca é apagada. Uma base vazia exige confirmação separada. A nuvem passa a ser a fonte oficial após a migração.

Autosave com debounce de 1,6s, revisão do servidor, bloqueio em conflito ou resposta incerta, rascunhos locais separados por usuário/workspace/instância. Rascunhos são recuperáveis se a revisão coincidir; caso contrário, exportação e análise manual. Rascunhos são JSON no navegador, não criptografados, e exigem dispositivo confiável. Exportar antes de sair quando gravação falhar. Sem sobrescrita automática.

Backups por trigger: primeira revisão e dez recentes por workspace. Somente admin lê cópias históricas; sem delete no navegador. Exportação JSON do estado e revisões. Cópias no mesmo banco NÃO substituem backup externo; exportar para armazenamento externo seguro. Restauração integral de base antiga não sobrescreve automaticamente registros atuais; inicialização de workspace vazio a partir de backup é o fluxo seguro.

Limites: snapshot JSON de 2 MB, projeções relacionais refeitas atomicamente, um workspace de produção, permissões de editor/consulta não provisionadas. A restauração integral sobre a base ativa e o backup externo agendado não foram habilitados. Testes de API simulada no browser e SQL com fixtures revertidas; login real e migração dependem de ação do proprietário. Não inserir chaves privadas no repositório.
