import {randomBytes,createHash,scryptSync,timingSafeEqual} from 'node:crypto';
const digest=s=>createHash('sha256').update(s).digest('hex');
const secret=()=>randomBytes(32).toString('hex');
const cfg={N:32768,r:8,p:3,maxmem:64*1024*1024};
const LIFE=8*60*60*1000;
const fail=(status,message)=>Object.assign(Error(message),{status});
const safe=(a,b)=>typeof a==='string'&&typeof b==='string'&&timingSafeEqual(Buffer.from(digest(a),'hex'),Buffer.from(digest(b),'hex'));
const hash=(password,salt)=>scryptSync(password,salt,32,cfg).toString('hex');
function passwordOK(p){if(typeof p!=='string'||[...p].length<12||Buffer.byteLength(p)>256)throw fail(400,'Usa una contraseña de al menos 12 caracteres y hasta 256 bytes.');return p;}
function usernameOK(n){if(typeof n!=='string'||!/^[a-zA-Z0-9_.-]{3,32}$/.test(n.trim()))throw fail(400,'Usuario: 3 a 32 letras sin acentos, números, puntos, guiones o guion bajo.');return n.trim().toLowerCase();}
function nameOK(n){if(typeof n!=='string'||!n.trim()||n.trim().length>80)throw fail(400,'Escribe un nombre de hasta 80 caracteres.');return n.trim();}
function roleOK(r){if(!['admin','auxiliar'].includes(r))throw fail(400,'Rol inválido.');return r;}
export const AUX_ROUTES=new Set(['/api/orders','/api/order-status','/api/review','/api/payment']);
export function canAccess(user,path){return user?.role==='admin'||(user?.role==='auxiliar'&&AUX_ROUTES.has(path));}
export function createAuth(db,{demo=false,production=false}={}){
 db.exec(`
 CREATE TABLE IF NOT EXISTS tf_users(id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE, name TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('admin','auxiliar')), active INTEGER NOT NULL DEFAULT 1, salt TEXT NOT NULL, password_hash TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS tf_sessions(token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES tf_users(id), expires INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS tf_sessions_user ON tf_sessions(user_id);
 CREATE TABLE IF NOT EXISTS tf_audit(id INTEGER PRIMARY KEY, at TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL DEFAULT '');
 `);
 const one=(q,...p)=>db.prepare(q).get(...p),all=(q,...p)=>db.prepare(q).all(...p),run=(q,...p)=>db.prepare(q).run(...p);
 const count=()=>one('SELECT count(*) n FROM tf_users').n;
 let setupToken=count()===0?secret():null;
 const cookieName=demo?'tf_demo_sid':production?'tf_prod_sid':'tf_sid';
 const dummySalt=randomBytes(16).toString('hex');
 let attempts=[];
 function throttle(){
   const now=Date.now();attempts=attempts.filter(x=>x>now-60000);
   if(attempts.length>=10)throw fail(429,'Demasiados intentos. Espera un minuto.');
   attempts.push(now);
 }
 function audit(user,action,target=''){
   run('INSERT INTO tf_audit(at,actor,action,target) VALUES(?,?,?,?)',new Date().toISOString(),user?.username||'sistema',action,String(target).slice(0,120));
 }
 const publicUser=u=>u?{id:u.id,username:u.username,name:u.name,role:u.role,active:!!u.active}:null;
 function rawToken(req){const pair=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='));const t=pair?.slice(cookieName.length+1);return /^[a-f0-9]{64}$/.test(t||'')?t:null;}
 function current(req){
   const t=rawToken(req);if(!t)return null;
   return publicUser(one('SELECT u.* FROM tf_sessions s JOIN tf_users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires>? AND u.active=1',digest(t),Date.now()));
 }
 const cookie=(t,age)=>cookieName+'='+t+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+age;
 function issue(user,req,res,remember=false){
   const duration=remember&&(!req.tfMobile||req.tfMobile.proxy||req.socket?.encrypted)?14*86400000:LIFE;
   const existing=rawToken(req);if(existing)run('DELETE FROM tf_sessions WHERE token_hash=?',digest(existing));
   run('DELETE FROM tf_sessions WHERE expires<=?',Date.now());
   const t=secret();run('INSERT INTO tf_sessions VALUES(?,?,?)',digest(t),user.id,Date.now()+duration);
   res.setHeader('Set-Cookie',cookie(t,duration/1000)+((req.socket?.encrypted||req.tfMobile?.proxy)?'; Secure':''));
 }
 function createUser(a,role=a.role){
   const username=usernameOK(a.username),name=nameOK(a.name),r=roleOK(role),p=passwordOK(a.password);
   const salt=randomBytes(16).toString('hex');
   if(one('SELECT id FROM tf_users WHERE username=?',username))throw fail(409,'Ya existe ese usuario.');
   const id=Number(run('INSERT INTO tf_users(username,name,role,salt,password_hash) VALUES(?,?,?,?,?)',username,name,r,salt,hash(p,salt)).lastInsertRowid);
   return publicUser(one('SELECT * FROM tf_users WHERE id=?',id));
 }
 function setup(a,req,res){
   throttle();
   if(count()!==0||!setupToken)throw fail(403,'La configuración inicial ya fue realizada.');
   if(typeof a.code!=='string'||!safe(a.code.trim(),setupToken))throw fail(403,'Código de instalación incorrecto.');
   // Lock and recheck before creating the first user, including other local processes.
   db.exec('BEGIN IMMEDIATE');
   let u;
   try{
     if(count()!==0)throw fail(403,'La configuración inicial ya fue realizada.');
     u=createUser(a,'admin');db.exec('COMMIT');
   }catch(e){db.exec('ROLLBACK');throw e;}
   setupToken=null;attempts=[];issue(u,req,res);audit(u,'Cuenta inicial creada');return u;
 }
 function verify(u,p){
   const valid=typeof p==='string'&&Buffer.byteLength(p)<=256;
   const calculated=hash(valid?p:'invalid',u?.salt||dummySalt);
   return valid&&!!u&&safe(calculated,u.password_hash);
 }
 function login(a,req,res){
   throttle();
   const n=typeof a.username==='string'?a.username.trim().toLowerCase().slice(0,64):'';
   const u=one('SELECT * FROM tf_users WHERE username=?',n);
   if(!verify(u,a.password)||!u.active)throw fail(401,'Usuario o contraseña incorrectos.');
   issue(u,req,res,a.remember==='on');audit(u,'Inicio de sesión');return publicUser(u);
 }
 function logout(req,res,user){
   const t=rawToken(req);if(t)run('DELETE FROM tf_sessions WHERE token_hash=?',digest(t));
   res.setHeader('Set-Cookie',cookie('',0)+((req.socket?.encrypted||req.tfMobile?.proxy)?'; Secure':''));if(user)audit(user,'Cierre de sesión');
 }
 function changePassword(user,a,req,res){
   throttle();const u=one('SELECT * FROM tf_users WHERE id=? AND active=1',user.id);
   if(!verify(u,a.oldPassword))throw fail(400,'Contraseña actual incorrecta.');
   resetPassword(user.id,a.password);audit(user,'Cambio de contraseña propia');logout(req,res,null);
 }
 function resetPassword(id,p){
   const u=one('SELECT id FROM tf_users WHERE id=?',id);if(!u)throw fail(404,'Cuenta no encontrada.');
   const salt=randomBytes(16).toString('hex');
   run('UPDATE tf_users SET salt=?,password_hash=? WHERE id=?',salt,hash(passwordOK(p),salt),id);
   run('DELETE FROM tf_sessions WHERE user_id=?',id);
 }
 function update(user,a){
   const id=Number(a.id),u=one('SELECT * FROM tf_users WHERE id=?',id);if(!u)throw fail(404,'Cuenta no encontrada.');
   const role=roleOK(a.role),name=nameOK(a.name);
   if(typeof a.active!=='boolean')throw fail(400,'Estado inválido.');
   if(user.id===id&&(!a.active||role!=='admin'))throw fail(400,'No puedes quitar tus propios permisos administrativos.');
   if(u.active&&u.role==='admin'&&(!a.active||role!=='admin')&&one("SELECT count(*) n FROM tf_users WHERE active=1 AND role='admin'").n<=1)throw fail(400,'Debe quedar al menos un administrador activo.');
   run('UPDATE tf_users SET name=?,role=?,active=? WHERE id=?',name,role,a.active?1:0,id);
   if(u.role!==role||!!u.active!==a.active)run('DELETE FROM tf_sessions WHERE user_id=?',id);
   audit(user,'Cuenta modificada',u.username);
 }
 function adminReset(user,a){
   const id=Number(a.id),u=one('SELECT * FROM tf_users WHERE id=?',id);if(!u)throw fail(404,'Cuenta no encontrada.');
   if(id===user.id)throw fail(400,'Usa Cambiar contraseña para tu propia cuenta.');
   resetPassword(id,a.password);audit(user,'Contraseña restablecida',u.username);
 }
 function logoutAll(req,res,user){
   run('DELETE FROM tf_sessions WHERE user_id=?',user.id);
   logout(req,res,null);audit(user,'Cierre en todos los dispositivos');
 }
 return {logoutAll,setupRequired:()=>count()===0,setupCode:()=>setupToken,current,setup,login,logout,changePassword,
   list:()=>all('SELECT id,username,name,role,active FROM tf_users ORDER BY username').map(publicUser),
   recent:()=>all('SELECT at,actor,action,target FROM tf_audit ORDER BY id DESC LIMIT 40'),
   add:(user,a)=>{const u=createUser(a);audit(user,'Cuenta creada',u.username);return u;},update,adminReset,audit};
}
