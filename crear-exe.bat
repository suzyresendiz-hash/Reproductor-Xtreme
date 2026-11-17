@echo off
cd /d "%~dp0"
if not exist package.json (
  echo No encuentro package.json. Descomprime TODO y ejecuta este archivo desde la carpeta del codigo.
  goto fin
)
where node >nul 2>nul
if errorlevel 1 (
  echo Falta Node.js. Instalalo desde https://nodejs.org ^(version LTS^) y vuelve a intentarlo.
  goto fin
)
where git >nul 2>nul
if errorlevel 1 (
  echo Falta Git ^(se usa para bajar el Electron con soporte para Spotify^). Instalalo desde https://git-scm.com
  goto fin
)
if exist dist rmdir /s /q dist
echo Instalando dependencias (requiere internet)...
call npm install
if errorlevel 1 goto error
echo Creando el programa...
call npm run dist
if errorlevel 1 goto error
echo.
echo Listo. El programa esta en dist\win-unpacked\ReproductorXP.exe
echo Para Spotify dentro del programa, abre "Activar Spotify.bat" de esa carpeta.
goto fin
:error
echo.
echo Hubo un error. Copia el mensaje de arriba y mandalo.
:fin
pause
