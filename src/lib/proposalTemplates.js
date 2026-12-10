import {addDays,todayStr} from './utils.js'
export const TEMPLATE_FIELDS=['scope','notIncluded','deadline','payment']
const exclusion='Taxas públicas, tributos, multas, certificados e serviços adicionais não previstos no escopo.'
const preset=(scope,deadline='A combinar após a conferência dos documentos')=>({scope,notIncluded:exclusion,deadline,payment:'A combinar',validityDays:7})
export const DEFAULT_PROPOSAL_TEMPLATES={
 MEI_ABERTURA:preset('• Conferência dos dados e da atividade\n• Apoio à formalização do MEI\n• Orientação inicial sobre obrigações'),
 MEI_DASN:preset('• Levantamento dos exercícios contratados\n• Preparação e transmissão das declarações após conferência\n• Entrega dos recibos'),
 MEI_PARCELAMENTO_RFB:preset('• Conferência dos débitos abrangidos\n• Solicitação de parcelamento conforme elegibilidade\n• Orientação sobre parcelas e acompanhamento inicial'),
 MEI_PGFN:preset('• Consulta das inscrições abrangidas\n• Avaliação das opções de negociação disponíveis\n• Apoio à formalização da opção aprovada'),
 MEI_ESSENCIAL:preset('• Acompanhamento das obrigações incluídas no plano contratado\n• Orientação sobre rotinas do MEI\n• Atendimento conforme escopo acordado','Mensal, após início do contrato'),
 MEI_PROFISSIONAL:preset('• Acompanhamento das obrigações do plano contratado\n• Apoio às rotinas de emissão de documentos conforme limite contratado\n• Orientação ao empreendedor','Mensal, após início do contrato'),
 MEI_PROXIMO_NIVEL:preset('• Acompanhamento do MEI conforme escopo contratado\n• Orientação sobre crescimento e eventual transição de regime','Mensal, após início do contrato'),
 SN_ABERTURA:preset('• Conferência dos dados para constituição\n• Apoio aos registros e inscrições aplicáveis\n• Orientação inicial sobre obrigações'),
 SN_REG_FISCAL:preset('• Levantamento das pendências contratadas\n• Regularização das obrigações incluídas\n• Entrega dos comprovantes disponíveis'),
 SN_ALTERACAO:preset('• Conferência da alteração pretendida\n• Preparação e apoio ao protocolo dos atos incluídos\n• Entrega dos comprovantes'),
 PF_IRPF:preset('• Conferência dos documentos do exercício contratado\n• Preparação da declaração\n• Transmissão após aprovação e entrega do recibo'),
}
for(const id of ['SN_CONT_FC_0_50','SN_CONT_FC_50_100','SN_CONT_FC_100_200','SN_CONT_FCDP_0_50','SN_CONT_FCDP_50_100','SN_CONT_FCDP_100_200']){
 DEFAULT_PROPOSAL_TEMPLATES[id]=preset('• Rotinas fiscais e contábeis conforme contrato'+(id.includes('FCDP')?'\n• Rotinas de departamento pessoal conforme quadro e escopo contratados':'')+'\n• Apuração e orientação sobre obrigações incluídas','Mensal, após início do contrato')
}
export function normalizeProposalTemplate(raw){
 const t={}
 for(const key of TEMPLATE_FIELDS){const v=raw?.[key]??'';if(typeof v!=='string'||v.length>5000)throw Error('Campo do modelo inválido ou acima de 5.000 caracteres.');t[key]=v.trim()}
 const days=Number(raw?.validityDays??7)
 if(!Number.isInteger(days)||days<1||days>90)throw Error('Validade do modelo deve ser de 1 a 90 dias.')
 t.validityDays=days
 if(!t.scope)throw Error('Informe o escopo do modelo.')
 return t
}
export function getProposalTemplate(settings,id){
 const stored=settings?.proposalTemplates?.[id]
 if(stored){try{return normalizeProposalTemplate(stored)}catch{return null}}
 const preset=DEFAULT_PROPOSAL_TEMPLATES[id]
 return preset?structuredClone(preset):null
}
export function applyProposalTemplate(draft,template){
 const t=normalizeProposalTemplate(template)
 // Copy only reusable terms; never copy pricing, client data, notes, status or historical metadata.
 return {...draft,scope:t.scope,notIncluded:t.notIncluded,deadline:t.deadline,payment:t.payment,validity:addDays(todayStr(),t.validityDays)}
}
