// A fresh production database must be explicitly activated after setup.
export function createCaptureGate(store,{production=false,clock=()=>new Date()}={}){
 const db=store.db;
 db.exec(`CREATE TABLE IF NOT EXISTS capture_activation(
  id INTEGER PRIMARY KEY CHECK(id=1), starts_at INTEGER NOT NULL, actor TEXT NOT NULL
 );`);
 const read=()=>db.prepare('SELECT starts_at,actor FROM capture_activation WHERE id=1').get();
 const state=()=>{
   const row=read();
   return {production,active:!production||!!row,startsAt:row?new Date(row.starts_at).toISOString():null,actor:row?.actor||null};
 };
 function activate({confirm,connected,groups,actor}){
   if(!production)throw Error('La activación definitiva solo existe en el entorno de operación.');
   if(confirm!==true)throw Error('Confirma el inicio de operación.');
   if(read())throw Error('La fecha de inicio ya está fijada y no puede cambiarse.');
   const known=new Set(groups.map(x=>x.id));
   if(!connected||!store.clients().some(c=>c.active&&known.has(c.group_id)))throw Error('Conecta WhatsApp y autoriza al menos un grupo comercial antes de activar.');
   // WhatsApp timestamps use seconds. Start on the next complete second to exclude ambiguous older messages.
   const startsAt=Math.floor(clock().getTime()/1000)*1000+1000;
   db.prepare('INSERT INTO capture_activation VALUES(1,?,?)').run(startsAt,String(actor).slice(0,80));
   return state();
 }
 function accept(message){
   if(!production)return true;
   const row=read(),ts=message?.at instanceof Date?message.at.getTime():NaN;
   return !!row&&Number.isFinite(ts)&&ts>=row.starts_at&&ts<=clock().getTime()+5*60*1000;
 }
 return {state,activate,accept};
}
