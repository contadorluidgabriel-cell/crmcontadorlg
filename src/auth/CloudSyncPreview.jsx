import React,{useState,useEffect,useRef,useCallback} from 'react'
import App from '../App.jsx'
import {authClient} from './client.js'
import {readCloud,saveCloud} from '../lib/cloudSync.js'
import {draftPrefix,readDrafts,equivalentState,downloadBackup,countRecords} from '../lib/migration.js'
import MigrationPanel from './MigrationPanel.jsx'
export default function CloudSyncPreview({membership,userId,suspended=false,onExit}){
 const wid=membership.workspace_id,readonly=membership.role==='viewer'
 const prefix=draftPrefix(userId,wid),key=useRef(prefix+crypto.randomUUID()).current
 const [loaded,setLoaded]=useState(null),[draft,setDraft]=useState(null),[status,setStatus]=useState('loading'),[error,setError]=useState(''),[busy,setBusy]=useState(false),[epoch,setEpoch]=useState(0),[auto,setAuto]=useState(true),[savedDrafts,setSavedDrafts]=useState([]),[backups,setBackups]=useState(null),[storageError,setStorageError]=useState(''),[initialOverride,setInitialOverride]=useState(null)
 const base=useRef(null),pending=useRef(null),lock=useRef(false),mounted=useRef(true),recoveredKey=useRef(null)
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[])
 const dirty=Boolean(draft&&base.current&&draft.revision!==base.current.localRevision)
 const updateDraftList=()=>{try{setSavedDrafts(readDrafts(localStorage,prefix).filter(d=>d.key!==key))}catch{setStorageError('Armazenamento local indisponível. Exporte o rascunho antes de fechar.')}}
 const removeDraft=k=>{try{localStorage.removeItem(k)}catch{setStorageError('Não foi possível limpar a cópia local.')}}
 const persist=(state)=>{try{localStorage.setItem(key,JSON.stringify({expectedRevision:base.current.revision,state,savedAt:new Date().toISOString()}));setStorageError('')}catch{setStorageError('Não foi possível proteger o rascunho no navegador. Exporte uma cópia antes de fechar.')}}
 const onChange=useCallback(state=>{pending.current=state;setDraft(state);if(base.current&&state.revision!==base.current.localRevision&&!readonly)persist(state)},[readonly,key])
 const applyReady=result=>{
  base.current={revision:result.revision,localRevision:result.state.revision};pending.current=result.state;setDraft(result.state);setLoaded(result);setInitialOverride(null);setStatus('ready');setEpoch(x=>x+1);updateDraftList()
 }
 const refresh=async({prompt=true}={})=>{
  if(lock.current||suspended)return
  const old=pending.current,wasDirty=old&&base.current&&old.revision!==base.current.localRevision
  if(wasDirty&&prompt&&!window.confirm('Consultar a revisão mais recente? Seu rascunho será preservado separadamente; exporte uma cópia se necessário.'))return
  lock.current=true;setBusy(true);setError('')
  try{const result=await readCloud(authClient,wid);if(!mounted.current)return
   if(result.status==='ready'){
    if(wasDirty&&equivalentState(old,result.state)){removeDraft(key);if(recoveredKey.current)removeDraft(recoveredKey.current);recoveredKey.current=null}
    else if(wasDirty){const archive=prefix+crypto.randomUUID();try{localStorage.setItem(archive,JSON.stringify({state:old,expectedRevision:base.current.revision,savedAt:new Date().toISOString()}));removeDraft(key)}catch{setStatus('uncertain');setError('Não foi possível preservar o rascunho. Exporte antes de recarregar.');return}}
    applyReady(result)
   }else{if(wasDirty){setStatus('uncertain');setError('Base indisponível. Seu rascunho permanece nesta tela.');return}base.current=null;pending.current=null;setDraft(null);setLoaded(result);setStatus(result.status)}
  }catch(e){if(mounted.current){setError(e.message);setStatus(e.code==='forbidden'?'forbidden':'error')}}
  finally{lock.current=false;if(mounted.current)setBusy(false)}
 }
 useEffect(()=>{refresh({prompt:false})},[wid])
 useEffect(()=>{const prevent=e=>{if(pending.current&&base.current&&pending.current.revision!==base.current.localRevision){e.preventDefault();e.returnValue=''}};window.addEventListener('beforeunload',prevent);return()=>window.removeEventListener('beforeunload',prevent)},[])
 const save=async()=>{
  if(lock.current||suspended||readonly||!pending.current||!base.current||status!=='ready'||!dirty)return
  lock.current=true;setBusy(true);setError('')
  const sent=pending.current,expected=base.current.revision
  try{const result=await saveCloud(authClient,wid,expected,sent);if(!mounted.current)return
   if(result.status==='conflict'){setStatus('conflict');setError('Outro dispositivo gravou a revisão '+result.revision+'. Seu rascunho está preservado. Exporte ou consulte a nuvem.');return}
   base.current={revision:result.revision,localRevision:sent.revision};setDraft(pending.current);setStatus('ready');setLoaded(v=>({...v,revision:result.revision,state:result.state}))
   if(pending.current.revision===sent.revision){setInitialOverride(null);removeDraft(key);if(recoveredKey.current)removeDraft(recoveredKey.current);recoveredKey.current=null;setStorageError('')}
   else persist(pending.current)
   updateDraftList()
  }catch(e){if(mounted.current){setStatus(e.code==='unavailable'?'uncertain':e.code==='forbidden'?'forbidden':'error');setError(e.message)}}
  finally{lock.current=false;if(mounted.current)setBusy(false)}
 }
 useEffect(()=>{if(!auto||!dirty||busy||readonly||suspended||status!=='ready')return;const timer=setTimeout(save,1600);return()=>clearTimeout(timer)},[auto,draft,busy,readonly,suspended,status,dirty])
 const recover=row=>{
  if(readonly||suspended||busy||dirty||status!=='ready'||!base.current||row.expectedRevision!==base.current.revision)return
  const state={...row.state,revision:base.current.localRevision+1}
  recoveredKey.current=row.key;persist(state);pending.current=state;setDraft(state);setInitialOverride(state);setEpoch(x=>x+1)
 }
 const listBackups=async()=>{if(membership.role!=='admin'||suspended)return;try{const {data,error}=await authClient.from('crm_revision_backups').select('revision,saved_at').eq('workspace_id',wid).order('revision',{ascending:false});if(error)throw error;setBackups(data||[])}catch{setError('Não foi possível consultar as cópias de revisão.')}}
 const exportRevision=async revision=>{if(membership.role!=='admin'||suspended)return;try{const {data,error}=await authClient.from('crm_revision_backups').select('payload').eq('workspace_id',wid).eq('revision',revision).maybeSingle();if(error||!data)throw Error();downloadBackup(data.payload,'crm-backup-revisao-'+revision+'.json')}catch{setError('Não foi possível exportar esta revisão.')}}
 if(status==='empty'&&loaded?.status==='empty')return <MigrationPanel membership={membership} suspended={suspended} onReady={applyReady} onExit={onExit}/>
 if(status==='forbidden'||!loaded||loaded.status!=='ready')return <main className="auth-preview"><section className="auth-card"><h1>Sincronização em nuvem</h1><p>{status==='disabled'?'Aguardando migração segura. Nenhum dado local foi enviado.':error||'Verificando a base comercial...'}</p><button className="btn" onClick={()=>refresh({prompt:false})} disabled={busy}>Consultar novamente</button><button className="btn" onClick={onExit}>Voltar</button></section></main>
 const appLocked=suspended||busy||status==='conflict'||status==='uncertain'||status==='forbidden'||status==='error'
 return <><div className="cloud-sync-bar" role="region" aria-label="Sincronização em nuvem"><b>CRM em nuvem · revisão {loaded.revision}</b><span role="status">{busy?'Sincronizando...':status==='conflict'?'Conflito de revisão':status==='uncertain'?'Gravação não confirmada':status==='error'?'Gravação recusada':dirty?'Alterações não sincronizadas':'Dados sincronizados'}</span>{error&&<span role="alert">{error}</span>}{storageError&&<span role="alert">{storageError}</span>}{!readonly&&<><label className="migration-check"><input type="checkbox" checked={auto} onChange={e=>setAuto(e.target.checked)}/>Gravação automática</label><button className="btn primary small" disabled={busy||!dirty||status!=='ready'||suspended} onClick={save}>Gravar na nuvem</button></>}<button className="btn small" onClick={()=>refresh()} disabled={busy||suspended}>Recarregar da nuvem</button>{draft&&<button className="btn small" onClick={()=>downloadBackup(draft,'crm-rascunho-nuvem.json')}>Exportar rascunho</button>}<button className="btn small" onClick={()=>downloadBackup(loaded.state,'crm-backup-nuvem.json')}>Exportar backup</button>{membership.role==='admin'&&<button className="btn small" onClick={listBackups}>Versões de backup</button>}<button className="btn small" disabled={busy} onClick={()=>{if(!dirty||window.confirm('Sair com alterações não sincronizadas? Exporte uma cópia antes de sair.'))onExit()}}>Voltar</button></div>
 {savedDrafts.length>0&&<section className="cloud-recovery"><b>Rascunhos recuperáveis neste navegador</b><p>Um rascunho de outra revisão não é aplicado automaticamente.</p>{savedDrafts.map(row=><div key={row.key} className="actions"><span>{new Date(row.savedAt).toLocaleString('pt-BR')} · revisão {row.expectedRevision}</span><button className="btn small" disabled={dirty||busy||readonly||row.expectedRevision!==base.current?.revision||status!=='ready'} onClick={()=>recover(row)}>Recuperar</button><button className="btn small" onClick={()=>downloadBackup(row.state,'crm-rascunho-recuperado.json')}>Exportar</button><button className="btn small danger" onClick={()=>{if(window.confirm('Excluir esta cópia local de rascunho?')){removeDraft(row.key);updateDraftList()}}}>Excluir cópia</button></div>)}</section>}
 {backups&&<section className="cloud-recovery"><div className="between"><b>Cópias automáticas no servidor</b><button className="btn small" onClick={()=>setBackups(null)}>Fechar</button></div><p>Primeira importação e dez revisões recentes. Exporte uma cópia externa periodicamente; estas versões ficam no mesmo banco.</p>{backups.map(b=><div className="actions" key={b.revision}><span>Revisão {b.revision} · {new Date(b.saved_at).toLocaleString('pt-BR')}</span><button className="btn small" onClick={()=>exportRevision(b.revision)}>Baixar JSON</button></div>)}</section>}
 {readonly?<main className="auth-preview"><section className="auth-card"><h1>Modo consulta</h1>{Object.entries(countRecords(loaded.state)).map(([k,v])=><div key={k}>{k}: {v}</div>)}<p>Sem permissão de edição.</p></section></main>:<div inert={appLocked}><App key={epoch} cloud={{initialState:initialOverride||loaded.state,onChange}}/></div>}</>
}
