import { crearPasajeros } from './ruta-pasajeros.js';
import { crearPista, cercano } from './fuji-pista.js';
import { PhysicsEnginebyClaude } from './fisica-claude.js';
import { crearMundoFuji } from './fuji-mundo.js';
/* =============================================================================
   Ruta Xtreme · primer visualizador hecho directamente en Babylon.js (Claudengine 3.0)
   Estilo anime (cel shading): luz en dos o tres tonos, contornos negros y texturas
   pintadas a mano (las de DRPIELZ). Un auto recorre una carretera recta e infinita:
   asfalto con sus marcas, guardarrieles, muros, mallas, señales japonesas, árboles,
   postes de luz y, al fondo, Tokio con su torre. Ciclo de día y noche, clima (despejado,
   nublado, lluvia, niebla, nieve), reflejos suaves en el asfalto y luces del auto.
   La música marca la velocidad, los golpes de cámara y los destellos.
   El mundo se mueve hacia el auto (el auto se queda en el origen): así los números
   nunca crecen y nada tiembla aunque la canción dure horas.
============================================================================= */
const TX = n => 'texturas/carretera/' + n + '.webp';
const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), suave = k => k * k * (3 - 2 * k);
const rnd = (a, b) => a + Math.random() * (b - a), elegir = a => a[Math.floor(Math.random() * a.length)];

/* ---------- horas del día: colores del cielo, del sol y del ambiente ---------- */
const HORAS = [
  // hora, cielo arriba, horizonte, sol (color, fuerza), ambiente (cielo, suelo, fuerza), niebla, faroles
  [0, '#0a1030', '#1b2a5a', '#6f84c8', .18, '#3a4c8c', '#10162c', .38, '#141d3e', 1],
  [5, '#1c2458', '#d98a7a', '#ff9a6a', .45, '#6a6aa8', '#2a2438', .45, '#7a6a8a', 1],
  [6.5, '#3c78d8', '#ffc08a', '#ffc58a', .95, '#9ab8e8', '#4a4a3a', .6, '#c8b8b0', 0],
  [9, '#2f6fe0', '#a8d4ff', '#fff3dc', 1.25, '#bcd8ff', '#5a6a40', .72, '#b8d4f0', 0],
  [15, '#2b66d8', '#9ccaff', '#fff0d0', 1.2, '#b8d4ff', '#5a6a40', .7, '#b0ccec', 0],
  [18, '#3a54b8', '#ff9a5a', '#ff8a4a', .85, '#a890c0', '#4a3a3a', .55, '#d89a80', 1],
  [19.5, '#1a2060', '#7a4a8a', '#a070c0', .35, '#5a5a9a', '#1a1a2a', .42, '#4a3a6a', 1],
  [24, '#0a1030', '#1b2a5a', '#6f84c8', .18, '#3a4c8c', '#10162c', .38, '#141d3e', 1]
];
const TINTE_CIELO = {"dia-claro":{"hor":[0.391,0.69,0.969],"cen":[0.09,0.344,0.84],"lum":0.469},"dia-nubes2":{"hor":[0.164,0.435,0.849],"cen":[0.012,0.181,0.546],"lum":0.262},"atardecer2":{"hor":[0.784,0.454,0.427],"cen":[0.193,0.149,0.555],"lum":0.373},"atardecer-rojo":{"hor":[0.922,0.434,0.265],"cen":[0.334,0.119,0.426],"lum":0.366},"noche-luna2":{"hor":[0.028,0.186,0.504],"cen":[0.024,0.082,0.257],"lum":0.129},"noche-estrellada":{"hor":[0.05,0.162,0.484],"cen":[0.019,0.039,0.143],"lum":0.1},"aurora2":{"hor":[0.041,0.378,0.618],"cen":[0.039,0.215,0.452],"lum":0.316},"cielo-estelar":{"hor":[0.086,0.373,0.807],"cen":[0.013,0.084,0.352],"lum":0.2},"cinematico":{"hor":[0.635,0.636,0.739],"cen":[0.238,0.359,0.631],"lum":0.516},"tormenta2":{"hor":[0.159,0.23,0.459],"cen":[0.132,0.165,0.326],"lum":0.204},"lluvia":{"hor":[0.241,0.332,0.526],"cen":[0.191,0.255,0.408],"lum":0.276},"nieve":{"hor":[0.33,0.455,0.696],"cen":[0.29,0.401,0.628],"lum":0.403},"sakura2":{"hor":[0.624,0.683,0.938],"cen":[0.391,0.459,0.87],"lum":0.553},"fuji-ocaso":{"hor":[0.608,0.339,0.543],"cen":[0.306,0.162,0.494],"lum":0.367}};
const CLIMAS = {
  despejado: { nubes: .25, niebla: .0016, lluvia: 0, nieve: 0, gris: 0, moja: 0 },
  nublado: { nubes: .85, niebla: .0028, lluvia: 0, nieve: 0, gris: .45, moja: 0 },
  lluvia: { nubes: 1, niebla: .0042, lluvia: 1, nieve: 0, gris: .62, moja: 1 },
  niebla: { nubes: .7, niebla: .018, lluvia: 0, nieve: 0, gris: .5, moja: .25 },
  nieve: { nubes: .9, niebla: .006, lluvia: 0, nieve: 1, gris: .35, moja: .15 }
};
export const CLIMAS_RUTA = Object.keys(CLIMAS);
const TOMAS = ['persecucion', 'lateral', 'frente', 'rueda', 'aerea', 'paso', 'capo', 'giro', 'interior', 'cabina', 'yayo', 'basas', 'ambos', 'porro', 'trasera', 'ventanilla'];
const ADENTRO = ['interior', 'cabina', 'yayo', 'basas', 'ambos', 'porro', 'trasera', 'ventanilla'], AFUERA = ['persecucion', 'lateral', 'frente', 'rueda', 'aerea', 'paso', 'capo', 'giro'];
// Fuji Drift: cámaras de touge (la de la curva espera al auto en el vértice, como en Initial D)
export const TOMAS_FUJI = ['duelo', 'rivalCapo', 'persecucion', 'baja', 'curva', 'dron', 'contra', 'lateral', 'humo', 'helicoptero', 'rueda', 'capo', 'cabina', 'yayo', 'basas', 'ambos', 'trasera'];
const ADENTRO_F = ['cabina', 'yayo', 'basas', 'ambos', 'trasera'], AFUERA_F = ['duelo', 'duelo', 'rivalCapo', 'persecucion', 'baja', 'curva', 'curva', 'dron', 'contra', 'lateral', 'humo', 'helicoptero', 'rueda', 'capo'];
export const TOMAS_RUTA = TOMAS;

/* ---------- cel shading: la luz de cada objeto en bandas (sombra, medio tono, luz) ---------- */
let Toon = null, Comic = null, toonFuerte = false;   // Fuji Drift: sombreado de cel más marcado
function prepararToon(B) {
  if (Toon) return;
  Toon = class extends B.MaterialPluginBase {
    constructor(material) { super(material, 'Toon', 200, { TOON: false, TOONF: false }); this._enable(true); }
    prepareDefines(defines) { defines.TOON = true; defines.TOONF = toonFuerte; }
    getClassName() { return 'Toon'; }
    getUniforms() { return { ubo: [{ name: 'toonI', size: 1, type: 'float' }], fragment: 'uniform float toonI;' }; }
    bindForSubMesh(ubo) { ubo.updateFloat('toonI', Toon.I); }
    getCustomCode(tipo) {
      if (tipo !== 'fragment') return null;
      return {
        CUSTOM_FRAGMENT_DEFINITIONS: `float toonSh = 1.;
        float toonSombra(float s){
          float ss = smoothstep(.2, .8, s);
          #ifdef TOONF
            float l1 = fract((gl_FragCoord.x - gl_FragCoord.y) / 5.), r = smoothstep(.36, .46, l1) * (1. - smoothstep(.74, .84, l1));
            return mix(.3, 1., ss) * (1. - (1. - ss) * r * .3);
          #else
            return mix(.45, 1., ss);
          #endif
        }
        vec3 toonR(vec3 c){ float m = max(max(c.r, c.g), c.b); if (m < 1e-5) return c; float k = m / max(toonI, .05);
          float q = smoothstep(.05, .09, k) * .45 + smoothstep(.38, .44, k) * .55 + smoothstep(1.05, 1.15, k) * .12;
          float raya = step(.55, fract((gl_FragCoord.x + gl_FragCoord.y) / 7.)) * (1. - smoothstep(.36, .42, k)) * smoothstep(.0, .06, k);
          #ifdef TOONF
            float sh = 1. - smoothstep(.33, .37, k), hondo = 1. - smoothstep(.05, .12, k);
            float l1 = fract((gl_FragCoord.x + gl_FragCoord.y) / 5.), l2 = fract((gl_FragCoord.x - gl_FragCoord.y) / 5.);
            float r1 = smoothstep(.36, .46, l1) * (1. - smoothstep(.74, .84, l1)), r2 = smoothstep(.36, .46, l2) * (1. - smoothstep(.74, .84, l2));
            float rayas = max(r1 * sh, r2 * hondo);
            q = (.8 + smoothstep(.34, .37, k) * .2 + smoothstep(1.1, 1.14, k) * .14) * (1. - rayas * .6);
            vec3 tono = mix(vec3(1.), vec3(.5, .58, .95), rayas);
            return c / m * q * tono * max(toonI, .05);
          #else
            q *= 1. - raya * .18;
            return c / m * q * max(toonI, .05);
          #endif
        }`,
        '!diffuseBase\\+=info\\.diffuse\\*shadow;': 'toonSh=min(toonSh,shadow);diffuseBase+=toonR(info.diffuse)*toonSombra(shadow);',
        CUSTOM_FRAGMENT_BEFORE_FRAGCOLOR: (this._material.getClassName() === 'PBRMaterial' ? 'finalColor' : 'color') + '.rgb *= mix(.5, 1., smoothstep(.15, .85, toonSh));',
        '!specularBase\\+=info\\.specular\\*shadow;': '/* sin brillos: puro cel shading */'
      };
    }
  };
  Toon.I = 1;
  // trazo de cómic sólo para los autos: contorno entintado en las orillas y rayado a mano en las sombras
  Comic = class extends B.MaterialPluginBase {
    constructor(material) { super(material, 'Comic', 210, { COMIC: false, COMICF: false }); this._enable(true); }
    prepareDefines(defines) { defines.COMIC = true; defines.COMICF = toonFuerte; }
    getClassName() { return 'Comic'; }
    getCustomCode(tipo) {
      if (tipo !== 'fragment') return null;
      return {
        CUSTOM_FRAGMENT_BEFORE_FRAGCOLOR: `{
          vec3 tinta = vec3(.03, .03, .08);
          float l = dot(finalColor.rgb, vec3(.3, .59, .11));
          vec3 nW = normalize(normalW);
          float ndv = abs(dot(nW, normalize(vEyePosition.xyz - vPositionW)));
          float orilla = (1. - smoothstep(.06, .14, ndv)) * .85;
          float marca = 0.;
          #ifdef MAINUV1
            vec2 u = vMainUV1 * 95.;
            float w = sin(u.y * .37 + u.x * .11) * .35 + sin(u.x * .9) * .08;
            float s1 = fract((u.x + u.y) * .5 + w), s2 = fract((u.x - u.y) * .5 - w * .8);
            float m1 = smoothstep(.0, .06, s1) * (1. - smoothstep(.2 + .1 * sin(u.y * .7), .3, s1));
            float m2 = smoothstep(.0, .06, s2) * (1. - smoothstep(.16, .26, s2));
            marca = max(m1 * (1. - smoothstep(.26, .42, l)), m2 * (1. - smoothstep(.07, .13, l)));
          #endif
          #ifdef COMICF
            marca = 0.; orilla *= .55;
          #endif
          float k = clamp(orilla + marca * .55, 0., .92);
          finalColor.rgb = mix(finalColor.rgb, tinta, k);
          float borde = smoothstep(.1, .16, ndv) * (1. - smoothstep(.22, .32, ndv)) * smoothstep(.25, .6, nW.y);
          finalColor.rgb += vec3(.95, .97, 1.) * borde * .38 * (1. - k);
          #ifdef COMICF
            finalColor.rgb *= mix(.42, 1., smoothstep(-.7, .35, nW.y));
            vec3 Vd = normalize(vEyePosition.xyz - vPositionW), Ld = normalize(vec3(.25, .9, .3));
            float sp = pow(max(dot(nW, normalize(Ld + Vd)), 0.), 40.);
            finalColor.rgb += vec3(1.) * smoothstep(.3, .55, sp) * .4 + vec3(.32, .42, .6) * smoothstep(.5, 1., nW.y) * .12;
          #endif
        }`
      };
    }
  };
}

let loaders = null;
function cargarLoaders() {
  if (window.BABYLON && BABYLON.SceneLoader && BABYLON.SceneLoader.IsPluginForExtensionAvailable && BABYLON.SceneLoader.IsPluginForExtensionAvailable('.glb')) return Promise.resolve();
  if (!loaders) loaders = new Promise((ok, mal) => { const s = document.createElement('script'); s.src = 'vendor/babylon/babylonjs.loaders.min.js'; s.onload = ok; s.onerror = mal; document.head.appendChild(s); });
  return loaders;
}
export function crearCarretera({ Q, letra = () => null, modo = 'ruta' }) {
  const DRIFT = modo === 'drift';   // Fuji Drift: la montaña y PhysicsEnginebyClaude en lugar de la recta infinita
  toonFuerte = DRIFT;
  const B = window.BABYLON;
  prepararToon(B);
  const canvas = document.createElement('canvas'); canvas.width = 960; canvas.height = 540;
  const engine = new B.Engine(canvas, !!Q.bloom, { preserveDrawingBuffer: true, stencil: true, powerPreference: 'high-performance' }, false);
  const scene = new B.Scene(engine);
  scene.skipPointerMovePicking = true; scene.autoClear = true; scene.ambientColor = new B.Color3(0, 0, 0);
  scene.fogMode = B.Scene.FOGMODE_EXP2;
  const C = h => B.Color3.FromHexString(h);
  const toon = m => { if (!m._toon) { m._toon = true; new Toon(m); } return m; };   // una sola vez por material (varias mallas lo comparten)

  /* ---------- cámara y luces ---------- */
  const cam = new B.FreeCamera('cam', new B.Vector3(0, 2.2, -7), scene); cam.minZ = .1; cam.maxZ = 2000; cam.fov = .9; cam.inputs.clear();
  const sol = new B.DirectionalLight('sol', new B.Vector3(-.4, -1, .3), scene);
  const amb = new B.HemisphericLight('amb', new B.Vector3(0, 1, 0), scene);
  const faros = new B.SpotLight('faros', new B.Vector3(0, .7, 2.1), new B.Vector3(0, -.12, 1), 1.1, 6, scene); faros.range = 60;
  if (modo === 'drift') faros.range = 80;
  let sombras = null;
  if (Q.sombras) {
    sombras = new B.ShadowGenerator(Math.min(2048, Q.sombras), sol);
    sombras.usePercentageCloserFiltering = true; sombras.filteringQuality = B.ShadowGenerator.QUALITY_MEDIUM;
    sombras.bias = .0015; sombras.normalBias = .02; sombras.transparencyShadow = false;
    sol.autoUpdateExtends = false; sol.shadowMinZ = 1; sol.shadowMaxZ = 120;
    sol.orthoLeft = -26; sol.orthoRight = 26; sol.orthoTop = 26; sol.orthoBottom = -26;
  }
  const proyectaSombra = m => { if (sombras) sombras.addShadowCaster(m, false); };

  /* ---------- texturas ---------- */
  const texs = {};
  const tx = (n, alfa = false, rep = false) => {
    if (texs[n]) return texs[n];
    const t = new B.Texture(TX(n), scene, false, true, B.Texture.TRILINEAR_SAMPLINGMODE);
    t.hasAlpha = alfa; t.anisotropicFilteringLevel = 8;
    if (rep) { t.wrapU = t.wrapV = B.Texture.WRAP_ADDRESSMODE; } else { t.wrapU = t.wrapV = B.Texture.CLAMP_ADDRESSMODE; }
    return texs[n] = t;
  };
  // material de "recorte" (árboles, señales, muros con orilla irregular): textura con transparencia, luz toon
  const matRecorte = (n, extra = {}) => {
    const m = toon(new B.StandardMaterial('m-' + n, scene));
    m.diffuseTexture = tx(n, true, !!extra.rep); m.useAlphaFromDiffuseTexture = true;
    m.transparencyMode = B.Material.MATERIAL_ALPHATEST; m.alphaCutOff = .45;
    m.specularColor = new B.Color3(0, 0, 0); m.backFaceCulling = false; m.twoSidedLighting = true;
    const e = extra.brillo ?? .16; m.emissiveColor = new B.Color3(e, e, e); m.emissiveTexture = null;
    return m;
  };
  // luces pintadas (faros, destellos, charcos de luz): se suman a la imagen
  const matLuz = (n, color = '#ffffff') => {
    const m = new B.StandardMaterial('l-' + n, scene);
    m.emissiveTexture = tx('l-' + n).clone(); { const c = C(color); m.emissiveTexture.level = Math.max(c.r, c.g, c.b) * 1.3; } m.emissiveColor = new B.Color3(0, 0, 0); m.disableLighting = true; m.diffuseColor = new B.Color3(0, 0, 0); m.specularColor = new B.Color3(0, 0, 0);
    m.alphaMode = B.Engine.ALPHA_ADD; m.alpha = .999; m.backFaceCulling = false; m.disableDepthWrite = true; m.fogEnabled = false;
    return m;
  };

  /* ---------- cielo: degradado, sol, estrellas y nubes de anime ---------- */
  B.Effect.ShadersStore.rutaCieloVertexShader = `precision highp float; attribute vec3 position; uniform mat4 worldViewProjection; varying vec3 vP;
    void main(){ vP = position; gl_Position = worldViewProjection * vec4(position, 1.); gl_Position.z = gl_Position.w * .9999; }`;
  // cielo: las 12 pinturas de cielo de DRPIELZ envuelven el horizonte (en espejo, sin costura);
  // arriba se funde con el color de su orilla superior. Se cruzan suavemente al cambiar la hora o el clima.
  B.Effect.ShadersStore.rutaCieloFragmentShader = `precision highp float; varying vec3 vP; uniform sampler2D cieloA, cieloB; uniform float mezcla, nieblaK, alto, rayo; uniform vec3 nieblaCol;
    vec3 pinta(sampler2D t, vec3 d){
      float u = atan(d.z, d.x) / 3.14159265 + .5 + .3;             // 0..1 media vuelta (la textura va en espejo)
      float e = asin(clamp(d.y, -1., 1.)) / 1.5708;
      float v = clamp(e / alto, 0., 1.);
      vec3 c = texture2D(t, vec2(u * 2., .012 + v * .975)).rgb;   // v=0 abajo (horizonte), v=1 arriba
      vec3 cenit = texture2D(t, vec2(u * 2., .988)).rgb;
      vec3 suelo = texture2D(t, vec2(u * 2., .015)).rgb;
      c = mix(c, cenit, smoothstep(.8, 1.4, e / alto));
      return mix(c, suelo * .85, smoothstep(0., -.08, e));
    }
    void main(){
      vec3 d = normalize(vP);
      vec3 c = mix(pinta(cieloA, d), pinta(cieloB, d), mezcla);
      c += rayo * vec3(.8, .85, 1.);
      c = mix(c, nieblaCol, nieblaK * (1. - smoothstep(-.05, .45, d.y) * .55));
      gl_FragColor = vec4(c, 1.);
    }`;
  const cielo = B.MeshBuilder.CreateSphere('cielo', { diameter: 1500, segments: 24, sideOrientation: B.Mesh.BACKSIDE }, scene);
  const cieloMat = new B.ShaderMaterial('cieloMat', scene, { vertex: 'rutaCielo', fragment: 'rutaCielo' }, { attributes: ['position'], uniforms: ['worldViewProjection', 'mezcla', 'nieblaK', 'nieblaCol', 'alto', 'rayo'], samplers: ['cieloA', 'cieloB'] });
  cieloMat.backFaceCulling = false; cieloMat.disableDepthWrite = true; cielo.material = cieloMat; cielo.infiniteDistance = true; cielo.isPickable = false;
  const CIELOS = ['dia-sol', 'dia-nubes', 'dia-claro', 'sakura', 'dorado', 'atardecer', 'anochecer', 'noche-luna', 'noche-via-lactea', 'aurora', 'nublado', 'tormenta'];
  // los cielos nuevos (cielo2-*): cada uno trae su color de horizonte y de cenit, que tiñen la luz de la escena
  const CIELOS2 = DRIFT ? Object.keys(TINTE_CIELO) : [];
  const texCielo = {}; for (const n of CIELOS2) { const t = tx('cielo2-' + n); t.wrapU = B.Texture.MIRROR_ADDRESSMODE; t.wrapV = B.Texture.CLAMP_ADDRESSMODE; texCielo[n] = t; }
  for (const n of CIELOS) { if (texCielo[n]) continue; const t = tx('cielo-' + n); t.wrapU = B.Texture.MIRROR_ADDRESSMODE; t.wrapV = B.Texture.CLAMP_ADDRESSMODE; texCielo[n] = t; }
  let cieloA = DRIFT ? 'dia-claro' : 'dia-sol', cieloB = DRIFT ? 'dia-claro' : 'dia-sol', cieloK = 1, rayo = 0, cieloHor = null;
  const variante = DRIFT ? { dia: elegir(['dia-claro', 'dia-nubes2', 'sakura2', 'cinematico', 'dia-claro']), tarde: elegir(['atardecer2', 'atardecer-rojo', 'fuji-ocaso']), noche: elegir(['noche-luna2', 'noche-estrellada', 'cielo-estelar', 'aurora2', 'noche-luna2']) }
    : { dia: elegir(['dia-sol', 'dia-nubes', 'dia-claro', 'sakura']), noche: elegir(['noche-luna', 'noche-via-lactea', 'aurora']) };
  const cieloPara = (h, cl) => {
    if (DRIFT) {
      const dia = h > 6.5 && h < 18.8;
      if (cl === 'lluvia') return dia ? 'lluvia' : 'tormenta2';
      if (cl === 'nieve') return dia ? 'nieve' : 'noche-luna2';
      if (cl === 'nublado' || cl === 'niebla') return dia ? 'lluvia' : 'noche-luna2';
      if (h >= 20 || h < 5) return variante.noche;
      if (h < 6.3) return 'anochecer'; if (h < 8) return 'cinematico';
      if (h < 17) return variante.dia; if (h < 19) return variante.tarde; return 'anochecer';
    }
    if (cl === 'lluvia') return 'tormenta';
    if (cl === 'nublado' || cl === 'niebla' || cl === 'nieve') return h > 6 && h < 19 ? 'nublado' : 'noche-luna';
    if (h >= 20 || h < 5) return variante.noche;
    if (h < 6.3) return 'anochecer'; if (h < 8) return 'dorado';
    if (h < 17) return variante.dia; if (h < 19) return 'atardecer'; return 'anochecer';
  };

  // horizonte: la ciudad de DRPIELZ (torre de Tokio, rueda de la fortuna, el Fuji) en un anillo alrededor de todo
  const anillo = B.MeshBuilder.CreateCylinder('anillo', { diameter: 1300, height: 160, tessellation: 64, cap: B.Mesh.NO_CAP, sideOrientation: B.Mesh.BACKSIDE }, scene);
  const anilloMat = new B.StandardMaterial('anilloMat', scene); anilloMat.diffuseTexture = tx('skyline', true, true); anilloMat.diffuseTexture.wrapU = B.Texture.MIRROR_ADDRESSMODE; anilloMat.diffuseTexture.uScale = 4;
  anilloMat.useAlphaFromDiffuseTexture = true; anilloMat.transparencyMode = B.Material.MATERIAL_ALPHATEST; anilloMat.alphaCutOff = .5;
  anilloMat.emissiveColor = new B.Color3(1, 1, 1); anilloMat.disableLighting = true; anilloMat.fogEnabled = false; anilloMat.backFaceCulling = false;
  anillo.material = anilloMat; anillo.position.y = 60; anillo.isPickable = false; anillo.infiniteDistance = true;
  // un templo con su torii que aparece de vez en cuando a lo lejos
  const templo = B.MeshBuilder.CreatePlane('templo', { width: 60, height: 34 }, scene);
  { const m = new B.StandardMaterial('temploMat', scene); m.diffuseTexture = tx('templo', true); m.useAlphaFromDiffuseTexture = true; m.transparencyMode = B.Material.MATERIAL_ALPHATEST; m.alphaCutOff = .4; m.emissiveColor = new B.Color3(1, 1, 1); m.disableLighting = true; m.backFaceCulling = false; templo.material = m; }
  /* ---------- carretera (una sola tira larga: la textura corre) ---------- */
  const LARGO = 620, ATRAS = 170, ANCHO = 8;   // también se ve lejos hacia atrás (cámara de frente)
  const camino = B.MeshBuilder.CreateGround('camino', { width: ANCHO, height: LARGO, subdivisionsX: 1, subdivisionsY: 40 }, scene);
  camino.position.z = LARGO / 2 - ATRAS;
  const camMat = toon(new B.StandardMaterial('asfalto', scene));
  const texCamino = { blanca: tx('camino-blanca', false, true), amarilla: tx('camino-amarilla', false, true) };
  for (const t of Object.values(texCamino)) { t.vScale = LARGO / ANCHO; }
  camMat.diffuseTexture = texCamino.blanca; camMat.specularColor = new B.Color3(0, 0, 0);
  camino.material = camMat; camino.receiveShadows = true;
  // sin reflejos en el asfalto: Ruta Xtreme es puro cel shading
  const espejo = null;
  const alEspejo = m => { if (espejo) espejo.renderList.push(m); };
  // pasto a los lados (verde de anime con manchas), corre igual que el camino
  const texPasto = new B.DynamicTexture('pasto', { width: 256, height: 256 }, scene, true);
  { const g = texPasto.getContext(); g.fillStyle = '#4f9a3a'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 900; i++) { const v = Math.random(); g.fillStyle = v < .5 ? '#3f8530' : v < .85 ? '#5daa44' : '#6fbc52'; g.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 7, 2 + Math.random() * 3); }
    texPasto.update(); texPasto.wrapU = texPasto.wrapV = B.Texture.WRAP_ADDRESSMODE; }
  const pastoMat = toon(new B.StandardMaterial('pastoMat', scene)); pastoMat.diffuseTexture = texPasto; pastoMat.specularColor = new B.Color3(0, 0, 0);
  const pastos = [-1, 1].map(s => {
    const p = B.MeshBuilder.CreateGround('pasto' + s, { width: 300, height: LARGO }, scene);
    p.position.set(s * (ANCHO / 2 + .9 + 150), -.03, LARGO / 2 - ATRAS); p.material = pastoMat; p.receiveShadows = true; return p;
  });
  texPasto.uScale = 300 / 6; texPasto.vScale = LARGO / 6;
  // acotamiento de concreto entre el asfalto y el pasto
  const orillaMat = toon(new B.StandardMaterial('orilla', scene)); orillaMat.diffuseColor = C('#9a9a98'); orillaMat.specularColor = new B.Color3(0, 0, 0);
  for (const s of [-1, 1]) { const o = B.MeshBuilder.CreateBox('orilla' + s, { width: 1, height: .12, depth: LARGO }, scene); o.position.set(s * (ANCHO / 2 + .5), .04, LARGO / 2 - ATRAS); o.material = orillaMat; o.receiveShadows = true; }

  /* ---------- objetos que se reciclan a lo largo del camino ---------- */
  const mundo = new B.TransformNode('mundo', scene);   // todo lo que "pasa" junto al auto
  const piezas = [];   // { n: nodo, z, largo, al reciclar }
  const reciclar = (nodo, z, renovar) => { nodo.parent = mundo; nodo.position.z = z; piezas.push({ nodo, renovar }); if (renovar) renovar(nodo, true); };
  // tramos de orilla de 6 m: guardarriel, muro de concreto, muro rojo/blanco o malla (cambia cada ~60 m)
  const TRAMO = 6, N_TRAMOS = Math.ceil(LARGO / TRAMO);
  const metal = toon(new B.StandardMaterial('metal', scene)); metal.diffuseColor = C('#b8bcc4'); metal.specularColor = new B.Color3(.6, .6, .6); metal.specularPower = 24;
  // orillas en 3D con las texturas de DRPIELZ: guardarriel (viga ondulada + postes), muro de concreto,
  // barrera roja/blanca (perfil tipo New Jersey) y malla ciclónica sobre base de concreto
  const matTex = (n, uS, vS, alfa = false) => {
    const m = toon(new B.StandardMaterial('mt-' + n + uS, scene)), t = tx(n, alfa, true).clone(); t.uScale = uS; t.vScale = vS; t.wrapU = t.wrapV = B.Texture.WRAP_ADDRESSMODE;
    m.diffuseTexture = t; m.specularColor = new B.Color3(.15, .15, .15); m.specularPower = 30; m.emissiveColor = new B.Color3(.1, .1, .1);
    if (alfa) { m.useAlphaFromDiffuseTexture = true; m.transparencyMode = B.Material.MATERIAL_ALPHATEST; m.alphaCutOff = .4; m.backFaceCulling = false; m.twoSidedLighting = true; }
    return m;
  };
  const unir = (n, partes) => { const m = B.Mesh.MergeMeshes(partes, true, true, undefined, false, true); m.name = n; m.isVisible = false; proyectaSombra(m); m.receiveShadows = true; return m; };
  const L2 = TRAMO / 2;
  const basesOrilla = {
    guardarriel: (() => {
      const perfil = [[0, -.16], [.055, -.1], [.018, -.03], [.018, .03], [.055, .1], [0, .16]].map(([x, y]) => new B.Vector3(x, y, 0));
      const viga = B.MeshBuilder.ExtrudeShape('viga', { shape: perfil, path: [new B.Vector3(0, 0, -L2), new B.Vector3(0, 0, L2)], sideOrientation: B.Mesh.DOUBLESIDE }, scene);
      viga.position.y = .72; viga.material = matTex('viga', 1, TRAMO / 3);
      const postes = [-2, 0, 2].map(z => { const b = B.MeshBuilder.CreateBox('pg', { width: .1, height: .8, depth: .1 }, scene); b.position.set(.1, .4, z); b.material = metal; return b; });
      return unir('guardarriel', [viga, ...postes]);
    })(),
    concreto: (() => {
      const cuerpo = B.MeshBuilder.CreateBox('mc', { width: .3, height: 1.15, depth: TRAMO }, scene); cuerpo.position.y = .575; cuerpo.material = matTex('concreto-lado', TRAMO / 2.2, 1);
      const tapa = B.MeshBuilder.CreateBox('mt', { width: .4, height: .12, depth: TRAMO }, scene); tapa.position.y = 1.2; tapa.material = matTex('concreto-tapa', TRAMO / 2.2, 1);
      return unir('concreto', [cuerpo, tapa]);
    })(),
    rojo: (() => {
      const perfil = [[-.3, 0], [-.27, .1], [-.12, .3], [-.08, .82], [.08, .82], [.12, .3], [.27, .1], [.3, 0]].map(([x, y]) => new B.Vector3(x, y, 0));
      const b = B.MeshBuilder.ExtrudeShape('jersey', { shape: perfil, closeShape: true, path: [new B.Vector3(0, 0, -L2), new B.Vector3(0, 0, L2)], cap: B.Mesh.CAP_ALL }, scene);
      b.material = matTex('muro-rojoblanco', 1, TRAMO / 2);
      return unir('rojo', [b]);
    })(),
    malla: (() => {
      const base = B.MeshBuilder.CreateBox('mb', { width: .22, height: .35, depth: TRAMO }, scene); base.position.y = .175; base.material = matTex('concreto-lado', TRAMO / 2.2, .4);
      const red = B.MeshBuilder.CreatePlane('mr', { width: TRAMO, height: 1.9 }, scene); red.rotation.y = Math.PI / 2; red.position.y = 1.3; red.material = matTex('malla-rombos', TRAMO / .55, 1.9 / .55, true);
      const postes = [-L2 + .05, 0].map(z => { const c = B.MeshBuilder.CreateCylinder('mp', { diameter: .07, height: 2.3, tessellation: 8 }, scene); c.position.set(0, 1.3, z); c.material = metal; return c; });
      const barra = B.MeshBuilder.CreateCylinder('mbar', { diameter: .05, height: TRAMO, tessellation: 8 }, scene); barra.rotation.x = Math.PI / 2; barra.position.y = 2.25; barra.material = metal;
      return unir('malla', [base, red, ...postes, barra]);
    })()
  };
  const tiposOrilla = { guardarriel: { y: 0 }, concreto: { y: 0 }, rojo: { y: 0 }, malla: { y: 0 } };
  const estiloLado = { '-1': 'guardarriel', '1': 'guardarriel' }, cambioLado = { '-1': 0, '1': 0 };
  for (const s of [-1, 1]) for (let i = 0; i < N_TRAMOS; i++) {
    const nodo = new B.TransformNode('tramo', scene); nodo.position.x = s * (ANCHO / 2 + 1.05);
    const inst = {}; for (const [k, b] of Object.entries(basesOrilla)) { const c = b.createInstance('t-' + k); c.parent = nodo; if (s < 0) c.rotation.y = Math.PI; inst[k] = c; }
    reciclar(nodo, i * TRAMO - ATRAS + TRAMO / 2, n => {
      cambioLado[s] -= 1;
      if (cambioLado[s] <= 0) { estiloLado[s] = elegir(['guardarriel', 'guardarriel', 'concreto', 'rojo', 'malla']); cambioLado[s] = 6 + Math.floor(Math.random() * 10); }
      for (const [k, c] of Object.entries(inst)) c.setEnabled(k === estiloLado[s]);
    });
  }
  // arbustos en 3D: varias capas delgadas cruzadas (como hojas de papel pintado) con los arbustos de DRPIELZ
  const TAM_ARB = [[372, 265], [384, 255], [276, 267], [446, 188], [374, 226], [425, 216], [407, 156], [276, 217], [715, 175], [301, 205], [318, 203], [178, 141], [311, 309], [478, 263], [392, 169], [308, 229]];
  const basesArbusto = TAM_ARB.map(([w, h], k) => {
    const alto = .9 + h / 300, ancho = alto * w / h, capas = [];
    for (const [ang, e] of [[0, 1], [Math.PI / 4, .92], [Math.PI / 2, .85], [3 * Math.PI / 4, .92], [Math.PI / 8, .7], [5 * Math.PI / 8, .7]]) {
      const p = B.MeshBuilder.CreatePlane('ac', { width: ancho * e, height: alto * e }, scene); p.rotation.y = ang; p.position.y = alto * e / 2; capas.push(p);
    }
    const m = B.Mesh.MergeMeshes(capas, true); m.material = matRecorte('arbusto-' + (k + 1)); m.isVisible = false; proyectaSombra(m); m.receiveShadows = true; return m;
  });
  for (let i = 0; i < 90; i++) {
    const s = i % 2 ? 1 : -1, nodo = new B.TransformNode('arbustos', scene), insts = basesArbusto.map(b => { const c = b.createInstance('ab'); c.parent = nodo; return c; });
    reciclar(nodo, (i / 90) * LARGO - ATRAS, n => {
      const k = Math.floor(Math.random() * insts.length); insts.forEach((c, j) => c.setEnabled(j === k));
      n.position.x = s * rnd(ANCHO / 2 + 2.4, ANCHO / 2 + 14); n.rotation.y = rnd(0, 6.28); const e = rnd(.8, 1.35); n.scaling.set(e, e, e);
    });
  }
  // postes delineadores con su reflejante, cada 12 m
  const posteBase = B.MeshBuilder.CreatePlane('poste', { width: .14, height: 1.1 }, scene); posteBase.material = matRecorte('s-poste', { brillo: .15 }); posteBase.billboardMode = B.Mesh.BILLBOARDMODE_Y; posteBase.isVisible = false;
  for (const s of [-1, 1]) for (let i = 0; i < LARGO / 12; i++) { const p = posteBase.createInstance('p'); p.position.set(s * (ANCHO / 2 + .45), .55, 0); reciclar(p, i * 12 - ATRAS + (s > 0 ? 6 : 0)); }

  // árboles pintados: dos planos en cruz (se ven bien desde cualquier lado), en grupos detrás de la orilla
  const tiposArbol = [['arbol-1', 7, 6.8], ['pino', 6.5, 8.5], ['arbustos', 6, 4.2], ['bambu', 3.6, 6.4]];
  const basesArbol = tiposArbol.map(([n, w, h]) => {
    const a = B.MeshBuilder.CreatePlane('a-' + n, { width: w, height: h }, scene), b = B.MeshBuilder.CreatePlane('b-' + n, { width: w, height: h }, scene);
    b.rotation.y = Math.PI / 2; const m = B.Mesh.MergeMeshes([a, b], true); m.material = matRecorte(n); m.isVisible = false; m.position.y = h / 2; m.bakeCurrentTransformIntoVertices(); proyectaSombra(m); return m;
  });
  for (let i = 0; i < 120; i++) {
    const s = i % 2 ? 1 : -1, nodo = new B.TransformNode('arboles', scene), insts = basesArbol.map(b => { const c = b.createInstance('ar'); c.parent = nodo; return c; });
    reciclar(nodo, (i / 120) * LARGO - ATRAS, n => {
      const k = Math.floor(Math.random() * insts.length); insts.forEach((c, j) => c.setEnabled(j === k));
      n.position.x = s * rnd(ANCHO / 2 + 5.5, ANCHO / 2 + 30); n.rotation.y = rnd(0, 6.28); const e = rnd(.75, 1.3); n.scaling.set(e, e * rnd(.9, 1.15), e);
    });
  }

  // señales japonesas en su poste (cada ~35 m, a la izquierda o a la derecha)
  const tiposSenal = [['s-route1', .9, 1.05], ['s-stop', 1, .86], ['s-50', .9, .9], ['s-derecha', .9, .9], ['s-curva', 1, 1.25], ['s-parking', .8, .82], ['s-prohibido', .9, .9], ['s-chevron-rojo', 1.6, .9], ['s-chevron-amarillo', 1.6, .9], ['chevron-izq', 1.7, 1.0], ['chevron-ama', 1.6, 1.0], ['curva-s', .95, .95], ['tokio-flecha', 1.7, 1.15]];
  const tuboPoste = B.MeshBuilder.CreateCylinder('tuboPoste', { diameter: .08, height: 2.6, tessellation: 8 }, scene); tuboPoste.material = metal; tuboPoste.isVisible = false; proyectaSombra(tuboPoste);
  const basesSenal = tiposSenal.map(([n, w, h]) => { const p = B.MeshBuilder.CreatePlane('sn-' + n, { width: w, height: h }, scene); p.material = matRecorte(n, { brillo: .08 }); p.isVisible = false; proyectaSombra(p); return p; });
  for (let i = 0; i < 12; i++) {
    const nodo = new B.TransformNode('senal', scene), tubo = tuboPoste.createInstance('tp'); tubo.parent = nodo; tubo.position.y = 1.3;
    const insts = basesSenal.map(b => { const c = b.createInstance('sn'); c.parent = nodo; c.position.set(0, 2.35, -.05); return c; });
    reciclar(nodo, i * 35 - ATRAS + 10, n => {
      const s = Math.random() < .5 ? -1 : 1, k = Math.floor(Math.random() * insts.length); insts.forEach((c, j) => c.setEnabled(j === k));
      n.position.x = s * (ANCHO / 2 + 1.7);
    });
  }
  // pórtico con el letrero azul "Tokio / Yokohama" sobre el camino, cada ~220 m
  const portico = new B.TransformNode('portico', scene);
  { const vigaMat = metal;
    for (const s of [-1, 1]) { const c = B.MeshBuilder.CreateCylinder('pc', { diameter: .22, height: 6.4, tessellation: 10 }, scene); c.material = vigaMat; c.parent = portico; c.position.set(s * 5.6, 3.2, 0); proyectaSombra(c); }
    const v = B.MeshBuilder.CreateBox('pv', { width: 11.6, height: .25, depth: .25 }, scene); v.material = vigaMat; v.parent = portico; v.position.y = 6.2; proyectaSombra(v);
    const l = B.MeshBuilder.CreatePlane('pl', { width: 4.6, height: 2.35 }, scene); l.material = matRecorte('s-tokio', { brillo: .12 }); l.parent = portico; l.position.set(1.6, 5, -.2); proyectaSombra(l);
    const r = B.MeshBuilder.CreatePlane('pr', { width: 1.5, height: 1.75 }, scene); r.material = matRecorte('s-route1', { brillo: .12 }); r.parent = portico; r.position.set(-2.1, 5.1, -.2); }
  reciclar(portico, 180);

  // marcas pintadas en el asfalto: cebra, flechas (calcomanías sobre el camino)
  const marcas = ['asf-cebra', 'asf-flecha', 'asf-vuelta'].map(n => { const p = B.MeshBuilder.CreateGround('mk-' + n, { width: n === 'asf-cebra' ? ANCHO : ANCHO / 2.2, height: n === 'asf-cebra' ? 5 : 3.6 }, scene); const m = toon(new B.StandardMaterial('mm' + n, scene)); m.diffuseTexture = tx(n); m.specularColor = new B.Color3(.05, .05, .05); m.zOffset = -2; p.material = m; p.receiveShadows = true; p.isVisible = false; return p; });
  for (let i = 0; i < 3; i++) {
    const nodo = new B.TransformNode('marca', scene), insts = marcas.map(b => { const c = b.createInstance('mk'); c.parent = nodo; c.position.y = .012; return c; });
    reciclar(nodo, 60 + i * 140, n => { const k = Math.floor(Math.random() * insts.length); insts.forEach((c, j) => c.setEnabled(j === k)); n.position.x = k === 0 ? 0 : (Math.random() < .5 ? -1 : 1) * ANCHO / 4; });
  }

  // decorado pintado de DRPIELZ: grupos de árboles y palmeras, edificios, torre de control, cartel RpXtreme,
  // postes de luz, banderas, flores, rocas, matas y conos. Cada uno mira siempre a la cámara (giro en Y).
  const tarjeta = (n, w, h) => { const p = B.MeshBuilder.CreatePlane('d-' + n, { width: w, height: h }, scene); p.material = matRecorte(n); p.isVisible = false; p.position.y = h / 2; p.bakeCurrentTransformIntoVertices(); proyectaSombra(p); return p; };
  const grupoDecor = (lista, n, ubicar) => {
    const bases = lista.map(([nm, w, h]) => tarjeta(nm, w, h));
    for (let i = 0; i < n; i++) {
      const nodo = new B.TransformNode('decor', scene), cl = bases.map(b => { const c = b.createInstance('dc'); c.parent = nodo; c.billboardMode = B.Mesh.BILLBOARDMODE_Y; c.setEnabled(false); return c; });   // instancias: una sola llamada de dibujo por tipo
      reciclar(nodo, (i / n) * LARGO - ATRAS + rnd(0, LARGO / n), nd => { const k = Math.floor(Math.random() * cl.length); cl.forEach((c, j) => c.setEnabled(j === k)); ubicar(nd, k); });
    }
  };
  const lado = () => Math.random() < .5 ? -1 : 1;
  grupoDecor([['palmeras', 15, 8.2], ['arboles-fila', 15, 8.3], ['arbol-alto', 3.4, 8.4], ['arboles-b', 14, 6.6]], 26, (n) => { n.position.x = lado() * rnd(18, 45); const e = rnd(.85, 1.3); n.scaling.setAll(e); });
  grupoDecor([['edificio', 13, 10.5], ['tienda', 15, 9.2], ['torre-control', 7, 7.9], ['cartel-rpx', 9, 11.5], ['poste-luz', 3, 8], ['farola', 2.6, 7.6]], 14, (n, k) => { n.position.x = lado() * (k >= 3 ? rnd(7.5, 10) : rnd(16, 32)); n.scaling.setAll(rnd(.9, 1.15)); });
  grupoDecor([['flores-verdes', 3.4, 1.7], ['flores-blancas', 3.6, 1.65], ['flores-rosas', 3.6, 1.65], ['rocas', 3.2, 1.6], ['matas', 3.8, 1.75], ['arbusto-grande', 3, 1.8]], 40, (n) => { n.position.x = lado() * rnd(ANCHO / 2 + 2.2, ANCHO / 2 + 9); n.scaling.setAll(rnd(.7, 1.2)); });
  grupoDecor([['conos', 1.6, .95], ['barricada', 1.2, .95], ['barriles', 1.5, .95], ['banderas', 3.8, 2.1]], 8, (n, k) => { n.position.x = lado() * (k === 3 ? ANCHO / 2 + 1.9 : ANCHO / 2 + .5); });
  // puentes sobre la carretera en 3D: paso elevado de concreto y puente peatonal con barandal de malla
  const puente = (tipo) => {
    const nodo = new B.TransformNode('puente', scene), partes = [];
    if (tipo === 'elevado') {
      const losa = B.MeshBuilder.CreateBox('losa', { width: 40, height: 1.1, depth: 9 }, scene); losa.position.y = 6.6; losa.material = matTex('concreto-lado', 14, 1); partes.push(losa);
      for (const x of [-9, 9]) for (const z of [-2.5, 2.5]) { const c = B.MeshBuilder.CreateBox('pil', { width: 1.2, height: 6.1, depth: 1.2 }, scene); c.position.set(x, 3.05, z); c.material = matTex('concreto-lado', 1, 2.5); partes.push(c); }
      for (const z of [-4.3, 4.3]) { const b = B.MeshBuilder.CreateBox('par', { width: 40, height: .7, depth: .25 }, scene); b.position.set(0, 7.5, z); b.material = matTex('concreto-tapa', 14, 1); partes.push(b); }
    } else {
      const losa = B.MeshBuilder.CreateBox('losaP', { width: 22, height: .35, depth: 2.6 }, scene); losa.position.y = 5.4; losa.material = matTex('concreto-tapa', 8, 1); partes.push(losa);
      for (const z of [-1.25, 1.25]) { const r = B.MeshBuilder.CreatePlane('bar', { width: 22, height: 1.2 }, scene); r.position.set(0, 6.15, z); r.material = matTex('malla-rombos', 40, 2.2, true); partes.push(r); const t = B.MeshBuilder.CreateBox('pas', { width: 22, height: .08, depth: .08 }, scene); t.position.set(0, 6.75, z); t.material = metal; partes.push(t); }
      for (const x of [-7.5, 7.5]) { const c = B.MeshBuilder.CreateBox('pc', { width: .6, height: 5.2, depth: .6 }, scene); c.position.set(x, 2.6, 0); c.material = metal; partes.push(c); }
      for (const s2 of [-1, 1]) { const e = B.MeshBuilder.CreateBox('esc', { width: 9, height: .3, depth: 2.2 }, scene); e.position.set(s2 * 13.5, 2.7, 0); e.rotation.z = s2 * .55; e.material = matTex('concreto-tapa', 3, 1); partes.push(e); }
    }
    const m = B.Mesh.MergeMeshes(partes, true, true, undefined, false, true); m.parent = nodo; proyectaSombra(m); m.receiveShadows = true;
    return nodo;
  };
  reciclar(puente('elevado'), 330); reciclar(puente('peatonal'), 520);
  templo.position.set(-160, 14, 0); reciclar(templo, 420, n => { n.position.x = lado() * rnd(110, 200); });

  // postes de luz (a la izquierda, con su brazo sobre el camino): la cabeza brilla de noche y deja su charco de luz
  const lamparas = [];
  const cabezaMat = new B.StandardMaterial('cabezaLuz', scene); cabezaMat.emissiveColor = C('#fff2c8'); cabezaMat.disableLighting = true;
  const charcoMat = matLuz('charco-ambar', '#ffd8a0'), haloMat = matLuz('punto-calido', '#ffe8c0');
  for (let i = 0; i < 10; i++) {
    const nodo = new B.TransformNode('lampara', scene);
    const c = B.MeshBuilder.CreateCylinder('lc', { diameterTop: .1, diameterBottom: .16, height: 7, tessellation: 8 }, scene); c.material = metal; c.parent = nodo; c.position.y = 3.5; proyectaSombra(c);
    const brazo = B.MeshBuilder.CreateBox('lb', { width: 2.6, height: .1, depth: .1 }, scene); brazo.material = metal; brazo.parent = nodo; brazo.position.set(1.25, 6.95, 0);
    const cab = B.MeshBuilder.CreateBox('lh', { width: .7, height: .12, depth: .3 }, scene); cab.material = cabezaMat; cab.parent = nodo; cab.position.set(2.45, 6.86, 0); alEspejo(cab);
    const halo = B.MeshBuilder.CreatePlane('lhalo', { size: 1.5 }, scene); halo.material = haloMat; halo.parent = nodo; halo.position.set(2.45, 6.8, 0); halo.billboardMode = B.Mesh.BILLBOARDMODE_ALL; alEspejo(halo);
    const charco = B.MeshBuilder.CreateGround('lch', { width: 7, height: 5 }, scene); charco.material = charcoMat; charco.parent = nodo; charco.position.set(2.2, .03, 0);
    nodo.position.x = -(ANCHO / 2 + 1.4);
    lamparas.push({ nodo, halo, charco, cab }); reciclar(nodo, i * 42 - ATRAS + 20);
  }

  /* ---------- el auto (provisional, hasta que llegue el modelo de DRPIELZ) ---------- */
  /* ---------- Fuji Drift: la montaña, la pista y la física ---------- */
  let pista = null, F = null, mundoF = null, camYaw = 0;
  if (DRIFT) {
    mundo.setEnabled(false); camino.setEnabled(false); pastos.forEach(p => p.setEnabled(false)); templo.setEnabled(false);
    for (const n of ['orilla-1', 'orilla1']) { const m = scene.getMeshByName(n); if (m) m.setEnabled(false); }
    // el horizonte: el Fuji, el lago y los montes (en lugar de Tokio)
    const th = new B.Texture('texturas/fuji/horizonte.webp', scene, false, true, B.Texture.TRILINEAR_SAMPLINGMODE); th.hasAlpha = true; th.wrapU = B.Texture.WRAP_ADDRESSMODE; th.uScale = 2;
    anilloMat.diffuseTexture = th; anilloMat.transparencyMode = B.Material.MATERIAL_ALPHABLEND; anilloMat.alphaMode = B.Engine.ALPHA_COMBINE;   // se funde suave con el cielo (sin orilla recta)
    pista = crearPista();
    mundoF = crearMundoFuji({ B, scene, P: pista, toon, proyectaSombra, cambioTramos: () => { candidatos = null; } });
    scene.skipPointerMovePicking = true; scene.constantlyUpdateMeshUnderPointer = false;
    const fuera = new Set([mundo, camino, templo, ...pastos]);
    const excluida = m => { for (let q = m; q; q = q.parent) { if (fuera.has(q)) return true; if (q._tramoFuji && !q.isEnabled(false)) return true; } return false; };
    let candidatos = null; const sucio = () => { candidatos = null; };
    scene.onNewMeshAddedObservable.add(sucio); scene.onMeshRemovedObservable.add(sucio);
    scene.getActiveMeshCandidates = () => {
      if (!candidatos) { const a = scene.meshes.filter(m => !excluida(m)); candidatos = { data: a, length: a.length }; }
      return candidatos;
    };
  }
  const auto = new B.TransformNode('auto', scene);
  if (DRIFT) faros.parent = auto;   // los faros van con el auto por la montaña
  const pintura = toon(new B.StandardMaterial('pintura', scene)); pintura.diffuseColor = C('#1d6fe8'); pintura.specularColor = new B.Color3(.9, .9, .9); pintura.specularPower = 64;
  const negro = toon(new B.StandardMaterial('negro', scene)); negro.diffuseColor = C('#1a1c22'); negro.specularColor = new B.Color3(.2, .2, .2);
  const vidrio = toon(new B.StandardMaterial('vidrio', scene)); vidrio.diffuseColor = C('#2a3d5a'); vidrio.specularColor = new B.Color3(1, 1, 1); vidrio.specularPower = 90;
  const caja = (n, w, h, d, x, y, z, m) => { const b = B.MeshBuilder.CreateBox(n, { width: w, height: h, depth: d }, scene); b.position.set(x, y, z); b.material = m; b.parent = auto; return b; };
  const piezasAuto = [], ruedas = [];
  // el modelo real: Mazda 2 (de DRPIELZ). Mientras carga se ve el auto provisional
  let autoListo = false;
  // los autos para elegir: largo (m), giro del modelo, radio de llanta, ancho de la cabina, luces y quién maneja
  const AUTOS = {
    mazda2: { largo: 4.32, giro: -Math.PI / 2, rueda: .317, ancho: 1, faro: [.6, .68, 2.0], cola: [.57, .74, -1.96], maneja: 'yayo', cab: { z: 0, y: 0, sz: 1 }, techo: 1.38, zMax: .58, zMin: -1.25 },
    // medidas sacadas del modelo (partir2.mjs): radio de llanta, calaveras y faros
    matiz: { llanta: true, pilar: .625, largo: 3.55, giro: -Math.PI / 2, rueda: .256, ancho: .9, faro: [.55, .56, 1.5], cola: [.5, .91, -1.57], maneja: 'basas', cab: { z: -.06, y: -.1, sz: .85 }, techo: 1.24, zMax: .3, zMin: -1.0 },
    gunther: { llanta: true, pilar: .585, largo: 4.05, giro: -Math.PI / 2, rueda: .328, ancho: .95, faro: [.59, .65, 1.86], cola: [.5, .77, -1.83], maneja: 'basas', cab: { z: -.08, y: -.05, sz: .93 }, techo: 1.32, zMax: .42, zMin: -1.15 }
  };
  let autoAct = null, mallasModelo = [], contModelo = null;
  // materiales de un auto: su textura tal cual, luz en bandas de anime, sin reflejos de metal, contorno de tinta
  const matsAuto = new Set();
  function tratarPbr(pbr) {
    toon(pbr);
    pbr.directIntensity = 1.25; pbr.environmentIntensity = 0;
    // sólo cel shading: nada de reflejos ni brillos de metal
    pbr.metallic = 0; pbr.roughness = 1; pbr.specularIntensity = 0; pbr.reflectionTexture = null; pbr.clearCoat.isEnabled = false; pbr.sheen.isEnabled = false;
    if (pbr.metallicTexture) pbr.metallicTexture = null;
    if (!pbr._comic) { pbr._comic = true; new Comic(pbr); }
    if (pbr.albedoTexture) { pbr.emissiveTexture = pbr.albedoTexture; pbr.emissiveColor = new B.Color3(.28, .28, .32); }   // nunca se hunde en negro
    if (!/vidrio/.test(pbr.name) && DRIFT) { matsAuto.add(pbr); pbr.directIntensity = 1.0; }   // cristales polarizados: oscuros (el brillo lo pone el cómic)
    pbr.bumpTexture = null;   // el relieve de estos modelos trae remolinos que la tinta dibujaba como líneas
    pbr.backFaceCulling = false;
  }
  // polarizado: parabrisas y puertas de adelante con un tinte ligero (se alcanza a ver a quien maneja);
  // puertas de atrás y medallón, oscuros. El corte va en el poste entre las dos puertas.
  function polarizar(m, nombre) {
    const A = AUTOS[nombre], base = m.material, P = m.getVerticesData('position'), I = m.getIndices();
    const cuerpo = m.parent && m.parent.parent ? m.parent.parent.getChildMeshes().find(x => /cuerpo/.test(x.name)) : null;
    let x0 = 1e9, x1 = -1e9;
    const Pc = cuerpo ? cuerpo.getVerticesData('position') : P;
    for (let i = 0; i < Pc.length; i += 3) { x0 = Math.min(x0, Pc[i]); x1 = Math.max(x1, Pc[i]); }
    const corte = x0 + (A.pilar || .6) * (x1 - x0), del = [], tras = [];
    for (let t = 0; t < I.length; t += 3) { const cx = (P[I[t] * 3] + P[I[t + 1] * 3] + P[I[t + 2] * 3]) / 3; (cx < corte ? del : tras).push(I[t], I[t + 1], I[t + 2]); }
    m.setIndices(del.concat(tras)); m.subMeshes = [];
    const nv = m.getTotalVertices();
    new B.SubMesh(0, 0, nv, 0, del.length, m); new B.SubMesh(1, 0, nv, del.length, tras.length, m);
    const hacer = (nom, alfa, brillo) => {
      const v = base.clone(nom); tratarPbr(v);
      v.albedoColor = new B.Color3(.16, .19, .25); v.emissiveColor = new B.Color3(brillo, brillo * 1.12, brillo * 1.5);
      v.alpha = alfa; v.transparencyMode = B.Material.MATERIAL_ALPHABLEND; v.backFaceCulling = true; v.separateCullingPass = false;
      return v;
    };
    const mm = new B.MultiMaterial('polarizado-' + nombre, scene);
    mm.subMaterials.push(hacer('vidrio-del', .62, .05), hacer('vidrio-tras', .93, .025));
    m.material = mm;
  }
  function tratarMallaAuto(m, nombre) {
    // se queda el material físico del modelo (sus texturas tal cual) con la luz en bandas de anime encima
    const pbr = m.material;
    if (/vidrio/.test(pbr.name)) polarizar(m, nombre); else tratarPbr(pbr);
    m.renderOutline = true; { const es = new B.Vector3(); m.computeWorldMatrix(true).decompose(es); m.outlineWidth = (DRIFT ? (nombre === 'mazda2' ? .016 : .011) : (nombre === 'mazda2' ? .026 : .017)) / Math.abs(es.x || 1); /* en modelos con superficie ondulada un contorno grueso asoma y dibuja remolinos */ } m.outlineColor = new B.Color3(.02, .02, .05);
    m.receiveShadows = false; proyectaSombra(m);
  }
  // llantas nuevas (modelo aparte): reemplazan a las que venían pegadas en el modelo del auto
  function ponerLlantasNuevas(ll, A, sigue) {
    plantillaLlanta().then(tpl => {
      if (!sigue() || !tpl) return;
      for (const l of ll) {
        l.isVisible = false; l.renderOutline = false;
        const c = tpl.clone('llantaN', l); c.setEnabled(true); c.isVisible = true; c.parent = l; c.position.set(0, 0, 0);
        const sc = new B.Vector3(); l.computeWorldMatrix(true).decompose(sc);
        c.scaling.set(A.rueda / Math.abs(sc.x), A.rueda / Math.abs(sc.y), A.rueda / Math.abs(sc.z));
        c.rotationQuaternion = null; c.rotation.set(0, /I$/.test(l.name) ? LLANTA_GIRO_I : LLANTA_GIRO_D, 0);   // el rin blanco hacia afuera
        c.renderOutline = true; c.outlineWidth = .012 / Math.abs(sc.x * c.scaling.x); c.outlineColor = new B.Color3(0, 0, 0);
        c.receiveShadows = false; proyectaSombra(c);
      }
    });
  }
  const cargarAuto = (nombre) => cargarLoaders().then(() => B.SceneLoader.ImportMeshAsync('', 'modelos/ruta/', nombre + (DRIFT && AUTOS[nombre] && AUTOS[nombre].pilar ? '-vidrio' : '') + '.glb', scene)).then(r => {   // en Fuji, con sus cristales polarizados
    if (vivo === false || nombre !== autoAct) { r.meshes.forEach(m => m.dispose()); return; }
    const A = AUTOS[nombre];
    if (contModelo) { contModelo.dispose(); mallasModelo.forEach(m => m.dispose()); }
    const raiz = r.meshes[0], mallas = r.meshes.filter(m => m.getTotalVertices() > 0);
    const cont = contModelo = new B.TransformNode(nombre, scene); raiz.parent = cont; mallasModelo = r.meshes;
    cont.rotation.y = A.giro;   // los modelos miran hacia -x; el auto avanza hacia +z
    cont.computeWorldMatrix(true); mallas.forEach(m => m.computeWorldMatrix(true));
    let mn = new B.Vector3(1e9, 1e9, 1e9), mx = mn.scale(-1);
    for (const m of mallas) { const b = m.getHierarchyBoundingVectors(true); mn = B.Vector3.Minimize(mn, b.min); mx = B.Vector3.Maximize(mx, b.max); }
    const k = A.largo / Math.max(mx.x - mn.x, mx.z - mn.z);
    cont.scaling.setAll(k); cont.position.set(-(mn.x + mx.x) / 2 * k, -mn.y * k, -(mn.z + mx.z) / 2 * k);
    cont.parent = auto;
    for (const m of mallas) tratarMallaAuto(m, nombre);
    llantas = r.meshes.filter(m => /^rueda/.test(m.name)); llantas.forEach(m => { if (m.rotationQuaternion) { m.rotation = m.rotationQuaternion.toEulerAngles(); m.rotationQuaternion = null; } });
    radioLlanta = A.rueda;
    if (A.llanta) ponerLlantasNuevas(llantas, A, () => contModelo === cont);
    // luces y cabina a la medida de este auto
    for (const [m, [x, y, z]] of [[faroI, [-A.faro[0], A.faro[1], A.faro[2]]], [faroD, A.faro], [colaI, [-A.cola[0], A.cola[1], A.cola[2]]], [colaD, A.cola]]) m.position.set(x, y, z);
    estelas.forEach((e, i) => e.position.set((i ? 1 : -1) * A.cola[0], A.cola[1], A.cola[2] - 1.5));
    faros.position.set(0, A.faro[1], A.faro[2] + .1); haz.position.z = A.faro[2] + 7;
    destellos.forEach((d, i) => d._loc.set((i ? 1 : -1) * A.faro[0], A.faro[1], A.faro[2] + .03)); ponerInter(interA, A);
    conos.forEach((c, i) => c.position.set((i ? 1 : -1) * A.faro[0], A.faro[1] - .35, A.faro[2] + 7.6));
    if (sombraAuto) sombraAuto.scaling.set(A.ancho, 1, A.largo / 4.2);
    cabina.scaling.set(A.ancho, 1, A.cab.sz); cabina.position.set(0, A.cab.y, A.cab.z);
    autoListo = true;
    if (!DRIFT || rival) setTimeout(calentar, 50);   // en Ruta no hay rival: se precalienta al tener el auto
  }).catch(e => console.warn('auto', e));
  let radioLlanta = .317;
  let vivo = true, llantas = [];
  // luces del auto: faros (resplandor + haz en el piso) y calaveras
  const glow = (n, mat, w, h, x, y, z, bb = true) => { const p = B.MeshBuilder.CreatePlane(n, { width: w, height: h }, scene); p.material = mat; p.parent = auto; p.position.set(x, y, z); if (bb) p.billboardMode = B.Mesh.BILLBOARDMODE_ALL; alEspejo(p); return p; };
  const mFaro = matLuz('faro-glow', '#dfe8ff'), mCola = matLuz('cola-glow', '#ff6060'), mHaz = matLuz('charco-blanco', '#cfe0ff'), mEstela = matLuz('estela-roja', '#ff4040');
  // en su lugar sobre el Mazda 2 (medido en el modelo: faros al frente a 2 m del centro, calaveras atrás)
  const faroI = glow('faroI', mFaro, .62, .28, -.6, .68, 2.0, false), faroD = glow('faroD', mFaro, .62, .28, .6, .68, 2.0, false);
  faroI.rotation.y = faroD.rotation.y = Math.PI;   // miran hacia adelante
  const colaI = glow('colaI', mCola, .52, .26, -.57, .74, -1.96, false), colaD = glow('colaD', mCola, .52, .26, .57, .74, -1.96, false);
  const haz = B.MeshBuilder.CreateGround('haz', { width: 5, height: 14 }, scene); haz.material = mHaz; haz.parent = auto; haz.position.set(0, .04, 9);
  // destello de estrella de los faros (como en el anime): textura dibujada una vez
  const texDestello = (() => {
    const t = new B.DynamicTexture('destello', { width: 256, height: 256 }, scene, false), g = t.getContext();
    const rg = g.createRadialGradient(128, 128, 0, 128, 128, 128); rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(.12, 'rgba(230,240,255,.85)'); rg.addColorStop(.35, 'rgba(180,200,255,.18)'); rg.addColorStop(1, 'rgba(160,180,255,0)');
    g.fillStyle = rg; g.fillRect(0, 0, 256, 256);
    g.globalCompositeOperation = 'lighter';
    for (const [a, l, w] of [[0, 128, 2.2], [Math.PI / 2, 70, 1.6], [Math.PI / 4, 58, 1.2], [-Math.PI / 4, 58, 1.2], [Math.PI / 6, 40, .8], [-Math.PI / 6, 40, .8]]) {
      g.save(); g.translate(128, 128); g.rotate(a);
      const lg = g.createLinearGradient(-l, 0, l, 0); lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(.5, 'rgba(255,255,255,.95)'); lg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = lg; g.fillRect(-l, -w, l * 2, w * 2); g.restore();
    }
    t.update(); t.hasAlpha = true; return t;
  })();
  const mDestello = new B.StandardMaterial('m-destello', scene); mDestello.emissiveTexture = texDestello; mDestello.opacityTexture = texDestello; mDestello.disableLighting = true;
  mDestello.diffuseColor = new B.Color3(0, 0, 0); mDestello.specularColor = new B.Color3(0, 0, 0); mDestello.alphaMode = B.Engine.ALPHA_ADD; mDestello.disableDepthWrite = true; mDestello.backFaceCulling = false; mDestello.fogEnabled = false;
  const destello = (padre) => { const p = B.MeshBuilder.CreatePlane('destello', { size: 1.25 }, scene); p.material = mDestello; p._nodo = padre; p._loc = new B.Vector3(); p.billboardMode = B.Mesh.BILLBOARDMODE_ALL; p.isPickable = false; return p; };
  const destellos = DRIFT ? [destello(auto), destello(auto)] : [];
  /* intermitentes de emergencia: 4 destellos ámbar por auto (adelante y atrás), sin luces nuevas (no recompila nada) */
  const texInter = (() => {
    const t = new B.DynamicTexture('intermitente', { width: 128, height: 128 }, scene, false), g = t.getContext();
    const rg = g.createRadialGradient(64, 64, 0, 64, 64, 64); rg.addColorStop(0, 'rgba(255,236,170,1)'); rg.addColorStop(.18, 'rgba(255,170,40,.95)'); rg.addColorStop(.45, 'rgba(255,120,10,.28)'); rg.addColorStop(1, 'rgba(255,100,0,0)');
    g.fillStyle = rg; g.fillRect(0, 0, 128, 128); g.globalCompositeOperation = 'lighter';
    for (const a of [0, Math.PI / 2]) { g.save(); g.translate(64, 64); g.rotate(a); const lg = g.createLinearGradient(-60, 0, 60, 0); lg.addColorStop(0, 'rgba(255,150,30,0)'); lg.addColorStop(.5, 'rgba(255,200,90,.9)'); lg.addColorStop(1, 'rgba(255,150,30,0)'); g.fillStyle = lg; g.fillRect(-60, -1.4, 120, 2.8); g.restore(); }
    t.update(); t.hasAlpha = true; return t;
  })();
  const mInter = mDestello.clone('m-intermitente'); mInter.emissiveTexture = texInter; mInter.opacityTexture = texInter;
  const intermitente = (padre, atras) => { const p = B.MeshBuilder.CreatePlane('intermitente', { size: .5 }, scene); p.material = mInter; p._nodo = padre; p._loc = new B.Vector3(); p._atras = atras; p.billboardMode = B.Mesh.BILLBOARDMODE_ALL; p.isPickable = false; p.visibility = 0; return p; };
  const interA = DRIFT ? [intermitente(auto, 0), intermitente(auto, 0), intermitente(auto, 1), intermitente(auto, 1)] : [];
  const ponerInter = (lista, A) => lista.forEach((d, i) => { const sg = i % 2 ? 1 : -1; if (d._atras) d._loc.set(sg * (A.cola[0] + .07), A.cola[1] - .02, A.cola[2] - .03); else d._loc.set(sg * (A.faro[0] + .2), A.faro[1] - .06, A.faro[2] - .12); });
  // cada destello va sobre su faro, pero adelantado hacia la cámara sobre la misma línea de vista:
  // en pantalla queda exacto encima del faro y la carrocería ya no le tapa medio destello (que lo hacía verse corrido)
  const vTmp = new B.Vector3();
  const colocarDestellos = () => {
    for (const d of destellos.concat(destellosR, interA, interR)) {
      if (!d._nodo || d.visibility <= 0) continue;
      B.Vector3.TransformCoordinatesToRef(d._loc, d._nodo.computeWorldMatrix(true), d.position);
      cam.position.subtractToRef(d.position, vTmp); const dist = vTmp.length(); if (dist < .01) continue;
      const k = Math.min(1.1, dist * .45); d.position.addInPlace(vTmp.scaleInPlace(k / dist)); d.scaling.setAll((dist - k) / dist);
    }
  };
  if (DRIFT) scene.onBeforeRenderObservable.add(colocarDestellos);
  const texCono = (() => { const t = new B.DynamicTexture('cono', { width: 8, height: 256 }, scene, false), g = t.getContext(); const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.08, 'rgba(230,240,255,.8)'); gr.addColorStop(.45, 'rgba(200,220,255,.25)'); gr.addColorStop(1, 'rgba(200,220,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 8, 256); t.update(); t.hasAlpha = true; return t; })();
  const mCono = new B.StandardMaterial('m-cono', scene); mCono.emissiveTexture = texCono; mCono.opacityTexture = texCono; mCono.disableLighting = true; mCono.diffuseColor = new B.Color3(0, 0, 0);
  mCono.specularColor = new B.Color3(0, 0, 0); mCono.alphaMode = B.Engine.ALPHA_ADD; mCono.disableDepthWrite = true; mCono.backFaceCulling = false; mCono.fogEnabled = false; mCono.alpha = .085;
  const conoLuz = (padre) => { const c = B.MeshBuilder.CreateCylinder('conoLuz', { diameterTop: 3.4, diameterBottom: .18, height: 15, tessellation: 20, cap: B.Mesh.NO_CAP }, scene); c.material = mCono; c.parent = padre; c.rotation.x = Math.PI / 2; c.isPickable = false; return c; };
  const conos = [];
  const lejosCam = c => clamp((B.Vector3.Distance(cam.position, c.getAbsolutePosition()) - 7) / 7, 0, 1);   // con la cámara dentro del cono, se apaga (si no, todo blanco)
  const texContacto = (() => { const t = new B.DynamicTexture('contacto', { width: 128, height: 128 }, scene, false), g = t.getContext(); const rg = g.createRadialGradient(64, 64, 4, 64, 64, 64); rg.addColorStop(0, 'rgba(0,0,0,.85)'); rg.addColorStop(.55, 'rgba(0,0,0,.6)'); rg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = rg; g.fillRect(0, 0, 128, 128); t.update(); t.hasAlpha = true; return t; })();
  const mContacto = new B.StandardMaterial('m-contacto', scene); mContacto.diffuseColor = new B.Color3(0, 0, 0); mContacto.specularColor = new B.Color3(0, 0, 0); mContacto.opacityTexture = texContacto; mContacto.disableLighting = true; mContacto.zOffset = -4; mContacto.disableDepthWrite = true;
  const contacto = (padre, ancho, largo) => { const g = B.MeshBuilder.CreateGround('contacto', { width: ancho * 1.25, height: largo * 1.12 }, scene); g.material = mContacto; g.parent = padre; g.position.y = .035; g.isPickable = false; return g; };
  const sombraAuto = DRIFT ? contacto(auto, 1.75, 4.2) : null;
  // qué tanto mira un auto hacia la cámara (el destello sólo se ve de frente)
  const deFrente = (nodo) => { const f = nodo.getDirection(B.Axis.Z), d = cam.position.subtract(nodo.getAbsolutePosition()).normalize(); return clamp(B.Vector3.Dot(f, d) * 1.6 - .2, 0, 1); };
  const estelas = [-.66, .66].map(x => { const e = B.MeshBuilder.CreatePlane('estela', { width: 3, height: .22 }, scene); e.material = mEstela; e.parent = auto; e.position.set(x * .87, .74, -3.5); e.rotation.y = Math.PI / 2; return e; });

  /* ---------- interior del Mazda (manejo a la derecha, como en Japón) ----------
     tablero, volante que gira, tacómetro y velocímetro que se mueven con la velocidad, pantalla central
     con la letra de la canción, asientos, palanca, consola y espejo retrovisor. */
  const cabina = new B.TransformNode('cabina', scene); cabina.parent = auto;
  const mI = (n, col, esp = .1) => { const m = toon(new B.StandardMaterial('in-' + n, scene)); m.diffuseColor = C(col); m.specularColor = new B.Color3(esp, esp, esp); m.specularPower = 40; m.emissiveColor = C(col).scale(.25); return m; };
  const plastico = mI('plastico', '#2a2d34', .25), tela = mI('tela', '#3a3e48'), costura = mI('costura', '#6c7280'), cromo = mI('cromo', '#c8ccd4', .8), rojoM = mI('rojo', '#c8102e', .3);
  const pz = (n, f, mat) => { const m = f(); m.name = n; m.material = mat; m.parent = cabina; m.receiveShadows = true; return m; };
  const BX = (w, h, d, x, y, z, mat, rx = 0) => { const b = pz('bx', () => B.MeshBuilder.CreateBox('bx', { width: w, height: h, depth: d }, scene), mat); b.position.set(x, y, z); b.rotation.x = rx; return b; };
  BX(1.42, .22, .42, 0, .92, .62, plastico, -.12);                   // tablero
  BX(1.36, .06, .5, 0, 1.04, .7, plastico, .18);                     // tapa del tablero
  BX(.36, .14, .16, .37, 1.06, .48, plastico, -.4);                   // capucha del tablero de instrumentos
  BX(.22, .42, .5, 0, .62, .25, plastico);                            // consola central
  BX(.05, .16, .05, 0, .9, .1, cromo).rotation.x = -.3;               // palanca
  BX(.1, .06, .1, 0, .99, .07, plastico);
  BX(.22, .05, .07, 0, 1.24, .4, plastico);                           // espejo retrovisor
  BX(1.42, .05, 1.9, 0, .32, -.2, plastico);                          // piso
  for (const [x, z] of [[.37, -.15], [-.37, -.15]]) {                  // asientos delanteros (con su franja como en el concepto)
    BX(.5, .12, .5, x, .52, z, tela); const r = BX(.5, .62, .12, x, .86, z - .27, tela, -.18); BX(.12, .6, .125, x, .86, z - .265, costura).rotation.x = -.18; BX(.3, .16, .1, x, 1.25, z - .34, tela, -.1); r.renderOutline = false;
  }
  BX(1.25, .14, .5, 0, .52, -1.0, tela); BX(1.25, .55, .12, 0, .82, -1.27, tela, -.2);   // asiento trasero
  // volante
  const volante = new B.TransformNode('volante', scene); volante.parent = cabina; volante.position.set(.37, .98, .36); volante.rotation.x = -1.1;
  const giroVol = new B.TransformNode('giroVol', scene); giroVol.parent = volante;   // el aro gira sobre su eje (la columna no)
  { const aro = B.MeshBuilder.CreateTorus('aro', { diameter: .36, thickness: .035, tessellation: 28 }, scene); aro.material = plastico; aro.parent = giroVol;
    const centro = B.MeshBuilder.CreateCylinder('cv', { diameter: .1, height: .05, tessellation: 16 }, scene); centro.material = plastico; centro.parent = giroVol;
    for (const a of [0, 2.2, 4.1]) { const r = B.MeshBuilder.CreateBox('rad', { width: .16, height: .025, depth: .03 }, scene); r.material = cromo; r.parent = giroVol; r.rotation.y = a; r.position.set(Math.cos(a) * .08, 0, -Math.sin(a) * .08); }
    const col = B.MeshBuilder.CreateCylinder('col', { diameter: .05, height: .3, tessellation: 8 }, scene); col.material = plastico; col.parent = volante; col.position.y = -.17; }
  // instrumentos (tacómetro y velocímetro) y pantalla central: lienzos que se redibujan
  const tabTex = new B.DynamicTexture('instrumentos', { width: 512, height: 192 }, scene, true), panTex = new B.DynamicTexture('pantalla', { width: 640, height: 300 }, scene, true);
  const pantallaMat = (t) => { const m = new B.StandardMaterial('pm' + t.name, scene); m.emissiveTexture = t; m.diffuseColor = new B.Color3(0, 0, 0); m.specularColor = new B.Color3(.3, .3, .3); m.disableLighting = false; m.fogEnabled = false; return m; };
  const tablero = pz('tab', () => B.MeshBuilder.CreatePlane('tab', { width: .34, height: .13 }, scene), pantallaMat(tabTex)); tablero.position.set(.37, 1.02, .56); tablero.rotation.x = -.15;
  const pantalla = pz('pan', () => B.MeshBuilder.CreatePlane('pan', { width: .3, height: .14 }, scene), pantallaMat(panTex)); pantalla.position.set(0, 1.14, .62); pantalla.rotation.x = -.2;
  BX(.33, .17, .02, 0, 1.14, .635, plastico, -.2);   // marco de la pantalla
  const dibujarInstrumentos = (kmh, rpm) => {
    const g = tabTex.getContext(); g.fillStyle = '#05070c'; g.fillRect(0, 0, 512, 192);
    const reloj = (cx, val, max, txt, marcas) => {
      g.lineWidth = 4; g.strokeStyle = '#3a4252'; g.beginPath(); g.arc(cx, 100, 78, Math.PI * .8, Math.PI * 2.2); g.stroke();
      g.strokeStyle = '#d8e4ff'; g.lineWidth = 2; for (let i = 0; i <= marcas; i++) { const a = Math.PI * .8 + i / marcas * Math.PI * 1.4; g.beginPath(); g.moveTo(cx + Math.cos(a) * 66, 100 + Math.sin(a) * 66); g.lineTo(cx + Math.cos(a) * 78, 100 + Math.sin(a) * 78); g.stroke(); }
      const a = Math.PI * .8 + Math.min(1, val / max) * Math.PI * 1.4; g.strokeStyle = '#ff3040'; g.lineWidth = 5; g.beginPath(); g.moveTo(cx, 100); g.lineTo(cx + Math.cos(a) * 70, 100 + Math.sin(a) * 70); g.stroke();
      g.fillStyle = '#ffffff'; g.font = 'bold 30px sans-serif'; g.textAlign = 'center'; g.fillText(txt, cx, 150);
    };
    reloj(110, rpm, 8, Math.round(rpm * 1000) + '', 8); reloj(400, kmh, 260, Math.round(kmh) + '', 13);
    g.fillStyle = '#7ab0ff'; g.font = 'bold 22px sans-serif'; g.fillText('km/h', 400, 182); g.fillText('rpm', 110, 182);
    g.fillStyle = '#ff3040'; g.font = 'italic bold 26px sans-serif'; g.fillText('MAZDA 2', 256, 60); tabTex.update();
  };
  let letraUlt = '?';
  const dibujarPantalla = (l, t) => {
    const g = panTex.getContext(), W = 640, H = 300;
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#0a1a3a'); gr.addColorStop(1, '#02060f'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.fillStyle = '#1d6fe8'; g.fillRect(0, 0, W, 34); g.fillStyle = '#fff'; g.font = 'bold 22px sans-serif'; g.textAlign = 'left'; g.fillText('RpXtreme · Letra', 14, 25);
    const hora = new Date(); g.textAlign = 'right'; g.fillText(String(hora.getHours()).padStart(2, '0') + ':' + String(hora.getMinutes()).padStart(2, '0'), W - 14, 25);
    g.textAlign = 'center';
    const partir = (txt, max) => { const pal = String(txt || '').split(/\s+/), lineas = []; let a = ''; for (const p of pal) { const prueba = a ? a + ' ' + p : p; if (g.measureText(prueba).width > max && a) { lineas.push(a); a = p; } else a = prueba; } if (a) lineas.push(a); return lineas.slice(0, 3); };
    if (l && l.txt) {
      g.font = 'bold 40px sans-serif'; g.fillStyle = '#ffffff'; const ls = partir(l.txt, W - 50); ls.forEach((x, i) => g.fillText(x, W / 2, 110 + i * 46 - (ls.length - 1) * 20));
      g.font = '26px sans-serif'; g.fillStyle = '#7ab0ff'; if (l.sig) g.fillText(partir(l.sig, W - 60)[0] || '', W / 2, H - 30);
    } else {
      g.font = 'bold 32px sans-serif'; g.fillStyle = '#ffffff'; g.fillText('♪  Sin letra para esta canción', W / 2, 140);
      g.font = '24px sans-serif'; g.fillStyle = '#7ab0ff'; g.fillText('Ruta Xtreme · Mazda 2', W / 2, 190);
    }
    panTex.update();
  };
  cabina.getChildMeshes().forEach(m => { alEspejo(m); });

  /* ---------- clima: lluvia y nieve (partículas que siguen a la cámara) ---------- */
  const gota = new B.DynamicTexture('gota', { width: 8, height: 64 }, scene, false);
  { const g = gota.getContext(), gr = g.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(220,235,255,.9)'); g.fillStyle = gr; g.fillRect(2, 0, 4, 64); gota.update(); gota.hasAlpha = true; }
  const copo = new B.DynamicTexture('copo', { width: 32, height: 32 }, scene, false);
  { const g = copo.getContext(), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.5, 'rgba(255,255,255,.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); copo.update(); copo.hasAlpha = true; }
  const emisor = new B.TransformNode('emisor', scene);
  const lluvia = new B.ParticleSystem('lluvia', DRIFT ? (Q.sombras ? 6500 : 3600) : (Q.sombras ? 2600 : 1400), scene);
  lluvia.particleTexture = gota; lluvia.emitter = emisor; lluvia.minEmitBox = new B.Vector3(-14, 10, 3); lluvia.maxEmitBox = new B.Vector3(14, 12, 30);
  lluvia.direction1 = new B.Vector3(-.5, -30, -14); lluvia.direction2 = new B.Vector3(.5, -34, -16); lluvia.minSize = .025; lluvia.maxSize = .04; lluvia.minScaleY = 6; lluvia.maxScaleY = 10;
  lluvia.startPositionFunction = (wm, out) => {   // nada de gotas pegadas al lente
    for (let i = 0; i < 8; i++) {   // ni pegadas al lente ni dentro del auto
      const x = rnd(-14, 14), y = rnd(8, 12), z = rnd(-8, 34);
      B.Vector3.TransformCoordinatesFromFloatsToRef(x, y, z, wm, out);
      if (!(Math.abs(x) < 2.2 && Math.abs(z) < 4) && !(Math.abs(out.x - (DRIFT ? auto.position.x : 0)) < 1.2 && Math.abs(out.z - (DRIFT ? auto.position.z : 0)) < 2.6)) return;
    }
  };
  lluvia.minLifeTime = .35; lluvia.maxLifeTime = .5; lluvia.emitRate = 0; lluvia.billboardMode = B.ParticleSystem.BILLBOARDMODE_STRETCHED; lluvia.color1 = new B.Color4(.8, .85, 1, .55); lluvia.color2 = new B.Color4(.7, .8, 1, .4); lluvia.blendMode = B.ParticleSystem.BLENDMODE_STANDARD; lluvia.start();
  const nieve = new B.ParticleSystem('nieve', 2500, scene);
  nieve.particleTexture = new B.Texture('texturas/carretera/humo.webp', scene, false, true); nieve.particleTexture.hasAlpha = true; nieve.emitter = emisor; nieve.minEmitBox = new B.Vector3(-18, 8, 4); nieve.maxEmitBox = new B.Vector3(18, 14, 40);
  nieve.startPositionFunction = (wm, out) => { for (let i = 0; i < 8; i++) { B.Vector3.TransformCoordinatesFromFloatsToRef(rnd(-18, 18), rnd(8, 14), rnd(4, 40), wm, out); if (!(Math.abs(out.x - (DRIFT ? auto.position.x : 0)) < 1.2 && Math.abs(out.z - (DRIFT ? auto.position.z : 0)) < 2.6)) return; } };
  nieve.direction1 = new B.Vector3(-1, -3, -12); nieve.direction2 = new B.Vector3(1, -4.5, -16); nieve.minSize = .06; nieve.maxSize = .16; nieve.minLifeTime = 1.6; nieve.maxLifeTime = 2.6; nieve.emitRate = 0; nieve.color1 = new B.Color4(1, 1, 1, .9); nieve.color2 = new B.Color4(.9, .95, 1, .7); nieve.blendMode = B.ParticleSystem.BLENDMODE_STANDARD; nieve.start();
  // salpicadura de las llantas con lluvia y nubecitas de polvo con los golpes fuertes
  const polvoMat = matRecorte('polvo'); polvoMat.disableLighting = true; polvoMat.diffuseColor = new B.Color3(0, 0, 0); polvoMat.emissiveTexture = polvoMat.diffuseTexture; polvoMat.emissiveColor = new B.Color3(0, 0, 0); polvoMat.transparencyMode = B.Material.MATERIAL_ALPHABLEND; polvoMat.disableDepthWrite = true;
  const polvos = Array.from({ length: 6 }, () => { const p = B.MeshBuilder.CreatePlane('polvo', { width: 3, height: 1.15 }, scene); p.material = polvoMat; p.billboardMode = B.Mesh.BILLBOARDMODE_Y; p.setEnabled(false); return { p, vida: 0 }; });
  let iPolvo = 0;
  const soplo = () => { const s = polvos[iPolvo++ % polvos.length]; s.vida = 1; s.p.setEnabled(true); s.p.position.set(rnd(-1, 1), .5, -2.6); s.p.scaling.setAll(.6); };

  // líneas de velocidad (manga) pegadas a la cámara, con los golpes de la música
  const lineasMat = matLuz('rayas-azules', '#cfe0ff'); lineasMat.alpha = .999;
  const lineas = [-1, 1].map(s => { const p = B.MeshBuilder.CreatePlane('lineas', { width: 3.4, height: 1.6 }, scene); p.material = lineasMat; p.parent = cam; p.position.set(s * 1.6, s * -.05, 2.2); p.rotation.y = s * .9; p.visibility = 0; return p; });

  /* ---------- tinta de anime: contornos en todo lo que se ve + color plano ---------- */
  let gbr = null, tinta = null;
  if (Q.sombras && !window.__sinTinta) try {
    gbr = scene.enableGeometryBufferRenderer(.75);
    B.Effect.ShadersStore.rutaTintaFragmentShader = `precision highp float; varying vec2 vUV; uniform sampler2D textureSampler, profTex, normTex; uniform vec2 px; uniform vec3 tinta; uniform float cel; uniform float fuerza; uniform float expo;
      float pr(vec2 o){ return texture2D(profTex, vUV + o * px * (1.15 + cel * .35)).r; }
      vec3 nr(vec2 o){ return texture2D(normTex, vUV + o * px * (1.1 + cel * .35)).rgb; }
      void main(){
        vec3 c = texture2D(textureSampler, vUV).rgb;
        float d = pr(vec2(0.)), e = 0.;
        if (d > 0.) {
          // laplaciano de la profundidad: cero en superficies planas (piso, muros), alto en las siluetas
          float lap = abs(pr(vec2(1, 0)) + pr(vec2(-1, 0)) - 2. * d) + abs(pr(vec2(0, 1)) + pr(vec2(0, -1)) - 2. * d);
          e = smoothstep(.018, .04, lap / max(d, .5));
          vec3 n0 = nr(vec2(0.));
          float dn = (1. - dot(n0, nr(vec2(1, 0)))) + (1. - dot(n0, nr(vec2(0, 1))));
          e = max(e, smoothstep(.55, .85, dn) * (1. - smoothstep(40., 120., d)));
        }
        // color de anime: un poco más vivo y en tonos planos
        float l = dot(c, vec3(.299, .587, .114)); c = mix(vec3(l), c, 1.04);
        if (cel > 0.) e *= 1. - smoothstep(12., 30., d);
        vec3 p = floor(c * 10. + .5) / 10.; c = mix(c, p, .2);
        if (cel > 0.) {
          float l2 = dot(c, vec3(.299, .587, .114));
          float bs = floor(l2 * 3.4) / 3.4 + .14;
          vec3 cb = c * (bs / max(l2, .02));
          c = mix(c, cb, min(.85, .55 * cel));
          float l3 = dot(c, vec3(.299, .587, .114)); c = mix(vec3(l3), c, 1. + .2 * cel);
          vec2 q = gl_FragCoord.xy / 4.; float pt = length(fract(q) - .5);
          c *= 1. - (1. - smoothstep(.18, .26, pt)) * (1. - smoothstep(.06, .16, l3)) * .0;
          e = max(e * 1.1, e);
        }
        gl_FragColor = vec4(mix(c, tinta, e * fuerza) * expo, 1.);
      }`;
    tinta = new B.PostProcess('tinta', 'rutaTinta', ['px', 'tinta', 'fuerza', 'cel', 'expo'], ['profTex', 'normTex'], 1, cam, B.Texture.BILINEAR_SAMPLINGMODE, engine);
    tinta.onApply = ef => { const iP = gbr.getTextureIndex(B.GeometryBufferRenderer.DEPTH_TEXTURE_TYPE), iN = gbr.getTextureIndex(B.GeometryBufferRenderer.NORMAL_TEXTURE_TYPE), g = gbr.getGBuffer(); ef.setTexture('profTex', g.textures[iP]); ef.setTexture('normTex', g.textures[iN]); ef.setFloat('cel', DRIFT ? .3 : 0); ef.setFloat('expo', expoFx); ef.setFloat2('px', 1 / tinta.width, 1 / tinta.height); ef.setColor3('tinta', new B.Color3(.05, .06, .12)); ef.setFloat('fuerza', .6); };
  } catch (e) { console.warn('tinta', e); gbr = null; tinta = null; }

  /* ---------- desenfoque de movimiento: barrido desde el auto hacia las orillas, como los juegos de carreras ---------- */
  let expoFx = 1;
  let mb = null, corteMB = 0; const mbCentro = new B.Vector2(.5, .55); let mbFuerza = 0;
  try {
    B.Effect.ShadersStore.rutaVelocidadFragmentShader = `precision highp float; varying vec2 vUV; uniform sampler2D textureSampler; uniform vec2 centro; uniform float fuerza, aspecto;
      void main(){
        vec2 d = vUV - centro; float r = length(d * vec2(aspecto, 1.));
        float k = fuerza * smoothstep(.1, .55, r);
        if (k < .002) { gl_FragColor = vec4(texture2D(textureSampler, vUV).rgb, 1.); return; }
        vec3 a = vec3(0.); float w = 0.;
        for (int i = 0; i < 12; i++) { float t = float(i) / 11.; float pe = 1. - t * .5; a += texture2D(textureSampler, vUV - d * k * t * .22).rgb * pe; w += pe; }
        gl_FragColor = vec4(a / w, 1.);
      }`;
    if (DRIFT && gbr) {
      // Fuji: desenfoque de verdad (como Initial D): cada pixel del mundo se barre en la dirección en que se movió en la pantalla
      // (con la profundidad y la cámara del cuadro anterior); los pixeles de los autos se compensan con su propio avance: quedan nítidos
      B.Effect.ShadersStore.rutaBarridoFragmentShader = `precision highp float; varying vec2 vUV; uniform sampler2D textureSampler, profTex;
        uniform mat4 invVista, prevVP; uniform vec2 proj; uniform vec3 autoPos, autoDelta, rivalPos, rivalDelta, autoFwd, rivalFwd; uniform float fuerza;
        float cuerpo(vec3 w, vec3 p, vec3 f){ vec3 d = w - p; float a = dot(d, f); vec3 sd = d - f * a; float y = sd.y; sd.y = 0.; float l = length(sd);
          return (1. - smoothstep(2.15, 2.6, abs(a))) * (1. - smoothstep(.95, 1.2, l)) * smoothstep(-.15, .05, y) * (1. - smoothstep(1.55, 1.85, y)); }
        float zona(vec3 w, vec3 p, vec3 f){ vec3 d = w - p; float a = dot(d, f); vec3 sd = d - f * a; return (a > -5. && a < 16. && length(sd) < 4.5) ? 1. : 0.; }
        void main(){
          float d = texture2D(profTex, vUV).r; if (d <= 0.) d = 900.;
          vec2 ndc = vUV * 2. - 1.;
          vec3 w = (invVista * vec4(ndc.x * d / proj.x, ndc.y * d / proj.y, d, 1.)).xyz;
          vec3 wp = w;
          vec3 c0 = texture2D(textureSampler, vUV).rgb; float lum = dot(c0, vec3(.3, .59, .11));
          float luz = smoothstep(.5, .8, lum);
          float ca = cuerpo(w, autoPos, autoFwd), cr = cuerpo(w, rivalPos, rivalFwd);
          if (luz > 0.) { ca = max(ca, zona(w, autoPos, autoFwd)); cr = max(cr, zona(w, rivalPos, rivalFwd)); }
          wp -= autoDelta * ca + rivalDelta * cr;
          vec4 c = prevVP * vec4(wp, 1.); vec2 puv = c.xy / c.w * .5 + .5;
          vec2 v = (vUV - puv) * fuerza * (1. - smoothstep(.85, 1., lum) * .7); float L = length(v); if (L > .075) v *= .075 / L;
          if (L < .0012) { gl_FragColor = vec4(c0, 1.); return; }
          vec3 a = vec3(0.);
          for (int i = 0; i < 14; i++) { float t = float(i) / 13. - .65; a += texture2D(textureSampler, vUV - v * t).rgb; }
          gl_FragColor = vec4(a / 14., 1.);
        }`;
      mb = new B.PostProcess('desenfoque', 'rutaBarrido', ['invVista', 'prevVP', 'proj', 'autoPos', 'autoDelta', 'rivalPos', 'rivalDelta', 'autoFwd', 'rivalFwd', 'fuerza'], ['profTex'], 1, cam, B.Texture.BILINEAR_SAMPLINGMODE, engine);
      const prevVP = B.Matrix.Identity(), prevA = new B.Vector3(), prevR = new B.Vector3(), inv = new B.Matrix(); let primero = true;
      mb.onApply = ef => {
        const iP = gbr.getTextureIndex(B.GeometryBufferRenderer.DEPTH_TEXTURE_TYPE); ef.setTexture('profTex', gbr.getGBuffer().textures[iP]);
        cam.getViewMatrix().invertToRef(inv); ef.setMatrix('invVista', inv);
        const vp = scene.getTransformMatrix(), pm = cam.getProjectionMatrix().m;
        if (primero) { prevVP.copyFrom(vp); prevA.copyFrom(auto.position); prevR.copyFrom(nodoRival.position); primero = false; }
        ef.setMatrix('prevVP', prevVP); ef.setFloat2('proj', pm[0], pm[5]);
        ef.setVector3('autoPos', auto.position); ef.setVector3('autoDelta', auto.position.subtract(prevA));
        ef.setVector3('rivalPos', nodoRival.position); ef.setVector3('rivalDelta', nodoRival.position.subtract(prevR));
        ef.setVector3('autoFwd', auto.getDirection(B.Axis.Z)); ef.setVector3('rivalFwd', nodoRival.getDirection(B.Axis.Z));
        ef.setFloat('fuerza', mbFuerza);
        prevVP.copyFrom(vp); prevA.copyFrom(auto.position); prevR.copyFrom(nodoRival.position);
      };
    } else {
      mb = new B.PostProcess('desenfoque', 'rutaVelocidad', ['centro', 'fuerza', 'aspecto'], null, 1, cam, B.Texture.BILINEAR_SAMPLINGMODE, engine);
      mb.onApply = ef => { ef.setVector2('centro', mbCentro); ef.setFloat('fuerza', mbFuerza); ef.setFloat('aspecto', mb.width / Math.max(1, mb.height)); };
    }
  } catch (e) { console.warn('desenfoque', e); mb = null; }
  /* ---------- efectos de imagen ---------- */
  let fx = null;
  try {
    fx = new B.DefaultRenderingPipeline('ruta', true, scene, [cam]);
    fx.samples = 1; fx.fxaaEnabled = true;
    fx.bloomEnabled = !!Q.bloom; fx.bloomThreshold = .82; fx.bloomWeight = .55; fx.bloomKernel = 48; fx.bloomScale = .5;
    fx.imageProcessingEnabled = true; fx.imageProcessing.toneMappingEnabled = false; fx.imageProcessing.contrast = 1.05; fx.imageProcessing.exposure = 1;
    fx.imageProcessing.vignetteEnabled = true; fx.imageProcessing.vignetteWeight = 1.6; fx.imageProcessing.vignetteColor = new B.Color4(0, 0, .05, 0);
    if (DRIFT) {
      fx.bloomEnabled = true; fx.bloomThreshold = .74; fx.bloomWeight = .85; fx.bloomKernel = 40; fx.bloomScale = .5;
      const cc = new B.ColorCurves();
      cc.globalSaturation = -6; cc.shadowsHue = 185; cc.shadowsDensity = 45; cc.shadowsSaturation = 35;
      cc.midtonesHue = 175; cc.midtonesDensity = 10; cc.midtonesSaturation = 8; cc.highlightsHue = 45; cc.highlightsDensity = 6; cc.highlightsSaturation = 10;
      fx.imageProcessing.colorCurvesEnabled = true; fx.imageProcessing.colorCurves = cc; fx.imageProcessing.contrast = 1.12;
      fx.imageProcessing.vignetteWeight = 2.2;
    }
  } catch (e) { fx = null; }

  // Yayo (maneja) y Basas (copiloto)
  const cargarGlb = n => cargarLoaders().then(() => B.SceneLoader.ImportMeshAsync('', 'modelos/ruta/', n + '.glb', scene));
  // la llanta nueva: se carga una vez, se centra y se deja de radio 1 (luego cada auto la escala a su medida)
  const LLANTA_GIRO_I = Math.PI, LLANTA_GIRO_D = 0;   // medido: el rin limpio queda hacia afuera en los dos lados
  let tplLlanta = null;
  function plantillaLlanta() {
    return tplLlanta || (tplLlanta = cargarGlb('llanta').then(rr => {
      const m = rr.meshes.find(x => x.getTotalVertices() > 0); if (!m) return null;
      m.setParent(null); m.bakeCurrentTransformIntoVertices();
      for (const x of rr.meshes) if (x !== m) x.dispose(false, false);
      m.refreshBoundingInfo(); const bb = m.getBoundingInfo().boundingBox, R = Math.max(bb.extendSize.x, bb.extendSize.y);
      m.position = bb.center.negate(); m.bakeCurrentTransformIntoVertices();
      m.scaling.setAll(1 / R); m.bakeCurrentTransformIntoVertices(); m.refreshBoundingInfo();
      const pbr = m.material; toon(pbr); pbr.directIntensity = 1.25; pbr.environmentIntensity = 0; pbr.metallic = 0; pbr.roughness = 1; pbr.specularIntensity = 0;
      if (pbr.albedoTexture) { pbr.emissiveTexture = pbr.albedoTexture; pbr.emissiveColor = new B.Color3(.3, .3, .34); }
      if (!pbr._comic) { pbr._comic = true; new Comic(pbr); }
      m.setEnabled(false);
      return m;
    }).catch(e => { console.warn('llanta', e); return null; }));
  }
  let pasajeros = null;
  // cambiar de auto: el modelo, sus medidas y quién maneja (Basas en el Matiz y el Gunther)
  function ponerAuto(nombre) {
    if (!AUTOS[nombre]) nombre = 'mazda2';
    if (nombre === autoAct) return;
    const antes = autoAct ? AUTOS[autoAct].maneja : null; autoAct = nombre; autoListo = false; llantas = [];
    cargarAuto(nombre);
    if (DRIFT) { if (!F) F = new PhysicsEnginebyClaude(pista, nombre); else F.ponerAuto(nombre); }
    if (!pasajeros || antes !== AUTOS[nombre].maneja) { if (pasajeros) pasajeros.detener(); pasajeros = crearPasajeros({ B, scene, auto, cargar: cargarGlb, toon, proyectaSombra, volante, giroVol: () => giroVol.rotation.y, fisica: DRIFT ? () => F : null, maneja: AUTOS[nombre].maneja, ancho: () => AUTOS[autoAct].ancho, cab: () => AUTOS[autoAct].cab }); }
  }
  /* ---------- estado ---------- */
  const pref = () => {
    const pre = DRIFT ? 'fuji' : 'ruta';
    try { const s = window.setting; return { auto: s(pre + 'Auto') || (DRIFT ? 'gunther' : 'mazda2'), hora: s(pre + 'Hora') || 'ciclo', clima: s(pre + 'Clima') || 'auto', toma: s(pre + 'Toma') || 'auto', centro: DRIFT ? 'amarilla' : (s('rutaCentro') || 'auto') }; }
    catch (e) { return { auto: DRIFT ? 'gunther' : 'mazda2', hora: 'ciclo', clima: 'auto', toma: 'auto', centro: 'auto' }; }
  };
  ponerAuto(pref().auto);
  let hora = 17.2, climaAct = 'despejado', climaSig = 'despejado', mezcla = 1, climaT = rnd(70, 140);
  const clima = { ...CLIMAS.despejado };
  let this_tc = 0, cuadroI = 0, vel = 25, dist = 0, toma = 'persecucion', enToma = 0, durToma = 8, tUlt = 0, sacude = 0, ladoCam = 1, lineaCentro = 'blanca', tramoCentro = 120;
  const _c = new B.Color3(), colA = new B.Color3(), colB = new B.Color3();
  const enHora = h => {
    let i = 0; while (i < HORAS.length - 2 && HORAS[i + 1][0] <= h) i++;
    const a = HORAS[i], b = HORAS[i + 1], k = suave(clamp((h - a[0]) / (b[0] - a[0]), 0, 1));
    const col = j => C(a[j]).scale(1 - k).add(C(b[j]).scale(k)), num = j => lerp(a[j], b[j], k);
    return { arriba: col(1), horizonte: col(2), sol: col(3), solK: num(4), cielo: col(5), suelo: col(6), ambK: num(7), niebla: col(8), faroles: num(9) };
  };
  let curvaCam = null, curvaS = 0, curvaHecha = false;
  function ponerToma(k) {
    toma = k; enToma = 0; durToma = rnd(6, 11); corteMB = 3; ladoCam = Math.random() < .5 ? -1 : 1; curvaHecha = false;
    if (k === 'curva' && DRIFT && F) {
      // la cámara espera en la orilla de afuera de la próxima curva cerrada (como las tomas de Initial D)
      const P = pista; let mejor = -1, km = 0;
      for (let d = 70; d < 220; d++) { const q = P.idx(F.ci + d), kk = Math.abs(P.k[q]); if (kk > km && kk > 1 / 45) { km = kk; mejor = q; } else if (mejor >= 0 && d > 70 + 40 && kk < km * .5) break; }
      if (mejor < 0) { toma = 'persecucion'; return; }
      // del lado del barranco (vista despejada, por encima del guardarriel); si los dos lados son montaña, en el acotamiento de adentro
      const afuera = P.k[mejor] > 0 ? 1 : -1, mD = mundoF ? mundoF.montana(mejor, -afuera) : 0;
      // por dentro de la curva (con barranco) mirando hacia afuera: el auto barre la curva enfrente, como en Initial D;
      // si por dentro está la montaña, el muro tapa al auto: se usa otra toma
      if (mD > .5) { toma = 'duelo'; return; }
      const lado = -afuera, sep = P.ancho[mejor] + 2.2 + Math.random() * 1.5, alto = 1.5 + Math.random() * 1.5;
      const d = lado * sep;
      curvaCam = new B.Vector3(P.x[mejor] + P.tz[mejor] * d, P.y[mejor] + alto, P.z[mejor] - P.tx[mejor] * d);
      curvaS = mejor; durToma = 30;
    }
  }

  let tCanc = 0, compilado = null;
  /* ---------- Fuji Drift: humo de las llantas y marcas en el asfalto ---------- */
  const humoR = [], aguaR = [], marcasL = [], ultMarca = [null, null]; let iMarca = 0, marcasBuf = null, marcasMalla = null;
  const mkM = new B.Matrix(), mkS = new B.Vector3(1, 1, 1), mkQ = new B.Quaternion(), mkT = new B.Vector3();
  const STEER = 1, VOLANTE = -1;   // sentidos (de la física a los modelos; el glTF trae un espejo que invierte el giro de las llantas)
  if (DRIFT) {
    humoR.push(...crearHumoPar('humoLlanta')); aguaR.push(...crearAguaPar('aguaLlanta'));
    const mm = new B.StandardMaterial('marcaLlanta', scene); mm.diffuseColor = new B.Color3(0, 0, 0); mm.emissiveColor = new B.Color3(.03, .03, .035);
    mm.specularColor = new B.Color3(0, 0, 0); mm.disableLighting = true; mm.alpha = .5; mm.zOffset = -3; mm.backFaceCulling = false;
    // las 900 marcas son una sola malla con instancias ligeras: una llamada de dibujo y nada que revisar por marca
    const mb = B.MeshBuilder.CreateGround('marcaBase', { width: .2, height: 1 }, scene); mb.material = mm; mb.isPickable = false;
    marcasBuf = new Float32Array(900 * 16); mb.thinInstanceSetBuffer('matrix', marcasBuf, 16, false); mb.thinInstanceCount = 0;
    mb.alwaysSelectAsActiveMesh = true; mb.doNotSyncBoundingInfo = true; marcasMalla = mb;
  }
  let viento = null;
  if (DRIFT) {
    const dtv = new B.DynamicTexture('rayaViento', { width: 16, height: 128 }, scene, false), g = dtv.getContext();
    const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.5, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(5, 0, 6, 128); dtv.update(); dtv.hasAlpha = true;
    viento = new B.ParticleSystem('viento', 380, scene);
    viento.particleTexture = dtv; viento.billboardMode = B.ParticleSystem.BILLBOARDMODE_STRETCHED;
    viento.minScaleX = .025; viento.maxScaleX = .05; viento.minScaleY = 2; viento.maxScaleY = 5.5; viento.minSize = viento.maxSize = 1;
    viento.minEmitBox = new B.Vector3(-9, -3.5, -2); viento.maxEmitBox = new B.Vector3(9, 4.5, 2);
    viento.color1 = new B.Color4(1, 1, 1, .5); viento.color2 = new B.Color4(.85, .92, 1, .35); viento.colorDead = new B.Color4(1, 1, 1, 0);
    viento.minLifeTime = .35; viento.maxLifeTime = .7; viento.blendMode = B.ParticleSystem.BLENDMODE_ADD; viento.emitRate = 0;
    viento.emitter = new B.Vector3(); viento.isLocal = false; viento.start();
  }
  const VIENTO_TOMAS = new Set(['persecucion', 'baja', 'dron']);
  function actualizarViento() {
    if (!viento) return;
    const atras = VIENTO_TOMAS.has(toma), k = clamp((vel - 22) / 26, 0, 1);
    viento.emitRate = atras ? 40 + k * 300 : 0;
    // nacen adelante de la cámara (pasando el auto) y vienen hacia ella
    const f = cam.getDirection(B.Axis.Z), sp = 25 + vel * 1.4;
    viento.emitter.copyFrom(cam.position).addInPlace(f.scale(30));
    viento.direction1 = f.scale(-sp).addInPlace(new B.Vector3(-1.5, -.6, -1.5)); viento.direction2 = f.scale(-sp * 1.2).addInPlace(new B.Vector3(1.5, .6, 1.5));
    viento.minEmitPower = viento.maxEmitPower = 1;
    // la caja de nacimiento va de lado a lado de la vista (no en el centro: ahí va el auto)
    viento.startPositionFunction = (wm, out) => {
      const sx = Math.random() < .5 ? -1 : 1, x = sx * (2.5 + Math.random() * 8), y = -2.5 + Math.random() * 7, z = (Math.random() - .5) * 8;
      const right = cam.getDirection(B.Axis.X), up = cam.getDirection(B.Axis.Y);
      out.copyFrom(viento.emitter).addInPlace(right.scale(x)).addInPlace(up.scale(y)).addInPlace(f.scale(z));
    };
  }
  const llantaQ = n => n.includes('DI') ? 0 : n.includes('DD') ? 1 : n.includes('TI') ? 2 : 3;
  // humo de llantas (un par por auto)
  function crearAguaPar(nom) {
    if (!DRIFT) return [];
    const tb = new B.Texture('texturas/fuji/bruma.webp', scene, false, true); tb.hasAlpha = true;
    return [0, 1].map(q => {
      const ps = new B.ParticleSystem(nom + q, 500, scene);
      ps.particleTexture = tb; ps.emitter = new B.Vector3();
      ps.minEmitBox = new B.Vector3(-.15, 0, -.15); ps.maxEmitBox = new B.Vector3(.15, .05, .15);
      ps.color1 = new B.Color4(.82, .88, .98, .5); ps.color2 = new B.Color4(.7, .78, .9, .38); ps.colorDead = new B.Color4(.7, .76, .88, 0);
      ps.addSizeGradient(0, .35); ps.addSizeGradient(.4, 1.4); ps.addSizeGradient(1, 2.6);
      ps.minLifeTime = .45; ps.maxLifeTime = .9; ps.minEmitPower = 1; ps.maxEmitPower = 1;
      ps.gravity = new B.Vector3(0, -6, 0); ps.minAngularSpeed = -1.5; ps.maxAngularSpeed = 1.5;
      ps.blendMode = B.ParticleSystem.BLENDMODE_STANDARD; ps.emitRate = 0; ps.start();
      return ps;
    });
  }
  function crearHumoPar(nom) {
    return [0, 1].map(q => {
      const ps = new B.ParticleSystem(nom + q, 700, scene, null, true);
      const th = new B.Texture('texturas/fuji/humo-hoja.webp', scene, false, true); th.hasAlpha = true;
      ps.particleTexture = th; ps.emitter = new B.Vector3();
      ps.spriteCellWidth = 256; ps.spriteCellHeight = 256; ps.startSpriteCellID = 0; ps.endSpriteCellID = 3; ps.spriteRandomStartCell = true; ps.spriteCellChangeSpeed = 0;
      ps.minEmitBox = new B.Vector3(-.2, 0, -.2); ps.maxEmitBox = new B.Vector3(.2, .1, .2);
      ps.color1 = new B.Color4(.96, .97, 1, .7); ps.color2 = new B.Color4(.84, .86, .9, .55); ps.colorDead = new B.Color4(.82, .84, .9, 0);
      ps.addSizeGradient(0, .6); ps.addSizeGradient(.3, 3.2); ps.addSizeGradient(1, 6.4);
      ps.minLifeTime = 2; ps.maxLifeTime = 3.8; ps.minEmitPower = .3; ps.maxEmitPower = 1.3;
      ps.direction1 = new B.Vector3(-1, .25, -1); ps.direction2 = new B.Vector3(1, 1, 1); ps.gravity = new B.Vector3(0, .22, 0);
      ps.minAngularSpeed = -.8; ps.maxAngularSpeed = .8; ps.blendMode = B.ParticleSystem.BLENDMODE_STANDARD; ps.emitRate = 0; ps.start();
      return ps;
    });
  }
  // pose de un auto con su física: rumbo, pendiente, peralte, suspensión, llantas en el piso, giro de ruedas
  function poseAuto(nodo, ll, Fq, radio) {
    const P = pista, i = Fq.ci, cb = Math.cos(Fq.beta);
    const grado = (P.y[P.idx(i + 3)] - P.y[P.idx(i - 3)]) / 6;
    const pitch = -Math.atan(grado) * cb - Fq.cab, roll = P.peralte[i] * cb + Fq.bal;
    const qa = B.Quaternion.RotationYawPitchRoll(Fq.yaw, pitch, roll);
    nodo.rotationQuaternion = qa;
    const mr = new B.Matrix(); qa.toRotationMatrix(mr);
    let minY = 1e9; const bajos = [];
    for (const l of ll) {
      if (!l._loc) { if (!l.parent) continue; l._p0 = l.position.clone(); const inv = B.Matrix.Invert(nodo.computeWorldMatrix(true)); l._loc = B.Vector3.TransformCoordinates(l.getAbsolutePosition(), inv); }
      const y = B.Vector3.TransformCoordinates(new B.Vector3(l._loc.x, l._loc.y - radio, l._loc.z), mr).y;
      bajos.push(y); minY = Math.min(minY, y);
    }
    if (minY > 1e8) minY = 0;
    const prom = bajos.length ? bajos.reduce((a, b) => a + b, 0) / bajos.length : minY;
    nodo.position.set(Fq.x, Fq.y - Math.max(prom, minY + .02) + Fq.alt * .2, Fq.z);   // asentado: la carrocería no flota
    nodo.computeWorldMatrix(true);
    ll.forEach((l, k) => {   // cada llanta se estira o se comprime hasta tocar el asfalto
      if (!l._p0 || bajos[k] === undefined) return;
      const d = clamp(bajos[k] - Math.max(prom, minY + .02), -.14, .16);
      l.position.copyFrom(l._p0); const pw = l.parent.computeWorldMatrix(true);
      const w = B.Vector3.TransformCoordinates(l._p0, pw); w.y -= d;
      l.position.copyFrom(B.Vector3.TransformCoordinates(w, B.Matrix.Invert(pw)));
    });
    for (const l of ll) {
      const q = l._q ?? (l._q = llantaQ(l.name));
      if (l._z0 === undefined) { l._z0 = l.rotation.z; l._y0 = l.rotation.y; }
      l.rotation.z = l._z0 + Fq.giroRueda[q];
      if (q < 2) l.rotation.y = l._y0 + Fq.delta * STEER;
    }
  }
  // humo y marcas de las llantas de atrás
  const vAtras = new B.Vector3();
  function humoMarcas(ll, Fq, humos, ult, radio, aguas, nodo) {
    // con el piso mojado las llantas avientan agua hacia atrás y arriba (más cuanto más rápido)
    if (aguas && aguas.length && nodo) {
      const f = nodo.getDirection(B.Axis.Z), v = Fq.v || 0, kA = clima.moja > .15 ? clamp((v - 4) / 18, 0, 1) * clima.moja : 0;
      vAtras.copyFrom(f).scaleInPlace(-(2 + v * .35));
      for (const a of aguas) { a.emitRate = kA * 220; a.direction1.set(vAtras.x - 1.2, 1.6 + v * .05, vAtras.z - 1.2); a.direction2.set(vAtras.x + 1.2, 3 + v * .08, vAtras.z + 1.2); }
    }
    for (const l of ll) {
      const q = l._q; if (q === undefined || q < 2) continue;
      const k = q - 2, ps = humos[k]; if (!ps) continue;
      const p = l.computeWorldMatrix(true).getTranslation(), dsl = Fq.desl[q];
      ps.emitter.set(p.x, p.y - .15, p.z);
      if (aguas && aguas[k]) aguas[k].emitter.set(p.x, p.y - radio + .08, p.z);
      ps.emitRate = clamp((dsl - 1.7) * 18, 0, 170) * (1 - clima.moja * .55);
      if (dsl > 3.2 && clima.nieve < .5) {
        const u = ult[k];
        if (!u) ult[k] = p.clone();
        else if (B.Vector3.DistanceSquared(u, p) > .5) {
          if (marcasMalla) {
            const k2 = iMarca++ % 900;
            mkT.set((u.x + p.x) / 2, (u.y + p.y) / 2 - radio + .03, (u.z + p.z) / 2);
            B.Quaternion.RotationYawPitchRollToRef(Math.atan2(p.x - u.x, p.z - u.z), 0, 0, mkQ); mkS.set(1, 1, Math.hypot(p.x - u.x, p.z - u.z) + .05);
            B.Matrix.ComposeToRef(mkS, mkQ, mkT, mkM); mkM.copyToArray(marcasBuf, k2 * 16);
            marcasMalla.thinInstanceCount = Math.min(900, Math.max(marcasMalla.thinInstanceCount, k2 + 1)); marcasMalla.thinInstanceBufferUpdated('matrix');
          }
          ult[k] = p.clone();
        }
      } else ult[k] = null;
    }
  }

  /* ---------- Fuji Drift: el rival (un duelo, como en Initial D) ---------- */
  const RIVAL_DE = { gunther: 'matiz', matiz: 'gunther', mazda2: 'gunther' };
  const nodoRival = new B.TransformNode('rival', scene);
  let rival = null, F2 = null, rivalNombre = null;
  const humoR2 = DRIFT ? crearHumoPar('humoRival') : [], aguaR2 = crearAguaPar('aguaRival'), ultMarca2 = [null, null];
  const destellosR = DRIFT ? [destello(nodoRival), destello(nodoRival)] : [];
  const interR = DRIFT ? [intermitente(nodoRival, 0), intermitente(nodoRival, 0), intermitente(nodoRival, 1), intermitente(nodoRival, 1)] : [];
  const luzRival = DRIFT ? (() => { const l = new B.SpotLight('rfaros', new B.Vector3(0, .7, 2), new B.Vector3(0, -.12, 1), 1.1, 6, scene); l.range = 34; l.parent = nodoRival; l.diffuse = C('#dfe8ff'); l.intensity = 0; return l; })() : null;
  // precalentado: un cuadro con TODO encendido (marcas, humo, faroles, lo que aún no sale) para que la tarjeta
  // compile sus shaders de una vez. Si no, se compilan cuando cada cosa aparece en la pista y el juego se atora ahí.
  function calentar() {
    if (vivo === false) return;
    const ms = scene.meshes.filter(m => m.material || m.sourceMesh);
    const est = ms.map(m => [m.isEnabled(false), m.isVisible, m.visibility, m.alwaysSelectAsActiveMesh]);
    const pasada = v => { for (const m of ms) { m.setEnabled(true); m.isVisible = true; m.visibility = v; m.alwaysSelectAsActiveMesh = true; } try { scene.render(false); } catch (e) {} };
    const E = scene.getEngine(); E.setColorWrite(false);   // no se ve: sólo compila
    try { pasada(1); pasada(.5); } finally { E.setColorWrite(true); ms.forEach((m, i) => { const e = est[i]; m.setEnabled(e[0]); m.isVisible = e[1]; m.visibility = e[2]; m.alwaysSelectAsActiveMesh = e[3]; }); }
    try { scene.render(false); } catch (e) {}
    for (const ps of scene.particleSystems) try { ps.isReady(); } catch (e) {}
  }
  function cargarRival(nombre) {
    rivalNombre = nombre; const A = AUTOS[nombre];
    F2 = new PhysicsEnginebyClaude(pista, nombre); F2.estilo = .85; F2.reiniciar(pista.idx(Math.floor(F.s) - 24));
    cargarLoaders().then(() => B.SceneLoader.ImportMeshAsync('', 'modelos/ruta/', nombre + '-vidrio.glb', scene)).then(r => {   // con sus cristales del modelo original
      if (vivo === false) { r.meshes.forEach(m => m.dispose()); return; }
      const raiz = r.meshes[0], mallas = r.meshes.filter(m => m.getTotalVertices() > 0);
      const cont = new B.TransformNode('rivalModelo', scene); raiz.parent = cont; cont.rotation.y = A.giro;
      cont.computeWorldMatrix(true); mallas.forEach(m => m.computeWorldMatrix(true));
      let mn = new B.Vector3(1e9, 1e9, 1e9), mx = mn.scale(-1);
      for (const m of mallas) { const b = m.getHierarchyBoundingVectors(true); mn = B.Vector3.Minimize(mn, b.min); mx = B.Vector3.Maximize(mx, b.max); }
      const k = A.largo / Math.max(mx.x - mn.x, mx.z - mn.z);
      cont.scaling.setAll(k); cont.position.set(-(mn.x + mx.x) / 2 * k, -mn.y * k, -(mn.z + mx.z) / 2 * k);
      cont.parent = nodoRival;
      for (const m of mallas) tratarMallaAuto(m, nombre);
      const ll = r.meshes.filter(m => /^rueda/.test(m.name)); ll.forEach(m => { if (m.rotationQuaternion) { m.rotation = m.rotationQuaternion.toEulerAngles(); m.rotationQuaternion = null; } });
      if (A.llanta) ponerLlantasNuevas(ll, A, () => true);
      // sus luces
      const fl = [-1, 1].map(sg => { const g = B.MeshBuilder.CreatePlane('rfaro', { width: .62, height: .28 }, scene); g.material = mFaro; g.parent = nodoRival; g.position.set(sg * A.faro[0], A.faro[1], A.faro[2]); g.rotation.y = Math.PI; return g; });
      const cl = [-1, 1].map(sg => { const g = B.MeshBuilder.CreatePlane('rcola', { width: .52, height: .26 }, scene); g.material = mCola; g.parent = nodoRival; g.position.set(sg * A.cola[0], A.cola[1], A.cola[2]); return g; });
      const hz = B.MeshBuilder.CreateGround('rhaz', { width: 6.5, height: 21 }, scene); hz.material = mHaz; hz.setEnabled(false); hz.parent = nodoRival; hz.position.set(0, .05, A.faro[2] + 9);
      destellosR.forEach((d, i) => d._loc.set((i ? 1 : -1) * A.faro[0], A.faro[1], A.faro[2] + .03)); ponerInter(interR, A);
      const so = contacto(nodoRival, 1.75 * A.ancho, A.largo);
      const cr = [];
      const luz = luzRival; luz.position.set(0, A.faro[1], A.faro[2] + .1);
      rival = { A, ll, fl, cl, hz, luz, cr, radio: A.rueda };
      setTimeout(calentar, 50);
    }).catch(e => console.warn('rival', e));
  }

  let calma = 0, tInter = 0;
  function moverDrift(dt, au, t) {
    if (!F) return;
    if (!F2 && autoListo) cargarRival(RIVAL_DE[autoAct] || 'gunther');
    const quiere = au.playing ? 0 : 1;   // sin música: calma
    calma += (quiere - calma) * Math.min(1, dt * (quiere ? .7 : 1.1));
    F.calma = calma; if (F2) F2.calma = calma;
    F.paso(dt); vel = F.v; dist += F.v * dt;
    // el rival no se despega ni se encima: busca ir ~18 m detrás
    if (F2) {
      let gap = F.s - F2.s; if (gap < -pista.N / 2) gap += pista.N; if (gap > pista.N / 2) gap -= pista.N;
      F2.ritmo = clamp(1 + (gap - 18) * .014, .8, 1.18);
      F2.paso(dt);
    }
    if (au.beat && (au.bass || 0) > .65) sacude = Math.min(.5, sacude + .2);   // la música todavía sacude un poco la cámara
    sacude = Math.max(0, sacude - dt * 2.2);
    poseAuto(auto, llantas, F, radioLlanta);
    giroVol.rotation.y = clamp(F.volante, -7.5, 7.5) * VOLANTE;
    humoMarcas(llantas, F, humoR, ultMarca, radioLlanta, aguaR, auto);
    if (F2 && rival) { poseAuto(nodoRival, rival.ll, F2, rival.radio); humoMarcas(rival.ll, F2, humoR2, ultMarca2, rival.radio, aguaR2, nodoRival); }
  }
  let pUlt = 0, pEf = 0, pM = 0, pT = 0;
  const perf = { n: 0, upd: 0, ren: 0 };
  function update(dt, au, t) { const tU = performance.now(); try { return update0(dt, au, t); } finally { perf.upd += performance.now() - tU; } }
  function update0(dt, au, t) {
    if (window.__perf) { const ah = performance.now(), E = scene.getEngine(), ne = Object.keys(E._compiledEffects || {}).length; if (ne !== pEf && pEf) { const ks = Object.keys(E._compiledEffects); console.warn('NUEVOS', ks.slice(pEf).map(k => k.slice(0, 40) + '…' + k.length).join(' | '), 's', F ? F.s.toFixed(0) : '-', 't', tCanc.toFixed(0), 'listo', autoListo); } if (pUlt && ah - pUlt > 45 && !window.__perfSolo) console.warn('TIRON', (ah - pUlt).toFixed(0), 'efectos+', ne - pEf, 'mallas+', scene.meshes.length - pM, 'tex+', scene.textures.length - pT, 's', F ? F.s.toFixed(0) : '-', 'v', F ? F.v.toFixed(0) : '-'); pUlt = ah; pEf = ne; pM = scene.meshes.length; pT = scene.textures.length; }
    tCanc += dt;
    const P = pref();
    if (!DRIFT) {
      // velocidad: la marca la música (80 a 240 km/h), con empujón en los golpes
      const meta = 22 + (au.level || 0) * 42 + (au.bass || 0) * 8;
      vel += (meta - vel) * Math.min(1, dt * .8);
      if (au.beat && (au.bass || 0) > .55) { sacude = Math.min(1, sacude + .5); if (Math.random() < .35) soplo(); }
      sacude = Math.max(0, sacude - dt * 2.2);
      const paso = vel * dt; dist += paso;
      // el mundo corre hacia atrás; lo que queda detrás de la cámara vuelve a aparecer al frente
      for (const p of piezas) { p.nodo.position.z -= paso; if (p.nodo.position.z < -ATRAS) { p.nodo.position.z += LARGO; if (p.renovar) p.renovar(p.nodo, false); } }
      for (const t2 of Object.values(texCamino)) t2.vOffset = (t2.vOffset + paso / ANCHO) % 1;
      texPasto.vOffset = (texPasto.vOffset + paso / 6) % 1;
      // línea central: blanca discontinua o doble amarilla, por tramos
      tramoCentro -= paso; if (tramoCentro <= 0) { tramoCentro = rnd(250, 600); lineaCentro = P.centro !== 'auto' ? P.centro : (lineaCentro === 'blanca' ? 'amarilla' : 'blanca'); camMat.diffuseTexture = texCamino[lineaCentro]; }
      // ruedas giran y el auto vibra con el bajo
      for (const r of ruedas) r.rotation.x += paso / .34;
      for (const l of llantas) l.rotation.z += paso / radioLlanta;
      giroVol.rotation.y = Math.sin(t * .7) * .06 + Math.sin(t * 2.3) * .015;
      auto.position.y = Math.sin(t * 31) * .006 * (vel / 40) + (au.bass || 0) * .025;
      auto.rotation.z = Math.sin(t * 1.3) * .006; auto.rotation.x = -(au.bass || 0) * .012;
    } else moverDrift(dt, au, t);
    if ((cuadroI = (cuadroI || 0) + 1) % 6 === 0) { if (DRIFT && F) dibujarInstrumentos(F.v * 3.6, F.rpm / 1000); else dibujarInstrumentos(vel * 3.6, 1.2 + (vel % 22) / 22 * 4 + (au.level || 0) * 1.6); }
    const l = letra(), clave = l ? l.txt + '|' + l.sig : '';
    if (clave !== letraUlt) { letraUlt = clave; dibujarPantalla(l, t); }   // las llantas del Mazda giran según la velocidad
    // hora del día
    if (P.hora === 'ciclo') hora = (hora + dt * 24 / 240) % 24;              // un día cada 4 minutos
    else if (P.hora === 'real') { const d = new Date(); hora = d.getHours() + d.getMinutes() / 60; }
    else hora = +P.hora;
    const H = enHora(hora);
    // clima (cambia solo cada uno o dos minutos, o el que elijas)
    if (P.clima !== 'auto') { if (climaSig !== P.clima) { climaAct = climaSig; climaSig = P.clima; mezcla = 0; } }
    else { climaT -= dt; if (climaT <= 0) { climaT = rnd(70, 150); climaAct = climaSig; climaSig = elegir(['despejado', 'despejado', 'nublado', 'lluvia', 'niebla', 'nieve', 'despejado']); mezcla = 0; } }
    mezcla = Math.min(1, mezcla + dt / 6);
    for (const k of Object.keys(clima)) clima[k] = lerp(CLIMAS[climaAct][k], CLIMAS[climaSig][k], suave(mezcla));
    // luces del día
    const nub = 1 - clima.gris * .55;
    const solAng = (hora - 6) / 12 * Math.PI, solY = Math.sin(solAng), solDir = new B.Vector3(Math.cos(solAng) * .7, Math.max(.12, solY), .45).normalize();
    sol.direction = solDir.scale(-1); sol.position = solDir.scale(60); if (DRIFT) sol.position.addInPlace(auto.position);
    sol.diffuse = H.sol; sol.intensity = H.solK * nub; sol.specular = H.sol;
    amb.diffuse = H.cielo; amb.groundColor = H.suelo; amb.intensity = H.ambK * (.9 + clima.gris * .25);
    Toon.I = sol.intensity + .0001;
    const noche = clamp(H.faroles, 0, 1), oscuro = clamp(1 - H.solK / .9, 0, 1);
    if (DRIFT) {
      // noche de Initial D: oscura y verde azulada (la luz la ponen los faros)
      sol.intensity *= 1 - noche * .62; amb.intensity *= 1 - noche * .7;
      amb.diffuse = B.Color3.Lerp(amb.diffuse, new B.Color3(.42, .62, .7), noche * .7); amb.groundColor = B.Color3.Lerp(amb.groundColor, new B.Color3(.05, .1, .12), noche * .8);
      Toon.I = sol.intensity + .0001;
      // el cielo pinta la luz: el ambiente toma el color del cenit, el sol el del horizonte y la intensidad sigue su brillo
      { const ta = TINTE_CIELO[cieloA], tb = TINTE_CIELO[cieloB], k = suave(cieloK);
        if (ta || tb) {
          const A2 = ta || tb, B2 = tb || ta, mx = (a, b) => a + (b - a) * k;
          const cen = new B.Color3(mx(A2.cen[0], B2.cen[0]), mx(A2.cen[1], B2.cen[1]), mx(A2.cen[2], B2.cen[2])), hor = new B.Color3(mx(A2.hor[0], B2.hor[0]), mx(A2.hor[1], B2.hor[1]), mx(A2.hor[2], B2.hor[2]));
          const lum = mx(A2.lum, B2.lum), norm = c => { const m = Math.max(c.r, c.g, c.b, .05); return c.scale(1 / m); };
          amb.diffuse = B.Color3.Lerp(amb.diffuse, norm(cen), .45); sol.diffuse = B.Color3.Lerp(sol.diffuse, B.Color3.Lerp(new B.Color3(1, 1, 1), norm(hor), .6), .5);
          sol.intensity *= clamp(.7 + lum * .75, .72, 1.12); cieloHor = hor; Toon.I = sol.intensity + .0001;
        }
      }
      // el brillo propio de muros, pasto, árboles y letreros también baja de noche (si no, el entorno se ve claro sin luz)
      if (mundoF && mundoF.mats) { const kN = 1 - noche * .78; for (const [m, e] of mundoF.mats) m.emissiveColor.copyFromFloats(e.r * kN, e.g * kN, e.b * kN); }
    }
    // cielo
    const gris = new B.Color3(.55, .58, .64).scale(.4 + H.solK * .5);
    scene.fogColor = B.Color3.Lerp(H.niebla, gris, clima.gris * .6); scene.fogDensity = clima.niebla;
    if (DRIFT && cieloHor) scene.fogColor = B.Color3.Lerp(scene.fogColor, cieloHor.scale(.8), .35);   // la niebla toma el color del horizonte del cielo
    if (DRIFT) { const nn = clamp(H.faroles, 0, 1); scene.fogColor = B.Color3.Lerp(scene.fogColor, new B.Color3(.03, .07, .09), nn * .85); scene.fogDensity = Math.max(scene.fogDensity, .0045 * nn); }
    // fondo pintado: se oscurece y se pinta del color de la hora
    const tinte = B.Color3.Lerp(new B.Color3(1, 1, 1), H.horizonte, .35).scale(.35 + H.solK * .55 * nub + .1);
    const kn = clamp(clima.niebla * 260, 0, 1);
    anilloMat.emissiveColor = B.Color3.Lerp(tinte, scene.fogColor, .18 + kn * .7); anillo.visibility = 1 - kn * .9;
    templo.material.emissiveColor = tinte;
    // cielo pintado según la hora y el clima (se cruzan en unos segundos)
    const quiero = cieloPara(hora, climaSig);   // Initial D: cielo de noche liso y oscuro
    if (quiero !== cieloB) { cieloA = cieloK > .5 ? cieloB : cieloA; cieloB = quiero; cieloK = 0; }
    { const ah = performance.now(); cieloK = Math.min(1, cieloK + Math.min(.5, (ah - (this_tc || ah)) / 1000) / 3); this_tc = ah; }   // 3 s de tiempo real
    if (climaSig === 'lluvia' && Math.random() < dt * .08) rayo = 1;   // relámpago
    rayo = Math.max(0, rayo - dt * 4);
    cieloMat.setTexture('cieloA', texCielo[cieloA]); cieloMat.setTexture('cieloB', texCielo[cieloB]); cieloMat.setFloat('mezcla', suave(cieloK)); cieloMat.setFloat('alto', .42); cieloMat.setFloat('rayo', rayo * .35);
    cieloMat.setColor3('nieblaCol', scene.fogColor); cieloMat.setFloat('nieblaK', kn);
    if (DRIFT) { const nn = clamp(H.faroles, 0, 1); if (nn > 0) { cieloMat.setColor3('nieblaCol', new B.Color3(.02, .045, .09)); cieloMat.setFloat('nieblaK', Math.max(kn, nn * .9)); } }   // cielo de Initial D: azul marino oscuro
    scene.clearColor = new B.Color4(scene.fogColor.r, scene.fogColor.g, scene.fogColor.b, 1);
    // de noche: faroles, faros del auto y su haz
    { const k = .25 + noche * .9; cabezaMat.emissiveColor.copyFromFloats(1 * k, .949 * k, .784 * k); for (const l of lamparas) { l.halo.visibility = noche; l.charco.visibility = noche * .85; } }
    faros.intensity = noche * 6 + clima.gris * 2; faros.diffuse = C('#dfe8ff');
    faroI.visibility = faroD.visibility = .25 + noche * .75; haz.visibility = noche * .9 + clima.gris * .3;
    if (DRIFT) {
      tInter += dt; const encendidas = clamp((calma - .3) / .4, 0, 1), ciclo = (tInter * 1.45) % 1, pulso = ciclo < .5 ? Math.min(1, ciclo * 14) * Math.min(1, (.5 - ciclo) * 14) : 0;
      const kI = encendidas * (window.__interFijo ? 1 : pulso) * (.75 + noche * .25);
      const verInter = (lista, nodo) => { if (!lista.length) return; const f = nodo.getDirection(B.Axis.Z), dc = cam.position.subtract(nodo.getAbsolutePosition()).normalize(), dt2 = B.Vector3.Dot(f, dc);
        lista.forEach(d => { d.visibility = kI * (d._atras ? clamp(-dt2 * 1.5 + .45, 0, 1) : clamp(dt2 * 1.5 + .45, 0, 1)); }); };
      verInter(interA, auto); if (rival) verInter(interR, nodoRival); else interR.forEach(d => d.visibility = 0);
    }
    if (DRIFT) { haz.visibility = 0; const kf = (.18 + noche * .82) * deFrente(auto); destellos.forEach(d => d.visibility = kf); conos.forEach(c => c.visibility = Math.min(1, noche * .9 + clima.gris * .5 + clima.niebla * 80) * lejosCam(c));
      if (rival) { rival.fl.forEach(g => g.visibility = .25 + noche * .75); rival.cl.forEach(g => g.visibility = .45 + noche * .55); rival.hz.visibility = 0; rival.luz.intensity = noche * 1.6 + clima.gris * .6; const k2 = (.18 + noche * .82) * deFrente(nodoRival); destellosR.forEach(d => d.visibility = k2); rival.cr.forEach(c => c.visibility = Math.min(1, noche * .9 + clima.gris * .5 + clima.niebla * 80) * lejosCam(c)); }
      else destellosR.forEach(d => d.visibility = 0); }
    colaI.visibility = colaD.visibility = .45 + noche * .55; estelas.forEach(e => e.visibility = noche * (.2 + (au.bass || 0) * .35));
    // asfalto mojado: más oscuro y con más reflejo
    camMat.diffuseColor = new B.Color3(1, 1, 1).scale(1 - clima.moja * .3);
    camMat.specularColor = new B.Color3(0, 0, 0);
    if (espejo) espejo.level = .08 + clima.moja * .32;
    if (DRIFT) {
      // con nubes la luz es difusa: las sombras se suavizan; de noche la luna casi no marca sombra
      if (sombras) sombras.setDarkness(clamp(clima.gris * .9 + noche * .35, 0, .85));
      if (mundoF && mundoF.mojar) mundoF.mojar(clima.moja, clima.lluvia, dt, noche);
    }
    lluvia.emitRate = clima.lluvia * (DRIFT ? (Q.sombras ? 6000 : 3300) : (Q.sombras ? 2400 : 1200)); nieve.emitRate = clima.nieve * 900;   // en Fuji la lluvia es densa
    // polvo y líneas de velocidad
    for (const s of polvos) if (s.vida > 0) { s.vida -= dt * 1.4; s.p.position.z -= dt * vel * .4; s.p.scaling.setAll(.5 + (1 - s.vida) * .7); s.p.visibility = Math.max(0, s.vida) * (1 - clima.moja * .6); if (s.vida <= 0) s.p.setEnabled(false); }
    const kVel = clamp((vel - 32) / 30, 0, 1);
    lineas.forEach(l => { l.visibility = DRIFT ? 0 : Math.min(.9, kVel * .45 + sacude * .5); });   // en Fuji, el viento son las rayas que vienen hacia la cámara
    lineasMat.emissiveTexture.uOffset = (lineasMat.emissiveTexture.uOffset + dt * (1 + vel / 20)) % 1;
    // cámaras
    enToma += dt;
    if (P.toma !== 'auto' && toma !== P.toma) ponerToma(P.toma);
    else if (DRIFT && P.toma === 'auto' && (enToma > durToma || (toma === 'curva' && curvaHecha))) { ponerToma(elegir((Math.random() < .3 ? ADENTRO_F : AFUERA_F).filter(k => k !== toma))); }
    else if (!DRIFT && P.toma === 'auto' && (enToma > durToma || (au.beat && (au.bass || 0) > .8 && enToma > 4))) { const kIn = Math.min(.85, .5 + tCanc / 240); ponerToma(elegir((Math.random() < kIn ? ADENTRO : AFUERA).filter(k => k !== toma))); }
    if (P.auto !== autoAct) ponerAuto(P.auto);
    // en cuanto están el auto y los personajes, se compilan de una vez los shaders de todo lo que hay
    // (si no, cada cosa se compila la primera vez que sale en cámara y el cuadro se atora)
    if (autoListo && pasajeros.listo && compilado !== autoAct) {
      compilado = autoAct;
      for (const m of scene.meshes) { const mt = m.material; if (mt && mt.forceCompilation && !m.isDisposed()) try { mt.forceCompilation(m, undefined, { useInstances: !!(m.instances && m.instances.length) }); } catch (e) {} }
    }
    if (DRIFT && mundoF && F) mundoF.actualizar(F.ci, cam, noche);
    if (DRIFT) { const k = clamp(.04 + amb.intensity * .16 + sol.intensity * .05, .04, .26); for (const m of matsAuto) m.emissiveColor.copyFromFloats(k, k, k * 1.12); }   // los autos no brillan más que la escena
    actualizarViento();
    // desenfoque: más fuerte mientras más rápido (en los cortes de cámara se apaga un momento)
    if (mb) {
      // el centro del barrido es el auto en la pantalla (adentro del auto: el frente)
      const adentro = ADENTRO.includes(toma) || ADENTRO_F.includes(toma);
      if (adentro) mbCentro.set(.5, .48);
      else { const vp = cam.viewport.toGlobal(engine.getRenderWidth(), engine.getRenderHeight()); const pp = B.Vector3.Project(auto.position.add(new B.Vector3(0, .7, 0)), B.Matrix.Identity(), scene.getTransformMatrix(), vp); mbCentro.set(clamp(pp.x / vp.width, .15, .85), clamp(1 - pp.y / vp.height, .15, .85)); }
      const cerca = adentro ? 1 : clamp((B.Vector3.Distance(cam.position, auto.position) - 3) / 5, .15, 1);   // con el auto llenando la pantalla, barrido suave
      const objetivo = corteMB > 0 ? 0 : (DRIFT ? (gbr ? clamp(vel / 38, .3, 1.3) * clamp(engine.getFps() / 50, .35, 1) : clamp((vel - 12) / 30, .15, 1.6)) : clamp((vel - 30) / 40, 0, .55)) * (adentro ? .6 : cerca) * (toma === 'curva' ? .08 : ['rueda', 'humo', 'capo'].includes(toma) ? .45 : 1);   // la cámara de la curva está quieta: no se barre
      mbFuerza += (objetivo - mbFuerza) * Math.min(1, dt * 6); if (corteMB > 0 || rescate) { mbFuerza = 0; if (corteMB > 0) corteMB--; }
    }
    pasajeros.actualizar(dt, t, au, vel);
    camara(dt, t, au);
    // el destello de los golpes va en el shader del contorno (un número, sin costo). Antes cambiaba fx.imageProcessing.exposure:
    // en Babylon eso avisa a cada material y cada uno recorre todas las mallas de la escena (~600 ms por cuadro con música)
    if (fx) { const bw = Math.round((.45 + noche * .35 + (au.bass || 0) * .25) * 50) / 50; if (fx.bloomWeight !== bw) fx.bloomWeight = bw; }
    expoFx = 1 + sacude * .08;
    tUlt = t;
  }
  const mira = new B.Vector3(), pos = new B.Vector3(), V3 = (x, y, z) => new B.Vector3(x, y, z);
  // dentro del auto la cámara no atraviesa el techo, el parabrisas ni la cajuela (cada auto tiene su medida)
  function limitarCabina(p) {
    const A = AUTOS[autoAct] || AUTOS.mazda2;
    p.y = Math.min(p.y, A.techo - .1); p.z = clamp(p.z, A.zMin, A.zMax); p.x = clamp(p.x, -.55 * A.ancho, .55 * A.ancho);
  }
  const MUNDO = new Set(['persecucion', 'baja', 'curva', 'dron', 'contra', 'lateral', 'helicoptero', 'duelo', 'rivalCapo']);
  const tmpV = new B.Vector3();
  function camara(dt, t, au) {
    const k = enToma, s = ladoCam, sh = sacude * .05;
    let fov = .9;
    if (DRIFT && F) {
      // marco del rumbo: sigue a donde va el auto (con retraso), así se ve lo cruzado del derrape
      camYaw += ((F.curso - camYaw + Math.PI * 3) % (Math.PI * 2) - Math.PI) * Math.min(1, dt * 2);
      const ap = auto.position, c = Math.cos(camYaw), sn = Math.sin(camYaw);
      const R = (v, x, y, z) => v.set(ap.x + x * c + z * sn, ap.y + y, ap.z - x * sn + z * c);
      let hecho = true;
      switch (toma) {
        case 'persecucion': R(pos, Math.sin(t * .3) * .5, 2.2, -7.6); R(mira, 0, 1, 3); fov = .9; break;
        case 'baja': R(pos, s * 1.3, .55, -5.4); R(mira, 0, .75, 2); fov = .95; break;
        case 'dron': R(pos, s * 3, 9.5, -11); R(mira, 0, 0, 4); fov = .75; break;
        case 'contra': R(pos, s * .7, 1.1, 8.5); R(mira, 0, .8, 0); fov = .8; break;
        case 'duelo': {   // detrás del rival: se ven los dos (el de adelante con su humo)
          if (!rival || !F2) { R(pos, 0, 2.2, -7.6); R(mira, 0, 1, 3); break; }
          const rp = nodoRival.position, c2 = Math.cos(F2.curso), s2 = Math.sin(F2.curso);
          pos.set(rp.x + s * 1.2 * c2 - 6.2 * s2, rp.y + 1.5, rp.z - s * 1.2 * s2 - 6.2 * c2);
          mira.set((rp.x + ap.x) / 2, (rp.y + ap.y) / 2 + .7, (rp.z + ap.z) / 2); fov = .75; break;
        }
        case 'rivalCapo': {   // desde el cofre del rival: el de adelante derrapando enfrente
          if (!rival) { R(pos, 0, 2.2, -7.6); R(mira, 0, 1, 3); break; }
          B.Vector3.TransformCoordinatesToRef(new B.Vector3(0, 1.22, .9), nodoRival.computeWorldMatrix(true), pos);
          mira.set(ap.x, ap.y + .6, ap.z); fov = .62; break;
        }
        case 'humo': R(pos, s * 2.4, .6, -5.2); R(mira, s * .3, .45, -.6); fov = .95; break;   // baja, detrás de la llanta de atrás: el humo y las marcas   // de frente: el auto viene cruzado hacia la cámara
        case 'lateral': R(pos, s * 4.4, 1.2, -.5 + Math.sin(k * .3) * 1.5); R(mira, 0, .8, .3); fov = .75; break;
        case 'helicoptero': { const a = k * .22 * s; R(pos, Math.sin(a) * 15, 8.5, Math.cos(a) * 15); R(mira, 0, .5, 0); fov = .8; break; }
        case 'curva': {
          if (!curvaCam) { hecho = false; break; }
          pos.copyFrom(curvaCam); mira.set(ap.x, ap.y + .7, ap.z);
          const dist = B.Vector3.Distance(pos, mira); fov = clamp(7 / dist, .14, .85);   // teleobjetivo que sigue al auto
          let pas = F.ci - curvaS; if (pas < -pista.N / 2) pas += pista.N; if (pas > pista.N / 2) pas -= pista.N;
          if (pas > 28) curvaHecha = true;
          break;
        }
        default: hecho = false;
      }
      if (hecho && toma !== 'curva') fov += clamp((vel - 18) / 35, 0, 1) * .24;   // a más velocidad, más abierta: se siente que vuela
      if (hecho) {
        // la cámara no entra al muro de la montaña ni baja del piso (del lado del barranco va por encima del guardarriel)
        const c0 = cercano(pista, pos.x, pos.z, toma === 'curva' ? curvaS : F.ci), i0 = c0.i, W0 = pista.ancho[i0], lado = c0.lat < 0 ? -1 : 1;
        const mont = mundoF ? mundoF.montana(i0, lado) : 1, lim = W0 + (mont > .5 ? 1.0 : 60);
        if (Math.abs(c0.lat) > lim) { const ex = Math.abs(c0.lat) - lim; pos.x -= pista.tz[i0] * lado * ex; pos.z += pista.tx[i0] * lado * ex; }
        const yR = pista.y[i0] + c0.lat * Math.sin(pista.peralte[i0]);
        pos.y = Math.max(pos.y, yR + (Math.abs(c0.lat) > W0 + .9 && mont <= .5 ? 1.25 : .35));
      }
      if (!hecho) {
        // tomas pegadas al auto (adentro, rueda, cofre, humo): en el marco del auto
        switch (toma) {
          case 'rueda': pos.set(s * 1.55, .34, 2.5); mira.set(s * .65, .33, -2); fov = 1.05; break;
          case 'capo': pos.set(0, 1.25, .6); mira.set(0, 1.05, 20); fov = 1.05; break;
          case 'interior': pos.set(.37, 1.17, -.32); mira.set(.25, 1.05, 12); fov = 1.15; break;
          case 'cabina': pos.set(-.02, 1.3, -.42); mira.set(.18, 1.04, .62); fov = 1.0; break;
          case 'yayo': case 'basas': {
            // la cabeza viene en el mundo: se lleva al marco del auto
            const w = pasajeros.cabeza(toma), cc = w ? B.Vector3.TransformCoordinates(w, B.Matrix.Invert(auto.computeWorldMatrix(true))) : new B.Vector3(toma === 'yayo' ? .37 : -.37, 1.2, -.05);
            pos.set(cc.x * .35, 1.16, .5); mira.copyFrom(cc); fov = .8; break;
          }
          case 'ambos': pos.set(0, 1.22, .6); mira.set(0, 1.0, -.3); fov = 1.15; break;
          case 'trasera': pos.set(Math.sin(k * .2) * .1, 1.3, -.85); mira.set(0, 1.0, 3); fov = 1.1; break;
          default: pos.set(0, 2.2, -7.6); mira.set(0, 1, 3);
        }
        if (ADENTRO_F.includes(toma) || toma === 'yayo' || toma === 'basas') limitarCabina(pos);
        const wm = auto.computeWorldMatrix(true);
        B.Vector3.TransformCoordinatesToRef(pos, wm, tmpV); pos.copyFrom(tmpV);
        B.Vector3.TransformCoordinatesToRef(mira, wm, tmpV); mira.copyFrom(tmpV);
      }
      if (window.__camDbg) { const d = window.__camDbg; const wm = auto.computeWorldMatrix(true); B.Vector3.TransformCoordinatesToRef(new B.Vector3(...d.pos), wm, pos); B.Vector3.TransformCoordinatesToRef(new B.Vector3(...d.mira), wm, mira); fov = d.fov || .6; }
      pos.x += (Math.random() - .5) * sh; pos.y += (Math.random() - .5) * sh;
      cam.position.copyFrom(pos); cam.setTarget(mira); cam.fov = fov - sacude * .03;
      emisor.position.copyFrom(cam.position);
      return;
    }
    switch (toma) {
      case 'persecucion': pos.set(Math.sin(t * .3) * .6, 2.1 + Math.sin(t * .5) * .15, -7.2); mira.set(0, 1, 4); break;
      case 'lateral': pos.set(s * 3.7, 1.1, -1 + Math.sin(k * .25) * 2); mira.set(0, .8, .2); fov = .75; break;
      case 'frente': pos.set(s * .9, .55, 7.5 - Math.min(2, k * .15)); mira.set(0, .8, 0); fov = .7; break;
      case 'rueda': pos.set(s * 1.55, .32, 2.6); mira.set(s * .6, .35, -2); fov = 1.05; break;
      case 'aerea': pos.set(s * 4, 14 - Math.min(5, k * .4), -10 + k * .8); mira.set(0, 0, 6); fov = .8; break;
      case 'paso': { const z = 40 - k * vel; pos.set(s * 6.5, 1.4, z > -30 ? z : -30); mira.set(0, .8, 0); fov = .7; if (z < -25) ponerToma('persecucion'); break; }   // cámara a la orilla: el auto pasa zumbando
      case 'capo': pos.set(0, 1.25, .6); mira.set(0, 1.05, 20); fov = 1.05; break;
      case 'interior': pos.set(.37, 1.17, -.32 + Math.sin(t * 9) * .004); mira.set(.25 + Math.sin(t * .2) * .4, 1.05, 12); fov = 1.15; break;   // desde el asiento del conductor
      case 'cabina': pos.set(-.02, 1.3, -.42); mira.set(.18, 1.04, .62); fov = 1.0; break;   // sobre el hombro: tablero, volante y la pantalla con la letra
      case 'yayo': { const c = pasajeros.cabeza('yayo') || V3(.37, 1.2, -.05); pos.set(c.x * .35 + Math.sin(k * .3) * .04, 1.16, .5); mira.copyFrom(c); fov = .8; break; }   // de frente a Yayo, desde el tablero
      case 'basas': { const c = pasajeros.cabeza('basas') || V3(-.37, 1.2, -.05); pos.set(c.x * .35 - Math.sin(k * .3) * .04, 1.16, .52); mira.copyFrom(c); fov = .8; break; }
      case 'ambos': pos.set(0, 1.22, .6); mira.set(0, 1.0, -.3); fov = 1.15; break;   // desde el tablero, a los dos
      case 'porro': { const pp = pasajeros.porroPos; if (pp) { pos.set(pp.x * .2, pp.y + .24, Math.min(.38, pp.z + .28)); mira.set(pp.x, pp.y + .03, pp.z); } else { pos.set(0, 1.1, .4); mira.set(0, .9, -.2); } fov = .7; break; }
      case 'trasera': pos.set(Math.sin(k * .2) * .1, 1.3, -.85); mira.set(0, 1.0, 3); fov = 1.1; break;   // desde el asiento de atrás, entre los dos
      case 'ventanilla': { const s2 = s; pos.set(s2 * 1.35, 1.15, -.35 + Math.sin(k * .25) * .15); mira.set(s2 * .37, 1.05, -.05); fov = .85; break; }   // por fuera de la ventana, al lado de uno de los dos
      case 'giro': { const a = k * .35 * s; pos.set(Math.sin(a) * 7, 1.6 + Math.sin(k * .4) * .6, Math.cos(a) * 7); mira.set(0, .7, 0); fov = .8; break; }
    }
    if (window.__camDbg) { const d = window.__camDbg; pos.set(...d.pos); mira.set(...d.mira); fov = d.fov || .6; }
    pos.x += (Math.random() - .5) * sh; pos.y += (Math.random() - .5) * sh;
    if (ADENTRO.includes(toma) && toma !== 'ventanilla') limitarCabina(pos);
    cam.position.copyFrom(pos); cam.setTarget(mira); cam.fov = fov - sacude * .04;
    emisor.position.copyFrom(cam.position);
  }

  let instr = null; try { instr = new B.SceneInstrumentation(scene); } catch (e) {}
  // resolución dinámica, con paciencia: se mide en ventanas de 2 s y sólo cambia si la caída (o la holgura)
  // se sostiene, como mucho cada 8 s y en tres escalones. Cada cambio rehace las texturas de los efectos,
  // así que cambiar seguido era justo lo que saturaba el programa.
  let escalaHW = 1, ventanaT = performance.now(), ventanaN = 0, malas = 0, buenas = 0, ultimoCambio = 0;
  const ESCALONES = [1, 1.25, 1.5, 2];
  let rescate = false, fpsVentana = 60;
  function dibujar(w, h) {
    if (canvas.width !== w || canvas.height !== h) engine.setSize(w, h, true);
    ventanaN++;
    const ahora = performance.now();
    if (ahora - ventanaT > 2000) {
      const fps = ventanaN * 1000 / (ahora - ventanaT); ventanaT = ahora; ventanaN = 0; fpsVentana = fps;
      if (fps < 40) { malas++; buenas = 0; } else if (fps > 57) { buenas++; malas = 0; } else { malas = 0; buenas = 0; }
      const k = ESCALONES.indexOf(escalaHW);
      if (ahora - ultimoCambio > 8000) {
        let nueva = escalaHW;
        if (malas >= 2 && k < ESCALONES.length - 1) nueva = ESCALONES[k + 1];
        else if (buenas >= 5 && k > 0) nueva = ESCALONES[k - 1];
        if (nueva !== escalaHW) { escalaHW = nueva; engine.setHardwareScalingLevel(escalaHW); ultimoCambio = ahora; malas = buenas = 0; }
        // modo rescate: si aun en la resolución más baja va a menos de 12 cuadros, se apagan los efectos caros
        // (contorno y desenfoque, que dibujan la escena otra vez); vuelven cuando el equipo se recupera
        const debe = escalaHW === ESCALONES[ESCALONES.length - 1] && fps < 12 ? true : (rescate && fps > 40 ? false : rescate);
        if (debe !== rescate) { rescate = debe; if (gbr) gbr.renderList = rescate ? [] : null;   /* el brillo NO se apaga: bloomEnabled rearma toda la tubería de efectos (~1 s) */ ultimoCambio = ahora; console.warn(rescate ? 'Fuji: modo rescate (efectos caros apagados)' : 'Fuji: efectos de vuelta'); }
      }
    }
    const t0 = performance.now();
    scene.render(); perf.ren += performance.now() - t0; perf.n++;
    if (window.__medir) { const ms = performance.now() - t0, ef = Object.keys(engine._compiledEffects || {}).length; window.__medir.push([+(performance.now() / 1000).toFixed(2), +ms.toFixed(1), toma, climaSig, ef, escalaHW, scene.getActiveMeshes().length, pasajeros ? pasajeros.estado : '']); }
    return canvas;
  }
  return {
    nativo: true, motor: 'babylon', ao: null,
    get listo() { return autoListo; },
    get _scene() { return scene; },
    // mediciones para optimizar: promedios por cuadro desde la última llamada
    _perfil(on) {
      if (!instr) return null;
      if (on) { instr.captureFrameTime = instr.captureRenderTime = instr.captureActiveMeshesEvaluationTime = instr.captureRenderTargetsRenderTime = instr.captureCameraRenderTime = true; perf.n = perf.upd = perf.ren = 0; return 'ok'; }
      const n = Math.max(1, perf.n), o = { cuadros: perf.n, updMs: +(perf.upd / n).toFixed(2), renderJsMs: +(perf.ren / n).toFixed(2),
        evalMallasMs: +instr.activeMeshesEvaluationTimeCounter.average.toFixed(2), rtMs: +instr.renderTargetsRenderTimeCounter.average.toFixed(2), camMs: +instr.cameraRenderTimeCounter.average.toFixed(2),
        llamadas: Math.round(instr.drawCallsCounter.average), activas: scene.getActiveMeshes().length, mallas: scene.meshes.length, materiales: scene.materials.length, texturas: scene.textures.length,
        luces: scene.lights.length, postpro: scene.postProcesses.length, rts: scene.customRenderTargets.length, w: canvas.width, h: canvas.height, escala: escalaHW };
      perf.n = perf.upd = perf.ren = 0; return o;
    },
    update, dibujar,
    set toma(k) { ponerToma(typeof k === 'string' ? k : TOMAS[k % TOMAS.length]); }, get toma() { return toma + ':' + enToma.toFixed(1); }, set _enToma(v) { enToma = v; },
    set _hora(h) { hora = h; }, get _hora() { return hora; },
    set _clima(c) { climaAct = climaSig = c; mezcla = 1; }, get _clima() { return climaSig; },
    get _F() { return F; },
    _info() { return { rescate, motor: 'Babylon.js ' + B.Engine.Version + ' (nativo)', llamadas: instr ? instr.drawCallsCounter.current : 0, fps: Math.round(engine.getFps()), escala: escalaHW, mallas: scene.getActiveMeshes().length, w: canvas.width, h: canvas.height, hora: +hora.toFixed(2), clima: climaSig, cielo: cieloA + '>' + cieloB + ':' + cieloK.toFixed(2), vel: Math.round(vel * 3.6) }; },
    get _autoListo() { return autoListo; },
    get _estadoPorro() { return pasajeros.estado; }, set _fasePorro(f) { pasajeros._fase = f; }, get _porroInfo() { return pasajeros._porroInfo; }, get _humo() { return pasajeros._humo; }, get _dedos() { return pasajeros._dedos; }, get _pasajeros() { return pasajeros.listo; },
    dispose() { vivo = false; pasajeros.detener(); try { scene.dispose(); engine.dispose(); } catch (e) {} }
  };
}
