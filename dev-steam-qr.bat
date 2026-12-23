@echo off
rem [FORK] Ambiente de teste do login da Steam por QR (docs\STEAM-QR-PLAN.md): abre o Orbitals em janela, no tema
rem Console, com dados separados em dev-data-steam-qr\ e uma biblioteca ficticia. O data\ real nao e lido nem gravado.
rem O login feito aqui vale so para esta pasta. Antes de apagar a pasta, desconecte a Steam nas Configuracoes:
rem apagar a pasta nao remove o acesso na Steam.
rem Uso: dev-steam-qr.bat
setlocal
cd /d "%~dp0"
set "ORBITALS_DATA_DIR=%~dp0dev-data-steam-qr"
set "EXE=%~dp0node_modules\electron\dist\electron.exe"
if not exist "%EXE%" (
  echo Faltam as dependencias: node_modules nao esta nesta pasta.
  exit /b 1
)
if not exist "%ORBITALS_DATA_DIR%\config.json" (
  if not exist "%ORBITALS_DATA_DIR%" mkdir "%ORBITALS_DATA_DIR%"
  set "ELECTRON_RUN_AS_NODE=1"
  "%EXE%" scripts\dev-seed.js "%ORBITALS_DATA_DIR%"
)
set "ELECTRON_RUN_AS_NODE="
"%EXE%" . --windowed
endlocal
