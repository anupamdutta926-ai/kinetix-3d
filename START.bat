@echo off
title KINETIX 3D Lab
cd /d "%~dp0"
if not exist node_modules (
  echo Installing dependencies...
  call npm install
)
echo Starting KINETIX 3D Lab...
start "" "http://localhost:5173"
call npm run dev
