import React, { useEffect, useState } from 'react'
import Modal from './Modal.jsx'
import ReturnPicker from './ReturnPicker.jsx'
import { useCrm } from '../context/CrmContext.jsx'
import { resolveReturn } from '../lib/followup.js'
import { dateBR } from '../lib/utils.js'

export default function CompleteActivityModal({activity,onClose}){
  const {completeActivity,notify}=useCrm()
  const [choice,setChoice]=useState('3')
  const [customDate,setCustomDate]=useState('')
  const [nextType,setNextType]=useState('Follow-up')
  const [note,setNote]=useState('')
  useEffect(()=>{if(activity){setChoice('3');setCustomDate('');setNextType('Follow-up');setNote('')}},[activity?.id])
  if(!activity)return null
  const nextDate=resolveReturn(choice,customDate)
  const disabled=choice==='custom'&&!nextDate
  const submit=()=>{
    if(disabled)return
    if(!completeActivity(activity.id,nextDate,nextType,note))return
    notify(nextDate?`Atividade concluída. Próximo passo em ${dateBR(nextDate)}.`:'Atividade concluída sem novo follow-up.')
    onClose()
  }
  return <Modal open title="Concluir atividade" subtitle="Registre o resultado e o próximo passo sem sair do fluxo." onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancelar</button><button className="btn success" disabled={disabled} onClick={submit}>Concluir atividade</button></>}>
    <div className="notice success"><b>{activity.type}</b><br/>{activity.note||'Sem observação registrada.'}</div>
    <label className="field"><span>Resultado do atendimento (opcional)</span><textarea rows={2} value={note} onChange={e=>setNote(e.target.value)} placeholder="Cliente pediu retorno na próxima semana..."/></label>
    <ReturnPicker choice={choice} setChoice={setChoice} customDate={customDate} setCustomDate={setCustomDate} noneLabel="Encerrar sem próximo passo"/>
    {choice!=='none'&&<label className="field"><span>Tipo da próxima atividade</span><select aria-label="Tipo da próxima atividade" value={nextType} onChange={e=>setNextType(e.target.value)}>{['Follow-up','WhatsApp','Ligação','Enviar proposta','Solicitar documento','Retornar cliente','Reunião'].map(x=><option key={x}>{x}</option>)}</select></label>}
  </Modal>
}
