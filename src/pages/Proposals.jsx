import React,{useState} from 'react'
import {useCrm} from '../context/CrmContext.jsx'
import MetricCard from '../components/MetricCard.jsx'
import {getContact,getCurrentProposal,proposalExpiry,proposalTotals} from '../lib/domain.js'
import {matchesOpportunity,proposalBucket,searchText} from '../lib/commercialView.js'
import {dateBR,money} from '../lib/utils.js'
const labels={draft:'Rascunho',waiting:'Aguardando resposta',expired:'Vencida',accepted:'Aceita',closed:'Encerrada',deferred:'Adiada'}
export default function Proposals({openOpportunity}){
 const {state}=useCrm(),[q,setQ]=useState(''),[filter,setFilter]=useState('all')
 const rows=state.opportunities.map(o=>({o,p:getCurrentProposal(o)})).filter(x=>x.p).map(x=>({...x,bucket:proposalBucket(x.o,x.p)}))
 const open=rows.filter(x=>['draft','waiting','expired'].includes(x.bucket)),sum=open.reduce((a,x)=>{const t=proposalTotals(x.p);return {one:a.one+t.oneOff,mrr:a.mrr+t.mrr}},{one:0,mrr:0})
 const filtered=rows.filter(x=>(filter==='all'||x.bucket===filter)&&(matchesOpportunity(state,x.o,q)||searchText(x.p.code).includes(searchText(q))||x.p.items.some(i=>searchText(i.name).includes(searchText(q)))))
 return <><div className="metrics-grid"><MetricCard label="Propostas abertas" value={open.length}/><MetricCard label="Avulso em proposta" value={money(sum.one)}/><MetricCard label="MRR em proposta" value={money(sum.mrr)}/><MetricCard label="Vencidas" value={rows.filter(x=>x.bucket==='expired').length}/></div>
 <div className="toolbar spaced"><input aria-label="Buscar propostas" placeholder="Cliente, empresa, código ou serviço" value={q} onChange={e=>setQ(e.target.value)}/><select aria-label="Situação da proposta" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Todas as propostas</option>{Object.entries(labels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></div>
 <section className="panel table-wrap spaced"><table><thead><tr><th>Cliente</th><th>Serviços</th><th>Proposta</th><th>Avulso</th><th>Mensalidade</th><th>Validade</th><th>Situação</th><th></th></tr></thead><tbody>{filtered.map(({o,p,bucket})=>{const t=proposalTotals(p),exp=proposalExpiry(p);return <tr key={o.id}><td><b>{getContact(state,o)?.name}</b></td><td>{p.items.map(i=>i.name).join(' + ')}</td><td><b>{p.code||'Sem código'}</b><small>V{p.version}</small></td><td>{money(t.oneOff)}</td><td>{money(t.mrr)}{t.mrrAfterPromotion>t.mrr&&<small>Depois: {money(t.mrrAfterPromotion)}</small>}</td><td>{dateBR(p.validity)}{['waiting','expired'].includes(bucket)&&exp!==null&&<small className={exp<0?'text-danger':''}>{exp<0?'Vencida há '+Math.abs(exp)+'d':exp===0?'Vence hoje':exp+'d restantes'}</small>}</td><td><span className={'pill '+(bucket==='expired'?'danger':bucket==='accepted'?'success':'neutral')}>{labels[bucket]}</span></td><td><button className="link-btn" onClick={()=>openOpportunity(o.id,'proposal')}>Abrir</button></td></tr>})}{!filtered.length&&<tr><td colSpan="8"><div className="empty">Nenhuma proposta encontrada.</div></td></tr>}</tbody></table></section></>
}
