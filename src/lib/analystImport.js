import {addDays,normDoc,normEmail,normPhone,nowIso,todayStr,uid,validCnpj} from './utils.js'
import {activeOpportunity,commercialPricing,getCurrentProposal,proposalCode,proposalTotals} from './domain.js'
import {validateState} from './storage.js'
import {analystFactReview} from './analystReview.js'
export const MAX_ANALYST_BYTES=200000
const obj=v=>v&&typeof v==='object'&&!Array.isArray(v)
const txt=(v,max=8000)=>typeof v==='string'?v.trim().slice(0,max):''
const norm=v=>txt(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
const aliases={'dasn simei declaracao anual do mei':'MEI_DASN','dasn simei':'MEI_DASN','parcelamento de debitos do mei':'MEI_PARCELAMENTO_RFB','parcelamento debitos mei':'MEI_PARCELAMENTO_RFB','plano essencial mei':'MEI_ESSENCIAL'}
const cents=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1000000&&Math.abs(v*100-Math.round(v*100))<.00001?Math.round(v*100):null
const money=c=>c/100
const list=(v,max=40)=>Array.isArray(v)?v.slice(0,max).map(x=>typeof x==='string'?txt(x,1000):txt(x?.description,1000)).filter(Boolean):[]
const bullets=v=>list(v).map(x=>'• '+x).join('\n')
const section=v=>typeof v==='string'?txt(v):obj(v)?Object.entries(v).slice(0,30).map(([k,x])=>txt(k,100).replaceAll('_',' ')+': '+(Array.isArray(x)?'\n'+bullets(x):txt(x))).join('\n\n'):''
const cap=state=>Math.min(40,Math.max(0,Number(state.settings?.commercialRules?.maxDiscountPercent??40)))
export const findAnalystContacts=(state,contact)=>state.contacts.filter(c=>(normPhone(contact.phone)&&normPhone(c.phone)===normPhone(contact.phone))||(normEmail(contact.email)&&normEmail(c.email)===normEmail(contact.email)))
export const importedAnalystId=(state,id)=>state.opportunities.find(o=>o.importMeta?.exportId===id||o.proposals.some(p=>p.analystExportId===id)||o.history.some(h=>h.analystExportId===id))
function resolve(s,catalog){
 const id=txt(s.service_id,150)
 if(id)return catalog.find(c=>c.id===id)
 const name=norm(s.service_name),alias=aliases[name]
 if(alias)return catalog.find(c=>c.id===alias)
 const matches=catalog.filter(c=>name&&[c.name,c.proposalName].some(n=>norm(n)===name))
 return matches.length===1?matches[0]:null
}
// Compatibility export for older test clients.
export const validNumericCnpj=doc=>/^\d{14}$/.test(normDoc(doc))&&validCnpj(doc)
export function prepareAnalystImport(input,state){
 const errors=[],warnings=[]
 if(typeof input==='string'&&new TextEncoder().encode(input).length>MAX_ANALYST_BYTES)throw Error('Arquivo acima de 200 KB.')
 const raw=typeof input==='string'?JSON.parse(input):input
 if(!obj(raw))throw Error('JSON inválido.')
 const version=raw.integration_version??raw.schema_version
 if(version!=='1.0'||(raw.integration_version&&raw.schema_version&&raw.integration_version!==raw.schema_version))errors.push('Versão de integração inválida. Esperado 1.0.')
 if(raw.source!=='analista_proposta'||raw.destination!=='crm')errors.push('Origem ou destino inválido.')
 if(raw.event!=='proposal_analysis.approved'||raw.analysis?.status!=='approved')errors.push('A análise precisa estar aprovada antes de importar.')
 const exportId=txt(raw.export_id,150)
 if(!exportId||exportId!==raw.export_id||!/^[-a-zA-Z0-9_.:]+$/.test(exportId))errors.push('export_id inválido ou ausente.')
 const rawDoc=raw.company?.cnpj,doc=normDoc(rawDoc)
 const regime=txt(raw.company?.tax_regime,150),serviceIds=Array.isArray(raw.services)?raw.services.map(s=>s?.service_id):[]
 const pf=/pessoa\s+f[ií]sica|^PF$/i.test(regime)||serviceIds.length>0&&serviceIds.every(id=>id==='PF_IRPF')
 const preCnpj=serviceIds.some(id=>['MEI_ABERTURA','SN_ABERTURA'].includes(id))
 if(pf&&!preCnpj&&serviceIds.some(id=>id!=='PF_IRPF'))errors.push('Regime de pessoa física incompatível com os serviços empresariais informados.')
 const noDoc=rawDoc==null||typeof rawDoc==='string'&&!rawDoc.trim()
 if(!noDoc){
  if(typeof rawDoc!=='string'||!/^[A-Za-z0-9./\s-]+$/.test(rawDoc)||!validCnpj(doc))errors.push('CNPJ inválido (formato ou dígitos verificadores).')
  if(pf)errors.push('Atendimento de pessoa física não deve informar CNPJ.')
 }else if(!pf&&!preCnpj)errors.push('CNPJ obrigatório para empresa constituída. Ausência permitida para pessoa física ou abertura.')
 const contact={name:txt(raw.contact?.name,200),phone:txt(raw.contact?.phone,40),email:txt(raw.contact?.email,250)}
 const company={doc:noDoc?'':doc,name:txt(raw.company?.trade_name,250)||txt(raw.company?.legal_name,250)||(noDoc?(pf?contact.name||'Pessoa física':'Empresa em constituição'):''),type:pf?'PF':/SIMEI|\bMEI\b/i.test(regime)?'MEI':'Não informado',city:txt(raw.company?.city,150)}
 if(noDoc&&(pf||preCnpj))warnings.push(pf?'Pessoa física sem CNPJ: cadastro individual, sem vínculo automático por documento.':'Empresa em constituição: CNPJ poderá ser preenchido posteriormente; sem vínculo automático por documento.')
 if(!company.name)errors.push('Informe o nome da empresa.')
 if(!Array.isArray(raw.services)||!raw.services.length||raw.services.length>50)errors.push('Informe de 1 a 50 serviços.')
 const lines=[],catalog=state.settings.services,limit=cap(state)
 for(const s of (Array.isArray(raw.services)?raw.services.slice(0,50):[])){
  if(!obj(s)){errors.push('Item inválido.');continue}
  const svc=resolve(s,catalog)
  if(!svc){errors.push('Serviço não identificado: '+(txt(s.service_id,150)||txt(s.service_name,150)||'sem ID'));continue}
  if(!s.service_id)warnings.push('ID recuperado pelo nome: '+svc.id)
  const recurring=s.billing_type==='recurring'
  if(!['one_time','recurring'].includes(s.billing_type)){errors.push('Tipo de cobrança inválido: '+svc.id);continue}
  if((recurring&&svc.kind==='Avulso')||(!recurring&&svc.kind==='Recorrente')){errors.push('Cobrança incompatível com catálogo: '+svc.id);continue}
  const q=s.quantity??1,table=cents(s.table_price),final=cents(s.final_price)
  if(!Number.isInteger(q)||q<1||q>100||table===null||final===null||final>table){errors.push('Quantidade ou preços inválidos: '+svc.id);continue}
  if(table&&100*(table-final)>limit*table+.0001)errors.push('Desconto do serviço acima da política: '+svc.id)
  if(!table||svc.requiresHumanReview)warnings.push('Preço exige conferência humana: '+svc.id)
  const unit=Number(recurring?svc.baseMrr:svc.baseOneOff)
  const volume=raw.company?.average_invoices_per_month
  const expected=recurring&&svc.id==='MEI_PROFISSIONAL'&&typeof volume==='number'&&Number.isFinite(volume)&&volume>=0?unit*q+Math.max(0,volume-svc.includedInvoices)*svc.extraInvoice:!recurring&&Number.isFinite(svc.extraSameEngagement)&&svc.extraSameEngagement>=0?unit+(q-1)*svc.extraSameEngagement:unit*q
  const withinRange=!recurring&&Number.isFinite(svc.priceMax)&&money(table)>=expected-.01&&money(table)<=svc.priceMax*q+.01
  if(!withinRange&&Math.abs(expected-money(table))>.01)warnings.push('Preço-base diferente do catálogo atual: '+svc.id+' (confira quantidade, faixa e adicionais).')
  if(svc.warning)warnings.push(txt(svc.warning,500))
  if(s.discount_type!=null&&!['temporary','permanent'].includes(s.discount_type))errors.push('Tipo de desconto inválido: '+svc.id)
  const discountType=s.discount_type==='temporary'?'temporary':'permanent',months=s.discount_months??0
  if(!recurring&&(discountType==='temporary'||months!==0))errors.push('Desconto temporário não se aplica a serviço avulso: '+svc.id)
  if(recurring&&discountType==='temporary'&&(!Number.isInteger(months)||months<1||months>120))errors.push('Duração promocional inválida: '+svc.id)
  if(recurring&&discountType==='permanent'&&months!==0)errors.push('Prazo incompatível com desconto permanente: '+svc.id)
  if(recurring&&table&&100*(table-final)>20*table&&discountType==='permanent')warnings.push('Desconto mensal permanente superior a 20%: '+svc.id)
  lines.push({serviceId:svc.id,name:svc.proposalName||svc.name,recurring,q,table,final,discountType,months})
 }
 if(!lines.length)errors.push('Nenhum serviço válido.')
 if(new Set(lines.map(l=>l.serviceId)).size!==lines.length)errors.push('Serviços repetidos: consolide a quantidade em uma única linha por ID.')
 const totals=lines.reduce((a,l)=>{const k=l.recurring?'mrr':'one';a[k].table+=l.table;a[k].final+=l.final;return a},{one:{table:0,final:0},mrr:{table:0,final:0}})
 const check=(v,expected,label)=>{if(v===undefined||v===null||cents(v)!==expected)errors.push('Total divergente ou ausente: '+label)}
 check(raw.prices?.one_time?.table_total,totals.one.table,'tabela avulsa')
 check(raw.prices?.one_time?.final_total,totals.one.final,'avulso final')
 check(raw.prices?.one_time?.discount_total,totals.one.table-totals.one.final,'desconto avulso')
 check(raw.prices?.recurring?.table_monthly_total,totals.mrr.table,'tabela mensal')
 check(raw.prices?.recurring?.final_monthly_total,totals.mrr.final,'mensalidade final')
 check(raw.prices?.recurring?.discount_monthly_total,totals.mrr.table-totals.mrr.final,'desconto mensal')
 if(raw.conditions?.initial_price!=null)check(raw.conditions.initial_price,totals.one.final,'condição de entrada')
 if(raw.conditions?.monthly_price!=null)check(raw.conditions.monthly_price,totals.mrr.final,'condição mensal')
 const recurring=lines.filter(l=>l.recurring&&l.final<l.table),duration=new Set(recurring.map(l=>l.discountType+':'+(l.discountType==='temporary'?l.months:0)))
 if(duration.size>1)errors.push('Descontos mensais com prazos diferentes não são representáveis no CRM. Consolide a condição antes de exportar.')
 const temp=recurring[0]?.discountType==='temporary',months=temp?recurring[0].months:0
 const pricing={oneOffDiscountType:'amount',oneOffDiscountValue:money(totals.one.table-totals.one.final),mrrDiscountPercent:totals.mrr.table?100*(totals.mrr.table-totals.mrr.final)/totals.mrr.table:0,mrrDiscountType:temp?'temporary':'permanent',mrrDiscountMonths:months}
 const items=lines.map(l=>({serviceId:l.serviceId,name:l.name,tableOneOff:l.recurring?0:money(l.table),tableMrr:l.recurring?money(l.table):0,oneOff:l.recurring?0:money(l.table),mrr:l.recurring?money(l.table):0,quantity:l.q}))
 const factWarnings=analystFactReview(raw.company,lines,catalog);warnings.push(...factWarnings)
 const a=raw.analysis||{},alerts=list(raw.alerts),pains=list(raw.pains)
 if(alerts.length)warnings.push(...alerts.map(s=>'Alerta do Analista: '+s))
 if(a.requires_human_review||a.confidence==='low')warnings.push('Análise exige revisão humana.')
 const c=raw.conditions||{},payment=[txt(c.payment_terms)||txt(c.payment),Array.isArray(c.monthly_due_date_options)?'Vencimento: dias '+c.monthly_due_date_options.filter(n=>Number.isInteger(n)&&n>=1&&n<=31).join(', '):'',txt(c.first_month_rule),Number.isInteger(c.cancellation_notice_days)?'Aviso de cancelamento: '+c.cancellation_notice_days+' dias':''].filter(Boolean).join(' · ')
 const diagnosis={regime:txt(raw.company?.tax_regime,150),employees:typeof raw.company?.employees==='number'?String(raw.company.employees):txt(raw.company?.employees,100),invoices:typeof raw.company?.average_invoices_per_month==='number'?String(raw.company.average_invoices_per_month):txt(raw.company?.average_invoices_per_month,100),pending:pains.length?'Avaliar':'',notes:[txt(a.current_situation),txt(a.main_need),txt(a.recommended_solution),pains.length?'Dores:\n'+bullets(pains):'',alerts.length?'Alertas:\n'+bullets(alerts):'',factWarnings.length?'Conferências do CRM:\n'+bullets(factWarnings):''].filter(Boolean).join('\n\n')}
 const proposal={status:'Rascunho',items,pricing,payment,validity:addDays(todayStr(),7),scope:section(raw.scope),notIncluded:typeof raw.exclusions==='string'?txt(raw.exclusions):bullets(raw.exclusions),deadline:section(raw.deadline),clientNotes:[txt(raw.client_notes?.summary),txt(raw.client_notes?.public_charges_notice)].filter(Boolean).join('\n\n'),notes:['Importação: '+exportId,txt(raw.internal_notes?.approved_structure),txt(raw.internal_notes?.commercial_strategy),txt(a.confidence)?'Confiança: '+txt(a.confidence):'',txt(a.internal_justification)].filter(Boolean).join('\n'),analystExportId:exportId}
 const t=proposalTotals(proposal),normalized=proposalTotals({...proposal,pricing:commercialPricing(proposal,limit)})
 if(Math.round(t.oneOff*100)!==totals.one.final||Math.round(t.mrr*100)!==totals.mrr.final||Math.round(normalized.oneOff*100)!==totals.one.final||Math.round(normalized.mrr*100)!==totals.mrr.final)errors.push('Os valores não podem ser reproduzidos com a política de preços do CRM.')
 return {errors:[...new Set(errors)],warnings:[...new Set(warnings)],exportId,company,contact,lines,proposal,diagnosis,totals:t,limit,primaryServiceId:(lines.find(l=>l.recurring)||lines[0])?.serviceId||'',analysis:{mainNeed:txt(a.main_need),confidence:txt(a.confidence,30)}}
}
export function applyAnalystImport(state,input,options={}){
 if(state.recovery?.blocked)throw Error('Base bloqueada para recuperação.')
 const p=prepareAnalystImport(input,state)
 if(p.errors.length)throw Error(p.errors.join(' '))
 if(!options.confirmed)throw Error('Confirme a conferência antes de importar.')
 if(importedAnalystId(state,p.exportId))throw Error('Este export_id já foi importado.')
 const next=structuredClone(state),day=todayStr(),now=nowIso(),source=txt(options.source,80)||'Não informado'
 const data={...p.contact,...options.contact},name=txt(data.name,200),phone=txt(data.phone,40),email=txt(data.email,250)
 let company=p.company.doc?next.companies.find(c=>normDoc(c.doc)===p.company.doc):null
 const target=options.opportunityId?next.opportunities.find(o=>o.id===options.opportunityId):null
 if(options.opportunityId&&(!target||!activeOpportunity(target)||!p.company.doc||target.companyId!==company?.id))throw Error('Oportunidade selecionada não está ativa ou não corresponde ao CNPJ.')
 let contact=options.contactId?next.contacts.find(c=>c.id===options.contactId):null
 if(options.contactId&&!contact)throw Error('Contato selecionado não existe.')
 if(target){if(contact&&contact.id!==target.contactId)throw Error('Contato não corresponde à oportunidade.');contact=next.contacts.find(c=>c.id===target.contactId)}
 if(!contact){
  const matches=findAnalystContacts(next,{phone,email})
  if(matches.length)throw Error('Telefone ou e-mail já cadastrado. Selecione o contato existente.')
  if(!name)throw Error('Informe o responsável pelo cliente.')
  contact={id:uid('ct'),name,phone,email,city:p.company.city,source,createdAt:day};next.contacts.unshift(contact)
 }
 if(!company){company={...p.company,id:uid('co')};next.companies.unshift(company)}
 const id=target?.id||uid('op'),current=target?getCurrentProposal(target):null
 const proposal={...structuredClone(p.proposal),id:uid('pr'),version:(current?.version||0)+1,code:current?.code||proposalCode(id),status:'Rascunho',recipient:{name:contact.name,phone:contact.phone||'',email:contact.email||'',company:company.name,doc:company.doc,type:company.type||''},createdAt:day,sentAt:'',acceptedAt:''}
 const evt=(type,label,extra={})=>({id:uid('evt'),type,label,at:now,...extra})
 const opp=target||{id,contactId:contact.id,companyId:company.id,stage:'Proposta',temp:'unclassified',source,createdAt:day,stageEnteredAt:day,wonAt:'',wonSnapshot:null,lostAt:'',lostReason:'',lostNote:'',reactivationAt:'',diagnosis:{},proposals:[],history:[evt('created','Oportunidade criada por importação do Analista')],note:p.analysis.mainNeed}
 if(target&&opp.stage!=='Proposta'){opp.history.push(evt('stage','Etapa alterada: '+opp.stage+' → Proposta',{fromStage:opp.stage,toStage:'Proposta'}));opp.stage='Proposta';opp.stageEnteredAt=day}
 opp.primaryServiceId=p.primaryServiceId;opp.items=structuredClone(proposal.items);opp.updatedAt=day
 opp.diagnosis={...opp.diagnosis,...Object.fromEntries(Object.entries(p.diagnosis).filter(([k,v])=>v&&k!=='notes')),notes:[opp.diagnosis?.notes,p.diagnosis.notes].filter(Boolean).join('\n\n')}
 opp.proposals.push(proposal);opp.history.push(evt('diagnosis','Diagnóstico importado do Analista'),evt('proposal','Proposta V'+proposal.version+' importada como rascunho',{proposalVersion:proposal.version,analystExportId:p.exportId}))
 if(!target){opp.importMeta={source:'analista_proposta',exportId:p.exportId,integrationVersion:'1.0',importedAt:now};next.opportunities.unshift(opp)}
 next.revision=Number(state.revision||0)+1;next.updatedAt=now;validateState(next)
 return {state:next,opportunityId:id}
}
export function analystCatalog(state){
 return {schema_version:'1.0',source:'crm',destination:'analista_proposta',exported_at:nowIso(),commercialRules:{maxDiscountPercent:cap(state),acquisitionMode:state.settings?.commercialRules?.acquisitionMode||'aggressive'},services:state.settings.services.map(s=>structuredClone(s))}
}
