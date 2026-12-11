import { createClient } from 'npm:@supabase/supabase-js@2.120.0'
const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}
const reply=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers})
const interests=new Set(['abrir','ativo','regularizar','crescer','estudar'])
async function readBody(req:Request){
 if(!req.body)throw new Error('body')
 const reader=req.body.getReader();const decoder=new TextDecoder('utf-8',{fatal:true});let bytes=0,text=''
 try{while(true){const r=await reader.read();if(r.done)break;bytes+=r.value.byteLength;if(bytes>2048){await reader.cancel();throw new Error('size')}text+=decoder.decode(r.value,{stream:true})}return JSON.parse(text+decoder.decode())}finally{reader.releaseLock()}
}
Deno.serve(async req=>{
 // Homologacao fechada: sem CORS publico e sem dados reais.
 if(req.method!=='POST')return reply(405,{code:'METHOD'})
 const token=(req.headers.get('authorization')||'').match(/^Bearer\s+([^\s]+)$/i)?.[1]
 if(!token)return reply(401,{code:'UNAUTHENTICATED'})
 const url=Deno.env.get('SUPABASE_URL'),key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
 if(!url||!key)return reply(503,{code:'UNAVAILABLE'})
 try{
  const client=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}})
  const {data:auth,error:authError}=await client.auth.getUser(token)
  if(authError||!auth.user||auth.user.is_anonymous||auth.user.app_metadata?.portal_only===true)return reply(401,{code:'UNAUTHENTICATED'})
  const {data:members,error:memberError}=await client.from('crm_members').select('workspace_id').eq('user_id',auth.user.id).eq('active',true).eq('role','admin').limit(2)
  if(memberError)return reply(503,{code:'UNAVAILABLE'})
  if(members?.length!==1)return reply(403,{code:'FORBIDDEN'})
  const workspace=members[0].workspace_id
  if(!req.headers.get('content-type')?.toLowerCase().startsWith('application/json'))return reply(415,{code:'CONTENT_TYPE'})
  let input
  try{input=await readBody(req)}catch{return reply(400,{code:'INVALID_BODY'})}
  if(!input||Array.isArray(input)||Object.keys(input).some(k=>!['caseId','interest','contactAllowed'].includes(k))||!Number.isInteger(input.caseId)||input.caseId<1||input.caseId>999||!interests.has(input.interest)||typeof input.contactAllowed!=='boolean')return reply(422,{code:'INVALID_INPUT'})
  if(!input.contactAllowed)return reply(200,{status:'download_only',mode:'test'})
  // DDD 00 reservado para dados sinteticos: jamais um telefone comercial valido.
  const row={workspace_id:workspace,campaign:'do-zero-ao-cnpj',name:'Teste homologacao '+input.caseId,phone:'5500'+String(input.caseId).padStart(9,'0'),interest:input.interest,contact_allowed:true,consent_version:'homologacao-v1',is_test:true}
  const {error}=await client.from('crm_lead_inbox').insert(row)
  // Mesmo resultado para repeticoes; nunca sobrescreve consentimento nem contato.
  if(error&&error.code!=='23505')return reply(503,{code:'UNAVAILABLE'})
  const {data:processed,error:processError}=await client.rpc('crm_lead_test_process',{p_workspace:workspace,p_actor:auth.user.id,p_case:input.caseId})
  if(processError||!['processed','educational'].includes(processed?.status))return reply(503,{code:'PROCESSING_PENDING',mode:'test'})
  return reply(200,{status:processed.status,repeated:processed.repeated===true,mode:'test'})
 }catch{return reply(503,{code:'UNAVAILABLE'})}
})
