@echo off
rem [FORK] Ambiente isolado da iniciativa Musica estilo YouTube Music (docs/MUSICA-BIBLIOTECA-PLAN.md):
rem dados separados em dev-data-musica\, sem tocar o data\ real.
rem Uso: dev-musica.bat            abre com os dados de teste atuais
rem      dev-musica.bat limpar     apaga dev-data-musica\ e recria do zero
setlocal
cd /d "%~dp0"
set "ORBITALS_DATA_DIR=%~dp0dev-data-musica"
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
