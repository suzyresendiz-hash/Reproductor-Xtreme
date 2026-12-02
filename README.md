# Reproductor Xtreme

Reproductor de música retro para Windows, con modo DJ automático guiado por "la mosca" (un pequeño cerebro que aprende a mezclar), visualizadores (incluido *Buck la mosca* en el club y en la playa), temas visuales, letras y Spotify.

Idea por **DRPIELZ** · Código hecho por **Claude**.

## Descargar

Ve a [**Releases**](../../releases/latest) y baja `ReproductorXtreme-Setup-X.Y.Z.exe`. Se instala una sola vez (sin permisos de administrador) y después **se actualiza solo**: al abrirlo revisa si hay una versión nueva, la descarga en segundo plano y te pregunta si quieres reiniciar para instalarla.

Tu música, tus ajustes y lo que aprendió la mosca se guardan en `%APPDATA%\ReproductorXP`, así que no se pierden al actualizar.

## Publicar una versión nueva

1. Cambia `"version"` en `package.json` (por ejemplo `9.36.0`).
2. Sube los cambios y una etiqueta con ese número:
   ```
   git commit -am "Versión 9.36.0"
   git tag v9.36.0
   git push && git push --tags
   ```
3. GitHub arma el instalador en Windows y lo publica en Releases (pestaña **Actions** para ver el avance). Los reproductores instalados lo detectan solos.

## Compilar en tu computadora

Necesitas [Node.js](https://nodejs.org) (LTS). Ejecuta `crear-exe.bat`, o:

```
npm install
npm run dist
```

El instalador queda en la carpeta `dist`.
