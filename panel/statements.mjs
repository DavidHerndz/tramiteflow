import {createHash} from 'node:crypto';
import {addDays,week,dateOK} from './core.mjs';
const currency=c=>new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}).format(c/100);
const label=d=>new Date(d+'T12:00:00Z').toLocaleDateString('es-MX',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const digest=s=>createHash('sha256').update(s).digest('hex');
const clean=v=>String(v??'').replace(/[\r\n\x00-\x1f\x7f]/g,' ').trim();
export function createStatements(store,cuts,{demo=false,live=false,pilot=false,brand=()=>'TRÁMITEFLOW',testSend=false,connection=()=>({connected:false,groups:[]}),sendText=async()=>{throw Error('Sin transporte.')}}={}){
 const db=store.db;
 db.exec(`CREATE TABLE IF NOT EXISTS statement_sends(
  week_start TEXT NOT NULL REFERENCES weekly_cuts(week_start),
  client_id INTEGER NOT NULL REFERENCES clients(id),
  destination TEXT NOT NULL, message_hash TEXT NOT NULL,
  total INTEGER NOT NULL, paid INTEGER NOT NULL, balance INTEGER NOT NULL,
  actor TEXT NOT NULL, created_at TEXT NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('sending','submitted','uncertain','simulated')),
  finished_at TEXT, message_id TEXT,
  PRIMARY KEY(week_start,client_id)
 );`);
 const valid=s=>{dateOK(s);if(week(s).start!==s)throw Error('El período inicia en sábado.');return s;};
 function list(start){
  valid(start);const cut=cuts.info(start);
  const mode=demo?'demo':testSend?'test':live?'live':'manual';
  if(cut.status!=='closed')return {mode,closed:false,items:[]};
  const clients=new Map(store.clients().map(c=>[c.id,c]));
  const conn=connection(),groupMap=new Map(conn.groups.map(g=>[g.id,g]));
  const records=new Map(db.prepare('SELECT client_id,state,created_at,finished_at,total,paid,balance,actor FROM statement_sends WHERE week_start=?').all(start).map(r=>[r.client_id,r]));
  const pays=new Map();
  for(const p of store.state(start).payments)pays.set(p.client_id,(pays.get(p.client_id)||0)+p.cents);
  const entries=new Map();
  for(const o of cut.orders){
   if(o.status==='cancelado')continue;
   let e=entries.get(o.client_id);
   if(!e){e={id:o.client_id,name:o.client,qty:0,total:0,lines:new Map()};entries.set(o.client_id,e);}
   const k=String(o.service_id)+':'+o.cents;
   const line=e.lines.get(k)||{service:o.service,cents:o.cents,qty:0};
   line.qty+=o.qty;e.lines.set(k,line);e.qty+=o.qty;e.total+=o.qty*o.cents;
  }
  const items=[...entries.values()].map(e=>{
   const client=clients.get(e.id),group=client?.active&&client.group_id?groupMap.get(client.group_id):null;
   const paid=pays.get(e.id)||0,balance=e.total-paid,prior=records.get(e.id);
   const lines=[...e.lines.values()].sort((a,b)=>a.service.localeCompare(b.service,'es')||a.cents-b.cents);
   const text=[(pilot?'PRUEBA · ':'')+brand()+' · CORTE SEMANAL','Papelería: '+clean(e.name),'Período: '+label(start)+' – '+label(addDays(start,6)),'',
      ...lines.map(l=>l.qty+' × '+clean(l.service)+' · '+currency(l.cents)+' = '+currency(l.qty*l.cents)),
      '','Total de trámites: '+e.qty,'Total: '+currency(e.total),'Pagos registrados: '+currency(paid),'Saldo pendiente: '+currency(balance),'','Gracias por su preferencia.'].join('\n');
   const destination=demo?'demo:'+e.id:group?.id||null;
   const destinationName=demo?'Grupo ficticio · '+e.name:group?.name||null;
   const hash=digest(JSON.stringify([start,e.id,destination,destinationName,text]));
   let reason='';
   if(prior)reason=prior.state==='sending'||prior.state==='uncertain'?'Verifica el grupo antes de cualquier reenvío.':'Ya registrado para este corte.';
   else if(balance<=0)reason='Sin saldo pendiente.';
   else if(!demo&&!testSend&&!live)reason='Envío directo deshabilitado.';
   else if(!demo&&(!conn.connected||!destination))reason='Grupo no disponible o no autorizado.';
   else if(pilot&&destinationName!=='TF PRUEBA')reason='Solo se permite el grupo TF PRUEBA.';
   else if(Buffer.byteLength(text)>12000)reason='Desglose demasiado largo; copia el mensaje manualmente.';
   return {id:e.id,name:e.name,qty:e.qty,total:e.total,paid,balance,destinationName,hash,text,reason,eligible:!reason,
      state:prior?.state||'pending',sentAt:prior?.finished_at||prior?.created_at||null,sentBalance:prior?.balance??null,actor:prior?.actor||null,
      // The server alone uses the group ID to send.
      _destination:destination};
  }).sort((a,b)=>a.name.localeCompare(b.name,'es'));
  return {mode,closed:true,items};
 }
 const state=start=>{const s=list(start);return {...s,items:s.items.map(({_destination,...x})=>x)};};
 let busy=false;
 async function submit({start,selection,confirm},actor){
  if(confirm!==true)throw Error('Confirma los destinatarios y los importes.');
  if(!demo&&!testSend&&!live)throw Error('Envío directo deshabilitado en esta instalación.');
  if(!Array.isArray(selection)||!selection.length||selection.length>(demo?500:1))throw Error(demo?'Selecciona hasta 500 papelerías ficticias.':'Confirma un grupo por vez.');
  if(busy)throw Error('Ya hay un envío en curso. Espera a que termine.');
  busy=true;
  try{
   const initial=list(start);
   if(!initial.closed)throw Error('Cierra el corte antes de preparar envíos.');
   const items=new Map(initial.items.map(x=>[x.id,x])),seen=new Set();
   for(const x of selection){
    if(!x||!Number.isSafeInteger(x.id)||seen.has(x.id))throw Error('Selección inválida.');
    const row=items.get(x.id);
    if(!row?.eligible||x.hash!==row.hash)throw Error('La cuenta, grupo o saldo cambió, o ya se registró. Actualiza la vista previa.');
    seen.add(x.id);
   }
   const output=[];
   for(const x of selection){
    // Recalculate immediately before claiming (a payment or the group might have changed).
    const row=demo?items.get(x.id):list(start).items.find(r=>r.id===x.id);
    if(!row?.eligible||row.hash!==x.hash){output.push({id:x.id,state:'skipped'});continue;}
    const at=new Date().toISOString();
    const result=db.prepare(`INSERT OR IGNORE INTO statement_sends(week_start,client_id,destination,message_hash,total,paid,balance,actor,created_at,state)
       VALUES(?,?,?,?,?,?,?,?,?,?)`).run(start,row.id,row._destination,row.hash,row.total,row.paid,row.balance,String(actor).slice(0,80),at,demo?'simulated':'sending');
    if(!result.changes){output.push({id:x.id,state:'skipped'});continue;}
    if(demo){db.prepare('UPDATE statement_sends SET finished_at=? WHERE week_start=? AND client_id=?').run(at,start,row.id);output.push({id:x.id,state:'simulated'});continue;}
    // No retry after attempting external delivery: transport failures can be ambiguous.
    try{
     const messageId=await sendText(row._destination,row.text,row.destinationName);
     if(typeof messageId!=='string'||!messageId)throw Error('Transporte sin identificador.');
     db.prepare("UPDATE statement_sends SET state='submitted',finished_at=?,message_id=? WHERE week_start=? AND client_id=?").run(new Date().toISOString(),messageId.slice(0,160),start,row.id);
     output.push({id:x.id,state:'submitted'});
    }catch{
     db.prepare("UPDATE statement_sends SET state='uncertain',finished_at=? WHERE week_start=? AND client_id=?").run(new Date().toISOString(),start,row.id);
     output.push({id:x.id,state:'uncertain'});
    }
   }
   const count=output.filter(x=>x.state==='simulated'||x.state==='submitted').length;
   return {results:output,message:demo?count+' cuentas simuladas. No se enviaron mensajes reales.':output[0]?.state==='submitted'?'Mensaje presentado al transporte. Comprueba el grupo; no equivale a confirmación de entrega.':'Resultado incierto o cuenta modificada. Comprueba el grupo antes de enviar otra vez.'};
  }finally{busy=false;}
 }
 return {state,submit};
}
