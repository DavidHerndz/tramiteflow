import assert from 'node:assert/strict';
import {cpSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {DatabaseSync} from 'node:sqlite';
const tmp=mkdtempSync(join(tmpdir(),'tf-auth-test-'));
const probe=createServer();await new Promise((ok,err)=>probe.listen(0,'127.0.0.1',ok).on('error',err));
const port=probe.address().port;await new Promise(ok=>probe.close(ok));
const url='http://127.0.0.1:'+port;
const adminPassword='Prueba-Admin-2026-no-real',auxPassword='Prueba-Auxiliar-2026-no-real';
let child;
try{
 cpSync(dirname(fileURLToPath(import.meta.url)),join(tmp,'panel'),{recursive:true});
 child=spawn(process.execPath,[join(tmp,'panel','server.mjs'),'--demo'],{env:{...process.env,PORT:String(port)},stdio:['ignore','pipe','pipe']});
 let logs='';child.stdout.on('data',d=>logs+=d);child.stderr.on('data',d=>logs+=d);
 const until=Date.now()+15000;
 while(!/primer administrador\): [a-f0-9]{64}/.test(logs)&&Date.now()<until){if(child.exitCode!==null)throw Error(logs);await new Promise(r=>setTimeout(r,80));}
 const code=logs.match(/primer administrador\): ([a-f0-9]{64})/)?.[1];assert.ok(code,'No apareció el código inicial: '+logs);
 async function call(path,{data,cookie,origin=url,expected=200}={}){
  const opts={redirect:'manual',headers:{}};
  if(cookie)opts.headers.Cookie=cookie;
  if(data!==undefined){opts.method='POST';opts.headers['Content-Type']='application/json';if(origin)opts.headers.Origin=origin;opts.body=JSON.stringify(data);}
  const r=await fetch(url+path,opts);assert.equal(r.status,expected,path+': '+r.status);
  const b=r.headers.get('content-type')?.includes('application/json')?await r.json():await r.text();
  return {b,cookie:r.headers.get('set-cookie')?.split(';')[0],headers:r.headers};
 }
 assert.equal((await call('/',{expected:303})).headers.get('location'),'/login');
 assert.equal((await call('/auth/status')).b.setupRequired,true);
 await call('/api/state',{expected:401});await call('/api/payment',{data:{},expected:401});
 await call('/auth/setup',{data:{code:'incorrecto'},expected:403});
 await call('/auth/setup',{data:{code,username:'admin',name:'Admin',password:adminPassword},origin:'https://example.invalid',expected:403});
 const setup=await call('/auth/setup',{data:{code,username:'admin',name:'Admin',password:adminPassword}});
 assert.match(setup.headers.get('set-cookie'),/HttpOnly; SameSite=Strict/);const admin=setup.cookie;
 assert.equal((await call('/auth/status')).b.setupRequired,false);
 await call('/auth/setup',{data:{code,username:'otro',name:'Otro',password:adminPassword},expected:403});
 await call('/auth/login',{data:{username:'admin',password:'incorrecta'},expected:401});
 let s=(await call('/api/state',{cookie:admin})).b;assert.equal(s.user.role,'admin');assert.ok(s.groups.length>100);assert.equal(s.accounts.length,1);
 await call('/api/user-create',{cookie:admin,data:{username:'aux',name:'Auxiliar',role:'auxiliar',password:auxPassword}});
 s=(await call('/api/state',{cookie:admin})).b;const aux=s.accounts.find(x=>x.username==='aux');assert.ok(aux);
 const a=(await call('/auth/login',{data:{username:'aux',password:auxPassword}})).cookie;
 const v=(await call('/api/state',{cookie:a})).b;assert.equal(v.user.role,'auxiliar');assert.equal(v.groups.length,0);assert.equal(v.accounts.length,0);assert.equal(v.audit.length,0);
 for(const path of ['/api/rates','/api/group','/api/wa-connect','/api/cut-close','/api/user-create','/api/user-update','/api/ai-enable','/api/services'])await call(path,{cookie:a,data:{},expected:403});
 const client=v.clients.find(c=>c.active),service=v.services[0];
 await call('/api/orders',{cookie:a,data:{clientId:client.id,serviceId:service.id,qty:1,day:v.today}});
 let after=(await call('/api/state',{cookie:a})).b;
 assert.equal(after.orders.length,v.orders.length+1);
 const order=after.orders.find(o=>o.id===Math.max(...after.orders.map(x=>x.id)));
 await call('/api/order-status',{cookie:a,data:{id:order.id,status:'entregado'}});
 await call('/api/payment',{cookie:a,data:{clientId:client.id,start:v.period.start,amount:0.01,note:'Prueba'}});
 await call('/api/statement-submit',{cookie:a,data:{},expected:403});
 assert.equal((await call('/api/state',{cookie:a})).b.statements,null);
 await call('/api/cut-close',{cookie:admin,data:{start:v.period.start,confirm:true}});
 const statementState=(await call('/api/state',{cookie:admin})).b.statements;
 assert.equal(statementState.closed,true);
 const choice=statementState.items.find(i=>i.eligible);
 assert.ok(choice);
 assert.match((await call('/app.webmanifest')).b,/tf512/);
 const route='/api/pdf?start='+v.period.start+'&id='+choice.id;
 await call(route,{expected:401});await call(route,{cookie:a,expected:403});
 assert.match((await call(route,{cookie:admin})).b,/^%PDF/);
 await call('/api/backup',{cookie:a,data:{},expected:403});
 assert.match((await call('/api/backup',{cookie:admin,data:{}})).b.message,/manual-/);
 assert.ok((await call('/api/state',{cookie:admin})).b.ops.debts.length);
 const simulation=await call('/api/statement-submit',{cookie:admin,data:{start:v.period.start,selection:[{id:choice.id,hash:choice.hash}],confirm:true}});
 assert.equal(simulation.b.results[0].state,'simulated');
 await call('/api/statement-submit',{cookie:admin,data:{start:v.period.start,selection:[{id:choice.id,hash:choice.hash}],confirm:true},expected:400});

 await call('/api/orders',{cookie:a,data:{},origin:null,expected:403});
 await call('/api/user-update',{cookie:admin,data:{id:s.user.id,name:'Admin',role:'auxiliar',active:false},expected:400});
 await call('/api/user-update',{cookie:admin,data:{id:aux.id,name:'Auxiliar',role:'auxiliar',active:false}});
 await call('/api/state',{cookie:a,expected:401});
 await call('/auth/login',{data:{username:'aux',password:auxPassword},expected:401});
 await call('/api/user-update',{cookie:admin,data:{id:aux.id,name:'Auxiliar',role:'auxiliar',active:true}});
 const a2=(await call('/auth/login',{data:{username:'aux',password:auxPassword}})).cookie;
 await call('/auth/password',{cookie:a2,data:{oldPassword:auxPassword,password:'Prueba-Cambio-2026-no-real'}});
 await call('/api/state',{cookie:a2,expected:401});
 const a3=(await call('/auth/login',{data:{username:'aux',password:'Prueba-Cambio-2026-no-real'}})).cookie;
 await call('/api/user-reset',{cookie:admin,data:{id:aux.id,password:auxPassword}});
 await call('/api/state',{cookie:a3,expected:401});
 s=(await call('/api/state',{cookie:admin})).b;
 assert.ok(s.audit.some(x=>x.actor==='aux'&&x.action==='/api/payment'));
 const db=new DatabaseSync(join(tmp,'data','panel-demo.sqlite'),{readOnly:true});
 const users=db.prepare('SELECT * FROM tf_users').all();
 assert.equal(users.length,2);assert.ok(users.every(x=>x.password_hash.length===64&&x.salt.length===32));
 assert.ok(!JSON.stringify(users).includes(adminPassword)&&!JSON.stringify(users).includes(auxPassword));
 const sessions=db.prepare('SELECT token_hash FROM tf_sessions').all();
 assert.ok(!sessions.some(x=>admin.includes(x.token_hash)));db.close();
 await call('/auth/logout',{cookie:admin,data:{}});await call('/api/state',{cookie:admin,expected:401});
 console.log('OK: alta inicial privada, inicio de sesión, cookies, bloqueo de API, permisos del auxiliar, pedidos/pagos, revocación, contraseñas protegidas y bitácora.');
}finally{
 if(child&&child.exitCode===null){const done=new Promise(ok=>child.once('exit',ok));child.kill('SIGTERM');await done;}
 rmSync(tmp,{recursive:true,force:true});
}
