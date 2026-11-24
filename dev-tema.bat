@echo off
rem [FORK] Ambiente de teste do tema Console: abre o Orbitals em janela, ja no tema Console,
rem com dados separados em dev-data\ (config, caches e saves). O data\ real nao e gravado.
rem Na primeira execucao copia de data\ os .json e as pastas de estado pequenas (sem caches do Chromium),
rem e semeia uma biblioteca ficticia com partidas e favoritos (scripts\dev-seed.js), ja no tema Console em janela.
rem Uso: dev-tema.bat            abre com os dados de teste atuais
rem      dev-tema.bat limpar     apaga dev-data\ e copia de novo do data\
setlocal
cd /d "%~dp0"
set "ORBITALS_DATA_DIR=%~dp0dev-data"
if /i "%~1"=="limpar" if exist "%ORBITALS_DATA_DIR%" rmdir /s /q "%ORBITALS_DATA_DIR%"
if not exist "%ORBITALS_DATA_DIR%\config.json" (
  if not exist "%ORBITALS_DATA_DIR%" mkdir "%ORBITALS_DATA_DIR%"
  if exist "%~dp0data" (
    copy /y "%~dp0data\*.json" "%ORBITALS_DATA_DIR%\" >nul
    for %%P in (save-vault pc-cover-cache platform-art achievement-art news-img ra guide padwatch wiimote-cache) do (
      if exist "%~dp0data\%%P" robocopy "%~dp0data\%%P" "%ORBITALS_DATA_DIR%\%%P" /E /NFL /NDL /NJH /NJS /NP >nul
    )
  )
  rem biblioteca ficticia, partidas e favoritos, e o tema Console em janela (scripts\dev-seed.js)
  node scripts\dev-seed.js "%ORBITALS_DATA_DIR%"
)
call npm run windowed
endlocal
