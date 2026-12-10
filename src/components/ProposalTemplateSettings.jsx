import React,{useState} from 'react'
import {useCrm} from '../context/CrmContext.jsx'
import {getProposalTemplate,normalizeProposalTemplate,TEMPLATE_FIELDS} from '../lib/proposalTemplates.js'
const empty={scope:'',notIncluded:'',deadline:'',payment:'',validityDays:7}
const labels={scope:'Escopo do modelo',notIncluded:'Exclusões do modelo',deadline:'Prazo do modelo',payment:'Pagamento do modelo'}
export default function ProposalTemplateSettings(){
 const {state,updateSettings,notify}=useCrm()
 const [service,setService]=useState(''),[draft,setDraft]=useState(empty)
 const original=service?getProposalTemplate(state.settings,service)||empty:empty
 const dirty=!!service&&JSON.stringify(draft)!==JSON.stringify(original)
 const select=id=>{if(dirty&&!window.confirm('Descartar alterações do modelo ainda não salvas?'))return;setService(id);setDraft(id?getProposalTemplate(state.settings,id)||{...empty}:{...empty})}
 const save=()=>{try{const clean=normalizeProposalTemplate(draft);updateSettings({proposalTemplates:{...(state.settings.proposalTemplates||{}),[service]:clean}});setDraft(clean);notify('Modelo de proposta salvo.')}catch(e){notify(e.message,'warning')}}
 const reset=()=>{if(!window.confirm('Remover a personalização e voltar ao modelo padrão, quando houver?'))return;const templates={...(state.settings.proposalTemplates||{})};delete templates[service];updateSettings({proposalTemplates:templates});setDraft(getProposalTemplate({...state.settings,proposalTemplates:templates},service)||{...empty});notify('Personalização removida.')}
 return <section className="setting-card spaced" data-unsaved={dirty?'true':undefined}><h2>Modelos de propostas</h2><p className="muted">Textos reutilizáveis por serviço. Não armazene nomes, documentos ou dados de clientes. Preços e descontos continuam sendo definidos em cada negociação.</p><label className="field"><span>Serviço do modelo</span><select value={service} onChange={e=>select(e.target.value)}><option value="">Selecione um serviço</option>{state.settings.services.map(s=><option key={s.id} value={s.id}>{s.name}{getProposalTemplate(state.settings,s.id)?' · modelo disponível':''}</option>)}</select></label>{service&&<><p className="muted">{state.settings.proposalTemplates?.[service]?'Modelo personalizado':'Modelo padrão ou novo'}</p>{TEMPLATE_FIELDS.map(k=><label className="field" key={k}><span>{labels[k]}</span><textarea rows={k==='scope'?4:2} maxLength={5000} value={draft[k]} onChange={e=>setDraft(v=>({...v,[k]:e.target.value}))}/></label>)}<label className="field"><span>Validade do modelo (dias)</span><input type="number" min="1" max="90" value={draft.validityDays} onChange={e=>setDraft(v=>({...v,validityDays:e.target.value}))}/></label><div className="actions"><button className="btn primary" onClick={save}>Salvar modelo</button>{state.settings.proposalTemplates?.[service]&&<button className="btn" onClick={reset}>Restaurar padrão</button>}</div></>}</section>
}
