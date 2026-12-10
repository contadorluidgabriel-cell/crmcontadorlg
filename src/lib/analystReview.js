// Conservative checks on facts explicitly provided, not legal or accounting conclusions.
const known=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null
export function analystFactReview(company,lines,catalog){
 const reasons=[],regime=String(company?.tax_regime||''),revenue=known(company?.average_monthly_revenue),employees=known(company?.employees),proLabores=known(company?.pro_labores),invoices=known(company?.average_invoices_per_month)
 const ids=lines.map(x=>x.serviceId||x.service_id)
 const sn=ids.some(id=>id?.startsWith('SN_CONT_'))
 if(sn&&revenue===null)reasons.push('Faturamento mensal não informado: confirme a faixa de contabilidade.')
 if(sn&&revenue!==null&&revenue>200000)reasons.push('Faturamento acima de R$ 200 mil/mês: preço sob análise humana.')
 if(sn&&proLabores!==null&&proLabores>2)reasons.push('Mais de dois pró-labores: revisar escopo e honorários.')
 if(sn&&employees===null)reasons.push('Quantidade de empregados não informada: confirme necessidade de DP.')
 if(sn&&employees>0&&!ids.some(id=>id?.startsWith('SN_CONT_FCDP_')))reasons.push('Empregados informados sem plano com DP: conferir escopo.')
 for(const l of lines){
  const id=l.serviceId||l.service_id,s=catalog.find(x=>x.id===id);if(!s)continue
  if(id.startsWith('SN_CONT_')&&revenue!==null&&(revenue>(s.revenueMax??Infinity)||s.revenueMinExclusive!=null&&revenue<=s.revenueMinExclusive))reasons.push('Faixa de faturamento incompatível com '+id+'.')
  if(s.requiresHumanReview)reasons.push('Honorários sob revisão humana: '+id+'.')
  if(id==='MEI_PROFISSIONAL'&&invoices!==null&&invoices>s.includedInvoices){const expected=s.baseMrr+(invoices-s.includedInvoices)*s.extraInvoice,table=typeof l.table==='number'?l.table/100:l.table_price;if(Math.abs(Number(table)-expected)>.01)reasons.push('Volume de notas acima da franquia: conferir adicionais no plano Profissional. Referência de tabela R$ '+expected.toFixed(2)+'.')}
 }
 if(/SIMEI|\bMEI\b/i.test(regime)&&ids.some(id=>id?.startsWith('SN_CONT_'))&&!ids.includes('MEI_MIGRACAO_ME'))reasons.push('Plano do Simples em cliente MEI sem migração no escopo: revisar regime e momento de contratação.')
 if(ids.filter(id=>id?.startsWith('SN_CONT_')||['MEI_ESSENCIAL','MEI_PROFISSIONAL','MEI_PROXIMO_NIVEL'].includes(id)).length>1)reasons.push('Mais de um plano mensal alternativo: confirme se não há duplicidade.')
 return [...new Set(reasons)]
}
