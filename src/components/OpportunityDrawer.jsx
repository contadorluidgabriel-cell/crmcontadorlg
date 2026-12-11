import React, { useEffect, useRef, useState } from 'react'
import { ExternalLink, Plus, X } from 'lucide-react'
import Modal from './Modal.jsx'
import SaleConfirmation from './SaleConfirmation.jsx'
import ContactModal from './ContactModal.jsx'
import {useCloudControls} from '../auth/CloudControls.jsx'
import OpportunitySummary from './opportunity/OpportunitySummary.jsx'
import OpportunityDiagnosis from './opportunity/OpportunityDiagnosis.jsx'
import ProposalWorkspace from './opportunity/ProposalWorkspace.jsx'
import OpportunityActivities from './opportunity/OpportunityActivities.jsx'
import OpportunityHistory from './opportunity/OpportunityHistory.jsx'
import { useCrm } from '../context/CrmContext.jsx'
import { getCompany, getContact, nextActivity, opportunityTotals, scoreBreakdown, serviceNames, stageAge, missingNextContact, activeOpportunity } from '../lib/domain.js'
import { addDays, dateBR, money, normDoc, normPhone, todayStr } from '../lib/utils.js'

export default function OpportunityDrawer({id,initialTab='summary',onClose,openActivity}){
  const {state,updateContactCompany,setStage,saveDiagnosis,saveProposal,markWon,markLost,defer,notify}=useCrm()
  const cloud=useCloudControls()
  const opp=state.opportunities.find(o=>o.id===id)
  const contact=opp&&getContact(state,opp),company=opp&&getCompany(state,opp)
  const [navigation,setNavigation]=useState({tab:initialTab,pending:null,discard:0})
  const {tab,pending:leaveTarget,discard}=navigation
  const [action,setAction]=useState(null)
  const [editOpen,setEditOpen]=useState(false)
  const dirtyEditor=useRef(false)
  const setEditorDirty=React.useCallback(dirty=>{dirtyEditor.current=dirty},[])
  const cancelLeave=()=>setNavigation(n=>({...n,pending:null}))
  const applyLeave=target=>{dirtyEditor.current=false;if(target==='close'){onClose();return}setNavigation(n=>({tab:target,pending:null,discard:n.discard+1}))}
  const requestLeave=target=>{if(leaveTarget)return;if(dirtyEditor.current||document.querySelector('.drawer [data-unsaved="true"]'))setNavigation(n=>({...n,pending:target}));else applyLeave(target)}
  const closeDrawer=()=>requestLeave('close')
  const switchTab=key=>{if(key!==tab)requestLeave(key)}
  if(!opp)return null

  const score=scoreBreakdown(state,opp),next=activeOpportunity(opp)?nextActivity(state,opp.id):null,totals=opportunityTotals(opp)
  const changeStage=stage=>{
    if(!activeOpportunity(opp)){notify('Reative a oportunidade antes de alterar a etapa.','warning');return}
    if(stage==='Perdido')setAction('lost')
    else if(stage==='Adiado')setAction('defer')
    else if(stage==='Ganho')setAction('won')
    else{if(setStage(opp.id,stage))notify('Etapa atualizada.')}
  }
  const ebook=opp.importMeta?.campaign==='do-zero-ao-cnpj'||opp.id.startsWith('op_lead_')
  const revoked=ebook&&opp.importMeta?.contactAllowed!==true
  const openWhatsApp=async()=>{
    if(revoked){notify('Autorização comercial indisponível ou revogada.','warning');return}
    if(ebook){
      if(!cloud?.leadAdmin||!cloud.admin){notify('Não foi possível verificar a autorização atual.','warning');return}
      try{const verdict=await cloud.leadAdmin('check',{id:opp.importMeta?.captureId});if(verdict?.allowed!==true){notify('Contato não autorizado nesta campanha.','warning');return}}
      catch{notify('Não foi possível verificar a autorização.','warning');return}
    }
    const phone=normPhone(contact?.phone)
    if(![10,11].includes(phone.length)){notify('Cadastre um WhatsApp válido.','warning');return}
    const key=opp.stage==='Novo lead'?'first':opp.stage==='Proposta'?'proposal':opp.stage==='Adiado'||opp.stage==='Perdido'?'reactivation':'follow'
    const raw=state.settings.messages[key]||state.settings.messages.follow
    const text=raw.replaceAll('{nome}',(contact?.name||'').split(' ')[0]).replaceAll('{servico}',serviceNames(opp))
    window.open(`https://wa.me/55${phone}?text=${encodeURIComponent(text)}`,'_blank')
    setAction({type:'whatsapp',text})
  }

  const tabs=[['summary','Resumo'],['diagnosis','Diagnóstico'],['proposal','Proposta'],['activities','Atividades'],['history','Histórico']]
  return <>
    <div className="drawer-backdrop" onClick={closeDrawer}/>
    <aside className="drawer show">
      <header className="drawer-head"><div><h2>{contact?.name}</h2><p>{company?.name||'Sem empresa'} · {serviceNames(opp)}</p></div><button className="icon-button" onClick={closeDrawer} aria-label="Fechar"><X/></button></header>
      <div className="drawer-body">
        {leaveTarget&&<section className="drawer-discard-confirm" role="dialog" aria-modal="true" aria-label="Alterações não salvas"><h3>Alterações não salvas</h3><p>As alterações deste formulário ainda não foram salvas. Deseja descartá-las?</p><div className="actions"><button type="button" className="btn" onClick={cancelLeave}>Continuar editando</button><button type="button" className="btn danger" onClick={()=>applyLeave(leaveTarget)}>Descartar alterações</button></div></section>}
        <div key="drawer-editor-content" className="drawer-editor-content" inert={leaveTarget?true:undefined}>
        <div className="commercial-band">
          <div><span className="eyebrow">Etapa atual</span><b>{opp.stage}</b><small>{stageAge(opp)} dias nesta etapa</small></div>
          <div><span className="eyebrow">Prioridade</span><b>{score.score}/100</b><small>{opp.temp==='hot'?'Lead quente':opp.temp==='warm'?'Lead morno':opp.temp==='cold'?'Lead frio':'Não classificado'}</small></div>
          <div><span className="eyebrow">Potencial</span><b>{money(totals.oneOff)}</b><small>{totals.mrr?`${money(totals.mrr)}/mês de MRR`:'Sem MRR'}</small></div>
        </div>
        <div className={`next-action prominent ${!next?'missing-action':''}`}><span>Próxima ação</span><b>{next?`${next.type} · ${dateBR(next.date)}${next.time?` às ${next.time}`:''}`:'Nenhuma atividade agendada'}</b>{next?.note&&<small>{next.note}</small>}{activeOpportunity(opp)&&!next&&<button className="link-btn compact" onClick={()=>openActivity(opp.id)}>Agendar próximo passo</button>}</div>
        {missingNextContact(state,opp)&&next&&<div className="notice warning"><b>Sem próximo contato agendado</b><div className="actions spaced"><button className="btn small" onClick={()=>openActivity(opp.id)}>Agendar retorno</button></div></div>}
        {revoked&&<div role="alert" className="notice warning">Autorização comercial indisponível ou revogada — não contatar por esta campanha.</div>}
        <div className="drawer-actions"><button className="btn primary" disabled={revoked} onClick={openWhatsApp}><ExternalLink/>WhatsApp</button><button className="btn" onClick={()=>setAction('contact')}>Registrar contato</button><button className="btn" disabled={!activeOpportunity(opp)} onClick={()=>openActivity(opp.id)}><Plus/>Atividade</button></div>
        <div className="tabs">{tabs.map(([key,label])=><button key={key} className={tab===key?'active':''} onClick={()=>switchTab(key)}>{label}</button>)}</div>
        {tab==='summary'&&<OpportunitySummary opp={opp} contact={contact} company={company} score={score} changeStage={changeStage} onEdit={()=>setEditOpen(true)}/>} 
        {tab==='diagnosis'&&<OpportunityDiagnosis key={opp.id+'-diagnosis-'+discard} opp={opp} onDirtyChange={setEditorDirty} onSave={data=>{if(saveDiagnosis(opp.id,data))notify('Diagnóstico salvo.')}}/>}
        {tab==='proposal'&&<ProposalWorkspace key={opp.id+'-proposal-'+discard} opp={opp} state={state} onDirtyChange={setEditorDirty} notify={notify} onSave={(data,newVersion)=>{if(saveProposal(opp.id,data,newVersion))notify(newVersion?'Nova versão da proposta criada.':'Proposta salva.')}} onWhatsApp={openWhatsApp} onWon={()=>setAction('won')}/>} 
        {tab==='activities'&&<OpportunityActivities state={state} opp={opp} openActivity={openActivity}/>} 
        {tab==='history'&&<OpportunityHistory opp={opp}/>} 
        </div>
      </div>
    </aside>
    <EditModal open={editOpen} onClose={()=>setEditOpen(false)} opp={opp} contact={contact} company={company} onSave={data=>{
      const cnpj=normDoc(data.doc)
      const duplicate=cnpj&&cnpj!==normDoc(company?.doc)?state.companies.find(c=>c.id!==company?.id&&normDoc(c.doc)===cnpj):null
      if(duplicate){notify(`Este CNPJ já está cadastrado em ${duplicate.name||'outra empresa'}. O cadastro não foi duplicado.`,'warning');return false}
      if(!String(data.name||'').trim()){notify('Informe o nome do contato.','warning');return false}
      const linked=state.opportunities.filter(o=>o.id!==opp.id&&(o.contactId===opp.contactId||o.companyId===opp.companyId)).length
      if(linked&&!window.confirm('Este cadastro é compartilhado com '+linked+' outra(s) oportunidade(s). Aplicar a alteração aos dados vinculados?'))return false
      if(!updateContactCompany(opp.id,data))return false;setEditOpen(false);notify('Cadastro atualizado.');return true
    }}/>
    <ActionModal action={action} setAction={setAction} opp={opp} contact={contact} markWon={markWon} markLost={markLost} defer={defer} notify={notify}/>
  </>
}

function EditModal({open,onClose,opp,contact,company,onSave}){
  const [form,setForm]=useState({})
  useEffect(()=>{if(open)setForm({name:contact?.name||'',phone:contact?.phone||'',email:contact?.email||'',company:company?.name||'',doc:company?.doc||'',city:contact?.city||company?.city||'',type:company?.type||'Outro',source:opp.source||contact?.source||'Outro',temp:opp.temp,note:opp.note||''})},[open,opp.id])
  const patch=(key,value)=>setForm(x=>({...x,[key]:value}))
  return <Modal open={open} onClose={onClose} title="Editar cadastro" subtitle="Contato e empresa permanecem separados da oportunidade." size="lg" footer={<><button className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" onClick={()=>onSave(form)}>Salvar</button></>}>
    <div className="form-grid two"><label className="field"><span>Nome</span><input value={form.name||''} onChange={e=>patch('name',e.target.value)}/></label><label className="field"><span>WhatsApp</span><input value={form.phone||''} onChange={e=>patch('phone',e.target.value)}/></label><label className="field"><span>E-mail</span><input value={form.email||''} onChange={e=>patch('email',e.target.value)}/></label><label className="field"><span>Empresa</span><input value={form.company||''} onChange={e=>patch('company',e.target.value)}/></label><label className="field"><span>CPF/CNPJ</span><input autoCapitalize="characters" placeholder="Numérico ou alfanumérico" value={form.doc||''} onChange={e=>patch('doc',e.target.value)}/></label><label className="field"><span>Cidade/UF</span><input value={form.city||''} onChange={e=>patch('city',e.target.value)}/></label><label className="field"><span>Tipo</span><select value={form.type||'Outro'} onChange={e=>patch('type',e.target.value)}><option>Não informado</option><option>MEI</option><option>ME</option><option>PF</option><option>Outro</option></select></label><label className="field"><span>Origem</span><select value={form.source||'Outro'} onChange={e=>patch('source',e.target.value)}>{['Não informado','Instagram','Indicação','WhatsApp','Anúncio','Google','Cliente antigo','Prospecção','E-book — Do Zero ao CNPJ','Outro'].map(x=><option key={x}>{x}</option>)}</select></label><label className="field"><span>Temperatura</span><select value={form.temp||'unclassified'} onChange={e=>patch('temp',e.target.value)}><option value="unclassified">Não classificado</option><option value="hot">Quente</option><option value="warm">Morno</option><option value="cold">Frio</option></select></label></div>
    <label className="field"><span>Observações</span><textarea value={form.note||''} onChange={e=>patch('note',e.target.value)}/></label>
  </Modal>
}

function ActionModal({action,setAction,opp,contact,markWon,markLost,defer,notify}){
  const [reason,setReason]=useState('')
  const [note,setNote]=useState('')
  const [date,setDate]=useState('')
  useEffect(()=>{setReason('');setNote('');setDate(action==='defer'?addDays(todayStr(),30):'')},[action])
  if(!action)return null
  const kind=typeof action==='object'?action.type:action
  if(kind==='won')return <SaleConfirmation open opp={opp} contact={contact} onClose={()=>setAction(null)} onConfirm={()=>{if(markWon(opp.id)){notify('Venda marcada como ganha.');setAction(null)}}}/>
  if(kind==='lost')return <Modal open onClose={()=>setAction(null)} title="Marcar como perdida" footer={<><button className="btn" onClick={()=>setAction(null)}>Cancelar</button><button className="btn danger" onClick={()=>{if(!reason)return;if(markLost(opp.id,reason,note,date)){notify('Oportunidade marcada como perdida.');setAction(null)}}}>Confirmar perda</button></>}><label className="field"><span>Motivo</span><select aria-label="Motivo" value={reason} onChange={e=>setReason(e.target.value)}><option value="">Selecione...</option>{['Preço','Não respondeu','Concorrente','Adiou','Sem orçamento','Resolveu sozinho','Sem urgência','Fora do público-alvo','Outro'].map(x=><option key={x}>{x}</option>)}</select></label><label className="field"><span>Observação</span><textarea value={note} onChange={e=>setNote(e.target.value)}/></label><label className="field"><span>Tentar reativar em (opcional)</span><input type="date" min={todayStr()} value={date} onChange={e=>setDate(e.target.value)}/></label></Modal>
  if(kind==='defer')return <Modal open onClose={()=>setAction(null)} title="Adiar oportunidade" footer={<><button className="btn" onClick={()=>setAction(null)}>Cancelar</button><button className="btn primary" onClick={()=>{if(!date)return;if(defer(opp.id,date,note)){notify('Retorno agendado.');setAction(null)}}}>Adiar</button></>}><label className="field"><span>Retomar em</span><input type="date" min={todayStr()} value={date} onChange={e=>setDate(e.target.value)}/></label><label className="field"><span>Motivo / contexto</span><textarea value={note} onChange={e=>setNote(e.target.value)}/></label></Modal>
  if(kind==='contact'||kind==='whatsapp')return <ContactModal key={opp.id+'-'+kind} opportunityId={opp.id} onClose={()=>setAction(null)} whatsappText={kind==='whatsapp'?action.text:null}/>
  return null
}