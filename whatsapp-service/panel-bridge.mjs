import {event4} from './event4.mjs';
// TrámiteFlow: vinculación aislada de prueba con QR en el panel local.
import makeWASocket,{useMultiFileAuthState,DisconnectReason} from '@whiskeysockets/baileys';
import pino from 'pino';
import QRCode from 'qrcode';
import {mkdir,chmod,readFile,writeFile,rename} from 'node:fs/promises';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';

async function sessionPath(fresh,root){
  const pointer=join(root,'active.json');
  await mkdir(root,{recursive:true,mode:0o700});
  await chmod(root,0o700);
  let id;
  if(!fresh){
    try{
      const saved=JSON.parse(await readFile(pointer,'utf8'));
      if(!/^session-[0-9a-f-]{36}$/.test(saved.id))throw Error('Invalid session');
      id=saved.id;
    }catch(e){if(e.code!=='ENOENT')throw e;}
  }
  if(!id){
    id='session-'+randomUUID();
    await mkdir(join(root,id),{mode:0o700});
    const tmp=join(root,'active-'+randomUUID()+'.tmp');
    await writeFile(tmp,JSON.stringify({id}),{mode:0o600,flag:'wx'});
    await rename(tmp,pointer);
  }
  const path=join(root,id);
  await mkdir(path,{recursive:true,mode:0o700});
  await chmod(path,0o700);
  return path;
}

export function createBridge({recover=false,onFault=()=>{},onStatus,onGroups,onMessage,sessionNamespace='panel-v2'}){
  if(!['panel-v2','panel-production-v1'].includes(sessionNamespace))throw Error('Entorno de sesión inválido.');
  const root=process.env.TF_HOME?join(process.env.TF_HOME,'auth_session',sessionNamespace):fileURLToPath(new URL('./auth_session/'+sessionNamespace+'/',import.meta.url));
  let socket=null,active=false,connected=false,generation=0,retries=0,timer,watchdog,authPath;
  const report=(state,detail='',qrDataUrl=null)=>onStatus({state,detail,qrDataUrl});
  const isCurrent=(gen,current)=>active&&gen===generation&&current===socket;
  function stop(detail='Sesión detenida; credenciales conservadas.'){
    active=false;connected=false;++generation;
    clearTimeout(timer);clearTimeout(watchdog);
    const old=socket;socket=null;
    try{old?.end?.(undefined);}catch{}
    onGroups([]);report('disconnected',detail);
  }
  function fail(detail){
    stop(detail);report('error',detail);
  }
  function retry(gen){
    if(!active||gen!==generation)return;
    clearTimeout(timer);clearTimeout(watchdog);
    const previous=socket;socket=null;connected=false;
    try{previous?.end?.(undefined)}catch{}
    onGroups([]);
    const seconds=Math.min(120,5*2**Math.min(5,retries++));
    report('connecting','Reconexión automática en '+seconds+' s.');
    timer=setTimeout(()=>open(gen),seconds*1000);
  }
  function watch(gen,ms){
    clearTimeout(watchdog);
    watchdog=setTimeout(()=>{
      if(active&&gen===generation&&!connected)recover&&authPath&&ms===45000?retry(gen):fail('La conexión no respondió. Pulsa Nueva vinculación para generar otro QR.');
    },ms);
    watchdog.unref?.();
  }
  async function start({fresh=false}={}){
    if(active&&!fresh)return;
    if(active)stop();
    active=true;connected=false;retries=0;
    const gen=++generation;
    report('connecting',fresh?'Preparando nueva vinculación...':'Estableciendo sesión...');
    watch(gen,45000);
    try{
      const path=await sessionPath(fresh,root);
      if(!active||gen!==generation)return;
      authPath=path;
      await open(gen);
    }catch(e){
      if(active&&gen===generation)fail('No se pudo preparar la sesión local. Revisa los permisos del directorio de autenticación.');
    }
  }
  async function open(gen){
    if(!active||gen!==generation)return;
    connected=false;report('connecting','Conectando con WhatsApp...');
    watch(gen,45000);
    try{
      const {state,saveCreds}=await useMultiFileAuthState(authPath);
      if(!active||gen!==generation)return;
      const current=makeWASocket({
        auth:state,logger:pino({level:'silent'}),syncFullHistory:false,
        markOnlineOnConnect:false,browser:['TramiteFlow','Chrome','1.0.0']
      });
      socket=current;
      let qrSequence=0;
      current.ev.on('creds.update',()=>{
        if(isCurrent(gen,current))Promise.resolve(saveCreds()).catch(()=>{
          if(isCurrent(gen,current))fail('No se pudieron guardar las credenciales de vinculación.');
        });
      });
      current.ev.on('connection.update',async u=>{
        if(!isCurrent(gen,current))return;
        if(u.connection==='open'){
          ++qrSequence;connected=true;retries=0;clearTimeout(watchdog);
          report('connected','WhatsApp conectado.');
          try{await refresh();}catch{if(isCurrent(gen,current))report('connected','Conectado. No fue posible listar grupos; intenta actualizar.');}
          return;
        }
        if(u.connection==='close'){
          ++qrSequence;connected=false;socket=null;clearTimeout(watchdog);
          onGroups([]);
          const code=u.lastDisconnect?.error?.output?.statusCode;
          if(code===DisconnectReason.loggedOut){
            stop('WhatsApp desvinculó esta sesión. Pulsa Nueva vinculación para obtener otro QR.');
            return;
          }
          if([DisconnectReason.connectionReplaced,DisconnectReason.forbidden,DisconnectReason.badSession].filter(Number.isInteger).includes(code)){fail('Revisa los dispositivos vinculados antes de conectar de nuevo.');return;}
          if(recover){retry(gen);return;}
          if(++retries>5){fail('No fue posible reconectar. Pulsa Nueva vinculación para intentarlo de nuevo.');return;}
          report('connecting','Reconectando...');
          clearTimeout(timer);timer=setTimeout(()=>open(gen),5000);
          return;
        }
        if(u.qr&&!connected){
          const seq=++qrSequence;
          watch(gen,90000);
          try{
            const png=await QRCode.toDataURL(u.qr,{width:300,margin:4,errorCorrectionLevel:'M'});
            if(isCurrent(gen,current)&&!connected&&seq===qrSequence){
              report('qr','Escanea el código desde Dispositivos vinculados. No lo compartas.',png);
            }
          }catch{
            if(isCurrent(gen,current)&&seq===qrSequence)fail('No se pudo generar el QR. Intenta volver a vincular.');
          }
        }
      });
      function deliver({messages=[],type}){
        if(!['notify','append','history'].includes(type))return;
        if(!isCurrent(gen,current)||(!recover&&(!connected||type==='history')))return;
        for(const m of [...messages].sort((a,b)=>Number(a.messageTimestamp)-Number(b.messageTimestamp))){
          try{
            const event=event4(m);
            if(event)onMessage({...event,replay:type!=='notify'||!connected});
          }
          catch{if(isCurrent(gen,current))onFault();}
        }
      }
      current.ev.on('messages.upsert',deliver);
      if(recover)current.ev.on('messaging-history.set',e=>deliver({messages:e.messages,type:'history'}));
    }catch{
      if(active&&gen===generation)recover?retry(gen):fail('No se pudo iniciar WhatsApp. Pulsa Nueva vinculación o revisa la conexión.');
    }
  }
  async function refresh(){
    if(!socket||!active||!connected)throw Error('Conecta primero WhatsApp.');
    const current=socket,gen=generation;
    const gs=await current.groupFetchAllParticipating();
    if(isCurrent(gen,current)&&connected)onGroups(Object.values(gs).map(g=>({id:g.id,name:g.subject||'Grupo sin nombre'})));
  }
  // Test-only caller: confirm the group is still participating, unchanged, and locally authorized.
  async function sendStatement(groupId,text,expectedName,isAuthorized){
    if(!socket||!active||!connected||typeof groupId!=='string'||!groupId.endsWith('@g.us')||typeof text!=='string'||!text||Buffer.byteLength(text)>12000)throw Error('Envío no disponible.');
    const current=socket,gen=generation;
    const gs=await current.groupFetchAllParticipating();
    const match=Object.values(gs).find(g=>g.id===groupId&&(g.subject||'Grupo sin nombre')===expectedName);
    if(!match||!isCurrent(gen,current)||!connected||!isAuthorized())throw Error('El grupo cambió o ya no está autorizado.');
    const sent=await current.sendMessage(groupId,{text});
    if(!sent?.key?.id)throw Error('No se recibió identificador del mensaje.');
    return sent.key.id;
  }
  return {start,stop,refresh,sendStatement};
}
