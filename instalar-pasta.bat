@echo off
setlocal
cd /d "%~dp0"
rem [FORK] Instala o app em pasta (dist\win-unpacked) em %LOCALAPPDATA%\Programs\Orbitals Game, com os dados do data\.
rem Rode o build-exe.bat antes e feche o Orbitals. Veja docs\APP-INSTALADO-PLAN.md.
if exist "%~dp0node_modules\electron\dist\electron.exe" (
  set "ELECTRON_RUN_AS_NODE=1"
  "%~dp0node_modules\electron\dist\electron.exe" scripts\instalar-pasta.js %*
) else (
  node scripts\instalar-pasta.js %*
)
pause
