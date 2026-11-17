@echo off
setlocal
cd /d "%~dp0"
title Activar Spotify en Reproductor XP
echo ================================================================
echo    Activar Spotify dentro de Reproductor XP  (solo una vez)
echo ================================================================
echo.
echo Spotify solo deja sonar su musica dentro de programas que tengan
echo una "firma de reproduccion protegida" (Widevine). La empresa
echo castLabs la da gratis. Este asistente:
echo    1) revisa que tengas Python (si no, intenta instalarlo)
echo    2) instala el firmador de castLabs
echo    3) te crea una cuenta gratis en castLabs (o usa la tuya)
echo    4) firma ReproductorXP.exe
echo.
if not exist "ReproductorXP.exe" (
  echo No encuentro ReproductorXP.exe en esta carpeta.
  echo Este archivo debe estar junto a ReproductorXP.exe.
  goto fin
)

set "PY="
where py >nul 2>nul && set "PY=py -3"
if not defined PY (
  python -c "print(1)" >nul 2>nul && set "PY=python"
)
if not defined PY (
  echo No encontre Python. Intentando instalarlo con winget...
  winget install -e --id Python.Python.3.12 --scope user --accept-source-agreements --accept-package-agreements
  echo.
  echo Si se instalo bien: cierra esta ventana y vuelve a abrir "Activar Spotify.bat".
  echo Si no: descargalo de https://www.python.org/downloads/
  echo        y al instalar marca la casilla "Add python.exe to PATH".
  goto fin
)

echo Instalando el firmador de castLabs (castlabs-evs)...
%PY% -m pip install --user --upgrade --disable-pip-version-check castlabs-evs
if errorlevel 1 goto error

echo.
echo ----------------------------------------------------------------
echo  Ya tienes cuenta de castLabs EVS? Si es tu primera vez: N
echo ----------------------------------------------------------------
choice /c SN /n /m "[S] Si, ya tengo cuenta    [N] No, crear una nueva : "
if errorlevel 2 goto nueva

:entrar
echo.
echo Escribe tu nombre de cuenta (Account Name) y tu contrasena (Password).
echo La contrasena no se ve mientras la escribes; es normal.
%PY% -m castlabs_evs.account reauth
if errorlevel 1 goto error
goto firmar

:nueva
echo.
echo Te va a preguntar en ingles. Que poner en cada cosa:
echo    E-mail Address .... tu correo (ahi te llegara un codigo)
echo    First Name ........ tu nombre
echo    Last Name ......... tu apellido
echo    Organization ...... puedes poner "Personal"
echo    Account Name ...... un nombre de usuario sin espacios (anotalo)
echo    Password .......... minimo 8 caracteres; no se ve al escribir (anotala)
echo    Verify Password ... la misma contrasena otra vez
echo    Confirmation Code . el codigo que te llego al correo
echo.
%PY% -m castlabs_evs.account signup
if errorlevel 1 goto error

:firmar
echo.
echo Firmando ReproductorXP.exe (se sube a castLabs; puede tardar un minuto)...
if exist "electron.exe.sig" del /q "electron.exe.sig"
%PY% -m castlabs_evs.vmp sign-pkg "%~dp0."
if errorlevel 1 goto error
echo.
echo ================================================================
echo   Listo. Cierra Reproductor XP y vuelve a abrirlo
echo   (o pulsa "Reiniciar" en la pestana Spotify).
echo ================================================================
goto fin

:error
echo.
echo Algo fallo. Copia todo lo de arriba y mandalo para revisarlo.
:fin
echo.
pause
