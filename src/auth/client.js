import {createClient} from '@supabase/supabase-js'
const url=import.meta.env.VITE_SUPABASE_URL,key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
export const authClient=url&&key?createClient(url,key,{auth:{storageKey:'crm-auth-v271',persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}}):null
export const AUTH_CHECK_TIMEOUT_MS=4000
// Bound the entire authorization check, including SDK retries. Fail closed on network errors.
export async function authorize(client,expectedId,{timeoutMs=AUTH_CHECK_TIMEOUT_MS}={}){
 const controller=new AbortController()
 let timer
 const unavailable=()=>new Error('Não foi possível verificar a autorização comercial.')
 const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(unavailable())},timeoutMs)})
 const verify=async()=>{
  const {data,error}=await client.auth.getUser()
  if(controller.signal.aborted)throw unavailable()
  if(error){
   if(error.status===401||error.status===403)return {status:'denied'}
   throw unavailable()
  }
  if(!data?.user||data.user.id!==expectedId||data.user.is_anonymous)return {status:'denied'}
  const {data:rows,error:memberError}=await client.from('crm_members').select('workspace_id,role,crm_workspaces(name)').eq('user_id',expectedId).eq('active',true).abortSignal(controller.signal)
  if(memberError||controller.signal.aborted)throw unavailable()
  const memberships=(rows||[]).filter(x=>['admin','editor','viewer'].includes(x.role)&&x.crm_workspaces?.name)
  return memberships.length?{status:'allowed',email:data.user.email||'',memberships}:{status:'denied'}
 }
 try{return await Promise.race([verify(),deadline])}
 finally{clearTimeout(timer);controller.abort()}
}
