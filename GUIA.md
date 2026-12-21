# TrámiteFlow | Guía de puesta en marcha

## Instalación limpia en Windows 11

Extrae la carpeta completa en una ruta privada y permanente del usuario. Instala Node.js 24 con npm. Ejecuta Instalar.cmd con Internet. Descarga dependencias y comprueba la importación de WhatsApp. Si npm solicita Git, instala Git para Windows y repite. Ollama es opcional. Para la IA instala Ollama y ejecuta ollama pull qwen2.5:1.5b. Las reglas funcionan sin IA.

Abre un solo modo por vez. Visita http://127.0.0.1:4173 en la PC. Copia el código de la consola solo en esa pantalla para crear el primer administrador de cada entorno. Usa Ctrl+C para detener. No compartas códigos, QR, archivos de sesión ni copias. Las papelerías conservan sus grupos habituales. Solo el personal autorizado entra al panel.

- Demo.cmd equivale a node panel/server.mjs --demo. Datos ficticios y envíos simulados.
- Prueba.cmd equivale a node panel/server.mjs --test-send. Base local de pruebas independiente de demo y producción. Puede enviar un mensaje real al grupo exacto TF PRUEBA tras confirmación.
- Operacion.cmd equivale a node panel/server.mjs --production. Base nueva y enlace externo apagado. El envío directo inicia deshabilitado.

Tras configurar Operacion.cmd, activa InicioAutomatico.cmd para iniciar la operación local al entrar a la cuenta de Windows. Para quitarlo abre shell:startup con Win+R y elimina TramiteFlow-Local.lnk. Requiere la PC encendida, sin suspensión, sesión iniciada y conectividad. Prueba un reinicio. El acceso remoto y el envío directo no se habilitan con este acceso directo.

## Verificación de la demostración

En Configuración edita el nombre del negocio y crea una copia manual. En Envíos de cobro abre el PDF de un corte cerrado y compara el total menos los abonos con Adeudos. Prueba Abonar en la semana correspondiente y verifica que los otros cortes se conservan. La cuenta muestra el saldo al generarla y no es comprobante de pago. Los PDF usan caracteres latinos y sustituyen caracteres incompatibles como emojis.

## Piloto con dos teléfonos

1. Crea un único grupo TF PRUEBA con dos cuentas de prueba propias o autorizadas. Usa exclusivamente datos ficticios. Baileys es una integración no oficial y existe riesgo de restricciones. No uses la cuenta principal para el piloto.
2. Arranca Prueba.cmd y vincula la cuenta de prueba en WhatsApp. Autoriza únicamente ese grupo y asigna tarifas de $105 por acta de nacimiento y $35 por CURP. Evita otros grupos autorizados en esa base.
3. Desde la otra cuenta escribe “3 actas de nacimiento y 2 CURP”. Revisa Pedidos y Revisión inteligente. Espera 5 trámites y $385. Verifica que una confirmación de entrega no agregue pedidos.
4. Desconecta la cuenta y comprueba el aviso en el panel. Reconecta y revisa los movimientos del intervalo. El aviso del navegador requiere permiso y un panel activo. No hay notificaciones push con la app cerrada.
5. Con el grupo correcto y tarifas completas prepara y cierra el corte de prueba. El piloto permite hacerlo antes del viernes. En Envíos de cobro compara el PDF con el desglose. Confirmar el envío manda un mensaje REAL. Verifica en el segundo teléfono y comprueba que no permita duplicarlo. Si queda incierto revisa el chat antes de actuar.

## Operación

En la PC del negocio configura cuentas individuales, importa grupos autorizados y asigna las tarifas por lote o CSV. En WhatsApp activa la captura solo al iniciar operaciones. Los mensajes anteriores al inicio se excluyen incluso tras reiniciar. Prueba con un pedido ficticio antes y otro después de activar en un entorno de ensayo independiente. No se garantiza recuperar mensajes de una desconexión. Compara la primera semana con el conteo manual.

El viernes revisa pendientes, prepara y confirma el cierre. En Adeudos los saldos de cortes cerrados se agrupan por papelería. Elige la semana al abonar. En Envíos de cobro puedes copiar el texto o descargar PDF. Para habilitar el envío individual desde el panel después de validar el piloto usa node panel/server.mjs --production --enable-send. Comprueba grupo y monto antes de confirmar cada mensaje. No hay envío masivo real ni reintento automático. Tras una restauración comprueba los envíos directamente en WhatsApp.

## Acceso desde los teléfonos

Conserva la configuración de NetBird del servidor de ensayo. En Windows usa la IP de NetBird de la PC nueva y cambia el destino del proxy a esa IP por HTTP puerto 8443, con Pass Host Header activado y HTTPS externo. No abras puertos en el router. Mantén una restricción de acceso para el personal en el proxy y cuentas individuales en el panel. Verifica que un teléfono ajeno no tenga acceso. No compartas este enlace con las papelerías. La disponibilidad y las condiciones del servicio externo dependen del proveedor.

Desde PowerShell en la carpeta, cambia ambos valores de ejemplo antes de ejecutar.

    $env:TF_VPN_IP='IP_NETBIRD_DE_ESTA_PC'
    $env:TF_LINK='SUBDOMINIO.eu1.netbird.services'
    node panel/server.mjs --demo

En el móvil con datos abre el enlace HTTPS, entra y usa Instalar aplicación en Chrome o Compartir y Agregar a inicio en Safari. La instalación depende del navegador. La app requiere conexión para mostrar datos. Valida el acceso y los permisos antes de usar datos reales. Detén la demo. Solo después de configurar localmente la cuenta de producción y revisar el proxy, en la misma consola puedes habilitar el enlace de producción explícitamente.

    $env:TF_REMOTE='production'
    node panel/server.mjs --production

El enlace es opcional. Solo el panel local configura WhatsApp, usuarios y respaldos. Prueba los permisos, el cierre y la descarga del PDF desde el celular. Revisa la caducidad de la sesión de NetBird. El arranque local de Windows no conserva estas variables.

## Respaldo y recuperación

Una copia al primer arranque del día y comprobación cada minuto con el servidor encendido, hora de Ciudad de México. Crea una copia manual tras el alta y después de cada cierre. Se guardan en backups/sqlite/demo, local o production. Las copias contienen datos privados y hashes de contraseñas, sin cifrado propio. Guárdalas también en otra unidad protegida y controla espacio. No se borran automáticamente. Las credenciales de WhatsApp quedan fuera.

Con el servidor detenido lista copias, elige el nombre exacto y restaura. Sustituye demo por local o production según corresponda.

    node panel/restaurar.mjs demo
    node panel/restaurar.mjs demo NOMBRE.sqlite --confirmar

El proceso valida integridad y entorno y guarda una copia previa si hay base válida. Para una PC limpia coloca primero el archivo en la carpeta del entorno correspondiente. Inicia sesión de nuevo y reconcilia pedidos, pagos, accesos y envíos posteriores al respaldo. Si la base actual está dañada conserva data completa y recupera en una carpeta limpia. Para regresar al código anterior usa la carpeta de respaldo del actualizador con el servidor detenido.
