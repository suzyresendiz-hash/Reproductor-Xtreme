/* =============================================================================
   Claudengine 3.0 · Babylon.js
   Babylon.js dibuja las escenas. Las escenas se siguen armando y moviendo con sus mismas
   piezas (posiciones, curvas, física de la carrera, cámaras), y este puente traduce cada
   cuadro lo que hay en ellas a Babylon: mallas, materiales físicos (PBR), texturas, luces,
   sombras, niebla, partículas, líneas y shaders propios. Babylon pone el dibujo y los
   efectos de imagen (brillo, tono de cine ACES, lente, oclusión ambiental, antialias).
============================================================================= */
import * as THREE from '../../vendor/three.module.min.js';

let B = null, cargando = null;
/* Babylon se carga sólo cuando se usa (pesa unos 8 MB) */
export function cargarBabylon() {
  if (B) return Promise.resolve(B);
  if (!cargando) cargando = new Promise((ok, mal) => {
    if (window.BABYLON) { B = window.BABYLON; return ok(B); }
    const s = document.createElement('script'); s.src = 'vendor/babylon/babylon.js';
    s.onload = () => { B = window.BABYLON; ok(B); }; s.onerror = () => { cargando = null; mal(new Error('No se pudo cargar Babylon.js')); };
    document.head.appendChild(s);
  });
  return cargando;
}
export const babylonListo = () => !!B;

/* el reflejo del cielo (environment) que la escena arma con PMREMGenerator: guardamos qué escena lo produjo */
const _fromScene = THREE.PMREMGenerator.prototype.fromScene;
THREE.PMREMGenerator.prototype.fromScene = function (sc, ...r) { const rt = _fromScene.call(this, sc, ...r); rt.texture.userData.fuente = { sc, id: Math.random() }; return rt; };   // se guarda siempre: el puente puede nacer después
let puenteActivo = null;

const lin2s = c => c <= .0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - .055;
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _v = new THREE.Vector3();

/* ---------------- shaders de las escenas (escritos para Three) ---------------- */
// les pongo lo que Three agrega por su cuenta, con los nombres de Babylon
const PRE_V = `precision highp float;
uniform mat4 world, view, projection, worldView; uniform vec3 cameraPosition;
#define modelMatrix world
#define viewMatrix view
#define projectionMatrix projection
#define modelViewMatrix worldView
#define normalMatrix mat3(worldView)
#ifdef INSTANCES
attribute vec4 world0; attribute vec4 world1; attribute vec4 world2; attribute vec4 world3;
#define instanceMatrix mat4(world0, world1, world2, world3)
#define USE_INSTANCING
#else
#define instanceMatrix mat4(1.)
#endif
`;
const PRE_F = `precision highp float;
uniform mat4 view; uniform vec3 cameraPosition;
#define viewMatrix view
`;
const sinIncludes = s => s.replace(/^\s*#include\s*<[^>]+>\s*$/gm, '');
// atributos que el shader usa y que la geometría trae
function atributosDe(src, geo) {
  const r = [];
  for (const k of Object.keys(geo.attributes)) if (new RegExp('\\b' + k + '\\b').test(src)) r.push(k);
  return r;
}
const NOMBRE_ATTR = { position: 'position', normal: 'normal', uv: 'uv', uv1: 'uv2', uv2: 'uv2', color: 'color' };

/* puntos (lluvia de chispas, polvo, estrellas): tamaño según la distancia, textura redonda y color por punto */
const PUNTOS_V = `precision highp float; attribute vec3 position;
#ifdef COLOR
attribute vec4 color; varying vec4 vC;
#endif
uniform mat4 worldView, projection; uniform float tam, escala;
void main(){ vec4 mv = worldView * vec4(position, 1.);
#ifdef COLOR
vC = color;
#endif
#ifdef ATENUA
gl_PointSize = tam * escala / max(.001, -mv.z);
#else
gl_PointSize = tam;
#endif
gl_Position = projection * mv; }`;
const PUNTOS_F = `precision highp float; uniform vec3 col; uniform float opac; uniform sampler2D mapa;
#ifdef COLOR
varying vec4 vC;
#endif
void main(){ vec4 c = vec4(col, opac);
#ifdef MAPA
c *= texture2D(mapa, vec2(gl_PointCoord.x, 1. - gl_PointCoord.y));
#endif
#ifdef COLOR
c.rgb *= vC.rgb;
#endif
if (c.a < .003) discard; gl_FragColor = c; }`;

/* sprites (destellos, chispazos, luces): un cuadro que mira a la cámara con su textura y su color */
const SPRITE_V = `precision highp float; attribute vec3 position; attribute vec2 uv; uniform mat4 worldViewProjection; uniform vec4 uvT; varying vec2 vU;
void main(){ vU = uv * uvT.xy + uvT.zw; gl_Position = worldViewProjection * vec4(position, 1.); }`;
const SPRITE_F = `precision highp float; uniform sampler2D mapa; uniform vec3 col; uniform float opac, conMapa, dbg; varying vec2 vU;
void main(){ if (dbg > .5) { gl_FragColor = vec4(fract(vU * 4.), 0., 1.); return; } vec4 c = vec4(col, opac); if (conMapa > .5) c *= texture2D(mapa, vU); if (c.a < .002) discard; gl_FragColor = c; }`;

/* lente de la cámara (la misma de Claudengine 2.0): turbo, aberración, gotas, destello, viñeta y grano */
export const LENTE_F = `precision highp float; varying vec2 vUV; uniform sampler2D textureSampler;
uniform float t, vel, aberr, vineta, gotas, destello, grano, aspecto;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 capa(vec2 uv, float tt){
  vec2 a = vec2(aspecto, 1.); vec2 g = uv * a * vec2(10., 4.); g.y += tt * .25;
  vec2 id = floor(g), st = fract(g) - .5; float n = h21(id), fase = fract(tt * .25 + n);
  float y = -sin(fase * 6.283 + sin(fase * 6.283) * .5) * .4; float x = (n - .5) * .7;
  float d = length((st - vec2(x, y)) * vec2(1., .6));
  float gota = smoothstep(.07, .02, d) * step(.35, n);
  float rastro = smoothstep(.04, .0, abs(st.x - x)) * smoothstep(-.05, .05, st.y - y) * smoothstep(.45, y, st.y) * step(.35, n) * .35;
  return vec2(gota, rastro);
}
void main(){
  vec2 uv = vUV, c = uv - .5;
  if (gotas > .001) { vec2 a = capa(uv, t), b = capa(uv * 1.7 + 3.1, t * 1.2); float m = max(a.x, b.x) + max(a.y, b.y); uv += c * -m * .08 * gotas + vec2(0., m * .01 * gotas); }
  vec3 col = vec3(0.);
  if (vel > .01) { for (int i = 0; i < 8; i++) { float k = 1. - float(i) * vel * .012; col += texture2D(textureSampler, .5 + (uv - .5) * k).rgb; } col /= 8.; }
  else col = texture2D(textureSampler, uv).rgb;
  float ab = aberr * dot(c, c) * 4.;
  col.r = mix(col.r, texture2D(textureSampler, uv + c * ab).r, .7);
  col.b = mix(col.b, texture2D(textureSampler, uv - c * ab).b, .7);
  col += destello * vec3(.75, .8, 1.);
  col *= 1. - vineta * smoothstep(.25, .85, length(c * vec2(1.1, 1.)));
  col *= 1. + (h21(uv * 500. + t) - .5) * grano;
  gl_FragColor = vec4(col, 1.);
}`;

export class Puente {
  constructor(opc = {}) {
    this.Q = opc.calidad || {};
    this.canvas = document.createElement('canvas'); this.canvas.width = 640; this.canvas.height = 360;
    this.engine = new B.Engine(this.canvas, false, { preserveDrawingBuffer: true, stencil: true, antialias: false, powerPreference: 'high-performance', disableWebGL2Support: false }, false);
    this.engine.disableUniformBuffers = false;
    this.escena3 = null; this.bs = null; this.objs = new Map(); this.geos = new Map(); this.mats = new Map(); this.texs = new Map();
    this.cuadro = 0; puenteActivo = this; this.kLuz = 1; this._T = {}; this.fuentes = new Map();
  }
  /* ---------- escena ---------- */
  nuevaEscena(escena3) {
    this.liberarEscena();
    const bs = this.bs = new B.Scene(this.engine);
    bs.useRightHandedSystem = true; bs.skipPointerMovePicking = true; bs.autoClear = true; bs.blockMaterialDirtyMechanism = false;
    bs.clearColor = new B.Color4(0, 0, 0, 1); bs.ambientColor = new B.Color3(0, 0, 0);
    bs.imageProcessingConfiguration.isEnabled = false;   // el tono de cine lo pone la tubería de efectos
    // cámara: usa exactamente la vista y la perspectiva de la cámara de la escena
    const cam = this.cam = new B.FreeCamera('cam', B.Vector3.Zero(), bs); cam.inputs.clear();
    this._vista = B.Matrix.Identity(); this._proy = B.Matrix.Identity();
    cam._getViewMatrix = () => this._vista; cam._isSynchronizedViewMatrix = () => false;
    cam.getProjectionMatrix = () => this._proy;
    bs.activeCamera = cam;
    this.escena3 = escena3; this.sombra = null; this.envClave = null; this.capasFx = null;
    this.armarEfectos();
  }
  liberarEscena() {
    if (this.fx) { try { this.fx.dispose(); } catch (e) {} this.fx = null; }
    if (this.ssao) { try { this.ssao.dispose(); } catch (e) {} this.ssao = null; }
    if (this.bs) this.bs.dispose();
    this.bs = null; this.objs.clear(); this.geos.clear(); this.mats.clear(); this.texs.clear(); this.fuentes.clear(); this.sombra = null;
  }
  dispose() { this.liberarEscena(); this.engine.dispose(); if (puenteActivo === this) puenteActivo = null; }

  /* ---------- efectos de imagen: brillo, ACES, antialias, lente y oclusión ambiental ---------- */
  armarEfectos() {
    const Q = this.Q, bs = this.bs;
    if (window.__sinPost) { this.fx = null; this.lente = null; return; }
    // antes que todo: un valor imposible (NaN o infinito) en un pixel no debe "encender" toda la imagen con el brillo
    this.limpiar = new B.PostProcess('limpiar', 'claLimpiar', [], null, 1, this.cam, B.Texture.BILINEAR_SAMPLINGMODE, this.engine, false, null, B.Constants.TEXTURETYPE_HALF_FLOAT);
    const fx = this.fx = new B.DefaultRenderingPipeline('claudengine', true, bs, [this.cam]);
    fx.samples = Q.msaa ? Math.min(4, Q.msaa) : 1;
    fx.fxaaEnabled = !Q.msaa;
    fx.bloomEnabled = !!Q.bloom; fx.bloomKernel = 64; fx.bloomScale = .5;
    fx.imageProcessingEnabled = true;
    const ip = fx.imageProcessing; ip.toneMappingEnabled = true; ip.toneMappingType = B.ImageProcessingConfiguration.TONEMAPPING_ACES; ip.exposure = 1; ip.contrast = 1.05;
    this.lente = null;
    if (Q.lente) {
      this.lente = new B.PostProcess('lente', 'claLente', ['t', 'vel', 'aberr', 'vineta', 'gotas', 'destello', 'grano', 'aspecto'], null, 1, this.cam, B.Texture.BILINEAR_SAMPLINGMODE, this.engine, false, null, B.Constants.TEXTURETYPE_UNSIGNED_BYTE, undefined, undefined, undefined, undefined);
      this.lente.onApply = ef => { const L = this.L || {}; ef.setFloat('t', L.t || 0); ef.setFloat('vel', L.vel || 0); ef.setFloat('aberr', L.aberr || 0); ef.setFloat('vineta', L.vineta || 0); ef.setFloat('gotas', L.gotas || 0); ef.setFloat('destello', L.destello || 0); ef.setFloat('grano', L.grano || 0); ef.setFloat('aspecto', L.aspecto || 1.6); };
    }
  }
  ponerAO(ao) {
    const quiere = !!(ao && this.Q.sombras);
    if (quiere && !this.ssao && B.SSAO2RenderingPipeline.IsSupported) {
      this.ssao = new B.SSAO2RenderingPipeline('ao', this.bs, { ssaoRatio: this.Q.escala >= 1 ? .75 : .5, blurRatio: 1 }, [this.cam], false);
      this.ssao.samples = 16; this.ssao.expensiveBlur = true; this.ssao.textureSamples = 1;
    }
    if (this.ssao) {
      if (!quiere) { this.bs.postProcessRenderPipelineManager.detachCamerasFromRenderPipeline('ao', this.cam); this.ssao.dispose(); this.ssao = null; return; }
      this.ssao.radius = (ao.radio || .4) * 2.2; this.ssao.totalStrength = (ao.fuerza ?? 1) * 1.1; this.ssao.base = .08; this.ssao.maxZ = 60; this.ssao.minZAspect = .3;
    }
  }

  /* ---------- texturas ---------- */
  tex(t) {
    if (!t) return null;
    let e = this.texs.get(t);
    const img = t.image;
    if (!img) return null;
    if (e && e.ver === t.version) { this.ajustesTex(e.bt, t); return e.bt; }
    const w = img.width || (img.data && img.width) || 1, h = img.height || 1;
    let bt = e && e.bt;
    if (t.isDataTexture || (img.data && !(img instanceof HTMLCanvasElement))) {
      if (bt) bt.dispose();
      let data = img.data;
      if (data instanceof Float32Array) data = Uint8Array.from(data, v => Math.max(0, Math.min(255, v * 255)));
      if (t.format === THREE.RedFormat || data.length === w * h) { const d4 = new Uint8Array(w * h * 4); for (let i = 0; i < w * h; i++) { d4[i * 4] = d4[i * 4 + 1] = d4[i * 4 + 2] = data[i]; d4[i * 4 + 3] = 255; } data = d4; }
      else if (data.length === w * h * 3) { const d4 = new Uint8Array(w * h * 4); for (let i = 0; i < w * h; i++) { d4[i * 4] = data[i * 3]; d4[i * 4 + 1] = data[i * 3 + 1]; d4[i * 4 + 2] = data[i * 3 + 2]; d4[i * 4 + 3] = 255; } data = d4; }
      bt = B.RawTexture.CreateRGBATexture(data, w, h, this.bs, t.generateMipmaps !== false, t.flipY, t.magFilter === THREE.NearestFilter ? B.Texture.NEAREST_SAMPLINGMODE : B.Texture.TRILINEAR_SAMPLINGMODE);
    } else if (typeof ImageBitmap !== 'undefined' && img instanceof ImageBitmap) {
      // texturas de los modelos glTF (naves): vienen como ImageBitmap
      if (!bt || bt._bmp !== img) { if (bt) bt.dispose(); bt = new B.Texture('bmp' + t.id + ':' + t.version, this.bs, t.generateMipmaps === false, !!t.flipY, B.Texture.TRILINEAR_SAMPLINGMODE, null, null, img, false); bt._bmp = img; }
    } else if (img instanceof HTMLImageElement && img.src && img.complete) {
      // imagen de archivo: Babylon la carga por su cuenta (mipmaps y tamaños no potencia de 2 bien hechos)
      if (!bt || bt._src !== img.src) { if (bt) bt.dispose(); bt = new B.Texture('img' + t.id + ':' + img.src, this.bs, t.generateMipmaps === false, !!t.flipY, t.magFilter === THREE.NearestFilter ? B.Texture.NEAREST_SAMPLINGMODE : B.Texture.TRILINEAR_SAMPLINGMODE, null, null, img, false); bt._src = img.src; }   // la imagen ya cargada, sin volver a pedirla
    } else {
      // lienzo (letreros, semáforos, texturas pintadas): DynamicTexture (es una Texture: admite repetición y desplazamiento)
      if (!bt || !bt._esDin || bt.getSize().width !== w || bt.getSize().height !== h) {
        if (bt) bt.dispose();
        bt = new B.DynamicTexture('t' + t.id, { width: w, height: h }, this.bs, t.generateMipmaps !== false, t.magFilter === THREE.NearestFilter ? B.Texture.NEAREST_SAMPLINGMODE : B.Texture.TRILINEAR_SAMPLINGMODE);
        bt._esDin = true;
      }
      try { this.engine.updateDynamicTexture(bt._texture, img, !!t.flipY, false); } catch (er) { /* aún sin dibujar */ }
    }
    bt.hasAlpha = !(img instanceof HTMLImageElement) || /\.png|\.webp/i.test(img.src || ''); bt.anisotropicFilteringLevel = Math.min(8, t.anisotropy || 4);
    this.ajustesTex(bt, t);
    this.texs.set(t, { bt, ver: t.version });
    return bt;
  }
  ajustesTex(bt, t) {
    const W = m => m === THREE.RepeatWrapping ? B.Texture.WRAP_ADDRESSMODE : m === THREE.MirroredRepeatWrapping ? B.Texture.MIRROR_ADDRESSMODE : B.Texture.CLAMP_ADDRESSMODE;
    bt.wrapU = W(t.wrapS); bt.wrapV = W(t.wrapT);
    bt.uScale = t.repeat.x; bt.vScale = t.repeat.y; bt.uOffset = t.offset.x; bt.vOffset = t.offset.y; bt.wAng = -t.rotation;
    bt.gammaSpace = t.colorSpace === THREE.SRGBColorSpace;
  }

  /* ---------- geometrías (compartidas entre mallas, como en la escena) ---------- */
  // las mallas con instancias tienen su propia copia: en Babylon el búfer de instancias vive en la geometría
  geo(g, clave = g) {
    let e = this.geos.get(clave);
    let vers = (g.index ? g.index.version * 7919 : -1) + g.drawRange.start * 31 + (g.drawRange.count === Infinity ? -7 : g.drawRange.count) * 131;
    for (const k in g.attributes) vers = vers * 31 + g.attributes[k].version | 0;
    if (e && e.vers === vers) return e.bg;
    const a = g.attributes, n = a.position.count;
    const datos = (at, comps) => {
      const arr = at.array, isz = at.itemSize, inter = at.isInterleavedBufferAttribute;
      if (!inter && isz === comps && arr instanceof Float32Array && !at.normalized) return arr;
      const out = new Float32Array(n * comps), k = at.normalized ? (arr instanceof Uint8Array ? 1 / 255 : arr instanceof Uint16Array ? 1 / 65535 : 1) : 1;
      for (let i = 0; i < n; i++) for (let c = 0; c < comps; c++) out[i * comps + c] = c < isz ? (inter ? at.getComponent(i, c) : arr[i * isz + c]) * (inter ? 1 : k) : 1;
      return out;
    };
    if (e && e.n === n && e.bg && e.idxN === (g.index ? g.index.count : n)) {
      // misma forma, otros valores (ruedas que giran, estelas, lluvia): sólo se actualizan los datos
      e.bg.updateVerticesData(B.VertexBuffer.PositionKind, datos(a.position, 3), false, false);
      if (a.normal) e.bg.updateVerticesData(B.VertexBuffer.NormalKind, datos(a.normal, 3), false, false);
      if (a.color) e.bg.updateVerticesData(B.VertexBuffer.ColorKind, datos(a.color, 4), false, false);
      if (a.uv) e.bg.updateVerticesData(B.VertexBuffer.UVKind, datos(a.uv, 2), false, false);
      for (const k of e.extra) e.bg.updateVerticesData(k, datos(a[k], a[k].itemSize), false, false);
      if (g.index && e.idxVer !== g.index.version) e.bg.setIndices(g.index.array instanceof Uint32Array ? g.index.array : Uint32Array.from(g.index.array), n, true);
      e.vers = vers; e.idxVer = g.index ? g.index.version : -1;
      e.bg.computeWorldMatrix && 0; this._limites(e.bg, g);
      return e.bg;
    }
    if (e && e.bg) e.bg.dispose();
    const bg = new B.Geometry('g' + g.id + (clave !== g ? 'i' + clave.id : ''), this.bs, undefined, true);
    const vd = new B.VertexData();
    vd.positions = datos(a.position, 3);
    if (a.normal) vd.normals = datos(a.normal, 3);
    if (a.uv) vd.uvs = datos(a.uv, 2);
    if (a.uv1 || a.uv2) vd.uvs2 = datos(a.uv1 || a.uv2, 2);
    if (a.color) vd.colors = datos(a.color, 4);
    vd.indices = g.index ? (g.index.array instanceof Uint32Array || g.index.array instanceof Uint16Array ? g.index.array : Uint32Array.from(g.index.array)) : (() => { const ix = new Uint32Array(n); for (let i = 0; i < n; i++) ix[i] = i; return ix; })();
    vd.applyToGeometry(bg, true);
    const extra = [];
    for (const k of Object.keys(a)) if (!NOMBRE_ATTR[k]) { bg.setVerticesData(k, datos(a[k], a[k].itemSize), true, a[k].itemSize); extra.push(k); }
    this._limites(bg, g);
    e = { bg, vers, n, idxN: g.index ? g.index.count : n, idxVer: g.index ? g.index.version : -1, extra };
    this.geos.set(clave, e);
    return bg;
  }
  _limites(bg, g) {
    if (!g.boundingBox) g.computeBoundingBox();
    const b = g.boundingBox; if (!b || !isFinite(b.min.x)) return;
    bg._extend = { minimum: new B.Vector3(b.min.x, b.min.y, b.min.z), maximum: new B.Vector3(b.max.x, b.max.y, b.max.z) };
  }

  /* ---------- materiales ---------- */
  color3(c, k = 1) { return new B.Color3(c.r * k, c.g * k, c.b * k); }
  mat(m, obj) {
    const v = obj.isInstancedMesh ? 1 : obj.isPoints ? 2 : obj.isLine ? 3 : obj.isSprite ? 4 : 0;
    let porTipo = this.mats.get(m); if (!porTipo) this.mats.set(m, porTipo = []);
    let e = porTipo[v];
    if (e && e.ver !== m.version) { e.bm.dispose(); e = null; }
    if (!e) { e = porTipo[v] = { bm: this.crearMat(m, obj), ver: m.version }; }
    if (e.cuadro !== this.cuadro) { e.cuadro = this.cuadro; this.sincMat(e.bm, m, obj); }
    return e.bm;
  }
  crearMat(m, obj) {
    const bs = this.bs;
    let bm;
    if (obj.isPoints && !m.isShaderMaterial) {
      const defs = []; if (obj.geometry.attributes.color && m.vertexColors) defs.push('#define COLOR'); if (m.map) defs.push('#define MAPA'); if (m.sizeAttenuation !== false) defs.push('#define ATENUA');
      bm = new B.ShaderMaterial('p' + m.id, bs, { vertexSource: PUNTOS_V, fragmentSource: PUNTOS_F }, { attributes: ['position'].concat(defs.includes('#define COLOR') ? ['color'] : []), uniforms: ['worldView', 'projection', 'tam', 'escala', 'col', 'opac'], samplers: ['mapa'], defines: defs.map(d => d.replace('#define ', '')) });
      bm.pointsCloud = true; bm._esPuntos = true;
    } else if (m.isShaderMaterial) {
      const atrs = atributosDe(m.vertexShader, obj.geometry);
      const vs = PRE_V + atrs.filter(k => !new RegExp('attribute\\s+\\w+\\s+' + k + '\\b').test(m.vertexShader)).map(k => `attribute ${['float', 'vec2', 'vec3', 'vec4'][obj.geometry.attributes[k].itemSize - 1]} ${k};`).join('\n') + '\n' + sinIncludes(m.vertexShader);
      const fs = PRE_F + sinIncludes(m.fragmentShader);
      const unis = Object.keys(m.uniforms || {}), texs = unis.filter(k => m.uniforms[k].value && m.uniforms[k].value.isTexture);
      bm = new B.ShaderMaterial('s' + m.id, bs, { vertexSource: vs, fragmentSource: fs }, { attributes: atrs, uniforms: ['world', 'view', 'projection', 'worldView', 'cameraPosition'].concat(unis.filter(k => !texs.includes(k))), samplers: texs, needAlphaBlending: !!m.transparent });
      if (obj.isPoints) bm.pointsCloud = true;
      bm._unis = unis; bm._texs = texs;
    } else if (m.isSpriteMaterial) {
      bm = new B.ShaderMaterial('sp' + m.id, bs, { vertexSource: SPRITE_V, fragmentSource: SPRITE_F }, { attributes: ['position', 'uv'], uniforms: ['worldViewProjection', 'uvT', 'col', 'opac', 'conMapa', 'dbg'], samplers: ['mapa'], needAlphaBlending: true });
      bm._esSprite = true;
    } else if (m.isMeshBasicMaterial || m.isLineBasicMaterial || m.isLineDashedMaterial || m.isPointsMaterial) {
      bm = new B.PBRMaterial('b' + m.id, bs); bm.unlit = true; bm.metallic = 0; bm.roughness = 1;
    } else {
      bm = new B.PBRMaterial('m' + m.id, bs);
      bm.maxSimultaneousLights = 8; bm.useRadianceOverAlpha = true; bm.useSpecularOverAlpha = true;
      if (m.isMeshLambertMaterial) { bm.metallic = 0; bm.roughness = 1; }
      if (m.isMeshPhongMaterial) { bm.metallic = 0; bm.roughness = Math.max(.15, 1 - (m.shininess || 30) / 120); }
      bm.forceIrradianceInFragment = true;
    }
    if (obj.isLine) bm.fillMode = obj.isLineSegments ? B.Material.LineListDrawMode : obj.isLineLoop ? B.Material.LineLoopDrawMode : B.Material.LineStripDrawMode;
    return bm;
  }
  // todo lo que la escena puede cambiar cuadro a cuadro sin "needsUpdate": colores, transparencia, mapas
  // huella barata de lo que puede cambiar en un material: si no cambió, no se toca (Babylon no recalcula nada)
  // huellas baratas: la "estructura" (texturas, modo de transparencia, caras) obliga a recompilar en Babylon;
  // los "valores" (colores, opacidad, brillo, desplazamiento de texturas) se actualizan en su lugar
  huellaE(m) {
    let h = (m.transparent ? 7 : 0) + m.blending * 13 + m.side * 17 + (m.visible ? 1 : 0) + (m.depthWrite ? 2 : 0) + (m.depthTest ? 4 : 0) + (m.alphaTest || 0) * 19 + (m.opacity < 1 ? 23 : 0);
    for (const k of ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'alphaMap', 'aoMap']) { const x = m[k]; if (x) h += (x.id + 1) * 1009; }
    return h + (this.bs.environmentTexture ? .5 : 0);
  }
  huellaV(m) {
    const c = m.color, e = m.emissive;
    let h = m.opacity * 1e3;
    if (c) h += c.r * 101 + c.g * 211 + c.b * 307;
    if (e) h += (e.r * 401 + e.g * 503 + e.b * 601) * (m.emissiveIntensity ?? 1);
    if (m.roughness !== undefined) h += m.roughness * 701 + m.metalness * 809 + (m.envMapIntensity ?? 1) * 907;
    for (const k of ['map', 'emissiveMap', 'alphaMap']) { const x = m[k]; if (x) h += x.version * 17 + x.offset.x * 1013 + x.offset.y * 1019 + x.repeat.x * 3 + x.repeat.y * 5 + x.rotation * 7; }
    if (m.size !== undefined) h += m.size * 1103;
    return h;
  }
  valoresPBR(bm, m) {
    if (m.color) bm.albedoColor.set(m.color.r, m.color.g, m.color.b);
    bm.alpha = m.opacity;
    // texturas: si el lienzo cambió se vuelve a subir (la misma textura de Babylon, sin recompilar)
    if (m.map) { const t = this.tex(m.map); if (bm.albedoTexture !== t) bm.albedoTexture = t; }
    if (m.emissiveMap) { const t = this.tex(m.emissiveMap); if (bm.emissiveTexture !== t) bm.emissiveTexture = t; }
    if (m.alphaMap) { const t = this.tex(m.alphaMap); if (bm.opacityTexture !== t) bm.opacityTexture = t; }
    if (!bm.unlit) {
      if (m.metalness !== undefined) { bm.metallic = m.metalness; bm.roughness = m.roughness; }
      const ki = m.emissiveIntensity ?? 1; if (m.emissive) bm.emissiveColor.set(m.emissive.r * ki, m.emissive.g * ki, m.emissive.b * ki); else bm.emissiveColor.set(0, 0, 0);
      bm.environmentIntensity = (m.envMapIntensity ?? 1) * (this.escena3.environmentIntensity ?? 1) * (this.bs.environmentTexture ? 1 : 0);
    }
  }
  sincMat(bm, m, obj) {
    if (!(bm instanceof B.ShaderMaterial) || bm._esSprite || bm._esPuntos) {
      const hE = this.huellaE(m), hV = this.huellaV(m) + (bm._esPuntos ? this.engine.getRenderHeight() : 0);
      if (bm._hE === hE && bm._hV === hV) return;
      if (bm._hE === hE && bm instanceof B.PBRMaterial) { bm._hV = hV; this.valoresPBR(bm, m); this._T.nVal = (this._T.nVal || 0) + 1; return; }
      if (window.__estr) { const k = m.type + ':' + m.id + ':' + (bm._hE === undefined ? 'nuevo' : (bm._hE - hE).toFixed(2)); window.__estr[k] = (window.__estr[k] || 0) + 1; }
      bm._hE = hE; bm._hV = hV; this._T.nPbr = (this._T.nPbr || 0) + 1;
    }
    const transp = !!m.transparent || m.opacity < 1 || m.blending === THREE.AdditiveBlending;
    const aditivo = m.blending === THREE.AdditiveBlending;
    bm.backFaceCulling = m.side !== THREE.DoubleSide && !obj.isSprite;
    if (m.side === THREE.BackSide) { bm.backFaceCulling = true; bm.cullBackFaces = false; } else if (bm.cullBackFaces === false) bm.cullBackFaces = true;
    if (bm instanceof B.PBRMaterial) bm.twoSidedLighting = m.side === THREE.DoubleSide;   // la cara de atrás se ilumina con su normal volteada, como en Three
    bm.disableDepthWrite = m.depthWrite === false;
    bm.depthFunction = m.depthTest === false ? B.Constants.ALWAYS : 0;
    bm.alphaMode = aditivo ? B.Engine.ALPHA_ADD : m.blending === THREE.MultiplyBlending ? B.Engine.ALPHA_MULTIPLY : B.Engine.ALPHA_COMBINE;
    bm.fogEnabled = m.fog !== false;
    if (bm._esSprite) {
      const t = m.map, bt = this.tex(t);
      bm.setFloat('dbg', window.__dbgSprite ? 1 : 0); bm.setFloat('conMapa', bt ? 1 : 0); if (bt) bm.setTexture('mapa', bt);
      bm.setVector4('uvT', t ? new B.Vector4(t.repeat.x, t.repeat.y, t.offset.x, t.offset.y) : new B.Vector4(1, 1, 0, 0));
      bm.setColor3('col', new B.Color3(m.color.r, m.color.g, m.color.b)); bm.setFloat('opac', m.opacity);
      bm.backFaceCulling = false; bm.disableDepthWrite = true; bm.needAlphaBlending = () => true;
      return;
    }
    if (bm._esPuntos) { this.unisPuntos(bm, m); bm.needAlphaBlending = () => true; return; }
    if (bm instanceof B.ShaderMaterial) { const u0 = performance.now(); this.unis(bm, m); this._T.unis = (this._T.unis || 0) + performance.now() - u0; this._T.nUnis = (this._T.nUnis || 0) + 1; bm.needAlphaBlending = transp ? () => true : () => false; return; }
    // PBR
    bm.transparencyMode = transp ? (m.alphaTest > 0 && !m.transparent ? B.PBRMaterial.PBRMATERIAL_ALPHATEST : B.PBRMaterial.PBRMATERIAL_ALPHABLEND) : (m.alphaTest > 0 ? B.PBRMaterial.PBRMATERIAL_ALPHATEST : B.PBRMaterial.PBRMATERIAL_OPAQUE);
    bm.alphaCutOff = m.alphaTest || .4;
    bm.alpha = m.opacity;
    const k = aditivo ? 1 : 1;
    if (m.color) bm.albedoColor.set(m.color.r * k, m.color.g * k, m.color.b * k);
    bm.albedoTexture = this.tex(m.map);
    if (bm.albedoTexture && (transp || m.alphaTest > 0)) bm.useAlphaFromAlbedoTexture = true;
    bm.opacityTexture = this.tex(m.alphaMap); if (bm.opacityTexture) bm.opacityTexture.getAlphaFromRGB = true;   // en Three el alphaMap es gris (canal verde)
    if (!bm.unlit) {
      bm.metallic = m.metalness ?? bm.metallic; bm.roughness = m.roughness ?? bm.roughness;
      { const ki = m.emissiveIntensity ?? 1; if (m.emissive) bm.emissiveColor.set(m.emissive.r * ki, m.emissive.g * ki, m.emissive.b * ki); else bm.emissiveColor.set(0, 0, 0); }
      bm.emissiveTexture = this.tex(m.emissiveMap);
      const nm = this.tex(m.normalMap); bm.bumpTexture = nm; if (nm) { nm.level = m.normalScale ? Math.abs(m.normalScale.x) : 1; bm.invertNormalMapX = false; bm.invertNormalMapY = m.normalMap.flipY === false; }   // como lo hace el cargador glTF de Babylon con mano derecha
      const rm = m.roughnessMap || m.metalnessMap;
      bm.metallicTexture = this.tex(rm); if (rm) { bm.useRoughnessFromMetallicTextureAlpha = false; bm.useRoughnessFromMetallicTextureGreen = !!m.roughnessMap; bm.useMetallnessFromMetallicTextureBlue = !!m.metalnessMap; }
      bm.ambientTexture = this.tex(m.aoMap); if (m.aoMap) bm.ambientTextureStrength = m.aoMapIntensity ?? 1;
      bm.environmentIntensity = (m.envMapIntensity ?? 1) * (this.escena3.environmentIntensity ?? 1) * (this.bs.environmentTexture ? 1 : 0);
      if (window.__sinMetal) { bm.metallic = 0; bm.metallicTexture = null; }
      if (window.__sinNormal) bm.bumpTexture = null;
      if (window.__invN) { bm.invertNormalMapX = window.__invN[0]; bm.invertNormalMapY = window.__invN[1]; }
      bm.directIntensity = 1; bm.specularIntensity = 1;
      if (m.isMeshPhysicalMaterial) { bm.clearCoat.isEnabled = m.clearcoat > 0; bm.clearCoat.intensity = m.clearcoat || 0; bm.clearCoat.roughness = m.clearcoatRoughness || 0; }
    }
    if (m.wireframe) bm.wireframe = true;
  }
  unis(bm, m) {
    for (const k of bm._unis) {
      const v = m.uniforms[k].value;
      if (v == null) continue;
      if (typeof v === 'number') bm.setFloat(k, v);
      else if (typeof v === 'boolean') bm.setInt(k, v ? 1 : 0);
      else if (v.isColor) bm.setColor3(k, new B.Color3(v.r, v.g, v.b));
      else if (v.isVector2) bm.setVector2(k, new B.Vector2(v.x, v.y));
      else if (v.isVector3) bm.setVector3(k, new B.Vector3(v.x, v.y, v.z));
      else if (v.isVector4) bm.setVector4(k, new B.Vector4(v.x, v.y, v.z, v.w));
      else if (v.isMatrix4) bm.setMatrix(k, B.Matrix.FromArray(v.elements));
      else if (v.isMatrix3) bm.setMatrix3x3(k, new Float32Array(v.elements));
      else if (v.isTexture) { const t = this.tex(v); if (t) bm.setTexture(k, t); }
      else if (Array.isArray(v) && typeof v[0] === 'number') bm.setFloats(k, v);
    }
    bm.setVector3('cameraPosition', this.cam.position);
  }
  unisPuntos(bm, m) {
    bm.setFloat('tam', m.size || 1); bm.setFloat('escala', this.engine.getRenderHeight() / 2);
    bm.setColor3('col', new B.Color3(m.color.r, m.color.g, m.color.b)); bm.setFloat('opac', m.opacity);
    if (m.map) { const t = this.tex(m.map); if (t) bm.setTexture('mapa', t); }
  }

  /* ---------- objetos ---------- */
  hacer(o) {
    let e = { tipo: '', bm: null, bms: null };
    const bs = this.bs;
    if (o.isMesh || o.isPoints || o.isLine) {
      const malla = new B.Mesh('o' + o.id, bs);
      malla.isPickable = false; malla.overrideMaterialSideOrientation = B.Material.CounterClockWiseSideOrientation;   // caras de enfrente como en Three (antihorario)
      e.malla = malla; e.tipo = 'malla';
      if (o.isInstancedMesh) e.inst = { ver: -1, n: -1, colVer: -1 };
    } else if (o.isSprite) {
      e.malla = B.MeshBuilder.CreatePlane('sp' + o.id, { size: 1 }, bs); e.tipo = 'sprite'; e.malla.isPickable = false;
    } else if (o.isLight) {
      e.tipo = 'luz';
      if (o.isDirectionalLight) e.luz = new B.DirectionalLight('l' + o.id, new B.Vector3(0, -1, 0), bs);
      else if (o.isPointLight) e.luz = new B.PointLight('l' + o.id, B.Vector3.Zero(), bs);
      else if (o.isSpotLight) e.luz = new B.SpotLight('l' + o.id, B.Vector3.Zero(), new B.Vector3(0, -1, 0), 1, 2, bs);
      else if (o.isHemisphereLight || o.isAmbientLight) e.luz = new B.HemisphericLight('l' + o.id, new B.Vector3(0, 1, 0), bs);
      else e.tipo = 'nada';
      if (e.luz) e.luz.falloffType = B.Light.FALLOFF_PHYSICAL;
    } else e.tipo = 'nada';
    this.objs.set(o, e);
    return e;
  }
  sincMalla(o, e) {
    const malla = e.malla, g = o.geometry, T = this._T || (this._T = {}), q0 = performance.now();
    const bg = this.geo(g, o.isInstancedMesh ? o : g); const q1 = performance.now(); T.geo = (T.geo || 0) + q1 - q0;
    if (e.bg !== bg) {
      bg.applyToMesh(malla); e.bg = bg;
      if (bg._extend) malla.setBoundingInfo(new B.BoundingInfo(bg._extend.minimum, bg._extend.maximum));
      malla.subMeshes = [];
      const total = g.index ? g.index.count : g.attributes.position.count, nv = g.attributes.position.count;
      const grupos = Array.isArray(o.material) && g.groups.length ? g.groups : null;
      if (grupos) grupos.forEach((gr, i) => new B.SubMesh(i, 0, nv, gr.start, Math.min(gr.count, total - gr.start), malla));
      else new B.SubMesh(0, 0, nv, g.drawRange.start, Math.min(g.drawRange.count, total - g.drawRange.start), malla);
      e.grupos = grupos;
    }
    // material (o varios, por grupos)
    if (Array.isArray(o.material)) {
      if (!e.multi) { e.multi = new B.MultiMaterial('mm' + o.id, this.bs); malla.material = e.multi; }
      const gs = e.grupos || [{ materialIndex: 0 }], sub = e.multi.subMaterials; let cambio = sub.length !== gs.length;
      for (let i = 0; i < gs.length; i++) { const bm = this.mat(o.material[gs[i].materialIndex || 0], o); if (sub[i] !== bm) { cambio = true; e._sub = e._sub || []; } (e._sub || (e._sub = []))[i] = bm; }
      if (cambio) e.multi.subMaterials = e._sub.slice(0, gs.length);
      e.visMat = o.material.some(m => m.visible !== false);
    } else { const bm = this.mat(o.material, o); if (malla.material !== bm) malla.material = bm; e.visMat = o.material.visible !== false; }
    const q2 = performance.now(); T.mat = (T.mat || 0) + q2 - q1;
    // colores por vértice: sólo si el material los pide
    const mt = Array.isArray(o.material) ? o.material[0] : o.material;
    malla.useVertexColors = !!(mt && mt.vertexColors && g.attributes.color);
    malla.hasVertexAlpha = !!(malla.useVertexColors && g.attributes.color.itemSize === 4);
    malla.alphaIndex = o.renderOrder || 0;
    malla.renderingGroupId = 0;
    malla.alwaysSelectAsActiveMesh = o.frustumCulled === false || o.isInstancedMesh || o.isPoints;
    // instancias (pasto, postes, luces del circuito...)
    if (e.inst) {
      const im = o.instanceMatrix, n = o.count;
      if (e.inst.ver !== im.version || e.inst.n !== n) {
        if (e.inst.n !== n) { e.inst.buf = new Float32Array(Math.max(1, n) * 16); e.inst.buf.set(im.array.subarray(0, n * 16)); malla.thinInstanceSetBuffer('matrix', e.inst.buf, 16, false); }
        else { e.inst.buf.set(im.array.subarray(0, n * 16)); malla.thinInstanceBufferUpdated('matrix'); }
        malla.thinInstanceCount = n; e.inst.ver = im.version; e.inst.n = n;
      }
      if (o.instanceColor && e.inst.colVer !== o.instanceColor.version) {
        const c = o.instanceColor.array, c4 = new Float32Array(n * 4);
        for (let i = 0; i < n; i++) { c4[i * 4] = c[i * 3]; c4[i * 4 + 1] = c[i * 3 + 1]; c4[i * 4 + 2] = c[i * 3 + 2]; c4[i * 4 + 3] = 1; }
        malla.thinInstanceSetBuffer('color', c4, 4, false); e.inst.colVer = o.instanceColor.version;
      }
    }
    const q3 = performance.now(); T.resto = (T.resto || 0) + q3 - q2; this.matriz(malla, e, o.matrixWorld.elements); T.matriz = (T.matriz || 0) + performance.now() - q3;
    malla.receiveShadows = !!o.receiveShadow;
    e.sombra = !!o.castShadow;
  }
  matriz(malla, e, el) {
    const c = e.mw;
    if (c) { let igual = true; for (let i = 0; i < 16; i++) if (c[i] !== el[i]) { igual = false; break; } if (igual) return; c.set(el); }
    else e.mw = Float32Array.from(el);
    malla.freezeWorldMatrix(B.Matrix.FromArray(el));
  }
  sincSprite(o, e) {
    const malla = e.malla; malla.material = this.mat(o.material, o);
    o.matrixWorld.decompose(_p, _q, _s);
    const cm = this.camQ, rot = o.material.rotation || 0;
    // mira siempre a la cámara, con su tamaño y su giro
    _m.makeRotationZ(rot).premultiply(_m.clone().makeRotationFromQuaternion(cm));
    _m.scale(_v.set(_s.x, _s.y, 1)); _m.setPosition(_p.x - (o.center.x - .5) * 0, _p.y, _p.z);
    malla.freezeWorldMatrix(B.Matrix.FromArray(_m.elements));
    malla.alphaIndex = o.renderOrder || 0; malla.alwaysSelectAsActiveMesh = false;
    e.visMat = o.material.visible !== false;
  }
  sincLuz(o, e) {
    const L = e.luz, k = o.intensity;
    o.getWorldPosition(_p);
    L.diffuse = this.color3(o.color); L.specular = this.color3(o.color);
    if (o.isDirectionalLight) {
      o.target.getWorldPosition(_v); const d = _v.sub(_p).normalize();
      L.direction.set(d.x, d.y, d.z); L.position.set(_p.x, _p.y, _p.z); L.intensity = k * this.kLuz;
      if (o.castShadow && this.Q.sombras) this.sombras(o, L);
    } else if (o.isPointLight || o.isSpotLight) {
      L.position.set(_p.x, _p.y, _p.z); L.intensity = k * this.kLuz;
      L.range = o.distance > 0 ? o.distance : Number.MAX_VALUE;
      if (o.isSpotLight) { o.target.getWorldPosition(_v); const d = _v.sub(_p).normalize(); L.direction.set(d.x, d.y, d.z); L.angle = o.angle * 2; L.innerAngle = o.angle * 2 * (1 - (o.penumbra || 0)); }
    } else if (o.isHemisphereLight) { L.groundColor = this.color3(o.groundColor); L.intensity = k * this.kLuz; L.specular = B.Color3.Black(); }
    else if (o.isAmbientLight) { L.groundColor = this.color3(o.color); L.intensity = k * this.kLuz; L.specular = B.Color3.Black(); }
    L.setEnabled(k > 0);
  }
  sombras(o, L) {
    const Q = this.Q;
    if (!this.sombra || this.sombra.getLight() !== L) {
      if (this.sombra) this.sombra.dispose();
      const sg = this.sombra = new B.ShadowGenerator(Math.min(Q.sombras, 4096), L, true);
      sg.usePercentageCloserFiltering = true; sg.filteringQuality = Q.sombras >= 2048 ? B.ShadowGenerator.QUALITY_HIGH : B.ShadowGenerator.QUALITY_MEDIUM;
      sg.transparencyShadow = false; sg.forceBackFacesOnly = false;
      L.autoUpdateExtends = false; L.autoCalcShadowZBounds = false;
    }
    const sc = o.shadow.camera, sg = this.sombra;
    L.orthoLeft = sc.left; L.orthoRight = sc.right; L.orthoTop = sc.top; L.orthoBottom = sc.bottom;
    L.shadowMinZ = sc.near; L.shadowMaxZ = sc.far;
    sg.bias = Math.max(.00005, -o.shadow.bias * .5 + .0002); sg.normalBias = (o.shadow.normalBias || 0) * .5;
  }

  /* el cielo que la escena usa para sus reflejos: Babylon lo vuelve a dibujar en un cubo y lo filtra para el PBR */
  capturarFuente(sc) { return { sc, id: Math.random() }; }
  ponerEntorno() {
    const env = this.escena3.environment, f = env && env.userData && env.userData.fuente;
    const clave = f ? f.id : null;
    if (clave === this.envClave) return;
    this.envClave = clave;
    if (this.sonda) { this.sonda.dispose(); this.sonda = null; }
    (this._envMallas || []).forEach(m => m.dispose()); this._envMallas = [];
    if (!f || window.__sinSonda) { this.bs.environmentTexture = null; return; }
    // convierte la escenita del cielo a mallas propias (invisibles para la cámara)
    const lista = [];
    f.sc.updateMatrixWorld(true);
    f.sc.traverse(o => {
      if (!(o.isMesh || o.isPoints) || !o.visible) return;
      const e = { malla: new B.Mesh('env' + o.id, this.bs) }; e.malla.isPickable = false; e.malla.overrideMaterialSideOrientation = B.Material.CounterClockWiseSideOrientation;
      const bg = this.geo(o.geometry); bg.applyToMesh(e.malla);
      e.malla.material = this.mat(Array.isArray(o.material) ? o.material[0] : o.material, o);
      e.malla.freezeWorldMatrix(B.Matrix.FromArray(o.matrixWorld.elements)); e.malla.alwaysSelectAsActiveMesh = true;
      lista.push(e.malla);
    });
    this._envMallas = lista;
    const sonda = this.sonda = new B.ReflectionProbe('cielo', 128, this.bs, true, true);
    sonda.position = new B.Vector3(0, 0, 0); sonda.refreshRate = B.RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
    sonda.renderList.push(...lista);
    sonda.cubeTexture.activeCamera = null;
    // la cámara normal no ve estas mallas; la sonda sí
    // sólo existen mientras la sonda dibuja el cubo; la cámara nunca las ve
    lista.forEach(m => m.setEnabled(false));
    sonda.cubeTexture.onBeforeRenderObservable.add(() => lista.forEach(m => m.setEnabled(true)));
    sonda.cubeTexture.onAfterRenderObservable.add(() => lista.forEach(m => m.setEnabled(false)));
    this.bs.environmentTexture = sonda.cubeTexture;
    sonda.cubeTexture.realTimeFiltering = true; sonda.cubeTexture.realTimeFilteringQuality = B.Constants.TEXTURE_FILTERING_QUALITY_MEDIUM;
  }

  /* ---------- un cuadro ---------- */
  render(escena3, cam3, w, h, act) {
    if (!this.bs || escena3 !== this.escena3) this.nuevaEscena(escena3);
    if (this.canvas.width !== w || this.canvas.height !== h) this.engine.setSize(w, h, true);   // los efectos rehacen sus texturas al nuevo tamaño
    const bs = this.bs;
    escena3.updateMatrixWorld(); if (cam3.parent === null) cam3.updateMatrixWorld();
    cam3.updateProjectionMatrix && 0;
    // cámara idéntica
    this._vista = B.Matrix.FromArray(cam3.matrixWorldInverse.elements);
    this._proy = B.Matrix.FromArray(cam3.projectionMatrix.elements);
    cam3.getWorldPosition(_p); this.cam.position.set(_p.x, _p.y, _p.z); this.cam._globalPosition.copyFrom(this.cam.position);
    cam3.getWorldQuaternion(_q); this.camQ = _q.clone();
    this.cam.minZ = cam3.near; this.cam.maxZ = cam3.far; this.cam.fov = (cam3.fov || 60) * Math.PI / 180;
    // niebla y fondo
    const f = escena3.fog;
    if (f && f.isFogExp2) { bs.fogMode = B.Scene.FOGMODE_EXP2; bs.fogDensity = f.density; }
    else if (f && f.isFog) { bs.fogMode = B.Scene.FOGMODE_LINEAR; bs.fogStart = f.near; bs.fogEnd = f.far; }
    else bs.fogMode = B.Scene.FOGMODE_NONE;
    if (f) bs.fogColor = new B.Color3(f.color.r, f.color.g, f.color.b);
    const fondo = escena3.background;
    if (fondo && fondo.isColor) bs.clearColor = new B.Color4(fondo.r, fondo.g, fondo.b, 1); else bs.clearColor = new B.Color4(0, 0, 0, 1);
    this.ponerEntorno();
    // recorrer la escena: lo visible se sincroniza, lo demás se apaga
    const vistos = this._vistos || (this._vistos = new Set()); vistos.clear();
    this.cuadro++; const casters = [], t0 = performance.now();
    const visitar = (o, vis) => {
      vis = vis && o.visible && !(window.__ocultar && window.__ocultar(o));
      let e = this.objs.get(o);
      if (o !== escena3 && (o.isMesh || o.isPoints || o.isLine || o.isSprite || o.isLight)) {
        if (!vis) { if (e) { if (e.malla) e.malla.setEnabled(false); if (e.luz) e.luz.setEnabled(false); } }
        else {
          if (!e) e = this.hacer(o);
          vistos.add(o);
          if (e.tipo === 'malla') { this.sincMalla(o, e); e.malla.setEnabled(e.visMat); if (e.sombra) casters.push(e.malla); }
          else if (e.tipo === 'sprite') { this.sincSprite(o, e); e.malla.setEnabled(e.visMat); }
          else if (e.tipo === 'luz') this.sincLuz(o, e);
        }
      }
      if (vis) for (const c of o.children) visitar(c, vis);
      else for (const c of o.children) apagar(c);
    };
    const apagar = o => { const e = this.objs.get(o); if (e) { if (e.malla) e.malla.setEnabled(false); if (e.luz) e.luz.setEnabled(false); } for (const c of o.children) apagar(c); };
    visitar(escena3, true);
    this.msSinc = (this.msSinc || 0) * .9 + (performance.now() - t0) * .1;
    if (this.sombra) {
      const rl = this.sombra.getShadowMap().renderList; rl.length = 0; for (const m of casters) rl.push(m);
    }
    // lo que ya no está en la escena se suelta (cada 2 s)
    if (this.cuadro % 120 === 0) {
      const enEscena = new Set(); escena3.traverse(o => enEscena.add(o));
      for (const [o, e] of this.objs) if (!enEscena.has(o)) { if (e.malla) e.malla.dispose(false, false); if (e.luz) e.luz.dispose(); if (e.multi) e.multi.dispose(); this.objs.delete(o); }
    }
    // efectos
    const fx = this.fx;
    if (fx) {
      const b = act.bloom || { fuerza: .35, radio: .4, umbral: .88 };
      fx.bloomWeight = Math.min(1.6, b.fuerza * 1.1); fx.bloomThreshold = b.umbral; fx.bloomKernel = Math.round(32 + b.radio * 96);
      if (fx.imageProcessing) { fx.imageProcessing.toneMappingEnabled = !!act.tono; fx.imageProcessing.exposure = act.expo || 1; }
    }
    this.L = act.lente ? Object.assign({}, act.lente, { grano: .03, aspecto: w / h, t: performance.now() / 1000 }) : { aspecto: w / h, t: 0 };
    this.ponerAO(act.ao);
    const dbg = window.__fx; if (dbg && fx) { if ('bloom' in dbg) fx.bloomEnabled = dbg.bloom; if ('ip' in dbg) fx.imageProcessingEnabled = dbg.ip; if (this.lente && 'lente' in dbg) this.lente.enabled = dbg.lente; if ('limpiar' in dbg) this.limpiar.enabled = dbg.limpiar; }
    const t1 = performance.now(); bs.render(); this.msDibujo = (this.msDibujo || 0) * .9 + (performance.now() - t1) * .1;
    return this.canvas;
  }
  /* depuración: qué objeto de la escena se ve en ese punto (0..1) */
  _quien(fx, fy) {
    const w = this.engine.getRenderWidth(), h = this.engine.getRenderHeight();
    const r = this.bs.multiPick(fx * w, fy * h, m => m.isEnabled() && m.isVisible) || [];
    const porMalla = new Map(); for (const [o, e] of this.objs) if (e.malla) porMalla.set(e.malla, o);
    r.sort((a, b) => a.distance - b.distance);
    return r.slice(0, 6).map(p => { const o = porMalla.get(p.pickedMesh), m = o && (Array.isArray(o.material) ? o.material[0] : o.material); return [p.pickedMesh.name, o && o.name, o && o.type, m && m.type, m && m.transparent, m && m.opacity, m && m.blending, m && m.color && m.color.getHexString(), m && m.side, o && o.renderOrder, +p.distance.toFixed(1), o && o.geometry && o.geometry.type]; });
  }
  /* depuración: dibuja cada objeto con un color único y dice cuál quedó en ese pixel */
  async _idPixel(fx, fy) {
    const inv = new Map(); for (const [o, e] of this.objs) if (e.malla) inv.set(e.malla, o);
    const lista = this.bs.meshes.filter(m => m.isEnabled() && m.isVisible && m.material && m.getTotalVertices() > 0), W = 320, H = 180;
    if (!this._idMat) this._idMat = new B.ShaderMaterial('idm', this.bs, { vertexSource: `precision highp float; attribute vec3 position; uniform mat4 world, viewProjection;
#ifdef INSTANCES
attribute vec4 world0; attribute vec4 world1; attribute vec4 world2; attribute vec4 world3;
#endif
void main(){ mat4 w = world;
#ifdef INSTANCES
w = world * mat4(world0, world1, world2, world3);
#endif
gl_Position = viewProjection * w * vec4(position, 1.); gl_PointSize = 4.; }`, fragmentSource: `precision highp float; uniform vec3 idc; void main(){ gl_FragColor = vec4(idc, 1.); }` }, { attributes: ['position'], uniforms: ['world', 'viewProjection', 'idc'] });
    const idm = this._idMat; idm.backFaceCulling = false;
    const antes = new Map(), obs = [];
    const rtt = new B.RenderTargetTexture('id', { width: W, height: H }, this.bs, false); rtt.activeCamera = this.cam; rtt.clearColor = new B.Color4(0, 0, 0, 1);
    lista.forEach((m, i) => { antes.set(m, m.material); m.material = idm; const c = new B.Color3(((i + 1) & 255) / 255, (((i + 1) >> 8) & 255) / 255, 0); obs.push([m, m.onBeforeRenderObservable.add(() => idm.setColor3('idc', c))]); rtt.renderList.push(m); });
    for (let k = 0; k < 4; k++) { rtt.render(); await new Promise(r => setTimeout(r, 150)); }
    const px = await rtt.readPixels();
    lista.forEach(m => m.material = antes.get(m)); obs.forEach(([m, o]) => m.onBeforeRenderObservable.remove(o)); rtt.dispose();
    const x = Math.floor(fx * W), y = Math.floor((1 - fy) * H), k = (y * W + x) * 4, id = px[k] + px[k + 1] * 256 - 1;
    const m = lista[id]; if (!m) return ['nada', px[k], px[k + 1], px[k + 2]];
    const o = inv.get(m), mt = o && (Array.isArray(o.material) ? o.material[0] : o.material);
    return [m.name, o && o.id, o && o.type, o && o.name, mt && mt.type, mt && mt.color && mt.color.getHexString(), o && o.parent && o.parent.name, o && o.geometry && o.geometry.boundingSphere && Math.round(o.geometry.boundingSphere.radius), m.getWorldMatrix().m.slice(12, 15).map(v => Math.round(v)), m.getWorldMatrix().m[0]];
  }
  info() {
    const i = this.engine._drawCalls ? this.engine._drawCalls.current : 0;
    let tri = 0; if (this.bs) for (const m of this.bs.getActiveMeshes().data) if (m && m.getTotalIndices) tri += m.getTotalIndices() / 3 * Math.max(1, m.thinInstanceCount || 1);
    const T = this._T || {}, P0 = this._Tp || {}, n = Math.max(1, this.cuadro - (this._cp || 0)); const Td = Object.fromEntries(Object.entries(T).map(([k, v]) => [k, +((v - (P0[k] || 0)) / n).toFixed(2)])); this._Tp = { ...T }; this._cp = this.cuadro; return { T: Td, msSinc: +(this.msSinc || 0).toFixed(2), msDibujo: +(this.msDibujo || 0).toFixed(2), llamadas: i, triangulos: Math.round(tri), mallas: this.bs ? this.bs.getActiveMeshes().length : 0, objetos: this.objs.size };
  }
}
export function registrarShaders() {
  B.Effect.ShadersStore.claLimpiarFragmentShader = `precision highp float; varying vec2 vUV; uniform sampler2D textureSampler;
    void main(){ vec4 c = texture2D(textureSampler, vUV); if (any(isnan(c)) || any(isinf(c))) c = vec4(0., 0., 0., 1.); gl_FragColor = vec4(min(c.rgb, vec3(60.)), 1.); }`;
  B.Effect.ShadersStore.claLenteFragmentShader = LENTE_F;
}
