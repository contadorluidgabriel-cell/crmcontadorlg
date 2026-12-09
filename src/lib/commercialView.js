import {activeOpportunity,getCompany,getContact,proposalExpiry,serviceNames,proposalTotals} from './domain.js'
import {normDoc,todayStr} from './utils.js'
export const SIMPLE_COLUMNS=[
 {label:'Novo lead',stages:['Novo lead'],target:'Novo lead'},
 {label:'Em atendimento',stages:['Contato','Qualificação','Diagnóstico'],target:'Contato'},
 {label:'Propostas',stages:['Proposta'],target:'Proposta'},
 {label:'Negociação',stages:['Negociação','Follow-up'],target:'Negociação'},
 {label:'Ganho',stages:['Ganho'],target:'Ganho'},
]
export const searchText=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim()
export function matchesOpportunity(state,o,query){
 const q=searchText(query);if(!q)return true
 const c=getContact(state,o),co=getCompany(state,o)
 if([c?.name,c?.phone,c?.email,co?.name,co?.doc,serviceNames(o),o.stage,o.source].some(f=>searchText(f).includes(q)))return true
 if(/^\+?[\d()./\s-]+$/.test(q)&&normDoc(q).length>=3){const digits=normDoc(q);return normDoc(co?.doc).includes(digits)||normDoc(c?.phone).includes(digits)}
 return false
}
export function proposalBucket(o,p,expiry=proposalExpiry(p)){
 if(p.status==='Aceita')return 'accepted'
 if(o.stage==='Ganho'||o.stage==='Perdido'||p.status==='Recusada')return 'closed'
 if(o.stage==='Adiado')return 'deferred'
 if(!activeOpportunity(o))return 'closed'
 if(p.status==='Rascunho')return 'draft'
 if(expiry!==null&&expiry<0)return 'expired'
 return 'waiting'
}
export function proposalFinancialView(proposal){
 const t=proposalTotals(proposal),months=t.pricing.mrrDiscountType==='temporary'?Math.min(12,t.pricing.mrrDiscountMonths):12
 const base=t.baseOneOff+12*t.baseMrr
 const negotiated=t.oneOff+months*t.mrr+(12-months)*t.mrrAfterPromotion
 return {base,negotiated,discount:Math.max(0,base-negotiated)}
}
export function reactivationBucket(o,day=todayStr()){
 if(!['Perdido','Adiado'].includes(o.stage))return null
 if(!o.reactivationAt)return 'unscheduled'
 return o.reactivationAt<=day?'due':'scheduled'
}
