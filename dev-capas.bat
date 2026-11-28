@echo off
rem [FORK] Ambiente de teste das capas automaticas de PC (docs\CAPAS-AUTO-PLAN.md): abre o Orbitals em janela
rem com dados separados em dev-capas-data\. O data\ real nao e gravado.
rem Na primeira execucao copia de data\ so os .json (config com a chave SteamGridDB, Jogos Locais, pc-steam.json).
rem NAO copia pc-covers\, steam-art\, local-covers\ nem pc-auto-art\: os jogos sem capa aparecem vazios.
rem A passada automatica roda 90 s depois de a biblioteca montar, so para jogos que a Steam ja deu por perdidos
rem (a passada da Steam roda primeiro; abra, espere ela terminar e reabra para ver a do SteamGridDB).
rem Uso: dev-capas.bat            abre com os dados de teste atuais
rem      dev-capas.bat limpar     apaga dev-capas-data\ e copia de novo do data\
rem Variaveis opcionais (ex.: rodando de um worktree):
rem      ORBITALS_SOURCE_DATA  pasta de dados de onde copiar (padrao: data\ ao lado deste arquivo)
rem      ORBITALS_NODE_DIR     pasta do Node portatil (padrao: ..\tools\node, como o dev-window.bat)
setlocal
cd /d "%~dp0"
set "ORBITALS_DATA_DIR=%~dp0dev-capas-data"
set "SRC=%ORBITALS_SOURCE_DATA%"
if "%SRC%"=="" set "SRC=%~dp0data"
set "NODEDIR=%ORBITALS_NODE_DIR%"
if "%NODEDIR%"=="" set "NODEDIR=%~dp0..\tools\node"
if /i "%~1"=="limpar" if exist "%ORBITALS_DATA_DIR%" rmdir /s /q "%ORBITALS_DATA_DIR%"
if not exist "%ORBITALS_DATA_DIR%\config.json" (
  if not exist "%ORBITALS_DATA_DIR%" mkdir "%ORBITALS_DATA_DIR%"
  if exist "%SRC%" copy /y "%SRC%\*.json" "%ORBITALS_DATA_DIR%\" >nul
  rem a chave e o estado do Hub nunca entram no teste: senao a biblioteca de teste e enviada ao Hub de verdade
  del /q "%ORBITALS_DATA_DIR%\hub-*.json" 2>nul
)
if exist "%NODEDIR%\npm.cmd" (
  set "PATH=%NODEDIR%;%PATH%"
  call "%NODEDIR%\npm.cmd" run windowed
) else (
  call npm run windowed
)
endlocal
