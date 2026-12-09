import React,{useState} from 'react'
import Modal from './Modal.jsx'
import ReturnPicker from './ReturnPicker.jsx'
import { useCrm } from '../context/CrmContext.jsx'
import { activeOpportunity,getContact,serviceNames } from '../lib/domain.js'
import { pendingFollowUp,resolveReturn } from '../lib/followup.js'
import { dateBR } from '../lib/utils.js'

export default function ContactModal({opportunityId,onClose,whatsappText=null}){
 const {state,recordContact,notify}=useCrm()
 const opp=state.opportunities.find(o=>o.id===opportunityId)
 const existing=pendingFollowUp(state,opportunityId)
 const [choice,setChoice]=useState(existing?'keep':'none')
 const [customDate,setCustomDate]=useState('')
 const [note,setNote]=useState('')
 const whatsapp=whatsappText!==null
 if(!opp)return null
 const canSchedule=activeOpportunity(opp)
 const nextDate=canSchedule?resolveReturn(choice,customDate):''
 const disabled=canSchedule&&choice==='custom'&&!nextDate
 const submit=()=>{
  if(disabled)return
  const label=note.trim()||(whatsapp?'Contato realizado pelo WhatsApp':'Contato registrado')
  if(!recordContact(opp.id,label,nextDate,{replaceId:existing?.id||'',channel:whatsapp?'WhatsApp':undefined}))return
  notify(nextDate?'Contato registrado. Retorno em '+dateBR(nextDate)+'.':'Contato registrado.')
  onClose()
 }
 return <Modal open onClose={onClose} title={whatsapp?'Confirmar contato pelo WhatsApp':'Registrar contato'} subtitle={(getContact(state,opp)?.name||'Contato')+' · '+serviceNames(opp)} footer={<><button className="btn" onClick={onClose}>{whatsapp?'Só abri o WhatsApp':'Cancelar'}</button><button className="btn primary" disabled={disabled} onClick={submit}>{whatsapp?'Mensagem enviada':'Registrar'}</button></>}>
  {whatsapp&&<><div className="notice">Confirme apenas se enviou a mensagem. Abrir o WhatsApp não registra atendimento.</div><div className="message-preview">{whatsappText}</div></>}
  <label className="field"><span>O que aconteceu? (opcional)</span><textarea value={note} onChange={e=>setNote(e.target.value)} placeholder="Cliente respondeu, pediu prazo, enviou documentos..." rows={3}/></label>
  {canSchedule?<ReturnPicker choice={choice} setChoice={setChoice} customDate={customDate} setCustomDate={setCustomDate} existing={existing}/>:<div className="notice">Oportunidade fora do pipeline ativo. O histórico pode ser registrado, mas não será criado retorno.</div>}
 </Modal>
}
