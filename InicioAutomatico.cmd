@echo off
setlocal
cd /d "%~dp0"
if not exist "data\panel-production.sqlite" (
echo Configura primero la cuenta local con Operacion.cmd
pause
exit /b 1
)
choice /m "Iniciar Operacion local al entrar en Windows"
if errorlevel 2 exit /b
powershell.exe -NoProfile -Command "$ErrorActionPreference='Stop'; $folder=[Environment]::GetFolderPath('Startup'); $p=Join-Path $folder 'TramiteFlow-Local.lnk'; if(Test-Path $p){throw 'Ya existe el acceso de inicio'}; $w=New-Object -ComObject WScript.Shell; $s=$w.CreateShortcut($p); $s.TargetPath=(Join-Path $PWD.Path 'Operacion.cmd'); $s.WorkingDirectory=$PWD.Path; $s.WindowStyle=7; $s.Save(); Write-Output $p"
pause
