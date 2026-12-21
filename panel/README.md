# TrámiteFlow — panel local de prueba

No reemplaza index.js ni reinstala las dependencias de WhatsApp existentes.
Requiere Node.js 22.13+ con node:sqlite; se desarrolló con Node 24. El conector
opcional necesita las tres dependencias que ya instalaste en whatsapp-service.

## Iniciar demostración (recomendado)
Desde la raíz del proyecto:
```bash
node panel/test.mjs
node panel/server.mjs --demo
```
Abre http://127.0.0.1:4173. Los datos simulados se guardan por separado en data/panel-demo.sqlite.
Prueba WhatsApp > Simular pedido: genera pedidos a partir de texto y los contabiliza.

## Probar base vacía
Detén la demostración con Ctrl+C. Detén cualquier proceso anterior de whatsapp-service
para no tener dos conectores usando simultáneamente la misma sesión. Luego:
```bash
node panel/server.mjs
```
Abre http://127.0.0.1:4173. El panel escucha solo en loopback. En WhatsApp pulsa
Conectar. Si es necesario vincular de nuevo, verás el QR de prueba en la terminal.
Selecciona únicamente grupos de prueba autorizados. Por defecto no se procesa ningún grupo.
En cada papelería configura tarifas, y envía mensajes ficticios desde otro número.
Ejemplo: "Me apoyas con 3 actas de nacimiento y 2 CURP". No envíes datos personales.

## Alcance y límites
- Los pedidos con cantidad explícita y alias conocido se pueden registrar automáticamente.
- Mensajes complejos o tarifas pendientes pasan a revisión; no se conserva el texto original.
- Las confirmaciones salientes se ignoran. Los estados se editan manualmente por ahora.
- No se recupera historial, no se garantiza la cobertura de mensajes durante desconexiones.
- Un mismo ID de mensaje del grupo no genera pedidos duplicados. Mensajes semánticamente
  repetidos con IDs distintos deben revisarse manualmente.
- Cada pedido guarda la tarifa de ese momento. Las cancelaciones se aplican manualmente.
- El corte preliminar usa sábado a viernes, hora de Ciudad de México; no se cierra
  automáticamente, no se envía por WhatsApp ni se considera una factura fiscal.
- Se pueden registrar pagos parciales y exportar CSV. Aún no hay saldo acumulado de
  períodos anteriores, PDF, Excel nativo, login, auditoría completa o backups automáticos.
- No liberar a producción ni exponer la sesión/puerto a internet. Baileys es no oficial y
  tiene riesgo de desconexión/bloqueo. Solo pruebas autorizadas, con cuenta y datos ficticios.
- Para el siguiente paso es necesario validar con ejemplos anonimizados y la versión
  instalada de Baileys, además de incorporar seguridad y cobertura de sincronización.
