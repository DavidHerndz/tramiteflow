import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {openStore,week} from './core.mjs';
import {createAuth} from './auth.mjs';
import {createCuts} from './cuts.mjs';
import {createStatements} from './statements.mjs';
import {operations,restore} from './ops.mjs';
import {pdf} from './pdf.mjs';
const dir=mkdtempSync(join(tmpdir(),'tf-ops-')),file=join(dir,'panel.sqlite');
let s=openStore(file);
try{
 const auth=createAuth(s.db,{});auth.setup({code:auth.setupCode(),username:'admin',name:'Prueba',password:'Prueba-solamente-1824'},{headers:{},socket:{}},{setHeader(){}});
 const cuts=createCuts(s,{demo:true}),o=operations(s.db,dir,'local');
 const id=s.addClient({name:'Trámites Express',groupId:'123@g.us'}),start=week().start;
 const rows=[[17,90],[13,105],[11,120],[11,30],[17,35]];
 for(const [i,[qty,price]] of rows.entries()){
  const serviceId=s.services()[i].id;
  s.rate({clientId:id,serviceId,price});s.addOrder({clientId:id,serviceId,qty});
 }
 cuts.close(start,true);s.payment({clientId:id,start,amount:200});
 o.rename('Negocio de prueba');o.incident();o.daily();assert.equal(o.state().error,false);
 let group='Otro',calls=0;
 const st=createStatements(s,cuts,{testSend:true,pilot:true,brand:o.brand,connection:()=>({connected:true,groups:[{id:'123@g.us',name:group}]}),sendText:async()=>{calls++;return 'simulado'}});
 assert.equal(st.state(start).items[0].eligible,false);
 group='TF PRUEBA';const x=st.state(start).items[0];
 assert.equal(x.qty,69);assert.equal(x.balance,494000);assert.equal(x.total,514000);
 assert.match(x.text,/Negocio de prueba/);assert.equal(o.state().debts[0].balance,x.balance);
 const out=pdf(x.text,true);assert.ok(out.toString().startsWith('%PDF'));
 if(process.env.TF_SAMPLE)writeFileSync(process.env.TF_SAMPLE,out);
 const req={selection:[{id,hash:x.hash}],confirm:true,start};
 await st.submit(req,'admin');await assert.rejects(()=>st.submit(req,'admin'));assert.equal(calls,1);
 const name=o.manual();s.payment({clientId:id,start,amount:4940});assert.equal(o.state().debts.length,0);
 s.db.close();s=null;
 assert.throws(()=>restore(file,dir,'production',name));
 restore(file,dir,'local',name);
 s=openStore(file);assert.equal(operations(s.db,dir,'local').state().debts[0].balance,494000);
 assert.equal(s.db.prepare('SELECT count(*) n FROM tf_sessions').get().n,0);
 console.log('OK · 69 trámites, abonos, saldo, PDF, piloto simulado, copia, restauración y sesiones.');
}finally{s?.db.close();rmSync(dir,{recursive:true,force:true})}
