@echo off
setlocal
cd /d "%~dp0"
if exist "%~dp0..\tools\node\npm.cmd" (
  set "PATH=%~dp0..\tools\node;%PATH%"
  set "npm_config_cache=%~dp0..\tools\npm-cache"
  set "ELECTRON_CACHE=%~dp0..\tools\electron-cache"
  set "ELECTRON_BUILDER_CACHE=%~dp0..\tools\electron-builder-cache"
  call "%~dp0..\tools\node\npm.cmd" run dist
) else (
  call npm run dist
)
pause
