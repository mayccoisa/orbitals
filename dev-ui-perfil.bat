@echo off
rem [FORK] Ambiente isolado da iniciativa Ajustes UI + Perfil (docs/AJUSTES-UI-PERFIL-PLAN.md):
rem dados separados em dev-data-ui-perfil\, sem tocar o data\ real.
rem Uso: dev-ui-perfil.bat            abre com os dados de teste atuais
rem      dev-ui-perfil.bat limpar     apaga dev-data-ui-perfil\ e recria do zero
setlocal
cd /d "%~dp0"
set "ORBITALS_DATA_DIR=%~dp0dev-data-ui-perfil"
set "ELECTRON_BIN=%~dp0node_modules\electron\dist\electron.exe"
if /i "%~1"=="limpar" if exist "%ORBITALS_DATA_DIR%" rmdir /s /q "%ORBITALS_DATA_DIR%"
if not exist "%ORBITALS_DATA_DIR%\config.json" (
  if not exist "%ORBITALS_DATA_DIR%" mkdir "%ORBITALS_DATA_DIR%"
  set "ELECTRON_RUN_AS_NODE=1"
  "%ELECTRON_BIN%" scripts\dev-seed.js "%ORBITALS_DATA_DIR%"
  set "ELECTRON_RUN_AS_NODE="
)
"%ELECTRON_BIN%" . --windowed
endlocal
