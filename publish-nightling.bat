@echo off
setlocal
cd /d "%~dp0"
if exist "%~dp0..\tools\gh\bin\gh.exe" set "PATH=%~dp0..\tools\gh\bin;%PATH%"
if exist "%~dp0..\tools\node\node.exe" (
  set "PATH=%~dp0..\tools\node;%PATH%"
  set "npm_config_cache=%~dp0..\tools\npm-cache"
  set "ELECTRON_CACHE=%~dp0..\tools\electron-cache"
  set "ELECTRON_BUILDER_CACHE=%~dp0..\tools\electron-builder-cache"
  "%~dp0..\tools\node\node.exe" scripts\fork-release.js nightling %*
) else (
  node scripts\fork-release.js nightling %*
)
