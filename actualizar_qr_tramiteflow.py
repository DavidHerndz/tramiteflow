#!/usr/bin/env python3
"""Actualización local: QR en el panel de TrámiteFlow y nueva vinculación."""
import argparse
from pathlib import Path
from datetime import datetime
import shutil, sys

BRIDGE = "// TrámiteFlow: vinculación aislada de prueba con QR en el panel local.\nimport makeWASocket,{useMultiFileAuthState,DisconnectReason} from '@whiskeysockets/baileys';\nimport pino from 'pino';\nimport QRCode from 'qrcode';\nimport {mkdir,chmod,readFile,writeFile,rename} from 'node:fs/promises';\nimport {join} from 'node:path';\nimport {randomUUID} from 'node:crypto';\nimport {fileURLToPath} from 'node:url';\n\nconst root=fileURLToPath(new URL('./auth_session/panel-v2/',import.meta.url));\nconst pointer=join(root,'active.json');\n\nasync function sessionPath(fresh){\n  await mkdir(root,{recursive:true,mode:0o700});\n  await chmod(root,0o700);\n  let id;\n  if(!fresh){\n    try{\n      const saved=JSON.parse(await readFile(pointer,'utf8'));\n      if(!/^session-[0-9a-f-]{36}$/.test(saved.id))throw Error('Invalid session');\n      id=saved.id;\n    }catch(e){if(e.code!=='ENOENT')throw e;}\n  }\n  if(!id){\n    id='session-'+randomUUID();\n    await mkdir(join(root,id),{mode:0o700});\n    const tmp=join(root,'active-'+randomUUID()+'.tmp');\n    await writeFile(tmp,JSON.stringify({id}),{mode:0o600,flag:'wx'});\n    await rename(tmp,pointer);\n  }\n  const path=join(root,id);\n  await mkdir(path,{recursive:true,mode:0o700});\n  await chmod(path,0o700);\n  return path;\n}\n\nexport function createBridge({onStatus,onGroups,onMessage}){\n  let socket=null,active=false,connected=false,generation=0,retries=0,timer,watchdog,authPath;\n  const report=(state,detail='',qrDataUrl=null)=>onStatus({state,detail,qrDataUrl});\n  const isCurrent=(gen,current)=>active&&gen===generation&&current===socket;\n  function stop(detail='Sesión detenida; credenciales conservadas.'){\n    active=false;connected=false;++generation;\n    clearTimeout(timer);clearTimeout(watchdog);\n    const old=socket;socket=null;\n    try{old?.end?.(undefined);}catch{}\n    onGroups([]);report('disconnected',detail);\n  }\n  function fail(detail){\n    stop(detail);report('error',detail);\n  }\n  function watch(gen,ms){\n    clearTimeout(watchdog);\n    watchdog=setTimeout(()=>{\n      if(active&&gen===generation&&!connected)fail('La conexión no respondió. Pulsa Nueva vinculación para generar otro QR.');\n    },ms);\n    watchdog.unref?.();\n  }\n  async function start({fresh=false}={}){\n    if(active&&!fresh)return;\n    if(active)stop();\n    active=true;connected=false;retries=0;\n    const gen=++generation;\n    report('connecting',fresh?'Preparando nueva vinculación...':'Estableciendo sesión de prueba...');\n    watch(gen,45000);\n    try{\n      const path=await sessionPath(fresh);\n      if(!active||gen!==generation)return;\n      authPath=path;\n      await open(gen);\n    }catch(e){\n      if(active&&gen===generation)fail('No se pudo preparar la sesión local. Revisa los permisos del directorio de autenticación.');\n    }\n  }\n  async function open(gen){\n    if(!active||gen!==generation)return;\n    connected=false;report('connecting','Conectando con WhatsApp...');\n    watch(gen,45000);\n    try{\n      const {state,saveCreds}=await useMultiFileAuthState(authPath);\n      if(!active||gen!==generation)return;\n      const current=makeWASocket({\n        auth:state,logger:pino({level:'silent'}),syncFullHistory:false,\n        markOnlineOnConnect:false,browser:['TramiteFlow','Chrome','1.0.0']\n      });\n      socket=current;\n      let qrSequence=0;\n      current.ev.on('creds.update',()=>{\n        if(isCurrent(gen,current))Promise.resolve(saveCreds()).catch(()=>{\n          if(isCurrent(gen,current))fail('No se pudieron guardar las credenciales de vinculación.');\n        });\n      });\n      current.ev.on('connection.update',async u=>{\n        if(!isCurrent(gen,current))return;\n        if(u.connection==='open'){\n          ++qrSequence;connected=true;retries=0;clearTimeout(watchdog);\n          report('connected','Sesión de prueba conectada.');\n          try{await refresh();}catch{if(isCurrent(gen,current))report('connected','Conectado. No fue posible listar grupos; intenta actualizar.');}\n          return;\n        }\n        if(u.connection==='close'){\n          ++qrSequence;connected=false;socket=null;clearTimeout(watchdog);\n          onGroups([]);\n          const code=u.lastDisconnect?.error?.output?.statusCode;\n          if(code===DisconnectReason.loggedOut){\n            stop('WhatsApp desvinculó esta sesión. Pulsa Nueva vinculación para obtener otro QR.');\n            return;\n          }\n          if(++retries>5){fail('No fue posible reconectar. Pulsa Nueva vinculación para intentarlo de nuevo.');return;}\n          report('connecting','Reconectando...');\n          clearTimeout(timer);timer=setTimeout(()=>open(gen),5000);\n          return;\n        }\n        if(u.qr&&!connected){\n          const seq=++qrSequence;\n          watch(gen,90000);\n          try{\n            const png=await QRCode.toDataURL(u.qr,{width:300,margin:4,errorCorrectionLevel:'M'});\n            if(isCurrent(gen,current)&&!connected&&seq===qrSequence){\n              report('qr','Escanea el código desde Dispositivos vinculados. No lo compartas.',png);\n            }\n          }catch{\n            if(isCurrent(gen,current)&&seq===qrSequence)fail('No se pudo generar el QR. Intenta volver a vincular.');\n          }\n        }\n      });\n      current.ev.on('messages.upsert',({messages,type})=>{\n        if(!isCurrent(gen,current)||!connected||type!=='notify')return;\n        for(const m of messages){\n          const groupId=m.key?.remoteJid,sourceId=m.key?.id;\n          if(!groupId?.endsWith('@g.us')||!sourceId||m.key?.fromMe)continue;\n          const text=m.message?.conversation||m.message?.extendedTextMessage?.text;\n          if(typeof text!=='string')continue;\n          const ts=Number(m.messageTimestamp);\n          if(!Number.isFinite(ts)||ts<=0)continue;\n          try{onMessage({groupId,sourceId,text,at:new Date(ts*1000),fromMe:false});}\n          catch{if(isCurrent(gen,current))report('connected','Error procesando un mensaje. Revisa el sistema.');}\n        }\n      });\n    }catch{\n      if(active&&gen===generation)fail('No se pudo iniciar WhatsApp. Pulsa Nueva vinculación o revisa la conexión.');\n    }\n  }\n  async function refresh(){\n    if(!socket||!active||!connected)throw Error('Conecta primero WhatsApp.');\n    const current=socket,gen=generation;\n    const gs=await current.groupFetchAllParticipating();\n    if(isCurrent(gen,current)&&connected)onGroups(Object.values(gs).map(g=>({id:g.id,name:g.subject||'Grupo sin nombre'})));\n  }\n  return {start,stop,refresh};\n}\n"

CSS = """
/* Vinculación WhatsApp */
.wa-pair{display:grid;grid-template-columns:minmax(0,350px) minmax(0,1fr);gap:22px;align-items:center;margin-top:17px;border:1px solid #dce9e7;border-radius:12px;background:#f6fbfa;padding:22px}
.wa-qr{display:flex;align-items:center;justify-content:center;min-height:260px;background:#fff;border:1px solid #e0e7ec;border-radius:10px;padding:12px}
.wa-qr img{display:block;max-width:100%;height:auto;width:300px;aspect-ratio:1}
.wa-instructions h3{margin:0 0 8px;font-size:19px;color:#183044}
.wa-instructions ol{padding-left:21px;line-height:1.8;color:#345360;margin:10px 0 17px}
.wa-instructions .sub{line-height:1.55}
@media(max-width:760px){.wa-pair{grid-template-columns:1fr;padding:12px;gap:14px}.wa-qr{min-height:0}.wa-instructions h3{font-size:17px}}
"""

QR_HELPER = """function waPairing(){
 const qr=S.wa.qrDataUrl;
 if(S.demo||S.wa.state!=='qr'||typeof qr!=='string'||!/^data:image\\/png;base64,[A-Za-z0-9+/=]+$/.test(qr))return '';
 return '<div class="wa-pair"><div class="wa-qr"><img width="300" height="300" src="'+esc(qr)+'" alt="Código QR de vinculación de WhatsApp"></div><div class="wa-instructions"><h3>Vincula tu WhatsApp de prueba</h3><ol><li>Abre WhatsApp Business en tu teléfono.</li><li>Entra en Dispositivos vinculados.</li><li>Pulsa Vincular un dispositivo y escanea este código.</li></ol><p class="sub muted">El código se actualiza automáticamente y desaparece al conectarte. Es privado: no lo compartas ni lo captures en pantalla.</p></div></div>';
}
"""

CONNECT_ACTION = """ if(a==='connect'||a==='new-link'){
   const fresh=a==='new-link';
   modal(fresh?'Nueva vinculación de WhatsApp':'Conectar WhatsApp de prueba','<div class="notice">'+(fresh?'Se generará una sesión local nueva sin borrar pedidos, tarifas ni las credenciales anteriores. Si la sesión anterior sigue vinculada, desvincúlala primero desde el teléfono.':'Detén primero el conector anterior con Ctrl+C. Se reutilizará la sesión de prueba guardada, si existe.')+' Utiliza únicamente una cuenta de prueba. Esta integración no es oficial.</div><label><input class="rowcheck" name="confirm" type="checkbox" required> Confirmo que es una cuenta y grupos autorizados de prueba.</label>',()=>api('wa-connect',{confirm:true,fresh}),fresh?'Generar QR':'Conectar');return;
 }
"""

def replace_once(text, old, new, name):
    if old not in text:
        raise RuntimeError(f"No se encontró el marcador esperado en {name}. No se aplicaron cambios.")
    if text.count(old) != 1:
        raise RuntimeError(f"Marcador ambiguo en {name}. No se aplicaron cambios.")
    return text.replace(old, new, 1)

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument("--project",type=Path,default=Path.home()/"Proyectos"/"tramiteflow")
    root=ap.parse_args().project.expanduser().resolve()
    files=["panel/server.mjs","panel/public/app.js","panel/public/style.css","whatsapp-service/panel-bridge.mjs"]
    before={name:(root/name).read_text(encoding="utf-8") for name in files}
    if "function waPairing()" in before["panel/public/app.js"] and "panel-v2/" in before["whatsapp-service/panel-bridge.mjs"]:
        print("La actualización QR ya está instalada.")
        return
    if "const auth=fileURLToPath(new URL('./auth_session/',import.meta.url));" not in before["whatsapp-service/panel-bridge.mjs"]:
        raise RuntimeError("El conector no coincide con la versión original. No se aplicaron cambios.")
    server=before["panel/server.mjs"]
    server=replace_once(server,"style-src 'self' 'unsafe-inline'; object-src", "style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src","server.mjs")
    server=replace_once(server,"await bridge.start();break;","await bridge.start({fresh:a.fresh===true});break;","server.mjs")
    app=before["panel/public/app.js"]
    app=replace_once(app,"function whatsapp(){",QR_HELPER+"function whatsapp(){","app.js")
    app=replace_once(app,"S.wa.state==='qr'?'Esperando QR':S.wa.state==='connecting'?'Conectando':'Desconectado'","S.wa.state==='qr'?'Escanea el QR':S.wa.state==='connecting'?'Conectando':S.wa.state==='error'?'Error de conexión':'Desconectado'","app.js")
    app=replace_once(app,"button('Conectar','connect',true,' '+(connected?'disabled':''))+button('Detener','disconnect')","button('Conectar','connect',true,' '+(connected||S.wa.state==='connecting'||S.wa.state==='qr'?'disabled':''))+button('Nueva vinculación','new-link')+button('Detener','disconnect')","app.js")
    app=replace_once(app,"+'</div></div>')+(S.demo?panel('Simular un mensaje'","+'</div></div>'+waPairing())+(S.demo?panel('Simular un mensaje'","app.js")
    lines=app.splitlines(keepends=True)
    matches=[i for i,line in enumerate(lines) if line.startswith(" if(a==='connect'){modal(")]
    if len(matches)!=1:raise RuntimeError("No se encontró la acción Conectar original. No se aplicaron cambios.")
    lines[matches[0]]=CONNECT_ACTION
    app="".join(lines)
    after={"panel/server.mjs":server,"panel/public/app.js":app,"panel/public/style.css":before["panel/public/style.css"]+CSS,"whatsapp-service/panel-bridge.mjs":BRIDGE}
    backup=root/"backups"/("qr-"+datetime.now().strftime("%Y%m%d-%H%M%S-%f"))
    for name in files:
        dest=backup/name;dest.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(root/name,dest)
    for name,value in after.items():
        (root/name).write_text(value,encoding="utf-8")
        print("OK:",name)
    print("Respaldo de los archivos anteriores:",backup)
    print("Actualizado. No se tocaron la base de datos ni las credenciales existentes.")

if __name__=="__main__":
    try:main()
    except Exception as e:sys.exit(str(e))
