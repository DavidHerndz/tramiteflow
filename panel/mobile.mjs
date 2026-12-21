import {networkInterfaces} from 'node:os';
import {isIPv4} from 'node:net';
import {createServer as http} from 'node:http';
import {createServer as https} from 'node:https';
import {readFileSync} from 'node:fs';
import {X509Certificate} from 'node:crypto';
const vpn=ip=>isIPv4(ip)&&ip.split('.')[0]==='100'&&+ip.split('.')[1]>=64&&+ip.split('.')[1]<=127;
export function config(env,demo,interfaces){
 const ip=env.TF_VPN_IP;
 if(!ip)return null;
 if(!vpn(ip)||!Object.values(interfaces??networkInterfaces()).flat().some(x=>x.address===ip&&!x.internal))throw Error('Usa la IPv4 de NetBird asignada a esta PC. Comprueba netbird status.');
 const phones=new Set((env.TF_PHONES||'').split(',').map(x=>x.trim()));
 if([...phones].some(x=>!vpn(x)||x===ip))throw Error('Indica en TF_PHONES las IPv4 de NetBird de los teléfonos, separadas por comas.');
 const tls=!!(env.TF_CERT||env.TF_KEY);
 if(!tls&&!demo)throw Error('Fuera de DEMO configura TF_CERT y TF_KEY para HTTPS.');
 let options;
 if(tls){
  if(!env.TF_CERT||!env.TF_KEY)throw Error('Se requieren certificado y clave privada.');
  const cert=readFileSync(env.TF_CERT),key=readFileSync(env.TF_KEY),leaf=new X509Certificate(cert);
  if(!leaf.checkIP(ip)||Date.parse(leaf.validTo)<=Date.now()||Date.parse(leaf.validFrom)>Date.now())throw Error('El certificado debe estar vigente e incluir la IP privada de la PC.');
  options={cert,key,minVersion:'TLSv1.2'};
 }
 const host=ip+':8443',origin=(tls?'https':'http')+'://'+host;
 return {ip,phones,host,origin,options};
}
export function permitted(c,req){
 return c.phones.has(req.socket.remoteAddress)&&req.headers.host===c.host&&
 (!req.headers.origin||req.headers.origin===c.origin)&&
 (req.method==='GET'||(req.method==='POST'&&req.headers.origin===c.origin));
}
export function mobileServer(c,handler,ready){
 function route(req,res){
  if(!permitted(c,req)||!req.url.startsWith("/")||req.url.startsWith("//")){res.writeHead(403);res.end();return;}
  let path;try{path=new URL(req.url,c.origin).pathname;}catch{res.writeHead(400);res.end();return;}if(!ready()||path==='/auth/setup'){
   res.writeHead(403,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'});res.end('Configura el primer administrador desde la PC.');return;
  }
  req.tfMobile=c;handler(req,res);
 }
 const server=c.options?https(c.options,route):http(route);
 server.on('error',e=>console.error('Acceso móvil detenido.',e.code));
 server.listen(8443,c.ip,()=>console.log('Celulares autorizados · '+c.origin));
 return server;
}
