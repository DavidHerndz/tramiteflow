import {billable,mxDate,week,addDays,dateOK} from './core.mjs';
const ZONE='America/Mexico_City';
const localTime=t=>new Intl.DateTimeFormat('en-GB',{timeZone:ZONE,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(t);
const validStart=s=>{dateOK(s);if(week(s).start!==s)throw Error('El corte comienza en sábado.');return s;};
export function createCuts(store,{demo=false,clock=()=>new Date()}={}){
 const db=store.db;
 db.exec(`CREATE TABLE IF NOT EXISTS cut_settings(id INTEGER PRIMARY KEY CHECK(id=1),friday_time TEXT NOT NULL);
 INSERT OR IGNORE INTO cut_settings VALUES(1,'18:00');
 CREATE TABLE IF NOT EXISTS weekly_cut_lines(
  week_start TEXT NOT NULL REFERENCES weekly_cuts(week_start),
  order_id INTEGER NOT NULL REFERENCES orders(id),client_id INTEGER NOT NULL REFERENCES clients(id),
  client TEXT NOT NULL,service_id INTEGER NOT NULL REFERENCES services(id),service TEXT NOT NULL,
  day TEXT NOT NULL,qty INTEGER NOT NULL,cents INTEGER NOT NULL,status TEXT NOT NULL,
  PRIMARY KEY(week_start,order_id)
 );`);
 const schedule=()=>db.prepare('SELECT friday_time FROM cut_settings WHERE id=1').get().friday_time;
 const get=start=>db.prepare('SELECT * FROM weekly_cuts WHERE week_start=?').get(start);
 const due=(start,now=clock())=>{const friday=addDays(start,6),d=mxDate(now);return d>friday||(d===friday&&localTime(now)>=schedule());};
 const tx=fn=>{db.exec('BEGIN IMMEDIATE');try{const result=fn();db.exec('COMMIT');return result;}catch(e){db.exec('ROLLBACK');throw e;}};
 const writePrepare=(start,source)=>{
  db.prepare('INSERT OR IGNORE INTO weekly_cuts(week_start,prepared_at,source) VALUES (?,?,?)').run(start,clock().toISOString(),source);
 };
 function info(start){
  validStart(start);
  const cut=get(start);
  const closed=!!cut?.closed_at;
  return {status:closed?'closed':cut?'prepared':'open',preparedAt:cut?.prepared_at||null,closedAt:cut?.closed_at||null,source:cut?.source||null,
   fridayTime:schedule(),timezone:ZONE,canClose:!closed&&(due(start)||(demo&&start<=week(mxDate(clock())).start)),eligible:due(start),
   total:cut?.closed_total??null,qty:cut?.closed_qty??null,
   orders:closed?db.prepare('SELECT order_id id,client_id,client,service_id,service,day,qty,cents,status,week_start billing_start FROM weekly_cut_lines WHERE week_start=? ORDER BY client,service,order_id').all(start):[]};
 }
 function prepare(start){
  validStart(start);if(start>week(mxDate(clock())).start)throw Error('No puedes preparar un período futuro.');
  writePrepare(start,'manual');return info(start);
 }
 function prepareDue(){
  const w=week(mxDate(clock())).start;
  const candidates=new Set([w]);
  for(const row of db.prepare('SELECT DISTINCT day,billing_start FROM orders UNION SELECT DISTINCT day,billing_start FROM messages').all())candidates.add(row.billing_start||week(row.day).start);
  for(const start of candidates){if(start<=w&&due(start))writePrepare(start,'auto');}
 }
 function changeTime(time){
  if(typeof time!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))throw Error('Introduce una hora válida HH:MM.');
  db.prepare('UPDATE cut_settings SET friday_time=? WHERE id=1').run(time);
  prepareDue();return {fridayTime:time,message:'Horario de preparación actualizado.'};
 }
 function close(start,confirm){
  validStart(start);
  if(confirm!==true)throw Error('Confirma que los pedidos y la cobertura fueron revisados.');
  if(!info(start).canClose)throw Error('El corte aún no llegó a su horario de cierre o ya está cerrado.');
  return tx(()=>{
   const s=store.state(start);
   if(s.review.length)throw Error('Resuelve los '+s.review.length+' mensajes pendientes antes de cerrar.');
   const valid=s.orders.filter(billable);
   if(valid.some(o=>o.pricing_pending))throw Error('Existen trámites sin tarifa. Configura sus precios antes de cerrar.');
   if(!valid.length)throw Error('No hay pedidos facturables para cerrar este corte.');
   let total=0,qty=0;
   for(const o of valid){total+=o.qty*o.cents;qty+=o.qty;}
   if(!Number.isSafeInteger(total)||!Number.isSafeInteger(qty))throw Error('Importe o cantidad demasiado grande.');
   writePrepare(start,'manual');
   const line=db.prepare('INSERT INTO weekly_cut_lines(week_start,order_id,client_id,client,service_id,service,day,qty,cents,status) VALUES(?,?,?,?,?,?,?,?,?,?)');
   for(const o of valid)line.run(start,o.id,o.client_id,o.client,o.service_id,o.service,o.day,o.qty,o.cents,o.status);
   db.prepare('UPDATE weekly_cuts SET closed_at=?,closed_total=?,closed_qty=? WHERE week_start=? AND closed_at IS NULL').run(clock().toISOString(),total,qty,start);
   return {...info(start),message:'Corte cerrado: '+qty+' trámites. Los importes quedan protegidos.'};
  });
 }
 return {info,prepare,prepareDue,changeTime,close};
}
