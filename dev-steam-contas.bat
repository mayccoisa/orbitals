@echo off
rem [FORK] Teste das contas da Steam na nuvem (docs\STEAM-CONTAS-NUVEM-PLAN.md): abre o "aparelho 1" e, quando ele
rem fecha, o "aparelho 2" vazio, com a mesma conta de mentira. Dados em dev-steam-contas-data\, apagados a cada inicio.
cd /d "%~dp0"
node scripts\dev-steam-contas.mjs
