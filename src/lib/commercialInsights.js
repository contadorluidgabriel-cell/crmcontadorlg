import {activeOpportunity,getCurrentProposal,opportunityTotals,scoreBreakdown,reportData,cohortData,lastInteractionDate} from './domain.js'
import {dailyCommercial,localDay} from './daily.js'
import {addDays,periodMatches} from './utils.js'
const labels={overdue:'Retorno atrasado',today:'Retorno de hoje',new:'Primeiro contato',draft:'Revisar e enviar proposta',expiring:'Conferir validade e negociar',waiting:'Retomar proposta',unscheduled:'Definir próximo passo',reactivation:'Reativar negociação'}
const ranks={overdue:0,expiring:1,today:2,new:3,reactivation:4,waiting:5,draft:6,unscheduled:7}
const tabs={draft:'proposal',waiting:'proposal',expiring:'proposal'}
const dateAge=(a,b)=>{const x=localDay(a),y=localDay(b);if(!x||!y)return null;const n=(Date.parse(y+'T00:00:00Z')-Date.parse(x+'T00:00:00Z'))/86400000;return Number.isFinite(n)&&n>=0?n:null}
export function commercialPriorities(state,now=new Date(),limit=5){
 const d=dailyCommercial(state,now),rows=new Map()
 for(const [key,entries] of Object.entries(d.groups)){
  for(const e of entries){
   const o=e.opp,old=rows.get(o.id)
   if(old&&ranks[old.category]<=ranks[key])continue
   const score=scoreBreakdown(state,o).score
   rows.set(o.id,{id:o.id,opp:o,category:key,label:labels[key],rank:ranks[key],score,tab:tabs[key]||'summary',due:e.activity?.date||e.proposal?.validity||o.reactivationAt||''})
  }
 }
 const all=[...rows.values()].sort((a,b)=>a.rank-b.rank||(a.due||'9999').localeCompare(b.due||'9999')||b.score-a.score||a.id.localeCompare(b.id))
 const active=state.opportunities.filter(activeOpportunity),staleDays=Math.max(1,Number(state.settings?.staleDays)||5)
 const stale=active.filter(o=>{const n=dateAge(lastInteractionDate(o),d.day);return n!==null&&n>=staleDays})
 const offers=active.filter(o=>['Enviada','Negociação'].includes(getCurrentProposal(o)?.status))
 const totals=offers.reduce((a,o)=>{const t=opportunityTotals(o);a.oneOff+=t.oneOff;a.mrr+=t.mrr;return a},{oneOff:0,mrr:0})
 return {rows:all.slice(0,limit),count:all.length,stale:stale.length,staleDays,offers:offers.length,...totals}
}
const mean=a=>a.length?a.reduce((s,n)=>s+n,0)/a.length:null
const median=a=>{if(!a.length)return null;const x=[...a].sort((a,b)=>a-b),n=x.length;return n%2?x[(n-1)/2]:(x[n/2-1]+x[n/2])/2}
const discountBucket=p=>{const t=opportunityTotals(p),base=t.oneOff+t.oneOffDiscount+12*(t.mrr+t.mrrDiscount),months=t.pricing?.mrrDiscountType==='temporary'?Math.min(12,t.pricing.mrrDiscountMonths):12,discount=t.oneOffDiscount+months*t.mrrDiscount;const pct=base>0?100*discount/base:0;return {base,discount,pct,bucket:base<=0?'Sem base de preço':pct<.000001?'Sem desconto':pct<=10.000001?'Até 10%':pct<=20.000001?'Acima de 10% até 20%':'Acima de 20%'}}
export function commercialIndicators(state,period='month'){
 const r=reportData(state,period),cohort=cohortData(state,period),won=r.won.filter(o=>o.wonSnapshot),days=r.won.map(o=>dateAge(o.createdAt,o.wonAt)).filter(n=>n!==null)
 const service=new Map(),source=new Map(),discounts=new Map()
 let one=0,mrr=0,discountTotal=0
 for(const o of won){
  const t=opportunityTotals(o),d=discountBucket(o);one+=t.oneOff;mrr+=t.mrr;discountTotal+=d.discount
  for(const i of o.wonSnapshot.items||[]){const key=i.serviceId||i.name;if(!key)continue;const row=service.get(key)||{id:key,name:i.name||key,wins:0};if(!(row.seen||[]).includes(o.id)){row.wins++;row.seen=[...(row.seen||[]),o.id]}service.set(key,row)}
  const row=discounts.get(d.bucket)||{label:d.bucket,wins:0,discount:0};row.wins++;row.discount+=d.discount;discounts.set(d.bucket,row)
 }
 for(const o of cohort.cohort){const k=o.source||'Não informado',row=source.get(k)||{name:k,entered:0,wins:0,lost:0};row.entered++;if(o.stage==='Ganho'||o.wonAt)row.wins++;else if(o.stage==='Perdido'||o.lostAt)row.lost++;source.set(k,row)}
 return {wins:r.won.length,verifiedWins:won.length,legacyWins:r.won.length-won.length,medianDays:median(days),durationCount:days.length,avgOneOff:mean(won.map(o=>opportunityTotals(o).oneOff)),avgMrr:mean(won.map(o=>opportunityTotals(o).mrr)),discountTotal,services:[...service.values()].map(({seen,...x})=>x).sort((a,b)=>b.wins-a.wins||a.name.localeCompare(b.name)),sources:[...source.values()].sort((a,b)=>b.entered-a.entered||a.name.localeCompare(b.name)),discounts:[...discounts.values()]}
}
