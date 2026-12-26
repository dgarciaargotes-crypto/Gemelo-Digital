@echo off
rem Apaga el Gemelo Digital: cierra el servidor (puerto 8000) y la interfaz (puerto 5173),
rem que "iniciar-app.bat" deja ocultos. No borra ningun dato.
chcp 65001 >nul
title Gemelo Digital - apagar
powershell -NoProfile -Command "$ids = Get-NetTCPConnection -State Listen -LocalPort 8000,5173 -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique; if (-not $ids) { 'La app ya estaba apagada.' } else { foreach ($id in $ids) { taskkill /T /F /PID $id | Out-Null }; 'La app quedo apagada.' }"
ping -n 4 127.0.0.1 >nul
exit /b 0
