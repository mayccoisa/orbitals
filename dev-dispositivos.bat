@echo off
rem [FORK] Ambiente de teste de Dispositivos (docs\DISPOSITIVOS-PLAN.md): abre o Orbitals em janela, no tema Console,
rem com dados ficticios em dev-dispositivos-data\. O data\ real nao e lido nem gravado, e nada vai para a nuvem
rem (ORBITALS_DATA_DIR deixa o Hub offline). Semeia a biblioteca ficticia (scripts\dev-seed.js) e sessoes de um
rem "ROG Ally X" ficticio nos 3 jogos mais jogados (scripts\dev-seed-dispositivos.js).
rem Uso: dev-dispositivos.bat           abre com os dados de teste atuais
rem      dev-dispositivos.bat limpar    apaga dev-dispositivos-data\ e semeia de novo
setlocal
cd /d "%~dp0"
set "ORBITALS_DATA_DIR=%~dp0dev-dispositivos-data"
set "ELECTRON=%~dp0node_modules\electron\dist\electron.exe"
if /i "%~1"=="limpar" if exist "%ORBITALS_DATA_DIR%" rmdir /s /q "%ORBITALS_DATA_DIR%"
if not exist "%ORBITALS_DATA_DIR%\config.json" (
  if not exist "%ORBITALS_DATA_DIR%" mkdir "%ORBITALS_DATA_DIR%"
  set "ELECTRON_RUN_AS_NODE=1"
  "%ELECTRON%" scripts\dev-seed.js "%ORBITALS_DATA_DIR%"
  "%ELECTRON%" scripts\dev-seed-dispositivos.js "%ORBITALS_DATA_DIR%"
  set "ELECTRON_RUN_AS_NODE="
)
"%ELECTRON%" . --windowed
endlocal
