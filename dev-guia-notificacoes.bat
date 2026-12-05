@echo off
rem [FORK] Ambiente de teste do Guia e das notificações de conquista (docs\GUIA-NOTIFICACOES-PLAN.md): abre o Orbitals
rem em janela, tema Console, com dados fictícios em dev-guia-data\ e inspeção pela porta 9334 (ORBITALS_CDP_PORT=9334 com scripts\console-cdp.mjs).
rem O data\ real não é gravado. Uso: dev-guia-notificacoes.bat [limpar]
setlocal
cd /d "%~dp0"
set "ORBITALS_DATA_DIR=%~dp0dev-guia-data"
set "ELECTRON=%~dp0node_modules\electron\dist\electron.exe"
if /i "%~1"=="limpar" if exist "%ORBITALS_DATA_DIR%" rmdir /s /q "%ORBITALS_DATA_DIR%"
if not exist "%ORBITALS_DATA_DIR%\config.json" (
  if not exist "%ORBITALS_DATA_DIR%" mkdir "%ORBITALS_DATA_DIR%"
  set "ELECTRON_RUN_AS_NODE=1"
  "%ELECTRON%" scripts\dev-seed.js "%ORBITALS_DATA_DIR%"
  "%ELECTRON%" scripts\dev-seed-console-ajustes.js "%ORBITALS_DATA_DIR%"
  "%ELECTRON%" scripts\dev-seed-guia.js "%ORBITALS_DATA_DIR%"
  set "ELECTRON_RUN_AS_NODE="
)
"%ELECTRON%" . --windowed --remote-debugging-port=9334
endlocal
