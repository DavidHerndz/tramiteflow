import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createAuth} from './auth.mjs';
const db=new DatabaseSync(':memory:'),auth=createAuth(db,{demo:true});
const user={name:'Prueba',username:'admin',password:'Solo-ficticia-7834'};
let cookie;const res={setHeader(k,v){cookie=v}};
const request=()=>({headers:{},socket:{},tfMobile:{proxy:true}});
const req=request();
auth.setup({...user,code:auth.setupCode()},req,res);
assert.match(cookie,/Max-Age=28800/);
function enter(remember){
 const r=request();auth.login({...user,remember},r,res);
 assert.match(cookie,/HttpOnly; SameSite=Strict/);
 assert.match(cookie,/; Secure/);
 assert.ok(cookie.includes('Max-Age='+(remember==='on'?1209600:28800)));
 r.headers.cookie=cookie.split(';')[0];return r;
}
const a=enter('on'),b=enter(undefined);
const now=Date.now;
try{
 Date.now=()=>now()+8*86400000;assert.ok(auth.current(a));assert.equal(auth.current(b),null);
 Date.now=()=>now()+15*86400000;assert.equal(auth.current(a),null);
}finally{Date.now=now;}
auth.logout(a,res,auth.current(a));assert.equal(auth.current(a),null);assert.match(cookie,/Max-Age=0/);
const c=enter('on'),d=enter('on');
auth.logoutAll(c,res,auth.current(c));assert.equal(auth.current(d),null);assert.equal(auth.current(c),null);
const e=enter('on');auth.changePassword(auth.current(e),{oldPassword:user.password,password:'Otra-ficticia-4488'},e,res);assert.equal(auth.current(e),null);
db.close();console.log('OK: 8 horas, 14 días, vencimiento, salida individual, cierre global y cambio de contraseña.');
