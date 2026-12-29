@echo off
setlocal EnableExtensions DisableDelayedExpansion
cd /d "%~dp0"
set "MAZE_NODE="
for /f "delims=" %%N in ('%SystemRoot%\System32\where.exe node.exe 2^>nul') do if not defined MAZE_NODE set "MAZE_NODE=%%N"
if defined MAZE_NODE goto run
if defined NVM_SYMLINK if exist "%NVM_SYMLINK%\node.exe" set "MAZE_NODE=%NVM_SYMLINK%\node.exe"
if defined MAZE_NODE goto run
for %%D in ("%ProgramFiles%\nodejs" "%LocalAppData%\Programs\nodejs" "%SystemDrive%\nvm4w\nodejs") do if not defined MAZE_NODE if exist "%%~D\node.exe" set "MAZE_NODE=%%~D\node.exe"
if defined MAZE_NODE goto run
echo Node.js 18 or newer was not found.
echo Install Node.js from https://nodejs.org/ and run this file again.
if /i "%~1"=="--check" exit /b 1
pause
exit /b 1

:run
if /i "%~1"=="--check" goto check
"%MAZE_NODE%" server.mjs --open %*
set "MAZE_EXIT=%errorlevel%"
if not "%MAZE_EXIT%"=="0" pause
exit /b %MAZE_EXIT%

:check
"%MAZE_NODE%" --version
exit /b %errorlevel%
