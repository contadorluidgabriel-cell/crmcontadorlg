import { test, expect } from '@playwright/test'

const key = 'crm_luid_gabriel_v22'
const saved = page => page.evaluate(k => JSON.parse(localStorage.getItem(k)), key)
const drawer = page => page.locator('.drawer')
const dialog = (page, name) => page.getByRole('dialog', { name, exact: true })
const nav = (page, name) => page.getByRole('navigation', { name: 'Navegação principal' }).getByRole('button', {name, exact:true})
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Belem', year:'numeric', month:'2-digit', day:'2-digit' }).format(new Date())

async function open(page) {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Central Comercial', exact:true })).toBeVisible()
  await expect.poll(async () => (await saved(page))?.schemaVersion).toBe(5)
}
async function lead(page, name='Cliente E2E', company='Empresa E2E') {
  await page.getByRole('button', {name:'Novo lead',exact:true}).click()
  const modal=dialog(page,'Novo lead')
  await modal.getByLabel('Nome *',{exact:true}).fill(name)
  await modal.getByRole('button',{name:'Completar cadastro e valores'}).click()
  await modal.getByLabel('Empresa',{exact:true}).fill(company)
  const item=modal.locator('.service-pick.active')
  await item.getByLabel('Avulso',{exact:true}).fill('500')
  await item.getByLabel('MRR',{exact:true}).fill('250')
  await modal.getByRole('button',{name:'Salvar lead',exact:true}).click()
  await expect(drawer(page).getByRole('heading',{name,exact:true})).toBeVisible()
  await expect.poll(async()=> (await saved(page)).opportunities.length).toBe(1)
}
async function closeDrawer(page){
  await drawer(page).getByRole('button',{name:'Fechar',exact:true}).click()
  await expect(drawer(page)).toHaveCount(0)
}
async function proposal(page){
  await drawer(page).getByRole('button',{name:'Proposta',exact:true}).click()
  await drawer(page).getByLabel('Desconto avulso (R$)',{exact:true}).fill('450')
  await drawer(page).getByLabel('Desconto na mensalidade (%)',{exact:true}).fill('20')
  await drawer(page).getByLabel('Tipo do desconto mensal',{exact:true}).selectOption('temporary')
  await drawer(page).getByLabel('Duração do desconto (meses)',{exact:true}).fill('3')
  await drawer(page).getByLabel('Status',{exact:true}).selectOption('Enviada')
  await drawer(page).getByRole('button',{name:'Salvar proposta',exact:true}).click()
  await expect.poll(async()=> (await saved(page)).opportunities[0].proposals[0]?.pricing.oneOffDiscountValue).toBe(200)
}
async function schedule(page){
  await drawer(page).getByRole('button',{name:'Atividade',exact:true}).click()
  const modal=dialog(page,'Nova atividade')
  await modal.getByLabel('Tipo',{exact:true}).selectOption('Follow-up')
  await modal.getByLabel('Observação',{exact:true}).fill('Retorno E2E')
  await modal.getByLabel('Data',{exact:true}).fill(today())
  await modal.getByRole('button',{name:'Salvar',exact:true}).click()
  await expect.poll(async()=> (await saved(page)).activities.length).toBe(1)
}
async function importState(page, data){
  await page.locator('input[type=file]').setInputFiles({name:'fixture.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))})
}

test('cadastro, etapa, busca de empresa e persistência após recarga',async({page})=>{
  await open(page)
  expect((await saved(page)).opportunities).toHaveLength(0)
  await lead(page)
  await drawer(page).getByLabel('Etapa',{exact:true}).selectOption('Contato')
  await expect.poll(async()=> (await saved(page)).opportunities[0].stage).toBe('Contato')
  await closeDrawer(page)
  await nav(page,'Pipeline').click()
  await page.getByPlaceholder('Buscar lead, empresa ou serviço').fill('Empresa E2E')
  await expect(page.locator('.op-card')).toHaveCount(1)
  await expect(page.locator('.op-card')).toContainText('Cliente E2E')
  await page.reload()
  await page.getByLabel('Busca global').fill('Empresa E2E')
  await page.getByRole('listbox').getByRole('button').filter({hasText:'Cliente E2E'}).click()
  await expect(drawer(page).getByLabel('Etapa',{exact:true})).toHaveValue('Contato')
  expect((await saved(page)).contacts).toHaveLength(1)
})

test('proposta limita desconto, mantém versões e abre PDF histórico',async({page})=>{
  await open(page)
  await lead(page)
  await proposal(page)
  let p=(await saved(page)).opportunities[0].proposals[0]
  expect(p.pricing.mrrDiscountPercent).toBe(20)
  expect(p.pricing.mrrDiscountMonths).toBe(3)
  await expect(drawer(page).locator('.proposal-summary')).toContainText('300,00')
  await expect(drawer(page).locator('.proposal-summary')).toContainText('Após 3 meses')
  await drawer(page).getByLabel('Avulso base',{exact:true}).fill('600')
  await drawer(page).getByRole('button',{name:'Criar nova versão',exact:true}).click()
  await expect.poll(async()=> (await saved(page)).opportunities[0].proposals.length).toBe(2)
  const ps=(await saved(page)).opportunities[0].proposals
  expect(ps[0].items[0].oneOff).toBe(500)
  expect(ps[1].items[0].oneOff).toBe(600)
  const popupPromise=page.waitForEvent('popup')
  await drawer(page).getByRole('button',{name:'PDF V1',exact:true}).click()
  const pdf=await popupPromise
  await expect(pdf.locator('main')).toContainText('300,00')
  await expect(pdf.locator('main')).toContainText('250,00')
  await pdf.close()
})

test('follow-up concluído gera próximo passo; venda preserva valores e encerra pendências',async({page})=>{
  await open(page)
  await lead(page)
  await proposal(page)
  await schedule(page)
  await closeDrawer(page)
  await nav(page,'Atividades').click()
  await page.getByRole('button',{name:'Concluir + próximo',exact:true}).click()
  const modal=dialog(page,'Concluir atividade')
  await modal.getByRole('button',{name:'Amanhã',exact:true}).click()
  await modal.getByRole('button',{name:'Concluir atividade',exact:true}).click()
  await expect.poll(async()=> (await saved(page)).activities.length).toBe(2)
  expect((await saved(page)).activities.filter(a=>a.done)).toHaveLength(1)
  await page.getByLabel('Busca global').fill('Cliente E2E')
  await page.getByRole('listbox').getByRole('button').click()
  await drawer(page).getByRole('button',{name:'Proposta',exact:true}).click()
  await drawer(page).getByRole('button',{name:'Marcar como ganho',exact:true}).click()
  await dialog(page,'Confirmar fechamento').getByRole('button',{name:'Marcar como ganho',exact:true}).click()
  await expect.poll(async()=> (await saved(page)).opportunities[0].stage).toBe('Ganho')
  const state=await saved(page)
  expect(state.opportunities[0].wonSnapshot.oneOff).toBe(300)
  expect(state.opportunities[0].wonSnapshot.mrr).toBe(200)
  expect(state.activities.every(a=>a.done)).toBe(true)
  await expect(drawer(page).getByLabel('Avulso base',{exact:true})).toBeDisabled()
  await closeDrawer(page)
  await nav(page,'Relatórios').click()
  await expect(page.getByRole('heading',{name:'Relatórios Comerciais'})).toBeVisible()
  await expect(page.locator('.metrics-grid')).toContainText('300,00')
  await expect(page.locator('.metrics-grid')).toContainText('200,00')
})

test('backup inválido é rejeitado e backup anterior pode ser restaurado',async({page})=>{
  await open(page)
  await lead(page)
  await closeDrawer(page)
  await nav(page,'Configurações').click()
  const original=await saved(page)
  const invalid=structuredClone(original)
  delete invalid.settings
  await importState(page,invalid)
  await expect(page.locator('.toast')).toContainText('Backup inválido')
  expect((await saved(page)).contacts[0].name).toBe('Cliente E2E')
  const valid=structuredClone(original)
  valid.contacts[0].name='Cliente restaurável'
  await importState(page,valid)
  await expect.poll(async()=> (await saved(page)).contacts[0].name).toBe('Cliente restaurável')
  page.once('dialog',d=>d.accept())
  await page.getByRole('button',{name:'Restaurar backup anterior',exact:true}).click()
  await expect.poll(async()=> (await saved(page)).contacts[0].name).toBe('Cliente E2E')
  const downloadPromise=page.waitForEvent('download')
  await page.getByRole('button',{name:'Exportar backup',exact:true}).click()
  const download=await downloadPromise
  expect(download.suggestedFilename()).toContain('backup.json')
  expect(await download.failure()).toBeNull()
})

test('perda e reativação preservam evento no histórico',async({page})=>{
  await open(page)
  await lead(page)
  await drawer(page).getByLabel('Etapa',{exact:true}).selectOption('Perdido')
  const modal=dialog(page,'Marcar como perdida')
  await modal.getByLabel('Motivo',{exact:true}).selectOption('Preço')
  await modal.getByRole('button',{name:'Confirmar perda',exact:true}).click()
  await expect.poll(async()=> (await saved(page)).opportunities[0].stage).toBe('Perdido')
  await closeDrawer(page)
  await nav(page,'Reativação').click()
  await page.getByRole('button',{name:'Reativar',exact:true}).click()
  await expect.poll(async()=> (await saved(page)).opportunities[0].stage).toBe('Contato')
  expect((await saved(page)).opportunities[0].history.some(h=>h.type==='lost'&&h.reason==='Preço')).toBe(true)
})

test('segunda aba recebe revisão de dados e recarga mantém cadastros',async({page,context})=>{
  await open(page)
  const second=await context.newPage()
  await open(second)
  await lead(page)
  await second.getByLabel('Busca global').fill('Cliente E2E')
  await expect(second.getByRole('listbox').getByRole('button')).toContainText('Cliente E2E')
  await second.reload()
  expect((await saved(second)).opportunities).toHaveLength(1)
})

test.describe('mobile',()=>{
  test.use({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
  test('central e navegação mobile sem erros de execução',async({page})=>{
    const errors=[]
    page.on('pageerror',error=>errors.push(error.message))
    await open(page)
    const mobile=page.locator('.mobile-bottom-nav')
    await expect(mobile).toBeVisible()
    await mobile.getByRole('button',{name:'Leads',exact:true}).click()
    await expect(page.getByRole('heading',{name:'Leads',exact:true})).toBeVisible()
    await mobile.getByRole('button',{name:'Atividades',exact:true}).click()
    await expect(page.getByRole('heading',{name:'Atividades e Follow-ups',exact:true})).toBeVisible()
    expect(errors).toEqual([])
  })
})
