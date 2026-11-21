@echo off
setlocal
cd /d "%~dp0"
if exist "%~dp0node_modules\electron\dist\electron.exe" (
  start "" "%~dp0node_modules\electron\dist\electron.exe" . --windowed
  exit /b 0
)
if exist "%~dp0..\tools\node\npm.cmd" (
  set "PATH=%~dp0..\tools\node;%PATH%"
  set "npm_config_cache=%~dp0..\tools\npm-cache"
  set "ELECTRON_CACHE=%~dp0..\tools\electron-cache"
  if not exist node_modules call "%~dp0..\tools\node\npm.cmd" install
  call "%~dp0..\tools\node\npm.cmd" run windowed
) else (
  if not exist node_modules call npm install
  call npm run windowed
)
