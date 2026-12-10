import React, { createContext, useContext, useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { backupBeforeImport, blankState, loadState, migrateLegacy, migrateV4ToV5, readCurrentState, saveState, SCHEMA_VERSION, STORAGE_KEY, PRE_IMPORT_BACKUP_KEY, validateState } from '../lib/storage.js'
import { createSeed } from '../data/seed.js'
import { addDays, clamp, normDoc, normEmail, normPhone, nowIso, todayStr, uid, validOptionalDocument } from '../lib/utils.js'
import { applyAnalystImport } from '../lib/analystImport.js'
import { scheduleReturn,validReturnDate } from '../lib/followup.js'
import { activeOpportunity, canSetStage, commercialPricing, createWonSnapshot, getCurrentProposal, proposalCode, terminalOpportunity, validMoney } from '../lib/domain.js'

const CrmContext=createContext(null)

export function CrmProvider({children,cloud=null}){
  const [state,setState]=useState(()=>cloud?structuredClone(cloud.initialState):loadState())
  useLayoutEffect(()=>{if(cloud?.incoming)setState(structuredClone(cloud.incoming.state))},[cloud?.incoming])
  const [uiPeriod,setUiPeriod]=useState('month')
  const [toast,setToast]=useState(null)
  useEffect(()=>{if(cloud){cloud.onChange(state);return}try{saveState(state)}catch(e){setToast({id:Date.now(),message:'Não foi possível gravar os dados. Exporte um backup antes de fechar.',type:'danger'})}},[state])
  useEffect(()=>{if(cloud)return;const sync=e=>{if(e.key!==STORAGE_KEY||!e.newValue)return;try{const next=JSON.parse(e.newValue);validateState(next,{strict:false});setState(prev=>Number(next.revision||0)>Number(prev.revision||0)?next:prev)}catch{}};window.addEventListener('storage',sync);return()=>window.removeEventListener('storage',sync)},[])

  const notify=(message,type='success')=>{setToast({id:Date.now(),message,type});setTimeout(()=>setToast(null),3200)}
  const mutate=fn=>setState(prev=>{
    const disk=cloud?null:readCurrentState()
    const base=disk&&Number(disk.revision||0)>Number(prev.revision||0)?disk:prev
    const next=structuredClone(base)
    fn(next)
    next.revision=Number(base.revision||0)+1
    next.updatedAt=nowIso()
    return next
  })
  const event=(opp,type,label,extra={})=>opp.history.push({id:uid('evt'),type,at:nowIso(),label,...extra})
  const findContact=data=>state.contacts.find(c=>{
    const p=normPhone(data.phone),e=normEmail(data.email)
    return (p&&normPhone(c.phone)===p)||(e&&normEmail(c.email)===e)
  })
  const findCompany=data=>state.companies.find(c=>{
    const d=normDoc(data.doc)
    return (d&&normDoc(c.doc)===d)
  })

  const createOpportunity=form=>{
    if(!String(form.name||'').trim()){notify('Informe o nome do contato.','warning');return ''}
    if(form.returnDate&&!validReturnDate(form.returnDate)){notify('Informe uma data de retorno válida.','warning');return ''}
    if((form.items||[]).some(i=>!validMoney(i.oneOff)||!validMoney(i.mrr))){notify('Informe valores válidos e não negativos.','warning');return ''}
    if(!form.companyId&&!validOptionalDocument(form.doc)){notify('CPF/CNPJ inválido. Confira o documento ou deixe em branco.','warning');return ''}
    const createdId=uid('op')
    mutate(next=>{
      let contact=next.contacts.find(c=>c.id===form.contactId)
      if(!contact&&!form.forceNewContact){
        const p=normPhone(form.phone),e=normEmail(form.email)
        contact=next.contacts.find(c=>(p&&normPhone(c.phone)===p)||(e&&normEmail(c.email)===e))
      }
      if(!contact){
        contact={id:uid('ct'),name:form.name.trim(),phone:form.phone||'',email:form.email||'',city:form.city||'',source:form.source||'Outro',createdAt:todayStr()}
        next.contacts.unshift(contact)
      }else{
        Object.assign(contact,{name:form.name||contact.name,phone:form.phone||contact.phone,email:form.email||contact.email,city:form.city||contact.city,source:form.source||contact.source})
      }
      let company=next.companies.find(c=>c.id===form.companyId)
      if(!company){const d=normDoc(form.doc);company=d?next.companies.find(c=>normDoc(c.doc)===d):null}
      if(!company){company={id:uid('co'),name:form.company||'',doc:normDoc(form.doc),type:form.type||'Não informado',city:form.city||''};next.companies.unshift(company)}
      const rawItems=Array.isArray(form.items)?form.items:[{serviceId:form.serviceId,name:form.serviceName,oneOff:Number(form.oneOff||0),mrr:Number(form.mrr||0)}]
      const items=rawItems.map(i=>({...i,tableOneOff:Number(i.tableOneOff??i.oneOff??0),tableMrr:Number(i.tableMrr??i.mrr??0),oneOff:Number(i.oneOff||0),mrr:Number(i.mrr||0)}))
      const opp={id:createdId,contactId:contact.id,companyId:company.id,stage:'Novo lead',temp:form.temp||'unclassified',source:form.source||contact.source||'Outro',primaryServiceId:form.primaryServiceId||items[0]?.serviceId||'',items,createdAt:todayStr(),updatedAt:todayStr(),stageEnteredAt:todayStr(),wonAt:'',wonSnapshot:null,lostAt:'',lostReason:'',lostNote:'',reactivationAt:'',diagnosis:{},proposals:[],history:[],note:form.note||''}
      event(opp,'created','Oportunidade criada')
      next.opportunities.unshift(opp)
      if(form.returnDate)scheduleReturn(next,{opportunityId:createdId,date:form.returnDate,note:'Retorno agendado no cadastro'})
    })
    notify('Oportunidade criada.')
    return createdId
  }

  const updateContactCompany=(oppId,data)=>{
    const original=state.opportunities.find(o=>o.id===oppId),company=state.companies.find(c=>c.id===original?.companyId)
    if(!original||!company)return false
    const changed=normDoc(data.doc)!==normDoc(company.doc)
    if(changed&&!validOptionalDocument(data.doc)){notify('CPF/CNPJ inválido. Confira o documento.','warning');return false}
    const doc=changed?normDoc(data.doc):company.doc
    if(changed&&doc&&state.companies.some(c=>c.id!==company.id&&normDoc(c.doc)===doc)){notify('Documento já cadastrado em outra empresa.','warning');return false}
    mutate(next=>{
    const opp=next.opportunities.find(o=>o.id===oppId);if(!opp)return
    const c=next.contacts.find(x=>x.id===opp.contactId),co=next.companies.find(x=>x.id===opp.companyId)
    if(c)Object.assign(c,{name:data.name,phone:data.phone,email:data.email,city:data.city,source:data.source})
    if(co)Object.assign(co,{name:data.company,doc,type:data.type,city:data.city})
    Object.assign(opp,{temp:data.temp,source:data.source,note:data.note,updatedAt:todayStr()});event(opp,'edit','Cadastro atualizado')
    });return true
  }

  const setStage=(id,stage)=>{
    const current=state.opportunities.find(x=>x.id===id)
    if(!current||current.stage===stage)return true
    if(!canSetStage(current,stage)){notify('Use as ações específicas para ganhar, perder, adiar ou reativar uma oportunidade.','warning');return false}
    mutate(next=>{
      const o=next.opportunities.find(x=>x.id===id);if(!o||!canSetStage(o,stage))return
      const old=o.stage;o.stage=stage;o.stageEnteredAt=todayStr();o.updatedAt=todayStr();o.reactivationAt=''
      event(o,'stage',`Etapa alterada: ${old} → ${stage}`,{fromStage:old,toStage:stage})
    })
    return true
  }

  const saveDiagnosis=(id,data)=>{
    const current=state.opportunities.find(x=>x.id===id)
    if(current&&terminalOpportunity(current)){notify('Oportunidade encerrada. Reative ou crie uma nova oportunidade para continuar.','warning');return false}
    mutate(next=>{
      const o=next.opportunities.find(x=>x.id===id);if(!o)return
      o.diagnosis=data;o.updatedAt=todayStr()
      if(['Novo lead','Contato','Qualificação'].includes(o.stage)){const old=o.stage;o.stage='Diagnóstico';o.stageEnteredAt=todayStr();event(o,'stage',`Etapa alterada: ${old} → Diagnóstico`,{fromStage:old,toStage:'Diagnóstico'})}
      event(o,'diagnosis','Diagnóstico atualizado')
    })
    return true
  }

  const finishSale=(next,o,p,label)=>{
    const old=o.stage;if(p){p.status='Aceita';p.acceptedAt=todayStr()}
    o.stage='Ganho';o.wonAt=todayStr();o.lostAt='';o.lostReason='';o.lostNote='';o.reactivationAt='';o.stageEnteredAt=todayStr();o.updatedAt=todayStr();o.wonSnapshot=createWonSnapshot(o,p)
    for(const a of next.activities)if(a.opportunityId===o.id&&!a.done){a.done=true;a.completedAt=nowIso();a.completionKind='automatic';a.note=[a.note,'Encerrada automaticamente: venda ganha'].filter(Boolean).join(' · ')}
    event(o,'won',label,{fromStage:old,toStage:'Ganho',proposalVersion:p?.version||0})
  }
  const saveProposal=(id,draft,forceVersion=false)=>{
    const currentOpp=state.opportunities.find(x=>x.id===id)
    if(!currentOpp||terminalOpportunity(currentOpp)){notify('Oportunidade encerrada. A proposta histórica foi bloqueada para preservar os valores fechados.','warning');return false}
    if(!draft.items?.length||draft.items.some(i=>!validMoney(i.oneOff)||!validMoney(i.mrr))){notify('Informe pelo menos um serviço com valores válidos.','warning');return false}
    mutate(next=>{
      const o=next.opportunities.find(x=>x.id===id);if(!o||terminalOpportunity(o))return
      const current=getCurrentProposal(o),shouldVersion=forceVersion||(current&&current.status!=='Rascunho')
      const version=shouldVersion||!current?(current?.version||0)+1:current.version
      const code=current?.code||proposalCode(o.id)
      const maxDiscount=Number(next.settings?.commercialRules?.maxDiscountPercent??40)
      const pricing=commercialPricing(draft,maxDiscount)
      const contact=next.contacts.find(c=>c.id===o.contactId),company=next.companies.find(c=>c.id===o.companyId)
      const record={
        recipient:{name:contact?.name||'',phone:contact?.phone||'',email:contact?.email||'',company:company?.name||'',doc:company?.doc||'',type:company?.type||''},
        id:shouldVersion||!current?uid('pr'):current.id,version,code,status:draft.status||'Rascunho',
        items:structuredClone((draft.items||o.items).map(i=>({...i,tableOneOff:Number(i.tableOneOff??i.oneOff??0),tableMrr:Number(i.tableMrr??i.mrr??0),oneOff:Number(i.oneOff||0),mrr:Number(i.mrr||0)}))),
        pricing,payment:draft.payment||'',validity:draft.validity||addDays(todayStr(),7),notes:draft.notes||'',scope:draft.scope||'',notIncluded:draft.notIncluded||'',deadline:draft.deadline||'',clientNotes:draft.clientNotes||'',
        createdAt:shouldVersion||!current?todayStr():current.createdAt,
        sentAt:['Enviada','Negociação','Aceita','Recusada'].includes(draft.status)?((shouldVersion||!current)?todayStr():(current?.sentAt||todayStr())):'',
        acceptedAt:draft.status==='Aceita'?todayStr():'',
      }
      if(shouldVersion||!current)o.proposals.push(record);else o.proposals[o.proposals.findIndex(p=>p.id===current.id)]=record
      o.items=structuredClone(record.items);o.primaryServiceId=record.items.some(i=>i.serviceId===o.primaryServiceId)?o.primaryServiceId:record.items[0]?.serviceId||'';o.updatedAt=todayStr()
      if(record.status==='Aceita'){
        finishSale(next,o,record,'Venda fechada pela proposta aceita')
      }else{
        if(['Novo lead','Contato','Qualificação','Diagnóstico'].includes(o.stage)){const old=o.stage;o.stage='Proposta';o.stageEnteredAt=todayStr();event(o,'stage',`Etapa alterada: ${old} → Proposta`,{fromStage:old,toStage:'Proposta'})}
        if(record.status==='Negociação'&&o.stage!=='Negociação'){const old=o.stage;o.stage='Negociação';o.stageEnteredAt=todayStr();event(o,'stage',`Etapa alterada: ${old} → Negociação`,{fromStage:old,toStage:'Negociação'})}
        event(o,'proposal',`Proposta V${record.version} atualizada — ${record.status}`,{proposalVersion:record.version})
      }
    })
    return true
  }

  const markWon=id=>{
    const current=state.opportunities.find(x=>x.id===id)
    if(!current||terminalOpportunity(current)){notify('Esta oportunidade já está encerrada.','warning');return false}
    if(!(getCurrentProposal(current)?.items??current.items)?.length||(getCurrentProposal(current)?.items??current.items).some(i=>!validMoney(i.oneOff)||!validMoney(i.mrr))){notify('Defina os serviços e valores antes de fechar a venda.','warning');return false}
    mutate(next=>{
      const o=next.opportunities.find(x=>x.id===id);if(!o||terminalOpportunity(o))return
      finishSale(next,o,getCurrentProposal(o),'Venda fechada')
    })
    return true
  }

  const markLost=(id,reason,note,reactivationAt='')=>{
    const current=state.opportunities.find(x=>x.id===id)
    if(!current||terminalOpportunity(current)){notify('Esta oportunidade já está encerrada.','warning');return false}
    if(!String(reason||'').trim()||(reactivationAt&&!validReturnDate(reactivationAt))){notify('Informe o motivo e uma data de reativação válida, se aplicável.','warning');return false}
    mutate(next=>{
      const o=next.opportunities.find(x=>x.id===id);if(!o||terminalOpportunity(o))return
      const old=o.stage;o.stage='Perdido';o.wonAt='';o.wonSnapshot=null;o.lostAt=todayStr();o.lostReason=reason;o.lostNote=note;o.reactivationAt=reactivationAt;o.stageEnteredAt=todayStr();o.updatedAt=todayStr()
      const p=getCurrentProposal(o);if(p&&p.status!=='Aceita')p.status='Recusada'
      event(o,'lost',`Oportunidade perdida · ${reason}`,{fromStage:old,toStage:'Perdido',reason,note});for(const a of next.activities)if(a.opportunityId===id&&!a.done){a.done=true;a.completedAt=nowIso();a.completionKind='automatic';a.note=[a.note,'Encerrada automaticamente: oportunidade perdida'].filter(Boolean).join(' · ')}
    })
    return true
  }

  const defer=(id,date,note)=>{
    if(!validReturnDate(date)){notify('Informe uma data de retorno válida.','warning');return false}
    const current=state.opportunities.find(x=>x.id===id)
    if(!current||terminalOpportunity(current)){notify('Esta oportunidade já está encerrada.','warning');return false}
    mutate(next=>{
      const o=next.opportunities.find(x=>x.id===id);if(!o||terminalOpportunity(o))return
      const old=o.stage;o.stage='Adiado';o.reactivationAt=date;o.note=note||o.note;o.stageEnteredAt=todayStr();o.updatedAt=todayStr()
      event(o,'deferred',`Oportunidade adiada até ${date}`,{fromStage:old,toStage:'Adiado'})
    })
    return true
  }

  const reactivate=id=>{
    const current=state.opportunities.find(x=>x.id===id)
    if(!current||!['Perdido','Adiado'].includes(current.stage)){notify('Somente oportunidades perdidas ou adiadas podem ser reativadas.','warning');return false}
    mutate(next=>{
      const o=next.opportunities.find(x=>x.id===id);if(!o||!['Perdido','Adiado'].includes(o.stage))return
      const old=o.stage;o.stage='Contato';o.reactivationAt='';o.lostReason='';o.lostNote='';o.lostAt='';o.wonAt='';o.wonSnapshot=null;if(o.temp==='cold')o.temp='warm';o.stageEnteredAt=todayStr();o.updatedAt=todayStr();event(o,'reactivated','Oportunidade reativada',{fromStage:old,toStage:'Contato'})
    })
    return true
  }

  const recordContact=(id,label,nextDate='',options={})=>{
    if(state.recovery?.blocked||!state.opportunities.some(o=>o.id===id)){notify('Não foi possível registrar o contato.','warning');return false}
    if(nextDate&&(!validReturnDate(nextDate)||!state.opportunities.some(o=>o.id===id&&activeOpportunity(o)))){notify('Retorno exige oportunidade ativa e data válida.','warning');return false}
    mutate(next=>{
      const o=next.opportunities.find(x=>x.id===id);if(!o)return
      o.updatedAt=todayStr();event(o,'contact',String(label||'').trim()||'Contato registrado',options.channel?{channel:options.channel}:{})
      if(o.stage==='Novo lead'){o.stage='Contato';o.stageEnteredAt=todayStr();event(o,'stage','Etapa alterada: Novo lead → Contato',{fromStage:'Novo lead',toStage:'Contato'})}
      if(nextDate)scheduleReturn(next,{opportunityId:id,date:nextDate,replaceId:options.replaceId||''})
    })
    return true
  }

  const validActivity=data=>state.opportunities.some(o=>o.id===data.opportunityId&&activeOpportunity(o))&&/^\d{4}-\d{2}-\d{2}$/.test(data.date||'')&&addDays(data.date,0)===data.date
  const addActivity=data=>{if(!validActivity(data)){notify('Selecione uma oportunidade ativa e uma data válida.','warning');return false}mutate(next=>next.activities.push({...data,id:uid('act'),done:false,createdAt:nowIso(),completedAt:''}));return true}
  const updateActivity=(id,data)=>{const a=state.activities.find(x=>x.id===id);if(!a||a.done||!validActivity({...a,...data})){notify('Somente atividades pendentes de oportunidades ativas podem ser editadas.','warning');return false}mutate(next=>{const a=next.activities.find(x=>x.id===id);if(a&&!a.done)Object.assign(a,data)});return true}
  const completeActivity=(id,nextDate='',nextType='Follow-up',result='')=>{
    if(state.recovery?.blocked||!state.activities.some(a=>a.id===id&&!a.done&&state.opportunities.some(o=>o.id===a.opportunityId&&activeOpportunity(o)))){notify('Atividade não está disponível para conclusão.','warning');return false}
    if(nextDate&&!validReturnDate(nextDate)){notify('Informe uma data de retorno válida.','warning');return false}
    mutate(next=>{
      const a=next.activities.find(x=>x.id===id);if(!a||a.done)return
      const note=String(result||'').trim()
      a.done=true;a.completedAt=nowIso();a.completionKind='manual'
      if(note)a.result=note
      const o=next.opportunities.find(x=>x.id===a.opportunityId)
      if(o){o.updatedAt=todayStr();event(o,'contact',`Atividade concluída: ${a.type}${note?' — '+note:''}`,{activityId:a.id})}
      if(nextDate)scheduleReturn(next,{opportunityId:a.opportunityId,date:nextDate,type:nextType,time:a.time||'09:00',priority:a.priority||'Média',note:`Próximo passo após ${a.type}`})
    })
    return true
  }
  const deleteActivity=id=>{if(state.activities.some(a=>a.id===id&&a.done)){notify('Atividade concluída preservada no histórico.','warning');return false}mutate(next=>{next.activities=next.activities.filter(a=>a.id!==id)});return true}

  const updateSettings=patch=>mutate(next=>{next.settings={...next.settings,...patch}})
  const addService=data=>mutate(next=>next.settings.services.push({id:uid('svc'),...data}))
  const removeService=id=>mutate(next=>{next.settings.services=next.settings.services.filter(s=>s.id!==id)})
  const resetDemo=()=>{if(cloud){notify('Reinicialização em nuvem bloqueada nesta etapa.','warning');return}if(!window.confirm('Substituir os dados atuais por uma base vazia? Um backup será preservado.'))return;backupBeforeImport(state);setState({...blankState(),revision:Math.max(Number(state.revision||0),Number(readCurrentState()?.revision||0))+1});notify('Base vazia criada.','warning')}
  const restoreBackup=()=>{if(cloud){notify('Restauração em nuvem bloqueada nesta etapa.','warning');return}const raw=localStorage.getItem(PRE_IMPORT_BACKUP_KEY);if(!raw){notify('Não existe backup anterior.','warning');return}const restored=JSON.parse(raw);validateState(restored);if(!window.confirm('Restaurar a cópia anterior?'))return;backupBeforeImport(state);setState({...restored,recovery:null,revision:Math.max(Number(state.revision||0),Number(readCurrentState()?.revision||0))+1});notify('Backup restaurado.')}
  const importBackup=text=>{
    if(cloud)throw new Error('Importação em nuvem ainda não habilitada')
    const raw=JSON.parse(text)
    let normalized=null
    if(raw.schemaVersion===SCHEMA_VERSION)normalized=raw
    else if(raw.schemaVersion===4)normalized=migrateV4ToV5(raw)
    else normalized=migrateLegacy(raw)
    if(!normalized)throw new Error('Formato inválido ou schema não suportado')
    validateState(normalized)
    backupBeforeImport(state)
    setState({...normalized,recovery:null,revision:Math.max(Number(normalized.revision||0),Number(state.revision||0),Number(readCurrentState()?.revision||0))+1});notify('Backup validado e importado. Uma cópia de segurança do estado anterior foi preservada.');return true
  }

  const importAnalyst=(input,options)=>{
    const disk=cloud?null:readCurrentState(),base=disk&&Number(disk.revision)>Number(state.revision)?disk:state
    const result=applyAnalystImport(base,input,options)
    setState(result.state)
    return result.opportunityId
  }
  const api=useMemo(()=>({importAnalyst,cloudMode:Boolean(cloud),state,setState,uiPeriod,setUiPeriod,notify,findContact,createOpportunity,updateContactCompany,setStage,saveDiagnosis,saveProposal,markWon,markLost,defer,reactivate,recordContact,addActivity,updateActivity,completeActivity,deleteActivity,updateSettings,addService,removeService,resetDemo,restoreBackup,importBackup}),[state,uiPeriod])
  return <CrmContext.Provider value={api}>{children}{toast&&<div className={`toast ${toast.type}`}>{toast.message}</div>}</CrmContext.Provider>
}
export const useCrm=()=>useContext(CrmContext)
