import React,{useState,useEffect,useRef,useCallback} from 'react'
import App from '../App.jsx'
import {authClient} from './client.js'
import {readCloud,saveCloud} from '../lib/cloudSync.js'
const download=state=>{const blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='crm-rascunho-nuvem.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
export default function CloudSyncPreview({membership,suspended=false,onExit}){
 const wid=membership.workspace_id
 const [loaded,setLoaded]=useState(null),[draft,setDraft]=useState(null),[status,setStatus]=useState('loading'),[error,setError]=useState(''),[busy,setBusy]=useState(false),[epoch,setEpoch]=useState(0)
 const base=useRef(null),pending=useRef(null),lock=useRef(false),mounted=useRef(true)
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[])
 const dirty=Boolean(draft&&base.current&&draft.revision!==base.current.localRevision)
 const onChange=useCallback(state=>{pending.current=state;setDraft(state)},[])
 const refresh=async()=>{
  if(lock.current||suspended)return
  if(pending.current&&base.current&&pending.current.revision!==base.current.localRevision&&!window.confirm('Descartar alterações ainda não sincronizadas? Exporte uma cópia antes de continuar.'))return
  lock.current=true;setBusy(true);setError('')
  try{const result=await readCloud(authClient,wid);if(!mounted.current)return;setLoaded(result);setStatus(result.status);if(result.status==='ready'){base.current={revision:result.revision,localRevision:result.state.revision};pending.current=result.state;setDraft(result.state);setEpoch(x=>x+1)}else{base.current=null;pending.current=null;setDraft(null)}}
  catch(e){if(mounted.current){setError(e.message);setStatus(e.code==='forbidden'?'forbidden':'error')}}
  finally{lock.current=false;if(mounted.current)setBusy(false)}
 }
 useEffect(()=>{refresh()},[wid])
 useEffect(()=>{const prevent=e=>{if(pending.current&&base.current&&pending.current.revision!==base.current.localRevision){e.preventDefault();e.returnValue=''}};window.addEventListener('beforeunload',prevent);return()=>window.removeEventListener('beforeunload',prevent)},[])
 const save=async()=>{
  if(lock.current||suspended||membership.role==='viewer'||!pending.current||!base.current||status==='conflict'||status==='uncertain'||!dirty)return
  lock.current=true;setBusy(true);setError('')
  const sent=pending.current,expected=base.current.revision
  try{const result=await saveCloud(authClient,wid,expected,sent);if(!mounted.current)return;if(result.status==='conflict'){setStatus('conflict');setError('Outro dispositivo gravou a revisão '+result.revision+'. Seu rascunho foi preservado nesta tela. Exporte antes de recarregar.');return}base.current={revision:result.revision,localRevision:sent.revision};setDraft(pending.current);setStatus('ready');setLoaded(v=>({...v,revision:result.revision}))}
  catch(e){if(mounted.current){setStatus(e.code==='unavailable'?'uncertain':e.code==='forbidden'?'forbidden':'error');setError(e.message)}}
  finally{lock.current=false;if(mounted.current)setBusy(false)}
 }
 if(status==='forbidden'||!loaded||loaded.status!=='ready')return <main className="auth-preview"><section className="auth-card"><h1>Sincronização em nuvem</h1><p>{status==='disabled'?'Aguardando migração segura. Nenhum dado local foi enviado.':status==='empty'?'Nenhuma base comercial inicializada. A importação será feita na próxima etapa.':error||'Verificando a base comercial...'}</p><button className="btn" onClick={refresh} disabled={busy}>Consultar novamente</button><button className="btn" onClick={onExit}>Voltar</button></section></main>
 const readonly=membership.role==='viewer'
 return <><div className="cloud-sync-bar" role="region" aria-label="Sincronização em nuvem"><b>Prévia em nuvem · revisão {loaded.revision}</b><span role="status">{busy?'Sincronizando...':status==='conflict'?'Conflito de revisão':status==='uncertain'?'Gravação não confirmada':dirty?'Alterações não sincronizadas':'Dados sincronizados'}</span>{error&&<span role="alert">{error}</span>}{!readonly&&<button className="btn primary small" disabled={busy||!dirty||status==='conflict'||status==='uncertain'} onClick={save}>Gravar na nuvem</button>}<button className="btn small" onClick={refresh} disabled={busy}>Recarregar da nuvem</button>{draft&&<button className="btn small" onClick={()=>download(draft)}>Exportar rascunho</button>}<button className="btn small" disabled={busy} onClick={()=>{if(!dirty||window.confirm('Sair com alterações não sincronizadas? Exporte uma cópia antes de sair.'))onExit()}}>Voltar</button></div>{readonly?<main className="auth-preview"><section className="auth-card"><h1>Modo consulta</h1><p>Esta prévia não habilita edição para perfis de consulta.</p></section></main>:<div inert={suspended||busy||status==='conflict'||status==='uncertain'}><App key={epoch} cloud={{initialState:loaded.state,onChange}}/></div>}</>
}
