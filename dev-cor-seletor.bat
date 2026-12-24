@echo off
rem [FORK] Teste da cor do seletor (docs\COR-DO-SELETOR-PLAN.md): dados ficticios em dev-cor-seletor-data\, sem tocar o data\ real.
rem Uso: dev-cor-seletor.bat            abre com os dados de teste atuais
rem      dev-cor-seletor.bat limpar     apaga os dados de teste e recria
cd /d "%~dp0"
if /i "%~1"=="limpar" if exist "%~dp0dev-cor-seletor-data" rmdir /s /q "%~dp0dev-cor-seletor-data"
node scripts\dev-cor-seletor.mjs
