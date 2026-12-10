import React,{useState} from 'react'
import MetricCard from '../components/MetricCard.jsx'
import {useCrm} from '../context/CrmContext.jsx'
import {PIPELINE_STAGES} from '../data/catalog.js'
import {activeOpportunity,getContact,getCompany,nextActivity,isActivityOverdue,opportunityTotals,pipelineSummary,serviceNames,missingNextContact} from '../lib/domain.js'
import {SIMPLE_COLUMNS,matchesOpportunity} from '../lib/commercialView.js'
import {money,dateBR} from '../lib/utils.js'
export default function Pipeline({openOpportunity}){
 const {state,setStage,markWon,notify}=useCrm(),[q,setQ]=useState(''),[temp,setTemp]=useState(''),[mode,setMode]=useState('simple'),[showWon,setShowWon]=useState(false),[noContact,setNoContact]=useState(false)
 const summary=pipelineSummary(state)
 const columns=(mode==='simple'?SIMPLE_COLUMNS:PIPELINE_STAGES.map(s=>({label:s,stages:[s],target:s}))).filter(c=>showWon||c.target!=='Ganho')
 const matches=o=>(!noContact||missingNextContact(state,o))&&(!temp||o.temp===temp)&&matchesOpportunity(state,o,q)
 const move=(id,column)=>{
  const o=state.opportunities.find(x=>x.id===id)
  if(!o||!activeOpportunity(o)||column.stages.includes(o.stage))return
  if(column.target==='Ganho'){if(window.confirm('Confirmar fechamento desta venda?')&&markWon(id))notify('Venda marcada como ganha.')}
  else if(setStage(id,column.target))notify('Etapa atualizada.')
 }
 return <>
 <div className="metrics-grid"><MetricCard label="Negociações ativas" value={summary.count}/><MetricCard label="Potencial avulso" value={money(summary.oneOff)}/><MetricCard label="Potencial mensal" value={money(summary.mrr)}/><MetricCard label="Adiadas" value={summary.deferredCount}/></div>
 <div className="toolbar spaced"><input aria-label="Buscar no pipeline" value={q} onChange={e=>setQ(e.target.value)} placeholder="Buscar lead, empresa ou serviço"/><select aria-label="Temperatura" value={temp} onChange={e=>setTemp(e.target.value)}><option value="">Todas as temperaturas</option><option value="hot">Quentes</option><option value="warm">Mornos</option><option value="cold">Frios</option><option value="unclassified">Não classificados</option></select><button className="filter-chip" aria-pressed={mode==='simple'} onClick={()=>setMode('simple')}>Simplificado</button><button className="filter-chip" aria-pressed={mode==='detail'} onClick={()=>setMode('detail')}>Detalhado</button><button className="filter-chip" aria-pressed={noContact} onClick={()=>setNoContact(v=>!v)}>Sem próximo contato</button><label className="inline-check"><input type="checkbox" checked={showWon} onChange={e=>setShowWon(e.target.checked)}/>Mostrar ganhos</label></div>
 <div className="kanban commercial-kanban">{columns.map(column=>{const list=state.opportunities.filter(o=>column.stages.includes(o.stage)&&matches(o)),sum=list.reduce((a,o)=>{const t=opportunityTotals(o);a.one+=t.oneOff;a.mrr+=t.mrr;return a},{one:0,mrr:0});return <section className="kanban-column" aria-label={column.label} key={column.label} onDragOver={e=>e.preventDefault()} onDrop={e=>move(e.dataTransfer.getData('text/plain'),column)}><header><div className="between"><b>{column.label}</b><span className="count">{list.length}</span></div><small>{money(sum.one)}{sum.mrr?' · '+money(sum.mrr)+'/mês':''}</small></header>{list.map(o=>{const a=activeOpportunity(o)?nextActivity(state,o.id):null,t=opportunityTotals(o);return <article className="op-card" draggable={activeOpportunity(o)} key={o.id} onDragStart={e=>e.dataTransfer.setData('text/plain',o.id)}><button className="op-open" onClick={()=>openOpportunity(o.id)}><b>{getContact(state,o)?.name}</b><small>{getCompany(state,o)?.name||'Sem empresa'}</small></button><p>{serviceNames(o)}</p><div className="tags"><span className="pill neutral">{o.stage}</span>{missingNextContact(state,o)&&<span className="pill warning">Sem próximo contato</span>}</div><strong className="op-value">{money(t.oneOff)}{t.mrr?<small> + {money(t.mrr)}/mês</small>:null}</strong>{activeOpportunity(o)&&<small className={a&&isActivityOverdue(a)?'text-danger':''}>{a?a.type+' · '+dateBR(a.date):'Sem próximo passo'}</small>}<button className="btn small" onClick={()=>openOpportunity(o.id)}>Abrir</button></article>})}{!list.length&&<div className="empty">Sem oportunidades</div>}</section>})}</div>
 <small className="muted">O modo simplificado agrupa etapas existentes, sem alterar históricos ou relatórios. Arraste um cartão ou abra a oportunidade para mudar a etapa.</small></>
}
