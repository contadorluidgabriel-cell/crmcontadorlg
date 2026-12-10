import assert from 'node:assert/strict'
import {prepareAnalystImport,applyAnalystImport,analystCatalog,validNumericCnpj} from '../src/lib/analystImport.js'
import {blankState} from '../src/lib/storage.js'
import {proposalTotals} from '../src/lib/domain.js'
import {validCnpj,normDoc} from '../src/lib/utils.js'
import {matchesOpportunity} from '../src/lib/commercialView.js'
import {inspectBackup} from '../src/lib/migration.js'
import {getProposalTemplate,applyProposalTemplate,normalizeProposalTemplate} from '../src/lib/proposalTemplates.js'
const clone=structuredClone
const eq=(a,b)=>assert.equal(Math.round(a*100),Math.round(b*100))
const line=(id,table,final=table,kind='one_time',q=1,type='permanent',months=0)=>({service_id:id,billing_type:kind,quantity:q,table_price:table,final_price:final,discount_type:type,discount_months:months})
let idx=0
const round=x=>Math.round(x*100)/100
function cnpj(n){const stem='00000000'+String(n).padStart(4,'0'),dv=(s,w)=>{const r=[...s].reduce((v,d,i)=>v+Number(d)*w[i],0)%11;return r<2?0:11-r};const a=dv(stem,[5,4,3,2,9,8,7,6,5,4,3,2]);return stem+a+dv(stem+a,[6,5,4,3,2,9,8,7,6,5,4,3,2])}
function raw(lines,regime='SIMEI'){const n=++idx,one=lines.filter(x=>x.billing_type==='one_time'),rec=lines.filter(x=>x.billing_type==='recurring'),sum=(a,k)=>round(a.reduce((s,l)=>s+l[k],0)),group=a=>[sum(a,'table_price'),sum(a,'final_price')],o=group(one),r=group(rec);return {schema_version:'1.0',integration_version:'1.0',source:'analista_proposta',destination:'crm',event:'proposal_analysis.approved',export_id:'SIMULACAO-'+n,validate_before_commit:true,contact:{name:'TESTE FICTÍCIO '+n,phone:'',email:'sim-'+n+'@example.test'},company:{cnpj:cnpj(n),legal_name:'EMPRESA FICTÍCIA '+n,tax_regime:regime},analysis:{status:'approved',main_need:'Simulação comercial',confidence:'high'},services:lines,prices:{one_time:{table_total:o[0],final_total:o[1],discount_total:round(o[0]-o[1])},recurring:{table_monthly_total:r[0],final_monthly_total:r[1],discount_monthly_total:round(r[0]-r[1])}},conditions:{initial_price:o[1],monthly_price:r[1]},scope:{initial_regularization:['Escopo de teste']},exclusions:['Taxas públicas'],alerts:[]}}
const rows=[]
function run(name,fn){try{fn();rows.push({name,pass:true});console.log('PASS '+rows.length+' '+name)}catch(e){rows.push({name,pass:false,error:e.message});console.log('FAIL '+rows.length+' '+name+' '+e.message)}}
function accept(name,lines,o,m,after=m,regime='SIMEI',warning=false){run(name,()=>{const s=blankState(),x=raw(lines,regime),p=prepareAnalystImport(JSON.stringify(x),s);assert.deepEqual(p.errors,[]);const r=applyAnalystImport(s,x,{confirmed:true}),opp=r.state.opportunities[0],t=proposalTotals(opp.proposals[0]);eq(t.oneOff,o);eq(t.mrr,m);eq(t.mrrAfterPromotion,after);assert.equal(opp.stage,'Proposta');assert.equal(opp.proposals[0].status,'Rascunho');assert.equal(s.opportunities.length,0);assert.equal(r.state.revision,1);if(warning)assert.ok(p.warnings.length)})}
accept('Formalização MEI',[line('MEI_ABERTURA',100)],100,0)
accept('Alteração MEI',[line('MEI_ALTERACAO',100,90)],90,0)
accept('Baixa MEI',[line('MEI_BAIXA',100,60)],60,0)
accept('Uma DASN',[line('MEI_DASN',150)],150,0)
accept('Caso L.S. anonimizado',[line('MEI_DASN',225,150,'one_time',2),line('MEI_PARCELAMENTO_RFB',150,100),line('MEI_ESSENCIAL',150,150,'recurring')],250,150)
accept('Dívida ativa + parcelamento',[line('MEI_PGFN',150,120),line('MEI_PARCELAMENTO_RFB',150,120)],240,0)
accept('Desenquadramento',[line('MEI_DESENQUADRAMENTO',350,280)],280,0)
accept('Migração MEI para ME',[line('MEI_MIGRACAO_ME',500),line('SN_CONT_FC_0_50',350,350,'recurring')],500,350,350,'Simples Nacional',true)
accept('Plano Essencial',[line('MEI_ESSENCIAL',150,150,'recurring')],0,150)
accept('Plano Profissional promoção 3 meses',[line('MEI_PROFISSIONAL',250,200,'recurring',1,'temporary',3)],0,200,250)
accept('Próximo Nível 40% temporário',[line('MEI_PROXIMO_NIVEL',350,210,'recurring',1,'temporary',6)],0,210,350)
accept('Abertura Simples + contabilidade',[line('SN_ABERTURA',800,640),line('SN_CONT_FC_0_50',350,315,'recurring')],640,315,315,'Simples Nacional')
accept('Simples com DP até 50 mil',[line('SN_CONT_FCDP_0_50',500,450,'recurring')],0,450,450,'Simples Nacional')
accept('Simples 50–100 mil sem DP',[line('SN_CONT_FC_50_100',450,450,'recurring')],0,450,450,'Simples Nacional')
accept('Simples 100–200 mil com DP',[line('SN_CONT_FCDP_100_200',750,675,'recurring')],0,675,675,'Simples Nacional')
accept('Regularização fiscal + parcelamento SN',[line('SN_REG_FISCAL',400,320),line('SN_PARCELAMENTO',200,160)],480,0,0,'Simples Nacional')
accept('Alteração contratual complexa',[line('SN_ALTERACAO',1000,800)],800,0,0,'Simples Nacional')
accept('Desconto em centavos',[line('SN_REG_FISCAL',400,399.99)],399.99,0,0,'Simples Nacional')
const base=()=>raw([line('MEI_ALTERACAO',100,90)])
function block(name,mut,regex,settings){run(name,()=>{const s=blankState();if(settings)settings(s);const x=base();mut(x);const before=JSON.stringify(s);assert.throws(()=>applyAnalystImport(s,x,{confirmed:true}),regex);assert.equal(JSON.stringify(s),before)})}
block('Análise não aprovada',x=>x.analysis.status='draft',/aprovada/)
block('Serviço inventado',x=>x.services[0].service_id='XYZ',/não identificado/)
block('Desconto de 41%',x=>{x.services[0].final_price=59;x.prices.one_time.final_total=59;x.prices.one_time.discount_total=41;x.conditions.initial_price=59},/acima/)
block('Preço negativo',x=>x.services[0].final_price=-1,/preços inválidos/)
block('Total divergente',x=>x.prices.one_time.final_total=91,/Total divergente/)
block('CNPJ ausente em empresa constituída',x=>x.company.cnpj='',/CNPJ/)
block('Quantidade fracionária',x=>x.services[0].quantity=1.5,/Quantidade/)
block('Versão não suportada',x=>x.integration_version='2.0',/Versão/)
block('Cobrança mensal em serviço avulso',x=>x.services[0].billing_type='recurring',/incompatível/)
block('ID de exportação ausente',x=>delete x.export_id,/export_id/)
block('Serviços duplicados',x=>x.services.push(clone(x.services[0])),/repetidos/)
block('Política configurada em 5%',x=>{},/acima/,s=>s.settings.commercialRules.maxDiscountPercent=5)
run('Sem confirmação humana',()=>assert.throws(()=>applyAnalystImport(blankState(),base()),/Confirme/))
run('Mesmo JSON duas vezes',()=>{const x=base(),r=applyAnalystImport(blankState(),x,{confirmed:true});assert.throws(()=>applyAnalystImport(r.state,x,{confirmed:true}),/export_id/)})
run('Nova versão de oportunidade existente',()=>{const x=base(),r=applyAnalystImport(blankState(),x,{confirmed:true}),next=clone(x);next.export_id+='B';r.state.opportunities[0].proposals[0].status='Enviada';const before=JSON.stringify(r.state.opportunities[0].proposals[0]);const n=applyAnalystImport(r.state,next,{confirmed:true,opportunityId:r.opportunityId});assert.equal(n.state.opportunities.length,1);assert.equal(n.state.contacts.length,1);assert.equal(n.state.companies.length,1);assert.equal(JSON.stringify(n.state.opportunities[0].proposals[0]),before);assert.equal(n.state.opportunities[0].proposals[1].status,'Rascunho')})
run('Negociação encerrada',()=>{const x=base(),r=applyAnalystImport(blankState(),x,{confirmed:true}),next=clone(x);next.export_id+='B';r.state.opportunities[0].stage='Perdido';assert.throws(()=>applyAnalystImport(r.state,next,{confirmed:true,opportunityId:r.opportunityId}),/não está ativa/)})
run('Contato já cadastrado',()=>{const x=base(),r=applyAnalystImport(blankState(),x,{confirmed:true}),n=clone(x);n.export_id+='B';assert.throws(()=>applyAnalystImport(r.state,n,{confirmed:true}),/já cadastrado/)})
run('Reutilizar cadastro explicitamente',()=>{const x=base(),r=applyAnalystImport(blankState(),x,{confirmed:true}),n=clone(x);n.export_id+='B';const a=applyAnalystImport(r.state,n,{confirmed:true,contactId:r.state.contacts[0].id});assert.equal(a.state.opportunities.length,2);assert.equal(a.state.companies.length,1);assert.equal(a.state.contacts.length,1)})
run('DASN adicional por R$75',()=>{const p=prepareAnalystImport(raw([line('MEI_DASN',225,225,'one_time',2)]),blankState());assert.deepEqual(p.errors,[]);assert.ok(!p.warnings.some(w=>w.includes('Preço-base diferente')))})
run('IRPF pessoa física sem CNPJ',()=>{const x=raw([line('PF_IRPF',0)],'Pessoa física');delete x.company.cnpj;const p=prepareAnalystImport(x,blankState());assert.deepEqual(p.errors,[]);assert.ok(p.warnings.some(w=>w.includes('conferência humana')));const r=applyAnalystImport(blankState(),x,{confirmed:true});assert.equal(r.state.companies[0].type,'PF');assert.equal(r.state.companies[0].doc,'')})
run('Abertura de empresa sem CNPJ',()=>{const x=raw([line('SN_ABERTURA',800)],'Simples Nacional');delete x.company.cnpj;const r=applyAnalystImport(blankState(),x,{confirmed:true});assert.equal(r.state.companies[0].doc,'');eq(proposalTotals(r.state.opportunities[0].proposals[0]).oneOff,800)})
block('CNPJ numérico com dígitos inválidos',x=>x.company.cnpj='12345678000100',/CNPJ/)
run('Tipo de desconto desconhecido',()=>{const x=raw([line('MEI_ESSENCIAL',150,120,'recurring',1,'inventado',0)]);assert.throws(()=>applyAnalystImport(blankState(),x,{confirmed:true}),/Tipo de desconto inválido/)})
run('Catálogo exportado sem dados pessoais de leads',()=>{const x=base(),r=applyAnalystImport(blankState(),x,{confirmed:true}),a=analystCatalog(r.state);assert.ok(!JSON.stringify(a).includes(x.contact.email)&&!('contacts' in a)&&!('companies' in a)&&!('opportunities' in a))})
// Additional edge cases for the five changes.
run('Dois prospects sem documento não compartilham cadastro',()=>{const a=raw([line('SN_ABERTURA',800)],'Simples Nacional'),b=raw([line('PF_IRPF',0)],'Pessoa física');a.company.cnpj='';b.company.cnpj='';const x=applyAnalystImport(blankState(),a,{confirmed:true}),y=applyAnalystImport(x.state,b,{confirmed:true});assert.equal(y.state.companies.length,2);assert.notEqual(y.state.opportunities[0].companyId,y.state.opportunities[1].companyId);assert.ok(y.state.companies.every(c=>c.doc===''))})
run('Formalização MEI sem CNPJ',()=>{const x=raw([line('MEI_ABERTURA',100)]);delete x.company.cnpj;assert.equal(applyAnalystImport(blankState(),x,{confirmed:true}).state.companies[0].doc,'')})
run('Três DASN por R$300',()=>{const p=prepareAnalystImport(raw([line('MEI_DASN',300,300,'one_time',3)]),blankState());assert.deepEqual(p.errors,[]);assert.ok(!p.warnings.some(w=>w.includes('Preço-base diferente')))})
block('CNPJ alfanumérico inválido não é truncado',x=>x.company.cnpj='AB123456000190',/CNPJ/)
block('CNPJ com sequência repetida',x=>x.company.cnpj='11111111111111',/CNPJ/)
run('CNPJ formatado e válido',()=>{const x=base();x.company.cnpj='11.222.333/0001-81';assert.ok(validNumericCnpj('11222333000181'));assert.deepEqual(prepareAnalystImport(x,blankState()).errors,[])})
block('Desconto temporário em avulso',x=>{x.services[0].discount_type='temporary';x.services[0].discount_months=3},/temporário não se aplica/)
block('Regime PF não libera serviço empresarial',x=>{x.company.tax_regime='Pessoa física';delete x.company.cnpj},/incompatível/)
run('Preço de faixa contratual não gera falso alerta',()=>{const p=prepareAnalystImport(raw([line('SN_ALTERACAO',750)],'Simples Nacional'),blankState());assert.deepEqual(p.errors,[]);assert.ok(!p.warnings.some(w=>w.includes('Preço-base diferente')))})
// Officially published example used only to verify the algorithm, never persisted.
run('CNPJ alfanumérico oficial: cálculo e normalização',()=>{assert.ok(validCnpj('00.000.000/E08G-12'));assert.ok(validCnpj('00.000.000/e08g-12'));assert.equal(normDoc('00.000.000/e08g-12'),'00000000E08G12');assert.ok(!validCnpj('00.000.000/E08G-13'))})
const alphaStem='12AB34560001',checkAlpha=(s,w)=>{const r=[...s].reduce((v,d,i)=>v+(d.charCodeAt(0)-48)*w[i],0)%11;return r<2?0:11-r},alphaFirst=checkAlpha(alphaStem,[5,4,3,2,9,8,7,6,5,4,3,2]),alpha=alphaStem+alphaFirst+checkAlpha(alphaStem+alphaFirst,[6,5,4,3,2,9,8,7,6,5,4,3,2])
run('Importação alfanumérica preserva letras e busca',()=>{const x=base();x.company.cnpj=alpha.toLowerCase();const a=applyAnalystImport(blankState(),x,{confirmed:true}),o=a.state.opportunities[0];assert.equal(a.state.companies[0].doc,alpha);assert.equal(o.proposals[0].recipient.doc,alpha);assert.ok(matchesOpportunity(a.state,o,alpha.toLowerCase()));assert.ok(matchesOpportunity(a.state,o,alpha.slice(0,2)+'.'+alpha.slice(2,5)+'.'+alpha.slice(5,8)+'/'+alpha.slice(8,12)+'-'+alpha.slice(12)));const y=clone(x);y.export_id+='B';y.company.cnpj=alpha;const z=applyAnalystImport(a.state,y,{confirmed:true,opportunityId:a.opportunityId});assert.equal(z.state.companies.length,1);assert.equal(z.state.opportunities[0].proposals.length,2)})
run('Backup detecta duplicata alfanumérica em caixa diferente',()=>{const s=blankState();s.companies=[{id:'a',doc:alpha},{id:'b',doc:alpha.toLowerCase()}];assert.throws(()=>inspectBackup(s),/CNPJ duplicado/)})
run('Modelo preserva dados e valores',()=>{const x=base(),r=applyAnalystImport(blankState(),x,{confirmed:true}),p=r.state.opportunities[0].proposals[0],t=getProposalTemplate(r.state.settings,'MEI_ABERTURA'),next=applyProposalTemplate(p,t);assert.ok(next.scope.includes('formalização'));assert.deepEqual(next.items,p.items);assert.deepEqual(next.pricing,p.pricing);assert.deepEqual(next.recipient,p.recipient);assert.equal(next.notes,p.notes);assert.equal(next.status,p.status);assert.notEqual(p.scope,next.scope)})
run('Personalização de modelo e validade inválida',()=>{const s=blankState(),t={scope:'Escopo próprio',notIncluded:'',deadline:'A combinar',payment:'PIX',validityDays:15};s.settings.proposalTemplates={MEI_ABERTURA:t};assert.deepEqual(getProposalTemplate(s.settings,'MEI_ABERTURA'),t);assert.throws(()=>normalizeProposalTemplate({...t,validityDays:91}),/Validade/)})
run('Modelos cobrem os 25 serviços padrão',()=>{const s=blankState();assert.equal(s.settings.services.filter(x=>getProposalTemplate(s.settings,x.id)).length,s.settings.services.length)})
const fails=rows.filter(r=>!r.pass);console.log('ANALYST_SIMULATIONS '+JSON.stringify({total:rows.length,passed:rows.length-fails.length,failed:fails.length,failures:fails}));assert.equal(fails.length,0)
