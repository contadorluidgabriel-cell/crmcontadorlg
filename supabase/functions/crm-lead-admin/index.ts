import { createClient } from 'npm:@supabase/supabase-js@2.120.0'
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
async function readBody(req:Request){
 if(!req.body)throw new Error('body')
 const reader=req.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});let bytes=0,text=''
 try{while(true){const r=await reader.read();if(r.done)break;bytes+=r.value.byteLength;if(bytes>4096){await reader.cancel();throw new Error('size')}text+=decoder.decode(r.value,{stream:true})}return JSON.parse(text+decoder.decode())}finally{reader.releaseLock()}
}
Deno.serve(async req=>{
 const headers:Record<string,string>={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Vary':'Origin'}
 const reply=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers})
 const origin=Deno.env.get('LEAD_CRM_ORIGIN')||''
 if(!origin.startsWith('https://')||req.headers.get('origin')!==origin)return reply(403,{code:'ORIGIN_NOT_CONFIGURED'})
 try{if(new URL(origin).origin!==origin)return reply(503,{code:'DISABLED'})}catch{return reply(503,{code:'DISABLED'})}
 headers['Access-Control-Allow-Origin']=origin
 headers['Access-Control-Allow-Methods']='POST, OPTIONS'
 headers['Access-Control-Allow-Headers']='authorization, apikey, content-type, x-client-info, x-supabase-api-version'
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers})
 if(req.method!=='POST')return reply(405,{code:'METHOD'})
 const token=(req.headers.get('authorization')||'').match(/^Bearer\s+([^\s]+)$/i)?.[1]
 if(!token)return reply(401,{code:'UNAUTHENTICATED'})
 const url=Deno.env.get('SUPABASE_URL'),key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
 if(!url||!key)return reply(503,{code:'UNAVAILABLE'})
 try{
 const client=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}})
 const {data:auth,error:authError}=await client.auth.getUser(token)
 if(authError||!auth.user||auth.user.is_anonymous||auth.user.app_metadata?.portal_only===true)return reply(401,{code:'UNAUTHENTICATED'})
 if(!req.headers.get('content-type')?.toLowerCase().startsWith('application/json'))return reply(415,{code:'CONTENT_TYPE'})
 let input
 try{input=await readBody(req)}catch{return reply(400,{code:'INVALID_BODY'})}
 if(!input||typeof input!=='object'||Array.isArray(input)||typeof input.workspaceId!=='string'||!uuid.test(input.workspaceId)||!['metrics','list','import','revoke','check'].includes(input.action)||Object.keys(input).some(k=>!['workspaceId','action','id','expectedRevision','offset'].includes(k)))return reply(422,{code:'INVALID_INPUT'})
 const {data:member,error:memberError}=await client.from('crm_members').select('workspace_id').eq('workspace_id',input.workspaceId).eq('user_id',auth.user.id).eq('active',true).eq('role','admin').maybeSingle()
 if(memberError)return reply(503,{code:'UNAVAILABLE'})
 if(!member)return reply(403,{code:'FORBIDDEN'})
 const workspace=member.workspace_id,actor=auth.user.id
 if(input.action==='list'){
  const offset=input.offset??0
  if(!Number.isSafeInteger(offset)||offset<0||offset>100000)return reply(422,{code:'INVALID_OFFSET'})
  const {data,error}=await client.from('crm_lead_intake').select('id,name,phone,interest,status,consent_at,revoked_at,imported_at,opportunity_id').eq('workspace_id',workspace).eq('campaign','do-zero-ao-cnpj').order('consent_at',{ascending:false}).order('id').range(offset,offset+49)
  if(error)return reply(503,{code:'UNAVAILABLE'})
  return reply(200,{rows:data})
 }
 if(input.action==='check'){
  if(typeof input.id!=='string'||!uuid.test(input.id))return reply(422,{code:'INVALID_ID'})
  const {data,error}=await client.from('crm_lead_intake').select('status,revoked_at').eq('workspace_id',workspace).eq('campaign','do-zero-ao-cnpj').eq('id',input.id).maybeSingle()
  if(error)return reply(503,{code:'UNAVAILABLE'})
  return reply(200,{allowed:data?.status==='imported'&&data.revoked_at===null})
 }
 const args:Record<string,unknown>={p_workspace:workspace,p_actor:actor}
 let fn='crm_lead_metrics'
 if(input.action!=='metrics'){
  if(typeof input.id!=='string'||!uuid.test(input.id))return reply(422,{code:'INVALID_ID'})
  args.p_id=input.id
  if(input.action==='import'){
   if(!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<0)return reply(422,{code:'INVALID_REVISION'})
   args.p_expected_revision=input.expectedRevision;fn='crm_lead_import'
  }else fn='crm_lead_capture_revoke'
 }
 const {data,error}=await client.rpc(fn,args)
 if(error)return reply(error.code==='42501'?403:503,{code:error.code==='42501'?'FORBIDDEN':'UNAVAILABLE'})
 return reply(data?.status==='conflict'?409:200,data)
 }catch{return reply(503,{code:'UNAVAILABLE'})}
})
