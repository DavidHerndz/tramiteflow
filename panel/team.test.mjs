import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {openStore,week,billable} from './core.mjs';
import {createAI} from './ai.mjs';
import {delivery} from './delivery.mjs';
import {applyDiaz} from './diaz.mjs';
import {event4} from '../whatsapp-service/event4.mjs';
const dir=mkdtempSync(join(tmpdir(),'tf4-')),file=join(dir,'test.sqlite');
let s=openStore(file,false,true),feed=delivery(s,createAI(s));
try{
 const g='test@g.us',id=s.addClient({name:'Prueba',groupId:g});
 applyDiaz(s,id);
 const state=()=>s.state(week().start);
 const ref='ZZXX010101HZZZZZ01',time=Math.floor(Date.now()/1000)+5;
 let i=0;
 function msg(sec,data,participant,group=g){
  const m=event4({key:{id:'m'+(++i),remoteJid:group,participant,fromMe:false},messageTimestamp:time+sec,message:typeof data==='string'?{conversation:data}:data});
  return m&&feed(m);
 }
 const pdf=(name,caption='Act')=>({documentMessage:{mimetype:'application/pdf',fileName:name+'.pdf',caption}});
 for(const label of ['employee1','employee2']){
  feed.team.manage({op:'invite',label});
  const {code}=feed.team.state().pending;
  msg(0,code,'stranger','other@g.us');
  assert.ok(!feed.team.state().pending.received);
  msg(0,code,label);
  assert.ok(feed.team.state().pending.received);
  assert.throws(()=>feed.team.manage({op:'accept',code}));
  feed.team.manage({op:'accept',code,confirm:true});
 }
 s.db.close();s=openStore(file,false,true);feed=delivery(s,createAI(s));
 assert.equal(feed.team.state().members.length,2);
 msg(10,'BUENAS NOCHES UNA ACTA DE NACIMIENTO PORFA','paper');
 msg(70,ref,'paper');msg(130,'S','employee2');msg(150,pdf(ref),'stranger');
 msg(160,'2 de matrimonio','employee1');
 assert.equal(state().orders.length,1);assert.equal(state().orders.filter(billable).length,0);
 assert.ok(msg(370,pdf(ref),'employee2').delivered);
 assert.equal(state().orders.filter(billable).length,1);
 msg(380,'IdCif y RFC 86','paper');
 assert.ok(msg(390,pdf('86','RFC'),'employee1').delivered);
 feed.team.manage({op:'remove',id:1,confirm:true});
 msg(400,'Acta de nacimiento','paper');assert.ok(msg(410,pdf('ACT'),'employee1').ignored);
 assert.equal(state().review.length,0);
 console.log('OK: dos empleados autorizados, persistencia, revocación, CURP posterior, documento con ACT o RFC y PDF de terceros ignorado.');
}finally{s.db.close();rmSync(dir,{recursive:true,force:true})}
