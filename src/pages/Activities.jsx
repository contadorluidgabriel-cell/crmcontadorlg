import React, { useState } from 'react'
import { useCrm } from '../context/CrmContext.jsx'
import FilterChips from '../components/FilterChips.jsx'
import CompleteActivityModal from '../components/CompleteActivityModal.jsx'
import { activeOpportunity,activityGroup, getContact, isActivityOverdue, serviceNames } from '../lib/domain.js'
import { matchesOpportunity } from '../lib/commercialView.js'
import { addDays, dateBR, todayStr } from '../lib/utils.js'

export default function Activities({openOpportunity,openActivity}){
  const {state,deleteActivity,updateActivity}=useCrm()
  const [period,setPeriod]=useState('all')
  const [type,setType]=useState('all')
  const [q,setQ]=useState('')
  const [status,setStatus]=useState('all')
  const [completing,setCompleting]=useState(null)
  const types=[...new Set(state.activities.map(a=>a.type))]
  const filtered=state.activities.filter(a=>{
    const o=state.opportunities.find(x=>x.id===a.opportunityId)
    if(!o)return false
    if((status==='pending'&&a.done)||(status==='done'&&!a.done))return false
    if(q&&!matchesOpportunity(state,o,q))return false
    if(type!=='all'&&a.type!==type)return false
    if(period==='today')return a.date===todayStr()
    if(period==='7')return a.date>=todayStr()&&a.date<=addDays(todayStr(),7)
    if(period==='30')return a.date>=todayStr()&&a.date<=addDays(todayStr(),30)
    return true
  }).sort((a,b)=>Number(a.done)-Number(b.done)||`${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`))
  const active=a=>state.opportunities.some(o=>o.id===a.opportunityId&&activeOpportunity(o))
  const groups=[['Atrasadas',filtered.filter(a=>active(a)&&activityGroup(a)==='overdue'),'danger'],['Hoje',filtered.filter(a=>active(a)&&activityGroup(a)==='today'),'hot'],['Próximas',filtered.filter(a=>active(a)&&!a.done&&a.date>todayStr()),'neutral'],['Concluídas',filtered.filter(a=>a.done),'success'],['Pausadas / encerradas',filtered.filter(a=>!a.done&&!active(a)),'neutral']]

  return <>
    <div className="filter-stack"><FilterChips label="Período" value={period} onChange={setPeriod} items={[["all","Todos"],["today","Hoje"],["7","Próx. 7 dias"],["30","Próx. 30 dias"]]}/></div>
    <div className="toolbar"><input aria-label="Buscar atividades" placeholder="Buscar cliente, empresa ou serviço" value={q} onChange={e=>setQ(e.target.value)}/><select aria-label="Situação da atividade" value={status} onChange={e=>setStatus(e.target.value)}><option value="all">Todas as atividades</option><option value="pending">Pendentes</option><option value="done">Concluídas</option></select><select aria-label="Tipo de atividade" value={type} onChange={e=>setType(e.target.value)}><option value="all">Todos os tipos</option>{types.map(t=><option key={t}>{t}</option>)}</select><button className="btn primary" onClick={()=>openActivity('')}>Nova atividade</button></div>
    <div className="two-grid">{groups.map(([label,list,tone])=><section className="panel" key={label}><header className="panel-head"><h2>{label}</h2><span className={`pill ${tone}`}>{list.length}</span></header><div className="panel-body list-stack">{list.map(a=>{const o=state.opportunities.find(x=>x.id===a.opportunityId),c=o&&getContact(state,o);return <article className="activity-row" key={a.id}><span className={`status-dot ${a.done?'success':isActivityOverdue(a)?'danger':''}`}/><div className="grow"><button className="link-btn compact" onClick={()=>o&&openOpportunity(o.id)}>{c?.name||'Oportunidade'}</button><b>{a.type}</b><small>{o?serviceNames(o):''} · {dateBR(a.date)} {a.time} · {a.priority}</small>{a.note&&<p>{a.note}</p>}{a.result&&<p><b>Resultado:</b> {a.result}</p>}<div className="actions">{!a.done&&active(a)&&<><button className="btn small" onClick={()=>openActivity(a.opportunityId,a)}>Editar</button><button className="btn small success" onClick={()=>setCompleting(a)}>Concluir + próximo</button><button className="btn small" onClick={()=>updateActivity(a.id,{date:addDays(todayStr(),1)})}>Amanhã</button></>}{!a.done&&!active(a)&&<span className="pill neutral">Reative a oportunidade para agir</span>}{!a.done&&<button className="btn small danger" onClick={()=>{if(window.confirm('Excluir esta atividade?'))deleteActivity(a.id)}}>Excluir</button>}</div></div></article>})}{!list.length&&<div className="empty">Nenhum item.</div>}</div></section>)}</div>
    <CompleteActivityModal activity={completing} onClose={()=>setCompleting(null)}/>
  </>
}
