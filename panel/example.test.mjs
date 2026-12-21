import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {openStore,week,billable} from './core.mjs';
import {createAI} from './ai.mjs';
import {delivery} from './delivery.mjs';
import {applyDiaz} from './diaz.mjs';
import {event4} from '../whatsapp-service/event4.mjs';
const dir=mkdtempSync(join(tmpdir(),'tf4-')),s=openStore(join(dir,'test.sqlite'),false,true);
try{
 const feed=delivery(s,createAI(s)),g='pape@g.us',a=s.addClient({name:'Papelería ficticia',groupId:g});
 applyDiaz(s,a);
 const state=()=>s.state(week().start);
 const ref='ZZZZ010101HZZZZZ00',time=Math.floor(Date.now()/1000);
 let i=0;
 function msg(sec,data,participant='client',fromMe=false){
  const m=event4({key:{id:'m'+(++i),remoteJid:g,participant,fromMe},messageTimestamp:time+sec,message:typeof data==='string'?{conversation:data}:data});
  return m&&feed(m);
 }
 const pdf=(name,caption='Act')=>({documentWithCaptionMessage:{message:{documentMessage:{mimetype:'application/pdf',fileName:name+'.pdf',caption}}}});
 msg(0,'BUENAS NOCHES UNA ACTA DE NACIMIENTO PORFA');
 msg(60,ref);msg(120,'S','other');msg(122,'V','third');
 msg(130,pdf(ref),'stranger');
 assert.equal(state().orders.length,1);assert.equal(state().review.length,0);
 assert.equal(state().orders[0].status,'solicitado');
 assert.equal(state().orders.filter(billable).length,0);
 assert.ok(msg(360,pdf(ref),'own',true).delivered);
 assert.equal(state().orders.filter(billable).length,1);assert.equal(state().orders[0].cents,4500);
 assert.ok(!JSON.stringify(state()).includes(ref));
 msg(400,ref);msg(415,'Acta de nacimiento');assert.ok(msg(480,pdf(ref),'own',true).delivered);
 assert.equal(state().orders.filter(billable).length,2);
 assert.equal(state().review.length,0);
 console.log('OK: saludo, petición, referencia antes o después, S/V, PDF con comentario Act, adjunto ajeno y datos minimizados.');
}finally{s.db.close();rmSync(dir,{recursive:true,force:true})}
