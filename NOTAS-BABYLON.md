# Migración de Claudengine a Babylon.js (en curso)

## Hecho
- Babylon.js 8.56.2 en `src/renderer/vendor/babylon/babylon.js`; se carga sólo si se usa.
- `js/babylon/puente.js`: Babylon dibuja la escena de Three cuadro a cuadro.
  - Cámara idéntica (vista y proyección congeladas desde Three); `_globalPosition` para el PBR.
  - Geometrías compartidas, MultiMaterial por grupos, thin instances (InstancedMesh), colores por vértice.
  - Materiales: Standard/Physical → PBR, Basic → PBR unlit, Points → shader propio, Sprite → shader propio,
    ShaderMaterial de Three traducido (prefijo con modelMatrix/viewMatrix/instanceMatrix…, sin #include).
  - Texturas: imagen de archivo → B.Texture(src); lienzo → HtmlElementTexture.update(); DataTexture → RawTexture.
  - Luces (×1/π), sombras del sol (ShadowGenerator PCF), niebla, reflejo del cielo con ReflectionProbe.
  - Efectos: limpiar NaN/inf (antes del brillo), DefaultRenderingPipeline (bloom, ACES, FXAA/MSAA), lente propia, SSAO2.
- `scenes.js`: ESCENAS_BABYLON = ['tubo']; `Scenes.setMotor('babylon'|'three')`, ajuste `motor3d`.
  Por ahora el motor por defecto es Three; Babylon se activa con setting('motor3d','babylon').

## Resuelto en 9.2 (Tubo GP ya corre en Babylon por defecto)
- Cuadro café: las InstancedMesh compartían B.Geometry con mallas normales (el búfer de instancias vive en la geometría). Ahora cada malla con instancias tiene su copia.
- Naves invisibles: doNotSyncBoundingInfo dejaba los límites en el origen → Babylon las descartaba.
- Cielo invisible / caras al revés: Babylon trata las caras como horario; se pone overrideMaterialSideOrientation = antihorario (como Three).
- Piso oscuro: twoSidedLighting para materiales DoubleSide.
- Texturas: imágenes y ImageBitmap (glTF) se suben directo (sin pedirlas por URL); lienzos con DynamicTexture (HtmlElementTexture no admite repetición).
- alphaMap usa getAlphaFromRGB; normal maps de glTF con invertNormalMapY.
- Sincronización: huellas de material (estructura vs valores), matrices sólo si cambian.

## Pendiente
- Pasar las demás escenas (Cocina, Paseo, Casino, Rally…): agregarlas a ESCENAS_BABYLON y revisar (SkinnedMesh aún no se traduce).
- Efectos nuevos de Babylon: SSR, sombras en cascada, rayos volumétricos, desenfoque de movimiento.
- Medir rendimiento en una PC real (aquí todo es por software).
