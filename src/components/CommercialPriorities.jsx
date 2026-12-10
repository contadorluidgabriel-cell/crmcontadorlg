import React from 'react'
import {commercialPriorities} from '../lib/commercialInsights.js'
import {getContact,serviceNames} from '../lib/domain.js'
import {money,dateBR} from '../lib/utils.js'
export default function CommercialPriorities({state,clock,openOpportunity}){
 const p=commercialPriorities(state,clock)
 return <section className="panel priority-panel" aria-label="Prioridades sugeridas"><header className="panel-head"><div><h2>Prioridades sugeridas</h2><small>Ordem por urgência, data e pontuação comercial. Não é probabilidade de venda.</small></div><span className="pill neutral">{p.count}</span></header><div className="panel-body">
 <div className="priority-metrics"><div><small>Negociações paradas ({p.staleDays}+ dias)</small><b>{p.stale}</b></div><div><small>Propostas em negociação</small><b>{p.offers}</b></div><div><small>Avulso potencial</small><b>{money(p.oneOff)}</b></div><div><small>MRR inicial potencial</small><b>{money(p.mrr)}</b></div></div>
 <div className="list-stack">{p.rows.map(r=><article className="daily-item" key={r.id}><div className="between"><div className="grow"><b>{getContact(state,r.opp)?.name||'Contato'}</b><p>{serviceNames(r.opp)}</p></div><span className={'pill '+(r.category==='overdue'?'danger':'neutral')}>{r.label}</span></div><div className="between"><small className="muted">{r.due?dateBR(r.due)+' · ':''}Pontuação {r.score}/100</small><button className="btn small" onClick={()=>openOpportunity(r.id,r.tab)}>Abrir prioridade</button></div></article>)}</div>
 {!p.rows.length&&<div className="empty">Nenhuma ação sugerida. Acompanhe a agenda conforme novos contatos chegarem.</div>}{p.count>p.rows.length&&<p className="muted">As demais ações permanecem na agenda comercial abaixo.</p>}<small className="muted">Valores potenciais não são receita garantida. Não há disparos automáticos de mensagens.</small>
 </div></section>
}
