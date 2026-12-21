import {parse4} from './orders4.mjs';
import {applyDiaz,diaz} from './diaz.mjs';
import {delivery} from './delivery.mjs';
import {join,sep} from 'node:path';
import {operations,lock} from './ops.mjs';
import {pdf} from './pdf.mjs';
import http from 'node:http';
import {recovery} from './recovery.mjs';
import {readFileSync,mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {openStore,week,mxDate} from './core.mjs';
import {createMassManager} from './mass.mjs';
import {createAI} from './ai.mjs';
import {createCuts} from './cuts.mjs';
import {recoverDetectedOrders} from './price.mjs';
import {createAuth,canAccess} from './auth.mjs';
import {createStatements} from './statements.mjs';
import {createCaptureGate} from './activation.mjs';
const port=Number(process.env.PORT||4173),host='127.0.0.1',origin='http://'+host+':'+port;
const demo=process.argv.includes('--demo'),production=process.argv.includes('--production');
if(demo&&production)throw Error('Selecciona un solo entorno.');
const root=process.env.TF_HOME||fileURLToPath(new URL('../',import.meta.url));
const data=join(root,'data')+sep;
mkdirSync(data,{recursive:true,mode:0o700});
const mode=demo?'demo':production?'production':'local';
const pilot=mode==='local'&&process.argv.includes('--test-send');
lock(data+(demo?'panel-demo.sqlite':production?'panel-production.sqlite':'panel.sqlite'));
const store=openStore(data+(demo?'panel-demo.sqlite':production?'panel-production.sqlite':'panel.sqlite'),demo,!demo);
const auth=createAuth(store.db,{demo,production});
const captureGate=createCaptureGate(store,{production});
const sync=production?recovery(store.db,captureGate):null;
if(sync)setInterval(()=>sync.tick(),30000).unref();
const launched=Date.now();
function receive(m){
 const save=ingest;
 if(sync)return sync.receive(m,save);
 if(!m.replay||m.at.getTime()>=launched)return save(m);
}
let wa={state:'disconnected',detail:demo?'Modo demostración: no conecta WhatsApp.':'Conexión opcional para cuenta y grupos de prueba.'};
const mass=createMassManager(store);
const ai=createAI(store);
const ingest=demo?null:delivery(store,ai);
if(process.env.TF_AI_PORT){
 let attempts=0;
 async function checkEngine(){
  if((await ai.probe()).availability!=='ready'&&++attempts<15)setTimeout(checkEngine,2500).unref();
 }
 void checkEngine()
}
const recovered=recoverDetectedOrders(store);
if(recovered.recovered)console.log('Pedidos claros recuperados:',recovered.recovered);
const cuts=createCuts(store,{demo:demo||pilot});
const ops=operations(store.db,join(root,'backups','sqlite',mode),mode);
setInterval(()=>{if(!auth.setupRequired())ops.daily()},60000).unref();
try{cuts.prepareDue();}catch(e){console.error('Preparación de cortes:',e.message);}
const cutTimer=setInterval(()=>{try{cuts.prepareDue();}catch(e){console.error('Preparación de cortes:',e.message);}},60000);cutTimer.unref();
let groups=demo?Array.from({length:120},(_,i)=>({id:'demo-bulk-'+(i+1),name:'Papelería ficticia '+String(i+1).padStart(3,'0')})):[],bridge=null;
const statements=createStatements(store,cuts,{demo,brand:ops.brand,pilot,live:production&&process.argv.includes('--enable-send'),testSend:!demo&&!production&&process.argv.includes('--test-send'),
 connection:()=>({connected:wa.state==='connected',groups}),
 sendText:(id,text,name)=>{
  if((production&&!captureGate.state().active)||wa.state!=='connected'||!bridge)throw Error('WhatsApp no conectado.');
  return bridge.sendStatement(id,text,name,()=>store.clients().some(c=>c.active&&c.group_id===id));
 }});
const assets={'/app.webmanifest':['app.webmanifest','application/manifest+json'],'/sw.js':['sw.js','text/javascript'],'/pwa.js':['pwa.js','text/javascript'],'/tf192.png':['tf192.png','image/png'],'/tf512.png':['tf512.png','image/png'],'/login':['login.html','text/html; charset=utf-8'],'/login.js':['login.js','text/javascript; charset=utf-8'],'/':['index.html','text/html; charset=utf-8'],'/style.css':['style.css','text/css; charset=utf-8'],'/app.js':['app.js','text/javascript; charset=utf-8']};
function send(res,status,payload,type='application/json; charset=utf-8'){
  res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"});
  res.end(type.startsWith('application/json')?JSON.stringify(payload):payload);
}
async function body(req){
  if(req.headers['content-type']?.split(';')[0]!=='application/json')throw Error('Se requiere JSON.');
  let b='';for await(const chunk of req){b+=chunk;if(b.length>2000000)throw Error('Solicitud demasiado grande.');}
  return JSON.parse(b||'{}');
}
let bridgeInit=null;
async function startBridge(fresh=false){
 if(!bridge){
  if(!bridgeInit)bridgeInit=import('../whatsapp-service/panel-bridge.mjs').then(({createBridge})=>{
   bridge=createBridge({sessionNamespace:production?'panel-production-v1':'panel-v2',
    recover:production,onFault:()=>{if(sync)sync.fault();else console.error('No se pudo procesar un mensaje. Revisa la prueba.')},onStatus:s=>{sync?.status(s.state==="connected");if(wa.state==="connected"&&s.state!=="connected")ops.incident();wa=s},onGroups:g=>groups=g,onMessage:receive});
  }).finally(()=>bridgeInit=null);
  await bridgeInit;
 }
 await bridge.start({fresh});
}
const requestHandler=async(req,res)=>{
  try{
    if(!req.tfMobile&&![host+':'+port,'localhost:'+port].includes(req.headers.host))return send(res,403,{error:'Host no permitido'});
    if(!req.tfMobile&&req.headers.origin&&![origin,'http://localhost:'+port].includes(req.headers.origin))return send(res,403,{error:'Origen no permitido'});
    const url=new URL(req.url,req.tfMobile?.origin||origin),path=url.pathname;
    if(req.tfMobile&&path==='/auth/setup')return send(res,403,{error:'Alta inicial solo desde la PC.'});
    let user=auth.current(req);
    const redirect=to=>{res.writeHead(303,{'Location':to,'Cache-Control':'no-store'});res.end();};
    if(req.method==='GET'&&path==='/auth/status')return send(res,200,{setupRequired:auth.setupRequired(),authenticated:!!user});
    if(req.method==='GET'&&path==='/'&&!user)return redirect('/login');
    if(req.method==='GET'&&path==='/login'&&user)return redirect('/');
    if(path.startsWith('/api/')&&!user)return send(res,401,{error:'Inicia sesión para continuar.'});
    if(req.method==='POST'&&path.startsWith('/api/')&&!canAccess(user,path))return send(res,403,{error:'No tienes permisos para esta acción.'});
    if(req.method==='GET'){
      if(assets[path]){const [name,type]=assets[path];return send(res,200,readFileSync(new URL('./public/'+name,import.meta.url)),type);}
      if(path==='/api/pdf'){
        if(user.role!=='admin')return send(res,403,{error:'Solo administración.'});
        const start=url.searchParams.get('start'),id=Number(url.searchParams.get('id'));
        const item=statements.state(start).items.find(x=>x.id===id);
        if(!item)return send(res,404,{error:'Corte cerrado no disponible.'});
        res.setHeader('Content-Disposition','attachment; filename="cuenta-'+id+'-'+start+'.pdf"');
        return send(res,200,pdf(item.text,!production),'application/pdf');
      }
      if(path==='/api/state'){
        const snapshot=store.state(url.searchParams.get('start')||week().start),admin=user.role==='admin';
        const review=ai.suggestions(snapshot.review);
        return send(res,200,{...snapshot,team:!demo&&admin?ingest.team.state():null,older:!demo?store.db.prepare("SELECT o.*,c.name client,s.name service FROM orders o JOIN clients c ON o.client_id=c.id JOIN services s ON o.service_id=s.id WHERE o.status='solicitado' AND o.needs_pdf=1 AND o.billing_start<? ORDER BY o.day DESC").all(snapshot.period.start):[],template:!demo&&admin?diaz:null,pdfIssues:!demo&&admin?store.db.prepare("SELECT p.rowid id,c.name,p.at_ms,p.note FROM tf_pdf p JOIN clients c ON p.client=c.id WHERE p.oid IS NULL AND p.note<>'' ORDER BY p.at_ms DESC LIMIT 50").all():[],sync:sync?.read(),ops:admin?{...ops.state(),local:!req.tfMobile}:null,
          clients:admin&&!req.tfMobile?snapshot.clients:snapshot.clients.map(({group_id,...c})=>({...c,group_id:!!group_id})),
          review:admin&&!req.tfMobile?review:review.map(({group_id,source_id,...r})=>r),
          ai:ai.state(),cut:cuts.info(snapshot.period.start),wa:admin&&!req.tfMobile?wa:{state:wa.state==='connected'?'connected':'disconnected'},
          groups:admin&&!req.tfMobile?groups:[],production,capture:captureGate.state(),statements:admin?statements.state(snapshot.period.start):null,today:mxDate(),user,accounts:admin&&!req.tfMobile?auth.list():[],audit:admin&&!req.tfMobile?auth.recent():[]});
      }
      return send(res,404,{error:'Ruta no encontrada'});
    }
    if(req.method!=='POST'||!req.headers.origin)return send(res,403,{error:'Acción no permitida'});
    const a=await body(req);
    if(!a||typeof a!=='object'||Array.isArray(a))throw Error('Solicitud inválida.');
    user=auth.current(req);
    if(path==='/auth/setup'){auth.setup(a,req,res);process.send?.({ready:true});ops.daily();return send(res,200,{ok:true});}
    if(path==='/auth/login'){auth.login(a,req,res);return send(res,200,{ok:true});}
    if(path==='/auth/logout'){auth.logout(req,res,user);return send(res,200,{ok:true});}
    if(!user)return send(res,401,{error:'Inicia sesión para continuar.'});
    if(path==='/auth/logout-all'){auth.logoutAll(req,res,user);return send(res,200,{ok:true});}
    if(path==='/auth/password'){auth.changePassword(user,a,req,res);return send(res,200,{ok:true});}
    if(!path.startsWith('/api/'))return send(res,404,{error:'Ruta no encontrada'});
    if(!canAccess(user,path))return send(res,403,{error:'No tienes permisos para esta acción.'});
    const id=Number(a.id);
    // Audit only successful authenticated business actions; never record request bodies or secrets.
    if(!['/api/user-create','/api/user-update','/api/user-reset','/api/ai-test','/api/ai-check','/api/rates-csv-preview'].includes(path))
      res.on('finish',()=>{if(res.statusCode>=200&&res.statusCode<300){try{auth.audit(user,path,Number.isSafeInteger(id)?'ID '+id:'');}catch(e){console.error('No se pudo registrar la actividad.');}}});
    switch(path){
      case '/api/backup':
      case '/api/brand':
        if(req.tfMobile||user.role!=='admin')return send(res,403,{error:'Solo administración desde la PC.'});
        if(path==='/api/backup')return send(res,200,{ok:true,message:'Respaldo creado · '+ops.manual()});
        ops.rename(a.brand);break;
      case '/api/sync-confirm':
        if(user.role!=='admin'||!sync||a.confirm!==true)throw Error('Se requiere confirmación de administración.');
        sync.confirm(a.rev);break;
      case '/api/capture-activate':{const capture=captureGate.activate({confirm:a.confirm,connected:wa.state==='connected',groups,actor:user.username});sync.tick();return send(res,200,{ok:true,capture});}
      case '/api/statement-submit':return send(res,200,{ok:true,...await statements.submit(a,user.username)});
      case '/api/user-create':auth.add(user,a);break;
      case '/api/user-update':auth.update(user,a);break;
      case '/api/user-reset':auth.adminReset(user,a);break;
      case '/api/team':
        if(demo||user.role!=='admin')throw Error('Solo administración.');
        ingest.team.manage(a);break;
      case '/api/pdf-checked':
        if(demo||user.role!=='admin'||a.confirm!==true)throw Error('Revisa la entrega primero.');
        store.db.prepare("UPDATE tf_pdf SET note='' WHERE rowid=? AND oid IS NULL").run(id);break;
      case '/api/diaz':
        if(demo||user.role!=='admin'||a.confirm!==true)throw Error('Confirma la papelería y los precios.');
        return send(res,200,{ok:true,message:applyDiaz(store,id,a.overwrite===true)+' tarifas aplicadas.'});
      case '/api/clients':store.addClient({name:a.name});break;
      case '/api/client-update':store.changeClient(id,a);break;
      case '/api/services':store.addService(a);break;
      case '/api/service-update':store.changeService(id,a);break;
      case '/api/rates':store.rate(a);break;
      case '/api/groups-bulk':
        if((!demo&&wa.state!=='connected')||a.confirm!==true)throw Error('Conecta y confirma únicamente grupos autorizados de prueba.');
        return send(res,200,{ok:true,...mass.importGroups(a.groupIds,groups)});
      case '/api/rates-bulk':return send(res,200,{ok:true,...mass.bulkRates(a)});
      case '/api/rates-copy':return send(res,200,{ok:true,...mass.copyRates(a)});
      case '/api/rates-csv-preview':return send(res,200,{ok:true,...mass.importCsv(a,true)});
      case '/api/rates-csv':return send(res,200,{ok:true,...mass.importCsv(a,false)});
      case '/api/orders':
        if(production){const gate=captureGate.state();if(!gate.active||typeof a.day!=='string'||a.day<mxDate(new Date(gate.startsAt)))throw Error('No puedes registrar pedidos anteriores al inicio de operación.');}
        store.addOrder({clientId:a.clientId,serviceId:a.serviceId,qty:a.qty,day:a.day});break;
      case '/api/order-status':store.setOrderStatus(id,a.status);break;
      case '/api/payment':store.payment(a);break;
      case '/api/cut-schedule':return send(res,200,{ok:true,...cuts.changeTime(a.time)});
      case '/api/cut-prepare':return send(res,200,{ok:true,...cuts.prepare(a.start),message:'Corte preparado. Las solicitudes nuevas siguen actualizando el borrador.'});
      case '/api/cut-close':sync?.ensure();return send(res,200,{ok:true,...cuts.close(a.start,a.confirm)});
      case '/api/review':store.resolve(id,a);break;
      case '/api/ai-check':return send(res,200,{ok:true,ai:await ai.probe()});
      case '/api/ai-enable':return send(res,200,{ok:true,ai:await ai.setEnabled(a.enabled),message:a.enabled?'IA local activada.':'IA local desactivada.'});
      case '/api/ai-test':
        if(!demo){
          const r=parse4(a.text,store.services());
          return send(res,200,{ok:true,kind:r.kind==='order'?'Se registraría como pendiente':r.kind==='ignore'?'Se ignoraría':'Pasaría a revisión',items:r.items||[]});
        }
        return send(res,200,{ok:true,...await ai.test(a.text)});
      case '/api/wa-connect':
        if(demo)throw Error('Usa la base vacía para conectar una cuenta de prueba.');
        if(a.confirm!==true)throw Error(production?'Confirma la cuenta autorizada de operación.':'Confirma la cuenta de prueba.');
        await startBridge(a.fresh===true);break;
      case '/api/wa-stop':bridge?.stop();break;
      case '/api/wa-refresh':if(!bridge)throw Error('Conecta primero la cuenta de prueba.');await bridge.refresh();break;
      case '/api/group':
        if(!demo&&wa.state!=='connected')throw Error('Conecta una cuenta de prueba.');
        {const g=groups.find(x=>x.id===a.groupId);if(!g)throw Error('Grupo no encontrado.');const c=store.clients().find(x=>x.group_id===g.id);
         if(c)store.changeClient(c.id,{active:!!a.active});else if(a.active)store.addClient({name:g.name,groupId:g.id});}
        break;
      case '/api/simulate':
        if(!demo)throw Error('La simulación solo está disponible en modo demostración.');
        {let c=store.clients().find(x=>x.id===Number(a.clientId));if(!c)throw Error('Papelería no encontrada.');
         if(!c.group_id){store.db.prepare('UPDATE clients SET group_id=? WHERE id=?').run('demo-'+c.id,c.id);c=store.clients().find(x=>x.id===c.id);}
         ai.capture({groupId:c.group_id,sourceId:crypto.randomUUID(),text:String(a.text).slice(0,1800)});}
        break;
      default:return send(res,404,{error:'Ruta no encontrada'});
    }
    return send(res,200,{ok:true});
  }catch(e){return send(res,e.status||400,{error:e.message?.startsWith('UNIQUE constraint')?'Ese registro ya existe.':e.message||'Error inesperado.'});}
};
const server=http.createServer(requestHandler);
server.listen(port,host,()=>{
 if(!auth.setupRequired())ops.daily();


 process.send?.({ready:true,code:auth.setupCode()});
 console.log('TrámiteFlow | '+(demo?'DEMO':production?'OPERACIÓN':'PRUEBA LOCAL')+'\nAbre '+origin);
 if(auth.setupCode())console.log('Código de instalación (solo para el primer administrador): '+auth.setupCode());
 if(production&&captureGate.state().active){startBridge(false).catch(()=>{wa={state:'error',detail:'No se pudo recuperar la sesión de WhatsApp. Revisa la vinculación.'};});}
});
let exiting=false;
function shutdown(){
 if(exiting)return;exiting=true;bridge?.stop();server.close(()=>process.exit(0));
 setTimeout(()=>process.exit(0),5000).unref();
}
process.on('SIGINT',shutdown);
if(process.send){process.on('disconnect',shutdown);process.on('message',m=>{if(m==='close')shutdown()})}
