@echo off
title SafeHer Mobile Launcher
echo Starting SafeHer server on port 3000...
start "SafeHer Server" cmd /k "cd /d %~dp0 && npm run dev"
timeout /t 3 /nobreak >nul
echo Starting ngrok HTTPS tunnel for mobile GPS...
start "SafeHer HTTPS Tunnel (ngrok)" cmd /k "ngrok http 3000"
echo.
echo Both windows are open!
echo Look at the "SafeHer HTTPS Tunnel (ngrok)" window for your https:// link and open it on your phone.
pause
