// Internal contract for a server-validated website request.
// Pure preview only: does not write to CRM, accept anonymous API calls or send messages.
import {normEmail,normPhone} from './utils.js'
import {activeOpportunity} from './domain.js'

export const WEBSITE_LEAD_NOTICE='website-capture-v2'
const CHANNELS=new Set(['site','ebook'])
const INTERESTS=new Set(['abrir','ativo','regularizar','crescer','contabilidade','outro'])
const KEYS=new Set(['schemaVersion','id','receivedAt','channel','name','phone','email','interest','contactPermission','noticeVersion','marketingPermission','hasCnpj','ebookSlug','ebookVersion'])
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const DATE=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/
const fail=()=>{throw new Error('Solicitação inválida. Confira os dados da captação.')}
const safeText=(s,max,required=true)=>{
 if(typeof s!=='string'||s.length>max||/[\u0000-\u001f\u007f]/.test(s))fail()
 const v=s.trim()
 if(required&&!v)fail()
 return v
}
export function normalizeWebsiteLead(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).some(k=>!KEYS.has(k)))fail()
 if(raw.schemaVersion!==2||!UUID.test(raw.id||'')||typeof raw.receivedAt!=='string'||!DATE.test(raw.receivedAt))fail()
 const date=new Date(raw.receivedAt)
 if(!Number.isFinite(date.getTime())||date.toISOString()!==raw.receivedAt)fail()
 if(!CHANNELS.has(raw.channel)||typeof raw.marketingPermission!=='boolean'||typeof raw.contactPermission!=='boolean'||raw.noticeVersion!==WEBSITE_LEAD_NOTICE)fail()
 const isBook=raw.channel==='ebook'
 if(isBook){if(raw.interest!=='conteudo'||raw.contactPermission!==false||typeof raw.hasCnpj!=='boolean'||raw.ebookSlug!=='do-zero-ao-cnpj'||raw.ebookVersion!=='1.0.0')fail()}
 else if(!INTERESTS.has(raw.interest)||raw.contactPermission!==true||raw.hasCnpj!==null||raw.ebookSlug!==null||raw.ebookVersion!==null)fail()
 const name=safeText(raw.name,100)
 const phone=safeText(raw.phone,30)
 if(!/^[+0-9 ()-]+$/.test(phone))fail()
 const normalizedPhone=normPhone(phone)
 if(!/^[1-9]\d[2-9]\d{7,8}$/.test(normalizedPhone))fail()
 const email=normEmail(raw.email===undefined?'':safeText(raw.email,200,false))
 if(isBook&&!email)fail()
 if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))fail()
 return Object.freeze({schemaVersion:2,id:raw.id.toLowerCase(),receivedAt:date.toISOString(),channel:raw.channel,name,phone:normalizedPhone,email,interest:raw.interest,contactPermission:raw.contactPermission,marketingPermission:raw.marketingPermission,hasCnpj:raw.hasCnpj,ebookSlug:raw.ebookSlug,ebookVersion:raw.ebookVersion,noticeVersion:WEBSITE_LEAD_NOTICE})
}

export function prepareWebsiteLead(raw,state){
 const lead=normalizeWebsiteLead(raw)
 if(!state||state.schemaVersion!==5||state.recovery?.blocked||!Array.isArray(state.contacts)||!Array.isArray(state.opportunities))throw new Error('Base comercial indisponível.')
 // An import will record its server-issued ID in opportunity history;
 // this is only a read-side precheck. A transactional recheck is required on save.
 const imported=state.opportunities.filter(o=>(o.history||[]).some(h=>h.type==='website_lead'&&h.websiteLeadId===lead.id))
 if(imported.length)return Object.freeze({status:'already_imported',lead,opportunityIds:imported.map(o=>o.id),contactIds:[]})
 const contacts=state.contacts.filter(c=>normPhone(c.phone)===lead.phone||(lead.email&&normEmail(c.email)===lead.email))
 const ids=contacts.map(c=>c.id)
 const opportunities=state.opportunities.filter(o=>ids.includes(o.contactId)&&activeOpportunity(o))
 return Object.freeze({status:ids.length>1?'identity_conflict':ids.length===1?'review_existing':'review_new',lead,source:lead.channel==='ebook'?'E-book':'Site',contactIds:ids,opportunityIds:opportunities.map(o=>o.id)})
}
