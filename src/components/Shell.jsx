import React from 'react'
import { Activity, BarChart3, ChevronLeft, FileText, LayoutDashboard, Menu, MoreHorizontal, Plus, RefreshCcw, Search, Settings, Target, Users, X } from 'lucide-react'
import { useCrm } from '../context/CrmContext.jsx'
import { matchesOpportunity } from '../lib/commercialView.js'
import { getCompany, getContact, serviceNames } from '../lib/domain.js'
import {CloudDataPanel,CloudStatus,CloudWarnings,useCloudControls} from '../auth/CloudControls.jsx'

const nav=[
  ['central','Meu Dia Comercial',LayoutDashboard],['pipeline','Pipeline',Target],['leads','Leads',Users],['atividades','Atividades',Activity],['reativacao','Reativação',RefreshCcw],['propostas','Propostas',FileText],['relatorios','Relatórios',BarChart3],['configuracoes','Configurações',Settings],['caixa','Caixa de entrada',Users],
]
const titles={
  central:['Meu Dia Comercial','O que precisa de atenção hoje e o que você já realizou'],pipeline:['Pipeline de Vendas','Oportunidades organizadas por etapa'],leads:['Leads','Contatos e oportunidades comerciais'],atividades:['Atividades e Follow-ups','O que precisa ser feito e quando'],reativacao:['Reativação','Oportunidades antigas com potencial de retorno'],propostas:['Propostas','Versões, validade, implantação e mensalidade'],relatorios:['Relatórios Comerciais','Funil, coorte, receita, MRR e origem'],configuracoes:['Configurações','Metas, serviços, mensagens e dados'],caixa:['Caixa de entrada','Solicitações do site e e-book — homologação'],
}

export default function Shell({view,setView,onNew,openOpportunity,children}){
  const {state,uiPeriod,setUiPeriod,cloudMode}=useCrm()
  const controls=useCloudControls()
  const [collapsed,setCollapsed]=React.useState(()=>{try{return localStorage.getItem('crm_sidebar_collapsed')==='1'}catch{return false}})
  const [mobile,setMobile]=React.useState(false)
  const [search,setSearch]=React.useState('')
  React.useEffect(()=>{if(!mobile)return;const key=e=>{if(e.key==='Escape')setMobile(false)};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key)},[mobile])
  const [title,sub]=titles[view]
  const choose=v=>{if(v!==view&&document.querySelector('[data-unsaved="true"]')&&!window.confirm('Descartar as alterações ainda não salvas?'))return;setView(v);setMobile(false)}
  const toggle=()=>setCollapsed(v=>{try{localStorage.setItem('crm_sidebar_collapsed',!v?'1':'0')}catch{}return !v})
  const q=search.trim().toLowerCase()
  const results=q?state.opportunities.filter(o=>matchesOpportunity(state,o,q)).slice(0,8):[]
  const openResult=id=>{openOpportunity(id);setSearch('')}

  return <div className={`app-shell ${collapsed?'collapsed':''}`}>
    <aside className={`sidebar ${mobile?'show':''}`}><div className="brand-row"><div className="brand-copy mcd-brand"><strong>Meu CRM <em>Digital</em></strong><span>{cloudMode?'Gestão comercial · V2.9.2':'Gestão comercial · V2.9.2'}</span></div><button className="icon-button sidebar-toggle" onClick={toggle} aria-label="Recolher ou expandir menu"><ChevronLeft/></button></div><button className="icon-button mobile-sidebar-close" onClick={()=>setMobile(false)} aria-label="Fechar menu lateral"><X/></button><nav className="sidebar-nav" aria-label="Navegação principal">{nav.map(([id,label,Icon])=><button key={id} className={view===id?'active':''} aria-current={view===id?'page':undefined} onClick={()=>choose(id)}><Icon/><span>{label}</span></button>)}</nav><div className="sidebar-note"><b>CRM = comercial</b><br/>Depois do fechamento, a operação segue para o Meu Escritório Digital.</div></aside>
    <main className="main-area"><header className="topbar"><div className="topbar-title"><button className="icon-button mobile-menu" onClick={()=>setMobile(true)} aria-label="Abrir menu" aria-expanded={mobile}><Menu/></button><div><h1>{title}</h1><p>{sub}</p></div><CloudStatus controls={controls} onOpen={()=>choose('configuracoes')}/></div><div className="topbar-tools"><div className="global-search"><Search/><input aria-label="Busca global" disabled={controls?.locked} value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar cliente, CNPJ, WhatsApp..."/>{search&&<button className="search-clear" onClick={()=>setSearch('')} aria-label="Limpar busca"><X/></button>}{q&&!controls?.locked&&<div className="search-results" role="listbox">{results.map(o=>{const c=getContact(state,o),co=getCompany(state,o);return <button key={o.id} onClick={()=>openResult(o.id)}><span><b>{c?.name}</b><small>{co?.name||'Sem empresa'} · {serviceNames(o)}</small></span><span className="pill neutral">{o.stage}</span></button>})}{!results.length&&<div className="empty-search">Nenhum resultado.</div>}</div>}</div>{view==='relatorios'&&<select className="period-select" value={uiPeriod} onChange={e=>setUiPeriod(e.target.value)} aria-label="Período global"><option value="today">Hoje</option><option value="7">7 dias</option><option value="30">30 dias</option><option value="month">Este mês</option><option value="all">Todo período</option></select>}<div className="top-actions"><button className="btn top-followups" onClick={()=>choose('atividades')}>Follow-ups</button><button className="btn primary" disabled={controls?.locked} onClick={onNew}><Plus/>Novo lead</button></div></div></header>
      <section className="content"><CloudWarnings controls={controls} onOpen={()=>choose('configuracoes')}/>{view==='configuracoes'&&controls&&<CloudDataPanel controls={controls}/>}<div inert={controls?.locked||false}>{state.recovery?.blocked&&<div className="notice warning spaced"><b>Proteção de dados ativada</b><br/>O CRM encontrou um formato de dados que não reconhece e bloqueou a gravação automática. Os dados originais permanecem preservados no navegador. Vá em Configurações para exportar o estado bruto antes de qualquer ação.</div>}{children}</div></section>
    </main>
    <nav className="mobile-bottom-nav" aria-label="Navegação móvel">{nav.slice(0,4).map(([id,label,Icon])=><button key={id} className={view===id?'active':''} aria-current={view===id?'page':undefined} onClick={()=>choose(id)}><Icon/><span>{id==='central'?'Início':label}</span></button>)}<button aria-expanded={mobile} onClick={()=>setMobile(v=>!v)}><MoreHorizontal/><span>Mais</span></button></nav>{mobile&&<button className="mobile-overlay" onClick={()=>setMobile(false)} aria-label="Fechar menu"/>}
  </div>
}
