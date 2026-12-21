import {createHmac,randomBytes} from 'node:crypto';
export function staff(db,key){
 db.exec('CREATE TABLE IF NOT EXISTS tf_team(id INTEGER PRIMARY KEY AUTOINCREMENT,label TEXT,identity TEXT UNIQUE,authorized INTEGER)');
 const fingerprint=sender=>createHmac('sha256',key).update('staff|'+sender).digest('hex');
 let ticket=null;
 function state(){
  if(ticket&&Date.now()>=ticket.expires)ticket=null;
  const {identity,...summary}=ticket||{};
  return {members:db.prepare('SELECT id,label FROM tf_team ORDER BY id').all(),pending:ticket?summary:null};
 }
 function manage(a){
  state();
  if(a.op==='invite'){
   const label=String(a.label??'').trim();
   if(!label||label.length>40)throw Error('Escribe un nombre de hasta 40 caracteres.');
   if(ticket)throw Error('Termina o cancela el alta en curso.');
   ticket={label,code:'TF-'+randomBytes(6).toString('hex').toUpperCase(),expires:Date.now()+600000,since:Math.floor(Date.now()/1000)*1000};
  }else if(a.op==='remove'&&a.confirm===true){
   db.prepare('DELETE FROM tf_team WHERE id=?').run(Number(a.id));
  }else if(ticket&&ticket.code===a.code){
   if(a.op==='cancel')ticket=null;
   else if(a.op==='accept'&&a.confirm===true&&ticket.identity){
    db.prepare('INSERT INTO tf_team(label,identity,authorized) VALUES(?,?,?)').run(ticket.label,ticket.identity,Math.floor(Date.now()/1000)*1000+1000);
    ticket=null;
   }else throw Error('Confirma el remitente en WhatsApp.');
  }else throw Error('El código cambió o venció.');
 }
 function check(m,group){
  if(m.fromMe)return 'own';
  if(!m.sender)return 'client';
  const id=fingerprint(m.sender);
  const record=db.prepare('SELECT authorized FROM tf_team WHERE identity=?').get(id);
  if(record)return m.at.getTime()>=record.authorized?'employee':'skip';
  if(/^TF-[A-F0-9]{12}$/i.test(m.text.trim())){
   if(ticket&&!ticket.identity&&ticket.code===m.text.trim().toUpperCase()&&Date.now()<ticket.expires&&m.at.getTime()>=ticket.since&&!m.replay){
    Object.assign(ticket,{identity:id,group:group.name,received:Date.now()});
   }
   return 'skip';
  }
  return 'client';
 }
 return {state,manage,check};
}
