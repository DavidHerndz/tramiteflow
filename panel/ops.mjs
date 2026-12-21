import {DatabaseSync} from 'node:sqlite';
import {mkdirSync,existsSync,readdirSync,renameSync,unlinkSync,chmodSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {mxDate} from './core.mjs';
export function lock(file){
 const key=file+'.lock';
 if(existsSync(key)){
  const pid=Number(readFileSync(key,'utf8'));
  if(!Number.isSafeInteger(pid)||pid<1)throw Error('Revisa el archivo de bloqueo.');
  try{process.kill(pid,0);throw Error('Detén primero el servidor de este entorno.');}
  catch(e){if(e.code!=='ESRCH')throw e;unlinkSync(key);}
 }
 writeFileSync(key,String(process.pid),{flag:'wx',mode:0o600});
 process.once('exit',()=>{try{if(readFileSync(key,'utf8')===String(process.pid))unlinkSync(key)}catch{}});
}
export function init(db,mode){
 db.exec("CREATE TABLE IF NOT EXISTS tf_ops(id INTEGER PRIMARY KEY CHECK(id=1),mode TEXT NOT NULL,brand TEXT NOT NULL,incident TEXT)");
 db.prepare("INSERT OR IGNORE INTO tf_ops VALUES(1,?,'TRÁMITEFLOW',NULL)").run(mode);
 if(db.prepare('SELECT mode FROM tf_ops').get().mode!==mode)throw Error('Base de otro entorno.');
}
function verify(db,mode){
 if(db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok'||db.prepare('PRAGMA foreign_key_check').get())throw Error('Base inconsistente.');
 if(db.prepare('SELECT mode FROM tf_ops').get()?.mode!==mode)throw Error('Entorno incorrecto.');
 for(const t of ['weekly_cut_lines','payments','orders','tf_users','tf_sessions'])db.prepare('SELECT 1 FROM '+t+' LIMIT 1').get();
}
export function save(db,dir,mode,kind='manual'){
 mkdirSync(dir,{recursive:true,mode:0o700});
 const day=mxDate(),name=kind+'-'+day+(kind==='diario'?'':'-'+Date.now())+'.sqlite';
 const target=join(dir,name),temp=target+'.'+process.pid+'.tmp';
 if(kind==='diario'&&existsSync(target))return name;
 if(existsSync(target)||existsSync(temp))throw Error('Archivo existente.');
 try{
  db.prepare('VACUUM INTO ?').run(temp);
  chmodSync(temp,0o600);
  const copy=new DatabaseSync(temp);
  try{copy.exec('PRAGMA journal_mode=DELETE; PRAGMA secure_delete=ON; DELETE FROM tf_sessions;');verify(copy,mode)}finally{copy.close()}
  renameSync(temp,target);
 }finally{rmSync(temp,{force:true})}
 return name;
}
export function operations(db,dir,mode){
 init(db,mode);
 let error=false,last='',done='';
 function daily(){
  if(done===mxDate())return;
  try{const name=save(db,dir,mode,'diario');last=name;done=mxDate();error=false}
  catch(e){error=true;console.error('Respaldo pendiente',e.message)}
 }
 const row=()=>db.prepare('SELECT * FROM tf_ops').get();
 function debts(){
 return db.prepare("WITH l AS (SELECT week_start,client_id,client,sum(qty*cents) total FROM weekly_cut_lines WHERE status!='cancelado' GROUP BY week_start,client_id), p AS (SELECT week_start,client_id,sum(cents) paid FROM payments GROUP BY week_start,client_id) SELECT l.*,coalesce(paid,0) paid,total-coalesce(paid,0) balance FROM l LEFT JOIN p USING(week_start,client_id) WHERE total>coalesce(paid,0) ORDER BY client COLLATE NOCASE,week_start").all();
 }
 return {daily,manual(){last=save(db,dir,mode);done='';return last},brand:()=>row().brand,
 rename(value){if(typeof value!=='string'||!value.trim()||value.length>64||/[\x00-\x1f\x7f-\x9f\u2028\u2029]/.test(value))throw Error('Nombre inválido.');db.prepare('UPDATE tf_ops SET brand=?').run(value.trim())},
 incident(){db.prepare('UPDATE tf_ops SET incident=?').run(new Date().toISOString())},
 state:()=>({...row(),error,last,debts:debts()})};
}
export function restore(file,dir,mode,name){
 if(!/^(manual|diario|previo)-[0-9-]+\.sqlite$/.test(name))throw Error('Nombre de respaldo inválido.');
 const src=new DatabaseSync(join(dir,name),{readOnly:true});
 const temp=file+'.recover';
 if(existsSync(temp))throw Error('Revisa la recuperación pendiente.');
 try{verify(src,mode);src.prepare('VACUUM INTO ?').run(temp)}finally{src.close()}
 try{
  const next=new DatabaseSync(temp);
  try{next.exec('PRAGMA journal_mode=DELETE; DELETE FROM tf_sessions');verify(next,mode)}finally{next.close()}
  chmodSync(temp,0o600);
  if(existsSync(file)){
   const old=new DatabaseSync(file);
   try{verify(old,mode);save(old,dir,mode,'previo');old.exec('PRAGMA journal_mode=DELETE')}finally{old.close()}
  }
  if(['-wal','-shm','-journal'].some(ext=>existsSync(file+ext)))throw Error('Hay archivos SQLite activos. Detén el servidor.');
  renameSync(temp,file);
 }finally{rmSync(temp,{force:true})}
}
