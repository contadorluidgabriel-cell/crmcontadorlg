import {normDoc} from './utils.js'
import {blankState,validateState,migrateLegacy,migrateV4ToV5,STORAGE_KEY} from './storage.js'
export const MAX_STATE_BYTES=2000000
export function inspectBackup(raw){
 let state
 if(!raw||typeof raw!=='object')throw new Error('Arquivo inválido.')
 if(raw.recovery?.blocked)throw new Error('Base em recuperação. Exporte os dados originais para análise.')
 if(raw.schemaVersion===5)state=structuredClone(raw)
 else if(raw.schemaVersion===4)state=migrateV4ToV5(raw)
 else state=migrateLegacy(raw)
 if(!state)throw new Error('Formato não suportado.')
 validateState(state)
 const docs=new Set()
 for(const c of state.companies){
  const doc=normDoc(c.doc)
  if(/^[A-Z0-9]{12}[0-9]{2}$/.test(doc)){if(docs.has(doc))throw new Error('CNPJ duplicado. Corrija a base antes de migrar.');docs.add(doc)}
 }
 for(const s of state.settings.services)if(!s.name?.trim()||!Number.isFinite(Number(s.baseOneOff))||!Number.isFinite(Number(s.baseMrr))||Number(s.baseOneOff)<0||Number(s.baseMrr)<0)throw new Error('Catálogo contém valor inválido.')
 const clean={...state,recovery:null}
 if(new TextEncoder().encode(JSON.stringify(clean)).length>MAX_STATE_BYTES)throw new Error('A base ultrapassa o limite provisório de 2 MB. Não foi modificada.')
 return clean
}
export function findLocalBackup(storage=localStorage){
 const value=storage.getItem(STORAGE_KEY)??storage.getItem('crm_luid_gabriel_v2')
 if(value===null)return null
 return {raw:JSON.parse(value),source:'Neste navegador'}
}
export function countRecords(state){
 return {contacts:state.contacts.length,companies:state.companies.length,opportunities:state.opportunities.length,proposals:state.opportunities.reduce((n,o)=>n+o.proposals.length,0),activities:state.activities.length,history:state.opportunities.reduce((n,o)=>n+o.history.length,0)}
}
export const draftPrefix=(userId,workspaceId)=>'crm_cloud_draft_v1:'+userId+':'+workspaceId+':'
export function readDrafts(storage,prefix){
 const out=[]
 for(let i=0;i<storage.length;i++){const key=storage.key(i);if(!key?.startsWith(prefix))continue;try{const row=JSON.parse(storage.getItem(key));if(!Number.isSafeInteger(row.expectedRevision)||row.expectedRevision<1||!row.savedAt)continue;validateState(row.state);out.push({...row,key})}catch{}}
 return out.sort((a,b)=>String(b.savedAt).localeCompare(String(a.savedAt)))
}
export function equivalentState(a,b){
 const normalize=v=>Array.isArray(v)?v.map(normalize):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,normalize(v[k])])):v
 const clean=v=>{const {revision,updatedAt,recovery,...rest}=v||{};return normalize(rest)}
 return JSON.stringify(clean(a))===JSON.stringify(clean(b))
}
export function downloadBackup(data,name='crm-backup.json'){
 const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),a=document.createElement('a')
 a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
export const newBlank=()=>blankState()
