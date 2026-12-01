/* =============================================================================
   Escenas 3D que bailan con la música: ciudad neón, autopista nocturna,
   cielo con aviones, túnel, galaxia y ecualizador 3D.
   Todo está hecho con figuras simples (cajas, cilindros, partículas).
   Se dibuja en un lienzo propio y visualizador (vis.js) lo copia a las pantallas.
============================================================================= */
import * as THREE from '../vendor/three.module.min.js';
import { EffectComposer } from '../vendor/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from '../vendor/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../vendor/jsm/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from '../vendor/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from '../vendor/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from '../vendor/jsm/postprocessing/ShaderPass.js';
import { crearPista } from './pista.js';
import { modelosListos, navesSinModelos } from './naves.js';
import { ClaEngine } from './claengine.js';
import { crearPistaCla } from './claengine/pista-cla.js';
import { imagenesMapas } from './texturas.js';
import { crearPaseo } from './paseo.js';
import { crearCocina } from './cocina.js';
import { crearCasino } from './casino.js';
import { crearRally } from './rally.js';
import { LenteShader } from './efectos.js';
import { MUNDOS, ORDEN_MUNDOS } from './mundos.js';
import { CLIMAS } from './clima.js';
import { cargarBabylon, babylonListo, Puente, registrarShaders } from './babylon/puente.js';
import { crearCarretera } from './carretera.js';
import { crearBuck } from './buck.js';
const NATIVAS = ['ruta', 'fuji', 'buck', 'buckplaya'];   // escenas hechas directamente en Babylon.js

/* Claudengine 3.0: Babylon.js dibuja las escenas que ya pasaron al motor nuevo (las demás siguen con Three.js).
   La opción "motor" en Configuración permite volver al motor clásico para comparar. */
const ESCENAS_BABYLON = ['tubo'];
let motor3d = 'babylon', puente = null, babylonFallo = false;
const usaBabylon = nombre => motor3d === 'babylon' && !babylonFallo && ESCENAS_BABYLON.includes(nombre) && !motorAlter && babylonListo();
function asegurarPuente() {
  if (!puente) { registrarShaders(); puente = window.__puente = new Puente({ calidad: CALIDAD[calidad] }); }
  return puente;
}
function soltarPuente() { if (puente) { try { puente.dispose(); } catch (e) {} puente = null; } }
const pedirBabylon = () => cargarBabylon().catch(e => { babylonFallo = true; console.warn(e); });

/* Calidad gráfica: cuánto se dibuja y con qué detalle */
const CALIDAD = {
  baja:  { escala: .6, max: 960,  bloom: false, msaa: 0, densidad: .5,  seg: 1000, radial: 24, terreno: 70, sombras: 0,    luces: 0, lluvia: 1500, naves: 8, lente: false, tex: 512 },
  media: { escala: .8, max: 1280, bloom: true,  msaa: 2, densidad: .85, seg: 1300, radial: 36, terreno: 100, sombras: 1024, luces: 4, lluvia: 3500, naves: 12, lente: true, tex: 1024 },
  alta:  { escala: 1,  max: 1920, bloom: true,  msaa: 4, densidad: 1.15, seg: 2400, radial: 48, terreno: 140, sombras: 2048, luces: 8, lluvia: 7000, naves: 12, lente: true, tex: 2048 }
};
let pista = { mundo: 'auto', clima: 'auto', nave: 'flecha' }, pasoLente = null, pasoAO = null;
/* ClaEngineMobile (tema Tubo GrandPrix Alter): la misma pista con menos de todo; los detalles finos los pone claengine.js */
const Q_ALTER = { escala: 1, max: 854, bloom: false, msaa: 0, densidad: .2, seg: 600, radial: 16, terreno: 32, sombras: 0, luces: 0, lluvia: 200, naves: 6, lente: false, tex: 512 };
let motorAlter = false;
let resMalas = 0, resBuenas = 0, resCambio = 0;
let calidad = 'media', escalaDin = 1, composer = null, pasoRender = null, pasoBloom = null, ultimoT = 0, mediaMs = 16, cuadros = 0, objetivoMs = 16.7, modoMax = false, minPaso = 99, resDin = true;

const NOMBRES = { buck: 'Buck la mosca (DJ Club)', buckplaya: 'Buck la mosca (Playa)', tubo: 'Pista de tubos (Tubo GP)', paseo: 'Paseo Frutiger Aero', cocina: 'Cocina al aire libre', casino: 'Casino: Pancho juega ruleta', rally: 'Rally 64 (circuito de montaña)', ruta: 'Ruta Xtreme (Mazda 2, cel shading)' , fuji: 'Fuji Drift (PhysicsEnginebyClaude)' };
let paseoPref = { mapa: 'auto', clima: 'auto', hora: 'auto' };
const ORDEN = Object.keys(NOMBRES);

let renderer = null, actual = null, nombreActual = '', reloj = new THREE.Clock(), colores = ['#3f3', '#ff3', '#fff'];
let portadaUrl = null, portadaTex = null, portadaSq = null, letraAct = null, letraVer = 0;

/* ---------------- Ayudas ---------------- */
const rnd = (a, b) => a + Math.random() * (b - a);
const col = c => new THREE.Color(c);
function texturaBrillo() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.25, 'rgba(255,255,255,.75)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function texturaVentanas() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128;
  const x = c.getContext('2d'); x.fillStyle = '#05060a'; x.fillRect(0, 0, 64, 128);
  for (let y = 4; y < 124; y += 8) for (let i = 4; i < 60; i += 8) {
    if (Math.random() < .55) { x.fillStyle = Math.random() < .8 ? '#ffd98a' : '#9fe0ff'; x.globalAlpha = rnd(.5, 1); x.fillRect(i, y, 4, 5); }
  }
  x.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}
function texturaSol(c1, c2) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, c2); g.addColorStop(1, c1);
  x.fillStyle = g; x.beginPath(); x.arc(128, 128, 126, 0, Math.PI * 2); x.fill();
  x.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 9; i++) { const y = 140 + i * 13; x.fillRect(0, y, 256, 2 + i * .9); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function texturaCircular(img) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d'); x.beginPath(); x.arc(128, 128, 126, 0, Math.PI * 2); x.clip();
  x.drawImage(img, 0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const brillo = texturaBrillo();
function sprite(color, escala) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: brillo, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  s.scale.setScalar(escala); return s;
}
function cielo(scene, arriba, abajo) {
  const g = new THREE.SphereGeometry(400, 24, 12), c = [], a = col(arriba), b = col(abajo), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const t = THREE.MathUtils.clamp((p.getY(i) + 40) / 300, 0, 1); const k = b.clone().lerp(a, t); c.push(k.r, k.g, k.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, depthWrite: false }));
  scene.add(m); return m;
}
function auto(colorCuerpo) {
  const g = new THREE.Group();
  const cuerpo = new THREE.Mesh(new THREE.BoxGeometry(1.8, .55, 3.8), new THREE.MeshStandardMaterial({ color: colorCuerpo, metalness: .6, roughness: .35 }));
  cuerpo.position.y = .45; g.add(cuerpo);
  const cabina = new THREE.Mesh(new THREE.BoxGeometry(1.4, .45, 1.8), new THREE.MeshStandardMaterial({ color: 0x0a1424, metalness: .9, roughness: .1 }));
  cabina.position.set(0, .9, -.2); g.add(cabina);
  for (const x of [-.7, .7]) for (const z of [-1.2, 1.2]) {
    const r = new THREE.Mesh(new THREE.CylinderGeometry(.33, .33, .3, 12), new THREE.MeshStandardMaterial({ color: 0x111111 }));
    r.rotation.z = Math.PI / 2; r.position.set(x, .33, z); g.add(r);
  }
  for (const x of [-.6, .6]) { const f = sprite(0xfff4d0, 1.4); f.position.set(x, .5, -1.95); g.add(f); const t = sprite(0xff2a2a, .9); t.position.set(x, .55, 1.95); g.add(t); }
  return g;
}
function avion(color) {
  const g = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color: 0xf2f4f8, metalness: .3, roughness: .4 });
  const fus = new THREE.Mesh(new THREE.CylinderGeometry(.55, .4, 8, 14), mat); fus.rotation.x = Math.PI / 2; g.add(fus);
  const nariz = new THREE.Mesh(new THREE.SphereGeometry(.55, 14, 10), mat); nariz.position.z = -4; nariz.scale.z = 1.4; g.add(nariz);
  const ala = new THREE.Mesh(new THREE.BoxGeometry(10, .14, 1.6), mat); ala.position.z = -.2; g.add(ala);
  const cola = new THREE.Mesh(new THREE.BoxGeometry(3.4, .1, .9), mat); cola.position.z = 3.6; g.add(cola);
  const aleta = new THREE.Mesh(new THREE.BoxGeometry(.12, 1.6, 1.1), new THREE.MeshStandardMaterial({ color })); aleta.position.set(0, .8, 3.6); g.add(aleta);
  for (const x of [-2.4, 2.4]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(.32, .32, 1.3, 10), new THREE.MeshStandardMaterial({ color: 0x9aa4b4 })); m.rotation.x = Math.PI / 2; m.position.set(x, -.35, -.6); g.add(m); }
  const luzR = sprite(0xff3030, 1.2); luzR.position.set(-5, 0, -.2); g.add(luzR);
  const luzV = sprite(0x30ff60, 1.2); luzV.position.set(5, 0, -.2); g.add(luzV);
  g.userData.luces = [luzR, luzV];
  return g;
}
function chispas(n) {
  const geo = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), colA = new Float32Array(n * 3);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(colA, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 1.2, map: brillo, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  pts.userData.vel = new Float32Array(n * 3); pts.userData.vida = new Float32Array(n); pts.userData.n = n;
  return pts;
}
function estallido(p, centro, color, cuantos, fuerza) {
  const ud = p.userData, pos = p.geometry.attributes.position.array, c = p.geometry.attributes.color.array, k = col(color);
  let hechos = 0;
  for (let i = 0; i < ud.n && hechos < cuantos; i++) {
    if (ud.vida[i] > 0) continue;
    const t = rnd(0, Math.PI * 2), f = rnd(-1, 1), s = Math.sqrt(1 - f * f), v = fuerza * rnd(.6, 1);
    pos[i * 3] = centro.x; pos[i * 3 + 1] = centro.y; pos[i * 3 + 2] = centro.z;
    ud.vel[i * 3] = Math.cos(t) * s * v; ud.vel[i * 3 + 1] = f * v; ud.vel[i * 3 + 2] = Math.sin(t) * s * v;
    ud.vida[i] = rnd(1, 1.8); c[i * 3] = k.r; c[i * 3 + 1] = k.g; c[i * 3 + 2] = k.b; hechos++;
  }
}
function moverChispas(p, dt, gravedad) {
  const ud = p.userData, pos = p.geometry.attributes.position.array, c = p.geometry.attributes.color.array;
  for (let i = 0; i < ud.n; i++) {
    if (ud.vida[i] <= 0) continue;
    ud.vida[i] -= dt;
    ud.vel[i * 3 + 1] -= gravedad * dt;
    pos[i * 3] += ud.vel[i * 3] * dt; pos[i * 3 + 1] += ud.vel[i * 3 + 1] * dt; pos[i * 3 + 2] += ud.vel[i * 3 + 2] * dt;
    if (ud.vida[i] <= 0) { pos[i * 3 + 1] = -9999; } else { const f = .985; c[i * 3] *= f; c[i * 3 + 1] *= f; c[i * 3 + 2] *= f; }
  }
  p.geometry.attributes.position.needsUpdate = true; p.geometry.attributes.color.needsUpdate = true;
}
const dummy = new THREE.Object3D();
let setTrackUlt = null;

/* ======================= Escenas ======================= */
const ESCENAS = {
  /* ---------- Pista de tubos: motor propio en pista.js ---------- */
  tubo(c) {
    // Tubo GrandPrix Alter: misma carrera, motor gráfico propio (ClaEngineMobile)
    return (motorAlter ? crearPistaCla : crearPista)({ c, Q: motorAlter ? Q_ALTER : CALIDAD[calidad], sprite, renderer, brillo, portada: () => portadaSq, letra: () => ({ v: letraVer, l: letraAct }), titulo: () => tituloAct, video: () => window.Videos && window.Videos.pantalla ? window.Videos.pantalla() : null, pref: () => pista, mundoInicial: armar ? armar.mundo : null, climaInicial: armar ? armar.clima : null });
  },

  /* ---------- Paseo Frutiger Aero: motor propio en paseo.js ---------- */
  paseo(c) {
    return crearPaseo({ c, Q: CALIDAD[calidad], sprite, renderer, brillo, portada: () => portadaSq, pref: () => paseoPref });
  },
  /* ---------- Cocina al aire libre: Pancho hace hamburguesas (cocina.js) ---------- */
  cocina(c) {
    return crearCocina({ c, Q: CALIDAD[calidad], sprite, renderer, brillo, portada: () => portadaSq });
  },
  /* ---------- Casino: Pancho juega a la ruleta (casino.js) ---------- */
  casino(c) {
    return crearCasino({ c, Q: CALIDAD[calidad], sprite, renderer, brillo, portada: () => portadaSq });
  },

  /* ---------- Rally 64: circuito de montaña al estilo de consola de 64 bits (rally.js) ---------- */
  rally(c) {
    return crearRally({ c, Q: CALIDAD[calidad], sprite, renderer, brillo });
  },
  /* ---------- Ruta Xtreme: primera escena nativa de Babylon.js (carretera.js) ---------- */
  ruta() {
    const r = crearCarretera({ Q: CALIDAD[calidad], letra: () => letraAct });
    r.scene = new THREE.Scene(); r.cam = new THREE.PerspectiveCamera();   // la escena de Three queda vacía: dibuja Babylon
    return r;
  },
  /* ---------- Fuji Drift: touge en el monte Fuji con PhysicsEnginebyClaude (carretera.js en modo drift) ---------- */
  fuji() {
    const r = crearCarretera({ Q: CALIDAD[calidad], letra: () => letraAct, modo: 'drift' });
    r.scene = new THREE.Scene(); r.cam = new THREE.PerspectiveCamera();
    return r;
  },
  /* ---------- Buck la mosca: DJ Club (buck.js, Babylon.js nativo) ---------- */
  buck() {
    const r = crearBuck({ Q: CALIDAD[calidad] });
    r.scene = new THREE.Scene(); r.cam = new THREE.PerspectiveCamera();
    return r;
  },
  /* ---------- Buck la mosca: la playa (mismo visualizador, otro lugar) ---------- */
  buckplaya() {
    const r = crearBuck({ Q: CALIDAD[calidad], mapa: 'playa' });
    r.scene = new THREE.Scene(); r.cam = new THREE.PerspectiveCamera();
    return r;
  }
};

/* ======================= Motor ======================= */
const msCuadro = { upd: 0, dib: 0 };
let sinWebGL = false;   // sólo si crear el motor falló de verdad
function asegurarRenderer() {
  if (renderer) return renderer;
  const cv = document.createElement('canvas');
  try { renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' }); }
  catch (e) { renderer = null; sinWebGL = true; return null; }
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = !!CALIDAD[calidad].sombras; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  armarComposer();
  return renderer;
}
function armarComposer() {
  if (composer) { composer.renderTarget1.dispose(); composer.renderTarget2.dispose(); composer = null; }
  const Q = CALIDAD[calidad];
  if (!Q.bloom || !renderer) return;
  const rt = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, samples: Q.msaa });
  composer = new EffectComposer(renderer, rt);
  pasoRender = new RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera());
  pasoBloom = new UnrealBloomPass(new THREE.Vector2(16, 16), .5, .5, .85);
  // limpia cualquier punto inválido (NaN o infinito) antes del brillo: uno solo, al difuminarse, ponía la pantalla negra
  const limpiar = new ShaderPass({ uniforms: { tDiffuse: { value: null } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ vec4 c = texture2D(tDiffuse, vUv); if (any(isnan(c)) || any(isinf(c))) c = vec4(0.,0.,0.,1.); gl_FragColor = vec4(min(c.rgb, vec3(60.)), c.a); }' });
  // oclusión ambiental (GTAO): oscurece rincones y contactos entre objetos. Sólo la usan las escenas que la piden
  // (actual.ao); se calcula a menos resolución (media 1/2, alta 3/4) y se mezcla suavizada: casi no cuesta.
  pasoAO = new GTAOPass(new THREE.Scene(), new THREE.PerspectiveCamera(), 16, 16); pasoAO.enabled = false;
  { const res = calidad === 'alta' ? .75 : .5, tam = pasoAO.setSize.bind(pasoAO); pasoAO.setSize = (w, h) => tam(Math.max(16, Math.round(w * res)), Math.max(16, Math.round(h * res))); }
  composer.addPass(pasoRender); composer.addPass(pasoAO); composer.addPass(limpiar); composer.addPass(pasoBloom);
  pasoLente = Q.lente ? new ShaderPass(LenteShader) : null; if (pasoLente) composer.addPass(pasoLente);
  composer.addPass(new OutputPass());
}
function liberar(obj) {
  obj.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { for (const k of ['map', 'emissiveMap', 'normalMap', 'roughnessMap']) if (m[k] && m[k] !== brillo && m[k] !== portadaTex && m[k] !== portadaSq && !m[k].userData.cache) m[k].dispose(); m.dispose(); });
  });
}
// ¿Tubo GP con Claudengine 2.0 o Tubo GrandPrix Alter con ClaEngineMobile? Cambiar de motor arma la pista otra vez
function revisarMotor(nombre) {
  const alt = ClaEngine.activo && nombre === 'tubo';
  if (alt !== motorAlter) { motorAlter = alt; if (actual && nombreActual === 'tubo') nombreActual = ''; }
}
function cambiar(nombre) {
  if (!ESCENAS[nombre]) return;
  if (actual) { liberar(actual.scene); if (actual.dispose) actual.dispose(); }
  actual = ESCENAS[nombre](colores); nombreActual = nombre; reloj = new THREE.Clock();
  if (motorAlter && nombre === 'tubo') ClaEngine.preparar(actual, renderer);
  else if (renderer) renderer.shadowMap.enabled = !!CALIDAD[calidad].sombras;
  if (vitPend && 'vitrina' in actual) actual.vitrina = vitPend;
}
/* cada circuito tiene su propio trazado: cambiar de circuito arma la pista de nuevo */
let armar = null;
function irA(m, cl) {
  if (!actual || !actual.irMundo) return;
  if (actual.trazadoDe && ORDEN_MUNDOS.includes(m) && actual.trazadoDe(m) !== actual.trazado) { armar = { mundo: m, clima: cl }; cambiar('tubo'); armar = null; }
  else actual.irMundo(m, cl);
}
function revisarRearmar() { if (actual && actual.rearmar) { armar = actual.rearmar; cambiar(nombreActual); armar = null; } }
let vitPend = null, pendiente = null, tituloAct = '', proximoMundo = null, arranque = null, proximoHasta = Infinity;
/* arranque de una carrera nueva en el circuito elegido (desde la pantalla de espera) */
function aplicarArranque() {
  if (!arranque || !actual || !actual.irMundo) return;
  const m = arranque; arranque = null;
  // si justo después llega el cambio de canción, que también use este circuito (sólo unos segundos)
  proximoMundo = MUNDOS[m] ? m : null; proximoHasta = performance.now() + 4000;
  if (MUNDOS[m] && actual.mundoClave !== m) irA(m, pista.clima);
  if (actual.reiniciar) actual.reiniciar(Math.random());
}
function aplicarPendiente() {
  const p = pendiente; pendiente = null;
  if (!p || !actual || !actual.irMundo) return;
  if (p === 'nave') { armar = actual.mundoClave ? { mundo: actual.mundoClave } : null; cambiar(nombreActual); armar = null; return; }
  irA(pista.mundo !== 'auto' ? pista.mundo : '', pista.clima !== 'auto' ? pista.clima : '');
}

// cuando terminan de cargar los modelos .glb, la pista se rearma (detrás del velo) para usarlos
modelosListos.then(() => { if (actual && actual.irMundo) pendiente = 'nave'; });
window.Scenes = {
  NOMBRES, ORDEN, get _actual() { return actual; },
  get disponible() { return renderer ? true : !sinWebGL; },
  /* Dibuja un cuadro de la escena y devuelve el lienzo */
  render(nombre, audio, w, h, cols) {
    const nat = NATIVAS.includes(nombre), r = nat ? renderer : asegurarRenderer(); if (!nat && !r) return null;   // Ruta y Fuji no usan Three.js
    if (cols && cols.join() !== colores.join()) { colores = cols.slice(); if (actual && actual.setColores) actual.setColores(colores); else if (actual) cambiar(nombreActual); }
    revisarMotor(nombre);
    if (NATIVAS.includes(nombre) && !babylonListo()) { pedirBabylon(); return null; }
    if (nombre !== nombreActual || !actual) cambiar(nombre);
    // resolución interna: calidad elegida x ajuste automático según la fluidez
    const Q = CALIDAD[calidad], ahora = performance.now(), paso = ahora - ultimoT; ultimoT = ahora;
    if (paso < 1000) mediaMs = mediaMs * .9 + paso * .1;
    // en "máximo" se toma como meta la frecuencia real del monitor (lo más rápido visto)
    if (modoMax && paso > 2 && paso < 1000) { minPaso = Math.min(minPaso, paso); if (cuadros % 300 === 299) { objetivoMs = Math.max(6, minPaso); minPaso = 99; } }
    if (!resDin) escalaDin = 1;
    else if (++cuadros % 45 === 0) {
      // baja la resolución sólo si no se alcanza el límite de cuadros elegido, y con paciencia:
      // la caída o la holgura tienen que sostenerse y entre cambios pasan al menos 6 s
      // (cada cambio rehace las texturas de los efectos; cambiar seguido saturaba el programa)
      if (mediaMs > objetivoMs * 1.55) { resMalas++; resBuenas = 0; } else if (mediaMs < objetivoMs * 1.15) { resBuenas++; resMalas = 0; } else resMalas = resBuenas = 0;
      if (ahora - resCambio > 6000) {
        if (resMalas >= 3 && escalaDin > .5) { escalaDin = Math.max(.5, +(escalaDin - .15).toFixed(2)); resCambio = ahora; resMalas = 0; }
        else if (resBuenas >= 12 && escalaDin < 1) { escalaDin = Math.min(1, +(escalaDin + .15).toFixed(2)); resCambio = ahora; resBuenas = 0; }
      }
    }
    // las escenas nativas (Ruta, Fuji) llevan su propio ajuste de resolución: aquí no se toca su tamaño
    // (dos ajustes a la vez se peleaban: cada cambio rehacía todas las texturas y el programa se saturaba)
    let k = Math.min(Q.escala * (actual && actual.nativo ? 1 : escalaDin), Q.max / w, (Q.max * .6) / h);
    if (actual && actual.maxAncho) k = Math.min(k, actual.maxAncho / w);   // look de consola: menos pixeles, suavizados al estirarse
    w = Math.max(64, Math.round(w * k)); h = Math.max(48, Math.round(h * k));
    const conBabylon = usaBabylon(nombre);
    if (actual.nativo) { if (puente) soltarPuente(); const dt = Math.min(.05, reloj.getDelta()); const a0 = performance.now(); actual.update(dt, audio, reloj.elapsedTime); const a1 = performance.now(); ClaEngine.ocultarMedidor(); const cvN = actual.dibujar(w, h); msCuadro.upd = a1 - a0; msCuadro.dib = performance.now() - a1; return cvN; }
    if (!conBabylon && puente) soltarPuente();   // la escena ya no usa Babylon: se libera su memoria
    if (!conBabylon && (r.domElement.width !== w || r.domElement.height !== h)) { r.setSize(w, h, false); if (composer) composer.setSize(w, h); }
    actual.cam.aspect = w / h; actual.cam.updateProjectionMatrix();
    aplicarArranque(); revisarRearmar();
    const dt = Math.min(.05, reloj.getDelta());
    const a0 = performance.now(); actual.update(dt, audio, reloj.elapsedTime); msCuadro.upd = performance.now() - a0; const a1 = performance.now(); msCuadro.dib = 0;
    if (conBabylon) {
      try { const cv = asegurarPuente().render(actual.scene, actual.cam, w, h, actual); ClaEngine.ocultarMedidor(); msCuadro.dib = performance.now() - a1; return cv; }
      catch (e) { console.error('Babylon.js falló; vuelvo a Three.js', e); babylonFallo = true; soltarPuente(); }
    }
    r.toneMapping = actual.tono ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping; r.toneMappingExposure = actual.expo || 1;
    r.info.autoReset = false; r.info.reset();
    if (motorAlter) ClaEngine.cuadro(actual, r);
    if (composer && !actual.sinEfectos) {
      const b = actual.bloom || { fuerza: .35, radio: .4, umbral: .88 };
      pasoBloom.strength = b.fuerza; pasoBloom.radius = b.radio; pasoBloom.threshold = b.umbral;
      pasoRender.scene = actual.scene; pasoRender.camera = actual.cam;
      const ao = actual.ao; pasoAO.enabled = !!ao;
      if (ao) {
        if (pasoAO.scene !== actual.scene || pasoAO.camera !== actual.cam) { pasoAO.scene = actual.scene; pasoAO.camera = actual.cam; pasoAO.setSize(w, h); pasoAO._clave = ''; }
        const clave = [ao.radio, ao.grosor, ao.exponente, ao.muestras].join();
        if (pasoAO._clave !== clave) { pasoAO._clave = clave; pasoAO.updateGtaoMaterial({ radius: ao.radio || .4, thickness: ao.grosor || 1, distanceExponent: ao.exponente || 1.5, scale: 1, samples: ao.muestras || 12 }); pasoAO.updatePdMaterial({ radius: 6, rings: 2, samples: 10, lumaPhi: 8, depthPhi: 2, normalPhi: 4 }); }
        pasoAO.blendIntensity = ao.fuerza ?? 1;
      }
      if (pasoLente) {
        const L = actual.lente || { vel: 0, gotas: 0, destello: 0, aberr: 0, vineta: 0 }, U = pasoLente.uniforms;
        U.t.value = reloj.elapsedTime; U.vel.value = L.vel; U.gotas.value = L.gotas; U.destello.value = L.destello; U.aberr.value = L.aberr; U.vineta.value = L.vineta; U.grano.value = actual.lente ? .03 : 0; U.aspecto.value = w / h;
      }
      composer.render(dt);
    } else r.render(actual.scene, actual.cam);
    if (motorAlter) ClaEngine.despues(r); else ClaEngine.ocultarMedidor();
    msCuadro.dib = performance.now() - a1; return r.domElement;
  },
  _pick(fx, fy) { const rc = new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2(fx * 2 - 1, 1 - fy * 2), actual.cam); return rc.intersectObjects(actual.scene.children, true).slice(0, 5).map(h => { const o = h.object; const pt = []; let q = o; while (q && q !== actual.scene) { pt.push(q.type + (q.isInstancedMesh ? '[I' + q.count + ']' : '')); q = q.parent; } return pt.join('<') + ':' + (o.geometry && o.geometry.type) + ':' + (o.material && (o.material.type + (o.material.map ? '+map' : ''))) + ':' + h.distance.toFixed(1); }).join(' | '); },
  _turbo() { if (actual && actual.turbo) actual.turbo(); },
  _vitrina(v) { vitPend = v; if (actual) actual.vitrina = v; },
  _toma(i) { if (actual && i != null) actual.toma = i; return actual && actual.toma; },
  _carrera() { return actual && actual._carrera; },
  _irA(u) { actual && actual._irA(u); },
  _fx(k) { actual && actual['_' + k](); },
  _lockPrueba(f, d) { return actual && actual._lockPrueba(f, d); },
  _simular(seg, sem) { return actual && actual._simular(seg, sem); },
  _escena() { return actual && actual._escena && actual._escena(); },
  _ver(k) { return actual && actual._ver(k); },
  _niveles() { return actual && actual._niveles && actual._niveles(); },
  _perfil() { return actual && actual._perfil && actual._perfil(); },
  _prueba() { return actual && actual._prueba && actual._prueba(); },
  _agua(n) { if (actual) actual._nivelAgua = n; },
  _sem(i, d) { if (actual && actual._saltarSem) actual._saltarSem(i, d); },
  _info() { if (actual && actual.nativo) return actual._info(); if (puente && usaBabylon(nombreActual)) return Object.assign({ motor: 'Babylon.js ' + BABYLON.Engine.Version, w: puente.canvas.width, h: puente.canvas.height, escala: escalaDin, ms: +mediaMs.toFixed(1) }, puente.info()); const i = renderer.info.render; return { motor: 'Three.js', despejados: actual && actual._despejados, medidas: actual && actual._medidas, agua: actual && actual._agua, llamadas: i.calls, triangulos: i.triangles, w: renderer.domElement.width, h: renderer.domElement.height, escala: escalaDin, ms: +mediaMs.toFixed(1) }; },
  _mundo(n, cl) { if (actual && actual.irMundo) actual.irMundo(n, cl); },
  get clima() { return actual && actual.clima; },
  get carrera() { return actual && actual.carrera ? actual.carrera : null; },
  /* mundo, clima o nave nuevos: no se aplican al instante, se cargan detrás del velo con la ruedita */
  setPista(p, inmediato) {
    const antes = pista.nave; pista = Object.assign({}, pista, p);
    if (!actual || !actual.irMundo) return;
    if (pista.nave !== antes) pendiente = 'nave';
    else if (p.mundo || p.clima) pendiente = pendiente || 'mundo';
    if (inmediato) aplicarPendiente();
  },
  /* Calidad gráfica: baja, media o alta */
  get calidad() { return calidad; },
  get escala() { return escalaDin; },
  get mundo() { return actual && actual.mundo; },
  MUNDOS_INFO: Object.fromEntries(ORDEN_MUNDOS.map(k => { const v = MUNDOS[k]; return [k, { nombre: v.nombre, arriba: v.arriba, horizonte: v.horizonte, suelo: v.baseSuelo, noche: !!(v.noche || v.submarino), lampara: v.lampara, img: v.clasico ? null : 'texturas/mapas/tarjeta-' + k + '.webp' }]; })),
  get mundoClave() { return actual && actual.mundoClave; },
  setResDin(on) { resDin = !!on; if (!resDin) escalaDin = 1; },
  setObjetivo(f) { modoMax = f === 'max'; objetivoMs = modoMax ? 16.7 : 1000 / (+f || 60); mediaMs = objetivoMs; minPaso = 99; },
  setCalidad(q) { if (!CALIDAD[q] || q === calidad) return; calidad = q; escalaDin = 1; soltarPuente(); if (renderer) { renderer.shadowMap.enabled = !!CALIDAD[q].sombras; armarComposer(); if (actual) { liberar(actual.scene); if (actual.dispose) actual.dispose(); actual = null; } } },
  /* ¿dibujar esta escena obliga a construirla? (para mostrar la ruedita antes) */
  necesita(nombre, cols) {
    if ((!renderer && !NATIVAS.includes(nombre)) || !actual || nombre !== nombreActual) return true;
    if (nombre === 'tubo' && ClaEngine.activo !== motorAlter) return true;   // cambio de motor: se arma detrás del velo
    if (pendiente && nombre === 'tubo') return true;
    return !!(cols && cols.join() !== colores.join() && !actual.setColores);
  },
  /* construye la escena y compila sus materiales de una vez (se llama detrás del velo de carga) */
  preparar(nombre, cols) {
    const nat = NATIVAS.includes(nombre), r = nat ? renderer : asegurarRenderer(); if (!nat && !r) return;
    if (cols) colores = cols.slice();
    revisarMotor(nombre);
    if (nombre !== nombreActual || !actual) cambiar(nombre); else if (cols && actual.setColores) actual.setColores(colores);
    if (nombre === 'tubo') aplicarPendiente();
    try { r.compile(actual.scene, actual.cam); } catch (e) {}
  },
  /* precarga al abrir el programa (y al elegir circuito en la espera): arma la escena, sube texturas
     a la tarjeta de video y compila los shaders sin dibujar nada en pantalla, para que al sonar la
     canción la carrera arranque al instante */
  async precargar(nombre, mundo, avisar) {
    if (!ESCENAS[nombre]) return false;
    const paso = (p, t) => { if (avisar) avisar(p, t); };
    paso(5, nombre === 'buck' ? 'Abriendo el DJ Club…' : nombre === 'buckplaya' ? 'Llegando a la playa…' : NATIVAS.includes(nombre) ? 'Preparando la carretera…' : 'Cargando modelos y texturas…');
    if (!NATIVAS.includes(nombre)) await Promise.all([modelosListos, imagenesMapas]); paso(65, nombre === 'tubo' ? 'Naves listas · armando la pista…' : nombre === 'rally' ? 'Armando el circuito de montaña…' : nombre === 'cocina' ? 'Prendiendo la plancha…' : nombre === 'casino' ? 'Abriendo el casino…' : 'Armando el paseo…');
    await new Promise(r => setTimeout(r, 30));
    const nat = NATIVAS.includes(nombre), r = nat ? renderer : asegurarRenderer(); if (!nat && !r) return false;
    revisarMotor(nombre);
    if (NATIVAS.includes(nombre)) { paso(70, 'Encendiendo Babylon.js…'); await pedirBabylon(); if (!babylonListo()) return false; }
    if (nombre !== nombreActual || !actual) cambiar(nombre);
    // Ruta y Fuji cargan sus autos aparte: la barra espera a que estén en la escena
    if (actual && 'listo' in actual) { paso(75, nombre === 'buck' || nombre === 'buckplaya' ? 'Buck se pone los audífonos…' : 'Cargando los autos…'); const t0 = performance.now(); while (!actual.listo && performance.now() - t0 < 25000) { await new Promise(r => setTimeout(r, 100)); paso(75 + Math.min(9, (performance.now() - t0) / 900), 'Cargando los autos…'); } }
    paso(85, 'Preparando luces y efectos…'); await new Promise(r => setTimeout(r, 30));
    if (nombre === 'tubo') { aplicarPendiente(); if (mundo && MUNDOS[mundo] && actual.mundoClave !== mundo && actual.irMundo) irA(mundo, pista.clima); revisarRearmar(); }
    if (motor3d === 'babylon' && ESCENAS_BABYLON.includes(nombre)) {
      paso(90, 'Encendiendo Babylon.js…'); await pedirBabylon();
      if (usaBabylon(nombre)) { try { asegurarPuente().render(actual.scene, actual.cam, 320, 180, actual); } catch (e) { console.warn(e); } }
    }
    try {
      r.compile(actual.scene, actual.cam);
      const rt = new THREE.WebGLRenderTarget(64, 64); r.setRenderTarget(rt); r.render(actual.scene, actual.cam); r.setRenderTarget(null); rt.dispose();
    } catch (e) {}
    paso(100, 'Listo');
    return true;
  },
  get lista() { return !!actual; },
  get cargada() { return !!(actual || renderer || puente); },
  get nombre() { return nombreActual; },
  get _ms() { return msCuadro; },
  /* suelta todo lo 3D (escena, texturas, modelos y el contexto de la tarjeta de video) cuando ya sólo queda
     el espectro; si se vuelve a elegir una escena, se arma de nuevo con su barra de carga */
  descargar() {
    if (actual) { try { if (actual.scene && !actual.nativo) liberar(actual.scene); if (actual.dispose) actual.dispose(); } catch (e) { console.warn(e); } actual = null; nombreActual = ''; }
    soltarPuente();
    if (composer) { try { composer.renderTarget1.dispose(); composer.renderTarget2.dispose(); } catch (e) {} composer = null; pasoAO = null; pasoLente = null; }
    if (renderer) { try { renderer.dispose(); renderer.forceContextLoss(); } catch (e) {} renderer = null; }
    if (portadaTex) { try { portadaTex.dispose(); } catch (e) {} portadaTex = null; portadaUrl = null; }
    setTrackUlt = null;
  },
  /* motor gráfico: 'babylon' (Claudengine 3.0) o 'three' (Claudengine 2.0) */
  get motor() { return motor3d; },
  get motorActivo() { return usaBabylon(nombreActual) ? 'babylon' : 'three'; },
  setMotor(m) { motor3d = m === 'three' ? 'three' : 'babylon'; if (motor3d === 'babylon') pedirBabylon(); else soltarPuente(); },
  get plano() { return actual && actual.plano; },
  /* Cada canción nueva puede cambiar el ambiente de la escena */
  setTrack(clave) { if (actual && actual.onTrack && clave !== setTrackUlt) { setTrackUlt = clave; const m = performance.now() < proximoHasta ? proximoMundo : null; proximoMundo = null; proximoHasta = Infinity; actual.onTrack(m || clave); } },
  /* La portada de la canción se pinta en el sol de la ciudad */
  setTitulo(t) { tituloAct = t || ''; },
  /* opciones del paseo Frutiger Aero (mapa, clima y hora); "ya" las aplica en este momento */
  setPaseo(p, ya) { paseoPref = Object.assign({}, paseoPref, p); if (ya && actual && actual.irMapa && nombreActual === 'paseo') actual.irMapa(paseoPref.mapa, paseoPref.clima, paseoPref.hora); },
  elegirProximo(n) { proximoMundo = n; proximoHasta = Infinity; },
  arrancar(m) { arranque = m || '-'; aplicarArranque(); },
  setLetra(l) { const t = l ? l.txt + '|' + l.sig + '|' + (l.sig2 || '') : ''; if (t === (letraAct ? letraAct.txt + '|' + letraAct.sig + '|' + (letraAct.sig2 || '') : '')) return; letraAct = l; letraVer++; },
  setCover(url) {
    if (url === portadaUrl) return;
    portadaUrl = url;
    if (!url) { portadaTex = null; portadaSq = null; return; }
    const im = new Image(); im.crossOrigin = 'anonymous';
    im.onload = () => { if (portadaUrl === url) { portadaTex = texturaCircular(im); portadaSq = new THREE.Texture(im); portadaSq.colorSpace = THREE.SRGBColorSpace; portadaSq.needsUpdate = true; } };
    im.src = url;
  }
};
try { motor3d = (window.setting && window.setting('motor3d')) === 'three' ? 'three' : 'babylon'; if (motor3d === 'babylon') pedirBabylon(); } catch (e) {}
try { const g = window.setting && window.setting('gfx'); if (CALIDAD[g]) calidad = g; window.Scenes.setObjetivo(window.setting('fps')); window.Scenes.setResDin(window.setting('resDin') !== false); pista = { mundo: window.setting('pMundo') || 'auto', clima: window.setting('pClima') || 'auto', nave: window.setting('pNave') || 'aurora' }; } catch (e) { /* sin ajustes */ }
window.dispatchEvent(new Event('scenes-ready'));
