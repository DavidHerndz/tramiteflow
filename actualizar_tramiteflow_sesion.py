#!/usr/bin/env python3
"""Actualización de sesión recordada de TrámiteFlow. Sin servicios externos ni dependencias nuevas."""
import argparse
import shutil
import sys
from datetime import datetime
from pathlib import Path

PATCHES = {'panel/auth.mjs': [['function issue(user,req,res){', 'function issue(user,req,res,remember=false){\n   const duration=remember&&(!req.tfMobile||req.tfMobile.proxy||req.socket?.encrypted)?14*86400000:LIFE;'], ['Date.now()+LIFE', 'Date.now()+duration'], ['cookie(t,LIFE/1000)', 'cookie(t,duration/1000)'], ["issue(u,req,res);audit(u,'Inicio de sesión');", "issue(u,req,res,a.remember==='on');audit(u,'Inicio de sesión');"], ['return {setupRequired:', "function logoutAll(req,res,user){\n   run('DELETE FROM tf_sessions WHERE user_id=?',user.id);\n   logout(req,res,null);audit(user,'Cierre en todos los dispositivos');\n }\n return {logoutAll,setupRequired:"]], 'panel/server.mjs': [["if(path==='/auth/password'){", "if(path==='/auth/logout-all'){auth.logoutAll(req,res,user);return send(res,200,{ok:true});}\n    if(path==='/auth/password'){"]], 'panel/public/login.html': [['<button id="login-submit"', '<div id="remember-block" hidden><label style="display:flex;align-items:center;gap:10px;cursor:pointer"><input style="width:18px;height:18px;margin:0;padding:0;min-height:0" type="checkbox" name="remember">Recordar mi sesión por 14 días</label><small class="muted">Solo en tu dispositivo personal.</small></div><button id="login-submit"']], 'panel/public/login.js': [['setup=b.setupRequired;', "setup=b.setupRequired;\n $('#remember-block').hidden=setup||!window.isSecureContext;"]], 'panel/public/app.js': [["'change-password','logout','close-modal'", "'change-password','logout','logout-all','close-modal'"], ["button('Cambiar contraseña','change-password')", "button('Cambiar contraseña','change-password')+button('Cerrar todas mis sesiones','logout-all')"], ["if(a==='logout'){", "if(a==='logout-all'){\n  modal('Cerrar todas mis sesiones','<p>Se cerrará tu cuenta de TrámiteFlow en todos los navegadores, incluido este. La captura de WhatsApp seguirá funcionando mientras el servidor esté activo.</p>',async()=>{await authRequest('logout-all');location.replace('/login');},'Cerrar sesiones');return true;\n }\n if(a==='logout'){"]]}
NEW = {'panel/recordar.test.mjs': "import assert from 'node:assert/strict';\nimport {DatabaseSync} from 'node:sqlite';\nimport {createAuth} from './auth.mjs';\nconst db=new DatabaseSync(':memory:'),auth=createAuth(db,{demo:true});\nconst user={name:'Prueba',username:'admin',password:'Solo-ficticia-7834'};\nlet cookie;const res={setHeader(k,v){cookie=v}};\nconst request=()=>({headers:{},socket:{},tfMobile:{proxy:true}});\nconst req=request();\nauth.setup({...user,code:auth.setupCode()},req,res);\nassert.match(cookie,/Max-Age=28800/);\nfunction enter(remember){\n const r=request();auth.login({...user,remember},r,res);\n assert.match(cookie,/HttpOnly; SameSite=Strict/);\n assert.match(cookie,/; Secure/);\n assert.ok(cookie.includes('Max-Age='+(remember==='on'?1209600:28800)));\n r.headers.cookie=cookie.split(';')[0];return r;\n}\nconst a=enter('on'),b=enter(undefined);\nconst now=Date.now;\ntry{\n Date.now=()=>now()+8*86400000;assert.ok(auth.current(a));assert.equal(auth.current(b),null);\n Date.now=()=>now()+15*86400000;assert.equal(auth.current(a),null);\n}finally{Date.now=now;}\nauth.logout(a,res,auth.current(a));assert.equal(auth.current(a),null);assert.match(cookie,/Max-Age=0/);\nconst c=enter('on'),d=enter('on');\nauth.logoutAll(c,res,auth.current(c));assert.equal(auth.current(d),null);assert.equal(auth.current(c),null);\nconst e=enter('on');auth.changePassword(auth.current(e),{oldPassword:user.password,password:'Otra-ficticia-4488'},e,res);assert.equal(auth.current(e),null);\ndb.close();console.log('OK: 8 horas, 14 días, vencimiento, salida individual, cierre global y cambio de contraseña.');\n"}

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--project", type=Path, default=Path.home()/"Proyectos"/"tramiteflow")
    root = parser.parse_args().project.expanduser().resolve()
    old = {}
    modified = {}
    for name in PATCHES:
        path = root / name
        if not path.is_file():
            raise RuntimeError(f"No se encuentra {name}. Verifica la ruta y la actualización de pedidos anterior.")
        old[name] = path.read_text(encoding="utf-8")
    if "/auth/logout-all" in old["panel/server.mjs"]:
        if all((root/name).is_file() for name in NEW):
            print("La actualización de sesión recordada ya está instalada.")
            return
        raise RuntimeError("Instalación parcial detectada. No se modificó nada; consulta antes de continuar.")
    if "linkConfig as config" not in old["panel/server.mjs"]:
        raise RuntimeError("Primero instala la actualización de enlace.")
    for name, operations in PATCHES.items():
        content = old[name]
        for before, after in operations:
            if before is None:
                if after in content:
                    raise RuntimeError(f"El bloque ya existe en {name}. No se modificó nada.")
                content += after
            else:
                if content.count(before) != 1:
                    raise RuntimeError(f"No coincide la versión de {name}. No se modificó nada. Comparte el error sin datos privados.")
                content = content.replace(before, after, 1)
        modified[name] = content
    for name in NEW:
        if (root/name).exists():
            raise RuntimeError(f"Ya existe {name}. No se modificó nada.")
    backup = root/"backups"/("recordar-"+datetime.now().strftime("%Y%m%d-%H%M%S-%f"))
    for name in old:
        target = backup/name
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(root/name,target)
    written_new = []
    try:
        for name, content in modified.items():
            (root/name).write_text(content, encoding="utf-8")
        for name, content in NEW.items():
            path=root/name
            path.parent.mkdir(parents=True, exist_ok=True)
            written_new.append(path)
            path.write_text(content,encoding="utf-8")
    except Exception:
        for name in old:
            shutil.copy2(backup/name,root/name)
        for path in written_new:
            path.unlink(missing_ok=True)
        raise
    print("OK: Opción Recordar mi sesión instalada.")
    print("Respaldo del código anterior:",backup)
    print("No se han modificado tus archivos de base de datos ni las sesiones de WhatsApp.")
    print("Prueba con node panel/recordar.test.mjs")

if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print("ERROR:",exc,file=sys.stderr)
        sys.exit(1)
