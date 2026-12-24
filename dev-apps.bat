@echo off
rem [FORK] Ambiente isolado da iniciativa Apps do Console (docs/APPS-CONSOLE-PLAN.md):
rem dados separados em dev-apps-data\, sem tocar o data\ real.
rem Uso: dev-apps.bat            abre com os dados de teste atuais
rem      dev-apps.bat limpar     apaga dev-apps-data\ e recria do zero
setlocal
cd /d "%~dp0"
set "ORBITALS_DATA_DIR=%~dp0dev-apps-data"
set "ELECTRON_BIN=%~dp0node_modules\electron\dist\electron.exe"
if /i "%~1"=="limpar" if exist "%ORBITALS_DATA_DIR%" rmdir /s /q "%ORBITALS_DATA_DIR%"
if not exist "%ORBITALS_DATA_DIR%\config.json" (
  if not exist "%ORBITALS_DATA_DIR%" mkdir "%ORBITALS_DATA_DIR%"
  set "ELECTRON_RUN_AS_NODE=1"
  "%ELECTRON_BIN%" scripts\dev-seed.js "%ORBITALS_DATA_DIR%"
  set "ELECTRON_RUN_AS_NODE="
)
set "ELECTRON_RUN_AS_NODE="
"%ELECTRON_BIN%" . --windowed
endlocal
