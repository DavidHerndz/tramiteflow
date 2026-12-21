import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {openStore,week,billable} from './core.mjs';
import {createCuts} from './cuts.mjs';
import {createAI} from './ai.mjs';
import {delivery} from './delivery.mjs';
import {diaz,applyDiaz} from './diaz.mjs';
import {parse4} from './orders4.mjs';
import {event4} from '../whatsapp-service/event4.mjs';
const dir=mkdtempSync(join(tmpdir(),'tf4-')),path=join(dir,'test.sqlite'),s=openStore(path,false,true);
try{
 const cuts=createCuts(s,{demo:true}),ai=createAI(s),feed=delivery(s,ai);
 const groupId='1@g.us',b='2@g.us',c=s.addClient({name:'Prueba',groupId});
 s.addClient({name:'Otra',groupId:b});
 const start=week().start,state=()=>s.state(start),orders=()=>state().orders;
 assert.equal(applyDiaz(s,c),30);
 assert.equal(applyDiaz(s,c),0);
 assert.equal(state().rates.length,30);
 for(const [name] of diaz){
  const p=parse4(name,s.services());assert.equal(p.kind,'order',name);
  assert.equal(p.items.length,1,name);
 }
 let i=0;
 function send(text,props={}){return feed({groupId,sourceId:'msg'+(++i),text,sender:'other',at:new Date(),...props})}
 function pdf(filename,digest,props={}){return send('',{fromMe:true,pdf:{filename,digest},...props})}
 const ref='XXXX010101HZZZZZ00';
 for(const t of ['CURP: '+ref,'Haaaaaa','hola como vas','necesito hablar contigo','ok gracias','¿Cuánto cuesta un acta?','ya quedó el acta','123456',ref])send(t);
 assert.equal(state().review.length,0);assert.equal(orders().length,0);
 send('Acta de nacimiento',{fromMe:true});assert.equal(orders().length,0);
 send(ref+'\nNacimiento 164');send(ref+'\nidCif y rfc 86');
 assert.deepEqual(orders().map(o=>[o.qty,o.cents]),[[1,5000],[1,4500]]);
 assert.equal(orders().filter(billable).length,0);
 assert.throws(()=>s.payment({clientId:c,start,amount:5}));
 assert.equal(pdf('ACT.pdf','a',{groupId:b}).unmatched,true);
 assert.equal(pdf('ACT 165.pdf','c').unmatched,true);
 assert.ok(pdf('ACT_164.pdf','d').delivered);
 assert.ok(pdf('RFC.pdf','e').delivered);
 send('2 de matrimonio');
 assert.ok(pdf('ACT.pdf','f').delivered);
 assert.ok(pdf('ACT.pdf','f').duplicate);
 assert.equal(orders().filter(o=>!billable(o)).length,1);
 assert.ok(pdf('ACT.pdf','g').delivered);
 send('2 actas de defunción');send('Acta de nacimiento');
 assert.ok(pdf('ACT.pdf','h').unmatched);
 assert.ok(pdf('nacimiento.pdf','i').delivered);
 assert.ok(pdf('ACT.pdf','j').delivered);
 assert.equal(orders().filter(billable).length,6);
 const p={key:{remoteJid:groupId,id:'file',fromMe:true},messageTimestamp:1700000000,message:{documentWithCaptionMessage:{message:{documentMessage:{fileName:'archivo.pdf',mimetype:'application/pdf',caption:'ACT'}}}}};
 assert.equal(event4(p).pdf.caption,'ACT');
 p.key.fromMe=false;assert.ok(feed(event4(p)).ignored);
 p.message={conversation:'Hola'};p.key.fromMe=true;assert.equal(event4(p),undefined);
 assert.equal(state().review.length,0);
 cuts.close(start,true);assert.equal(cuts.info(start).total,27500);
 assert.ok(pdf('ACT.pdf','k').delivered);
 assert.equal(cuts.info(start).total,27500);
 assert.equal(orders().filter(o=>o.status==='solicitado').length,0);
 assert.equal(parse4('Cancélame el acta de nacimiento',s.services()).kind,'review');
 assert.equal(parse4('Búsqueda con CURP',s.services()).items.length,1);
 assert.equal(parse4('3 actas de nacimiento y dos CURP',s.services()).items.length,2);
 console.log('OK RC4: 30 tarifas, referencias, filtros, ACT y RFC, cantidad parcial, repetición, grupo, ambigüedad y corte.');
}finally{s.db.close();rmSync(dir,{recursive:true,force:true})}
