// Un intervalo sin verificar permanece abierto hasta la conciliación del administrador.
export function recovery(db,gate,clock=Date.now){
 db.exec(`CREATE TABLE IF NOT EXISTS tf_sync(
 id INTEGER PRIMARY KEY CHECK(id=1), beat INTEGER, since INTEGER, until_ms INTEGER,
 received INTEGER DEFAULT 0, rev INTEGER DEFAULT 0, last_msg INTEGER, faults INTEGER DEFAULT 0);
 INSERT OR IGNORE INTO tf_sync(id) VALUES(1);
 CREATE TABLE IF NOT EXISTS tf_allowed(g TEXT PRIMARY KEY, start INTEGER NOT NULL);
 CREATE TRIGGER IF NOT EXISTS tf_add AFTER INSERT ON clients WHEN NEW.active=1 AND NEW.group_id IS NOT NULL
 BEGIN INSERT OR REPLACE INTO tf_allowed VALUES(NEW.group_id,(unixepoch()+1)*1000); END;
 CREATE TRIGGER IF NOT EXISTS tf_change AFTER UPDATE OF group_id,active ON clients
 WHEN OLD.group_id IS NOT NEW.group_id OR OLD.active IS NOT NEW.active
 BEGIN DELETE FROM tf_allowed WHERE g=OLD.group_id;
 INSERT OR REPLACE INTO tf_allowed SELECT NEW.group_id,(unixepoch()+1)*1000 WHERE NEW.active=1 AND NEW.group_id IS NOT NULL; END;
 CREATE TRIGGER IF NOT EXISTS tf_remove AFTER DELETE ON clients BEGIN DELETE FROM tf_allowed WHERE g=OLD.group_id; END;`);
 const read=()=>db.prepare('SELECT * FROM tf_sync').get();
 const run=(sql,...a)=>db.prepare('UPDATE tf_sync SET '+sql).run(...a);
 const now=clock(),old=read();
 const start=()=>Date.parse(gate.state().startsAt);
 const enabled=()=>gate.state().active;
 db.prepare('INSERT OR IGNORE INTO tf_allowed SELECT group_id,? FROM clients WHERE active=1 AND group_id IS NOT NULL').run(now);
 let online=false, floor=old.since??old.beat??now,up=0;
 function gap(at){
  run('since=min(coalesce(since,?),?),until_ms=NULL,rev=rev+1',at,at);
 }
 if(enabled())gap(Math.max(start(),floor));
 function status(ok){
  if(ok===online)return;
  online=ok;
  if(!enabled())return;
  const t=clock();
  if(ok){
   up=t;
   run('beat=?,until_ms=CASE WHEN since IS NOT NULL THEN ? END,rev=rev+1',t,t);
  }else{
   floor=read().since??read().beat??t;gap(Math.max(start(),floor));
  }
 }
 function tick(){
  if(!online||!enabled())return;
  const t=clock(),b=read().beat;
  if(b&&t-b>90000){
   floor=read().since??b;gap(b);up=t;run('until_ms=?',t);
  }
  run('beat=?',t);
 }
 function fault(){
  if(!enabled())return;
  const t=clock();
  run('since=coalesce(since,beat,?),until_ms=?,faults=faults+1,rev=rev+1',t,online?t:null);
 }
 function receive(m,save){
  if(!gate.accept(m)||(m.fromMe&&!m.pdf)||!m.sourceId||typeof m.text!=='string')return;
  const allowed=db.prepare('SELECT start FROM tf_allowed a JOIN clients c ON c.group_id=a.g WHERE c.active=1 AND a.g=?').get(m.groupId);
  const ts=m.at.getTime();
  if(!allowed||ts<allowed.start||ts<floor-60000)return;
  const r=save(m);
  if(!r?.messageId)return r;
  if(!online||ts<up||m.replay||clock()-ts>90000){
   run('last_msg=?,since=min(coalesce(since,?),?),until_ms=CASE WHEN ? THEN max(coalesce(until_ms,0),?) END,received=received+1,rev=rev+1',clock(),ts,ts,+online,clock());
  }else run('last_msg=?',clock());
  return r;
 }
 function confirm(rev){
  const s=read();
  if(!online||!s.since||rev!==s.rev||!s.until_ms)throw Error('La conexión o los pedidos cambiaron. Actualiza y verifica otra vez.');
  run('since=NULL,until_ms=NULL,received=0,faults=0,rev=rev+1');
 }
 function ensure(){
  if(enabled()&&(!online||read().since))throw Error('Reconecta WhatsApp y revisa los intervalos pendientes antes de cerrar el corte.');
 }
 return {read,tick,receive,status,confirm,ensure,fault};
}
