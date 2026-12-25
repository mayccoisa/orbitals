@echo off
rem [FORK] Ambiente de teste das colecoes em destaque (docs\COLECOES-DESTAQUE-PLAN.md): abre o Orbitals em janela, no
rem modo Console, com biblioteca e colecoes ficticias em dev-colecoes-data\. O data\ real nao e lido nem gravado.
rem Uso: dev-colecoes.bat            abre com os dados de teste atuais
rem      dev-colecoes.bat limpar     apaga dev-colecoes-data\ e semeia de novo
setlocal
cd /d "%~dp0"
set "ORBITALS_DATA_DIR=%~dp0dev-colecoes-data"
if /i "%~1"=="limpar" if exist "%ORBITALS_DATA_DIR%" rmdir /s /q "%ORBITALS_DATA_DIR%"
if not exist "%ORBITALS_DATA_DIR%\config.json" (
  if not exist "%ORBITALS_DATA_DIR%" mkdir "%ORBITALS_DATA_DIR%"
  node scripts\dev-seed.js "%ORBITALS_DATA_DIR%"
  node scripts\dev-seed-colecoes.js "%ORBITALS_DATA_DIR%"
)
call npm run windowed
endlocal
