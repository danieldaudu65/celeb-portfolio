@echo off
title Caleb Ozovehe Portfolio
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js is not installed. Download it from https://nodejs.org then run this again. & pause & exit /b)
if not exist server\.env (
  echo.
  echo  server\.env is missing. Copy server\.env.example to server\.env and fill in MongoDB + Cloudinary details.
  echo.
  pause & exit /b
)
if not exist node_modules call npm install
if not exist server\node_modules call npm --prefix server install
start "Portfolio API" cmd /k "npm --prefix server run dev"
call npm run dev
pause
