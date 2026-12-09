import React from 'react'
import { RETURN_PRESETS,resolveReturn } from '../lib/followup.js'
import { dateBR,todayStr } from '../lib/utils.js'

export default function ReturnPicker({choice,setChoice,customDate,setCustomDate,existing=null,noneLabel='Sem novo retorno'}){
 const date=resolveReturn(choice,customDate)
 const presets=[...(existing?[['keep','Manter agendamento']]:[]),...RETURN_PRESETS,['none',noneLabel]]
 return <div className="return-picker">
  <div className="section-heading"><h3>Próximo retorno</h3><p>Escolha quando precisar falar novamente com o cliente.</p></div>
  {existing&&<div className="notice"><b>Retorno já agendado:</b> {dateBR(existing.date)} {existing.time||''}. Escolher outra data ajusta esse follow-up, sem duplicar as demais atividades.</div>}
  <div className="choice-grid return-choices" role="group" aria-label="Quando retornar">{presets.map(([value,label])=><button type="button" className="choice-card" key={value} aria-pressed={choice===value} onClick={()=>setChoice(value)}>{label}</button>)}</div>
  {choice==='custom'&&<label className="field"><span>Data do retorno</span><input type="date" min={todayStr()} value={customDate} onChange={e=>setCustomDate(e.target.value)}/></label>}
  {date&&<small className="return-date">Retorno: {dateBR(date)}.</small>}
  {choice==='none'&&existing&&<small className="return-date">O retorno já agendado permanece na agenda.</small>}
 </div>
}
