import test from 'node:test'
import assert from 'node:assert/strict'
import {normalizeWebsiteLead,prepareWebsiteLead,WEBSITE_LEAD_NOTICE} from '../src/lib/websiteLead.js'
const input=()=>({schemaVersion:2,id:'11111111-1111-4111-8111-111111111111',receivedAt:'2026-12-14T00:00:00.000Z',channel:'ebook',name:'Contato fictício',phone:'+55 (91) 99999-9999',email:'TESTE@example.test',interest:'conteudo',contactPermission:false,marketingPermission:false,hasCnpj:true,ebookSlug:'do-zero-ao-cnpj',ebookVersion:'1.0.0',noticeVersion:WEBSITE_LEAD_NOTICE})
const state=()=>({schemaVersion:5,contacts:[],opportunities:[]})
test('normalização e canal preservado',()=>{const r=normalizeWebsiteLead(input());assert.equal(r.phone,'91999999999');assert.equal(r.email,'teste@example.test');assert.equal(r.channel,'ebook')})
test('nome e telefone são necessários',()=>{for(const patch of [{name:''},{phone:''},{phone:'123'},{phone:'abc91999999999'}])assert.throws(()=>normalizeWebsiteLead({...input(),...patch}))})
test('bloqueia chaves não autorizadas e dados excessivos',()=>{for(const key of ['workspaceId','price','cpf','cnpj','stage','role','notes'])assert.throws(()=>normalizeWebsiteLead({...input(),[key]:'teste'}))})
test('permissão específica e versão do aviso obrigatórias',()=>{for(const patch of [{contactPermission:true},{marketingPermission:'true'},{noticeVersion:'outro'}])assert.throws(()=>normalizeWebsiteLead({...input(),...patch}))})
test('validação do identificador e horário',()=>{for(const patch of [{id:'x'},{receivedAt:'2026-02-30T00:00:00.000Z'},{receivedAt:'agora'},{schemaVersion:1}])assert.throws(()=>normalizeWebsiteLead({...input(),...patch}))})
test('validação do canal, assunto e e-mail',()=>{for(const patch of [{channel:'ads'},{interest:'ganho'},{email:'x@'}])assert.throws(()=>normalizeWebsiteLead({...input(),...patch}))})
test('e-mail obrigatório no e-book, opcional no atendimento',()=>{const lead=input();delete lead.email;assert.throws(()=>normalizeWebsiteLead(lead));assert.equal(normalizeWebsiteLead({...lead,channel:'site',interest:'abrir',contactPermission:true,hasCnpj:null,ebookSlug:null,ebookVersion:null}).email,'')})
test('novo contato exige revisão e não grava',()=>{const s=state(),before=JSON.stringify(s);const r=prepareWebsiteLead(input(),s);assert.equal(r.status,'review_new');assert.equal(JSON.stringify(s),before)})
test('homônimos não são vinculados por nome',()=>{const s=state();s.contacts=[{id:'ct1',name:input().name,phone:'91888888888'}];assert.equal(prepareWebsiteLead(input(),s).status,'review_new')})
test('contato existente e oportunidades ativas',()=>{const s=state();s.contacts=[{id:'ct1',name:'Outro nome',phone:'(91) 99999-9999'}];s.opportunities=[{id:'op1',contactId:'ct1',stage:'Novo lead',history:[]},{id:'op2',contactId:'ct1',stage:'Ganho',history:[]}];const before=JSON.stringify(s);const r=prepareWebsiteLead(input(),s);assert.equal(r.status,'review_existing');assert.deepEqual(r.contactIds,['ct1']);assert.deepEqual(r.opportunityIds,['op1']);assert.equal(JSON.stringify(s),before)})
test('telefone e e-mail conflitantes exigem revisão',()=>{const s=state();s.contacts=[{id:'ct1',phone:'91999999999'},{id:'ct2',email:'teste@example.test'}];assert.equal(prepareWebsiteLead(input(),s).status,'identity_conflict')})
test('solicitação já importada detectada por ID',()=>{const s=state();s.opportunities=[{id:'op1',history:[{type:'website_lead',websiteLeadId:input().id}]}];const r=prepareWebsiteLead(input(),s);assert.equal(r.status,'already_imported');assert.deepEqual(r.opportunityIds,['op1'])})
test('base bloqueada impede triagem',()=>{assert.throws(()=>prepareWebsiteLead(input(),{...state(),recovery:{blocked:true}}))})

test('download sem marketing é válido',()=>{const r=normalizeWebsiteLead(input());assert.equal(r.marketingPermission,false);assert.equal(r.contactPermission,false);assert.equal(prepareWebsiteLead(input(),state()).source,'E-book')})
test('opt-in comercial separado',()=>{assert.equal(normalizeWebsiteLead({...input(),marketingPermission:true}).marketingPermission,true)})
test('identificação de edição e CNPJ obrigatório',()=>{for(const patch of [{hasCnpj:null},{ebookSlug:null},{ebookVersion:'2.0.0'}])assert.throws(()=>normalizeWebsiteLead({...input(),...patch}))})
