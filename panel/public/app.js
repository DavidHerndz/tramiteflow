const $=s=>document.querySelector(s), esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const mx=c=>new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}).format(c/100);
const date=d=>new Date(d+'T12:00:00Z').toLocaleDateString('es-MX',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const add=(d,n)=>{const x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)};
const icons={home:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',wa:'<path d="M21 11.5a8.5 8.5 0 0 1-12.2 7.6L3 21l1.8-5.6A8.5 8.5 0 1 1 21 11.5Z"/><path d="M9 8c0 3.5 2 5.5 6 7"/>',users:'<circle cx="9" cy="8" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3M16 5a3 3 0 0 1 0 6M18 14a6 6 0 0 1 3 4v3"/>',tag:'<path d="M3 3h8l10 10-8 8L3 11z"/><circle cx="7.5" cy="7.5" r="1"/>',orders:'<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2h6v2M9 10h6M9 14h6M9 18h4"/>',alert:'<path d="M12 3 2 21h20zM12 9v5M12 17h.01"/>',calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4M17 3v4M3 10h18M8 15h3M14 15h2"/>',wallet:'<rect x="3" y="5" width="18" height="15" rx="2"/><path d="M21 10h-6a2 2 0 0 0 0 4h6M16 12h.01"/>',chart:'<path d="M4 3v17h17M8 16V9M13 16V5M18 16v-4"/>',settings:'<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="9"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/>',plus:'<path d="M12 5v14M5 12h14"/>',chevron:'<path d="m9 18 6-6-6-6"/>',file:'<path d="M5 3h9l5 5v13H5zM14 3v6h5M8 13h8M8 17h6"/>',check:'<path d="m5 12 4 4L19 6"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v6l4 2"/>'};
const ic=n=>'<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">'+(icons[n]||'')+'</svg>';
icons.debts=icons.wallet;
const nav=[['OPERACIÓN',[['home','Inicio'],['wa','WhatsApp'],['users','Papelerías'],['tag','Trámites y tarifas'],['orders','Pedidos'],['alert','Revisión inteligente']]],['FINANZAS',[['calendar','Cortes semanales'],['send','Envíos de cobro'],['wallet','Cobranza'],['debts','Adeudos'],['chart','Reportes']]],['SISTEMA',[['settings','Configuración']]]];
let page='home',S=null,start=null,selected=null;
const admin=()=>S?.user?.role==='admin';
const auxActions=new Set(['prev','next','new-order','order-status','review','dismiss-review','review-add','cut-detail','close-detail','copy-cut','new-payment','csv-cuts','csv-orders','change-password','logout','logout-all','close-modal']);
const allowed=a=>admin()||auxActions.has(a)||(a.startsWith('nav-')&&a!=='nav-wa'&&a!=='nav-send'&&a!=='nav-debts');
const button=(label,act,primary=false,extra='')=>!allowed(act)?'':'<button class="btn '+(primary?'primary':'')+'" data-act="'+act+'" '+extra+'>'+label+'</button>';
const pill=(t,style='')=>'<span class="pill '+style+'">'+esc(t)+'</span>';
const heading=(t,desc,actions='')=>'<div class="heading"><div><h1>'+t+'</h1><p>'+desc+'</p></div><div class="actions">'+actions+'</div></div>';
const period=()=>'<div class="period">'+button('‹','prev')+'<strong>'+date(S.period.start)+' – '+date(S.period.end)+'</strong>'+button('›','next')+'</div>';
const panel=(title,body,action='')=>'<section class="panel"><div class="panelhead"><h2>'+title+'</h2>'+action+'</div>'+body+'</section>';
const empty=(t,desc='')=>'<div class="empty">'+ic('file')+'<strong>'+esc(t)+'</strong>'+esc(desc)+'</div>';
const table=(headers,rows)=>rows.length?'<div class="tablewrap"><table><thead><tr>'+headers.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table></div>':empty('Sin registros','Aparecerán aquí cuando se registren datos.');
const row=(cells,text='')=>'<tr data-search="'+esc(text.toLowerCase())+'">'+cells.map(c=>'<td>'+c+'</td>').join('')+'</tr>';
const search=(placeholder)=>'<input class="search" data-search-input placeholder="'+esc(placeholder)+'">';
const opts=(items,value,format=x=>x.name)=>items.map(x=>'<option value="'+esc(x.id)+'" '+(String(value)===String(x.id)?'selected':'')+'>'+esc(format(x))+'</option>').join('');
const clientSel=(v)=>'<select name="clientId" required><option value="">Seleccionar papelería</option>'+opts(S.clients.filter(c=>c.active),v)+'</select>';
const serviceSel=(v)=>'<select name="serviceId" required><option value="">Seleccionar trámite</option>'+opts(S.services,v)+'</select>';
const field=(name,el)=>'<div class="field"><label>'+name+'</label>'+el+'</div>';
const inp=(n,v='',type='text',attrs='')=>'<input name="'+n+'" value="'+esc(v)+'" type="'+type+'" '+attrs+'>';
const status=s=>pill(({solicitado:'Pendiente',entregado:'Enviado',cancelado:'Cancelado'})[s]||s,s==='entregado'?'ok':s==='cancelado'?'bad':'');
const validOrders=()=> (S.cut?.status==='closed'?S.cut.orders:S.orders).filter(o=>o.status!=='cancelado'&&(!o.needs_pdf||o.status==='entregado'));
function summary(){
 const map=new Map(S.clients.map(c=>[c.id,{...c,qty:0,total:0,paid:0,review:0,unpriced:0}]));
 for(const o of validOrders()){if(!map.has(o.client_id))continue;const c=map.get(o.client_id);if(S.cut?.status==='closed'&&['calendar','wallet','chart'].includes(page))c.name=o.client;c.qty+=o.qty;if(o.pricing_pending)c.unpriced+=o.qty;else c.total+=o.qty*o.cents;}
 for(const p of S.payments){const c=map.get(p.client_id);if(c)c.paid+=p.cents;}
 for(const r of S.review){const c=map.get(r.client_id);if(c)c.review++;}
 return [...map.values()].map(c=>({...c,balance:c.total-c.paid}));
}
const totals=()=>summary().reduce((s,c)=>({total:s.total+c.total,paid:s.paid+c.paid,qty:s.qty+c.qty,balance:s.balance+c.balance,unpriced:s.unpriced+c.unpriced}),{total:0,paid:0,qty:0,balance:0,unpriced:0});
function metric(title,val,desc,icon){return '<div class="metric"><div class="metrichead">'+title+'<span class="metricicon">'+ic(icon)+'</span></div><strong>'+val+'</strong><small>'+desc+'</small></div>'}
const metricGrid=()=>{const t=totals();return '<div class="metrics">'+metric('Total de trámites',t.qty.toLocaleString('es-MX'),'Trámites incluidos en el corte','orders')+metric(t.unpriced?'Importe calculado':'Importe del corte',mx(t.total),t.unpriced?'Subtotal; faltan precios':'Total registrado en la semana','chart')+metric(t.unpriced?'Saldo conocido':'Por cobrar',mx(t.balance),t.unpriced?'No incluye trámites sin tarifa':'Saldo pendiente','wallet')+metric('Pagos registrados',mx(t.paid),'Pagos de este período','check')+'</div>'};
function home(){
 const t=totals(),s=summary().sort((a,b)=>b.total-a.total).slice(0,5);
 const daynames=['Sáb','Dom','Lun','Mar','Mié','Jue','Vie'];
 const counts=Array.from({length:7},(_,i)=>validOrders().filter(o=>o.day===add(S.period.start,i)).reduce((n,o)=>n+o.qty,0)),max=Math.max(1,...counts);
 const bars='<div class="bars">'+counts.map(v=>'<div class="barwrap"><b>'+v+'</b><div class="bar" style="height:'+Math.max(2,v/max*85)+'%"></div></div>').join('')+'</div><div class="barlabels">'+daynames.map(d=>'<span>'+d+'</span>').join('')+'</div>';
 const ranks=s.some(c=>c.total)?'<div class="rank">'+s.filter(c=>c.total).map(c=>'<div><div class="rankline"><span>'+esc(c.name)+'</span><b>'+mx(c.total)+'</b></div><div class="progress"><div style="width:'+Math.max(1,c.total/Math.max(1,s[0].total)*100)+'%"></div></div></div>').join('')+'</div>':empty('Sin trámites','Una vez registrados, verás las papelerías con más actividad.');
 return heading('Resumen de operaciones','Control de trámites y cobranza por semana.',period())+(S.review.length?'<div class="notice">Hay '+S.review.length+' mensajes pendientes de revisión. Los importes son preliminares. '+button('Revisar','nav-alert')+'</div>':'')+pricingNotice()+metricGrid()+'<div class="split">'+panel('Actividad diaria',bars+(validOrders().some(o=>o.day<S.period.start)?'<p class="sub muted">Hay pedidos con fecha original anterior incluidos en el período de cobro; no aparecen en las barras de esta semana.</p>':''))+panel('Papelerías principales',ranks)+'</div>'+panel('Pedidos recientes',orderTable(S.orders.slice(0,8)),button('Ver pedidos','nav-orders'));
}
function clients(){
 const ss=summary();
 return heading('Papelerías','Configura cada cliente y sus precios individuales.',button('Importar desde WhatsApp','import-groups')+button(ic('plus')+' Nueva papelería','new-client',true))+panel('Clientes ('+S.clients.length+')',table(['Papelería','Origen','Tarifas','En corte','Pendientes','Estado','Acciones'],ss.map(c=>row(['<strong>'+esc(c.name)+'</strong>',c.group_id?'Grupo vinculado':'Manual',S.rates.filter(r=>r.client_id===c.id).length+' / '+S.services.length,c.qty,S.orders.filter(o=>o.needs_pdf&&o.client_id===c.id&&o.status==='solicitado').reduce((n,o)=>n+o.qty,0),pill(c.active?'Activa':'Inactiva',c.active?'ok':''),button('Tarifas','client-rates',false,'data-id="'+c.id+'"')+' '+(S.template&&c.active?button('Tarifa Díaz','diaz',false,'data-id="'+c.id+'"')+' ':'')+button('Editar','edit-client',false,'data-id="'+c.id+'"')],c.name))),search('Buscar papelería...'));
}
function services(){
 return heading('Trámites y tarifas','Catálogo dinámico. Los precios se asignan por papelería.',button(ic('plus')+' Nuevo trámite','new-service',true))+panel('Catálogo de trámites',table(['Trámite','Alias reconocidos','Clientes con tarifa','Acciones'],S.services.map(s=>row(['<strong>'+esc(s.name)+'</strong>','<span class="sub muted">'+esc(s.aliases)+'</span>',S.rates.filter(r=>r.service_id===s.id).length,button('Editar','edit-service',false,'data-id="'+s.id+'"')],s.name+' '+s.aliases))),search('Buscar trámite...'))+(admin()?panel('Tarifas por lote',massTools())+panel('Precios personalizados','<p>Selecciona una papelería para consultar o modificar su lista de precios. El precio de un pedido existente no cambia.</p><div class="actions"><select id="tariff-client" aria-label="Papelería"><option value="">Elige una papelería</option>'+opts(S.clients)+'</select>'+button('Administrar tarifas','choose-rates',true)+'</div>'):'');
}
function orderTable(items){return table(['Fecha','Papelería','Trámite','Cant.','Importe','Estado','Acciones'],items.map(o=>row([date(o.day)+(o.day<S.period.start?' '+pill('De período previo','warn'):''),esc(o.client),esc(o.service),o.qty,pendingPriceCell(o),status(o.status), (o.pricing_pending?button('Configurar tarifa','client-rates',true,'data-id="'+o.client_id+'"')+' ':'')+button('Editar estado','order-status',false,'data-id="'+o.id+'"')],o.client+' '+o.service+' '+o.status)));}
function orders(){return heading('Pedidos','Los pedidos nuevos se cobran al enviarse. El importe pendiente es informativo.',button(ic('plus')+' Registrar pedido','new-order',true)+period())+pricingNotice()+panel('Pedidos de la semana ('+S.orders.length+')',orderTable(S.orders),search('Buscar papelería o trámite...'))+(S.older?.length?panel('Pendientes de semanas anteriores',orderTable(S.older)):'')+aiDetectedOrders();}
function reviews(){return heading('Revisión inteligente','Revisa las interpretaciones de mensajes e identifica los pedidos pendientes.',period())+panel('Inteligencia artificial local',aiOverview())+panel('Pendientes ('+S.review.length+')',S.review.length?S.review.map(r=>'<div class="review"><div><strong>'+esc(r.client)+'</strong>'+pill(r.reason,'warn')+' <span class="muted sub">'+date(r.day)+'</span>'+aiSuggestion(r)+'<p class="sub">Consulta el grupo de origen. El sistema no guarda el texto original.</p></div><div class="actions">'+button('Resolver','review',true,'data-id="'+r.id+'"')+button('Descartar','dismiss-review',false,'data-id="'+r.id+'"')+'</div></div>').join(''):empty('Todo al día','Los mensajes ambiguos se muestran aquí antes de incluirlos en el corte.'));}
function cuts(){
 const ss=summary().filter(c=>c.qty||c.paid||c.review).sort((a,b)=>b.balance-a.balance);
 const c=ss.find(c=>c.id===selected);
 return heading('Cortes semanales','Consolidado por papelería de sábado a viernes.',period())+cutStatus()+pricingNotice()+metricGrid()+panel('Estados de cuenta',table(['Papelería','Trámites','Total','Pagado','Por cobrar','Acción'],ss.map(c=>row(['<strong>'+esc(c.name)+'</strong>'+(c.review?' '+pill(c.review+' en revisión','warn'):'')+(c.unpriced?' '+pill(c.unpriced+' sin tarifa','warn'):''),c.qty,mx(c.total),mx(c.paid),'<span class="money">'+mx(c.balance)+'</span>',button('Ver desglose','cut-detail',false,'data-id="'+c.id+'"')],c.name))),search('Buscar papelería...'))+(c?cutDetail(c):'');
}
const sendState=x=>({pending:'Pendiente',simulated:'Simulado',submitted:'Enviado al transporte',sending:'Por comprobar',uncertain:'Por comprobar'})[x.state]||x.state;
function statementsView(){
 const d=S.statements||{mode:'manual',items:[],closed:false};
 const mode=d.mode==='demo'?'Demostración · no se enviará nada por WhatsApp':d.mode==='test'?'Prueba local · solo un grupo ficticio autorizado por operación':d.mode==='live'?'Envío real · confirma cada grupo y saldo':'Envío directo deshabilitado · consulta y copia los desgloses';
 const available=d.items.filter(x=>x.eligible);
 const count=d.items.filter(x=>x.state==='simulated'||x.state==='submitted').length;
 return heading('Envíos de cobro','Prepara y verifica las cuentas de cada papelería.',period())+
  '<div class="notice '+(d.mode==='test'?'':'info')+'">'+esc(mode)+'. Los importes se toman del corte cerrado; el saldo refleja los pagos registrados al preparar el mensaje.</div>'+
  (!d.closed?panel('Corte sin cerrar',empty('Primero cierra el período','Revisa pedidos, tarifas y cantidades antes de generar mensajes.'),button('Ir a cortes','nav-calendar',true)):
   '<div class="metrics statement-metrics">'+metric('Papelerías',d.items.length,'Con trámites en el corte','users')+metric('Disponibles',available.length,'Sin duplicados, con saldo','orders')+metric('Registrados',count,d.mode==='demo'?'Simulaciones':'Entregados al transporte','wallet')+metric('Por comprobar',d.items.filter(x=>['uncertain','sending'].includes(x.state)).length,'Sin reintentos automáticos','alert')+'</div>'+
   panel('Cuentas semanales',table(['Papelería','Destino','Total','Pagado','Saldo','Estado','Acción'],d.items.map(x=>row([
    '<strong>'+esc(x.name)+'</strong>',esc(x.destinationName||'Sin grupo disponible'),mx(x.total),mx(x.paid),'<strong>'+mx(x.balance)+'</strong>',
    pill(sendState(x),x.state==='simulated'||x.state==='submitted'?'ok':x.state==='uncertain'||x.state==='sending'?'warn':'')+
    (x.sentAt?'<div class="sub muted">'+esc(new Date(x.sentAt).toLocaleString('es-MX',{timeZone:'America/Mexico_City'}))+'</div>':'')+
    (x.sentBalance!==null&&x.sentBalance!==x.balance?'<div class="sub muted">Saldo del envío: '+mx(x.sentBalance)+'</div>':''),
    button('Ver mensaje','statement-preview',false,'data-id="'+x.id+'"')+pdfLink(x.id,start)+(x.reason?'<div class="sub muted">'+esc(x.reason)+'</div>':'')],x.name+' '+(x.destinationName||'')+' '+sendState(x)))),
    '<div class="actions">'+search('Buscar papelería...')+(d.mode==='demo'?button('Simular todas las disponibles','statement-bulk',true,available.length?'':'disabled'):'')+'</div>'));
}
async function statementAction(a,id){
 if(a==='statement-preview'){
  const x=S.statements.items.find(x=>x.id===id);if(!x)throw Error('No se encuentra el mensaje.');
  const mode=S.statements.mode;
  const preview='<p><strong>Destino:</strong> '+esc(x.destinationName||'Sin grupo disponible')+'</p>'+
   '<textarea class="statement-text" rows="12" readonly aria-label="Vista previa del mensaje">'+esc(x.text)+'</textarea>'+
   '<div class="actions">'+button('Copiar mensaje','statement-copy',false,'data-id="'+x.id+'"')+'</div>'+
   (x.reason?'<p class="muted">'+esc(x.reason)+'</p>':'')+
   (x.eligible?'<div class="notice">'+(mode==='demo'?'La prueba registra una simulación; no utiliza WhatsApp.':mode==='live'?'Mensaje real al grupo elegido. Comprueba el saldo y verifica la entrega en WhatsApp.':'Solo grupo de prueba con datos ficticios. Comprueba el destinatario. El resultado no confirma la entrega.')+'</div><label class="bulk-confirm"><input type="checkbox" name="confirm" required> Confirmo el destino, el importe y la cuenta.</label>':'');
  modal('Vista previa · '+esc(x.name),preview,x.eligible?f=>api('statement-submit',{start,selection:[{id:x.id,hash:x.hash}],confirm:f.confirm==='on'}):async()=>({message:'Vista previa cerrada.'}),x.eligible?(mode==='demo'?'Simular envío':mode==='live'?'Enviar por WhatsApp':'Enviar al grupo de prueba'):'Cerrar');
  return true;
 }
 if(a==='statement-copy'){
  const x=S.statements.items.find(x=>x.id===id);if(!x)throw Error('No se encuentra el mensaje.');
  if(!navigator.clipboard){const area=dialog.querySelector('textarea');area.focus();area.select();toast('Mantén pulsado el texto para copiarlo.');return true;}await navigator.clipboard.writeText(x.text);toast('Mensaje copiado.');return true;
 }
 if(a==='statement-bulk'){
  const selected=S.statements.items.filter(x=>x.eligible).map(x=>({id:x.id,hash:x.hash}));
  if(!selected.length||S.statements.mode!=='demo')throw Error('No hay simulaciones disponibles.');
  modal('Simular '+selected.length+' cuentas','<p>Se registrará una simulación por papelería con saldo pendiente. No habrá mensajes reales ni modificaciones de los saldos.</p><label class="bulk-confirm"><input type="checkbox" name="confirm" required> Confirmo las cuentas ficticias disponibles.</label>',f=>api('statement-submit',{start,selection:selected,confirm:f.confirm==='on'}),'Simular todas');return true;
 }
 return false;
}
function detail(c){
 const m=new Map();for(const o of validOrders().filter(o=>o.client_id===c.id)){const k=o.service_id+'-'+(o.pricing_pending?'pending':o.cents);const r=m.get(k)||{service:o.service,qty:0,cents:o.cents,pricing_pending:o.pricing_pending};r.qty+=o.qty;m.set(k,r);}
 return [...m.values()].sort((a,b)=>a.service.localeCompare(b.service));
}
function cutDetail(c){
 return '<section class="panel" id="detail"><div class="panelhead"><div><h2>'+esc(c.name)+'</h2><p>'+date(S.period.start)+' – '+date(S.period.end)+'</p></div>'+button('Cerrar','close-detail')+'</div>'+table(['Trámite','Cantidad','Precio unitario','Importe'],detail(c).map(r=>row([esc(r.service),r.qty,r.pricing_pending?pill('Sin tarifa','warn'):mx(r.cents),r.pricing_pending?'Por definir':mx(r.qty*r.cents)])))+'<div class="totalbox"><div><span class="muted">'+(c.unpriced?'Subtotal conocido':'Registrado')+'</span><br><strong>'+mx(c.total)+'</strong></div><div><span class="muted">Saldo pendiente</span><br><strong>'+mx(c.balance)+'</strong></div></div><div class="actions" style="margin-top:16px">'+button('Copiar desglose','copy-cut',true,'data-id="'+c.id+'" '+(c.unpriced?'disabled':''))+(c.unpriced?button('Configurar tarifas','client-rates',true,'data-id="'+c.id+'"'):'')+button('Registrar pago','new-payment',false,'data-id="'+c.id+'"')+'</div></section>';
}
function payments(){
 const ss=summary().filter(c=>c.total||c.paid);
 return heading('Cobranza','Controla pagos y saldos pendientes por período.',period()+button(ic('plus')+' Registrar pago','new-payment',true))+pricingNotice()+metricGrid()+panel('Saldos por papelería',table(['Papelería','Total','Pagado','Saldo','Acciones'],ss.map(c=>row([esc(c.name),mx(c.total),mx(c.paid),mx(c.balance),button('Registrar pago','new-payment',false,'data-id="'+c.id+'" '+(c.balance<=0?'disabled':'') )],c.name))),search('Buscar papelería...'))+panel('Pagos registrados',table(['Fecha','Papelería','Importe','Referencia'],S.payments.map(p=>row([date(p.day),esc(p.client),mx(p.cents),esc(p.note)]))));
}
function waPairing(){
 const qr=S.wa.qrDataUrl;
 if(S.demo||S.wa.state!=='qr'||typeof qr!=='string'||!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(qr))return '';
 return '<div class="wa-pair"><div class="wa-qr"><img width="300" height="300" src="'+esc(qr)+'" alt="Código QR de vinculación de WhatsApp"></div><div class="wa-instructions"><h3>Vincula WhatsApp</h3><ol><li>Abre WhatsApp Business en tu teléfono.</li><li>Entra en Dispositivos vinculados.</li><li>Pulsa Vincular un dispositivo y escanea este código.</li></ol><p class="sub muted">El código se actualiza automáticamente y desaparece al conectarte. Es privado: no lo compartas ni lo captures en pantalla.</p></div></div>';
}
function capturePanel(){
 if(!S.production)return '';
 const c=S.capture||{},connected=S.wa.state==='connected';
 if(c.active)return panel('Captura en operación','<div class="notice info"><strong>Activa desde '+esc(new Date(c.startsAt).toLocaleString('es-MX',{timeZone:'America/Mexico_City'}))+'</strong><p>Los mensajes anteriores a ese momento se descartan. La fecha se conserva aunque reinicies el servidor.</p></div>');
 return panel('Inicio de operación','<div class="notice"><strong>Captura aún desactivada</strong><p>Vincula la cuenta, autoriza los grupos y configura sus tarifas. Cuando actives la captura, solo se aceptarán solicitudes nuevas desde la fecha y hora de activación. No se importará el historial.</p></div>',button('Activar captura desde ahora','capture-activate',true,connected&&S.clients.some(x=>x.active&&S.groups.some(g=>g.id===x.group_id))?'':'disabled'));
}
function teamPanel(){
 if(!S.team)return '';
 const t=S.team.pending;
 const members=S.team.members.map(x=>row([esc(x.label),pill('Autorizado','ok'),button('Retirar','staff-remove',false,'data-id="'+x.id+'"')]));
 const intro='<p>La cuenta vinculada ya puede entregar. Autoriza una vez a cada empleado para reconocer sus PDF en todos los grupos activos. Los textos de ese empleado se omiten.</p>';
 const invite=t?'<div class="notice info"><strong>'+esc(t.label)+' · '+esc(t.code)+'</strong><p>'+(t.received?'Código recibido en '+esc(t.group)+'. Verifica en WhatsApp quién lo envió antes de aprobar.':'Pide que envíe solo este código desde su WhatsApp en un grupo autorizado. Vence en 10 minutos.')+'</p>'+(t.received?button('Confirmar remitente','staff-accept',true):'')+' '+button('Cancelar alta','staff-cancel')+'</div>':button('Agregar empleado','staff-invite',true);
 return panel('Equipo de entregas',intro+invite+(members.length?table(['Empleado','Estado','Acción'],members):''));
}
function whatsapp(){
 const connected=S.wa.state==='connected',linked=new Map(S.clients.filter(c=>c.group_id).map(c=>[c.group_id,c]));
 const available=S.groups.filter(g=>!linked.get(g.id)?.active).length;
 const connection='<div class="review"><div><strong>'+pill(connected?'Conectado':S.wa.state==='qr'?'Escanea el QR':S.wa.state==='connecting'?'Conectando':S.wa.state==='error'?'Error de conexión':'Desconectado',connected?'ok':'warn')+'</strong><p>'+esc(S.wa.detail)+'</p></div><div class="actions">'+(S.demo?'':button('Conectar','connect',true,' '+(connected||S.wa.state==='connecting'||S.wa.state==='qr'?'disabled':''))+button('Nueva vinculación','new-link')+button('Detener','disconnect')+button('Actualizar grupos','refresh-wa',false,connected?'':'disabled'))+'</div></div>'+waPairing();
 const list=S.groups.length?'<div class="notice info">'+available+' grupos disponibles para importar. Selecciona solo aquellos que pertenezcan al negocio.</div>'+table(['Nombre del grupo','Autorización','Acción'],S.groups.map(g=>{const c=linked.get(g.id);return row([esc(g.name),pill(c?.active?'Autorizado':'No autorizado',c?.active?'ok':''),button(c?.active?'Desactivar':'Autorizar','group',!c?.active,'data-group="'+esc(g.id)+'" data-active="'+(c?.active?'0':'1')+'"')],g.name)})):empty('Conecta WhatsApp','Luego selecciona los grupos que deseas procesar. Ningún grupo se procesa por defecto.');
 return heading('WhatsApp',S.production?'Administra la sesión de operación y autoriza los grupos comerciales.':'Administra la sesión de prueba y autoriza solo los grupos comerciales.')+capturePanel()+
 (S.demo?'<div class="notice info">Demostración: los 120 grupos son ficticios y no se conecta a WhatsApp.</div>':'<div class="notice">Baileys es una integración no oficial. Valida la conexión y cobertura con grupos ficticios autorizados antes de usar la cuenta comercial.</div>')+
 panel(S.production?'Conexión de operación':'Conexión de prueba',connection)+teamPanel()+
 (S.demo?panel('Simular un mensaje','<p>Prueba el flujo de extracción sin utilizar datos de WhatsApp.</p><div class="actions">'+button('Simular pedido','simulate',true)+'</div>'):'')+
 panel((S.demo?'Grupos ficticios':'Grupos detectados')+' ('+S.groups.length+')',list,'<div class="actions">'+search('Buscar grupo...')+button('Importar grupos','import-groups',true,available?'':'disabled')+'</div>');
}
function reports(){
 const s=summary(),v=validOrders(),by=S.services.map(x=>({name:x.name,qty:v.filter(o=>o.service_id===x.id).reduce((n,o)=>n+o.qty,0),total:v.filter(o=>o.service_id===x.id).reduce((n,o)=>n+o.qty*o.cents,0)}));
 return heading('Reportes','Consulta y exporta los datos de la semana.',period())+pricingNotice()+panel('Actividad por trámite',table(['Trámite','Cantidad','Importe'],by.map(x=>row([esc(x.name),x.qty,mx(x.total)]))))+panel('Exportar datos','<p>Descarga archivos CSV compatibles con LibreOffice Calc y Excel. Los datos corresponden al período seleccionado.</p><div class="actions">'+button('Exportar cortes','csv-cuts',true)+button('Exportar pedidos','csv-orders')+'</div>');
}
function roleLabel(role){return role==='admin'?'Administrador':'Auxiliar de cobranza';}
function accountSection(){
 return panel('Mi cuenta','<div class="review"><div><strong>'+esc(S.user.name)+'</strong><p>'+esc(S.user.username)+' · '+roleLabel(S.user.role)+'</p></div><div class="actions">'+button('Cambiar contraseña','change-password')+button('Cerrar todas mis sesiones','logout-all')+'</div></div>')+
 (admin()?panel('Usuarios y permisos','<p>Solo personal interno. Los auxiliares pueden revisar pedidos y registrar pagos, pero no configurar tarifas, autorizar grupos, administrar cuentas ni cerrar cortes.</p>'+table(['Nombre','Usuario','Permiso','Estado','Acciones'],S.accounts.map(u=>row([esc(u.name),esc(u.username),esc(roleLabel(u.role)),pill(u.active?'Activo':'Inactivo',u.active?'ok':'warn'),button('Editar','account-edit',false,'data-id="'+u.id+'"')+(u.id!==S.user.id?' '+button('Restablecer contraseña','account-reset',false,'data-id="'+u.id+'"'):'')]))),button('Nueva cuenta','account-new',true))+
 panel('Actividad reciente',table(['Fecha','Usuario','Acción','Referencia'],S.audit.map(e=>row([esc(new Date(e.at).toLocaleString('es-MX',{timeZone:'America/Mexico_City'})),esc(e.actor),esc(auditLabel(e.action)),esc(e.target)])))):'');
}
function auditLabel(action){const labels={'/api/sync-confirm':'Revisión de desconexión','/api/orders':'Registro de pedido','/api/order-status':'Estado de pedido','/api/payment':'Registro de pago','/api/review':'Revisión de mensaje','/api/cut-close':'Cierre de corte','/api/cut-prepare':'Preparación de corte','/api/cut-schedule':'Horario de corte','/api/rates':'Tarifa modificada','/api/rates-bulk':'Tarifas por lote','/api/rates-copy':'Copia de tarifas','/api/rates-csv':'Importación de tarifas','/api/wa-connect':'Conexión de WhatsApp','/api/wa-stop':'WhatsApp detenido','/api/wa-refresh':'Actualización de grupos','/api/groups-bulk':'Importación de grupos','/api/group':'Autorización de grupo','/api/client-update':'Papelería modificada','/api/clients':'Papelería creada','/api/services':'Trámite creado','/api/service-update':'Trámite modificado','/api/ai-enable':'Configuración de IA','/api/simulate':'Simulación','/api/statement-submit':'Registro de envío de cobro','/api/capture-activate':'Inicio de operación'};return labels[action]||action;}
async function authRequest(path,data={}){
 const r=await fetch('/auth/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
 const b=await r.json();if(!r.ok)throw Error(b.error||'No se pudo completar la acción.');return b;
}
const pwField=(n)=>inp(n,'','password','required minlength="12" maxlength="256" autocomplete="new-password"');
async function accountAction(a,id){
 if(a==='logout-all'){
  modal('Cerrar todas mis sesiones','<p>Se cerrará tu cuenta de TrámiteFlow en todos los navegadores, incluido este. La captura de WhatsApp seguirá funcionando mientras el servidor esté activo.</p>',async()=>{await authRequest('logout-all');location.replace('/login');},'Cerrar sesiones');return true;
 }
 if(a==='logout'){await authRequest('logout');location.replace('/login');return true;}
 if(a==='change-password'){
  modal('Cambiar contraseña',field('Contraseña actual',inp('oldPassword','','password','required autocomplete="current-password"'))+field('Nueva contraseña',pwField('password'))+'<p class="sub muted">Usa al menos 12 caracteres. Se cerrarán todas tus sesiones.</p>',async f=>{await authRequest('password',f);location.replace('/login');},'Cambiar contraseña');return true;
 }
 if(!admin())return false;
 const u=S.accounts.find(x=>x.id===id);
 if(a==='account-new'||a==='account-edit'){
  if(a==='account-edit'&&!u)throw Error('Cuenta no encontrada.');
  const self=u?.id===S.user.id;
  modal(u?'Editar cuenta':'Nueva cuenta',field('Nombre',inp('name',u?.name||'','text','required maxlength="80"'))+
   (u?'':field('Usuario',inp('username','','text','required minlength="3" maxlength="32" autocomplete="off"')))+
   field('Permiso','<select name="role" '+(self?'disabled':'')+'><option value="auxiliar" '+(!u||u.role==='auxiliar'?'selected':'')+'>Auxiliar de cobranza</option><option value="admin" '+(u?.role==='admin'?'selected':'')+'>Administrador</option></select>')+
   (u?field('Estado','<select name="active" '+(self?'disabled':'')+'><option value="1" '+(u.active?'selected':'')+'>Activo</option><option value="0" '+(!u.active?'selected':'')+'>Inactivo</option></select>'):field('Contraseña inicial',pwField('password'))+'<p class="sub muted">Comparte las credenciales de forma privada; pide al empleado que cambie su contraseña.</p>'),
   f=>api(u?'user-update':'user-create',{...f,id,role:self?u.role:f.role,active:self?true:f.active==='1'}));return true;
 }
 if(a==='account-reset'){
  if(!u)throw Error('Cuenta no encontrada.');
  modal('Restablecer contraseña · '+esc(u.name),field('Nueva contraseña temporal',pwField('password'))+'<p class="sub muted">Se cerrarán todas las sesiones de esta cuenta.</p>',f=>api('user-reset',{id,password:f.password}),'Restablecer');return true;
 }
 return false;
}
function pdfLink(id,w){return '<a class="btn" href="/api/pdf?id='+id+'&amp;start='+encodeURIComponent(w)+'" download>PDF</a>'}
function debtView(){
 const list=S.ops?.debts||[],sum=new Map();
 for(const d of list){const c=sum.get(d.client_id)||{name:d.client,total:0,lines:[]};c.total+=d.balance;c.lines.push(d);sum.set(d.client_id,c)}
 return heading('Adeudos','Cortes cerrados con saldo. Cada abono se aplica a la semana que elijas.')+
 panel(mx(list.reduce((n,d)=>n+d.balance,0))+' pendientes · '+sum.size+' papelerías',
 table(['Papelería','Acumulado','Semana del','Importe','Abonos','Saldo semanal','Acciones'],Array.from(sum.values()).sort((a,b)=>b.total-a.total).flatMap(c=>c.lines.map((d,i)=>row([esc(d.client),i===0?'<strong>'+mx(c.total)+'</strong>':'—',date(d.week_start),mx(d.total),mx(d.paid),mx(d.balance),button('Abonar','debt-pay',true,'data-id="'+d.client_id+'" data-week="'+d.week_start+'"')+pdfLink(d.client_id,d.week_start)],c.name+' '+d.client)))),search('Buscar papelería'));
}
function warnings(){
 let html='';
 if(S.sync&&S.capture?.active){
  const r=S.sync,stamp=t=>t?new Date(t).toLocaleString('es-MX',{timeZone:'America/Mexico_City'}):'Sin registro';
  if(r.since)html+='<section class="notice" role="alert"><strong>Verifica los pedidos de WhatsApp</strong><p>'+stamp(r.since)+' — '+(r.until_ms?stamp(r.until_ms):'Sin reconectar')+'</p><p>Mensajes recuperados con pedido o revisión: '+r.received+'. Errores de procesamiento: '+r.faults+'. WhatsApp puede omitir mensajes. Compara los grupos con Pedidos y Revisión inteligente antes del cierre.</p>'+(admin()&&r.until_ms?button('Revisar intervalo','sync-review'): 'Se requiere conexión y revisión de administración.')+'</section>';
  if(page==='wa'||page==='home'||r.since)html+='<p class="sub">Última conexión comprobada · '+stamp(r.beat)+' &nbsp; | &nbsp; Último pedido o revisión recibido · '+stamp(r.last_msg)+'</p>';
 }
 if(!S.demo&&page==='orders'){
 const count=S.orders.filter(o=>o.needs_pdf&&o.status==='solicitado').reduce((n,o)=>n+o.qty,0);
 html+='<div class="notice info"><strong>'+count+' unidades pendientes de esta semana</strong> · Cada PDF enviado confirma una unidad. Usa ACT o RFC y el folio cuando exista. Si hay varias solicitudes, responde al mensaje original.</div>';
 }
 if(S.pdfIssues?.length){
 html+='<div class="notice">PDF enviados sin asignar · '+S.pdfIssues.length+' '+button('Ver en Pedidos','nav-orders')+'</div>';
 if(page==='orders')html+=panel('Entregas por comprobar',table(['Papelería','Hora','Motivo','Acción'],S.pdfIssues.map(x=>row([esc(x.name),esc(new Date(x.at_ms).toLocaleString('es-MX')),esc(x.note),button('Revisado','pdf-checked',false,'data-id="'+x.id+'"')]))));
 }
 if(S.ops?.error)html+='<div class="notice" role="alert">Falló el respaldo diario. Revisa el espacio y los permisos de la PC.</div>';
 if(!S.demo&&S.wa.state!=='connected'&&(S.production||S.ops?.incident))html+='<div class="notice" role="alert">WhatsApp sin conexión. Verifica la vinculación y revisa si faltan pedidos.</div>';
 return html;
}
function opsPanel(){
 const o=S.ops;if(!o)return '';
 return panel('Negocio y respaldos',button('Activar avisos con el panel abierto','alerts')+'<p>'+esc(o.brand)+'</p><p>Última copia comprobada por este proceso · '+esc(o.last||'Pendiente')+'</p><p>Directorio de la PC · backups/sqlite/'+esc(o.mode)+'</p><p>Última interrupción detectada · '+esc(o.incident?new Date(o.incident).toLocaleString('es-MX',{timeZone:'America/Mexico_City'}):'Sin registros')+'</p>',o.local?button('Editar nombre','brand')+button('Crear respaldo','backup',true):'');
}

function settings(){return heading('Configuración','Acceso y preferencias internas.')+accountSection()+opsPanel()+(admin()?panel('Entorno','<p>Modo: '+(S.demo?'Demostración con datos ficticios':S.production?'Operación con base independiente':'Prueba local con base vacía')+'.</p><p>Base de datos persistente SQLite, sin servicios de pago. El sistema usa la zona horaria America/Mexico_City. Los cortes comienzan el sábado y terminan el viernes.</p><p>El acceso móvil requiere dispositivos autorizados en la red privada. No publiques los puertos del panel en internet.</p>')+panel('Alcance de la prueba','<p>La captura usa reglas conservadoras y puede utilizar IA local opcional para sugerir interpretaciones. Los textos ambiguos se envían a revisión. No se recupera el historial, no se leen documentos y los envíos de cobro requieren confirmación; las pruebas directas están deshabilitadas por defecto. Utiliza solo información ficticia hasta validar cobertura y autorización.</p>'):'');}
const views={home,users:clients,tag:services,orders,alert:reviews,calendar:cuts,debts:debtView,wallet:payments,wa:whatsapp,chart:reports,send:statementsView,settings};
function render(){if(!S)return;if(!allowed('nav-'+page))page='home';$('#avatar').textContent=S.user.name.slice(0,1).toUpperCase();$('#account-label').textContent=S.user.name;$('#nav').innerHTML=nav.map(([title,items])=>'<div class="navlabel">'+title+'</div>' +items.filter(([key])=>allowed('nav-'+key)).map(([key,n])=>'<button data-act="nav-'+key+'" class="'+(page===key?'active':'')+'">' +ic(key==='send'?'wa':key)+esc(n)+(key==='alert'&&S.review.length?' <span class="pill warn">'+S.review.length+'</span>':'')+'</button>').join('')).join('');
 $('#crumb').textContent=nav.flatMap(x=>x[1]).find(x=>x[0]===page)?.[1]||'Inicio';
 $('#mode').className='pill '+(S.demo?'warn':'ok');$('#mode').textContent=S.demo?'DEMO · datos ficticios':S.production?'OPERACIÓN':'PRUEBA LOCAL';
 $('#side-status').textContent=S.wa.state==='connected'?'WhatsApp conectado':'WhatsApp desconectado';
 $('#side-mode').textContent=S.demo?'Base de demostración':S.production?'Base de operación':'Base local';
 $('#content').innerHTML=warnings()+views[page]();
 if(['debts','send','calendar','wallet','orders','home'].includes(page)){
  for(const t of document.querySelectorAll('#content table')){
   const heads=Array.from(t.querySelectorAll('thead th'),h=>h.textContent);
   if(!heads.length)continue;
   t.classList.add('phone-table');
   for(const tr of t.querySelectorAll('tbody tr'))Array.from(tr.cells).forEach((td,i)=>td.dataset.label=heads[i]||'');
  }
 }
}
async function load(){const r=await fetch('/api/state'+(start?'?start='+encodeURIComponent(start):''));if(r.status===401){location.replace('/login');throw Error('Sesión cerrada.');}if(!r.ok)throw Error('No fue posible cargar el panel.');const previous=S;S=await r.json();start=S.period.start;
 if(previous?.wa?.state==='connected'&&S.wa.state!=='connected'&&typeof Notification!=='undefined'&&Notification.permission==='granted'){
  navigator.serviceWorker?.getRegistration().then(reg=>reg?.showNotification('TrámiteFlow',{body:'WhatsApp perdió conexión. Revisa la PC del negocio.',tag:'tf-wa'})).catch(()=>{});
 }}
async function api(path,data={}){const r=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});const b=await r.json();if(r.status===401)location.replace('/login');if(!r.ok)throw Error(b.error);await load();return b;}
let toastTimer;function toast(t,err=false){const el=$('#toast');el.textContent=t;el.className=err?'error':'';el.style.display='block';clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.style.display='none',4000)}
const dialog=$('#dialog');let submitter;
function modal(title,body,handler,save='Guardar'){submitter=handler;$('#dialog-content').innerHTML='<form id="modal-form"><div class="panelhead"><h2>'+title+'</h2><button type="button" class="iconbtn" data-act="close-modal" aria-label="Cerrar">×</button></div>'+body+'<div class="actions" style="justify-content:flex-end"><button type="button" class="btn" data-act="close-modal">Cancelar</button><button type="submit" class="btn primary">'+save+'</button></div></form>';if(!dialog.open)dialog.showModal();}
function rateModal(id){const c=S.clients.find(c=>c.id===Number(id));if(!c)throw Error('Selecciona una papelería.');modal('Tarifas · '+esc(c.name),'<p class="muted">Los precios están expresados en MXN. Vacío significa sin tarifa configurada.</p>'+S.services.map(s=>field(esc(s.name),inp('rate-'+s.id,S.rates.find(r=>r.client_id===c.id&&r.service_id===s.id)?.cents/100|| (S.rates.some(r=>r.client_id===c.id&&r.service_id===s.id)?0:''),'number','min="0" step="0.01" placeholder="Sin tarifa"'))).join(''),async f=>{for(const s of S.services){const price=f['rate-'+s.id];if(price!=='')await api('rates',{clientId:c.id,serviceId:s.id,price});}});}
function csv(name,headers,rows){const q=v=>'"'+String(v??'').replace(/^[=+@-]/,"'$&").replace(/"/g,'""')+'"';const file='\uFEFF'+[headers,...rows].map(r=>r.map(q).join(',')).join('\r\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([file],{type:'text/csv;charset=utf-8'}));a.download=name+'-'+start+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),500);}
function bulkPicker(items,placeholder){
  return '<div class="bulk-picker"><div class="actions bulk-toolbar"><input type="search" data-bulk-search aria-label="Buscar en selección" placeholder="'+esc(placeholder)+'"><button type="button" class="btn" data-act="bulk-select">Seleccionar visibles</button><button type="button" class="btn" data-act="bulk-clear">Limpiar</button></div><div class="bulk-count" aria-live="polite">0 de '+items.length+' seleccionados</div><div class="bulk-list">'+items.map(x=>'<label class="bulk-item" data-bulk-row data-label="'+esc(x.name.toLowerCase())+'"><input type="checkbox" data-bulk-choice value="'+esc(x.id)+'"><span><strong>'+esc(x.name)+'</strong>'+(x.note?'<small>'+esc(x.note)+'</small>':'')+'</span></label>').join('')+'</div></div>';
}
function bulkUpdate(){
 const root=$('.bulk-picker');if(!root)return;
 const all=[...root.querySelectorAll('[data-bulk-choice]')];
 root.querySelector('.bulk-count').textContent=all.filter(x=>x.checked).length+' de '+all.length+' seleccionados';
}
const bulkValues=()=>[...dialog.querySelectorAll('[data-bulk-choice]:checked')].map(x=>x.value);
function bulkGroupModal(){
 if(!S.demo&&S.wa.state!=='connected'){page='wa';render();toast('Conecta primero la cuenta de prueba.');return;}
 const linked=new Map(S.clients.filter(c=>c.group_id).map(c=>[c.group_id,c]));
 const candidates=S.groups.filter(g=>!linked.get(g.id)?.active).map(g=>({...g,note:linked.has(g.id)?'Reactivar papelería existente':'Crear nueva papelería'}));
 if(!candidates.length){toast('No hay grupos nuevos o inactivos para importar.');return;}
 modal('Importar papelerías desde grupos','<p class="muted">Cada grupo seleccionado crea o reactiva una papelería. Los grupos existentes conservan su nombre, tarifas e historial.</p>'+bulkPicker(candidates,'Buscar grupo por nombre...')+'<div class="notice">'+(S.demo?'Los grupos son ficticios.':'Selecciona únicamente grupos comerciales de prueba con autorización. La captura de mensajes se habilitará para los seleccionados.')+'</div><label class="bulk-confirm"><input type="checkbox" name="confirm" required> Confirmo la selección de estos grupos.</label>',f=>api('groups-bulk',{groupIds:bulkValues(),confirm:f.confirm==='on'}),'Importar seleccionadas');
}
const activeClientItems=()=>S.clients.filter(c=>c.active).map(c=>({id:c.id,name:c.name,note:S.rates.filter(r=>r.client_id===c.id).length+' tarifas configuradas'}));
function overwriteChoice(){return '<label class="bulk-confirm"><input type="checkbox" name="overwrite"> Reemplazar tarifas existentes (si está desmarcado, solo se llenan las que faltan).</label>';}
function bulkRateModal(){
 const clients=activeClientItems();if(!clients.length)throw Error('Primero registra o importa papelerías.');
 modal('Asignar tarifas por lote','<p class="muted">Configura precios base una sola vez y elige a qué papelerías aplicarlos. Deja en blanco los servicios que no deseas modificar.</p><div class="bulk-prices">'+S.services.map(s=>field(esc(s.name)+' · MXN',inp('mass-rate-'+s.id,'','number','min="0" step="0.01" placeholder="Sin cambios"'))).join('')+'</div><label>Papelerías de destino</label>'+bulkPicker(clients,'Buscar papelería...')+overwriteChoice()+'<p class="muted sub">Los pedidos ya registrados mantienen el precio aplicado en su momento.</p>',f=>api('rates-bulk',{clientIds:bulkValues(),prices:S.services.filter(s=>f['mass-rate-'+s.id]!==undefined&&f['mass-rate-'+s.id]!=='').map(s=>({serviceId:s.id,price:f['mass-rate-'+s.id]})),overwrite:f.overwrite==='on'}),'Aplicar tarifas');
}
function copyRateModal(){
 const clients=activeClientItems();if(clients.length<2)throw Error('Necesitas al menos dos papelerías activas.');
 modal('Copiar tarifas','<p class="muted">Elige una papelería de origen y copia sus precios a las papelerías seleccionadas.</p>'+field('Papelería de origen','<select name="sourceId" required data-copy-source><option value="">Seleccionar papelería con tarifas</option>'+opts(S.clients.filter(c=>c.active&&S.rates.some(r=>r.client_id===c.id)),undefined,c=>c.name+' · '+S.rates.filter(r=>r.client_id===c.id).length+' tarifas')+'</select>')+'<label>Papelerías de destino</label>'+bulkPicker(clients,'Buscar destino...')+overwriteChoice(),f=>api('rates-copy',{sourceId:f.sourceId,clientIds:bulkValues(),overwrite:f.overwrite==='on'}),'Copiar tarifas');
}
let csvTrial=null;
function csvImportModal(){
 csvTrial=null;
 modal('Importar tarifas desde CSV','<p class="muted">Descarga la plantilla, abre el CSV en Excel o LibreOffice, completa los precios y guárdalo como CSV UTF-8. Las celdas de precio vacías se omiten.</p><div class="actions">'+button('Descargar plantilla','template-rates')+'</div>'+field('Seleccionar archivo CSV','<input type="file" accept=".csv,text/csv" data-rate-file>')+field('Contenido CSV (también puedes pegarlo)','<textarea id="rate-csv" name="csv" rows="5" required placeholder="papeleria,tramite,precio_mxn"></textarea>')+overwriteChoice()+'<div class="actions">'+button('Validar y previsualizar','csv-preview',true)+'</div><div id="csv-preview" class="muted sub" style="margin:12px 0">Valida el archivo antes de importar.</div>',f=>{
   const overwrite=f.overwrite==='on';
   if(!csvTrial||csvTrial.csv!==f.csv||csvTrial.overwrite!==overwrite)throw Error('Valida y previsualiza el archivo primero.');
   return api('rates-csv',{csv:f.csv,overwrite});
 },'Importar tarifas');
}
function templateRates(){
 if(!S.clients.some(c=>c.active))throw Error('Primero registra o importa papelerías.');
 const rates=new Map(S.rates.map(r=>[r.client_id+':'+r.service_id,r.cents]));
 const rows=S.clients.filter(c=>c.active).flatMap(c=>S.services.map(s=>{const cents=rates.get(c.id+':'+s.id);return [c.id,c.name,s.id,s.name,cents===undefined?'':(cents/100).toFixed(2)];}));
 csv('plantilla-tarifas',['papeleria_id','papeleria','tramite_id','tramite','precio_mxn'],rows);
}
function clearCsvPreview(){
 csvTrial=null;
 const target=$('#csv-preview');if(target)target.textContent='Valida el archivo antes de importar.';
}
async function previewCsv(){
 const form=$('#modal-form'),raw=$('#rate-csv').value,overwrite=form.elements.overwrite.checked;
 csvTrial=null;const target=$('#csv-preview');target.textContent='Validando…';
 try{
  const p=await api('rates-csv-preview',{csv:raw,overwrite});
  if(!dialog.open||$('#csv-preview')!==target||$('#rate-csv').value!==raw||form.elements.overwrite.checked!==overwrite)return;
  csvTrial={csv:raw,overwrite};
  target.innerHTML='<div class="notice info"><strong>Archivo validado</strong><p>'+p.created+' nuevas · '+p.updated+' actualizadas · '+(p.skipped+p.unchanged)+' conservadas · '+p.blank+' vacías omitidas</p></div>'+table(['Papelería','Trámite','Precio','Acción'],p.sample.map(x=>row([esc(x.client),esc(x.service),mx(x.price),esc(x.status)])))+'<p class="sub muted">Vista de hasta 12 filas. Se aplicará el lote completo al confirmar.</p>';
 }catch(e){if($('#csv-preview')===target)target.textContent='No se pudo validar: '+e.message;throw e;}
}
async function massAction(a){
 if(a==='import-groups'){bulkGroupModal();return true;}
 if(a==='bulk-rates'){bulkRateModal();return true;}
 if(a==='copy-rates'){copyRateModal();return true;}
 if(a==='template-rates'){templateRates();return true;}
 if(a==='csv-rates-import'){csvImportModal();return true;}
 if(a==='csv-preview'){await previewCsv();return true;}
 if(a==='bulk-select'||a==='bulk-clear'){
  const inputs=[...dialog.querySelectorAll('[data-bulk-choice]')];
  for(const input of inputs)if(a==='bulk-clear'||(!input.closest('[data-bulk-row]').hidden&&!input.disabled))input.checked=a==='bulk-select';
  bulkUpdate();return true;
 }
 return false;
}
document.addEventListener('input',e=>{
 if(e.target.matches('[data-bulk-search]')){
  const q=e.target.value.toLowerCase();
  for(const row of dialog.querySelectorAll('[data-bulk-row]'))row.hidden=!row.dataset.label.includes(q);
 }
 if(e.target.matches('[data-bulk-choice]'))bulkUpdate();
 if(e.target.id==='rate-csv')clearCsvPreview();
});
document.addEventListener('change',async e=>{
 if(e.target.matches('[data-copy-source]')){
  for(const input of dialog.querySelectorAll('[data-bulk-choice]')){
    input.disabled=input.value===e.target.value;
    if(input.disabled)input.checked=false;
  }
  bulkUpdate();
 }
 if(e.target.name==='overwrite'&&$('#rate-csv'))clearCsvPreview();
 if(e.target.matches('[data-rate-file]')){
  const file=e.target.files?.[0];if(!file)return;
  try{
   if(file.size>1500000)throw Error('El archivo supera 1.5 MB.');
   const raw=await file.text();if(!dialog.open||!$('#rate-csv'))return;
   $('#rate-csv').value=raw;clearCsvPreview();
  }catch(err){toast(err.message,true);}
 }
});
function massTools(){
 return '<div class="mass-actions"><div class="mass-action"><strong>Tarifas base</strong><p>Aplica un conjunto de precios a varias papelerías.</p>'+button('Asignar por lote','bulk-rates',true)+'</div><div class="mass-action"><strong>Copiar tarifas</strong><p>Reutiliza los precios configurados en otra papelería.</p>'+button('Elegir origen','copy-rates')+'</div><div class="mass-action"><strong>Archivo de precios</strong><p>Completa una plantilla en Excel o LibreOffice e importa el CSV.</p>'+button('Descargar plantilla','template-rates')+button('Importar CSV','csv-rates-import')+'</div></div>';
}

const AI_KINDS={pedido:'Posible pedido',confirmacion:'Posible confirmación',cancelacion:'Posible cancelación o modificación',otro:'Posible mensaje sin pedido',ambiguo:'Mensaje ambiguo'};
const AI_STATUS={queued:'En cola',processing:'Analizando',unavailable:'Sin análisis disponible',interrupted:'Análisis interrumpido','queue-full':'Cola llena'};
function aiOverview(){
 const ai=S.ai||{},ready=ai.availability==='ready';
 return '<div class="review ai-overview"><div><strong>Motor de interpretación local '+pill(ai.enabled?'Activado':'Desactivado',ai.enabled?'ok':'')+'</strong><p>Modelo: '+esc(ai.model||'qwen2.5:1.5b')+' · '+(ready?'Disponible':ai.availability==='offline'?'Ollama no está disponible':ai.availability==='missing-model'?'Revisa la instalación del modelo':'Sin comprobar')+(ai.busy?' · Analizando':'')+(ai.queued?' · '+ai.queued+' en cola':'')+'</p><p class="sub">Los pedidos inequívocos usan reglas. La IA solo propone interpretaciones; ningún caso ambiguo genera un cobro sin revisión.</p></div><div class="actions">'+button('Comprobar Ollama','ai-check')+button(ai.enabled?'Desactivar IA':'Activar IA','ai-toggle',!ai.enabled)+button('Probar mensaje','ai-lab')+'</div></div>';
}
function aiSuggestion(r){
 const a=r.suggestion;if(!a)return '';
 if(a.status!=='ready')return '<p class="sub">'+pill(AI_STATUS[a.status]||'Pendiente','warn')+'</p>';
 const items=(a.items||[]).map(i=>{
  const service=S.services.find(s=>s.id===i.serviceId);
  const rate=S.rates.find(x=>x.client_id===r.client_id&&x.service_id===i.serviceId);
  return '<li>'+esc(i.qty)+' × '+esc(service?.name||'Trámite no disponible')+(rate?' · '+mx(rate.cents*i.qty):' · Sin tarifa')+'</li>';
 }).join('');
 return '<div class="ai-proposal">'+pill(a.model==='reglas'?'Detectado por reglas':'Sugerencia IA','ok')+' <strong>'+esc(AI_KINDS[a.kind]||a.kind)+'</strong>'+(items?'<ul>'+items+'</ul>':'')+'<span class="sub muted">Pendiente de confirmar. No modifica el cobro automáticamente.</span></div>';
}
function aiLab(){
 modal('Laboratorio de interpretación','<div class="notice info">Prueba el reconocimiento con mensajes ficticios. Esta prueba no registra pedidos ni modifica cortes.</div>'+field('Mensaje de prueba','<textarea id="ai-lab-input" rows="4" maxlength="1800">Buen día, ¿me podrías ayudar a sacar tres actas de nacimiento y dos CURP, porfa?</textarea>')+'<div class="actions">'+button('Analizar mensaje','ai-analyze',true)+'</div><div id="ai-lab-output" class="ai-proposal">El resultado estructurado aparecerá aquí.</div>',async()=>({message:'Prueba cerrada.'}),'Cerrar');
}
async function aiAction(a,el){
 if(a==='ai-check'){
  el.disabled=true;
  try{const r=await api('ai-check');render();toast(r.ai.availability==='ready'?'Ollama y el modelo están disponibles.':r.ai.availability==='missing-model'?'Falta descargar el modelo local.':'Ollama aún no está disponible.',r.ai.availability!=='ready');}
  finally{el.disabled=false;}return true;
 }
 if(a==='ai-toggle'){
  const current=!!S.ai?.enabled;
  if(current){await api('ai-enable',{enabled:false});render();toast('IA desactivada.');}
  else modal('Activar IA local','<div class="notice">Solo analiza mensajes de grupos autorizados. El texto se procesa en este equipo y se enmascaran patrones comunes, pero no puede garantizarse que todos los datos personales se detecten. Usa únicamente ejemplos ficticios durante la prueba.</div><label class="bulk-confirm"><input type="checkbox" required> Confirmo activar el análisis local para la prueba.</label>',()=>api('ai-enable',{enabled:true}),'Activar');
  return true;
 }
 if(a==='ai-lab'){aiLab();return true;}
 if(a==='ai-analyze'){
  const output=$('#ai-lab-output'),text=$('#ai-lab-input').value;
  output.textContent='Analizando solicitud…';el.disabled=true;
  try{
    const result=await api('ai-test',{text});
    if($('#ai-lab-output')!==output)return true;
    output.innerHTML='<strong>'+esc(AI_KINDS[result.kind]||result.kind)+'</strong>'+(result.items.length?table(['Trámite','Cantidad'],result.items.map(i=>row([esc(S.services.find(s=>s.id===i.serviceId)?.name||'Trámite desconocido'),i.qty]))):'<p>No se sugiere registrar un pedido.</p>')+'<p class="sub muted">Esta prueba no guarda pedidos ni genera cargos.</p>';
  }catch(e){if($('#ai-lab-output')===output)output.textContent=e.message;throw e;}
  finally{el.disabled=false;}
  return true;
 }
 return false;
}
function reviewModal(id){
 const r=S.review.find(x=>x.id===id);if(!r)throw Error('La revisión ya no está disponible.');
 const suggested=r.suggestion?.status==='ready'&&r.suggestion?.kind==='pedido'?r.suggestion.items:[];
 const rows=(suggested.length?suggested:[{serviceId:'',qty:1}]).map(i=>'<div class="grid2">'+field('Trámite',serviceSel(i.serviceId))+field('Cantidad',inp('qty',i.qty,'number','min="1" max="9999" required'))+'</div>').join('');
 modal('Resolver mensaje · '+esc(r.client),'<p class="muted">Consulta el mensaje original en WhatsApp. '+(suggested.length?'La propuesta está precargada: confirma o corrige cada trámite y cantidad antes de registrar.':'Agrega los trámites y cantidades solo si corresponden a una nueva solicitud.')+'</p><div id="review-items">'+rows+'</div>'+button(ic('plus')+' Añadir otro trámite','review-add'),async()=>{const items=[...$('#review-items').querySelectorAll('.grid2')].map(row=>({serviceId:row.querySelector('select').value,qty:row.querySelector('input').value}));await api('review',{id,action:'register',items})});
}

function cutStatus(){
 const c=S.cut||{},closed=c.status==='closed',prepared=c.status==='prepared';
 const desc=closed?'El desglose y las tarifas quedaron congelados. Los pagos posteriores se registran contra este corte.':prepared?'El corte está preparado y se actualiza con las solicitudes recibidas hasta que autorices el cierre.':'El corte se prepara los viernes a las '+esc(c.fridayTime||'18:00')+' (hora de Ciudad de México).';
 const controls=button('Programar horario','cut-schedule')+(closed?'':button('Preparar corte','prepare-cut',false,prepared?'disabled':'')+button('Cerrar corte','finalize-cut',true,c.canClose&&!S.review.length&&!totals().unpriced?'':'disabled'))+button('Exportar corte','csv-cuts')+(closed?button('Envíos de cobro','nav-send',true):'');
 return '<section class="panel cut-statusbox"><div class="panelhead"><div><h2>Estado del corte '+pill(closed?'Cerrado':prepared?'Preparado':'En curso',closed?'ok':prepared?'info':'warn')+'</h2><p>'+desc+'</p></div><div class="actions">'+controls+'</div></div>'+(closed?'':S.review.length?'<div class="notice">'+S.review.length+' mensajes requieren revisión antes de cerrar. '+button('Revisar','nav-alert')+'</div>':'<div class="notice info">Verifica el registro completo de los grupos antes de confirmar el cierre. Los pedidos con fecha original de un corte cerrado se asignarán al siguiente período abierto.</div>')+(S.demo?'<p class="sub muted">En demostración puedes cerrar antes del viernes para probar el funcionamiento.</p>':'')+'</section>';
}
async function cutAction(a){
 if(a==='cut-schedule'){
   modal('Horario de preparación semanal',field('Viernes · hora de Ciudad de México',inp('time',S.cut.fridayTime||'18:00','time','required'))+'<p class="muted sub">El servidor prepara el corte automáticamente al alcanzar el horario. El cierre definitivo requiere confirmación.</p>',f=>api('cut-schedule',{time:f.time}),'Guardar horario');
   return true;
 }
 if(a==='prepare-cut'){const r=await api('cut-prepare',{start});render();toast(r.message||'Corte preparado.');return true;}
 if(a==='finalize-cut'){
   const t=totals();
   modal('Confirmar cierre semanal','<p>'+date(S.period.start)+' – '+date(S.period.end)+'</p><div class="cutdetail"><strong>'+t.qty+' trámites · '+mx(t.total)+'</strong><p>Los importes ya cerrados no podrán cambiarse ni cancelarse. Cualquier solicitud recibida después del cierre se asignará al siguiente período abierto y conservará su fecha original.</p></div><div class="notice">Confirma que todos los grupos y pedidos del período están completos. La aplicación no recupera mensajes perdidos mientras está desconectada. No se enviarán cobros automáticamente.</div><label class="bulk-confirm"><input type="checkbox" name="confirm" required> Revisé la cobertura de mensajes, las cantidades y los importes, y autorizo el cierre.</label>',f=>api('cut-close',{start,confirm:f.confirm==='on'}),'Cerrar definitivamente');
   return true;
 }
 return false;
}

function pricingNotice(){
 const t=totals();
 return t.unpriced?'<div class="notice"><strong>'+t.unpriced+' trámites registrados sin tarifa.</strong> Se contabiliza la cantidad, pero su importe aún no forma parte del total. Configura los precios pendientes para completar el corte. '+button('Ver pedidos','nav-orders')+'</div>':'';
}
function pendingPriceCell(o){return o.pricing_pending?pill('Sin tarifa','warn'):'<span class="money">'+mx(o.qty*o.cents)+'</span>';}
function aiDetectedOrders(){
 const list=S.review.filter(r=>r.suggestion?.status==='ready'&&r.suggestion?.kind==='pedido'&&r.suggestion?.model!=='reglas');
 if(!list.length)return '';
 return panel('Pedidos sugeridos por IA · Por confirmar','<p>La IA detectó estos posibles pedidos. Están visibles aquí, pero solo se incorporarán a la cuenta cuando se confirme su interpretación.</p>'+table(['Fecha','Papelería','Pedido detectado','Acción'],list.map(r=>row([date(r.day),esc(r.client),r.suggestion.items.map(i=>esc(i.qty+' × '+(S.services.find(s=>s.id===i.serviceId)?.name||'Trámite desconocido'))).join(', '),button('Confirmar','review',true,'data-id="'+r.id+'"')],r.client))));
}

async function action(el){
 const a=el.dataset.act,id=Number(el.dataset.id);
 if(!allowed(a))throw Error('No tienes permisos para esta acción.');
 if(a==='staff-invite'){modal('Agregar empleado',field('Nombre interno',inp('label','','text','required maxlength="40"')),f=>api('team',{op:'invite',label:f.label}),'Generar código');return;}
 if(a==='staff-cancel'){await api('team',{op:'cancel',code:S.team.pending.code});render();return;}
 if(a==='staff-remove'||a==='staff-accept'){
  const remove=a==='staff-remove',t=S.team.pending;
  const label=remove?S.team.members.find(x=>x.id===id).label:t.label;
  modal((remove?'Retirar a ':'Autorizar a ')+esc(label),'<label><input type="checkbox" name="confirm" required> '+(remove?'Retirar su permiso de entrega.':'Verifiqué que esta persona envió '+esc(t.code)+' en '+esc(t.group)+'. Autorizo sus PDF en todos los grupos activos.')+'</label>',f=>api('team',{op:remove?'remove':'accept',id,code:t?.code,confirm:f.confirm==='on'}),'Confirmar');return;
 }
 if(a==='diaz'){
 const c=S.clients.find(x=>x.id===id);
 modal('Tarifa Díaz · '+esc(c.name),'<p>Solo para esta papelería. Los pedidos con precio asignado lo conservan.</p>'+table(['Trámite','Precio'],S.template.map(([name,n])=>row([esc(name),mx(n*100)])))+overwriteChoice()+'<label><input type="checkbox" required name="confirm"> Confirmo los precios y la papelería.</label>',f=>api('diaz',{id,confirm:f.confirm==='on',overwrite:f.overwrite==='on'}),'Aplicar tarifas');return;
 }
 if(a==='pdf-checked'){
 modal('Revisar PDF','<p>Comprueba el grupo y edita el estado del pedido correcto en Pedidos. Quitar el aviso no cambia los importes.</p><label><input type="checkbox" required name="confirm"> Revisé la entrega.</label>',f=>api('pdf-checked',{id,confirm:f.confirm==='on'}),'Quitar aviso');return;
 }
 if(a==='alerts'){if(!window.isSecureContext||!('Notification' in window)||!navigator.serviceWorker)throw Error('Usa el enlace HTTPS en un dispositivo compatible.');const result=await Notification.requestPermission();toast(result==='granted'?'Avisos habilitados mientras el panel esté activo.':'Permiso no concedido.');return}
 if(a==='backup'){const b=await api('backup');render();toast(b.message);return}
 if(a==='brand'){modal('Nombre del negocio',field('Encabezado de mensajes y PDF',inp('brand',S.ops.brand,'text','required maxlength="64"')),f=>api('brand',f));return}
 if(a==='debt-pay'){const w=el.dataset.week;const d=S.ops.debts.find(x=>x.client_id===id&&x.week_start===w);if(!d)throw Error('Actualiza la cuenta.');
 modal('Abonar a '+esc(d.client),'<p>Semana del '+date(w)+' · Saldo '+mx(d.balance)+'</p>'+field('Monto (MXN)',inp('amount','','number','required min="0.01" step="0.01" max="'+d.balance/100+'"'))+field('Referencia',inp('note','','text','maxlength="180"')),f=>api('payment',{...f,clientId:id,start:w}));return}
 if(await accountAction(a,id))return;
 if(await statementAction(a,id))return;
 if(a==='capture-activate'){
   if(!S.production||S.capture.active)throw Error('La activación no está disponible.');
   modal('Activar operación','<div class="notice">Este momento será el inicio definitivo. Los mensajes con fecha anterior se descartarán y no se cambiará la fecha al reiniciar. Los pedidos ya existentes de otras bases no se importan.</div><label class="bulk-confirm"><input type="checkbox" name="confirm" required> Confirmo que esta es la cuenta autorizada y que iniciaremos el registro ahora.</label>',f=>api('capture-activate',{confirm:f.confirm==='on'}),'Activar captura');return;
 }
 if(await cutAction(a))return;
 if(await aiAction(a,el))return;
 if(await massAction(a))return;
 if(a.startsWith('nav-')){page=a.slice(4);selected=null;$('#sidebar').classList.remove('open');render();window.scrollTo(0,0);return;}
 if(a==='prev'||a==='next'){start=add(start,a==='prev'?-7:7);selected=null;await load();render();return;}
 if(a==='close-modal'){dialog.close();return;}
 if(a==='new-client'||a==='edit-client'){const c=S.clients.find(x=>x.id===id);modal(c?'Editar papelería':'Nueva papelería',field('Nombre',inp('name',c?.name||'','text','required maxlength="120"'))+(c?field('Estado','<select name="active"><option value="1" '+(c.active?'selected':'')+'>Activa</option><option value="0" '+(!c.active?'selected':'')+'>Inactiva</option></select>'):''),f=>api(c?'client-update':'clients',{...f,id,active:f.active==='1'}));return;}
 if(a==='new-service'||a==='edit-service'){const s=S.services.find(x=>x.id===id);modal(s?'Editar trámite':'Nuevo trámite',field('Nombre',inp('name',s?.name||'','text','required maxlength="120"'))+field('Alias separados por comas','<textarea name="aliases" rows="3">'+esc(s?.aliases||'')+'</textarea>'),f=>api(s?'service-update':'services',{...f,id}));return;}
 if(a==='client-rates'||a==='choose-rates'){rateModal(a==='choose-rates'?$('#tariff-client').value:id);return;}
 if(a==='new-order'){modal('Registrar pedido',field('Papelería',clientSel())+field('Trámite',serviceSel())+'<div class="grid2">'+field('Cantidad',inp('qty',1,'number','min="1" max="9999" required'))+field('Fecha',inp('day',S.today,'date','required'))+'</div><p class="muted sub">Se utiliza la tarifa vigente configurada para esa papelería.</p>',f=>api('orders',f));return;}
 if(a==='order-status'){const o=[...S.orders,...(S.older||[])].find(x=>x.id===id);modal('Estado del pedido','<p>'+esc(o.client)+' · '+o.qty+' × '+esc(o.service)+'</p><p>El cambio manual se aplica a todas las unidades de esta fila.</p>'+field('Estado','<select name="status">'+['solicitado','entregado','cancelado'].map(s=>'<option value="'+s+'" '+(o.status===s?'selected':'')+'>'+({solicitado:'Pendiente',entregado:'Enviado',cancelado:'Cancelado'}[s])+'</option>').join('')+'</select>'),f=>api('order-status',{id,...f}));return;}
 if(a==='cut-detail'){selected=id;render();$('#detail')?.scrollIntoView({behavior:'smooth'});return;}
 if(a==='close-detail'){selected=null;render();return;}
 if(a==='copy-cut'){const c=summary().find(x=>x.id===id);if(c.unpriced)throw Error('Completa las tarifas pendientes antes de copiar el cobro.');const t=[(S.ops?.brand||'TrámiteFlow')+' · Corte semanal · '+c.name,date(S.period.start)+' – '+date(S.period.end),...detail(c).map(r=>r.qty+' x '+r.service+' @ '+mx(r.cents)+' = '+mx(r.qty*r.cents)),'Total: '+mx(c.total),'Pagado: '+mx(c.paid),'Saldo: '+mx(c.balance),(S.cut?.status==='closed'?'Corte cerrado.':'Importe preliminar sujeto a revisión.')].join('\n');if(!navigator.clipboard){modal('Copiar desglose','<textarea readonly rows="12" class="statement-text">'+esc(t)+'</textarea><p>Mantén pulsado el texto para copiarlo.</p>',async()=>({message:'Desglose cerrado.'}),'Cerrar');return;}await navigator.clipboard.writeText(t);toast('Desglose copiado.');return;}
 if(a==='new-payment'){modal('Registrar pago',field('Papelería','<select name="clientId" required><option value="">Seleccionar papelería</option>'+opts(summary().filter(c=>c.balance>0),id,c=>c.name+' · '+mx(c.balance))+'</select>')+field('Monto (MXN)',inp('amount','','number','min="0.01" step="0.01" required'))+field('Referencia opcional',inp('note','','text','maxlength="180"'))+'<p class="muted sub">Registra solo pagos que hayas confirmado.</p>',f=>api('payment',{...f,start}));return;}
 if(a==='review'){reviewModal(id);return;}
 if(a==='review-add'){el.type='button';$('#review-items').insertAdjacentHTML('beforeend','<div class="grid2">'+field('Trámite',serviceSel())+field('Cantidad',inp('qty',1,'number','min="1" max="9999" required'))+'</div>');return;}
 if(a==='dismiss-review'){modal('Descartar mensaje','<p>Confirma que el mensaje no representa un pedido pendiente de contabilizar.</p>',()=>api('review',{id,action:'dismiss'}),'Descartar');return;}
 if(a==='connect'||a==='new-link'){
   const fresh=a==='new-link';
   modal(fresh?'Nueva vinculación de WhatsApp':S.production?'Conectar cuenta de operación':'Conectar WhatsApp de prueba','<div class="notice">'+(fresh?'Se generará una sesión local nueva sin borrar pedidos, tarifas ni las credenciales anteriores. Si la sesión anterior sigue vinculada, desvincúlala primero desde el teléfono.':'Detén primero el conector anterior con Ctrl+C. Se reutilizará la sesión de prueba guardada, si existe.')+' Utiliza únicamente una cuenta correspondiente al entorno seleccionado y autorizada. Esta integración no es oficial.</div><label><input class="rowcheck" name="confirm" type="checkbox" required> Confirmo que la cuenta y los grupos son autorizados para este entorno.</label>',()=>api('wa-connect',{confirm:true,fresh}),fresh?'Generar QR':'Conectar');return;
 }
 if(a==='sync-review'){
   const rev=S.sync.rev;
   modal('Revisión de WhatsApp','<p>Compara las solicitudes del intervalo con los pedidos y revisiones. Si agregaste alguno a mano, comprueba que no haya llegado también al reconectar.</p><label><input type="checkbox" required name="confirm"> Verifiqué el intervalo y resolví las diferencias.</label>',f=>api('sync-confirm',{rev,confirm:f.confirm==='on'}),'Marcar como revisado');return;
 }
 if(a==='disconnect'){await api('wa-stop');render();toast('Conexión detenida.');return;}
 if(a==='refresh-wa'){await api('wa-refresh');render();return;}
 if(a==='group'){const active=el.dataset.active==='1',gid=el.dataset.group;modal(active?'Autorizar grupo':'Pausar grupo','<p>'+ (active?'Confirma que este grupo es comercial, de prueba y está autorizado para procesamiento. Se creará su papelería si es nueva.':'No se capturarán nuevos mensajes del grupo. Los registros existentes se conservan.')+'</p>',()=>api('group',{groupId:gid,active}));return;}
 if(a==='simulate'){modal('Simular pedido',field('Papelería',clientSel())+field('Mensaje ficticio','<textarea name="text" rows="4" required>Me apoyas con 3 actas de nacimiento y 2 CURP</textarea>')+'<p class="muted sub">No utilices datos personales.</p>',f=>api('simulate',f),'Procesar');return;}
 if(a==='csv-cuts'){csv('cortes',['Papelería','Trámites','Trámites sin tarifa','Importe conocido MXN','Pagado MXN','Saldo conocido MXN','Revisiones','Estado del corte'],summary().filter(c=>c.qty||c.paid||c.review).map(c=>[c.name,c.qty,c.unpriced,c.total/100,c.paid/100,c.balance/100,c.review,S.cut?.status==='closed'?'Cerrado':'Preliminar']));return;}
 if(a==='csv-orders'){csv('pedidos',['Fecha original','Semana de cobro','Papelería','Trámite','Cantidad','Precio MXN','Importe MXN','Estado','Estado tarifa'],S.orders.map(o=>[o.day,o.billing_start||S.period.start,o.client,o.service,o.qty,o.pricing_pending?'':o.cents/100,o.pricing_pending?'':(o.status==='cancelado'||(o.needs_pdf&&o.status!=='entregado')?0:o.qty*o.cents/100),o.status,o.pricing_pending?'Pendiente':'Aplicada']));return;}
}
document.addEventListener('click',async e=>{const el=e.target.closest('[data-act]');if(!el)return;e.preventDefault();if(el.disabled)return;try{await action(el)}catch(err){toast(err.message,true)}});
document.addEventListener('submit',async e=>{if(e.target.id!=='modal-form')return;e.preventDefault();const button=e.target.querySelector('[type=submit]');button.disabled=true;try{const result=await submitter(Object.fromEntries(new FormData(e.target)));dialog.close();render();toast(result?.message||'Cambios guardados.');}catch(err){toast(err.message,true);}finally{button.disabled=false;}});
document.addEventListener('input',e=>{if(!e.target.matches('[data-search-input]'))return;const q=e.target.value.toLowerCase();e.target.closest('.panel').querySelectorAll('tr[data-search]').forEach(r=>r.hidden=!r.dataset.search.includes(q));});
$('#menu').addEventListener('click',()=>$('#sidebar').classList.toggle('open'));
await load().then(render).catch(e=>toast(e.message,true));
setInterval(async()=>{if(dialog.open||document.activeElement?.matches('input,select,textarea'))return;try{const previous=JSON.stringify(S);await load();if(JSON.stringify(S)!==previous)render();}catch{}},5000);
