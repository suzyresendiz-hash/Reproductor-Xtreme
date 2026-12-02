/* =============================================================================
   Claudengine 2.0 · Rally 64

   Un circuito largo de montaña con curvas, subidas y bajadas, al estilo de los
   juegos de carreras de consola de 64 bits: texturas suaves, niebla a lo lejos,
   pinos, montañas nevadas y letreros sobre la pista (START, NITRO y CASH).

   La carrera dura lo que dura la canción: arrancas en el 12º lugar y vas
   rebasando hasta cruzar la meta en 1º cuando termina. Los golpes fuertes de la
   música encienden el nitro (si tienes) y pasar bajo los letreros NITRO y CASH
   te da cargas de nitro y dinero.
============================================================================= */
import * as THREE from '../vendor/three.module.min.js';
import { mergeGeometries } from '../vendor/jsm/utils/BufferGeometryUtils.js';
import { crearCielo } from './pista.js';
import { crearClima } from './clima.js';
import { GLTFLoader } from '../vendor/jsm/loaders/GLTFLoader.js';

/* ---------------- Coches modelados (DRPIELZ), en baja calidad a propósito ----------------
   Cada uno trae ~1 500 triángulos y el color pintado por zonas (carrocería blanca para pintarla del
   color de cada corredor, vidrios, llantas y calaveras). Mientras cargan se usan los coches por código. */
const MODELOS_RALLY = {};
let modelosRally = false;
const LARGO_COCHE = 4.5;
Promise.all(['rally-a', 'rally-b'].map(k => new GLTFLoader().loadAsync('modelos/' + k + '.glb').then(g => {
  g.scene.updateMatrixWorld(true);
  let geo = null; g.scene.traverse(o => { if (o.isMesh && !geo) geo = o.geometry.clone().applyMatrix4(o.matrixWorld); });
  if (!geo) return;
  geo.rotateY(-Math.PI / 2);                          // en el archivo la cola mira a +X; en el juego, a +Z
  geo.computeBoundingBox(); const b = geo.boundingBox, e = LARGO_COCHE / (b.max.z - b.min.z);
  geo.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2); geo.scale(e, e, e);
  geo.computeBoundingBox(); geo.computeBoundingSphere();
  MODELOS_RALLY[k] = geo;
}))).then(() => { modelosRally = Object.keys(MODELOS_RALLY).length > 0; }).catch(() => {});
const MODELO_DE_TIPO = { cuna: 'rally-a', burbuja: 'rally-a', muscle: 'rally-b', rally: 'rally-b' };

const rnd = (a, b) => a + Math.random() * (b - a);
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
function semilla(s) { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; }; }

export const VUELTAS = 3, TOTAL = 12;
const ANCHO = 8;              // media anchura del asfalto (4 carriles)
const N = 1600;               // muestras a lo largo del circuito

/* ---------------- Texturas pintadas a mano (en lienzos) ---------------- */
function lienzo(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d', { willReadFrequently: true }), w, h); return c; }
function tex(c, rep) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (rep) t.repeat.set(rep[0], rep[1]); return t; }
function granos(x, w, h, n, colores, tam = 2) { for (let i = 0; i < n; i++) { x.fillStyle = colores[(Math.random() * colores.length) | 0]; x.globalAlpha = rnd(.15, .5); x.fillRect(Math.random() * w, Math.random() * h, tam, tam); } x.globalAlpha = 1; }
const texAsfalto = () => tex(lienzo(256, 256, (x, w, h) => {
  x.fillStyle = '#5a5c60'; x.fillRect(0, 0, w, h);
  granos(x, w, h, 5000, ['#3c3e42', '#6e7074', '#4a4c50', '#7a7c80']);
  // marcas de llantas oscuras
  for (let i = 0; i < 6; i++) { x.globalAlpha = .08; x.fillStyle = '#000'; x.fillRect(rnd(40, 210), 0, rnd(10, 22), h); } x.globalAlpha = 1;
  // grava a los lados
  for (const x0 of [0, w - 14]) { x.fillStyle = '#8a7a60'; x.fillRect(x0, 0, 14, h); }
  granos(x, 14, h, 300, ['#6a5a44', '#b0a080', '#5a4a36'], 3); x.save(); x.translate(w - 14, 0); granos(x, 14, h, 300, ['#6a5a44', '#b0a080', '#5a4a36'], 3); x.restore();
  // líneas: orillas blancas continuas y carriles discontinuos
  x.fillStyle = '#e8e8e0'; x.fillRect(16, 0, 5, h); x.fillRect(w - 21, 0, 5, h);
  for (const k of [.25, .5, .75]) { x.fillStyle = k === .5 ? '#e8c838' : '#dcdcd4'; x.fillRect(16 + (w - 32) * k - 2, 0, 4, h * .45); }
}));
const texPasto = () => tex(lienzo(128, 128, (x, w, h) => { x.fillStyle = '#8c8c7c'; x.fillRect(0, 0, w, h); granos(x, w, h, 2200, ['#ffffff', '#5a5a50', '#b8b8a8', '#707060'], 2); }));
const texRiel = () => tex(lienzo(64, 32, (x, w, h) => {
  x.fillStyle = '#9aa0a8'; x.fillRect(0, 0, w, h);
  x.fillStyle = '#c8ccd2'; x.fillRect(0, 4, w, 5); x.fillStyle = '#6a7078'; x.fillRect(0, 14, w, 3);
  x.fillStyle = '#5a5e64'; x.fillRect(28, 0, 8, h);
}));
function texLetrero(tipo) {
  return tex(lienzo(512, 128, (x, w, h) => {
    if (tipo === 'START') {
      // tablero de focos ámbar (matriz de puntos)
      x.fillStyle = '#2a1a0a'; x.fillRect(0, 0, w, h);
      const m = lienzo(128, 32, (y) => { y.fillStyle = '#000'; y.fillRect(0, 0, 128, 32); y.fillStyle = '#fff'; y.font = '900 27px Arial Black, Arial'; y.textAlign = 'center'; y.textBaseline = 'middle'; y.fillText('START', 64, 17); });
      const d = m.getContext('2d').getImageData(0, 0, 128, 32).data;
      for (let j = 0; j < 32; j++) for (let i = 0; i < 128; i++) {
        const on = d[(j * 128 + i) * 4] > 110;
        x.fillStyle = on ? '#ffb43a' : '#4a3216'; x.beginPath(); x.arc(i * 4 + 2, j * 4 + 2, on ? 1.8 : 1.3, 0, 7); x.fill();
      }
      x.strokeStyle = '#6a4a20'; x.lineWidth = 8; x.strokeRect(4, 4, w - 8, h - 8);
      return;
    }
    const nitro = tipo === 'NITRO';
    const g = x.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, nitro ? '#3a64d8' : '#2a9a3a'); g.addColorStop(1, nitro ? '#1a2a8a' : '#0e5a1c');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.strokeStyle = '#f0f0f0'; x.lineWidth = 8; x.strokeRect(10, 10, w - 20, h - 20);
    x.font = 'italic 900 70px Arial Black, Arial'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.lineWidth = 8; x.strokeStyle = '#0a0a20'; x.strokeText(tipo, w / 2, h / 2 - 6); x.fillStyle = '#ffffff'; x.fillText(tipo, w / 2, h / 2 - 6);
    x.fillStyle = '#fff'; x.beginPath(); x.moveTo(w / 2 - 16, h - 22); x.lineTo(w / 2 + 16, h - 22); x.lineTo(w / 2, h - 11); x.fill();
  }));
}
const texFlecha = () => tex(lienzo(128, 64, (x, w, h) => {
  x.fillStyle = '#f2c018'; x.fillRect(0, 0, w, h); x.fillStyle = '#111';
  for (let i = 0; i < 3; i++) { const o = 14 + i * 36; x.beginPath(); x.moveTo(o, 8); x.lineTo(o + 22, 32); x.lineTo(o, 56); x.lineTo(o + 12, 56); x.lineTo(o + 34, 32); x.lineTo(o + 12, 8); x.fill(); }
}));
const texMeta = () => tex(lienzo(64, 16, (x) => { for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? '#111' : '#f4f4f4'; x.fillRect(i * 4, j * 4, 4, 4); } }));
const texSombra = () => { const t = new THREE.CanvasTexture(lienzo(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 4, 32, 32, 31); g.addColorStop(0, 'rgba(0,0,0,.7)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); })); return t; };
function texIcono(tipo) {
  const t = new THREE.CanvasTexture(lienzo(128, 128, (x) => {
    x.translate(64, 64);
    if (tipo === 'nitro') {
      x.fillStyle = '#2a6ae8'; x.strokeStyle = '#fff'; x.lineWidth = 7;
      x.beginPath(); x.roundRect(-24, -46, 48, 92, 14); x.fill(); x.stroke();
      x.fillStyle = '#c8d0e0'; x.fillRect(-10, -58, 20, 14);
      x.font = 'italic 900 40px Arial Black, Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.fillText('N', 0, 4);
    } else {
      x.fillStyle = '#ffd23a'; x.strokeStyle = '#7a5a00'; x.lineWidth = 7; x.beginPath(); x.arc(0, 0, 50, 0, 7); x.fill(); x.stroke();
      x.font = '900 64px Arial Black, Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#2a8a2a'; x.fillText('$', 0, 4);
    }
  }));
  t.colorSpace = THREE.SRGBColorSpace; return t;
}

/* ---------------- El trazado: un circuito cerrado con forma de estrella suave ----------------
   (cada ángulo tiene un solo radio, así la pista nunca se cruza consigo misma) */
function trazado() {
  const pts = [];
  for (let i = 0; i < 80; i++) {
    const a = i / 80 * Math.PI * 2;
    const r = 560 + 150 * Math.sin(2 * a + .6) + 95 * Math.sin(3 * a + 1.9) + 48 * Math.sin(5 * a + .3) + 18 * Math.sin(8 * a + 2.2);
    const y = 24 * Math.sin(2 * a + 1.2) + 13 * Math.sin(3 * a + .4) + 4 * Math.sin(7 * a + 1.0);
    pts.push(new THREE.Vector3(Math.cos(a) * r * 1.18, y, Math.sin(a) * r));
  }
  return new THREE.CatmullRomCurve3(pts, true, 'centripetal');
}

/* ---------------- Los coches: siluetas originales de coupé retro, extruidas ---------------- */
const SILUETAS = {
  cuna:    { cuerpo: [[-2.2, .28], [-2.25, .8], [-1.7, .88], [.9, .8], [2.15, .55], [2.25, .3]], cabina: [[-1.35, .82], [-.85, 1.24], [.25, 1.26], [1.0, .8]], ala: true },
  burbuja: { cuerpo: [[-2.0, .28], [-2.12, .72], [-1.75, .96], [1.3, .92], [2.05, .66], [2.12, .3]], cabina: [[-1.3, .9], [-.55, 1.46], [.45, 1.46], [1.15, .9]], ala: false },
  muscle:  { cuerpo: [[-2.35, .28], [-2.35, .86], [-1.5, .9], [1.2, .86], [2.3, .74], [2.35, .3]], cabina: [[-1.25, .86], [-.7, 1.3], [.35, 1.3], [.85, .86]], ala: true },
  rally:   { cuerpo: [[-2.0, .3], [-2.05, .95], [-1.6, 1.02], [.9, .96], [2.0, .7], [2.05, .32]], cabina: [[-1.6, 1.0], [-1.3, 1.5], [.3, 1.52], [.95, .98]], ala: true }
};
const TIPOS = Object.keys(SILUETAS);
const COLORES = ['#d8261e', '#f2c418', '#1e6ad8', '#22a83a', '#f2f2f2', '#1a1a1e', '#e86a14', '#8a2ad8', '#18b8c8', '#c8c8d0', '#a8141e', '#e84a9a'];
function extruir(perfil, ancho, bisel) {
  const s = new THREE.Shape(); perfil.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y));
  const g = new THREE.ExtrudeGeometry(s, { depth: ancho - bisel * 2, bevelEnabled: true, bevelSize: bisel, bevelThickness: bisel, bevelSegments: 2, curveSegments: 4 });
  g.translate(0, 0, -(ancho - bisel * 2) / 2); g.rotateY(Math.PI / 2); g.computeVertexNormals(); return g;
}
const geoCache = {};
function geosCoche(tipo) {
  if (geoCache[tipo]) return geoCache[tipo];
  const S = SILUETAS[tipo];
  const cuerpo = extruir(S.cuerpo, 1.9, .14), cabina = extruir(S.cabina, 1.56, .1);
  const partes = [];
  if (S.ala) { const a = new THREE.BoxGeometry(1.8, .07, .42); a.translate(0, 1.1, 2.0); const p1 = new THREE.BoxGeometry(.08, .28, .16); p1.translate(.6, .94, 2.0); const p2 = p1.clone(); p2.translate(-1.2, 0, 0); partes.push(a, p1, p2); }
  const extra = partes.length ? mergeGeometries(partes.map(g => g.toNonIndexed ? g.toNonIndexed() : g)) : null;
  const rueda = new THREE.CylinderGeometry(.37, .37, .3, 12); rueda.rotateZ(Math.PI / 2);
  return (geoCache[tipo] = { cuerpo, cabina, extra, rueda });
}
/* Claudengine 2.0: materiales físicos (reflejan el cielo, barniz en la pintura, cromo en los rines)
   y luces con más brillo que el blanco para que el bloom las haga resplandecer */
const matsComunes = {
  vidrio: new THREE.MeshPhysicalMaterial({ color: 0x0c1220, metalness: 0, roughness: .06, clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: 1.5 }),
  llanta: new THREE.MeshStandardMaterial({ color: 0x151517, roughness: .92, metalness: 0 }),
  rin: new THREE.MeshStandardMaterial({ color: 0xc4c8d0, metalness: 1, roughness: .22 }),
  freno: new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff2a1a).multiplyScalar(2.4), toneMapped: false }),
  faro: new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff2c8).multiplyScalar(2.2), toneMapped: false })
};
function crearCoche(tipo, color, brillo, flamaTex, sombraTex) {
  if (modelosRally && MODELOS_RALLY[MODELO_DE_TIPO[tipo]]) return crearCocheModelo(MODELOS_RALLY[MODELO_DE_TIPO[tipo]], color, brillo, flamaTex, sombraTex);
  const G = geosCoche(tipo), g = new THREE.Group(), cuerpo = new THREE.Group(); g.add(cuerpo);
  const pint = new THREE.MeshPhysicalMaterial({ color, metalness: .4, roughness: .34, clearcoat: 1, clearcoatRoughness: .07 });
  cuerpo.add(new THREE.Mesh(G.cuerpo, pint), new THREE.Mesh(G.cabina, matsComunes.vidrio));
  if (G.extra) cuerpo.add(new THREE.Mesh(G.extra, pint));
  cuerpo.children.forEach(m => { m.castShadow = true; m.receiveShadow = true; });
  const ruedas = [];
  for (const [x, z] of [[.86, -1.35], [-.86, -1.35], [.86, 1.35], [-.86, 1.35]]) {
    const r = new THREE.Group(); r.position.set(x, .37, z);
    const ll = new THREE.Mesh(G.rueda, matsComunes.llanta); ll.castShadow = true; r.add(ll);
    const rin = new THREE.Mesh(new THREE.CircleGeometry(.2, 8), matsComunes.rin); rin.position.x = x > 0 ? .16 : -.16; rin.rotation.y = x > 0 ? Math.PI / 2 : -Math.PI / 2; r.add(rin);
    g.add(r); ruedas.push(r);
  }
  const zt = SILUETAS[tipo].cuerpo[0][0] - .02;
  for (const x of [-.62, .62]) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(.4, .14, .05), matsComunes.freno); f.position.set(x, .66, -zt + .02); cuerpo.add(f);
    const h = new THREE.Mesh(new THREE.BoxGeometry(.38, .12, .05), matsComunes.faro); h.position.set(x, .52, -SILUETAS[tipo].cuerpo[5][0] - .02); cuerpo.add(h);
  }
  // resplandor de las calaveras y flamas de nitro
  const luces = [-.62, .62].map(x => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: brillo, color: 0xff3020, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .5 })); s.position.set(x, .66, -zt + .25); s.scale.setScalar(.9); cuerpo.add(s); return s; });
  const flamas = [-.42, .42].map(x => {
    const grp = new THREE.Group(); grp.position.set(x, .38, -zt + .1);
    const m = new THREE.MeshBasicMaterial({ map: flamaTex, color: 0x9ac8ff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
    for (const r of [0, Math.PI / 2]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(.55, 2.2), m); p.rotation.set(Math.PI / 2, r, 0); p.position.z = 1.1; grp.add(p); }
    const fl = new THREE.Sprite(new THREE.SpriteMaterial({ map: brillo, color: 0x6aa8ff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); fl.scale.setScalar(1.6); grp.add(fl);
    grp.visible = false; g.add(grp); return grp;
  });
  // sombra redonda en el piso
  const sombra = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 5.4), new THREE.MeshBasicMaterial({ map: sombraTex, transparent: true, depthWrite: false, opacity: .85 }));
  sombra.rotation.x = -Math.PI / 2; sombra.position.y = .04; sombra.renderOrder = 1; g.add(sombra);
  g.userData = { cuerpo, ruedas, luces, flamas, pint, sombra };
  return g;
}

// el coche modelado: una sola pieza; la pintura de cada corredor tiñe la carrocería blanca
function crearCocheModelo(geo, color, brillo, flamaTex, sombraTex) {
  const g = new THREE.Group(), cuerpo = new THREE.Group(); g.add(cuerpo);
  const pint = new THREE.MeshPhysicalMaterial({ color, vertexColors: true, metalness: .35, roughness: .38, clearcoat: 1, clearcoatRoughness: .08 });
  const m = new THREE.Mesh(geo, pint); m.castShadow = m.receiveShadow = true; cuerpo.add(m);
  const b = geo.boundingBox, cola = b.max.z, alto = b.max.y, ancho = b.max.x;
  const luces = [-ancho * .62, ancho * .62].map(x => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: brillo, color: 0xff3020, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .5 })); s.position.set(x, alto * .45, cola + .2); s.scale.setScalar(.9); cuerpo.add(s); return s; });
  const flamas = [-.42, .42].map(x => {
    const grp = new THREE.Group(); grp.position.set(x, alto * .22, cola + .05);
    const mf = new THREE.MeshBasicMaterial({ map: flamaTex, color: 0x9ac8ff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
    for (const r of [0, Math.PI / 2]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(.55, 2.2), mf); p.rotation.set(Math.PI / 2, r, 0); p.position.z = 1.1; grp.add(p); }
    const fl = new THREE.Sprite(new THREE.SpriteMaterial({ map: brillo, color: 0x6aa8ff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); fl.scale.setScalar(1.6); grp.add(fl);
    grp.visible = false; g.add(grp); return grp;
  });
  const sombra = new THREE.Mesh(new THREE.PlaneGeometry(ancho * 2 * 1.3, LARGO_COCHE * 1.15), new THREE.MeshBasicMaterial({ map: sombraTex, transparent: true, depthWrite: false, opacity: .85 }));
  sombra.rotation.x = -Math.PI / 2; sombra.position.y = .04; sombra.renderOrder = 1; g.add(sombra);
  g.userData = { cuerpo, ruedas: [], luces, flamas, pint, sombra, modelo: true };
  return g;
}

/* ======================================================================= */
export function crearRally(ctx) {
  const Q = ctx.Q, brillo = ctx.brillo, renderer = ctx.renderer;
  const aniso = renderer ? Math.min(Q.tex >= 2048 ? 16 : Q.tex >= 1024 ? 8 : 4, renderer.capabilities.getMaxAnisotropy()) : 1;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, 4 / 3, .3, 5200);
  const curva = trazado(), L = curva.getLength();

  /* ---- muestras del circuito: punto, tangente, derecha, arriba (con peralte en las curvas) ---- */
  const P = [], T = [], R = [], U = [], K = new Float32Array(N);
  const pts = curva.getSpacedPoints(N);
  const arriba = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < N; i++) {
    const a = pts[(i - 1 + N) % N], b = pts[(i + 1) % N];
    const t = b.clone().sub(a).normalize(); T.push(t); P.push(pts[i].clone());
  }
  for (let i = 0; i < N; i++) {   // curvatura con signo (en el plano)
    const a = T[(i - 3 + N) % N], b = T[(i + 3) % N];
    const da = Math.atan2(b.x, b.z) - Math.atan2(a.x, a.z), d = ((da + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    K[i] = d / (6 * L / N);
  }
  const K2 = new Float32Array(N); for (let i = 0; i < N; i++) { let s = 0; for (let j = -8; j <= 8; j++) s += K[(i + j + N) % N]; K2[i] = s / 17; }
  for (let i = 0; i < N; i++) {
    const r = new THREE.Vector3().crossVectors(T[i], arriba).normalize();
    const peralte = clamp(-K2[i] * 22, -.14, .14);
    r.applyAxisAngle(T[i], peralte);
    R.push(r); U.push(new THREE.Vector3().crossVectors(r, T[i]).normalize());
  }
  let minY = Infinity; P.forEach(p => { minY = Math.min(minY, p.y); });
  const SUELO = minY - 26;
  const _p = new THREE.Vector3(), _t = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3();
  function marco(d) {
    const x = ((d % L) + L) % L / L * N, i = Math.floor(x) % N, j = (i + 1) % N, f = x - Math.floor(x);
    _p.lerpVectors(P[i], P[j], f); _t.lerpVectors(T[i], T[j], f).normalize(); _r.lerpVectors(R[i], R[j], f).normalize(); _u.lerpVectors(U[i], U[j], f).normalize();
    return i;
  }

  /* ---- búsqueda rápida: ¿qué tan cerca pasa la pista de un punto? (para que nada la tape) ---- */
  const CEL = 40, rejilla = new Map(), clave = (x, z) => Math.floor(x / CEL) + ',' + Math.floor(z / CEL);
  P.forEach((p, i) => { const k = clave(p.x, p.z); if (!rejilla.has(k)) rejilla.set(k, []); rejilla.get(k).push(i); });
  function pistaCerca(x, z) {
    let mejor = 1e9, y = 0, idx = -1; const cx = Math.floor(x / CEL), cz = Math.floor(z / CEL);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const l = rejilla.get((cx + a) + ',' + (cz + b)); if (!l) continue; for (const i of l) { const d = (P[i].x - x) ** 2 + (P[i].z - z) ** 2; if (d < mejor) { mejor = d; y = P[i].y; idx = i; } } }
    return { d: Math.sqrt(mejor), y, i: idx };
  }

  /* ---- cielo, niebla y luces ---- */
  const cielo = crearCielo(); scene.add(cielo);
  const CIELOS = [
    { arriba: '#3a78d8', horiz: '#c8dcf0', abajo: '#7a8a70', sol: '#fff4dc', nubes: .52, niebla: '#b8cce0', luz: 2.1, hemi: [ '#dceaff', '#5a6a40' ], solDir: [.5, .5, -.7] },
    { arriba: '#4a5ab0', horiz: '#f0b890', abajo: '#7a6a5a', sol: '#ffd8a0', nubes: .45, niebla: '#d8b8a8', luz: 1.7, hemi: ['#ffd8c0', '#4a4030'], solDir: [-.7, .22, -.6] },
    { arriba: '#8a96a8', horiz: '#d4d8de', abajo: '#8a8a84', sol: '#ffffff', nubes: .85, niebla: '#c4c8d0', luz: 1.3, hemi: ['#e8ecf2', '#5a6050'], solDir: [.2, .7, -.5] },
    { arriba: '#3a4250', horiz: '#7a828e', abajo: '#4a4e50', sol: '#c8d0dc', nubes: .95, niebla: '#6a727e', luz: .75, hemi: ['#9aa4b4', '#2a3028'], solDir: [.1, .8, -.4], lluvia: true }
  ];
  const EXPO = [1.05, .98, .95, .9], BLOOM = [{ fuerza: .3, radio: .45, umbral: .9 }, { fuerza: .42, radio: .55, umbral: .82 }, { fuerza: .3, radio: .45, umbral: .88 }, { fuerza: .5, radio: .6, umbral: .72 }];
  scene.fog = new THREE.Fog(0xb8cce0, 160, 1100);
  const hemi = new THREE.HemisphereLight(0xdceaff, 0x5a6a40, 1.15); scene.add(hemi);
  const sol = new THREE.DirectionalLight(0xffffff, 2); scene.add(sol, sol.target);
  // sombras reales (las mismas de Tubo GP): un cuadro de sombra que sigue a tu coche
  if (Q.sombras) {
    sol.castShadow = true; sol.shadow.mapSize.set(Q.sombras, Q.sombras);
    const sc = sol.shadow.camera; sc.left = -60; sc.right = 60; sc.top = 60; sc.bottom = -60; sc.near = 10; sc.far = 1100;
    sol.shadow.bias = -.0005; sol.shadow.normalBias = .05;
  }
  // iluminación global: el cielo se refleja en la pintura, el vidrio y el metal (como en Tubo GP)
  const pmrem = renderer ? new THREE.PMREMGenerator(renderer) : null;
  let envRT = null;
  function reflejos() {
    if (!pmrem) return;
    const sk = new THREE.Scene(), cc = cielo.clone(); cc.material = cielo.material; cc.position.set(0, 0, 0); sk.add(cc);
    if (envRT) envRT.dispose();
    envRT = pmrem.fromScene(sk, 0, .1, 3000); scene.environment = envRT.texture; scene.environmentIntensity = cieloAct === 3 ? .7 : .95;
  }
  // clima: lluvia de verdad (las mismas gotas de Tubo GP) en el cielo nublado oscuro
  const clima = crearClima(Q.lluvia); scene.add(clima.grupo);
  // faros de tu coche: al atardecer y con lluvia
  const faros = Q.luces ? new THREE.SpotLight(0xfff0d0, 0, 90, .5, .5, 1.2) : null;
  if (faros) scene.add(faros, faros.target);
  let cieloAct = 0;
  function ponerCielo(k) {
    cieloAct = k; const C = CIELOS[k], u = cielo.material.uniforms;
    u.arriba.value.set(C.arriba); u.horizonte.value.set(C.horiz); u.abajo.value.set(C.abajo); u.solCol.value.set(C.sol); u.nubeCol.value.set('#ffffff'); u.nubes.value = C.nubes; u.solTam.value = 700;
    u.solDir.value.set(...C.solDir).normalize(); scene.fog.color.set(C.niebla);
    hemi.color.set(C.hemi[0]); hemi.groundColor.set(C.hemi[1]); sol.intensity = C.luz * 1.25; sol.position.copy(u.solDir.value).multiplyScalar(500);
    clima.poner(C.lluvia ? 'lluvia' : 'despejado');
    if (faros) faros.intensity = k === 1 ? 60 : k === 3 ? 90 : 0;
    mojar(!!C.lluvia);
    reflejos();
  }
  // asfalto mojado: menos áspero, refleja más
  const mojables = [];
  function mojar(on) { mojables.forEach(([m, r]) => { m.roughness = on ? r * .38 : r; m.envMapIntensity = on ? 1.8 : 1; }); }

  /* ---- asfalto ---- */
  const asf = texAsfalto();
  {
    const pos = [], uv = [], nor = [], idx = [], W = ANCHO + 1.6;
    for (let i = 0; i <= N; i++) {
      const k = i % N, v = i * (L / N) / 14;
      for (const [s, u] of [[-W, 0], [W, 1]]) { const p = P[k].clone().addScaledVector(R[k], s).addScaledVector(U[k], .02); pos.push(p.x, p.y, p.z); uv.push(u, v); nor.push(U[k].x, U[k].y, U[k].z); }
    }
    for (let i = 0; i < N; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
    asf.anisotropy = aniso;
    const mA = new THREE.MeshStandardMaterial({ map: asf, roughness: .86, metalness: 0 }); mojables.push([mA, .86]);
    const m = new THREE.Mesh(g, mA); m.receiveShadow = true; scene.add(m);
  }
  /* línea de meta a cuadros */
  {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(ANCHO * 2, 2.4), new THREE.MeshStandardMaterial({ map: (() => { const t = texMeta(); t.repeat.set(4, 1); t.anisotropy = aniso; return t; })(), roughness: .8, polygonOffset: true, polygonOffsetFactor: -2 }));
    marco(0); m.position.copy(_p).addScaledVector(_u, .05); m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(_r, _t.clone(), _u)); scene.add(m);
  }

  /* ---- terreno a los lados: cerros que suben, cañadas que bajan y paredes de roca ---- */
  const pastoTex = texPasto();
  const ruidoS = (i, f, s) => Math.sin(i / N * Math.PI * 2 * f + s) * .6 + Math.sin(i / N * Math.PI * 2 * (f * 2.3) + s * 1.7) * .4;
  const OFF = [ANCHO + 1.4, ANCHO + 5, 22, 42, 70, 110, 160, 220];
  function perfil(i, lado, o) {
    // lado: +1 derecha, -1 izquierda. c > 0 = cerro/pared; c < 0 = baja hacia el valle
    const c = ruidoS(i, 3, lado > 0 ? 1.3 : 4.1) + .25;
    const base = P[i].y - .25;
    if (o <= ANCHO + 5) return base;
    const k = o - (ANCHO + 5);
    if (c > 0) return base + k * (.35 + c * .75) * sm(0, 30, k) + Math.sin(i * .13 + o * .05) * 2 * sm(10, 40, k);
    return Math.max(SUELO, base + k * c * .55);
  }
  const datosTerreno = [];
  for (const lado of [-1, 1]) {
    const pos = [], col = [], uv = [], idx = [], nO = OFF.length;
    for (let i = 0; i <= N; i++) {
      const k = i % N, interior = -Math.sign(K2[k]) === lado ? 1 : 0;   // del lado de adentro de la curva, el terreno no puede ir muy lejos
      const lim = interior ? Math.min(220, .75 / Math.max(1e-4, Math.abs(K2[k]))) : 220;
      for (let j = 0; j < nO; j++) {
        let o = OFF[j]; if (o > ANCHO + 5) o = ANCHO + 5 + (o - ANCHO - 5) * clamp((lim - ANCHO - 5) / (220 - ANCHO - 5), .05, 1);
        const h = j === nO - 1 && perfil(k, lado, 200) <= SUELO + 1 ? SUELO : perfil(k, lado, o);
        const x = P[k].x + R[k].x * o * lado, z = P[k].z + R[k].z * o * lado;
        let y = h;
        // nunca tapar otra parte de la pista
        if (j > 1) { const c = pistaCerca(x, z); if (Math.abs(c.i - k) > 40 && Math.abs(c.i - k) < N - 40) y = Math.min(y, c.y - 1.2 + Math.max(0, c.d - ANCHO - 6) * .45); }
        pos.push(x, y, z); uv.push(o / 12, i * (L / N) / 12);
        const roca = sm(4, 14, y - P[k].y) * sm(10, 26, o);   // las laderas empinadas son de roca
        const verde = 1 - roca, n = .9 + Math.random() * .12;
        col.push((.42 * verde + .78 * roca) * n, (.56 * verde + .6 * roca) * n, (.28 * verde + .42 * roca) * n);
      }
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < nO - 1; j++) {
      const a = i * nO + j, b = a + nO;
      if (lado > 0) idx.push(a, a + 1, b, a + 1, b + 1, b); else idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    pastoTex.anisotropy = aniso;
    const mt = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: pastoTex, vertexColors: true, roughness: .96, metalness: 0 })); mt.receiveShadow = true; scene.add(mt);
    datosTerreno.push({ lado, pos, nO });
  }
  const alturaTerreno = (lado, i, j) => { const d = datosTerreno[lado > 0 ? 1 : 0]; return d.pos[(i * d.nO + j) * 3 + 1]; };
  // el valle de fondo
  { const g = new THREE.CircleGeometry(3200, 48); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x6a8048, map: pastoTex, roughness: 1 })); pastoTex.repeat.set(1, 1); m.position.y = SUELO - .3; scene.add(m); }

  /* ---- guardarrieles ---- */
  {
    const t = texRiel(), pos = [], uv = [], idx = [];
    let n = 0;
    for (const lado of [-1, 1]) for (let i = 0; i <= N; i++) {
      const k = i % N, b = P[k].clone().addScaledVector(R[k], (ANCHO + 2.1) * lado);
      pos.push(b.x, b.y - .1, b.z, b.x, b.y + .85, b.z); uv.push(i * (L / N) / 4, 0, i * (L / N) / 4, 1);
      if (i < N) { const a = n; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } n += 2;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    t.anisotropy = aniso;
    const mr = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, metalness: .65, roughness: .38 })); mr.castShadow = !!Q.sombras; mr.receiveShadow = true; scene.add(mr);
  }

  /* ---- pinos (instanciados) ---- */
  {
    const capas = [];
    for (let k = 0; k < 3; k++) { const c = new THREE.ConeGeometry(2.6 - k * .7, 3.6, 7); c.translate(0, 3 + k * 2.2, 0); capas.push(c.toNonIndexed()); }
    const tronco = new THREE.CylinderGeometry(.3, .4, 2.2, 6); tronco.translate(0, 1.1, 0);
    const copa = mergeGeometries(capas), tr = tronco.toNonIndexed();
    const n = Math.round(1700 * Math.max(.5, Q.densidad));   // la densidad de cada calidad, como en Tubo GP
    const imC = new THREE.InstancedMesh(copa, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .88 }), n), imT = new THREE.InstancedMesh(tr, new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: .95 }), n);
    imC.castShadow = imT.castShadow = Q.sombras >= 2048; imC.receiveShadow = !!Q.sombras;
    const d = new THREE.Object3D(), c = new THREE.Color(); let m = 0;
    for (let tries = 0; tries < n * 4 && m < n; tries++) {
      const i = (Math.random() * N) | 0, lado = Math.random() < .5 ? -1 : 1, j = 2 + ((Math.random() * (OFF.length - 3)) | 0), f = Math.random();
      const o = OFF[j] + (OFF[j + 1] - OFF[j]) * f;
      const x = P[i].x + R[i].x * o * lado, z = P[i].z + R[i].z * o * lado;
      const cerca = pistaCerca(x, z); if (cerca.d < ANCHO + 7) continue;
      const y = alturaTerreno(lado, i, j) * (1 - f) + alturaTerreno(lado, i, j + 1) * f;
      if (y - P[i].y > 22 && Math.random() < .7) continue;      // poca vegetación en las paredes de roca
      const e = rnd(.8, 1.7); d.position.set(x, y - .3, z); d.rotation.set(0, Math.random() * 6, 0); d.scale.set(e, e * rnd(.9, 1.3), e); d.updateMatrix();
      imC.setMatrixAt(m, d.matrix); imT.setMatrixAt(m, d.matrix); imC.setColorAt(m, c.setHSL(rnd(.28, .36), rnd(.35, .55), rnd(.16, .26))); m++;
    }
    imC.count = imT.count = m; scene.add(imC, imT);
  }

  /* ---- montañas nevadas a lo lejos ---- */
  {
    const geos = [];
    for (let i = 0; i < 46; i++) {
      const a = i / 46 * Math.PI * 2 + rnd(-.05, .05), r = rnd(2000, 2700), h = rnd(260, 620), w = h * rnd(1.4, 2.2);
      const g = new THREE.ConeGeometry(w, h, 7, 3); g.translate(0, h / 2, 0);
      const p = g.attributes.position, col = [];
      for (let k = 0; k < p.count; k++) { const y = p.getY(k) / h; if (y > .05 && y < .95) { p.setX(k, p.getX(k) * rnd(.85, 1.15)); p.setZ(k, p.getZ(k) * rnd(.85, 1.15)); } const nieve = y > rnd(.55, .7); const v = rnd(.85, 1); col.push(...(nieve ? [.95 * v, .97 * v, 1 * v] : [.42 * v, .45 * v, .5 * v])); }
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.translate(Math.cos(a) * r, SUELO - 10, Math.sin(a) * r);
      geos.push(g.toNonIndexed());
    }
    const g = mergeGeometries(geos); g.computeVertexNormals();
    scene.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, fog: false, roughness: .9 })));
  }

  /* ---- letreros: START en la meta, NITRO y CASH a lo largo del circuito ---- */
  const LETREROS = [{ s: 0, tipo: 'START' }, { s: .14, tipo: 'NITRO' }, { s: .29, tipo: 'CASH' }, { s: .46, tipo: 'NITRO' }, { s: .61, tipo: 'CASH' }, { s: .77, tipo: 'NITRO' }, { s: .9, tipo: 'CASH' }];
  const texL = { START: texLetrero('START'), NITRO: texLetrero('NITRO'), CASH: texLetrero('CASH') };
  const matPoste = new THREE.MeshStandardMaterial({ color: 0x3a3e46, metalness: .6, roughness: .45 });
  const focos = [];
  for (const Lt of LETREROS) {
    marco(Lt.s * L - (Lt.s ? 0 : -1.5));
    const g = new THREE.Group(); g.position.copy(_p); g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(_r, _u, _t.clone().negate()));
    for (const x of [-ANCHO - 2.6, ANCHO + 2.6]) { const p = new THREE.Mesh(new THREE.BoxGeometry(.5, 8.2, .5), matPoste); p.position.set(x, 4.1, 0); p.castShadow = !!Q.sombras; g.add(p); }
    const viga = new THREE.Mesh(new THREE.BoxGeometry(ANCHO * 2 + 5.8, .45, .45), matPoste); viga.position.y = 7.6; g.add(viga);
    const tablero = new THREE.Mesh(new THREE.PlaneGeometry(Lt.tipo === 'START' ? 12 : 9, Lt.tipo === 'START' ? 3 : 2.25), new THREE.MeshBasicMaterial({ map: texL[Lt.tipo], side: THREE.DoubleSide, toneMapped: false }));
    tablero.position.set(0, Lt.tipo === 'START' ? 6.1 : 6.4, .36); g.add(tablero);
    const marcoT = new THREE.Mesh(new THREE.BoxGeometry(Lt.tipo === 'START' ? 12.4 : 9.4, Lt.tipo === 'START' ? 3.4 : 2.6, .2), matPoste); marcoT.position.set(0, tablero.position.y, .2); g.add(marcoT);
    if (Lt.tipo !== 'START') for (const x of [-4.7, 4.7]) {
      const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: brillo, color: Lt.tipo === 'NITRO' ? 0xff2020 : 0x3aff5a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      f.position.set(x, 7.6, -.2); f.scale.setScalar(2.4); g.add(f); focos.push({ f, fase: Math.random() * 6 });
    }
    scene.add(g);
  }
  /* letreros de flechas en las curvas cerradas */
  {
    const t = texFlecha(), geos = [];
    for (let i = 0; i < N; i += 14) {
      if (Math.abs(K2[i]) < .0042) continue;
      const lado = Math.sign(K2[i]);   // del lado de afuera de la curva
      const p = P[i].clone().addScaledVector(R[i], (ANCHO + 3.4) * lado);
      const g = new THREE.PlaneGeometry(2.6, 1.3); if (lado > 0) g.scale(-1, 1, 1); g.translate(0, 1.6, 0);
      const rh = new THREE.Vector3(R[i].x, 0, R[i].z).normalize(), th = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), rh);
      const m = new THREE.Matrix4().makeBasis(rh, new THREE.Vector3(0, 1, 0), th); m.setPosition(p); g.applyMatrix4(m);
      geos.push(g);
    }
    if (geos.length) scene.add(new THREE.Mesh(mergeGeometries(geos), new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: .6 })));
  }

  /* ---- premios en la pista: latas de nitro y monedas de dinero bajo sus letreros ---- */
  const icoTex = { nitro: texIcono('nitro'), cash: texIcono('cash') };
  const premios = LETREROS.filter(l => l.tipo !== 'START').map(l => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: icoTex[l.tipo === 'NITRO' ? 'nitro' : 'cash'], transparent: true, depthWrite: false })); sp.scale.setScalar(1.7); scene.add(sp);
    return { sp, s: l.s * L, tipo: l.tipo, carril: 0, tomado: -1 };
  });

  /* ---- los coches ---- */
  const flamaTex = new THREE.TextureLoader().load('texturas/flamac_azul.webp'); flamaTex.colorSpace = THREE.SRGBColorSpace;
  const sombraTex = texSombra();
  const coches = [];
  let azar = semilla('rally');
  function armarParrilla(clave) {
    coches.forEach(c => { scene.remove(c.obj); const ud = c.obj.userData; ud.pint.dispose(); ud.luces.forEach(l => l.material.dispose()); ud.flamas.forEach(f => f.children.forEach(o => o.material.dispose())); });
    coches.length = 0; azar = semilla(clave || 'rally');
    const cols = COLORES.slice().sort(() => azar() - .5), tipos = TIPOS;
    for (let g = 1; g <= TOTAL; g++) {
      const yo = g === TOTAL, fila = Math.floor((g - 1) / 2), carril = (g % 2 ? -1 : 1) * 3.6 + (azar() - .5) * .6;
      const obj = crearCoche(tipos[Math.floor(azar() * tipos.length)], yo ? '#d8261e' : cols[g - 1], brillo, flamaTex, sombraTex);
      if (Q.sombras) obj.userData.sombra.material.opacity = .45;   // con sombras reales, la mancha sólo hace de contacto
      scene.add(obj);
      // el momento (fracción de la canción) en que te lo topas y lo rebasas: primero los de atrás, al final el líder
      const orden = TOTAL - 1 - g;     // 0 = el que va justo delante de ti
      const fPasa = yo ? 0 : clamp(.06 + orden / (TOTAL - 2) * .84 + (azar() - .5) * .04, .05, .93);
      const alto = fPasa * (240 + azar() * 160);
      coches.push({ obj, yo, grid: g, gap0: yo ? 0 : (Math.floor((TOTAL - 1) / 2) - fila) * 9 + (g % 2 ? 0 : -1.5), fPasa, alto, carril, x: carril, d: 0, dPrev: 0, ondas: azar() * 6, nitro: 0, rodar: 0 });
    }
  }
  const gap = (c, fe) => {
    const x = fe / c.fPasa;
    if (x <= 1) return c.gap0 * (1 - x) + c.alto * 4 * x * (1 - x);
    return -1100 * (fe - c.fPasa);      // después de rebasarlo se queda atrás
  };

  /* ---- estado de la carrera ---- */
  const T0 = 3.4;        // cuenta regresiva al inicio de la canción
  let ultPos = 0, extra = 0, nitros = 1, nitroT = 0, cash = 0, enfriar = 0, ultD = 0, vel = 0, oleaje = 0, camPos = new THREE.Vector3(), camMira = new THREE.Vector3(), camIni = false, fov = 62, aviso = null, avisoT = 0;
  const yaTomado = new Set();
  const carrera = {
    pos: TOTAL, total: TOTAL, vel: 0, nitro: 1, cash: 0, vuelta: 1, vueltas: VUELTAS, tiempo: 0, marcha: 1, enNitro: false, aviso: '', avisoK: '', cuenta: '',
    trazo: [], _caja: null,
    puntos: []
  };
  { // el circuito visto desde arriba (para el minimapa), en coordenadas 0..1
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < N; i += 8) { x0 = Math.min(x0, P[i].x); x1 = Math.max(x1, P[i].x); z0 = Math.min(z0, P[i].z); z1 = Math.max(z1, P[i].z); }
    const e = Math.max(x1 - x0, z1 - z0); for (let i = 0; i < N; i += 10) carrera.trazo.push([(P[i].x - x0) / e, (P[i].z - z0) / e]);
    carrera._caja = { x0, z0, e };
  }
  const lente = { vel: 0, gotas: 0, destello: 0, aberr: .0008, vineta: .26 };
  const avisar = (txt, k) => { aviso = txt; avisoT = performance.now(); carrera.aviso = txt; carrera.avisoK = k || ''; carrera.avisoN = (carrera.avisoN || 0) + 1; };

  function lanzamiento(fe) { const a = .012; return (fe - a * (1 - Math.exp(-fe / a))) / (1 - a * (1 - Math.exp(-1 / a))); }

  let claveAct = '', conModelos = false;
  function nuevaCancion(clave) {
    claveAct = clave; conModelos = modelosRally;
    armarParrilla(clave); extra = 0; nitros = 1; cash = 0; nitroT = 0; enfriar = 0; yaTomado.clear(); camIni = false;
    ponerCielo(Math.floor(semilla(clave + 'c')() * CIELOS.length));
    premios.forEach(p => { p.carril = [-5.4, -1.8, 1.8, 5.4][Math.floor(azar() * 4)]; });
  }
  nuevaCancion('');

  const qBase = new THREE.Quaternion(), qGiro = new THREE.Quaternion(), mBase = new THREE.Matrix4(), ejeY = new THREE.Vector3(0, 1, 0), _v = new THREE.Vector3(), _w = new THREE.Vector3();
  function colocar(c, d, x, giro, dt) {
    marco(d);
    c.obj.position.copy(_p).addScaledVector(_r, x).addScaledVector(_u, .02);
    mBase.makeBasis(_r, _u, _v.copy(_t).negate()); qBase.setFromRotationMatrix(mBase);
    qGiro.setFromAxisAngle(ejeY, giro); c.obj.quaternion.copy(qBase).multiply(qGiro);
    const ud = c.obj.userData, v = Math.max(0, (d - c.dPrev) / Math.max(dt, 1e-3));
    c.rodar += v * dt / .37; ud.ruedas.forEach(r => { r.children[0].rotation.x = -c.rodar; });
    ud.cuerpo.position.y = Math.sin(c.rodar * .7 + c.ondas) * .015; ud.cuerpo.rotation.z = -giro * .4;
  }

  return {
    scene, cam, tono: true, get expo() { return EXPO[cieloAct]; }, get bloom() { return BLOOM[cieloAct]; }, lente, maxAncho: null,
    get mundo() { return 'Circuito de montaña'; }, get mundoClave() { return 'rally:montana'; }, get clima() { return ['despejado', 'atardecer', 'nublado', 'lluvia'][cieloAct]; },
    carrera, setColores() {},
    onTrack(clave) { nuevaCancion(String(clave || '')); },
    _irA(f) { this._f = f; },
    dispose() { Object.values(texL).forEach(t => t.dispose()); asf.dispose(); pastoTex.dispose(); if (envRT) envRT.dispose(); if (pmrem) pmrem.dispose(); },
    update(dt, au, t) {
      if (modelosRally && !conModelos) { conModelos = true; armarParrilla(claveAct); if (Q.sombras) coches.forEach(c => { c.obj.userData.sombra.material.opacity = .45; }); }
      const Pl = typeof Player !== 'undefined' && Player.now ? Player.now() : { pos: 0, dur: 0, playing: false };
      const dur = Pl.dur > T0 + 8 ? Pl.dur : 200, pos = this._f != null ? this._f * dur : (Pl.pos || 0);
      const fe = clamp((pos - T0) / (dur - T0 - 1.2), 0, 1), corriendo = pos > T0 && Pl.playing !== false;
      // vueltas según lo que dura la canción, para ir a una velocidad creíble (unas 130 millas por hora)
      const vueltas = clamp(Math.round(dur * 58 / L), 1, 5);
      const base = vueltas * L * lanzamiento(fe) + Math.max(0, pos - (dur - 1.2)) * 40;
      // el nitro: con los golpes fuertes de la música, si tienes cargas
      enfriar -= dt;
      if (corriendo && nitroT <= 0 && nitros > 0 && enfriar <= 0 && au.beat && au.bass > .62 && fe > .03 && fe < .97) { nitros--; nitroT = 2.6; enfriar = 7; avisar('¡NITRO!', 'nitro'); }
      if (nitroT > 0) { nitroT -= dt; extra += 17 * dt; } else extra = Math.max(0, extra - extra * .05 * dt);
      if (fe >= .97) extra *= Math.max(0, 1 - dt * .5);
      oleaje += ((au.level - .3) * 5 - oleaje) * Math.min(1, dt * 1.2);
      const yo = coches[coches.length - 1];
      const dYo = base - 4 + extra + (corriendo ? oleaje : 0);
      // posiciones de todos
      let lugar = 1;
      for (const c of coches) { c.dPrev = c.d; c.d = c.yo ? dYo : base + gap(c, fe) + Math.sin(t * .3 + c.ondas) * 1.2 * (fe > 0 ? 1 : 0); if (!c.yo && c.d > dYo) lugar++; }
      if (lugar < carrera.pos && fe > 0) avisar(lugar === 1 ? '¡PRIMER LUGAR!' : '', 'sube');
      carrera.pos = lugar;
      // carriles: cada quien en el suyo, y si alguien va justo delante te abres para rebasar
      const LIM = ANCHO - 1.5;
      for (const c of coches) {
        let obj = c.carril + (c.yo ? 0 : Math.sin(t * .17 + c.ondas) * 1.4);
        if (c.yo) {
          const delante = coches.filter(o => !o.yo && o.d > c.d - 2 && o.d < c.d + 22);
          if (delante.length) { const libre = [-5.4, -1.8, 1.8, 5.4].map(l => ({ l, s: delante.reduce((a, o) => a + Math.max(0, 3.2 - Math.abs(o.x - l)) / (1 + (o.d - c.d) * .05), 0) + Math.abs(l - c.x) * .08 })).sort((a, b) => a.s - b.s); obj = libre[0].l; }
          else { const pr = premios.find(p => { const dd = ((p.s - (c.d % L)) + L) % L; return dd > 4 && dd < 70; }); obj = pr ? pr.carril : clamp(c.x, -LIM, LIM) * .98; }
        }
        for (const o of coches) if (o !== c && Math.abs(o.d - c.d) < 7 && Math.abs(o.x - obj) < 2.8) obj += (obj >= o.x ? 1 : -1) * (2.8 - Math.abs(o.x - obj)) * (c.yo ? 1 : .6);
        obj = clamp(obj, -LIM, LIM);
        const vx = (obj - c.x) * Math.min(1, dt * (c.yo ? 2.2 : 1.4)); c.x += vx;
        const giro = clamp(-vx / Math.max(dt, 1e-3) * .025, -.25, .25);
        colocar(c, c.d, c.x, giro, dt);
        const ud = c.obj.userData, frena = !c.yo && c.d < dYo + 18 && c.d > dYo - 2;
        ud.luces.forEach(l => { l.material.opacity = frena ? .75 : .3; l.scale.setScalar(frena ? .75 : .45); });
        const nitroOn = c.yo ? nitroT > 0 : (c.nitro -= dt) > 0;
        if (!c.yo && au.beat && au.bass > .7 && Math.random() < .03 && corriendo) c.nitro = 1.6;
        ud.flamas.forEach(f => { f.visible = nitroOn; if (nitroOn) f.scale.set(1, 1, .8 + Math.random() * .5); });
        c.obj.visible = Math.abs(c.d - dYo) < 900;
      }
      // premios: se toman al pasar bajo su letrero
      const dPrevYo = yo.dPrev;
      const vuelta = Math.floor(dYo / L);
      for (const p of premios) {
        marco(p.s); p.sp.position.copy(_p).addScaledVector(_r, p.carril).addScaledVector(_u, 1.2 + Math.sin(t * 4 + p.s) * .2);
        const llave = p.s + ':' + vuelta, cur = ((dYo % L) + L) % L, ant = cur - (dYo - dPrevYo);
        p.sp.visible = !yaTomado.has(llave);
        if (p.sp.visible && fe > 0 && dYo - dPrevYo < 300 && ant < p.s && cur >= p.s) {      // pasaste bajo el letrero en este cuadro
          yaTomado.add(llave);
          if (p.tipo === 'NITRO') { nitros = Math.min(9, nitros + 1); avisar('NITRO +1', 'nitro'); } else { cash += 1000 + 250 * Math.floor(azar() * 5); avisar('$ ' + cash.toLocaleString('en-US'), 'cash'); }
        }
      }
      focos.forEach(f => { f.f.material.opacity = .4 + .6 * (Math.sin(t * 7 + f.fase) > 0 ? 1 : 0); });
      // velocidad, marcha y datos para el HUD
      // velocidad medida contra el tiempo real de la canción (no contra los cuadros), así no depende de la tarjeta de video
      const dp = pos - ultPos; ultPos = pos;
      if (dp > 0 && dp < .5) { const v = (dYo - ultD) / dp; if (v >= 0 && v < 160) vel += (v - vel) * Math.min(1, dt * 3); } else if (dp === 0) vel *= Math.max(0, 1 - dt * 4);
      ultD = dYo;
      carrera.vel = Math.round(vel * 2.237); carrera.marcha = vel < 2 ? 1 : Math.min(6, 1 + Math.floor(vel / 10)); carrera.nitro = nitros; carrera.cash = cash; carrera.enNitro = nitroT > 0;
      carrera.vuelta = clamp(vuelta + 1, 1, vueltas); carrera.vueltas = vueltas; carrera.tiempo = Math.max(0, pos - T0); carrera.prog = fe;
      carrera.cuenta = !Pl.playing && pos < .05 ? '' : pos < T0 ? String(Math.max(1, Math.ceil(T0 - .4 - pos))) : pos < T0 + 1.1 ? 'GO!' : '';
      carrera.final = fe >= .995;
      const caja = carrera._caja;
      carrera.puntos = coches.map(c => { marco(c.d); return { x: (_p.x - caja.x0) / caja.e, y: (_p.z - caja.z0) / caja.e, yo: c.yo }; });
      // la cámara: detrás de tu coche, baja como en los juegos de la época; antes de arrancar, gira alrededor
      marco(dYo); const pc = yo.obj.position;
      if (!corriendo && pos < T0) {
        const a = t * .22 + 2.6;
        _v.copy(pc).addScaledVector(_r, Math.sin(a) * 6 + 2).addScaledVector(_t, -Math.abs(Math.cos(a)) * 10 - 3).addScaledVector(_u, 3.6);
        _w.copy(pc).addScaledVector(_u, .9);
      } else {
        const atras = 9.4 + (nitroT > 0 ? 1.2 : 0);
        marco(dYo - atras); _v.copy(_p).addScaledVector(_r, yo.x * .75).addScaledVector(_u, 3.5);
        marco(dYo + 9); _w.copy(_p).addScaledVector(_r, yo.x * .5).addScaledVector(_u, 1.3);
      }
      if (!camIni || camPos.distanceToSquared(_v) > 30 * 30) { camPos.copy(_v); camMira.copy(_w); camIni = true; }   // si se quedó muy atrás (un salto en la canción), se pone en su lugar de una vez
      camPos.lerp(_v, Math.min(1, dt * 7)); camMira.lerp(_w, Math.min(1, dt * 8));
      cam.position.copy(camPos); cam.up.set(0, 1, 0); cam.lookAt(camMira);
      fov += ((nitroT > 0 ? 74 : 62) - fov) * Math.min(1, dt * 3); if (Math.abs(cam.fov - fov) > .01) { cam.fov = fov; cam.updateProjectionMatrix(); }
      cielo.position.copy(cam.position); cielo.material.uniforms.t.value = t;
      // sombras, faros, lluvia y lente (Claudengine 2.0)
      if (Q.sombras) { sol.target.position.copy(pc); sol.position.copy(pc).addScaledVector(cielo.material.uniforms.solDir.value, 500); }
      if (faros && faros.intensity > 0) { marco(dYo); faros.position.copy(pc).addScaledVector(_u, 1.1).addScaledVector(_t, 1.5); faros.target.position.copy(pc).addScaledVector(_t, 30); }
      const rel = clima.update(dt, t, cam.position, au.beat);
      lente.vel = nitroT > 0 ? .55 : Math.max(0, (vel - 40) / 50) * .22;
      lente.gotas = cieloAct === 3 ? .7 : 0;
      lente.destello = rel * .5 + (au.beat && nitroT > 0 ? .15 : 0);
      lente.aberr = .0007 + (nitroT > 0 ? .0012 : 0);
      lente.vineta = .24 + (nitroT > 0 ? .1 : 0);
    }
  };
}
