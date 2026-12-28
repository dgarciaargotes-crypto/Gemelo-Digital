@echo off
rem Enciende el Gemelo Digital en modo local: servidor (puerto 8000), interfaz (puerto 5173) y navegador.
rem Doble clic para usarlo. El servidor y la interfaz quedan ocultos: no aparecen en la barra de tareas.
rem Para apagar la app, doble clic en "apagar-app.bat".
rem Los mensajes de cada uno quedan en data\runtime\logs (servidor.log e interfaz.log).
chcp 65001 >nul
title Gemelo Digital - inicio
set "RAIZ=%~dp0"
cd /d "%RAIZ%"

if not exist "backend\.venv\Scripts\python.exe" (
    echo No se encontro el entorno de Python en backend\.venv.
    echo Siga los pasos de instalacion del README antes de usar este archivo.
    pause
    exit /b 1
)
if not exist "frontend\node_modules" (
    echo No se encontraron las dependencias de la interfaz en frontend\node_modules.
    echo Ejecute "npm ci" en la carpeta frontend antes de usar este archivo.
    pause
    exit /b 1
)
if not exist "data\runtime\logs" mkdir "data\runtime\logs"

curl -s -o nul http://localhost:8000/docs
if errorlevel 1 (
    echo Encendiendo el servidor...
    powershell -NoProfile -Command "Start-Process cmd.exe -ArgumentList '/c .venv\Scripts\python.exe -m uvicorn app.main:app --port 8000 >..\data\runtime\logs\servidor.log 2>&1' -WorkingDirectory '%RAIZ%backend' -WindowStyle Hidden"
) else (
    echo El servidor ya estaba encendido.
)

curl -s -o nul http://localhost:5173/
if errorlevel 1 (
    echo Encendiendo la interfaz...
    powershell -NoProfile -Command "Start-Process cmd.exe -ArgumentList '/c npm run dev >..\data\runtime\logs\interfaz.log 2>&1' -WorkingDirectory '%RAIZ%frontend' -WindowStyle Hidden"
) else (
    echo La interfaz ya estaba encendida.
)

echo Esperando a que la app este lista...
set /a INTENTOS=0
:esperar
set /a INTENTOS+=1
curl -s -o nul http://localhost:8000/docs
if errorlevel 1 goto reintentar
curl -s -o nul http://localhost:5173/
if errorlevel 1 goto reintentar
goto abrir

:reintentar
if %INTENTOS% geq 60 (
    echo La app no respondio en 2 minutos.
    echo Revise los mensajes en data\runtime\logs\servidor.log e interfaz.log.
    pause
    exit /b 1
)
ping -n 3 127.0.0.1 >nul
goto esperar

:abrir
echo Abriendo http://localhost:5173/ ...
start "" http://localhost:5173/
echo.
echo Listo. Para apagar la app, doble clic en "apagar-app.bat".
ping -n 4 127.0.0.1 >nul
exit /b 0
