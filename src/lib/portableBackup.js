import {inspectBackup,countRecords} from './migration.js'
const FORMAT='MCD-PORTABLE-BACKUP-1',ITERATIONS=600000
export const MAX_PORTABLE_BYTES=4000000
const encoder=new TextEncoder(),decoder=new TextDecoder('utf-8',{fatal:true})
const b64=bytes=>{let out='';for(let i=0;i<bytes.length;i+=8192)out+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(out)}
const bytes=(s,max)=>{if(typeof s!=='string'||s.length>Math.ceil(max/3)*4+4||!/^[A-Za-z0-9+/]*={0,2}$/.test(s))throw Error('Arquivo criptografado inválido.');const x=Uint8Array.from(atob(s),c=>c.charCodeAt(0));if(x.length>max)throw Error('Arquivo excede o limite.');return x}
const key=async(password,salt)=>{if(typeof password!=='string'||password.length<12||password.length>256)throw Error('Use uma senha de 12 a 256 caracteres.');const material=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:ITERATIONS,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
export const isPortableBackup=raw=>raw?.format===FORMAT
export async function encryptPortableBackup(state,password){
 const clean=inspectBackup(state),salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12)),k=await key(password,salt)
 const payload={format:FORMAT,createdAt:new Date().toISOString(),state:clean}
 const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:encoder.encode(FORMAT)},k,encoder.encode(JSON.stringify(payload)))
 return {format:FORMAT,kdf:'PBKDF2-SHA256',iterations:ITERATIONS,cipher:'AES-256-GCM',salt:b64(salt),iv:b64(iv),data:b64(new Uint8Array(encrypted))}
}
export async function decryptPortableBackup(raw,password){
 if(!isPortableBackup(raw)||raw.kdf!=='PBKDF2-SHA256'||raw.iterations!==ITERATIONS||raw.cipher!=='AES-256-GCM')throw Error('Formato de backup criptografado não reconhecido.')
 const salt=bytes(raw.salt,16),iv=bytes(raw.iv,12),data=bytes(raw.data,3000000)
 if(salt.length!==16||iv.length!==12||data.length<16)throw Error('Arquivo criptografado inválido.')
 const k=await key(password,salt)
 let plain;try{plain=await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:encoder.encode(FORMAT)},k,data)}catch{throw Error('Senha incorreta ou arquivo alterado/corrompido. Nenhum dado foi modificado.')}
 const payload=JSON.parse(decoder.decode(plain))
 if(payload.format!==FORMAT||typeof payload.createdAt!=='string')throw Error('Conteúdo do backup inválido.')
 const state=inspectBackup(payload.state)
 return {state,createdAt:payload.createdAt,counts:countRecords(state)}
}
