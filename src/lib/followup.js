import { activeOpportunity } from './domain.js'
import { addDays, nowIso, todayStr, uid } from './utils.js'

export const RETURN_PRESETS=[['0','Hoje'],['1','Amanhã'],['3','Em 3 dias'],['7','Em 7 dias'],['custom','Escolher data']]
export function validReturnDate(date,day=todayStr()){
 if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||date<day)return false
 const parsed=new Date(date+'T12:00:00')
 return Number.isFinite(parsed.getTime())&&addDays(date,0)===date
}
export function resolveReturn(choice,custom='',day=todayStr()){
 if(choice==='none'||choice==='keep')return ''
 if(choice==='custom')return validReturnDate(custom,day)?custom:''
 return ['0','1','3','7'].includes(choice)?addDays(day,Number(choice)):''
}
export function pendingFollowUp(state,opportunityId){
 return state.activities.filter(a=>a.opportunityId===opportunityId&&!a.done&&a.type==='Follow-up').sort((a,b)=>(a.date||'').localeCompare(b.date||'')||(a.time||'').localeCompare(b.time||''))[0]||null
}
// Explicit rescheduling only. Existing unrelated activities are never modified.
export function scheduleReturn(state,{opportunityId,date,type='Follow-up',replaceId='',time='09:00',priority='Média',note='Retorno após contato'},day=todayStr()){
 const opp=state.opportunities.find(o=>o.id===opportunityId)
 if(!opp||!activeOpportunity(opp)||!validReturnDate(date,day))return null
 const pending=state.activities.filter(a=>a.opportunityId===opportunityId&&!a.done&&a.type===type)
 const target=pending.find(a=>a.id===replaceId)
 if(target){
  if(target.date===date)return target
  const same=pending.find(a=>a.date===date&&a.id!==target.id)
  // Keep both existing commitments intact rather than silently dropping either.
  if(same)return same
  target.date=date
  return target
 }
 const existing=pending.find(a=>a.date===date)
 if(existing)return existing
 const activity={id:uid('act'),opportunityId,type,date,time,priority,note,done:false,createdAt:nowIso(),completedAt:''}
 state.activities.push(activity)
 return activity
}
