@echo off
setlocal
cd /d "%~dp0"
set "TF_VPN_IP="
set "TF_LINK="
set "TF_REMOTE="
node panel/server.mjs --production
if errorlevel 1 pause
