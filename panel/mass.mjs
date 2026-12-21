import {money,norm} from './core.mjs';

const MAX_CLIENTS=800,MAX_ASSIGNMENTS=20000;
const text=v=>String(v??'').trim();
function listIds(values,label,max=MAX_CLIENTS){
  if(!Array.isArray(values)||!values.length||values.length>max)throw Error('Selecciona entre 1 y '+max+' '+label+'.');
  const ids=values.map(v=>Number(v));
  if(ids.some(v=>!Number.isSafeInteger(v)||v<=0)||new Set(ids).size!==ids.length)throw Error('Identificadores de '+label+' inválidos o duplicados.');
  return ids;
}
function parsePrice(value){
  let p=text(value);
  if(/^\d+,\d{1,2}$/.test(p))p=p.replace(',','.');
  return money(p);
}
function csvRows(raw){
  if(typeof raw!=='string'||!raw.trim()||raw.length>1500000)throw Error('El CSV está vacío o supera 1.5 MB.');
  const source=raw.replace(/^\uFEFF/,'');
  const first=source.split(/\r?\n/,1)[0];
  const sep=first.includes(';')&&!first.includes(',')?';':',';
  const rows=[];let row=[],field='',quoted=false,closed=false;
  function endField(){row.push(field);field='';closed=false;}
  function endRow(){endField();if(row.some(v=>v.trim()!==''))rows.push(row);row=[];}
  for(let i=0;i<source.length;i++){
    const c=source[i];
    if(quoted){if(c==='"'){if(source[i+1]==='"'){field+='"';i++;}else{quoted=false;closed=true;}}else field+=c;continue;}
    if(c===sep){endField();continue;}
    if(c==='\n'||c==='\r'){if(c==='\r'&&source[i+1]==='\n')i++;endRow();continue;}
    if(c==='"'&&!field&&!closed){quoted=true;continue;}
    if(c==='"'||closed)throw Error('CSV inválido: revisa las comillas y separadores.');
    field+=c;
  }
  if(quoted)throw Error('CSV inválido: hay comillas sin cerrar.');
  if(field||row.length||closed)endRow();
  if(rows.length<2)throw Error('El CSV necesita encabezados y al menos una fila.');
  if(rows.length>MAX_ASSIGNMENTS+1)throw Error('El CSV supera el máximo de '+MAX_ASSIGNMENTS+' filas.');
  return rows;
}
const headerKey=s=>norm(s).replace(/\s+/g,'_');

export function createMassManager(store){
  const db=store.db;
  const tx=fn=>{db.exec('BEGIN IMMEDIATE');try{const out=fn();db.exec('COMMIT');return out;}catch(e){db.exec('ROLLBACK');throw e;}};
  function importGroups(ids,available){
    if(!Array.isArray(ids)||!ids.length||ids.length>MAX_CLIENTS||ids.some(id=>typeof id!=='string'||id.length>250)||new Set(ids).size!==ids.length)throw Error('Selecciona de 1 a '+MAX_CLIENTS+' grupos distintos.');
    const map=new Map(available.map(g=>[g.id,g]));
    if(ids.some(id=>!map.has(id)))throw Error('Algún grupo ya no está disponible. Actualiza la lista y vuelve a seleccionar.');
    return tx(()=>{
      const existing=new Map(store.clients().filter(c=>c.group_id).map(c=>[c.group_id,c]));
      let created=0,reactivated=0,skipped=0;
      for(const id of ids){
        const c=existing.get(id);
        if(c){if(c.active)skipped++;else{store.changeClient(c.id,{active:true});reactivated++;}}
        else {store.addClient({name:text(map.get(id).name).slice(0,120)||'Grupo sin nombre',groupId:id});created++;}
      }
      return {created,reactivated,skipped,message:created+' nuevas, '+reactivated+' reactivadas, '+skipped+' ya registradas.'};
    });
  }
  function validateClients(values){
    const ids=listIds(values,'papelerías');
    const map=new Map(store.clients().map(c=>[c.id,c]));
    if(ids.some(id=>!map.get(id)?.active))throw Error('Selecciona únicamente papelerías activas.');
    return ids;
  }
  function validateServices(values){
    const ids=listIds(values,'trámites',500);
    const allowed=new Set(store.services().map(x=>x.id));
    if(ids.some(id=>!allowed.has(id)))throw Error('Hay trámites que ya no están disponibles.');
    return ids;
  }
  function preview(assignments,overwrite,blank=0){
    if(!Array.isArray(assignments)||!assignments.length||assignments.length>MAX_ASSIGNMENTS)throw Error('No hay precios válidos o el lote es demasiado grande.');
    const clients=new Map(store.clients().map(c=>[c.id,c]));
    const services=new Map(store.services().map(s=>[s.id,s]));
    const query=db.prepare('SELECT cents FROM rates WHERE client_id=? AND service_id=?');
    let created=0,updated=0,skipped=0,unchanged=0;
    const changes=[],sample=[],seen=new Set();
    for(const x of assignments){
      if(!clients.get(x.clientId)?.active||!services.has(x.serviceId)||!Number.isSafeInteger(x.cents)||x.cents<0)throw Error('El lote contiene una papelería, trámite o precio inválido.');
      const key=x.clientId+':'+x.serviceId;if(seen.has(key))throw Error('El lote repite una combinación de papelería y trámite.');seen.add(key);
      const old=query.get(x.clientId,x.serviceId);let status;
      if(!old){created++;status='Nueva';changes.push(x);}
      else if(old.cents===x.cents){unchanged++;status='Sin cambio';}
      else if(!overwrite){skipped++;status='Conservada';}
      else{updated++;status='Actualizada';changes.push(x);}
      if(sample.length<12)sample.push({client:clients.get(x.clientId).name,service:services.get(x.serviceId).name,price:x.cents,old:old?.cents??null,status});
    }
    return {created,updated,skipped,unchanged,blank,changes,sample};
  }
  function apply(assignments,overwrite,blank=0,onlyPreview=false){
    const work=()=>{
      const p=preview(assignments,overwrite,blank);
      if(!onlyPreview){
        const put=db.prepare('INSERT INTO rates(client_id,service_id,cents) VALUES(?,?,?) ON CONFLICT(client_id,service_id) DO UPDATE SET cents=excluded.cents');
        for(const x of p.changes)put.run(x.clientId,x.serviceId,x.cents);
      }
      const {changes,...result}=p;
      return {...result,message:p.created+' precios nuevos, '+p.updated+' actualizados, '+(p.skipped+p.unchanged)+' conservados.'};
    };
    return onlyPreview?work():tx(work);
  }
  function bulkRates({clientIds,prices,overwrite=false}){
    const clients=validateClients(clientIds);
    if(!Array.isArray(prices)||!prices.length||prices.length>500)throw Error('Indica al menos un precio.');
    const services=validateServices(prices.map(x=>x.serviceId));
    const each=services.map((serviceId,i)=>({serviceId,cents:parsePrice(prices[i].price)}));
    if(clients.length*each.length>MAX_ASSIGNMENTS)throw Error('El lote es demasiado grande.');
    return apply(clients.flatMap(clientId=>each.map(x=>({clientId,...x}))),overwrite===true);
  }
  function copyRates({sourceId,clientIds,overwrite=false}){
    const source=validateClients([sourceId])[0];
    const clients=validateClients(clientIds);
    if(clients.includes(source))throw Error('No selecciones la papelería de origen como destino.');
    const rates=db.prepare('SELECT service_id AS serviceId,cents FROM rates WHERE client_id=? ORDER BY service_id').all(source);
    if(!rates.length)throw Error('La papelería de origen aún no tiene tarifas configuradas.');
    if(clients.length*rates.length>MAX_ASSIGNMENTS)throw Error('El lote es demasiado grande.');
    return apply(clients.flatMap(clientId=>rates.map(x=>({clientId,...x}))),overwrite===true);
  }
  function csvAssignments(raw){
    const rows=csvRows(raw),head=rows[0].map(headerKey);
    const ci=head.indexOf('papeleria_id'),cn=head.indexOf('papeleria'),si=head.indexOf('tramite_id'),sn=head.indexOf('tramite'),pi=head.indexOf('precio_mxn');
    if((ci<0&&cn<0)||(si<0&&sn<0)||pi<0)throw Error('Encabezados requeridos: papeleria o papeleria_id, tramite o tramite_id, precio_mxn.');
    const clients=store.clients(),services=store.services();
    const assignment=[],errors=[];let blank=0;
    const locate=(all,id,name,kind)=>{
      if(id){
        if(!/^\d+$/.test(id))throw Error(kind+': ID inválido.');
        const x=all.find(v=>v.id===Number(id));if(!x)throw Error(kind+': ID no encontrado.');
        if(name&&norm(name)!==norm(x.name)&&norm(name.replace(/^'/,''))!==norm(x.name))throw Error(kind+': el nombre no corresponde al ID.');
        return x;
      }
      if(!name)throw Error(kind+': nombre vacío.');
      const hits=all.filter(x=>norm(x.name)===norm(name));
      if(hits.length!==1)throw Error(kind+': nombre inexistente o ambiguo. Usa el ID de la plantilla.');
      return hits[0];
    };
    const seen=new Set();
    for(let i=1;i<rows.length;i++){
      const r=rows[i],price=text(r[pi]);
      if(r.length!==head.length){errors.push('Fila '+(i+1)+': número de columnas incorrecto.');continue;}
      if(!price){blank++;continue;}
      try{
        const c=locate(clients,text(r[ci]),text(r[cn]),'Papelería');
        if(!c.active)throw Error('La papelería no está activa.');
        const s=locate(services,text(r[si]),text(r[sn]),'Trámite');
        const cents=parsePrice(price),key=c.id+':'+s.id;
        if(seen.has(key))throw Error('Combinación de papelería y trámite repetida.');
        seen.add(key);assignment.push({clientId:c.id,serviceId:s.id,cents});
      }catch(e){errors.push('Fila '+(i+1)+': '+e.message);}
    }
    if(errors.length)throw Error('Corrige '+errors.length+' fila(s). '+errors.slice(0,7).join(' | ')+(errors.length>7?' | …':''));
    if(!assignment.length)throw Error('No hay tarifas para importar. Las celdas de precio vacías se omiten.');
    return {assignment,blank};
  }
  function importCsv({csv,overwrite=false},onlyPreview=false){
    const {assignment,blank}=csvAssignments(csv);
    return apply(assignment,overwrite===true,blank,onlyPreview);
  }
  return {importGroups,bulkRates,copyRates,importCsv};
}
