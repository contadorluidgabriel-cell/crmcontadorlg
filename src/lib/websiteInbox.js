// Read-only adapter. Never uses a privileged key or accepts a workspace from public visitors.
import {normalizeWebsiteLead} from './websiteLead.js'
export function inboxRowToLead(row){
 return normalizeWebsiteLead({schemaVersion:2,id:row.id,receivedAt:new Date(row.received_at).toISOString(),channel:row.channel,name:row.name,phone:row.phone,email:row.email,interest:row.interest,hasCnpj:row.has_cnpj,ebookSlug:row.ebook_slug,ebookVersion:row.ebook_version,contactPermission:row.contact_permission,marketingPermission:row.marketing_permission,noticeVersion:row.notice_version})
}
export async function readWebsiteInbox(client,workspaceId,signal){
 if(!client||!workspaceId)throw new Error('Caixa de entrada não configurada.')
 const {data,error}=await client.from('crm_website_leads').select('id,received_at,channel,name,phone,email,interest,has_cnpj,ebook_slug,ebook_version,contact_permission,marketing_permission,notice_version').eq('workspace_id',workspaceId).order('received_at',{ascending:false}).limit(100).abortSignal(signal)
 if(error||!Array.isArray(data))throw new Error('Não foi possível consultar a caixa de entrada.')
 return data.map(inboxRowToLead)
}
