@echo off
setlocal
set "SCRIPT_DIR=%~dp0"
for %%I in ("%SCRIPT_DIR%..") do set "SKILL_DIR=%%~fI"
for %%I in ("%SKILL_DIR%\..\..") do set "ROOT_DIR=%%~fI"

if defined KMD_BIN if exist "%KMD_BIN%" (
  "%KMD_BIN%" %*
  exit /b %ERRORLEVEL%
)

if exist "%ROOT_DIR%\bin\kmd.exe" (
  "%ROOT_DIR%\bin\kmd.exe" %*
  exit /b %ERRORLEVEL%
)

set "ARCH=amd64"
if /I "%PROCESSOR_ARCHITECTURE%"=="ARM64" set "ARCH=arm64"

if exist "%ROOT_DIR%\bin\windows-%ARCH%\kmd.exe" (
  "%ROOT_DIR%\bin\windows-%ARCH%\kmd.exe" %*
  exit /b %ERRORLEVEL%
)

where kmd >nul 2>nul
if %ERRORLEVEL%==0 (
  kmd %*
  exit /b %ERRORLEVEL%
)

echo kmd binary not found. Extract the full kmd-ai-skill release archive (it bundles bin\kmd.exe), or set KMD_BIN to a kmd.exe path. 1>&2
exit /b 127