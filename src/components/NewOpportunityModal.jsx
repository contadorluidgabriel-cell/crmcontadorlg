import React, { useMemo, useState } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'
import Modal from './Modal.jsx'
import { useCrm } from '../context/CrmContext.jsx'
import {resolveReturn} from '../lib/followup.js'
import {todayStr,normPhone,normEmail} from '../lib/utils.js'

const empty={name:'',phone:'',email:'',company:'',doc:'',city:'',type:'Não informado',source:'Não informado',temp:'unclassified',note:''}

export default function NewOpportunityModal({open,onClose,onCreated,initialContact=null}){
  const {state,findContact,createOpportunity}=useCrm()
  const [form,setForm]=useState(empty)
  const [advanced,setAdvanced]=useState(false)
  const [returnChoice,setReturnChoice]=useState('none'),[customDate,setCustomDate]=useState(''),[formError,setFormError]=useState('')
  const [selected,setSelected]=useState(()=>new Set())
  const [prices,setPrices]=useState({})
  const [duplicateMode,setDuplicateMode]=useState('link')
  const [companyId,setCompanyId]=useState('')
  const companies=initialContact?[...new Set(state.opportunities.filter(o=>o.contactId===initialContact.id).map(o=>o.companyId))].map(id=>state.companies.find(c=>c.id===id)).filter(c=>c&&(c.name||c.doc)):[]

  React.useEffect(()=>{
    if(!open)return
    setAdvanced(false);setDuplicateMode('link');setCompanyId('');setReturnChoice('none');setCustomDate('');setFormError('')
    if(initialContact){
      setForm(f=>({...empty,name:initialContact.name||'',phone:initialContact.phone||'',email:initialContact.email||'',city:initialContact.city||'',source:initialContact.source||'Não informado'}))
    }else setForm(empty)
    setSelected(new Set());setPrices({})
  },[open,initialContact,state.settings.services])

  const matches=useMemo(()=>{if(!open||initialContact)return [];const p=normPhone(form.phone),e=normEmail(form.email);return state.contacts.filter(c=>(p&&normPhone(c.phone)===p)||(e&&normEmail(c.email)===e))},[open,form.phone,form.email,state.contacts,initialContact])
  const duplicate=matches.length===1?matches[0]:null
  const sameName=useMemo(()=>form.name.trim()?state.contacts.some(c=>c.name?.trim().toLocaleLowerCase('pt-BR')===form.name.trim().toLocaleLowerCase('pt-BR')&&!matches.includes(c)&&c.id!==initialContact?.id):false,[form.name,state.contacts,matches,initialContact])
  const patch=(k,v)=>setForm(f=>({...f,[k]:v}))
  const toggleService=s=>{
    setSelected(prev=>{const n=new Set(prev);n.has(s.id)?n.delete(s.id):n.add(s.id);return n})
    setPrices(p=>({...p,[s.id]:p[s.id]||{oneOff:s.baseOneOff,mrr:s.baseMrr}}))
  }
  const setPrimary=id=>{
    if(!id){setSelected(new Set());setPrices({});return}
    const s=state.settings.services.find(x=>x.id===id);if(!s)return
    setSelected(new Set([s.id]));setPrices({[s.id]:{oneOff:s.baseOneOff,mrr:s.baseMrr}})
  }
  const submit=()=>{
    setFormError('')
    if(matches.length>1){setFormError('Telefone e e-mail correspondem a contatos diferentes. Corrija os dados ou abra a oportunidade pelo contato correto.');return}
    if(!form.name.trim()&&!duplicate){setFormError('Informe o nome do contato.');return}
    const returnDate=resolveReturn(returnChoice,customDate)
    if(returnChoice!=='none'&&!returnDate){setFormError('Escolha uma data de retorno válida.');return}
    const items=state.settings.services.filter(s=>selected.has(s.id)).map(s=>({serviceId:s.id,name:s.proposalName||s.name,tableOneOff:Number(s.baseOneOff||0),tableMrr:Number(s.baseMrr||0),oneOff:Number(prices[s.id]?.oneOff ?? s.baseOneOff ?? 0),mrr:Number(prices[s.id]?.mrr ?? s.baseMrr ?? 0)}))
    if(items.some(i=>!Number.isFinite(i.oneOff)||!Number.isFinite(i.mrr)||i.oneOff<0||i.mrr<0)){setFormError('Informe valores válidos e não negativos.');return}
    const id=createOpportunity({...form,returnDate,companyId:companyId||'',contactId:initialContact?.id||(duplicate&&duplicateMode==='link'?duplicate.id:''),forceNewContact:Boolean(duplicate&&duplicateMode==='new'),name:form.name||duplicate?.name||'',phone:form.phone||duplicate?.phone||'',email:form.email||duplicate?.email||'',primaryServiceId:items[0]?.serviceId||'',items})
    if(!id)return
    setForm(empty);setSelected(new Set());setPrices({});onClose();onCreated?.(id)
  }

  const primary=[...selected][0]||''
  const footer=<><button className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" onClick={submit} disabled={!form.name.trim()&&!duplicate}>Salvar lead</button></>

  return <Modal open={open} onClose={onClose} title={initialContact?'Nova oportunidade':'Novo lead'} subtitle={advanced?'Cadastro comercial completo':'Cadastre o essencial agora e complete o restante depois.'} footer={footer} size={advanced?'lg':'md'}>
    {matches.length>1&&<div className="notice warning">Telefone e e-mail correspondem a mais de um contato. Confira os dados antes de salvar.</div>}{sameName&&<div className="notice warning">Já existe contato com este nome. Confira telefone e e-mail; nomes iguais não são unidos automaticamente.</div>}{duplicate&&<div className="notice warning"><b>Possível contato existente: {duplicate.name}</b><br/>Telefone ou e-mail coincidem. Escolha como tratar para evitar união silenciosa de pessoas diferentes.<div className="actions spaced"><button type="button" className={`btn small ${duplicateMode==='link'?'primary':''}`} onClick={()=>setDuplicateMode('link')}>Vincular ao existente</button><button type="button" className="btn small" onClick={()=>setDuplicateMode('new')}>Criar novo contato</button></div></div>}

    {initialContact&&companies.length>0&&<label className="field"><span>Empresa vinculada</span><select aria-label="Empresa vinculada" value={companyId} onChange={e=>{const co=companies.find(c=>c.id===e.target.value);setCompanyId(e.target.value);setForm(v=>({...v,company:co?.name||'',doc:co?.doc||'',type:co?.type||'Não informado'}))}}><option value="">Nova empresa ou sem empresa</option>{companies.map(co=><option key={co.id} value={co.id}>{co.name||co.doc}</option>)}</select></label>}
    <div className="quick-lead-grid">
      <label className="field"><span>Nome *</span><input autoFocus={!initialContact} value={form.name} onChange={e=>patch('name',e.target.value)} placeholder="Ex.: Maria Silva"/></label>
      <label className="field"><span>WhatsApp</span><input value={form.phone} onChange={e=>patch('phone',e.target.value)} placeholder="(91) 99999-9999"/></label>
      <label className="field"><span>Origem</span><select aria-label="Origem" value={form.source} onChange={e=>patch('source',e.target.value)}>{['Não informado','Instagram','Indicação','WhatsApp','Anúncio','Google','Cliente antigo','Prospecção','Outro'].map(x=><option key={x}>{x}</option>)}</select></label>
      {!advanced&&<label className="field"><span>Serviço</span><select aria-label="Serviço" value={primary} onChange={e=>setPrimary(e.target.value)}><option value="">A definir</option>{state.settings.services.map(s=><option key={s.id} value={s.id}>{s.name}{s.requiresHumanReview?' · sob análise':''}</option>)}</select></label>}
    </div>

    <div className="form-grid two lead-return"><label className="field"><span>Próximo contato (opcional)</span><select aria-label="Próximo contato (opcional)" value={returnChoice} onChange={e=>setReturnChoice(e.target.value)}>{[['none','Não agendar agora'],['0','Hoje'],['1','Amanhã'],['3','Em 3 dias'],['7','Em 7 dias'],['custom','Escolher data']].map(([k,label])=><option key={k} value={k}>{label}</option>)}</select></label>{returnChoice==='custom'&&<label className="field"><span>Data do retorno</span><input type="date" min={todayStr()} value={customDate} onChange={e=>setCustomDate(e.target.value)}/></label>}</div><label className="field"><span>Observação inicial (opcional)</span><textarea rows={2} value={form.note} onChange={e=>patch('note',e.target.value)} placeholder="O que o cliente precisa?"/></label>{formError&&<div className="notice warning" role="alert">{formError}</div>}
    <button className="advanced-toggle" type="button" aria-expanded={advanced} onClick={()=>setAdvanced(v=>!v)}>{advanced?<ChevronUp/>:<ChevronDown/>}{advanced?'Ocultar dados adicionais':'Completar cadastro e valores'}</button>

    {advanced&&<>
      <div className="form-grid two">
        <label className="field"><span>E-mail</span><input value={form.email} onChange={e=>patch('email',e.target.value)}/></label>
        <label className="field"><span>Empresa</span><input disabled={!!companyId} value={form.company} onChange={e=>patch('company',e.target.value)}/></label>
        <label className="field"><span>CPF/CNPJ</span><input autoCapitalize="characters" placeholder="Numérico ou alfanumérico" disabled={!!companyId} value={form.doc} onChange={e=>patch('doc',e.target.value)}/></label>
        <label className="field"><span>Cidade/UF</span><input value={form.city} onChange={e=>patch('city',e.target.value)} placeholder="Não informado"/></label>
        <label className="field"><span>Tipo</span><select value={form.type} onChange={e=>patch('type',e.target.value)}><option>Não informado</option><option>MEI</option><option>ME</option><option>PF</option><option>Outro</option></select></label>
        <label className="field"><span>Temperatura</span><select value={form.temp} onChange={e=>patch('temp',e.target.value)}><option value="unclassified">Não classificado</option><option value="hot">Quente</option><option value="warm">Morno</option><option value="cold">Frio</option></select></label>
      </div>
      <div className="section-heading"><h3>Serviços da oportunidade</h3><p>Selecione um ou mais serviços e ajuste os valores-base apenas se necessário.</p></div>
      <div className="service-picker">{state.settings.services.map(s=>{const active=selected.has(s.id),p=prices[s.id]||{oneOff:s.baseOneOff,mrr:s.baseMrr};return <div className={`service-pick ${active?'active':''}`} key={s.id}><label className="service-check"><input type="checkbox" checked={active} onChange={()=>toggleService(s)}/><span><b>{s.name}</b><small>{s.kind}{s.requiresHumanReview?' · preço sob análise':''}</small></span></label>{active&&<div className="service-price"><label>Avulso<input type="number" min="0" value={p.oneOff} onChange={e=>setPrices(v=>({...v,[s.id]:{...p,oneOff:e.target.value}}))}/></label><label>MRR<input type="number" min="0" value={p.mrr} onChange={e=>setPrices(v=>({...v,[s.id]:{...p,mrr:e.target.value}}))}/></label></div>}</div>})}</div>

    </>}
  </Modal>
}
