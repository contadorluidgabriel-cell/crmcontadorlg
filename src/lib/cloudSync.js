import { validateState } from './storage.js'
export class SyncError extends Error{
 constructor(code,message){super(message);this.code=code}
}
const fail=(code,message)=>new SyncError(code,message)
export async function readCloud(client,workspaceId){
 const signal=AbortSignal.timeout(10000)
 const {data:w,error:we}=await client.from('crm_workspaces').select('id,name,sync_enabled').eq('id',workspaceId).abortSignal(signal).maybeSingle()
 if(we)throw fail('unavailable','Não foi possível consultar o workspace.')
 if(!w)throw fail('forbidden','Acesso comercial não autorizado.')
 if(!w.sync_enabled)return {status:'disabled',workspace:w}
 const {data:row,error}=await client.from('crm_sync_state').select('revision,payload,updated_at').eq('workspace_id',workspaceId).abortSignal(signal).maybeSingle()
 if(error)throw fail('unavailable','Não foi possível consultar os dados em nuvem.')
 if(!row)return {status:'empty',workspace:w,revision:0}
 validateState(row.payload)
 const revision=Number(row.revision)
 if(!Number.isSafeInteger(revision)||revision<1||row.payload.revision!==revision)throw fail('invalid','Revisão inválida. Nenhum dado foi carregado.')
 return {status:'ready',workspace:w,revision,state:row.payload,updatedAt:row.updated_at}
}
export async function saveCloud(client,workspaceId,expectedRevision,state){
 if(!Number.isSafeInteger(expectedRevision)||expectedRevision<0)throw fail('invalid','Revisão inválida.')
 validateState(state)
 if(state.recovery?.blocked)throw fail('invalid','Base em recuperação.')
 let response
 try{response=await client.functions.invoke('crm-sync',{body:{workspaceId,expectedRevision,state},signal:AbortSignal.timeout(15000)})}catch{throw fail('unavailable','Falha de conexão. A gravação não foi confirmada.')}
 const {data,error}=response
 if(error){
  let status=error.context?.status
  if(status===409)throw fail('disabled','Sincronização ainda não habilitada.')
  if(status===401||status===403)throw fail('forbidden','A sessão ou permissão comercial expirou.')
  if(status===400||status===422)throw fail('invalid','Dados recusados pelo servidor. Exporte a cópia e revise a base.')
  throw fail('unavailable','Gravação não confirmada. Consulte a revisão em nuvem antes de tentar novamente.')
 }
 if(data?.status==='conflict'&&Number.isSafeInteger(data.revision)&&data.revision>=1)return data
 if(data?.status!=='saved'||data.revision!==expectedRevision+1||data.state?.revision!==data.revision)throw fail('unavailable','Resposta não confirmada. Consulte a revisão em nuvem.')
 validateState(data.state)
 return data
}

// Poll only the revision, rather than downloading the entire CRM at each check.
export async function readCloudRevision(client,workspaceId){
 const {data,error}=await client.from('crm_sync_state').select('revision').eq('workspace_id',workspaceId).abortSignal(AbortSignal.timeout(8000)).maybeSingle()
 if(error)throw fail('unavailable','Não foi possível consultar a revisão.')
 if(!data)return null
 const rev=Number(data.revision)
 if(!Number.isSafeInteger(rev)||rev<1)throw fail('invalid','Revisão inválida.')
 return rev
}
