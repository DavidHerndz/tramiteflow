import {diaz} from './diaz.mjs';
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, chmodSync } from 'node:fs';
import { dirname } from 'node:path';

export const norm = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/\s+/g,' ');
const clean = s => String(s??'').trim();
export function mxDate(t=new Date()) {
  const p=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(t);
  return ['year','month','day'].map(k=>p.find(x=>x.type===k).value).join('-');
}
export function addDays(s,n) { const d=new Date(s+'T12:00:00Z'); d.setUTCDate(d.getUTCDate()+n); return d.toISOString().slice(0,10); }
export function week(d=mxDate()) { const day=new Date(d+'T12:00:00Z').getUTCDay(), start=addDays(d,-((day+1)%7)); return {start,end:addDays(start,6)}; }
export function money(v) { if(v===null||v===undefined||!/^\d{1,7}(?:\.\d{1,2})?$/.test(String(v))) throw Error('Importe inválido: usa hasta dos decimales.'); const [a,b='']=String(v).split('.'); return Number(a)*100+Number(b.padEnd(2,'0')); }
export function dateOK(v) { if(!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v+'T12:00:00Z'))||new Date(v+'T12:00:00Z').toISOString().slice(0,10)!==v) throw Error('Fecha inválida.'); return v; }
const positive=(v,max=9999)=>{ if(!Number.isSafeInteger(Number(v))||Number(v)<1||Number(v)>max) throw Error('Cantidad inválida.'); return Number(v); };
const label=v=>{v=clean(v); if(!v||v.length>120) throw Error('Nombre requerido (máximo 120 caracteres).'); return v; };
const servicesDefault=[
 ['CFE','cfe, recibo cfe, recibo de cfe, recibo de luz, recibos de luz'],
 ['Acta de nacimiento','acta de nacimiento, actas de nacimiento, nacimiento'],
 ['Acta de defunción','acta de defuncion, actas de defuncion, defuncion'],
 ['CURP','curp, curps'],
 ['Constancia de situación fiscal','constancia fiscal, constancias fiscales, constancia de situacion fiscal, constancias de situacion fiscal, csf'],
];
export function parseMessage(text,services){
  let t=norm(text).replace(/[¡!¿?.,;:]+$/g,'').trim();
  if(!t)return {kind:'ignore'};
  if(/\b(cancel[a-z]*|corrig[a-z]*|correccion|repetid[a-z]*|duplicad[a-z]*|cambi[a-z]*|no necesito|no quiero)\b/.test(t)) return {kind:'review',reason:'Posible cancelación o modificación'};
  if(/^(hola|buenos dias|buenas tardes|buenas noches|gracias|muchas gracias|ok|listo|listos|ya quedo|ya quedaron|entregado|entregados|recibido|perfecto|de acuerdo)[!. ]*$/.test(t))return {kind:'ignore'};
  const aliases=new Map();
  for(const s of services)for(const a of (s.aliases+','+s.name).split(',').map(norm).filter(Boolean)) {
    if(aliases.has(a)&&aliases.get(a)!==s.id) aliases.set(a,null); else if(!aliases.has(a)) aliases.set(a,s.id);
  }
  const original=t;
  t=t.replace(/^(hola[, ]+|buen dia[, ]+|buenos dias[, ]+|buenas tardes[, ]+|buenas noches[, ]+)?(?:tambien )?(?:¿?(?:me podrias ayudar a sacar|me apoyas con)|me puedes apoyar con|me ayudas con|me puedes hacer|necesito|quiero|solicito|me haces|me sacas|mandame|enviame)\s+/,'').replace(/[, ]+(?:por favor|porfa|gracias)$/,'').trim();
  const parts=t.split(/\s*,\s*|\s+y\s+|\s*\n\s*/);
  const result=new Map();
  for(const part of parts){
    const m=part.trim().match(/^(\d{1,3}|un|una|uno|dos|tres|cuatro|cinco)\s+(.+)$/);
    if(!m){ const id=aliases.get(part.trim()); if(id && parts.length===1 && original!==t) {result.set(id,1); continue;} return {kind:'review',reason:'No se reconoce una solicitud completa con cantidad explícita'}; }
    const qty=({un:1,una:1,uno:1,dos:2,tres:3,cuatro:4,cinco:5})[m[1]]??Number(m[1]);
    const id=aliases.get(m[2]);
    if(!id||!qty||qty>999)return {kind:'review',reason:'Trámite o cantidad no reconocidos'};
    result.set(id,(result.get(id)??0)+qty);
  }
  return {kind:'order',items:[...result].map(([serviceId,qty])=>({serviceId,qty}))};
}
export const billable=o=>o.status!=='cancelado'&&(!o.needs_pdf||o.status==='entregado');
export function openStore(path, demo=false, deliveries=false){
  mkdirSync(dirname(path),{recursive:true,mode:0o700});
  const db=new DatabaseSync(path); chmodSync(path,0o600);
  db.exec(`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;
  CREATE TABLE IF NOT EXISTS clients(id INTEGER PRIMARY KEY,name TEXT NOT NULL,group_id TEXT UNIQUE,active INTEGER NOT NULL DEFAULT 1);
  CREATE TABLE IF NOT EXISTS services(id INTEGER PRIMARY KEY,name TEXT NOT NULL UNIQUE,aliases TEXT NOT NULL DEFAULT '');
  CREATE TABLE IF NOT EXISTS rates(client_id INTEGER REFERENCES clients(id),service_id INTEGER REFERENCES services(id),cents INTEGER NOT NULL CHECK(cents>=0),PRIMARY KEY(client_id,service_id));
  CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY,group_id TEXT NOT NULL,source_id TEXT NOT NULL,client_id INTEGER NOT NULL REFERENCES clients(id),day TEXT NOT NULL,reason TEXT NOT NULL,state TEXT NOT NULL, UNIQUE(group_id,source_id));
  CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY,client_id INTEGER NOT NULL REFERENCES clients(id),service_id INTEGER NOT NULL REFERENCES services(id),day TEXT NOT NULL,qty INTEGER NOT NULL CHECK(qty>0),cents INTEGER NOT NULL CHECK(cents>=0),status TEXT NOT NULL DEFAULT 'solicitado',message_id INTEGER REFERENCES messages(id),origin TEXT NOT NULL DEFAULT 'manual');
  CREATE TABLE IF NOT EXISTS payments(id INTEGER PRIMARY KEY,client_id INTEGER NOT NULL REFERENCES clients(id),week_start TEXT NOT NULL,day TEXT NOT NULL,cents INTEGER NOT NULL CHECK(cents>0),note TEXT NOT NULL DEFAULT '');
  `);
  db.exec(`CREATE TABLE IF NOT EXISTS weekly_cuts(
    week_start TEXT PRIMARY KEY,prepared_at TEXT NOT NULL,source TEXT NOT NULL,
    closed_at TEXT,closed_total INTEGER,closed_qty INTEGER
  );`);
  for(const table of ['orders','messages']){
    if(!db.prepare('PRAGMA table_info('+table+')').all().some(c=>c.name==='billing_start'))db.exec('ALTER TABLE '+table+' ADD COLUMN billing_start TEXT');
    db.exec('CREATE INDEX IF NOT EXISTS '+table+'_billing_period ON '+table+'(billing_start,day)');
  }
  if(!db.prepare('PRAGMA table_info(orders)').all().some(c=>c.name==='pricing_pending'))db.exec('ALTER TABLE orders ADD COLUMN pricing_pending INTEGER NOT NULL DEFAULT 0 CHECK(pricing_pending IN (0,1))');
  db.exec(`
    CREATE INDEX IF NOT EXISTS orders_pending_price ON orders(client_id,service_id,pricing_pending);
    CREATE TRIGGER IF NOT EXISTS price_pending_after_insert AFTER INSERT ON rates BEGIN
      UPDATE orders SET cents=NEW.cents,pricing_pending=0 WHERE client_id=NEW.client_id AND service_id=NEW.service_id AND pricing_pending=1;
    END;
    CREATE TRIGGER IF NOT EXISTS price_pending_after_update AFTER UPDATE OF cents ON rates BEGIN
      UPDATE orders SET cents=NEW.cents,pricing_pending=0 WHERE client_id=NEW.client_id AND service_id=NEW.service_id AND pricing_pending=1;
    END;
  `);
  for(const [name,aliases] of servicesDefault) db.prepare('INSERT OR IGNORE INTO services(name,aliases) VALUES (?,?)').run(name,aliases);
  if(!db.prepare('PRAGMA table_info(orders)').all().some(c=>c.name==='needs_pdf'))db.exec('ALTER TABLE orders ADD COLUMN needs_pdf INTEGER NOT NULL DEFAULT 0');
  if(deliveries)for(const [name,,aliases] of diaz)db.prepare('INSERT OR IGNORE INTO services(name,aliases) VALUES(?,?)').run(name,aliases);
  const all=(q,...p)=>db.prepare(q).all(...p);
  const one=(q,...p)=>db.prepare(q).get(...p);
  const run=(q,...p)=>db.prepare(q).run(...p);
  const tx=fn=>{db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}};
  const clients=()=>all('SELECT id,name,group_id,active FROM clients ORDER BY name');
  const services=()=>all('SELECT * FROM services ORDER BY name');
  function billingStartFor(day,preferred){
    const original=week(dateOK(day)).start;
    let start=preferred||original;
    dateOK(start);if(week(start).start!==start||start<original)throw Error('Período de cobro inválido.');
    const closed=s=>!!one('SELECT closed_at FROM weekly_cuts WHERE week_start=? AND closed_at IS NOT NULL',s);
    if(closed(start)){
      const current=week(mxDate()).start;
      start=addDays(start,7);
      if(current>start)start=current;
      while(closed(start))start=addDays(start,7);
    }
    return start;
  }
  function state(start){
    dateOK(start); if(week(start).start!==start)throw Error('El período comienza en sábado.');
    const end=addDays(start,6);
    return {demo,period:{start,end},clients:clients(),services:services(),rates:all('SELECT * FROM rates'),
      orders:all('SELECT o.*,c.name AS client,s.name AS service FROM orders o JOIN clients c ON c.id=o.client_id JOIN services s ON s.id=o.service_id WHERE (o.billing_start=? OR (o.billing_start IS NULL AND o.day BETWEEN ? AND ?)) ORDER BY o.day DESC,o.id DESC',start,start,end),
      review:all("SELECT m.*,c.name AS client FROM messages m JOIN clients c ON c.id=m.client_id WHERE m.state='review' AND (m.billing_start=? OR (m.billing_start IS NULL AND m.day BETWEEN ? AND ?)) ORDER BY m.day DESC,m.id DESC",start,start,end),
      payments:all('SELECT p.*,c.name AS client FROM payments p JOIN clients c ON c.id=p.client_id WHERE week_start=? ORDER BY id DESC',start)};
  }
  function addClient({name,groupId=null}){
    return Number(run('INSERT INTO clients(name,group_id) VALUES (?,?)',label(name),groupId).lastInsertRowid);
  }
  function changeClient(id,{name,active}){const c=one('SELECT * FROM clients WHERE id=?',id);if(!c)throw Error('Papelería no encontrada.');run('UPDATE clients SET name=?,active=? WHERE id=?',label(name??c.name),active===undefined?c.active:(active?1:0),id);}
  function addService({name,aliases}){return run('INSERT INTO services(name,aliases) VALUES (?,?)',label(name),clean(aliases).slice(0,1000));}
  function changeService(id,{name,aliases}){
    const s=one('SELECT * FROM services WHERE id=?',id);if(!s)throw Error('Trámite no encontrado.');
    run('UPDATE services SET name=?,aliases=? WHERE id=?',label(name??s.name),clean(aliases??s.aliases).slice(0,1000),id);
  }
  function rate({clientId,serviceId,price}){
    if(!one('SELECT id FROM clients WHERE id=?',clientId)||!one('SELECT id FROM services WHERE id=?',serviceId))throw Error('Selecciona papelería y trámite válidos.');
    run('INSERT INTO rates VALUES (?,?,?) ON CONFLICT(client_id,service_id) DO UPDATE SET cents=excluded.cents',clientId,serviceId,money(price));
  }
  function addOrder({clientId,serviceId,qty,day=mxDate(),messageId=null,origin='manual',billingStart}){
    if(!one('SELECT id FROM clients WHERE id=? AND active=1',clientId))throw Error('Papelería inactiva o inexistente.');
    const r=one('SELECT cents FROM rates WHERE client_id=? AND service_id=?',clientId,serviceId);
    if(!one('SELECT id FROM services WHERE id=?',serviceId))throw Error('Trámite inexistente.');
    return run('INSERT INTO orders(client_id,service_id,day,qty,cents,message_id,origin,billing_start,pricing_pending,needs_pdf) VALUES (?,?,?,?,?,?,?,?,?,?)',clientId,serviceId,dateOK(day),positive(qty),r?.cents??0,messageId,origin,billingStartFor(day,billingStart),r?0:1,+deliveries);
  }
  function capture({groupId,sourceId,text,day=mxDate(),fromMe=false,parsed,tokens,receivedAt}){
    if(fromMe||typeof text!=='string'||!sourceId)return {ignored:true};
    const c=one('SELECT * FROM clients WHERE group_id=? AND active=1',groupId);if(!c)return {ignored:true};
    return tx(()=>{
      if(one('SELECT id FROM messages WHERE group_id=? AND source_id=?',groupId,sourceId))return {duplicate:true};
      const p=parsed||parseMessage(text,services());if(p.kind==='ignore')return {ignored:true};
      const missing=p.kind==='order'&&p.items.some(i=>!one('SELECT cents FROM rates WHERE client_id=? AND service_id=?',c.id,i.serviceId));
      const reason=missing?'Pedido registrado con tarifa pendiente':p.reason??'Pedido detectado';
      const status=p.kind==='review'?'review':'registered';
      const billingStart=billingStartFor(day);
      const id=Number(run('INSERT INTO messages(group_id,source_id,client_id,day,reason,state,billing_start) VALUES(?,?,?,?,?,?,?)',groupId,sourceId,c.id,dateOK(day),reason,status,billingStart).lastInsertRowid);
      if(deliveries&&parsed)run('INSERT INTO tf_reference VALUES(?,?,?)',id,receivedAt,tokens);
      if(status==='registered')for(const item of p.items)addOrder({clientId:c.id,...item,day,messageId:id,origin:'whatsapp',billingStart});
      return {status,reason,messageId:id,suggestedItems:[]};
    });
  }
  function resolve(id,{action,items=[]}){
    return tx(()=>{
      const m=one("SELECT * FROM messages WHERE id=? AND state='review'",id);if(!m)throw Error('La revisión ya fue resuelta o no existe.');
      if(action==='register'){
        if(!Array.isArray(items)||!items.length||items.length>30)throw Error('Proporciona al menos un trámite.');
        for(const i of items)addOrder({clientId:m.client_id,serviceId:i.serviceId,qty:i.qty,day:m.day,messageId:id,origin:'revisado',billingStart:m.billing_start||week(m.day).start});
      }else if(action!=='dismiss')throw Error('Acción inválida.');
      run('UPDATE messages SET state=? WHERE id=?',action==='register'?'registered':'dismissed',id);
    });
  }
  function setOrderStatus(id,status,deliveryDay=mxDate()){
    if(!['solicitado','entregado','cancelado'].includes(status))throw Error('Estado inválido.');
    const o=one('SELECT * FROM orders WHERE id=?',id);if(!o)throw Error('Pedido no encontrado.');
    const start=o.billing_start||week(o.day).start;
    if(o.needs_pdf){
      if(status===o.status)return;
      if(o.status==='entregado'){
        if(one('SELECT 1 FROM weekly_cuts WHERE week_start=? AND closed_at IS NOT NULL',start))throw Error('Entrega en corte cerrado.');
        const paid=one('SELECT sum(cents) n FROM payments WHERE client_id=? AND week_start=?',o.client_id,start).n||0;
        const total=state(start).orders.filter(x=>x.id!==id&&x.client_id===o.client_id&&billable(x)).reduce((n,x)=>n+x.qty*x.cents,0);
        if(total<paid)throw Error('Revisa primero los pagos del corte.');
      }
      const period=status==='entregado'?billingStartFor(deliveryDay):billingStartFor(o.day);
      run('UPDATE orders SET status=?,billing_start=? WHERE id=?',status,period,id);return;
    }
    if((status==='cancelado')!==(o.status==='cancelado')&&one('SELECT closed_at FROM weekly_cuts WHERE week_start=? AND closed_at IS NOT NULL',start))throw Error('El importe pertenece a un corte cerrado. No se puede cancelar ni restaurar.');
    if(status==='cancelado'&&o.status!=='cancelado'){
      const w={start,end:addDays(start,6)};const paid=one('SELECT COALESCE(SUM(cents),0) n FROM payments WHERE client_id=? AND week_start=?',o.client_id,w.start).n;
      const total=one("SELECT COALESCE(SUM(qty*cents),0) n FROM orders WHERE client_id=? AND (billing_start=? OR (billing_start IS NULL AND day BETWEEN ? AND ?)) AND status<>'cancelado' AND (needs_pdf=0 OR status='entregado')",o.client_id,w.start,w.start,w.end).n;
      if(total-o.qty*o.cents<paid)throw Error('La cancelación dejaría un saldo a favor; revisa primero los pagos.');
    }
    run('UPDATE orders SET status=? WHERE id=?',status,id);
  }
  function payment({clientId,start,amount,note=''}) {
    const cents=money(amount);if(cents<=0)throw Error('El pago debe ser mayor a cero.');
    const s=state(start), total=s.orders.filter(x=>x.client_id===Number(clientId)&&billable(x)).reduce((a,x)=>a+x.qty*x.cents,0);
    const paid=s.payments.filter(x=>x.client_id===Number(clientId)).reduce((a,x)=>a+x.cents,0);
    if(cents>total-paid)throw Error('El pago supera el saldo pendiente.');
    run('INSERT INTO payments(client_id,week_start,day,cents,note) VALUES (?,?,?,?,?)',clientId,start,mxDate(),cents,clean(note).slice(0,180));
  }
  if(demo&&!one('SELECT id FROM clients LIMIT 1')){
    tx(()=>{
      const names=['Papelería Centro','Gestiones Morelia','Trámites Express','Gestoría del Norte','Red Documental','Servicios Atlas','Gestiones del Bajío','Soluciones Prisma'];
      for(let j=0;j<names.length;j++){
        const id=addClient({name:names[j]});const sv=services();const w=week();
        const base=[80,95,110,25,20];
        for(let i=0;i<sv.length;i++){
          const cents=(base[i]+(j%4)*5)*100;
          run('INSERT INTO rates VALUES (?,?,?)',id,sv[i].id,cents);
          for(let k=0;k<4+(j+i)%3;k++){
            const d=addDays(w.start,Math.min(k,Math.max(0,Math.round((Date.parse(mxDate())-Date.parse(w.start))/86400000))));
            addOrder({clientId:id,serviceId:sv[i].id,qty:1+(i+j+k)%4,day:d,origin:'demo'});
          }
        }
        if(j===2||j===5)payment({clientId:id,start:w.start,amount:200,note:'Pago de muestra'});
      }
    });
  }
  return {db,state,clients,services,addClient,changeClient,addService,changeService,rate,addOrder,capture,resolve,setOrderStatus,payment};
}
