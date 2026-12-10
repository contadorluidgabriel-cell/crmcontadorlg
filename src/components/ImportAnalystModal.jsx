import React,{useEffect,useRef,useState} from 'react'
import Modal from './Modal.jsx'
import {useCrm} from '../context/CrmContext.jsx'
import {prepareAnalystImport,findAnalystContacts,importedAnalystId,analystCatalog,MAX_ANALYST_BYTES} from '../lib/analystImport.js'
import {ANALYST_INSTRUCTIONS} from '../lib/analystInstructions.js'
import {activeOpportunity,getContact} from '../lib/domain.js'
import {money,normDoc} from '../lib/utils.js'
const download=(name,body,type)=>{const url=URL.createObjectURL(new Blob([body],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
export default function ImportAnalystModal({open,onClose,onImported}){
 const {state,importAnalyst,notify}=useCrm()
 const [input,setInput]=useState(''),[checked,setChecked]=useState(false),[contact,setContact]=useState({name:'',phone:'',email:''}),[contactId,setContactId]=useState(''),[target,setTarget]=useState(''),[error,setError]=useState(''),[source,setSource]=useState('Não informado'),[preview,setPreview]=useState(null)
 const reading=useRef(0),committing=useRef(false)
 useEffect(()=>{if(open){reading.current++;committing.current=false;setInput('');setPreview(null);setError('');setChecked(false);setContact({name:'',phone:'',email:''});setContactId('');setTarget('');setSource('Não informado')}},[open])
 const change=value=>{setInput(value);setPreview(null);setChecked(false);setError('')}
 const check=(value=input)=>{try{const p=prepareAnalystImport(value,state);setPreview(p);setContact(p.contact);const matches=findAnalystContacts(state,p.contact);setContactId(matches.length===1?matches[0].id:'');setTarget('');setChecked(false);setError('')}catch(e){setError(e.message);setPreview(null)}}
 const load=async file=>{if(!file)return;const seq=++reading.current;if(file.size>MAX_ANALYST_BYTES){setError('Arquivo acima de 200 KB.');return}try{const value=await file.text();if(seq!==reading.current)return;change(value);check(value)}catch(e){setError('Não foi possível ler o arquivo.')}}
 let current=null;try{if(preview)current=prepareAnalystImport(input,state)}catch{}
 const p=current,company=p?.company.doc?state.companies.find(c=>normDoc(c.doc)===p.company.doc):null,duplicate=p&&importedAnalystId(state,p.exportId),matches=p?findAnalystContacts(state,contact):[]
 const candidates=company?state.opportunities.filter(o=>o.companyId===company.id&&activeOpportunity(o)):[]
 const selected=candidates.find(o=>o.id===target)
 const ready=!!p&&!p.errors.length&&!duplicate&&checked&&(selected||contactId||contact.name.trim()&&!matches.length)
 const submit=()=>{if(!ready||committing.current)return;committing.current=true;try{const id=importAnalyst(input,{confirmed:true,contact,contactId:selected?selected.contactId:contactId,opportunityId:target,source});notify('Proposta importada como rascunho. Confira a sincronização antes de sair.');onImported(id)}catch(e){setError(e.message);committing.current=false}}
 return <Modal open={open} title="Importar do Analista" subtitle="JSON aprovado → conferência → proposta em rascunho" size="lg" onClose={()=>{reading.current++;onClose()}} footer={<><button className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" disabled={!ready} onClick={submit}>Confirmar importação</button></>}>
 <div className="analyst-import">
  <div className="notice"><b>Integração manual, sem API externa.</b><p>Envie ao Analista o catálogo atualizado. Após aprovar a análise no ChatGPT, traga o JSON. O CRM não envia dados de clientes ao bot automaticamente.</p></div>
  <div className="actions"><button className="btn" onClick={()=>download('catalogo-mcd.json',JSON.stringify(analystCatalog(state),null,2),'application/json')}>Baixar catálogo para o bot</button><button className="btn" onClick={()=>download('instrucoes-analista-mcd.md',ANALYST_INSTRUCTIONS,'text/markdown')}>Baixar instruções do bot</button></div>
  <label className="field"><span>Arquivo JSON do Analista</span><input aria-label="Arquivo JSON do Analista" type="file" accept=".json,application/json" onChange={e=>{load(e.target.files?.[0]);e.target.value=''}}/></label>
  <label className="field"><span>Ou cole o JSON aprovado</span><textarea aria-label="JSON aprovado" rows={5} value={input} onChange={e=>change(e.target.value)} placeholder="Cole o conteúdo do arquivo JSON"/></label>
  <button className="btn" disabled={!input.trim()} onClick={()=>check()}>Conferir JSON</button>
  {error&&<div role="alert" className="notice warning">{error}</div>}
  {p&&<div className="analyst-preview">
   {p.errors.length>0&&<div role="alert" className="notice warning"><b>Importação bloqueada</b>{p.errors.map(e=><p key={e}>{e}</p>)}</div>}
   {duplicate&&<div role="alert" className="notice warning">Este export_id já foi importado. <button className="btn small" onClick={()=>onImported(duplicate.id)}>Abrir oportunidade existente</button></div>}
   <div className="setting-card"><h3>Empresa e contato</h3><b>{company?.name||p.company.name}</b><p>{p.company.doc||'Sem CNPJ'} · {company?'CNPJ localizado; cadastro preservado':!p.company.doc?'Novo cadastro individual; sem vínculo automático':'Nova empresa'}</p>
    {candidates.length>0&&<label className="field"><span>Oportunidade</span><select aria-label="Oportunidade de destino" value={target} onChange={e=>{setTarget(e.target.value);setChecked(false)}}><option value="">Criar nova oportunidade</option>{candidates.map(o=><option key={o.id} value={o.id}>{getContact(state,o)?.name} · {o.stage} · {o.items.map(i=>i.name).join(' + ')||'Sem serviço'}</option>)}</select></label>}
    {selected?<p>Será criada uma nova versão de proposta, preservando as anteriores e o contato vinculado.</p>:<><label className="field"><span>Vincular contato existente</span><select aria-label="Contato existente" value={contactId} onChange={e=>{setContactId(e.target.value);setChecked(false)}}><option value="">Cadastrar novo contato</option>{state.contacts.map(c=><option key={c.id} value={c.id}>{c.name} · {c.phone||c.email||'Sem contato'}</option>)}</select></label>
    {!contactId&&<div className="form-grid two">{[['name','Nome do responsável'],['phone','WhatsApp'],['email','E-mail']].map(([k,label])=><label key={k} className="field"><span>{label}</span><input aria-label={label} value={contact[k]} onChange={e=>{setContact(v=>({...v,[k]:e.target.value}));setChecked(false)}}/></label>)}</div>}
    {!contactId&&matches.length>0&&<p className="text-warning">Telefone ou e-mail já cadastrado. Escolha o contato existente correto.</p>}</>}
    <label className="field"><span>Origem comercial</span><select value={source} onChange={e=>{setSource(e.target.value);setChecked(false)}}>{['Não informado','Instagram','Indicação','WhatsApp','Anúncio','Google','Cliente antigo','Prospecção','Outro'].map(s=><option key={s}>{s}</option>)}</select></label>
   </div>
   <section className="setting-card"><h3>Valores conferidos</h3><div className="proposal-summary"><div><span>Avulso final</span><b>{money(p.totals.oneOff)}</b><small>Desconto {money(p.totals.oneOffDiscount)}</small></div><div><span>Mensalidade inicial</span><b>{money(p.totals.mrr)}</b><small>Desconto {money(p.totals.mrrDiscount)}</small></div><div><span>Mensalidade após promoção</span><b>{money(p.totals.mrrAfterPromotion)}</b></div></div>{p.lines.map((l,i)=><div className="service-row" key={i}><span><b>{l.name}</b><small>{l.serviceId} · qtd. {l.q} · {l.recurring?'mensal':'avulso'}</small></span><span>{money(l.table/100)} → {money(l.final/100)}</span></div>)}</section>
   <section className="setting-card"><h3>Diagnóstico e escopo</h3><p className="analyst-text">{p.diagnosis.notes||'Não informado'}</p><h3>Escopo</h3><p className="analyst-text">{p.proposal.scope||'Não informado'}</p><h3>Exclusões e condições</h3><p className="analyst-text">{[p.proposal.notIncluded,p.proposal.deadline,p.proposal.payment].filter(Boolean).join('\n\n')||'Não informado'}</p></section>
   {p.warnings.length>0&&<div className="notice warning"><b>Conferência humana obrigatória</b>{p.warnings.map(w=><p key={w}>{w}</p>)}</div>}
   <label className="inline-check analyst-confirm"><input type="checkbox" checked={checked} onChange={e=>setChecked(e.target.checked)}/>Conferi o cliente, os serviços, valores e alertas. Autorizo criar o rascunho.</label>
  </div>}
 </div></Modal>
}
