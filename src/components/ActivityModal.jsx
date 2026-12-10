import React, { useEffect, useState } from 'react'
import Modal from './Modal.jsx'
import { useCrm } from '../context/CrmContext.jsx'
import { activeOpportunity, getContact, serviceNames } from '../lib/domain.js'
import { todayStr } from '../lib/utils.js'

export default function ActivityModal({open,onClose,opportunityId='',activity=null}){
 const {state,addActivity,updateActivity,notify}=useCrm();const [form,setForm]=useState({opportunityId:'',type:'WhatsApp',date:todayStr(),time:'09:00',priority:'Média',note:''})
 useEffect(()=>{if(!open)return;setForm(activity?{...activity}:{opportunityId:opportunityId||state.opportunities.find(activeOpportunity)?.id||'',type:'WhatsApp',date:todayStr(),time:'09:00',priority:'Média',note:''})},[open,opportunityId,activity])
 const allowed=!activity?.done&&state.opportunities.some(o=>o.id===form.opportunityId&&activeOpportunity(o))
 const save=()=>{if(!allowed||!form.date)return;const ok=activity?updateActivity(activity.id,form):addActivity(form);if(ok){notify(activity?'Atividade atualizada.':'Atividade criada.');onClose()}}
 return <Modal open={open} onClose={onClose} title={activity?'Editar atividade':'Nova atividade'} footer={<><button className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" disabled={!allowed||!form.date} onClick={save}>Salvar</button></>}>
   {!allowed&&<div className="notice warning">Selecione uma oportunidade ativa. Atividades concluídas ou pausadas não podem ser editadas.</div>}<div className="form-grid two"><label className="field"><span>Oportunidade</span><select aria-label="Oportunidade" value={form.opportunityId} onChange={e=>setForm(f=>({...f,opportunityId:e.target.value}))}><option value="">Selecione...</option>{state.opportunities.filter(activeOpportunity).map(o=><option value={o.id} key={o.id}>{getContact(state,o)?.name} — {serviceNames(o)}</option>)}</select></label><label className="field"><span>Tipo</span><select aria-label="Tipo" value={form.type} onChange={e=>setForm(f=>({...f,type:e.target.value}))}>{['WhatsApp','Ligação','Reunião','Follow-up','Enviar proposta','Solicitar documento','Retornar cliente','Outra'].map(x=><option key={x}>{x}</option>)}</select></label><label className="field"><span>Data</span><input type="date" value={form.date} onChange={e=>setForm(f=>({...f,date:e.target.value}))}/></label><label className="field"><span>Horário</span><input type="time" value={form.time} onChange={e=>setForm(f=>({...f,time:e.target.value}))}/></label><label className="field"><span>Prioridade</span><select aria-label="Prioridade" value={form.priority} onChange={e=>setForm(f=>({...f,priority:e.target.value}))}><option>Alta</option><option>Média</option><option>Baixa</option></select></label></div><label className="field"><span>Observação</span><textarea value={form.note} onChange={e=>setForm(f=>({...f,note:e.target.value}))}/></label>
 </Modal>
}
