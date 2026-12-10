import { activeOpportunity, getCurrentProposal, opportunityTotals, missingNextContact } from './domain.js'
import { addDays } from './utils.js'

// Date-only values represent local calendar days. Timestamps use the browser's timezone.
export function localDay(value){
 if(!value)return ''
 if(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value))return value
 const d=new Date(value)
 if(!Number.isFinite(d.getTime()))return ''
 return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
}
export const GROUPS=[
 ['overdue','Retornos atrasados','Retome os compromissos que passaram do horário ou da data.'],
 ['today','Retornos de hoje','Compromissos previstos para o restante do dia.'],
 ['new','Novos leads sem contato','Faça o primeiro atendimento e combine o próximo passo.'],
 ['draft','Propostas a enviar','Revise os rascunhos sem ação agendada.'],
 ['expiring','Propostas vencidas ou vencendo','Validade até dois dias à frente, sem retorno antes do vencimento.'],
 ['waiting','Propostas sem retorno agendado','Acompanhe as negociações que aguardam resposta.'],
 ['unscheduled','Oportunidades sem próximo passo','Defina uma ação para não perder a negociação.'],
 ['reactivation','Reativações previstas','Retome oportunidades com data de retorno até hoje.'],
]
const priority={Alta:0,'Média':1,Baixa:2}
const isAutomatic=a=>a.completionKind==='automatic'||/(?:^| · )Encerrada automaticamente: (?:venda ganha|oportunidade perdida)(?:$| · )/.test(a.note||'')
export function dailyCommercial(state,now=new Date()){
 const day=localDay(now),time=now.toTimeString().slice(0,5),groups=Object.fromEntries(GROUPS.map(([key])=>[key,[]]))
 const oppById=new Map(state.opportunities.map(o=>[o.id,o]))
 const pendingByOpp=new Map()
 const dueOpps=new Set()
 const active=state.opportunities.filter(activeOpportunity)
 for(const a of state.activities){
  const o=oppById.get(a.opportunityId)
  if(a.done||!o||!activeOpportunity(o)||!a.date)continue
  const prev=pendingByOpp.get(o.id)
  if(!prev||a.date<prev.date)pendingByOpp.set(o.id,a)
  if(a.date<=day){
   const key=a.date<day||(a.date===day&&a.time&&a.time<time)?'overdue':'today'
   groups[key].push({id:a.id,opp:o,activity:a})
   dueOpps.add(o.id)
  }
 }
 for(const key of ['overdue','today'])groups[key].sort((a,b)=>a.activity.date.localeCompare(b.activity.date)||(priority[a.activity.priority]??1)-(priority[b.activity.priority]??1)||(a.activity.time||'').localeCompare(b.activity.time||''))
 for(const o of active){
  if(dueOpps.has(o.id))continue
  const next=pendingByOpp.get(o.id),p=getCurrentProposal(o)
  const waiting=p&&['Enviada','Negociação'].includes(p.status)
  const expiring=waiting&&p.validity&&p.validity<=addDays(day,2)&&(!next||next.date>p.validity)
  let key=''
  if(expiring)key='expiring'
  else if(next)continue
  else if(o.stage==='Novo lead'&&!(o.history||[]).some(h=>h.type==='contact'))key='new'
  else if(p?.status==='Rascunho')key='draft'
  else if(waiting)key='waiting'
  else key='unscheduled'
  groups[key].push({id:o.id,opp:o,proposal:p})
 }
 for(const o of state.opportunities)if(['Perdido','Adiado'].includes(o.stage)&&o.reactivationAt&&o.reactivationAt<=day)groups.reactivation.push({id:o.id,opp:o})
 groups.reactivation.sort((a,b)=>a.opp.reactivationAt.localeCompare(b.opp.reactivationAt))
 const completed=state.activities.filter(a=>a.done&&!isAutomatic(a)&&localDay(a.completedAt)===day).length
 const pending=groups.overdue.length+groups.today.length
 const production={interactions:0,proposals:0,wins:0,oneOff:0,mrr:0}
 for(const o of state.opportunities){
  production.interactions+=(o.history||[]).filter(h=>h.type==='contact'&&localDay(h.at)===day).length
  production.proposals+=(o.proposals||[]).filter(p=>localDay(p.sentAt)===day).length
  if(o.wonAt&&localDay(o.wonAt)===day){const t=opportunityTotals(o);production.wins++;production.oneOff+=t.oneOff;production.mrr+=t.mrr}
 }
 const withoutContact=active.filter(o=>missingNextContact(state,o))
 return {day,groups,completed,pending,withoutContact,totalPending:GROUPS.reduce((sum,[k])=>sum+groups[k].length,0),production}
}
