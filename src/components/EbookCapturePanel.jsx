import React,{useState,useRef} from 'react'
import {useCloudControls} from '../auth/CloudControls.jsx'
const labels={abrir:'Abrir MEI',ativo:'MEI ativo',regularizar:'Regularização',crescer:'Crescimento',estudar:'Aprendizado',pending:'Aguardando importação',review:'Contato existente — revisar',educational:'Educativo',imported:'Importado',revoked:'Autorização revogada'}
export default function EbookCapturePanel({openOpportunity}){
 const c=useCloudControls(),[open,setOpen]=useState(false),[rows,setRows]=useState([]),[metrics,setMetrics]=useState(null),[offset,setOffset]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('')
 const lock=useRef(false)
 if(!c?.admin||!c.leadAdmin||import.meta.env.VITE_CRM_LEAD_CAPTURE!=='true')return null
 const run=async fn=>{if(lock.current)return;lock.current=true;setBusy(true);setError('');setNotice('');try{await fn()}catch(e){setError(e.message||'Consulta indisponível.')}finally{lock.current=false;setBusy(false)}}
 const load=async n=>{const [m,l]=await Promise.all([c.leadAdmin('metrics'),c.leadAdmin('list',{offset:n})]);if(!Array.isArray(l?.rows)||!m||typeof m.authorized!=='number')throw Error('Resposta da captação indisponível.');setMetrics(m);setRows(l.rows);setOffset(n)}
 const blocked=busy||c.busy||c.dirty||c.attention||c.suspended||c.remotePending||c.checkFailed
 const act=(action,row)=>run(async()=>{
  if(action==='revoke'&&!window.confirm('Revogar a autorização comercial desta campanha?'))return
  const r=await c.leadAdmin(action,{id:row.id})
  if(action==='import')setNotice(r?.status==='imported'?'Importação registrada. Confira a oportunidade no CRM.':r?.status==='review'?'Telefone existente: revise sem duplicar.':'Situação: '+(labels[r?.status]||r?.status||'não confirmada'))
  else setNotice(r?.crmPropagation==='pending'?'Revogação registrada na fila; propagação pendente. Não contate.':'Revogação registrada.')
  await load(offset)
 })
 const fmt=n=>n==null?'Não medido':Number(n).toLocaleString('pt-BR')
 return <section className="panel spaced"><header className="panel-head"><div><h2>Captação · Do Zero ao CNPJ</h2><small>Campanha do e-book · autorização comercial e fila</small></div><button className="btn small" disabled={busy||c.suspended} aria-expanded={open} onClick={()=>{if(open){setOpen(false);setRows([]);setMetrics(null)}else{setOpen(true);run(()=>load(0))}}}>{open?'Ocultar':'Ver captação'}</button></header>
 {open&&<div className="panel-body list-stack"><div className="actions"><button className="btn small" disabled={busy||c.suspended} onClick={()=>run(()=>load(offset))}>Atualizar</button>{blocked&&<small>Sincronize alterações antes de importar ou revogar.</small>}</div>
 {error&&<p role="alert" className="notice warning">{error}</p>}{notice&&<p role="status">{notice}</p>}
 {metrics&&<div className="production-grid">{[['Autorizados ativos','authorized'],['Pendentes','pending'],['Revisão','review'],['Educativos','educational'],['Importados acumulados','imported'],['Revogados','revoked'],['Oportunidades ganhas','wonOpportunities'],['Visitas','visits'],['Downloads','downloads']].map(([l,k])=><div key={k}><span>{l}</span><b>{fmt(metrics[k])}</b></div>)}</div>}
 {metrics&&!rows.length&&<p className="empty">Nenhum cadastro nesta página.</p>}
 {rows.map(r=><article key={r.id} className="contact-card"><b>{r.name}</b><p>{r.phone} · {labels[r.interest]||r.interest}</p><small>{labels[r.status]||r.status}{r.revoked_at?' · NÃO CONTATAR por esta campanha':''}</small><div className="actions spaced">{r.status==='pending'&&<button className="btn small" disabled={blocked} onClick={()=>act('import',r)}>Importar</button>}{r.opportunity_id&&<button className="btn small" disabled={blocked} onClick={()=>openOpportunity(r.opportunity_id)}>Abrir oportunidade</button>}{(r.status!=='revoked'||r.opportunity_id)&&<button className="btn small" disabled={blocked} onClick={()=>act('revoke',r)}>{r.status==='revoked'?'Rever propagação':'Revogar autorização'}</button>}</div></article>)}
 <div className="actions"><button className="btn small" disabled={busy||offset===0} onClick={()=>run(()=>load(Math.max(0,offset-50)))}>Anterior</button><button className="btn small" disabled={busy||rows.length<50} onClick={()=>run(()=>load(offset+50))}>Próxima</button></div>
 </div>}</section>
}
