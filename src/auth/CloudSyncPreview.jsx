import React,{useState,useEffect,useRef,useCallback} from 'react'
import App from '../App.jsx'
import {authClient} from './client.js'
import {readCloud,readCloudRevision,saveCloud} from '../lib/cloudSync.js'
import {draftPrefix,readDrafts,equivalentState,downloadBackup,countRecords} from '../lib/migration.js'
import MigrationPanel from './MigrationPanel.jsx'
import {CloudControlsContext,CloudDataPanel,CloudStatus,CloudWarnings} from './CloudControls.jsx'
export default function CloudSyncPreview({membership,userId,suspended=false,onExit,onLogout}){
 const wid=membership.workspace_id,readonly=membership.role==='viewer'
 const prefix=draftPrefix(userId,wid),key=useRef(prefix+crypto.randomUUID()).current
 const [loaded,setLoaded]=useState(null),[draft,setDraft]=useState(null),[status,setStatus]=useState('loading'),[error,setError]=useState(''),[busy,setBusy]=useState(false),[epoch,setEpoch]=useState(0),[auto,setAuto]=useState(true),[savedDrafts,setSavedDrafts]=useState([]),[backups,setBackups]=useState(null),[storageError,setStorageError]=useState(''),[initialOverride,setInitialOverride]=useState(null),[view,setView]=useState('central'),[incoming,setIncoming]=useState(null),[remotePending,setRemotePending]=useState(false),[checkFailed,setCheckFailed]=useState(false)
 const base=useRef(null),pending=useRef(null),lock=useRef(false),mounted=useRef(true),recoveredKey=useRef(null),backgroundCheck=useRef(false),live=useRef({})
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[])
 const dirty=Boolean(draft&&base.current&&draft.revision!==base.current.localRevision)
 live.current={suspended,view,status,dirty,busy}
 const updateDraftList=()=>{try{setSavedDrafts(readDrafts(localStorage,prefix).filter(d=>d.key!==key))}catch{setStorageError('Armazenamento local indisponível. Exporte o rascunho antes de fechar.')}}
 const removeDraft=k=>{try{localStorage.removeItem(k)}catch{setStorageError('Não foi possível limpar a cópia local.')}}
 const persist=(state)=>{try{localStorage.setItem(key,JSON.stringify({expectedRevision:base.current.revision,state,savedAt:new Date().toISOString()}));setStorageError('')}catch{setStorageError('Não foi possível proteger o rascunho no navegador. Exporte uma cópia antes de fechar.')}}
 const onChange=useCallback(state=>{pending.current=state;setDraft(state);if(base.current&&state.revision!==base.current.localRevision&&!readonly)persist(state)},[readonly,key])
 const applyReady=result=>{
  base.current={revision:result.revision,localRevision:result.state.revision};pending.current=result.state;setDraft(result.state);setLoaded(result);setInitialOverride(null);setIncoming(null);setRemotePending(false);setCheckFailed(false);setStatus('ready');setEpoch(x=>x+1);updateDraftList()
 }
 const refresh=async({prompt=true}={})=>{
  if(lock.current||suspended)return
  if(prompt&&document.querySelector('[data-unsaved="true"]')&&!window.confirm('Há um formulário não salvo. Descartar sua edição para consultar a nuvem?'))return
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
 useEffect(()=>{
  let disposed=false
  const safe=()=>{const x=live.current;return !x.suspended&&!x.dirty&&!x.busy&&x.status==='ready'&&!lock.current&&x.view!=='configuracoes'&&!document.querySelector('[role="dialog"],.drawer.show')&&!['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName)}
  const check=async()=>{
   const x=live.current
   if(disposed||backgroundCheck.current||x.suspended||x.status!=='ready'||x.busy||x.dirty||lock.current||!base.current||document.visibilityState==='hidden')return
   backgroundCheck.current=true
   const expected=base.current.revision,original=pending.current
   try{
    const revision=await readCloudRevision(authClient,wid)
    if(disposed||!mounted.current||live.current.suspended||!base.current||base.current.revision!==expected)return
    if(revision===null){setCheckFailed(true);return}
    setCheckFailed(false)
    if(revision<=expected){setRemotePending(false);return}
    setRemotePending(true)
    if(!safe()||pending.current!==original)return
    const result=await readCloud(authClient,wid)
    if(disposed||!mounted.current||!safe()||pending.current!==original||base.current?.revision!==expected||result.status!=='ready'||result.revision<=expected)return
    base.current={revision:result.revision,localRevision:result.state.revision}
    pending.current=result.state;setDraft(result.state);setLoaded(result);setInitialOverride(null);setIncoming(result);setRemotePending(false);setCheckFailed(false)
   }catch{if(!disposed&&mounted.current&&!live.current.suspended)setCheckFailed(true)}
   finally{backgroundCheck.current=false}
  }
  const timer=setInterval(check,20000)
  const focus=()=>{if(document.visibilityState==='visible')check()}
  window.addEventListener('focus',focus);window.addEventListener('online',focus);document.addEventListener('visibilitychange',focus)
  return()=>{disposed=true;clearInterval(timer);window.removeEventListener('focus',focus);window.removeEventListener('online',focus);document.removeEventListener('visibilitychange',focus)}
 },[wid])

 useEffect(()=>{const prevent=e=>{if(pending.current&&base.current&&pending.current.revision!==base.current.localRevision){e.preventDefault();e.returnValue=''}};window.addEventListener('beforeunload',prevent);return()=>window.removeEventListener('beforeunload',prevent)},[])
 const save=async()=>{
  if(lock.current||suspended||readonly||!pending.current||!base.current||status!=='ready'||!dirty)return
  lock.current=true;setBusy(true);setError('')
  const sent=pending.current,expected=base.current.revision
  try{const result=await saveCloud(authClient,wid,expected,sent);if(!mounted.current)return
   if(result.status==='conflict'){setStatus('conflict');setError('Outro dispositivo gravou a revisão '+result.revision+'. Seu rascunho está preservado. Exporte ou consulte a nuvem.');return}
   base.current={revision:result.revision,localRevision:sent.revision};setDraft(pending.current);setStatus('ready');setRemotePending(false);setCheckFailed(false);setLoaded(v=>({...v,revision:result.revision,state:result.state}))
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
  recoveredKey.current=row.key;setIncoming(null);persist(state);pending.current=state;setDraft(state);setInitialOverride(state);setEpoch(x=>x+1)
 }
 const verifyUncertain=async()=>{
  if(lock.current||suspended||status!=='uncertain'||!base.current||!pending.current)return
  lock.current=true;setBusy(true)
  try{const result=await readCloud(authClient,wid);if(!mounted.current||result.status!=='ready')return
   if(equivalentState(pending.current,result.state)){removeDraft(key);if(recoveredKey.current)removeDraft(recoveredKey.current);recoveredKey.current=null;setError('');applyReady(result)}
   else if(result.revision===base.current.revision){setError('');setStatus('ready');setAuto(false)}
   else{setStatus('conflict');setError('A nuvem contém outra revisão. Exporte seu rascunho antes de recarregar.')}
  }catch(e){if(mounted.current)setError(e.message)}finally{lock.current=false;if(mounted.current)setBusy(false)}
 }
 // Administrative lead actions share the cloud lock and preserve unsaved drafts.
 const leadAdmin=async(action,params={})=>{
  if(membership.role!=='admin'||suspended)throw Error('Acesso não autorizado.')
  const mutation=['import','revoke'].includes(action)
  if(mutation&&(lock.current||busy||dirty||status!=='ready'||remotePending||checkFailed||document.querySelector('[data-unsaved="true"]')))throw Error('Sincronize as alterações antes de continuar.')
  if(mutation){lock.current=true;setBusy(true)}
  try{
   const {data,error}=await authClient.functions.invoke('crm-lead-admin',{body:{...params,action,workspaceId:wid,...(action==='import'?{expectedRevision:base.current.revision}:{})}})
   if(error)throw Error('Não foi possível confirmar a operação. Recarregue a fila e confira a situação antes de tentar novamente.')
   if(mutation&&['imported','handled'].includes(data?.status)){
    const result=await readCloud(authClient,wid)
    if(result.status!=='ready')throw Error('Operação registrada; recarregue a nuvem antes de continuar.')
    if(mounted.current)applyReady(result)
   }
   return data
  }catch(e){if(mutation&&mounted.current){setStatus('uncertain');setError(e.message)}throw e}
  finally{if(mutation){lock.current=false;if(mounted.current)setBusy(false)}}
 }
 const listBackups=async()=>{if(membership.role!=='admin'||suspended)return;try{const {data,error}=await authClient.from('crm_revision_backups').select('revision,saved_at').eq('workspace_id',wid).order('revision',{ascending:false});if(error)throw error;setBackups(data||[])}catch{setError('Não foi possível consultar as cópias de revisão.')}}
 const exportRevision=async revision=>{if(membership.role!=='admin'||suspended)return;try{const {data,error}=await authClient.from('crm_revision_backups').select('payload').eq('workspace_id',wid).eq('revision',revision).maybeSingle();if(error||!data)throw Error();downloadBackup(data.payload,'crm-backup-revisao-'+revision+'.json')}catch{setError('Não foi possível exportar esta revisão.')}}
 if(status==='empty'&&loaded?.status==='empty')return <MigrationPanel membership={membership} suspended={suspended} onReady={applyReady} onExit={onExit}/>
 if(status==='forbidden'||!loaded||loaded.status!=='ready')return <main className="auth-preview"><section className="auth-card"><h1>Sincronização em nuvem</h1><p>{status==='disabled'?'Aguardando migração segura. Nenhum dado local foi enviado.':error||'Verificando a base comercial...'}</p><button className="btn" onClick={()=>refresh({prompt:false})} disabled={busy}>Consultar novamente</button><button className="btn" onClick={onExit}>Voltar</button></section></main>
 const appLocked=suspended||busy||status==='conflict'||status==='uncertain'||status==='forbidden'||status==='error'
 const attention=['conflict','uncertain','error'].includes(status)
 const label=busy?'Sincronizando...':status==='conflict'?'Conflito de revisão':status==='uncertain'?'Gravação não confirmada':status==='error'?'Gravação recusada':dirty?'Alterações não sincronizadas':remotePending?'Atualização disponível':checkFailed?'Nuvem indisponível':'Dados sincronizados'
 const tone=attention?'danger':busy||dirty||remotePending||checkFailed?'pending':'synced'
 const controls={leadAdmin,label,tone,attention,locked:appLocked,readonly,admin:membership.role==='admin',suspended,busy,auto,setAuto,dirty,error,storageError,remotePending,checkFailed,canVerify:status==='uncertain'&&!busy&&!suspended,verifyUncertain,revision:loaded.revision,backupState:loaded.state,draft,savedDrafts,backups,save,refresh:()=>refresh(),listBackups,closeBackups:()=>setBackups(null),exportRevision,recover,
 canSave:!busy&&!readonly&&!suspended&&dirty&&status==='ready',
 canRecover:row=>!dirty&&!busy&&!readonly&&!suspended&&row.expectedRevision===base.current?.revision&&status==='ready',
 exportBackup:()=>downloadBackup(loaded.state,'crm-backup-nuvem.json'),
 exportDraft:()=>downloadBackup(draft,'crm-rascunho-nuvem.json'),
 exportRecovered:row=>downloadBackup(row.state,'crm-rascunho-recuperado.json'),
 deleteDraft:row=>{if(window.confirm('Excluir esta cópia local de rascunho?')){removeDraft(row.key);updateDraftList()}},
 logout:()=>{if(lock.current||suspended)return;if(document.querySelector('[data-unsaved="true"]')&&!window.confirm('Sair e descartar alterações ainda não salvas no formulário?'))return;if(!dirty||window.confirm('Sair com alterações não sincronizadas? Exporte uma cópia antes de sair.'))onLogout()}
 }
 return <CloudControlsContext.Provider value={controls}>{readonly?<main className="auth-preview"><section className="auth-card"><h1>Modo consulta</h1><CloudStatus controls={controls} onOpen={()=>document.getElementById('viewer-cloud-settings')?.scrollIntoView()}/><CloudWarnings controls={controls} onOpen={()=>document.getElementById('viewer-cloud-settings')?.scrollIntoView()}/>{Object.entries(countRecords(loaded.state)).map(([k,v])=><div key={k}>{k}: {v}</div>)}<p>Sem permissão de edição.</p><div id="viewer-cloud-settings"><CloudDataPanel controls={controls}/></div></section></main>:<App key={epoch} cloud={{initialState:initialOverride||loaded.state,onChange,incoming}} view={view} onViewChange={setView}/>}</CloudControlsContext.Provider>
}
