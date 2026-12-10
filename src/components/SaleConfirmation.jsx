import React from 'react'
import Modal from './Modal.jsx'
import {getContact,getCurrentProposal,proposalTotals,activeOpportunity,validMoney} from '../lib/domain.js'
import {useCrm} from '../context/CrmContext.jsx'
import {money,dateBR,todayStr} from '../lib/utils.js'
export default function SaleConfirmation({open,opp,proposal,contact,onClose,onConfirm}){
 const {state}=useCrm()
 if(!open||!opp)return null
 const source=proposal||getCurrentProposal(opp)||{items:opp.items||[]}
 const totals=proposalTotals(source),person=contact||getContact(state,opp)
 const valid=activeOpportunity(opp)&&source.items?.length>0&&source.items.every(i=>validMoney(i.oneOff)&&validMoney(i.mrr))
 return <Modal open title="Confirmar fechamento" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancelar</button><button className="btn success" disabled={!valid} onClick={onConfirm}>Marcar como ganho</button></>}>
  <div className="sale-confirmation"><div><strong>{person?.name||'Contato'}</strong><p className="muted">{source.items?.map(i=>i.name).join(' + ')||'Sem serviço definido'}</p></div>
   <div className="proposal-summary"><div><span>Avulso contratado</span><b>{money(totals.oneOff)}</b></div><div><span>Mensalidade inicial</span><b>{money(totals.mrr)}</b></div>{totals.mrrAfterPromotion!==totals.mrr&&<div><span>Após {totals.pricing.mrrDiscountMonths} meses</span><b>{money(totals.mrrAfterPromotion)}</b></div>}</div>
   {!valid?<div className="notice warning">Defina pelo menos um serviço com valores válidos em uma oportunidade ativa.</div>:<p className="muted">A venda será registrada em {dateBR(todayStr())}. As atividades pendentes serão encerradas e os valores da contratação preservados.</p>}
  </div></Modal>
}
