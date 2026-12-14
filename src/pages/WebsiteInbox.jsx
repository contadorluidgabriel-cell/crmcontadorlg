import React,{useEffect,useState} from 'react'
import {useCrm} from '../context/CrmContext.jsx'
import {useCloudControls} from '../auth/CloudControls.jsx'
import {authClient} from '../auth/client.js'
import {prepareWebsiteLead} from '../lib/websiteLead.js'
import {readWebsiteInbox} from '../lib/websiteInbox.js'
const labels={review_new:'Novo contato — conferir',review_existing:'Contato existente — conferir vínculo',identity_conflict:'Conflito de identidade — revisão necessária',already_imported:'Solicitação já registrada'}
const interest={conteudo:'Download do e-book',abrir:'Abrir empresa',ativo:'Empresa ativa',regularizar:'Regularização',crescer:'Crescimento',contabilidade:'Contabilidade',outro:'Outro assunto'}
const samples=[
 {schemaVersion:2,id:'11111111-1111-4111-8111-111111111111',receivedAt:'2026-12-14T00:00:00.000Z',channel:'ebook',name:'Exemplo fictício A',phone:'91999999999',email:'exemplo-a@example.test',interest:'conteudo',hasCnpj:false,ebookSlug:'do-zero-ao-cnpj',ebookVersion:'1.0.0',contactPermission:false,marketingPermission:false,noticeVersion:'website-capture-v2'},
 {schemaVersion:2,id:'22222222-2222-4222-8222-222222222222',receivedAt:'2026-12-14T00:01:00.000Z',channel:'site',name:'Exemplo fictício B',phone:'91999999998',email:'',interest:'regularizar',hasCnpj:null,ebookSlug:null,ebookVersion:null,contactPermission:true,marketingPermission:true,noticeVersion:'website-capture-v2'}
]
export default function WebsiteInbox(){
 const {state}=useCrm(),controls=useCloudControls()
 const enabled=import.meta.env.VITE_CRM_WEBSITE_INBOX==='true'
 const workspace=controls?.websiteInboxWorkspace
 const live=enabled&&Boolean(workspace)&&!controls?.suspended&&!controls?.locked
 const [rows,setRows]=useState([]),[error,setError]=useState(''),[loading,setLoading]=useState(false),[channel,setChannel]=useState('all'),[refresh,setRefresh]=useState(0)
 useEffect(()=>{
  setRows([]);setError('');setLoading(false)
  if(!live)return
  const controller=new AbortController();setLoading(true)
  readWebsiteInbox(authClient,workspace,controller.signal).then(r=>{if(!controller.signal.aborted)setRows(r)}).catch(()=>{if(!controller.signal.aborted)setError('Consulta indisponível. Nenhuma informação foi importada.')}).finally(()=>{if(!controller.signal.aborted)setLoading(false)})
  return()=>controller.abort()
 },[live,workspace,refresh])
 const visible=(live?rows:enabled?[]:samples).filter(r=>channel==='all'||r.channel===channel)
 const model=enabled?state:{schemaVersion:5,contacts:[],opportunities:[]}
 return <section className="panel panel-body list-stack">
  <div className="notice warning"><strong>{enabled?'Consulta de solicitações':'Homologação — dados exclusivamente fictícios'}</strong><p>Somente triagem. A importação para o pipeline e o envio de mensagens ainda não estão habilitados. {!enabled&&'Nenhuma base real é consultada.'}</p></div>
  <div className="toolbar"><label>Canal <select value={channel} onChange={e=>setChannel(e.target.value)}><option value="all">Todos</option><option value="ebook">E-book</option><option value="site">Atendimento no site</option></select></label>{live&&<button className="btn" onClick={()=>setRefresh(x=>x+1)} disabled={loading}>Atualizar</button>}</div>
  {loading&&<p role="status">Consultando solicitações…</p>}{error&&<p role="alert">{error}</p>}
  {enabled&&!live&&<p>Caixa de entrada indisponível neste ambiente ou sessão.</p>}
  {visible.map(lead=>{let review;try{review=prepareWebsiteLead(lead,model)}catch{return <p key={lead.id}>Solicitação requer revisão de integridade.</p>}return <article key={lead.id} className="contact-card"><div className="between"><div className="grow"><b>{lead.name}</b><p>{lead.phone}{lead.email?' · '+lead.email:''}</p><small>{interest[lead.interest]} · {lead.channel==='ebook'?'E-book':'Site'}</small></div><span className="pill neutral">{labels[review.status]}</span></div><p>{lead.channel==='ebook'?'Possui CNPJ: '+(lead.hasCnpj?'Sim':'Não'):'Pedido de atendimento: Sim'}</p><small>Marketing: {lead.marketingPermission?'Autorizado':'Não autorizado'} · {new Date(lead.receivedAt).toLocaleString('pt-BR')}</small><p><small>{review.contactIds.length} contato(s) correspondente(s) · {review.opportunityIds.length} oportunidade(s) para conferir</small></p></article>})}
  {!loading&&!visible.length&&<p>Nenhuma solicitação disponível neste filtro.</p>}
 </section>
}
