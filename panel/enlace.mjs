import {config,mobileServer} from './mobile.mjs';
import {isIPv4} from 'node:net';
export function linkConfig(env,demo,interfaces){
 if(!env.TF_LINK)return config(env,demo,interfaces);
 if(!demo&&env.TF_REMOTE!=='production')throw Error('El enlace de operación requiere habilitación explícita.');
 if(!env.TF_VPN_IP)throw Error('Indica TF_VPN_IP.');
 const host=env.TF_LINK.trim().toLowerCase().replace(/^https:\/\//,'').replace(/\/$/,'');
 if(!/^[a-z0-9][a-z0-9-]{0,61}[a-z0-9]\.[a-z0-9-]+\.netbird\.services$/.test(host))throw Error('Copia el nombre completo asignado por NetBird, sin ruta.');
 const phones={has(ip){return isIPv4(ip)&&ip.startsWith('100.')&&+ip.split('.')[1]>=64&&+ip.split('.')[1]<=127;}};
 const c=config({TF_VPN_IP:env.TF_VPN_IP,TF_PHONES:env.TF_VPN_IP==='100.64.0.1'?'100.64.0.2':'100.64.0.1'},true,interfaces);
 return {...c,host,origin:'https://'+host,phones,proxy:true};
}
export function linkServer(c,handle,ready){
 if(!c.proxy)return mobileServer(c,handle,ready);
 return mobileServer(c,(req,res)=>{
  const path=new URL(req.url,c.origin).pathname;
  if((req.method==='POST'&&path.startsWith('/api/')&&!['/api/payment','/api/statement-submit','/api/cut-prepare','/api/cut-close','/api/review','/api/order-status'].includes(path))||['/api/wa-connect','/api/wa-stop','/api/wa-refresh','/api/ai-enable','/api/ai-test','/api/ai-check','/api/capture-activate'].includes(path)||path.startsWith('/api/user-')){
   res.writeHead(403,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'Esta operación se realiza desde la computadora.'}));return;
  }
  handle(req,res);
 },ready);
}
