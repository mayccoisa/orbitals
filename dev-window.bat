@echo off
setlocal
cd /d "%~dp0"
if exist "%~dp0..\tools\node\npm.cmd" (
  set "PATH=%~dp0..\tools\node;%PATH%"
  set "npm_config_cache=%~dp0..\tools\npm-cache"
  set "ELECTRON_CACHE=%~dp0..\tools\electron-cache"
  call "%~dp0..\tools\node\npm.cmd" run windowed
) else (
  call npm run windowed
)
