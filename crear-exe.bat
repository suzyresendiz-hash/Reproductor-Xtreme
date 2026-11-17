@echo off
cd /d "%~dp0"
echo Carpeta de trabajo: %cd%
if not exist package.json (
  echo No encuentro package.json. Descomprime TODO el zip y ejecuta este archivo desde la carpeta reproductor-xp.
  goto fin
)
where node >nul 2>nul
if errorlevel 1 (
  echo Falta Node.js. Instalalo desde https://nodejs.org ^(version LTS^) y vuelve a intentarlo.
  goto fin
)
if exist dist rmdir /s /q dist
echo Instalando dependencias (requiere internet, solo tarda la primera vez)...
call npm install
if errorlevel 1 goto error
echo Creando el .exe...
call npm run dist
if errorlevel 1 goto error
echo.
echo Listo. Tu programa esta en la carpeta "dist" como ReproductorXP.exe
goto fin
:error
echo.
echo Hubo un error. Copia el mensaje de arriba y mandalo.
:fin
pause
