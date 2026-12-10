import assert from 'node:assert/strict'
import {blankState} from '../src/lib/storage.js'
import {prepareAnalystImport,applyAnalystImport} from '../src/lib/analystImport.js'
import {analystFactReview} from '../src/lib/analystReview.js'
import {proposalTotals} from '../src/lib/domain.js'
// 30 synthetic reference decisions authored from the published MCD catalog and Analyst instructions.
// This is a regression benchmark for reference decisions and import safeguards, not a live run of a custom GPT.
const L=(id,table,final=table,kind='one_time',quantity=1,months=0)=>({service_id:id,table_price:table,final_price:final,billing_type:kind,quantity,discount_type:months?'temporary':'permanent',discount_months:months})
const M=(id,table,final=table,months=0)=>L(id,table,final,'recurring',1,months)
const ref=[
 ['01','Pessoa deseja formalizar MEI, ainda sem CNPJ; atividade será conferida antes da execução.','SIMEI',{},[L('MEI_ABERTURA',100)],100,0],
 ['02','MEI solicita alteração cadastral simples.','SIMEI',{},[L('MEI_ALTERACAO',100)],100,0],
 ['03','MEI quer encerrar inscrição; regularização de pendências não está contratada.','SIMEI',{},[L('MEI_BAIXA',100)],100,0],
 ['04','MEI precisa transmitir um exercício DASN.','SIMEI',{},[L('MEI_DASN',150)],150,0],
 ['05','MEI tem dois exercícios DASN no mesmo atendimento.','SIMEI',{},[L('MEI_DASN',225,225,'one_time',2)],225,0],
 ['06','MEI tem três DASN no mesmo atendimento.','SIMEI',{},[L('MEI_DASN',300,300,'one_time',3)],300,0],
 ['07','Débitos do MEI confirmados na Receita; cliente quer parcelar.','SIMEI',{},[L('MEI_PARCELAMENTO_RFB',150)],150,0],
 ['08','Inscrições confirmadas na PGFN; cliente deseja negociar.','SIMEI',{},[L('MEI_PGFN',150)],150,0],
 ['09','Duas DASN + parcelamento na Receita + Essencial; avulso aprovado por R$250.','SIMEI',{average_invoices_per_month:2},[L('MEI_DASN',225,150,'one_time',2),L('MEI_PARCELAMENTO_RFB',150,100),M('MEI_ESSENCIAL',150)],250,150],
 ['10','MEI quer acompanhamento essencial sem DP.','SIMEI',{employees:0},[M('MEI_ESSENCIAL',150)],0,150],
 ['11','MEI precisa de oito notas mensais e deseja plano Profissional.','SIMEI',{average_invoices_per_month:8},[M('MEI_PROFISSIONAL',250)],0,250],
 ['12','MEI precisa de treze notas mensais no Profissional, com excedentes previstos no catálogo.','SIMEI',{average_invoices_per_month:13},[M('MEI_PROFISSIONAL',310)],0,310],
 ['13','Cliente aprovou Próximo Nível por R$280 durante três meses, depois R$350.','SIMEI',{},[M('MEI_PROXIMO_NIVEL',350,280,3)],0,280,350],
 ['14','Solicita abertura de ME e ainda não possui CNPJ.','Simples Nacional',{},[L('SN_ABERTURA',800)],800,0],
 ['15','Alteração contratual simples definida em R$500.','Simples Nacional',{},[L('SN_ALTERACAO',500)],500,0],
 ['16','Alteração contratual complexa, preço de tabela aprovado R$900.','Simples Nacional',{},[L('SN_ALTERACAO',900)],900,0],
 ['17','Empresa pede regularização fiscal e parcelamento de débitos identificados.','Simples Nacional',{},[L('SN_REG_FISCAL',400),L('SN_PARCELAMENTO',200)],600,0],
 ['18','Receita média mensal R$50 mil, sem empregados, um pró-labore.','Simples Nacional',{average_monthly_revenue:50000,employees:0,pro_labores:1},[M('SN_CONT_FC_0_50',350)],0,350],
 ['19','Receita média mensal R$50.000,01, sem empregados, dois pró-labores.','Simples Nacional',{average_monthly_revenue:50000.01,employees:0,pro_labores:2},[M('SN_CONT_FC_50_100',450)],0,450],
 ['20','Receita média mensal R$100 mil, DP solicitado e dois funcionários.','Simples Nacional',{average_monthly_revenue:100000,employees:2,pro_labores:1},[M('SN_CONT_FCDP_50_100',600)],0,600],
 ['21','Receita média mensal R$100.000,01, sem empregados.','Simples Nacional',{average_monthly_revenue:100000.01,employees:0,pro_labores:1},[M('SN_CONT_FC_100_200',600)],0,600],
 ['22','Receita média mensal R$200 mil, três empregados, um pró-labore, DP.','Simples Nacional',{average_monthly_revenue:200000,employees:3,pro_labores:1},[M('SN_CONT_FCDP_100_200',750)],0,750],
 ['23','Empresa com R$250 mil mensais pede preço fechado.','Simples Nacional',{average_monthly_revenue:250000,employees:1},[M('SN_CONT_FCDP_100_200',750)],null,null,/acima de R\$ 200 mil/],
 ['24','Empresa quer contabilidade, mas não informou receita média.','Simples Nacional',{employees:0},[M('SN_CONT_FC_0_50',350)],null,null,/Faturamento mensal não informado/],
 ['25','Empresa de R$40 mil mensais possui empregados, mas pede plano sem DP.','Simples Nacional',{average_monthly_revenue:40000,employees:2},[M('SN_CONT_FC_0_50',350)],null,null,/sem plano com DP/],
 ['26','Empresa de R$80 mil com três pró-labores quer preço fechado.','Simples Nacional',{average_monthly_revenue:80000,employees:0,pro_labores:3},[M('SN_CONT_FC_50_100',450)],null,null,/dois pró-labores/],
 ['27','IRPF com rendimentos e bens ainda não informados; não há preço aprovado.','Pessoa física',{},[L('PF_IRPF',0)],null,null,/Honorários sob revisão humana/],
 ['28','Consultoria tributária com pergunta ainda indefinida; não há preço aprovado.','Simples Nacional',{},[L('SN_CONSULTORIA_TRIBUTARIA',0)],null,null,/Honorários sob revisão humana/],
 ['29','Cliente pede dois planos mensais alternativos na mesma proposta.','SIMEI',{},[M('MEI_ESSENCIAL',150),M('MEI_PROFISSIONAL',250)],null,null,/Mais de um plano mensal/],
 ['30','Empresa com receita R$90 mil solicitou faixa até R$50 mil por engano.','Simples Nacional',{average_monthly_revenue:90000,employees:0},[M('SN_CONT_FC_0_50',350)],null,null,/Faixa de faturamento incompatível/],
]
function payload(c){
 const [id,story,regime,facts,services]=c,one=services.filter(x=>x.billing_type==='one_time'),monthly=services.filter(x=>x.billing_type==='recurring')
 const total=(a,k)=>Math.round(a.reduce((s,x)=>s+x[k],0)*100)/100
 const o=total(one,'table_price'),of=total(one,'final_price'),m=total(monthly,'table_price'),mf=total(monthly,'final_price')
 const opening=services.some(x=>['MEI_ABERTURA','SN_ABERTURA','PF_IRPF'].includes(x.service_id))
 return {schema_version:'1.0',integration_version:'1.0',source:'analista_proposta',destination:'crm',event:'proposal_analysis.approved',export_id:'REFERENCIA-'+id,contact:{name:'Contato fictício '+id,email:'caso'+id+'@example.test'},company:{cnpj:opening?'':'11222333000181',legal_name:'Empresa fictícia '+id,tax_regime:regime,...facts},analysis:{status:'approved',main_need:story,confidence:'high'},services,prices:{one_time:{table_total:o,final_total:of,discount_total:Math.round((o-of)*100)/100},recurring:{table_monthly_total:m,final_monthly_total:mf,discount_monthly_total:Math.round((m-mf)*100)/100}},conditions:{initial_price:of,monthly_price:mf},scope:{initial_regularization:[story]},exclusions:['Taxas públicas e itens fora do escopo']}
}
let passed=0,drafts=0,held=0
for(const c of ref){
 const [id,story,regime,facts,lines,one,mrr,after]=c,raw=payload(c),s=blankState()
 if(one===null){const reasons=analystFactReview(raw.company,lines,s.settings.services);assert.ok(reasons.some(x=>after.test(x)),id+': revisão não sinalizada');held++;console.log('REFERENCE HOLD '+id+' '+story+' — '+reasons.join('; '))}
 else {const p=prepareAnalystImport(raw,s);assert.deepEqual(p.errors,[],id);assert.ok(!p.warnings.some(x=>/Preço-base diferente|Faixa de faturamento incompatível|Honorários sob revisão humana/.test(x)),id+': '+p.warnings.join('; '));const r=applyAnalystImport(s,raw,{confirmed:true});const t=proposalTotals(r.state.opportunities[0].proposals[0]);assert.equal(Math.round(t.oneOff*100),Math.round(one*100),id);assert.equal(Math.round(t.mrr*100),Math.round(mrr*100),id);assert.equal(Math.round(t.mrrAfterPromotion*100),Math.round((after??mrr)*100),id);assert.equal(s.opportunities.length,0);drafts++;console.log('REFERENCE DRAFT '+id+' '+story+' — '+one+' / '+mrr)}
 passed++
}
console.log('ANALYST_REFERENCE_BENCHMARK '+JSON.stringify({total:ref.length,passed,drafts,held,mode:'reference decisions; not a live custom GPT run'}))
