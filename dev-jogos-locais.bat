@echo off
rem [FORK] Ambiente de teste de Jogos Locais (docs\JOGOS-LOCAIS-SAUDE-PLAN.md): abre o Orbitals em janela, tema Console,
rem com dados ficticios em dev-jogos-locais-data\ e inspecao pela porta 9336. O data\ real e as pastas reais de jogos
rem nao sao lidos nem gravados: a biblioteca local aponta so para dev-jogos-locais-data\semente-jogos-locais\.
rem Uso: dev-jogos-locais.bat           abre com os dados de teste atuais
rem      dev-jogos-locais.bat limpar    recomeca do zero (jogo movido, renomeado, apagado, desinstalado e um novo)
setlocal
cd /d "%~dp0"
set "ORBITALS_DATA_DIR=%~dp0dev-jogos-locais-data"
set "ELECTRON=%~dp0node_modules\electron\dist\electron.exe"
if /i "%~1"=="limpar" if exist "%ORBITALS_DATA_DIR%" rmdir /s /q "%ORBITALS_DATA_DIR%"
if not exist "%ORBITALS_DATA_DIR%\config.json" (
  if not exist "%ORBITALS_DATA_DIR%" mkdir "%ORBITALS_DATA_DIR%"
  set "ELECTRON_RUN_AS_NODE=1"
  "%ELECTRON%" scripts\dev-seed.js "%ORBITALS_DATA_DIR%"
  "%ELECTRON%" scripts\dev-seed-jogos-locais.js "%ORBITALS_DATA_DIR%"
  set "ELECTRON_RUN_AS_NODE="
)
set "ELECTRON_RUN_AS_NODE="
"%ELECTRON%" . --windowed --remote-debugging-port=9336
endlocal
