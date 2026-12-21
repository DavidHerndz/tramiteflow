@echo off
setlocal
cd /d "%~dp0"
node -e "const [a,b]=process.versions.node.split('.').map(Number); if(a<22||(a===22&&b<23))process.exit(1);require('node:sqlite')" || goto missing
call npm install --prefix whatsapp-service --omit=dev --no-audit --no-fund || goto fail
node -e "import('./whatsapp-service/panel-bridge.mjs')" || goto fail
node panel/ops.test.mjs || goto fail
echo Instalacion lista. Abre Demo.cmd o Prueba.cmd. Lee GUIA.md antes de operar.
pause
exit /b 0
:missing
echo Instala Node.js 22.23.4 o 24 con npm y vuelve a abrir este archivo.
:fail
echo Instalacion incompleta. Revisa el error anterior.
pause
exit /b 1
