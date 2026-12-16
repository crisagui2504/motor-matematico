@echo off
rem ============================================================
rem  Motor Matematico Universal - lanzador de un clic
rem  Levanta el servidor (que tambien sirve la pagina web) y
rem  abre el navegador. Cierra la ventana minimizada del
rem  servidor cuando quieras apagarlo.
rem ============================================================
title Motor Matematico Universal
cd /d "%~dp0server"

rem -- primera vez: instalar dependencias del servidor
if not exist node_modules (
    echo Primera ejecucion: instalando dependencias, espera un momento...
    call npm install
    if errorlevel 1 (
        echo.
        echo ERROR: no se pudieron instalar las dependencias. ^(Necesitas Node.js instalado^)
        pause
        exit /b 1
    )
)

rem -- si el servidor ya esta corriendo, solo abrir el navegador
curl -s -o nul http://localhost:3000/api/salud 2>nul
if %errorlevel%==0 goto abrir

echo Iniciando el motor matematico...
start "Motor Matematico - servidor (cierra esta ventana para detenerlo)" /min cmd /c "node src\index.js"

rem -- esperar a que el servidor responda (maximo ~20 segundos)
set /a intentos=0
:esperar
ping -n 2 127.0.0.1 >nul
curl -s -o nul http://localhost:3000/api/salud 2>nul
if %errorlevel%==0 goto abrir
set /a intentos+=1
if %intentos% lss 20 goto esperar

echo.
echo ERROR: el servidor no respondio. Revisa la ventana minimizada del servidor.
pause
exit /b 1

:abrir
start "" http://localhost:3000
exit /b 0
