import {createClient} from '@supabase/supabase-js'
const url=import.meta.env.VITE_SUPABASE_URL,key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
export const authClient=url&&key?createClient(url,key,{auth:{storageKey:'crm-auth-v271',persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}}):null
// Read permission only; never consult editable JWT user_metadata or MED memberships.
export async function authorize(client,expectedId){
 const {data,error}=await client.auth.getUser()
 if(error||!data?.user||data.user.id!==expectedId||data.user.is_anonymous)return {status:'denied'}
 const {data:rows,error:memberError}=await client.from('crm_members').select('workspace_id,role,crm_workspaces(name)').eq('user_id',expectedId).eq('active',true)
 if(memberError)throw new Error('Não foi possível verificar a autorização comercial.')
 const memberships=(rows||[]).filter(x=>['admin','editor','viewer'].includes(x.role)&&x.crm_workspaces?.name)
 return memberships.length?{status:'allowed',email:data.user.email||'',memberships}:{status:'denied'}
}
