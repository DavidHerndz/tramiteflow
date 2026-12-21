// Recupera pedidos inequívocos que la versión anterior dejó pendientes
// exclusivamente por no contar con una tarifa. No utiliza sugerencias de IA.
export function recoverDetectedOrders(store){
 const db=store.db;
 const active=new Set(store.clients().filter(c=>c.active).map(c=>c.id));
 const services=new Set(store.services().map(s=>s.id));
 const rows=db.prepare(`SELECT m.id,m.client_id,a.items_json FROM messages m
  JOIN ai_suggestions a ON a.message_id=m.id
  WHERE m.state='review' AND m.reason='Tarifa pendiente' AND a.status='ready'
  AND a.kind='pedido' AND a.model='reglas'
  AND NOT EXISTS(SELECT 1 FROM orders o WHERE o.message_id=m.id)`).all();
 let recovered=0,skipped=0;
 for(const row of rows){
  try{
   const items=JSON.parse(row.items_json);
   if(!active.has(row.client_id)||!Array.isArray(items)||!items.length||items.length>30)throw Error('Revisión manual requerida.');
   const seen=new Set();
   for(const x of items){
    if(!x||!Number.isSafeInteger(x.serviceId)||!services.has(x.serviceId)||seen.has(x.serviceId)||!Number.isSafeInteger(x.qty)||x.qty<1||x.qty>9999)throw Error('Revisión manual requerida.');
    seen.add(x.serviceId);
   }
   store.resolve(row.id,{action:'register',items});recovered++;
  }catch{skipped++;}
 }
 return {recovered,skipped};
}
