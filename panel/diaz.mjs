export const diaz=[
['Acta de nacimiento',45,'nacimiento,actas de nacimiento,de nacimiento'],
['Acta de matrimonio',45,'matrimonio,actas de matrimonio,de matrimonio'],
['Acta de divorcio',45,'divorcio,actas de divorcio,de divorcio'],
['Acta de defunción',45,'defuncion,actas de defuncion,de defuncion'],
['Búsqueda de RFC con CURP',90,'busqueda con curp,rfc con curp,buscar rfc con curp,rfc por curp,busqueda rfc con curp'],
['Búsqueda con idCIF y RFC',50,'idcif y rfc,id cif y rfc,rfc con idcif,idcif rfc,rfc y idcif,busqueda de rfc con idcif'],
['Desbloqueo de RFC',130,'desbloqueo rfc'],
['Cita SAT presencial',340,'cita presencial sat'],
['Opinión de cumplimiento',40,'opinion cumplimiento'],
['Cédula de Datos Fiscales (CDF)',45,'cdf,cedula de datos fiscales'],
['Asignación NSS',60,'asignacion de nss,asignacion nss imss'],
['Receta médica IMSS',65,'receta media imss,receta imss'],
['Vigencia IMSS',55,'vigencia del imss'],
['Semanas cotizadas IMSS',60,'semanas cotizadas'],
['Número de seguro social',50,'numero de seguridad social,numero de seguro social imss'],
['No derechohabiente IMSS',15,'no derechohabiente,no derechohabiencia imss'],
['Historial laboral ISSSTE',60,'historial issste'],
['No afiliación ISSSTE',15,'no afiliacion al issste'],
['Histórico Infonavit',135,'historico de infonavit'],
['Localización de contraseña Infonavit',120,'localizacion de contrasena'],
['Desbloqueo de cuenta Infonavit',170,'desbloqueo de cuenta'],
['Aviso de retención Infonavit',110,'aviso de retencion'],
['Resumen de movimientos Mi Ahorro',85,'resumen de movimientos mi ahorro infonavit'],
['Perfil y saldo AFORE',200,'perfil y saldo de afore,perfil saldo afore'],
['Permiso de circulación vehicular Guerrero',130,'permiso guerrero'],
['Permiso para circular CDMX',150,'permiso cdmx'],
['Permiso para circular sin placas EDOMEX',150,'permiso sin placas edomex'],
['Constancia de no inhabilitación nacional',70,'no inhabilitacion nacional'],
['CFE',15,'recibo de luz,recibos de luz,recibo cfe,recibo de cfe'],
['CURP',5,'curps']
];
export function applyDiaz(store,id,overwrite=false){
 const db=store.db;
 db.exec('BEGIN IMMEDIATE');
 try{
  if(!store.clients().some(c=>c.id===id&&c.active))throw Error('Selecciona una papelería activa.');
  let count=0;
  for(const [name,price] of diaz){
   const s=store.services().find(x=>x.name===name);
   if(!s)throw Error('El catálogo cambió. Revisa '+name);
   if(!overwrite&&db.prepare('SELECT 1 FROM rates WHERE client_id=? AND service_id=?').get(id,s.id))continue;
   store.rate({clientId:id,serviceId:s.id,price});count++;
  }
  db.exec('COMMIT');return count;
 }catch(e){db.exec('ROLLBACK');throw e}
}
