import { createClient } from 'npm:@supabase/supabase-js@2.120.0'
const interests=new Set(['abrir','ativo','regularizar','crescer','estudar'])
async function readBody(req:Request){
 if(!req.body)throw new Error('body')
 const reader=req.body.getReader(), decoder=new TextDecoder('utf-8',{fatal:true})
 let size=0,text=''
 try{while(true){const r=await reader.read();if(r.done)break;size+=r.value.byteLength;if(size>8192){await reader.cancel();throw new Error('size')}text+=decoder.decode(r.value,{stream:true})}return JSON.parse(text+decoder.decode())}finally{reader.releaseLock()}
}
Deno.serve(async req=>{
 const origin=Deno.env.get('LEAD_ALLOWED_ORIGIN')||''
 const received=req.headers.get('origin')
 const headers:Record<string,string>={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Vary':'Origin','X-Content-Type-Options':'nosniff'}
 const reply=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers})
 // Fail closed until BOTH server configuration and DB campaign are enabled.
 if(Deno.env.get('LEAD_CAPTURE_ENABLED')!=='true'||!origin.startsWith('https://'))return reply(503,{code:'DISABLED'})
 let hostname:string
 try{const u=new URL(origin);if(u.origin!==origin)return reply(503,{code:'DISABLED'});hostname=u.hostname}catch{return reply(503,{code:'DISABLED'})}
 if(received!==origin)return reply(403,{code:'ORIGIN'})
 headers['Access-Control-Allow-Origin']=origin
 headers['Access-Control-Allow-Methods']='POST, OPTIONS'
 headers['Access-Control-Allow-Headers']='content-type'
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers})
 if(req.method!=='POST')return reply(405,{code:'METHOD'})
 if(!req.headers.get('content-type')?.toLowerCase().startsWith('application/json'))return reply(415,{code:'CONTENT_TYPE'})
 let input
 try{input=await readBody(req)}catch{return reply(400,{code:'INVALID_BODY'})}
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!['name','phone','interest','contactAllowed','consentVersion','token','website'].includes(k))||typeof input.contactAllowed!=='boolean')return reply(422,{code:'INVALID_INPUT'})
 if(!input.contactAllowed)return reply(200,{status:'download_only'})
 if(input.website!==undefined&&input.website!=='')return reply(422,{code:'INVALID_INPUT'})
 if(typeof input.name!=='string'||input.name.trim().length<3||input.name.trim().length>120||/[\x00-\x1f\x7f]/.test(input.name)||typeof input.phone!=='string'||input.phone.length>32||!/^[+\d\s().-]+$/.test(input.phone)||!interests.has(input.interest)||input.consentVersion!=='ebook-contact-v1'||typeof input.token!=='string'||!input.token||input.token.length>2048)return reply(422,{code:'INVALID_INPUT'})
 let phone=input.phone.replace(/\D/g,'');if(phone.length===10||phone.length===11)phone='55'+phone
 if(!/^55[1-9][0-9](?:[2-5][0-9]{7}|9[0-9]{8})$/.test(phone))return reply(422,{code:'INVALID_PHONE'})
 const secret=Deno.env.get('LEAD_TURNSTILE_SECRET'),url=Deno.env.get('SUPABASE_URL'),key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
 if(!secret||!url||!key)return reply(503,{code:'DISABLED'})
 try{
  const check=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({secret,response:input.token}),signal:AbortSignal.timeout(8000)})
  if(!check.ok)return reply(503,{code:'VERIFICATION_UNAVAILABLE'})
  const verdict=await check.json()
  if(verdict.success!==true||verdict.hostname!==hostname||verdict.action!=='ebook_lead')return reply(422,{code:'VERIFICATION_FAILED'})
  const client=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}})
  const {data,error}=await client.rpc('crm_lead_capture_submit',{p_name:input.name.trim(),p_phone:phone,p_interest:input.interest,p_consent:true,p_version:'ebook-contact-v1'})
  if(error)return reply(503,{code:'UNAVAILABLE'})
  if(data?.status==='rate_limited'){headers['Retry-After']='60';return reply(429,{code:'RATE_LIMITED'})}
  if(data?.status!=='accepted')return reply(503,{code:'DISABLED'})
  return reply(200,{status:'accepted'})
 }catch{return reply(503,{code:'UNAVAILABLE'})}
})
