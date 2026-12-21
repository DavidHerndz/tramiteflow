import {staff} from './staff.mjs';
import {createHmac,randomBytes} from 'node:crypto';
import {mxDate} from './core.mjs';
import {parse4,pdfHint} from './orders4.mjs';
export function delivery(store,ai){
 const db=store.db;
 db.exec(`CREATE TABLE IF NOT EXISTS tf_reference(mid INTEGER PRIMARY KEY, at_ms INTEGER, tokens TEXT);
 CREATE TABLE IF NOT EXISTS tf_owner(mid INTEGER PRIMARY KEY,sender TEXT);
 CREATE INDEX IF NOT EXISTS owner_idx ON tf_owner(sender);
 CREATE TABLE IF NOT EXISTS tf_data(g TEXT,source TEXT,mid INTEGER,PRIMARY KEY(g,source));
 CREATE TABLE IF NOT EXISTS tf_pdf(client INTEGER,source TEXT,at_ms INTEGER,digest TEXT,oid INTEGER,note TEXT,PRIMARY KEY(client,source));
 CREATE TABLE IF NOT EXISTS tf_secret(id INTEGER PRIMARY KEY,secret BLOB);
 CREATE INDEX IF NOT EXISTS pdf_digest ON tf_pdf(client,digest);`);
 db.prepare('INSERT OR IGNORE INTO tf_secret VALUES(1,?)').run(randomBytes(32));
 const key=db.prepare('SELECT secret FROM tf_secret').get().secret;
 const cache=new Map();
 const team=staff(db,key);
 function ingest(m){
  const {groupId,sourceId,at}=m;
  const c=db.prepare('SELECT id,name FROM clients WHERE active=1 AND group_id=?').get(groupId);
  if(!c||!sourceId||!Number.isFinite(at?.getTime()))return {ignored:true};
  const hash=v=>createHmac('sha256',key).update(groupId+'|'+v).digest('hex');
  const ts=at.getTime(),day=mxDate(at);
  const role=team.check(m,c);
  if(role==='skip'||role==='employee'&&!m.pdf)return {ignored:true};
  if(role==='client'){
   if(m.pdf||typeof m.text!=='string')return {ignored:true};
   if(db.prepare('SELECT 1 FROM messages WHERE group_id=? AND source_id=?').get(groupId,sourceId))return {duplicate:true};
   const parsed=parse4(m.text,store.services());
   const owner=m.sender?hash(m.sender):null;
   const refs=(parsed.refs||[]).map(hash);
   const last=cache.get(owner);
   if(parsed.kind==='ignore'){
    if(owner&&refs.length){
     const candidates=db.prepare(`SELECT DISTINCT r.mid,r.tokens FROM tf_reference r
      JOIN tf_owner a ON a.mid=r.mid JOIN orders o ON o.message_id=r.mid
      WHERE a.sender=? AND o.client_id=? AND o.needs_pdf=1 AND o.status='solicitado'
      AND r.at_ms BETWEEN ? AND ?`).all(owner,c.id,ts-600000,ts);
     if(db.prepare('SELECT 1 FROM tf_data WHERE g=? AND source=?').get(groupId,sourceId))return {duplicate:true};
     if(candidates.length===1){
      const row=candidates[0];
      const tokens=[...new Set([...JSON.parse(row.tokens),...refs])];
      db.prepare('UPDATE tf_reference SET tokens=? WHERE mid=?').run(JSON.stringify(tokens),row.mid);
      db.prepare('INSERT INTO tf_data VALUES(?,?,?)').run(groupId,sourceId,row.mid);
      return {ignored:true};
     }
     if(candidates.length>1)return {ignored:true};
     if(cache.size>=500)cache.delete(cache.keys().next().value);
     cache.set(owner,{ts,refs,sourceId});
    }
    return {ignored:true};
   }
   if(owner)cache.delete(owner);
   const before=last&&ts>=last.ts&&ts-last.ts<=120000;
   if(before)refs.push(...last.refs);
   const r=ai.capture({...m,parsed,day,tokens:JSON.stringify(refs),receivedAt:ts});
   if(owner&&r.messageId){
    db.prepare('INSERT INTO tf_owner VALUES(?,?)').run(r.messageId,owner);
    if(before)db.prepare('INSERT OR IGNORE INTO tf_data VALUES(?,?,?)').run(groupId,last.sourceId,r.messageId);
   }
   return r;
  }
  if(!m.pdf||(m.fromMe!==true&&role!=='employee'))return {ignored:true};
  const {filename='',caption='',quote='',digest=''}=m.pdf;
  const sv=store.services(),hints=[filename,caption].filter(Boolean).map(x=>pdfHint(x,sv));
  const refs=hints.flatMap(h=>h.refs).map(hash);
  const types=hints.filter(h=>h.id||h.family);
  const digestKey=digest?hash(digest):null;
  db.exec('BEGIN IMMEDIATE');
  try{
   if(db.prepare('SELECT 1 FROM tf_pdf WHERE client=? AND (source=? OR digest=?)').get(c.id,sourceId,digestKey)){
    db.exec('ROLLBACK');return {duplicate:true};
   }
   const rows=db.prepare(`SELECT o.*,m.source_id,s.name,r.tokens,r.at_ms FROM orders o
    JOIN messages m ON o.message_id=m.id JOIN tf_reference r ON r.mid=m.id JOIN services s ON s.id=o.service_id
    WHERE m.group_id=? AND o.client_id=? AND o.needs_pdf=1 AND o.status='solicitado' AND r.at_ms<=?`).all(groupId,c.id,ts);
   const match=rows.filter(o=>{
    if(quote&&quote!==o.source_id)return false;
    if(!quote&&!types.length)return false;
    if(!quote&&!types.length&&refs.length&&!refs.some(v=>JSON.parse(o.tokens).includes(v)))return false;
    if(!types.every(h=>h.id?h.id===o.service_id:h.family==='act'?/^Acta de /i.test(o.name):/\bRFC\b/i.test(o.name)))return false;
    if(refs.length&&!refs.every(r=>JSON.parse(o.tokens).includes(r)))return false;
    if(!quote&&!refs.length&&hints.some(h=>h.unknown)&&!caption)return false;
    return true;
   });
   let oid=null;
   if(match.length===1){
    const o=match[0];
    oid=o.id;
    if(o.qty>1){
     db.prepare('UPDATE orders SET qty=qty-1 WHERE id=?').run(oid);
     oid=Number(db.prepare(`INSERT INTO orders(client_id,service_id,day,qty,cents,message_id,origin,billing_start,pricing_pending,needs_pdf)
      SELECT client_id,service_id,day,1,cents,message_id,origin,billing_start,pricing_pending,1 FROM orders WHERE id=?`).run(oid).lastInsertRowid);
    }
    store.setOrderStatus(oid,'entregado',day);
   }
   const note=oid?'':match.length?'Varios pedidos coinciden':'Sin coincidencia segura';
   db.prepare('INSERT INTO tf_pdf VALUES(?,?,?,?,?,?)').run(c.id,sourceId,ts,digestKey,oid,note);
   db.exec('COMMIT');
   return {delivered:oid,messageId:oid||-1,unmatched:!oid};
  }catch(e){db.exec('ROLLBACK');throw e}
 };
 return Object.assign(ingest,{team});
}
