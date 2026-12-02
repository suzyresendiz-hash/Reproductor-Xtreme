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
if exist dist rmdir /s /q dist
echo Instalando dependencias (requiere internet)...
call npm install
if errorlevel 1 goto error
echo Creando el programa...
call npm run dist
if errorlevel 1 goto error
echo.
echo Listo. El instalador esta en la carpeta dist (ReproductorXtreme-Setup-...exe)
goto fin
:error
echo.
echo Hubo un error. Copia el mensaje de arriba y mandalo.
:fin
pause
