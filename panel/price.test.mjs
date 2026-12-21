import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openStore,week} from './core.mjs';
import {createAI} from './ai.mjs';
import {createCuts} from './cuts.mjs';
import {createMassManager} from './mass.mjs';
import {recoverDetectedOrders} from './price.mjs';
const dir=mkdtempSync(join(tmpdir(),'tf-pricing-'));
try{
 const s=openStore(join(dir,'test.sqlite')),a=createAI(s),cuts=createCuts(s,{demo:true}),mass=createMassManager(s),w=week();
 const c=s.addClient({name:'Papelería prueba',groupId:'g'}),curp=s.services().find(x=>x.name==='CURP'),acta=s.services().find(x=>x.name==='Acta de nacimiento');
 s.rate({clientId:c,serviceId:acta.id,price:80});
 const result=a.capture({groupId:'g',sourceId:'mixed',text:'2 CURP y 3 actas de nacimiento'});
 assert.equal(result.status,'registered');
 let state=s.state(w.start);
 assert.equal(state.orders.length,2);assert.equal(state.review.length,0);
 assert.equal(state.orders.find(o=>o.service_id===curp.id).pricing_pending,1);
 assert.equal(state.orders.reduce((n,o)=>n+o.qty*o.cents,0),24000);
 assert.throws(()=>cuts.close(w.start,true),/sin tarifa/i);
 assert.equal(a.capture({groupId:'g',sourceId:'mixed',text:'2 CURP'}).duplicate,true);
 // New individual/bulk rates fill unpriced orders and then freeze their price.
 mass.bulkRates({clientIds:[c],prices:[{serviceId:curp.id,price:'25'}]});
 state=s.state(w.start);
 assert.equal(state.orders.find(o=>o.service_id===curp.id).pricing_pending,0);
 assert.equal(state.orders.find(o=>o.service_id===curp.id).cents,2500);
 s.rate({clientId:c,serviceId:curp.id,price:'99'});
 assert.equal(s.state(w.start).orders.find(o=>o.service_id===curp.id).cents,2500);
 // Recover an old deterministic review, but not an AI-generated proposal.
 const cfe=s.services().find(x=>x.name==='CFE');
 const insert=s.db.prepare("INSERT INTO messages(group_id,source_id,client_id,day,reason,state,billing_start) VALUES(?,?,?,?,?,'review',?)");
 const m1=Number(insert.run('g','old-rule',c,w.start,'Tarifa pendiente',w.start).lastInsertRowid);
 const m2=Number(insert.run('g','old-ai',c,w.start,'Tarifa pendiente',w.start).lastInsertRowid);
 const suggest=s.db.prepare("INSERT INTO ai_suggestions(message_id,status,kind,items_json,model,updated) VALUES(?,'ready','pedido',?,?,?)");
 for(const [id,model] of [[m1,'reglas'],[m2,'qwen2.5:1.5b']])suggest.run(id,JSON.stringify([{serviceId:cfe.id,qty:2}]),model,new Date().toISOString());
 assert.equal(recoverDetectedOrders(s).recovered,1);
 assert.equal(recoverDetectedOrders(s).recovered,0);
 state=s.state(w.start);
 assert.equal(state.review.length,1);
 assert.equal(state.orders.find(o=>o.message_id===m1).pricing_pending,1);
 s.resolve(m2,{action:'dismiss'});
 s.rate({clientId:c,serviceId:cfe.id,price:0});
 assert.equal(s.state(w.start).orders.find(o=>o.service_id===cfe.id).pricing_pending,0);
 assert.equal(cuts.close(w.start,true).total,29000);
 s.db.close();
 console.log('OK: registro inmediato, cantidades sin tarifa, precio automático por lote, precio histórico, recuperación sin duplicados, cero legítimo y protección del corte.');
}finally{rmSync(dir,{recursive:true,force:true});}
