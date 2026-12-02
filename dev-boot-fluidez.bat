@echo off
rem [FORK] Ambiente de teste da iniciativa Boot + Fluidez (docs/BOOT-FLUIDEZ-PLAN.md):
rem abre o Orbitals em janela, no tema Console, com dados separados em dev-data-boot-fluidez\
rem e 2 perfis semeados para testar "Quem vai jogar?" no boot sem tocar o data\ real.
rem Uso: dev-boot-fluidez.bat            abre com os dados de teste atuais
rem      dev-boot-fluidez.bat limpar     apaga dev-data-boot-fluidez\ e recria do zero
setlocal
cd /d "%~dp0"
set "ORBITALS_DATA_DIR=%~dp0dev-data-boot-fluidez"
set "ELECTRON_BIN=%~dp0node_modules\electron\dist\electron.exe"
if /i "%~1"=="limpar" if exist "%ORBITALS_DATA_DIR%" rmdir /s /q "%ORBITALS_DATA_DIR%"
if not exist "%ORBITALS_DATA_DIR%\config.json" (
  if not exist "%ORBITALS_DATA_DIR%" mkdir "%ORBITALS_DATA_DIR%"
  set "ELECTRON_RUN_AS_NODE=1"
  "%ELECTRON_BIN%" scripts\dev-seed.js "%ORBITALS_DATA_DIR%"
  "%ELECTRON_BIN%" -e "const fs=require('fs'),p=require('path'),f=p.join(process.argv[1],'profiles.json');if(!fs.existsSync(f)){const now=Date.now();fs.writeFileSync(f,JSON.stringify({version:1,active:'p1',accounts:[{id:'p1',name:'Jogador 1',avatar:'fork/avatars/avatar-01.png',createdAt:now},{id:'p2',name:'Jogador 2',avatar:'fork/avatars/avatar-02.png',createdAt:now}],timeline:[{id:'p1',from:now}]},null,2));}" "%ORBITALS_DATA_DIR%"
  set "ELECTRON_RUN_AS_NODE="
)
"%ELECTRON_BIN%" . --windowed
endlocal
