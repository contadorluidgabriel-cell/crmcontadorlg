import React,{useEffect,useState} from 'react'
import MetricCard from '../components/MetricCard.jsx'
import CommercialPriorities from '../components/CommercialPriorities.jsx'
import CompleteActivityModal from '../components/CompleteActivityModal.jsx'
import ContactModal from '../components/ContactModal.jsx'
import { useCrm } from '../context/CrmContext.jsx'
import { getContact,getCompany,serviceNames,opportunityValueText } from '../lib/domain.js'
import { dailyCommercial,GROUPS } from '../lib/daily.js'
import { dateBR,money } from '../lib/utils.js'

export default function Central({openOpportunity,openActivity}){
 const {state,reactivate,notify}=useCrm()
 const [clock,setClock]=useState(()=>new Date())
 const [selected,setSelected]=useState(null)
 const [completing,setCompleting]=useState(null)
 const [contacting,setContacting]=useState(null)
 useEffect(()=>{const update=()=>setClock(new Date());const id=setInterval(update,30000);window.addEventListener('focus',update);return()=>{clearInterval(id);window.removeEventListener('focus',update)}},[])
 const daily=dailyCommercial(state,clock),{groups,completed,pending,totalPending,withoutContact,production,day}=daily
 const group=selected||GROUPS.find(([k])=>groups[k].length)?.[0]||GROUPS[0][0]
 const contactGroup=group==='no-contact'
 const [,label,description]=contactGroup?['no-contact','Sem próximo contato','Oportunidades abertas sem contato, retorno ou envio de proposta programado.']:GROUPS.find(([k])=>k===group)
 const entries=contactGroup?withoutContact.map(opp=>({id:opp.id,opp})):groups[group]
 const [showAll,setShowAll]=useState(false)
 useEffect(()=>setShowAll(false),[group])
 const total=completed+pending,pct=total?Math.round(completed/total*100):0
 return <div className="daily-commercial">
  <section className="panel daily-progress" aria-label="Atividades do dia">
    <div className="panel-body">
      <div className="between"><div><span className="eyebrow">{dateBR(day)}</span><h2>Seu dia comercial</h2></div><span className={`pill ${totalPending?'warning':'success'}`}>{totalPending?totalPending+' ações pendentes':'Sem pendências na agenda'}</span></div>
      <div className="daily-progress-info"><div><strong data-testid="daily-completed">{completed}</strong><span>atividades concluídas hoje</span></div><div><strong data-testid="daily-pending">{pending}</strong><span>atividades pendentes até hoje</span></div><div><button className="daily-contact-count" onClick={()=>setSelected('no-contact')}><strong>{withoutContact.length}</strong><span>sem próximo contato</span></button></div></div>
      {total>0&&<div role="progressbar" aria-label="Progresso das atividades" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} className="progress"><span style={{width:pct+'%'}}/></div>}
      <small>O progresso considera atividades registradas, não metas de vendas. Encerramentos automáticos não contam como produção.</small>
    </div>
  </section>
  <CommercialPriorities state={state} clock={clock} openOpportunity={openOpportunity}/>
  <div className="daily-workspace">
    <section className="panel"><header className="panel-head"><div><h2>Minha agenda comercial</h2><small>Selecione uma pendência para agir</small></div></header><div className="panel-body daily-queue">
      <label className="field daily-mobile-select"><span>Categoria da agenda</span><select aria-label="Categoria da agenda" value={group} onChange={e=>setSelected(e.target.value)}>{GROUPS.map(([key,title])=><option key={key} value={key}>{title} ({groups[key].length})</option>)}<option value="no-contact">Sem próximo contato ({withoutContact.length})</option></select></label>
      <div className="daily-desktop-queue">{GROUPS.map(([key,title])=><button type="button" className={'daily-queue-button'+(group===key?' selected':'')} key={key} onClick={()=>setSelected(key)} aria-pressed={group===key} aria-label={title+', '+groups[key].length+' pendências'}><span>{title}</span><b className={`pill ${groups[key].length?(key==='overdue'?'danger':'warning'):'neutral'}`}>{groups[key].length}</b></button>)}
      <button className={'daily-queue-button'+(contactGroup?' selected':'')} aria-pressed={contactGroup} onClick={()=>setSelected('no-contact')} aria-label={'Sem próximo contato, '+withoutContact.length+' oportunidades'}><span>Sem próximo contato</span><b className={'pill '+(withoutContact.length?'warning':'neutral')}>{withoutContact.length}</b></button><small className="muted">Sem próximo contato não soma novamente as pendências.</small></div>
    </div></section>
    <section className="panel" aria-label="Pendências selecionadas"><header className="panel-head"><div><h2>{label}</h2><small>{description}</small></div><span className="pill neutral">{entries.length}</span></header><div className="panel-body list-stack">
      {(showAll?entries:entries.slice(0,12)).map(({id,opp,activity,proposal})=><article className="daily-item" key={id}>
        <div className="between"><div className="grow"><b>{getContact(state,opp)?.name||'Contato'}</b><p>{getCompany(state,opp)?.name||'Sem empresa'} · {serviceNames(opp)}</p></div><span className="pill neutral">{opp.stage}</span></div>
        <p className="muted">{activity?`${activity.type} · ${dateBR(activity.date)} ${activity.time||''} · ${activity.priority||'Média'}`:group==='reactivation'?`Retorno previsto em ${dateBR(opp.reactivationAt)}`:proposal?`Proposta V${proposal.version} · ${proposal.status}${proposal.validity?' · Validade '+dateBR(proposal.validity):''}`:opportunityValueText(opp)}</p>
        {activity?.note&&<p>{activity.note}</p>}
        <div className="actions">
          {activity?<><button className="btn small success" onClick={()=>setCompleting(activity)}>Concluir + próximo</button><button className="btn small" onClick={()=>openActivity(opp.id,activity)}>Reagendar</button></>:group==='reactivation'?<button className="btn small primary" onClick={()=>{if(reactivate(opp.id)){notify('Oportunidade reativada.');openOpportunity(opp.id)}}}>Reativar</button>:<><button className="btn small primary" onClick={()=>['draft','waiting','expiring'].includes(group)?openOpportunity(opp.id,'proposal'):setContacting(opp.id)}>{group==='draft'?'Preparar proposta':group==='waiting'||group==='expiring'?'Abrir proposta':'Registrar contato'}</button><button className="btn small" onClick={()=>openActivity(opp.id)}>Agendar retorno</button>{!['draft','waiting','expiring'].includes(group)&&<button className="btn small" onClick={()=>openOpportunity(opp.id)}>Abrir oportunidade</button>}</>}
          {(activity||group==='reactivation')&&<button className="btn small" onClick={()=>openOpportunity(opp.id)}>Abrir oportunidade</button>}
        </div>
      </article>)}
      {entries.length>12&&<button className="btn" onClick={()=>setShowAll(v=>!v)}>{showAll?'Mostrar menos':'Mostrar todas as '+entries.length+' pendências'}</button>}
      {!entries.length&&<div className="empty">{totalPending?'Nenhuma pendência nesta categoria.':'Você não tem ações pendentes na agenda. Novos leads e retornos agendados aparecerão aqui.'}</div>}
    </div></section>
  </div>
  <section className="daily-production"><div className="section-heading"><h3>Produção comercial de hoje</h3><p>Registros efetuados no CRM neste dia.</p></div><div className="metrics-grid">
    <MetricCard label="Interações registradas" value={production.interactions} hint="Contatos e atividades concluídas"/>
    <MetricCard label="Propostas enviadas" value={production.proposals} hint="Versões marcadas como enviadas"/>
    <MetricCard label="Vendas fechadas" value={production.wins} hint={money(production.oneOff)+' avulso contratado'}/>
    <MetricCard label="Novo MRR" value={money(production.mrr)} hint="Mensalidade contratada inicialmente"/>
  </div></section>
  {contacting&&<ContactModal key={contacting} opportunityId={contacting} onClose={()=>setContacting(null)}/>}
  <CompleteActivityModal activity={completing} onClose={()=>setCompleting(null)}/>
 </div>
}
