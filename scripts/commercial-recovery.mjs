import assert from 'node:assert/strict'
import {blankState} from '../src/lib/storage.js'
import {approvedAnalysis} from '../tests/fixtures/analyst.js'
import {applyAnalystImport} from '../src/lib/analystImport.js'
import {commercialPriorities,commercialIndicators} from '../src/lib/commercialInsights.js'
import {createWonSnapshot} from '../src/lib/domain.js'
import {todayStr,addDays} from '../src/lib/utils.js'
import {encryptPortableBackup,decryptPortableBackup} from '../src/lib/portableBackup.js'
import {equivalentState} from '../src/lib/migration.js'
const empty=blankState(),day=todayStr(),old=addDays(day,-8),p='Uma senha teste segura!',s=applyAnalystImport(empty,approvedAnalysis(),{confirmed:true}).state
const o=s.opportunities[0];o.createdAt=old;o.updatedAt=old;o.history=[];o.proposals[0].status='Enviada';o.proposals[0].validity=addDays(day,1);o.proposals[0].sentAt=old
const a={id:'a',opportunityId:o.id,date:old,time:'09:00',done:false,priority:'Alta',type:'WhatsApp'},b={...a,id:'b'}
s.activities=[a,b]
const pr=commercialPriorities(s,new Date());assert.equal(pr.rows.length,1);assert.equal(pr.rows[0].category,'overdue');assert.equal(pr.offers,1);assert.equal(pr.mrr,120);assert.equal(pr.stale,1)
o.stage='Ganho';o.wonAt=day;o.wonSnapshot=createWonSnapshot(o,o.proposals[0]);const r=commercialIndicators(s,'all');assert.equal(r.verifiedWins,1);assert.equal(r.medianDays,8);assert.equal(r.avgOneOff,250);assert.equal(r.avgMrr,120);assert.equal(r.discountTotal,215);assert.equal(r.services.length,3);assert.equal(commercialPriorities(s).rows.length,0)
const enc=await encryptPortableBackup(s,p),dec=await decryptPortableBackup(enc,p)
assert.ok(equivalentState(dec.state,s));assert.equal(dec.counts.opportunities,1);assert.ok(!JSON.stringify(enc).includes(s.contacts[0].name))
await assert.rejects(()=>decryptPortableBackup(enc,'Outra senha errada!'),/Senha incorreta/)
const tampered={...enc,data:(enc.data[0]==='A'?'B':'A')+enc.data.slice(1)}
await assert.rejects(()=>decryptPortableBackup(tampered,p),/Senha incorreta/)
await assert.rejects(()=>decryptPortableBackup({...enc,iterations:1},p),/Formato/)
await assert.rejects(()=>encryptPortableBackup(s,'curta'),/senha/)
const second=await encryptPortableBackup(s,p);assert.notEqual(second.iv,enc.iv);assert.notEqual(second.salt,enc.salt)
console.log('COMMERCIAL_RECOVERY_TESTS '+JSON.stringify({priority_dedup:true,closed_sale_metrics:true,encrypted_roundtrip:true,wrong_password_rejected:true,tamper_rejected:true,format_rejected:true,weak_password_rejected:true,random_salt_iv:true}))
