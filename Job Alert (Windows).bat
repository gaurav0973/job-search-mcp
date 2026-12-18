@echo off
rem Double-click to see today's jobs (the first time, it asks a few questions).
cd /d "%~dp0"
where node >nul 2>nul || goto nonode
node bin\job-alert.js %*
goto done
:nonode
echo Node.js isn't installed. Install version 20 or newer from https://nodejs.org/ and try again.
:done
echo.
pause
