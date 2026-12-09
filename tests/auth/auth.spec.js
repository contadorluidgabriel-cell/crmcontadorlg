import {test,expect} from '@playwright/test'
const uid='22222222-2222-4222-8222-222222222222'
const user={id:uid,aud:'authenticated',role:'authenticated',email:'teste@example.test',app_metadata:{provider:'email'},user_metadata:{role:'admin'},created_at:'2026-01-01T00:00:00Z'}
const jwt=()=>[Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url'),Buffer.from(JSON.stringify({sub:uid,role:'authenticated',aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url'),'signature'].join('.')
async function stub(page,{member=true,invalid=false,unavailable=false,userUnavailable=false}={}){
 await page.route('https://auth-preview.example.test/**',async route=>{
  const url=new URL(route.request().url()),path=url.pathname
  const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS','content-type':'application/json'}
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers})
  if(path.endsWith('/token'))return route.fulfill({status:invalid?400:200,headers,json:invalid?{error:'invalid_grant',msg:'Invalid login credentials'}:{access_token:jwt(),refresh_token:'fake-refresh',expires_in:3600,token_type:'bearer',user}})
  if(path.endsWith('/user'))return route.fulfill({status:userUnavailable?503:200,headers,json:userUnavailable?{message:'unavailable'}:user})
  if(path.endsWith('/logout'))return route.fulfill({status:204,headers})
  if(path.endsWith('/crm_members'))return route.fulfill({status:(typeof unavailable==='function'?unavailable():unavailable)?503:200,headers,json:(typeof unavailable==='function'?unavailable():unavailable)?{message:'unavailable'}:member?[{workspace_id:'33333333-3333-4333-8333-333333333333',role:'admin',crm_workspaces:{name:'Escritório teste'}}]:[]})
  return route.fulfill({status:404,headers,json:{}})
 })
}
async function login(page){await page.goto('/');await page.getByLabel('E-mail',{exact:true}).fill('teste@example.test');await page.getByLabel('Senha',{exact:true}).fill('fake-password');await page.getByRole('button',{name:'Entrar',exact:true}).click()}
test('sem sessão mostra somente login e não lê base comercial local',async({page})=>{await page.addInitScript(()=>localStorage.setItem('crm_luid_gabriel_v22','{"contacts":[{"name":"DADO PRIVADO"}]}'));await page.goto('/');await expect(page.getByRole('heading',{name:'Entrar no CRM'})).toBeVisible();await expect(page.getByText('DADO PRIVADO')).toHaveCount(0);await expect(page.getByRole('navigation')).toHaveCount(0)})
test('membro autorizado, recarga e saída local',async({page})=>{await stub(page);await login(page);await expect(page.getByRole('heading',{name:'Acesso autorizado'})).toBeVisible();await expect(page.getByText('Escritório teste')).toBeVisible();await page.reload();await expect(page.getByRole('heading',{name:'Acesso autorizado'})).toBeVisible();await page.getByRole('button',{name:'Sair desta sessão'}).click();await expect(page.getByRole('heading',{name:'Entrar no CRM'})).toBeVisible()})
test('autenticado sem vínculo não obtém acesso mesmo com user_metadata admin',async({page})=>{await stub(page,{member:false});await login(page);await expect(page.getByRole('heading',{name:'Acesso não autorizado'})).toBeVisible();await expect(page.getByText('Escritório teste')).toHaveCount(0)})
test('senha incorreta não autentica',async({page})=>{await stub(page,{invalid:true});await login(page);await expect(page.getByRole('alert')).toContainText('Não foi possível entrar');await expect(page.getByRole('heading',{name:'Entrar no CRM'})).toBeVisible()})
test('falha de consulta de autorização bloqueia acesso e permite nova tentativa',async({page})=>{
 let unavailable=true
 await stub(page,{unavailable:()=>unavailable});await login(page)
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
