export const uid = (prefix='id') => `${prefix}_${Math.random().toString(36).slice(2,9)}${Date.now().toString(36).slice(-5)}`
export const todayStr = () => { const d=new Date(); const y=d.getFullYear(); const m=String(d.getMonth()+1).padStart(2,'0'); const day=String(d.getDate()).padStart(2,'0'); return `${y}-${m}-${day}` }
export const nowIso = () => new Date().toISOString()
export const money = value => Number(value || 0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})
export const dateBR = date => date ? new Date(`${date.slice(0,10)}T12:00:00`).toLocaleDateString('pt-BR') : '—'
export const dateTimeBR = iso => iso ? new Date(iso).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'}) : '—'
export const addDays = (date,n) => { const d=new Date(`${date||todayStr()}T12:00:00`); d.setDate(d.getDate()+n); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}` }
export const daysSince = date => { if(!date) return 999; const a=new Date(`${todayStr()}T12:00:00`), b=new Date(`${date.slice(0,10)}T12:00:00`); return Math.max(0,Math.floor((a-b)/86400000)) }
export const normPhone = value => String(value||'').replace(/\D/g,'').replace(/^55(?=\d{10,11}$)/,'')
// Keep letters and leading zeros; remove only conventional formatting.
export const normDoc = value => String(value??'').trim().toUpperCase().replace(/[./\s-]/g,'')
export function validCnpj(value){
 if(typeof value!=='string'||!/^[A-Za-z0-9./\s-]+$/.test(value))return false
 const doc=normDoc(value)
 if(!/^[A-Z0-9]{12}[0-9]{2}$/.test(doc)||/^([0-9])\1+$/.test(doc))return false
 const digit=(s,weights)=>{const rest=[...s].reduce((sum,d,i)=>sum+(d.charCodeAt(0)-48)*weights[i],0)%11;return rest<2?0:11-rest}
 const first=digit(doc.slice(0,12),[5,4,3,2,9,8,7,6,5,4,3,2])
 return Number(doc[12])===first&&Number(doc[13])===digit(doc.slice(0,12)+first,[6,5,4,3,2,9,8,7,6,5,4,3,2])
}
export const validOptionalDocument=value=>!String(value??'').trim()||typeof value==='string'&&(/^[0-9./\s-]+$/.test(value)&&/^\d{11}$/.test(normDoc(value))||validCnpj(value))
export const normEmail = value => String(value||'').trim().toLowerCase()
export const clamp = (n,min,max) => Math.max(min,Math.min(max,n))
export const periodMatches = (date,period) => {
  if(period==='all') return true
  if(!date) return false
  const day=date.slice(0,10), diff=daysSince(day)
  if(day>todayStr() || !Number.isFinite(diff)) return false
  if(period==='today') return day===todayStr()
  if(period==='7') return diff>=0 && diff<7
  if(period==='30') return diff>=0 && diff<30
  if(period==='month') return day.slice(0,7)===todayStr().slice(0,7)
  return true
}

export const nonnegative=value=>Number.isFinite(Number(value))?Math.max(0,Number(value)):0
