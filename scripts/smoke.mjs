import assert from 'node:assert/strict'
import { createSeed } from '../src/data/seed.js'
import { activityGroup, commercialPricing, proposalCode, activeOpportunity, canSetStage, cohortData, createWonSnapshot, funnelData, opportunityTotals, pipelineSummary, proposalTotals, reportData, serviceNames } from '../src/lib/domain.js'
import { migrateLegacy, migrateV4ToV5, SCHEMA_VERSION, validateState, blankState, loadState, saveState, STORAGE_KEY } from '../src/lib/storage.js'
import { todayStr, addDays, periodMatches } from '../src/lib/utils.js'

const state=createSeed()
assert.equal(state.schemaVersion,SCHEMA_VERSION)
assert.equal(SCHEMA_VERSION,5)
assert.ok(state.contacts.length>0)
assert.ok(state.opportunities.length>0)
assert.equal(state.opportunities.filter(activeOpportunity).some(o=>o.stage==='Adiado'),false)
validateState(state)

const pipe=pipelineSummary(state)
assert.equal(pipe.count,state.opportunities.filter(activeOpportunity).length)
assert.ok(pipe.oneOff>=0)
assert.ok(pipe.mrr>=0)

const report=reportData(state,'month')
assert.ok(report.revenue.mrr>=0)
assert.ok(state.opportunities.every(o=>serviceNames(o).length>0))

const funnel=funnelData(state,'all')
assert.equal(funnel[0].count,state.opportunities.length)
for(let i=1;i<funnel.length;i++)assert.ok(funnel[i].count<=funnel[i-1].count,'Funil acumulado não pode crescer nas etapas posteriores')

const cohort=cohortData(state,'all')
assert.equal(cohort.cohort.length,state.opportunities.length)
assert.ok(cohort.decisionConversion>=0&&cohort.decisionConversion<=100)

const discounted={items:[{serviceId:'x',name:'Teste',oneOff:500,mrr:500,tableOneOff:500,tableMrr:500}],pricing:{oneOffDiscountType:'percent',oneOffDiscountValue:40,mrrDiscountPercent:20,mrrDiscountType:'temporary',mrrDiscountMonths:3}}
const dt=proposalTotals(discounted)
assert.equal(dt.oneOff,300)
assert.equal(dt.mrr,400)
assert.equal(dt.oneOffDiscount,200)
assert.equal(dt.mrrDiscount,100)

const won={id:'won',stage:'Ganho',wonAt:todayStr(),items:discounted.items,proposals:[{id:'p1',version:1,status:'Aceita',...discounted}],wonSnapshot:null,history:[],createdAt:todayStr(),updatedAt:todayStr(),stageEnteredAt:todayStr()}
won.wonSnapshot=createWonSnapshot(won,won.proposals[0])
assert.equal(opportunityTotals(won).mrr,400)
won.proposals.push({id:'p2',version:2,status:'Rascunho',items:[{serviceId:'x',name:'Teste',oneOff:0,mrr:50,tableOneOff:0,tableMrr:50}],pricing:{oneOffDiscountType:'amount',oneOffDiscountValue:0,mrrDiscountPercent:0,mrrDiscountType:'permanent',mrrDiscountMonths:0}})
assert.equal(opportunityTotals(won).mrr,400,'Venda ganha deve usar snapshot, não a proposta mais recente')
assert.equal(canSetStage(won,'Contato'),false,'Venda ganha não pode voltar para etapa ativa por setStage genérico')
assert.equal(canSetStage({stage:'Proposta'},'Negociação'),true)
assert.equal(canSetStage({stage:'Proposta'},'Ganho'),false,'Ganho deve usar ação específica')

const legacy={settings:{services:[{name:'Contabilidade mensal',kind:'Recorrente',base:350}]},leads:[{id:'l1',name:'Teste',phone:'91999999999',company:'Teste LTDA',type:'ME',service:'Contabilidade mensal',stage:'Ganho',created:'2026-08-01',updated:todayStr(),wonAt:todayStr(),mrr:350,proposal:{monthly:350,status:'Aceita'},history:[]}],activities:[]}
const migrated=migrateLegacy(legacy)
validateState(migrated)
assert.equal(migrated.contacts.length,1)
assert.equal(migrated.opportunities.length,1)
assert.ok(migrated.opportunities[0].wonSnapshot)
assert.equal(reportData(migrated,'month').won.length,1,'Venda deve cair no mês do wonAt, não no mês de criação do lead')
assert.equal(cohortData(migrated,'month').cohort.length,0,'Coorte do mês deve usar createdAt e não wonAt')

const v4={...createSeed(),schemaVersion:4,revision:0}
delete v4.opportunities[0].wonSnapshot
const migratedV4=migrateV4ToV5(v4)
assert.equal(migratedV4.schemaVersion,5)
validateState(migratedV4)
assert.ok(migratedV4.settings.services.some(s=>s.id==='MEI_ABERTURA'))
assert.ok(migratedV4.settings.services.some(s=>s.id==='SN_ABERTURA'))

console.log('CRM V2.3.1 integrity smoke tests: OK')

const cap={items:[{oneOff:500,mrr:500}],pricing:{oneOffDiscountType:'amount',oneOffDiscountValue:450,mrrDiscountPercent:90,mrrDiscountType:'temporary',mrrDiscountMonths:0}}
const limited=commercialPricing(cap)
assert.equal(limited.oneOffDiscountValue,200)
assert.equal(limited.mrrDiscountPercent,40)
assert.equal(limited.mrrDiscountMonths,1)
assert.equal(proposalTotals({...cap,pricing:limited}).oneOff,300)
assert.equal(proposalTotals({...cap,pricing:limited}).mrrAfterPromotion,500)
assert.equal(proposalTotals({items:[{oneOff:-100,mrr:200}]}).oneOffDiscount,0)
assert.equal(proposalTotals({items:[{oneOff:'x',mrr:200}]}).oneOff,0)
assert.equal(periodMatches(addDays(todayStr(),2),'7'),false)
assert.equal(periodMatches(addDays(todayStr(),-6),'7'),true)
assert.equal(periodMatches(addDays(todayStr(),-7),'7'),false)
assert.notEqual(proposalCode('op_a'),proposalCode('op_b'))
assert.equal(activityGroup({date:addDays(todayStr(),-1),done:false}),'overdue')
assert.equal(activityGroup({date:todayStr(),time:'00:00',done:true}),'completed')
assert.equal(activityGroup({date:addDays(todayStr(),1),done:false}),'upcoming')
for(const mutate of [s=>delete s.settings,s=>s.opportunities[0].proposals=[{id:'bad',version:1}],s=>s.opportunities[0].stage='ABC',s=>s.opportunities[0].items[0].oneOff=-10,s=>s.opportunities.push({...s.opportunities[0]})]){
 const invalid=createSeed();mutate(invalid);assert.throws(()=>validateState(invalid))
}
validateState(blankState())
const disk=new Map()
globalThis.localStorage={getItem:k=>disk.get(k)??null,setItem:(k,v)=>disk.set(k,String(v)),removeItem:k=>disk.delete(k)}
assert.equal(loadState().opportunities.length,0)
assert.equal(saveState({...blankState(),revision:2}),true)
assert.equal(saveState({...blankState(),revision:1}),false)
assert.equal(loadState().revision,2)
disk.set(STORAGE_KEY,'{malformed')
assert.equal(loadState().recovery.blocked,true)
assert.equal(loadState().recovery.rawState,'{malformed')
assert.equal(saveState(loadState()),false)
assert.equal(disk.get(STORAGE_KEY),'{malformed')
console.log('CRM V2.4 regression tests: OK')

const {dailyCommercial,localDay}=await import('../src/lib/daily.js')
const fixed=new Date(2026,11,9,10,0), day='2026-12-09'
const mk=(id,stage='Novo lead',extra={})=>({id,stage,items:[],proposals:[],history:[],...extra})
const dailyFixture={opportunities:[
 mk('over'),mk('today','Contato'),mk('new'),mk('draft','Proposta',{proposals:[{version:1,status:'Rascunho'}]}),
 mk('expire','Proposta',{proposals:[{version:1,status:'Enviada',validity:'2026-12-11',sentAt:day}]}),
 mk('wait','Negociação',{proposals:[{version:1,status:'Enviada',validity:'2026-12-20',sentAt:day}]}),
 mk('none','Contato'),mk('future','Contato'),mk('react','Perdido',{reactivationAt:day}),
 mk('lost','Perdido'),mk('won','Ganho',{wonAt:day,wonSnapshot:{oneOff:500,mrr:200},history:[{type:'contact',at:fixed.toISOString()}]}),
 mk('later','Adiado',{reactivationAt:'2026-12-10'}),
 mk('contacted','Novo lead',{history:[{type:'contact',at:fixed.toISOString()}]})
 ],activities:[
 {id:'a1',opportunityId:'over',date:day,time:'09:00',done:false},
 {id:'a2',opportunityId:'today',date:day,time:'11:00',done:false},
 {id:'a3',opportunityId:'future',date:'2026-12-10',time:'09:00',done:false},
 {id:'a4',opportunityId:'won',date:day,done:true,completedAt:fixed.toISOString(),completionKind:'automatic'},
 {id:'a5',opportunityId:'none',date:day,done:true,completedAt:fixed.toISOString(),completionKind:'manual'},
 {id:'a6',opportunityId:'won',date:day,done:true,completedAt:fixed.toISOString(),note:'Encerrada automaticamente: venda ganha'},
 {id:'a7',opportunityId:'lost',date:day,done:false}
 ]}
const daily=dailyCommercial(dailyFixture,fixed)
assert.equal(localDay(fixed.toISOString()),day)
assert.equal(daily.pending,2)
assert.equal(daily.completed,1)
assert.equal(daily.totalPending,9)
assert.deepEqual(Object.fromEntries(Object.entries(daily.groups).map(([k,v])=>[k,v.map(x=>x.opp.id)])),{overdue:['over'],today:['today'],new:['new'],draft:['draft'],expiring:['expire'],waiting:['wait'],unscheduled:['none','contacted'],reactivation:['react']})
assert.deepEqual(daily.production,{interactions:2,proposals:2,wins:1,oneOff:500,mrr:200})
console.log('CRM V2.5 daily commercial tests: OK')

const {resolveReturn,validReturnDate,pendingFollowUp,scheduleReturn}=await import('../src/lib/followup.js')
assert.equal(resolveReturn('0','',day),day)
assert.equal(resolveReturn('3','',day),'2026-12-12')
assert.equal(resolveReturn('none','',day),'')
assert.equal(resolveReturn('keep','',day),'')
assert.equal(resolveReturn('custom','2026-12-08',day),'')
assert.equal(resolveReturn('custom','2026-12-10',day),'2026-12-10')
assert.equal(validReturnDate('2027-02-30',day),false)
const returnState={opportunities:[mk('return','Contato'),mk('closed','Ganho')],activities:[{id:'follow',opportunityId:'return',type:'Follow-up',date:'2026-12-11',time:'10:00',priority:'Alta',note:'Contexto original',done:false},{id:'other',opportunityId:'return',type:'Reunião',date:'2026-12-11',done:false}]}
assert.equal(pendingFollowUp(returnState,'return').id,'follow')
assert.equal(scheduleReturn(returnState,{opportunityId:'return',date:'2026-12-11'},day).id,'follow')
assert.equal(returnState.activities.length,2)
assert.equal(scheduleReturn(returnState,{opportunityId:'return',date:'2026-12-12',replaceId:'follow'},day).id,'follow')
assert.equal(returnState.activities[0].date,'2026-12-12')
assert.equal(returnState.activities[0].note,'Contexto original')
assert.equal(returnState.activities[0].time,'10:00')
assert.equal(returnState.activities[1].date,'2026-12-11')
assert.equal(scheduleReturn(returnState,{opportunityId:'closed',date:day},day),null)
assert.equal(scheduleReturn(returnState,{opportunityId:'return',date:'2026-12-08'},day),null)
assert.equal(scheduleReturn(returnState,{opportunityId:'return',date:'2026-12-13',type:'Ligação'},day).type,'Ligação')
assert.equal(returnState.activities.length,3)
console.log('CRM V2.5.1 follow-up tests: OK')

const {SIMPLE_COLUMNS,matchesOpportunity,proposalBucket,proposalFinancialView,reactivationBucket}=await import('../src/lib/commercialView.js')
const {historicalLosses}=await import('../src/lib/domain.js')
assert.deepEqual(SIMPLE_COLUMNS.flatMap(c=>c.stages),['Novo lead','Contato','Qualificação','Diagnóstico','Proposta','Negociação','Follow-up','Ganho'])
const vs={contacts:[{id:'c',name:'João',phone:'(91) 99999-0000'}],companies:[{id:'e',name:'Comércio',doc:'12.345.678/0001-99'}],opportunities:[]}
const vo={id:'o',contactId:'c',companyId:'e',stage:'Proposta',items:[{name:'Regularização'}]}
assert.equal(matchesOpportunity(vs,vo,'joao'),true)
assert.equal(matchesOpportunity(vs,vo,'12345678000199'),true)
assert.equal(matchesOpportunity(vs,vo,'regularizacao'),true)
assert.equal(matchesOpportunity(vs,vo,'inexistente'),false)
assert.equal(proposalBucket(vo,{status:'Rascunho'},-1),'draft')
assert.equal(proposalBucket(vo,{status:'Enviada'},-1),'expired')
assert.equal(proposalBucket({...vo,stage:'Adiado'},{status:'Enviada'},1),'deferred')
assert.equal(proposalBucket({...vo,stage:'Ganho'},{status:'Enviada'},1),'closed')
assert.deepEqual(proposalFinancialView({items:[{oneOff:500,mrr:350}],pricing:{mrrDiscountPercent:20,mrrDiscountType:'temporary',mrrDiscountMonths:3}}),{base:4700,negotiated:4490,discount:210})
assert.equal(reactivationBucket({stage:'Perdido'},day),'unscheduled')
assert.equal(reactivationBucket({stage:'Adiado',reactivationAt:day},day),'due')
assert.equal(reactivationBucket({stage:'Adiado',reactivationAt:'2026-12-10'},day),'scheduled')
assert.equal(historicalLosses({opportunities:[{id:'x',stage:'Contato',history:[{type:'lost',at:day,reason:'Preço'}]},{id:'y',stage:'Perdido',lostAt:day,lostReason:'Preço',history:[{type:'lost',at:day,reason:'Preço'}]}]},'all').length,2)
console.log('CRM V2.6 commercial workflow tests: OK')

const {readCloud,saveCloud}=await import('../src/lib/cloudSync.js')
const syncState={...blankState(),revision:3}
const syncStub={from(table){return {select(){return this},eq(){return this},abortSignal(){return this},async maybeSingle(){return {data:table==='crm_workspaces'?{id:'w',name:'Teste',sync_enabled:true}:{revision:3,payload:syncState},error:null}}}},functions:{async invoke(name,{body}){assert.equal(name,'crm-sync');assert.equal(body.workspaceId,'w');assert.equal(body.expectedRevision,3);return {data:{status:'saved',revision:4,state:{...body.state,revision:4}},error:null}}}}
assert.equal((await readCloud(syncStub,'w')).revision,3)
assert.equal((await saveCloud(syncStub,'w',3,syncState)).revision,4)
syncStub.functions.invoke=async()=>({data:{status:'conflict',revision:5},error:null})
assert.equal((await saveCloud(syncStub,'w',3,syncState)).status,'conflict')
syncStub.functions.invoke=async()=>({data:null,error:{context:{status:403}}})
await assert.rejects(()=>saveCloud(syncStub,'w',3,syncState),e=>e.code==='forbidden')
syncStub.functions.invoke=async()=>({data:null,error:{context:{status:503}}})
await assert.rejects(()=>saveCloud(syncStub,'w',3,syncState),e=>e.code==='unavailable')
console.log('CRM V2.7.3 sync client tests: OK')

const {inspectBackup,countRecords,equivalentState,findLocalBackup,draftPrefix,readDrafts}=await import('../src/lib/migration.js')
const migratable={...blankState(),revision:12,contacts:[{id:'c',name:'Fictício'}]}
assert.equal(countRecords(inspectBackup(migratable)).contacts,1)
assert.equal(equivalentState(migratable,{...migratable,revision:1,updatedAt:'2026-12-09'}),true)
assert.throws(()=>inspectBackup({...migratable,recovery:{blocked:true}}))
assert.throws(()=>inspectBackup({...migratable,companies:[{id:'a',doc:'12345678000199'},{id:'b',doc:'12.345.678/0001-99'}]}),/CNPJ duplicado/)
assert.equal(findLocalBackup({getItem:()=>null}),null)
const dk=draftPrefix('u','w')+'key'
const ds={length:1,key:()=>dk,getItem:()=>JSON.stringify({state:migratable,savedAt:'2026-12-09',expectedRevision:1})}
assert.equal(readDrafts(ds,draftPrefix('u','w')).length,1)
assert.equal(readDrafts(ds,draftPrefix('another','w')).length,0)
console.log('CRM V2.7 migration and recovery tests: OK')

const {prepareAnalystImport,applyAnalystImport,analystCatalog}=await import('../src/lib/analystImport.js')
const {approvedAnalysis}=await import('../tests/fixtures/analyst.js')
const source=approvedAnalysis(),empty=blankState(),prepared=prepareAnalystImport(source,empty)
assert.deepEqual(prepared.errors,[])
assert.equal(Math.round(prepared.totals.oneOff*100),25000)
assert.equal(Math.round(prepared.totals.mrr*100),12000)
assert.equal(prepared.totals.mrrAfterPromotion,150)
assert.ok(!prepared.warnings.some(w=>w.includes('Preço-base diferente')))
assert.throws(()=>applyAnalystImport(empty,source),/Confirme/)
const imported=applyAnalystImport(empty,source,{confirmed:true})
assert.equal(empty.opportunities.length,0)
assert.equal(imported.state.companies.length,1)
assert.equal(imported.state.opportunities[0].proposals[0].status,'Rascunho')
assert.equal(imported.state.opportunities[0].proposals[0].recipient.name,source.contact.name)
assert.throws(()=>applyAnalystImport(imported.state,source,{confirmed:true}),/export_id/)
const next=applyAnalystImport(imported.state,approvedAnalysis('FICTICIO-002'),{confirmed:true,opportunityId:imported.opportunityId})
assert.equal(next.state.companies.length,1);assert.equal(next.state.contacts.length,1);assert.equal(next.state.opportunities.length,1)
assert.equal(next.state.opportunities[0].proposals.length,2)
assert.throws(()=>applyAnalystImport(next.state,source,{confirmed:true}),/export_id/)
const invalid=approvedAnalysis();invalid.prices.one_time.final_total=1
assert.ok(prepareAnalystImport(invalid,empty).errors.length)
const badId=approvedAnalysis();badId.services[0].service_id='INVENTADO'
assert.ok(prepareAnalystImport(badId,empty).errors.some(e=>e.includes('não identificado')))
const unapproved=approvedAnalysis();unapproved.analysis.status='draft'
assert.ok(prepareAnalystImport(unapproved,empty).errors.some(e=>e.includes('aprovada')))
const over=approvedAnalysis();over.services[0].final_price=0
assert.ok(prepareAnalystImport(over,empty).errors.some(e=>e.includes('acima')))
assert.ok(!('contacts' in analystCatalog(imported.state)))
console.log('CRM V2.8.4 analyst import tests: OK')

await import('./analyst-simulations.mjs')

await import('./analyst-benchmark.mjs')
await import('./commercial-recovery.mjs')
