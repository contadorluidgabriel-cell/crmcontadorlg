import React,{useEffect,useState,useRef} from 'react'
import {authClient,authorize} from './client.js'
import './auth.css'
import CloudSyncPreview from './CloudSyncPreview.jsx'
export default function AuthPreview(){
 const [session,setSession]=useState(undefined),[access,setAccess]=useState({status:'checking'}),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[retry,setRetry]=useState(0)
 const generation=useRef(0),autoOpened=useRef(null)
 const [selectedWorkspace,setSelectedWorkspace]=useState(null)
 useEffect(()=>{
  if(!authClient)return
  const {data:{subscription}}=authClient.auth.onAuthStateChange((_event,s)=>{generation.current++;if(!s)autoOpened.current=null;setAccess({status:'checking'});setSession(s?{...s}:null);setSelectedWorkspace(prev=>prev&&prev.userId===s?.user?.id?prev:null)})
  return ()=>{generation.current++;subscription.unsubscribe()}
 },[])
 useEffect(()=>{
  if(!authClient||!session)return
  const check=async()=>{const g=++generation.current;setAccess({status:'checking'});try{const result=await authorize(authClient,session.user.id);if(g===generation.current)setAccess(result)}catch{if(g===generation.current)setAccess({status:'error'})}}
  check()
  const timer=setInterval(check,60000)
  const focus=()=>{if(document.visibilityState==='visible')check()}
  document.addEventListener('visibilitychange',focus)
  return ()=>{generation.current++;clearInterval(timer);document.removeEventListener('visibilitychange',focus)}
 },[session,retry])
 useEffect(()=>{
  if(import.meta.env.VITE_CRM_SYNC_PREVIEW!=='true'||access.status!=='allowed'||!session||access.memberships.length!==1||autoOpened.current===session.user.id)return
  autoOpened.current=session.user.id
  setSelectedWorkspace({userId:session.user.id,membership:access.memberships[0]})
 },[access,session])
 const sameUser=selectedWorkspace?.userId===session?.user?.id&&Boolean(selectedWorkspace)
 const membership=import.meta.env.VITE_CRM_SYNC_PREVIEW==='true'&&sameUser?(access.status==='allowed'?access.memberships.find(m=>m.workspace_id===selectedWorkspace.membership.workspace_id):['checking','error'].includes(access.status)?selectedWorkspace.membership:null):null
 const cloudVisible=Boolean(membership&&access.status==='allowed')
 const signIn=async e=>{
  e.preventDefault();if(busy||!authClient)return
  setBusy(true);setError('')
  try{const {error}=await authClient.auth.signInWithPassword({email:email.trim(),password});if(error)setError('Não foi possível entrar. Verifique e-mail e senha ou tente novamente.')}
  catch{setError('Não foi possível conectar. Tente novamente.')}
  finally{setPassword('');setBusy(false)}
 }
 const signOut=async()=>{
  if(busy)return
  generation.current++;setAccess({status:'checking'});setBusy(true);setError('')
  try{const {error}=await authClient.auth.signOut({scope:'local'});if(error)throw error;setSession(null)}
  catch{setAccess({status:'error'});setError('Não foi possível encerrar a sessão. Tente sair novamente.')}
  finally{setBusy(false)}
 }
 return <>{membership&&<div key={session.user.id+'-'+membership.workspace_id} hidden={!cloudVisible} inert={!cloudVisible}><CloudSyncPreview membership={membership} userId={session.user.id} suspended={!cloudVisible} onExit={()=>setSelectedWorkspace(null)} onLogout={signOut}/></div>}{!cloudVisible&&<main className="auth-preview"><section className="auth-card"><div className="auth-brand" aria-label="Meu CRM Digital">MEU CRM <span>DIGITAL</span></div><p className="auth-kicker">GESTÃO COMERCIAL · V2.8.4</p>
 {!authClient?<><h1>Configuração indisponível</h1><p>O ambiente de autenticação não está configurado.</p></>:session===undefined?<><h1>Verificando sessão</h1><p role="status">Aguarde a validação de acesso.</p></>:!session?<><h1>Entrar no CRM</h1><p>Utilize o e-mail e a senha da sua conta do MED.</p><form onSubmit={signIn}><label>E-mail<input type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)}/></label><label>Senha<input type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)}/></label>{error&&<p role="alert" className="auth-error">{error}</p>}<button className="btn primary" type="submit" disabled={busy}>{busy?'Entrando...':'Entrar'}</button></form></>:<>{access.status==='checking'?<><h1>Verificando autorização</h1><p role="status">Validando seu vínculo comercial.</p></>:access.status==='allowed'?<><h1>Acesso autorizado</h1><p>{access.email}</p><div className="auth-members">{access.memberships.map(m=><div key={m.workspace_id}><b>{m.crm_workspaces.name}</b><small>{({admin:'Administrador',editor:'Editor',viewer:'Consulta'})[m.role]}</small>{import.meta.env.VITE_CRM_SYNC_PREVIEW==='true'&&<button className="btn small" onClick={()=>setSelectedWorkspace({userId:session.user.id,membership:m})}>Abrir CRM em nuvem</button>}</div>)}</div><p className="auth-notice">Selecione o escritório comercial que deseja acessar.</p></>:access.status==='denied'?<><h1>Acesso não autorizado</h1><p>Sua conta não possui vínculo ativo com o CRM.</p></>:<><h1>Autorização indisponível</h1><p>Não foi possível verificar o acesso. Nenhum dado foi liberado.</p><button className="btn" onClick={()=>setRetry(x=>x+1)} disabled={busy}>Tentar novamente</button></>}{error&&<p role="alert" className="auth-error">{error}</p>}<button className="btn" onClick={signOut} disabled={busy}>Sair desta sessão</button></>}
 <footer>Acesso protegido · CRM Comercial</footer></section></main>}</>
}
