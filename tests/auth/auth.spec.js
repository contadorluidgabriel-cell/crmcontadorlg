import {encryptPortableBackup} from '../../src/lib/portableBackup.js'
import {approvedAnalysis} from '../fixtures/analyst.js'
import {test,expect} from '@playwright/test'
import {blankState} from '../../src/lib/storage.js'
const uid='22222222-2222-4222-8222-222222222222'
const user={id:uid,aud:'authenticated',role:'authenticated',email:'teste@example.test',app_metadata:{provider:'email'},user_metadata:{role:'admin'},created_at:'2026-01-01T00:00:00Z'}
const jwt=()=>[Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url'),Buffer.from(JSON.stringify({sub:uid,role:'authenticated',aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url'),'signature'].join('.')
async function stub(page,{member=true,invalid=false,unavailable=false,userUnavailable=false,cloud=null,multiple=false}={}){
 await page.route('https://auth-preview.example.test/**',async route=>{
  const url=new URL(route.request().url()),path=url.pathname
  const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS','content-type':'application/json'}
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers})
  if(path.endsWith('/token'))return route.fulfill({status:invalid?400:200,headers,json:invalid?{error:'invalid_grant',msg:'Invalid login credentials'}:{access_token:jwt(),refresh_token:'fake-refresh',expires_in:3600,token_type:'bearer',user}})
  if(path.endsWith('/user'))return route.fulfill({status:userUnavailable?503:200,headers,json:userUnavailable?{message:'unavailable'}:user})
  if(path.endsWith('/logout'))return route.fulfill({status:204,headers})
  if(path.endsWith('/crm_members'))return route.fulfill({status:(typeof unavailable==='function'?unavailable():unavailable)?503:200,headers,json:(typeof unavailable==='function'?unavailable():unavailable)?{message:'unavailable'}:member?[{workspace_id:'33333333-3333-4333-8333-333333333333',role:'admin',crm_workspaces:{name:'Escritório teste'}},...(multiple?[{workspace_id:'44444444-4444-4444-8444-444444444444',role:'admin',crm_workspaces:{name:'Outro escritório'}}]:[])]:[]})
  if(path.endsWith('/crm_workspaces'))return route.fulfill({status:200,headers,json:[{id:'33333333-3333-4333-8333-333333333333',name:'Escritório teste',sync_enabled:Boolean(cloud?.enabled)}]})
  if(path.endsWith('/crm_sync_state'))return route.fulfill({status:200,headers,json:cloud?.state?[{revision:cloud.state.revision,payload:cloud.state,updated_at:'2026-12-09T12:00:00Z'}]:[]})
  if(path.endsWith('/crm_revision_backups'))return route.fulfill({status:200,headers,json:url.searchParams.has('revision')?[{payload:cloud.state}]:[{revision:1,saved_at:'2026-12-09T12:00:00Z'}]})
  if(path.endsWith('/crm-sync')&&cloud){const input=route.request().postDataJSON();cloud.calls=(cloud.calls||0)+1;if(cloud.outage)return route.fulfill({status:503,headers,json:{status:'error'}});if(input.expectedRevision!==(cloud.state?.revision||0))return route.fulfill({status:200,headers,json:{status:'conflict',revision:cloud.state.revision}});cloud.state={...input.state,revision:(cloud.state?.revision||0)+1};return route.fulfill({status:200,headers,json:{status:'saved',revision:cloud.state.revision,state:cloud.state}})}
  return route.fulfill({status:404,headers,json:{}})
 })
}
async function login(page){await page.goto('/');await page.getByLabel('E-mail',{exact:true}).fill('teste@example.test');await page.getByLabel('Senha',{exact:true}).fill('fake-password');await page.getByRole('button',{name:'Entrar',exact:true}).click()}
test('sem sessão mostra somente login e não lê base comercial local',async({page})=>{await page.addInitScript(()=>localStorage.setItem('crm_luid_gabriel_v22','{"contacts":[{"name":"DADO PRIVADO"}]}'));await page.goto('/');await expect(page.getByRole('heading',{name:'Entrar no CRM'})).toBeVisible();await expect(page.getByText('DADO PRIVADO')).toHaveCount(0);await expect(page.getByRole('navigation')).toHaveCount(0)})
test('membro autorizado, recarga e saída local',async({page})=>{await stub(page,{multiple:true});await login(page);await expect(page.getByRole('heading',{name:'Acesso autorizado'})).toBeVisible();await expect(page.getByText('Escritório teste')).toBeVisible();await page.reload();await expect(page.getByRole('heading',{name:'Acesso autorizado'})).toBeVisible();await page.getByRole('button',{name:'Sair desta sessão'}).click();await expect(page.getByRole('heading',{name:'Entrar no CRM'})).toBeVisible()})
test('autenticado sem vínculo não obtém acesso mesmo com user_metadata admin',async({page})=>{await stub(page,{member:false});await login(page);await expect(page.getByRole('heading',{name:'Acesso não autorizado'})).toBeVisible();await expect(page.getByText('Escritório teste')).toHaveCount(0)})
test('senha incorreta não autentica',async({page})=>{await stub(page,{invalid:true});await login(page);await expect(page.getByRole('alert')).toContainText('Não foi possível entrar');await expect(page.getByRole('heading',{name:'Entrar no CRM'})).toBeVisible()})
test('falha de consulta de autorização bloqueia acesso e permite nova tentativa',async({page})=>{
 let unavailable=true
 await stub(page,{unavailable:()=>unavailable,multiple:true});await login(page)
 await expect(page.getByRole('heading',{name:'Autorização indisponível'})).toBeVisible({timeout:7000})
 await expect(page.getByRole('heading',{name:'Acesso autorizado'})).toHaveCount(0)
 await expect(page.getByText('Escritório teste')).toHaveCount(0)
 unavailable=false
 await page.getByRole('button',{name:'Tentar novamente'}).click()
 await expect(page.getByRole('heading',{name:'Acesso autorizado'})).toBeVisible()
})
test('servidor de identidade indisponível não concede autorização',async({page})=>{
 await stub(page,{userUnavailable:true});await login(page)
 await expect(page.getByRole('heading',{name:'Autorização indisponível'})).toBeVisible({timeout:7000})
 await expect(page.getByRole('heading',{name:'Acesso autorizado'})).toHaveCount(0)
})

async function openCloud(page,cloud){
 await stub(page,{cloud});await login(page)
}

async function openData(page){await page.getByRole('region',{name:'Sincronização em nuvem'}).getByRole('button').click();await expect(page.getByRole('region',{name:'Dados e segurança',exact:true})).toBeVisible()}
async function editGoal(page,value,{manual=true}={}){
 await openData(page)
 if(manual){const control=page.getByRole('checkbox',{name:'Gravação automática'});if(await control.isChecked())await control.uncheck()}
 await page.getByLabel('Meta de novos clientes',{exact:true}).fill(String(value))
 await page.getByRole('button',{name:'Salvar',exact:true}).click()
 if(manual)await expect(page.getByRole('region',{name:'Sincronização em nuvem'})).toContainText('Alterações não sincronizadas')
}
test('workspace real desabilitado não inicializa nem carrega o armazenamento local',async({page})=>{
 const cloud={enabled:false,calls:0}
 await openCloud(page,cloud)
 await expect(page.getByText('Aguardando migração segura. Nenhum dado local foi enviado.')).toBeVisible()
 expect(cloud.calls).toBe(0)
 await expect(page.getByRole('button',{name:'Gravar na nuvem'})).toHaveCount(0)
})
test('edição em nuvem usa revisão, salva, recarrega e não altera base local',async({page})=>{
 const cloud={enabled:true,state:{...blankState(),revision:1},calls:0}
 await page.addInitScript(()=>localStorage.setItem('crm_luid_gabriel_v22','{"private":"PRESERVAR"}'))
 await openCloud(page,cloud)
 await expect(page.getByRole('region',{name:'Sincronização em nuvem'})).toContainText('Dados sincronizados')
 await editGoal(page,11)
 await page.getByRole('button',{name:'Gravar na nuvem'}).click()
 await expect(page.getByRole('region',{name:'Dados e segurança',exact:true})).toContainText('Revisão atual: 2')
 expect(cloud.state.settings.goals.clients).toBe(11)
 expect(await page.evaluate(()=>localStorage.getItem('crm_luid_gabriel_v22'))).toBe('{"private":"PRESERVAR"}')
 await page.getByRole('button',{name:'Recarregar da nuvem'}).click()
 await expect(page.getByRole('region',{name:'Sincronização em nuvem'})).toContainText('Dados sincronizados')
 await page.getByRole('navigation',{name:'Navegação principal'}).getByRole('button',{name:'Configurações'}).click()
 await expect(page.getByLabel('Meta de novos clientes',{exact:true})).toHaveValue('11')
})
test('conflito bloqueia nova gravação e mantém opção de exportar rascunho',async({page})=>{
 const cloud={enabled:true,state:{...blankState(),revision:1},calls:0}
 await openCloud(page,cloud);await editGoal(page,11)
 cloud.state={...cloud.state,revision:2,settings:{...cloud.state.settings,goals:{...cloud.state.settings.goals,clients:99}}}
 await page.getByRole('button',{name:'Gravar na nuvem'}).click()
 await expect(page.getByRole('region',{name:'Sincronização em nuvem'})).toContainText('Conflito de revisão')
 await expect(page.getByRole('button',{name:'Gravar na nuvem'})).toBeDisabled()
 await expect(page.getByRole('button',{name:'Exportar rascunho'})).toBeEnabled()
 expect(cloud.state.settings.goals.clients).toBe(99)
 const downloadPromise=page.waitForEvent('download');await page.getByRole('button',{name:'Exportar rascunho'}).click();expect((await downloadPromise).suggestedFilename()).toBe('crm-rascunho-nuvem.json')
 page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Recarregar da nuvem'}).click()
 await expect(page.getByRole('region',{name:'Dados e segurança',exact:true})).toContainText('Revisão atual: 2')
})
test('gravação incerta bloqueia reenvio automático e preserva rascunho',async({page})=>{
 const cloud={enabled:true,state:{...blankState(),revision:1},calls:0,outage:true}
 await openCloud(page,cloud);await editGoal(page,12)
 await page.getByRole('button',{name:'Gravar na nuvem'}).click()
 await expect(page.getByRole('region',{name:'Sincronização em nuvem'})).toContainText('Gravação não confirmada')
 await expect(page.getByRole('button',{name:'Gravar na nuvem'})).toBeDisabled()
 await expect(page.getByRole('button',{name:'Exportar rascunho'})).toBeEnabled()
 expect(cloud.state.revision).toBe(1)
})

test('migração inicial exige exportação e confirmação e preserva a origem',async({page})=>{
 const original={...blankState(),revision:12,contacts:[{id:'c',name:'Cliente fictício',phone:'',email:''}]}
 const cloud={enabled:true,state:null,calls:0}
 await page.addInitScript(state=>localStorage.setItem('crm_luid_gabriel_v22',JSON.stringify(state)),original)
 await openCloud(page,cloud)
 await expect(page.getByRole('heading',{name:'Primeiro acesso · Migrar dados'})).toBeVisible()
 await page.getByRole('button',{name:'Localizar dados neste navegador'}).click()
 await expect(page.getByRole('button',{name:'Migrar para a nuvem'})).toBeDisabled()
 const dl=page.waitForEvent('download');await page.getByRole('button',{name:'Baixar backup original'}).click()
 expect((await dl).suggestedFilename()).toBe('crm-backup-antes-da-migracao.json')
 await page.getByRole('checkbox',{name:'Confirmei o arquivo baixado e quero inicializar esta base em nuvem.'}).check()
 await page.getByRole('button',{name:'Migrar para a nuvem'}).click()
 await expect(page.getByRole('region',{name:'Sincronização em nuvem'})).toContainText('Dados sincronizados')
 expect(cloud.state.contacts[0].name).toBe('Cliente fictício')
 expect(cloud.calls).toBe(1)
 expect(JSON.parse(await page.evaluate(()=>localStorage.getItem('crm_luid_gabriel_v22')))).toEqual(original)
})
test('autosave grava edição e cria revisão sem botão manual',async({page})=>{
 const cloud={enabled:true,state:{...blankState(),revision:1},calls:0}
 await openCloud(page,cloud)
 await editGoal(page,17,{manual:false})
 await expect(page.getByRole('region',{name:'Dados e segurança',exact:true})).toContainText('Revisão atual: 2',{timeout:10000})
 expect(cloud.state.settings.goals.clients).toBe(17)
 expect(cloud.calls).toBe(1)
})
test('rascunho persiste após recarga e só recupera com a mesma revisão',async({page})=>{
 const cloud={enabled:true,state:{...blankState(),revision:1},calls:0}
 await openCloud(page,cloud);await editGoal(page,18)
 await expect.poll(()=>page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('crm_cloud_draft_v1:')).length)).toBe(1)
 page.on('dialog',d=>d.accept());await page.reload()
 await openData(page)
 await expect(page.getByText('Rascunhos recuperáveis neste navegador')).toBeVisible()
 await page.getByRole('checkbox',{name:'Gravação automática'}).uncheck()
 await page.getByRole('button',{name:'Recuperar',exact:true}).click()
 await expect(page.getByRole('region',{name:'Sincronização em nuvem'})).toContainText('Alterações não sincronizadas')
 await page.getByRole('button',{name:'Gravar na nuvem'}).click()
 await expect(page.getByRole('region',{name:'Dados e segurança',exact:true})).toContainText('Revisão atual: 2')
 expect(cloud.state.settings.goals.clients).toBe(18)
})
test('administrador pode exportar revisão automática',async({page})=>{
 const cloud={enabled:true,state:{...blankState(),revision:1},calls:0}
 await openCloud(page,cloud)
 await openData(page)
 await page.getByRole('button',{name:'Versões de backup'}).click()
 await expect(page.getByText('Cópias automáticas no servidor')).toBeVisible()
 const dl=page.waitForEvent('download');await page.getByRole('button',{name:'Baixar JSON'}).click()
 expect((await dl).suggestedFilename()).toBe('crm-backup-revisao-1.json')
})

test('identidade do produto no login',async({page})=>{await page.goto('/');await expect(page.getByLabel('Meu CRM Digital',{exact:true})).toBeVisible();await expect(page).toHaveTitle('Meu CRM Digital');await expect(page.locator('.auth-brand')).toHaveText('MEU CRM DIGITAL')})

test('painel de nuvem fica apenas nas configurações e sair da conta encerra sessão',async({page})=>{
 const cloud={enabled:true,state:{...blankState(),revision:1},calls:0}
 await openCloud(page,cloud)
 await expect(page.getByRole('region',{name:'Sincronização em nuvem'})).toContainText('Dados sincronizados')
 await expect(page.getByRole('button',{name:'Gravar na nuvem'})).toHaveCount(0)
 await expect(page.locator('.cloud-sync-bar')).toHaveCount(0)
 await openData(page)
 await expect(page.getByRole('button',{name:'Gravar na nuvem'})).toBeDisabled()
 await page.getByRole('button',{name:'Sair da conta'}).click()
 await expect(page.getByRole('heading',{name:'Entrar no CRM'})).toBeVisible()
})

test('status compacto e configurações funcionam em tela móvel',async({page})=>{
 await page.setViewportSize({width:390,height:844})
 const cloud={enabled:true,state:{...blankState(),revision:1},calls:0}
 await openCloud(page,cloud)
 await expect(page.getByRole('region',{name:'Sincronização em nuvem'})).toBeVisible()
 await expect(page.getByRole('button',{name:'Gravar na nuvem'})).toHaveCount(0)
 await openData(page)
 await expect(page.getByRole('button',{name:'Versões de backup'})).toBeVisible()
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true)
})

test('um escritório entra direto e atualização remota preserva a página atual',async({page})=>{
 const cloud={enabled:true,state:{...blankState(),revision:1},calls:0}
 await openCloud(page,cloud)
 await expect(page.getByRole('heading',{name:'Meu Dia Comercial',exact:true})).toBeVisible()
 await expect(page.getByRole('button',{name:'Abrir CRM em nuvem'})).toHaveCount(0)
 await page.getByRole('navigation',{name:'Navegação principal'}).getByRole('button',{name:'Leads',exact:true}).click()
 cloud.state={...cloud.state,revision:2,contacts:[{id:'c-remote',name:'Contato remoto',phone:'',email:''}]}
 await page.evaluate(()=>{document.activeElement?.blur();window.dispatchEvent(new Event('online'))})
 await expect(page.getByText('Contato remoto',{exact:true})).toBeVisible({timeout:10000})
 await expect(page.getByRole('heading',{name:'Leads',exact:true})).toBeVisible()
 expect(cloud.calls).toBe(0)
})
test('atualização remota não descarta formulário de cadastro aberto',async({page})=>{
 const cloud={enabled:true,state:{...blankState(),revision:1},calls:0}
 await openCloud(page,cloud)
 await page.getByRole('button',{name:'Novo lead',exact:true}).click()
 await page.getByLabel('Nome *',{exact:true}).fill('Digitando lead')
 cloud.state={...cloud.state,revision:2,contacts:[{id:'c-remote',name:'Contato remoto'}]}
 await page.evaluate(()=>window.dispatchEvent(new Event('online')))
 await expect(page.getByRole('region',{name:'Sincronização em nuvem'})).toContainText('Atualização disponível')
 await expect(page.getByLabel('Nome *',{exact:true})).toHaveValue('Digitando lead')
 expect(cloud.calls).toBe(0)
 page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Cancelar',exact:true}).click()
 await page.getByRole('navigation',{name:'Navegação principal'}).getByRole('button',{name:'Leads',exact:true}).click()
 await page.evaluate(()=>{document.activeElement?.blur();window.dispatchEvent(new Event('online'))})
 await expect(page.getByText('Contato remoto',{exact:true})).toBeVisible()
})

test('verificação de gravação incerta permite tentar novamente só após confirmar revisão',async({page})=>{
 const cloud={enabled:true,state:{...blankState(),revision:1},calls:0,outage:true}
 await openCloud(page,cloud);await editGoal(page,13)
 await page.getByRole('button',{name:'Gravar na nuvem'}).click()
 await expect(page.getByRole('region',{name:'Sincronização em nuvem'})).toContainText('Gravação não confirmada')
 cloud.outage=false
 await page.getByRole('button',{name:'Verificar gravação anterior'}).click()
 await expect(page.getByRole('button',{name:'Gravar na nuvem'})).toBeEnabled()
 expect(cloud.state.revision).toBe(1)
 await page.getByRole('button',{name:'Gravar na nuvem'}).click()
 await expect(page.getByRole('region',{name:'Dados e segurança',exact:true})).toContainText('Revisão atual: 2')
 expect(cloud.state.settings.goals.clients).toBe(13)
})

test('Analista em nuvem cria proposta em revisão única e preserva após recarga',async({page})=>{
 const cloud={enabled:true,state:{...blankState(),revision:1},calls:0}
 await openCloud(page,cloud)
 await page.getByRole('navigation',{name:'Navegação principal'}).getByRole('button',{name:'Propostas',exact:true}).click()
 await page.getByRole('button',{name:'Importar do Analista',exact:true}).click()
 const m=page.getByRole('dialog',{name:'Importar do Analista',exact:true})
 await m.getByLabel('JSON aprovado').fill(JSON.stringify(approvedAnalysis()))
 await m.getByRole('button',{name:'Conferir JSON'}).click()
 await m.getByRole('checkbox',{name:/Conferi o cliente/}).check()
 await m.getByRole('button',{name:'Confirmar importação'}).click()
 await expect.poll(()=>cloud.state.revision).toBe(2)
 expect(cloud.calls).toBe(1);expect(cloud.state.opportunities[0].proposals[0].status).toBe('Rascunho')
 expect(cloud.state.opportunities[0].proposals[0].analystExportId).toBe('FICTICIO-001')
 await page.reload()
 await page.getByRole('navigation',{name:'Navegação principal'}).getByRole('button',{name:'Propostas',exact:true}).click()
 await expect(page.getByText('Contato fictício Analista',{exact:true})).toBeVisible()
})

test('Modelo personalizado sincroniza na nuvem e permanece após recarga',async({page})=>{
 const cloud={enabled:true,state:{...blankState(),revision:1},calls:0}
 await openCloud(page,cloud)
 await page.getByRole('navigation',{name:'Navegação principal'}).getByRole('button',{name:'Configurações',exact:true}).click()
 await page.getByLabel('Serviço do modelo').selectOption('MEI_DASN')
 await page.getByLabel('Escopo do modelo').fill('Escopo de teste na nuvem')
 await page.getByRole('button',{name:'Salvar modelo'}).click()
 await expect.poll(()=>cloud.state.settings.proposalTemplates?.MEI_DASN?.scope).toBe('Escopo de teste na nuvem')
 expect(cloud.state.revision).toBe(2)
 await page.reload()
 await page.getByRole('navigation',{name:'Navegação principal'}).getByRole('button',{name:'Configurações',exact:true}).click()
 await page.getByLabel('Serviço do modelo').selectOption('MEI_DASN')
 await expect(page.getByLabel('Escopo do modelo')).toHaveValue('Escopo de teste na nuvem')
})

test('Backup externo criptografado exporta, verifica e não altera revisão',async({page})=>{
 const cloud={enabled:true,state:{...blankState(),revision:1},calls:0}
 await openCloud(page,cloud);await page.getByRole('navigation',{name:'Navegação principal'}).getByRole('button',{name:'Configurações',exact:true}).click()
 const password='Senha de teste 123!'
 await page.getByLabel('Senha do backup (mínimo 12 caracteres)',{exact:true}).fill(password);await page.getByLabel('Repetir senha para exportar').fill(password)
 const dl=page.waitForEvent('download');await page.getByRole('button',{name:'Gerar backup criptografado'}).click();const file=await dl
 expect(file.suggestedFilename()).toBe('mcd-backup-criptografado-r1.json')
 await expect(page.getByText('Cópia criptografada gerada e conferida.',{exact:false})).toBeVisible()
 await page.getByLabel('Arquivo criptografado para verificar').setInputFiles(await file.path())
 await page.getByLabel('Senha do backup (mínimo 12 caracteres)',{exact:true}).fill(password)
 await page.getByRole('button',{name:'Verificar backup externo'}).click()
 await expect(page.getByText('Backup autenticado e validado.',{exact:false})).toBeVisible()
 expect(cloud.calls).toBe(0);expect(cloud.state.revision).toBe(1)
})

test('Recuperação de backup criptografado inicializa apenas workspace vazio confirmado',async({page})=>{
 const original={...blankState(),revision:12,contacts:[{id:'c',name:'Cliente fictício recuperação',phone:'',email:''}]},password='Senha forte de teste 123!'
 const envelope=await encryptPortableBackup(original,password),cloud={enabled:true,state:null,calls:0}
 await openCloud(page,cloud)
 await expect(page.getByRole('heading',{name:'Primeiro acesso · Migrar dados'})).toBeVisible()
 await page.locator('input[type=file]').setInputFiles({name:'backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(envelope))})
 await page.getByLabel('Senha do backup',{exact:true}).fill('Senha incorreta 123!')
 await page.getByRole('button',{name:'Descriptografar e conferir'}).click()
 await expect(page.getByRole('alert')).toContainText('Senha incorreta')
 expect(cloud.calls).toBe(0)
 await page.getByLabel('Senha do backup',{exact:true}).fill(password)
 await page.getByRole('button',{name:'Descriptografar e conferir'}).click()
 await expect(page.getByRole('button',{name:'Migrar para a nuvem'})).toBeDisabled()
 const dl=page.waitForEvent('download');await page.getByRole('button',{name:'Baixar backup original'}).click()
 expect((await dl).suggestedFilename()).toBe('mcd-backup-criptografado-original.json')
 await page.getByRole('checkbox',{name:'Confirmei o arquivo baixado e quero inicializar esta base em nuvem.'}).check()
 await page.getByRole('button',{name:'Migrar para a nuvem'}).click()
 await expect(page.getByRole('region',{name:'Sincronização em nuvem'})).toContainText('Dados sincronizados')
 expect(cloud.state.contacts[0].name).toBe(original.contacts[0].name);expect(cloud.state.revision).toBe(1);expect(cloud.calls).toBe(1)
})
