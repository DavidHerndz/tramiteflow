import {norm} from './core.mjs';
import {diaz} from './diaz.mjs';
const ids=/\b(?:[a-zñ]{4}\d{6}[hm][a-zñ]{5}[a-z0-9]{2}|[a-zñ&]{3,4}\d{6}[a-z0-9]{3}|\d{8,20})\b/g;
export function cleanLine(input){
 let t=norm(input).replace(/\.pdf$/,'').replace(/[_*:#\-]+/g,' ').replace(/\s+/g,' ').trim();
 const refs=t.match(ids)||[];
 t=t.replace(ids,' ').replace(/\s+/g,' ').trim();
 const m=t.match(/(?:^|\s)(?:folio\s*)?(\d{1,7})[.!? ]*$/);
 if(m){refs.push(m[1]);t=t.slice(0,m.index).trim()}
 return {t,refs};
}
function index(services){
 const aliases=new Map();
 for(const s of services){
  const extra=diaz.find(x=>x[0]===s.name)?.[2]||'';
  for(const k of [s.name,...(s.aliases||'').split(','),...extra.split(',')].map(norm).filter(Boolean))
   aliases.set(k,aliases.has(k)&&aliases.get(k)!==s.id?null:s.id);
 }
 return aliases;
}
const numbers={un:1,una:1,uno:1,dos:2,tres:3,cuatro:4,cinco:5,seis:6,siete:7,ocho:8,nueve:9,diez:10};
export function parse4(text,services){
 const ignore={kind:'ignore'},review=reason=>({kind:'review',reason});
 if(!text||text.length>1800||/[$🧾]|\b(?:precio|cuanto|cuesta|costo|cotiza|cotizacion|ofrece|horario|a como|tienen|tienes|disponible|ya quedo|ya salio|ya mande|ya envie)\b/u.test(norm(text)))return ignore;
 let {t,refs}=cleanLine(text);
 if(!t||refs.length&&/^(curp|rfc|idcif|nss|folio|datos|numero)$/.test(t))return {...ignore,refs};
 if(/\b(?:cancel\w*|anul\w*|corrig\w*|correccion|me equivoque)\b/.test(t))
  return /\b(acta\w*|nacimiento|matrimonio|divorcio|defuncion|pedido|anterior|rfc|cfe|curp|imss|sat|tramite)\b/.test(t)?review('Posible cancelación o corrección. Verifica el pedido original.'):ignore;
 t=t.replace(/^(?:hola|buen dia|buenos dias|buenas tardes|buenas noches)[,! ]+/,'').replace(/^¿/,'').replace(/[, ]+(?:por favor|porfa|gracias|porfis)[?!., ]*$/,'').trim();
 const request=/^(?:me (?:podrias ayudar a sacar|puedes ayudar con|puedes apoyar con|ayudas con|apoyas con|puedes hacer|puedes sacar|haces|sacas|mandas)|necesito|quiero|solicito|mandame|enviame|favor de sacar)\s+/;
 const explicit=request.test(t);
 if(!explicit&&/[?¿]/.test(text))return ignore;
 t=t.replace(request,'').replace(/[.!?,]+$/,'').trim();
 const aliases=index(services),result=new Map();
 function unit(s){
  const n=s.match(/^(\d{1,3}|un|una|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)\s+(.+)$/);
  const qty=n?(numbers[n[1]]??Number(n[1])):1;
  const item=n?n[2]:s;
  const id=aliases.get(item);
  if(!id||!qty)return false;
  result.set(id,(result.get(id)||0)+qty);return true;
 }
 function split(s){
  if(unit(s))return true;
  for(const m of s.matchAll(/\s+y\s+|\s*,\s*|\s*\+\s*/g)){
   if(unit(s.slice(0,m.index)))return split(s.slice(m.index+m[0].length));
  }
  return false;
 }
 if(!split(t)){
  if((explicit&&/\b(acta\w*|rfc|curp|nss|cfe|sat|constancia|afore|imss|issste|infonavit|recibo|permiso|matrimonio|defuncion|nacimiento|divorcio)\b/.test(t))||result.size||/^(?:\d+ |un |una )?(?:actas?|rfc|nss|recibo|constancia|permiso|cita sat|vigencia|afore|reviso de luz)$/.test(t)||aliases.has(t))return review('Falta precisar el trámite o la cantidad');
  return ignore;
 }
 if([...result.values()].some(q=>q>999))return review('Verifica la cantidad');
 return {kind:'order',refs,items:[...result].map(([serviceId,qty])=>({serviceId,qty}))};
}
export function pdfHint(text,services){
 const {t,refs}=cleanLine(text.replace(/^(act|rfc)(?=\d{1,7}\.pdf$)/i,'$1 '));
 const id=index(services).get(t)||index(services).get(t.replace(/^act +/,'acta de '));
 const family=!id&&/^(act|acta|rfc)$/.test(t)?(t==='rfc'?'rfc':'act'):null;
 return {refs,id,family,unknown:!!t&&!id&&!family};
}
