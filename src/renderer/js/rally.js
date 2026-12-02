/* =============================================================================
   Claudengine 2.0 · Rally 64 — "Paso del Fuji"

   Un circuito de montaña al estilo de los juegos de carreras de 64 bits, armado con
   las texturas y los autos de DRPIELZ: recta de salida con banderas y anuncios,
   eses, una escalera de horquillas, un túnel bajo la montaña, una bajada sinuosa,
   un puente sobre una cañada con río y un gancho alrededor de un cerro. Al fondo,
   el monte Fuji. Hay dos atajos secretos (una rampa entre horquillas y una cueva)
   que tu auto toma a veces y que te hacen ganar lugares.

   La carrera dura lo que dura la canción: arrancas en el 12º lugar y vas
   rebasando hasta cruzar la meta en 1º cuando termina. Los golpes fuertes de la
   música encienden el nitro (si tienes) y pasar bajo los letreros NITRO y CASH
   te da cargas de nitro y dinero.
============================================================================= */
import * as THREE from '../vendor/three.module.min.js';
import { mergeGeometries } from '../vendor/jsm/utils/BufferGeometryUtils.js';
import { crearClima } from './clima.js';
import { GLTFLoader } from '../vendor/jsm/loaders/GLTFLoader.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
function semilla(s) { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; }; }

export const VUELTAS = 3, TOTAL = 12;
const ANCHO = 8;              // media anchura del asfalto (4 carriles)
const N = 1800;               // muestras a lo largo del circuito (una cada ~2 m)

/* ---------------- Texturas pintadas a mano (en lienzos) ---------------- */
function lienzo(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d', { willReadFrequently: true }), w, h); return c; }
function tex(c, rep) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (rep) t.repeat.set(rep[0], rep[1]); return t; }
function granos(x, w, h, n, colores, tam = 2) { for (let i = 0; i < n; i++) { x.fillStyle = colores[(Math.random() * colores.length) | 0]; x.globalAlpha = rnd(.15, .5); x.fillRect(Math.random() * w, Math.random() * h, tam, tam); } x.globalAlpha = 1; }

/* ---------------- Texturas pintadas a mano (letreros de carrera, íconos, meta) ---------------- */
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

/* ---------------- Autos de respaldo (por código), sólo mientras cargan los modelos ---------------- */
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

/* ---------------- Los autos nuevos (DRPIELZ): Corsa, Beeble y Clipse ----------------
   Vienen comprimidos (gltfpack) en una sola pieza, con su textura de color y su mapa de
   relieve. Para que cada corredor tenga su color, la carrocería se repinta en la textura:
   se reconoce por su color original (plateado, amarillo o rojo) y se pinta del nuevo,
   conservando las luces y sombras. Los vidrios, las llantas y las calaveras no se tocan. */
const AUTOS = { corsa: null, beeble: null, clipse: null };
const NOMBRES_AUTO = Object.keys(AUTOS);
let autosListos = false;
const LARGO_COCHE = 4.3;
// la carrocería de cada modelo, por su color original (h en grados, s y v de 0 a 1)
const CARROCERIA = {
  corsa: (h, s, v) => s < .16 && v > .42,
  beeble: (h, s, v) => h > 35 && h < 72 && s > .35 && v > .3,
  clipse: (h, s, v) => (h < 16 || h > 340) && s > .45 && v > .22 && v < .93
};
function aFlotantes(attr) {     // los atributos comprimidos se pasan a números normales para poder moverlos (getX… ya descomprime)
  const n = attr.count, k = attr.itemSize, a = new Float32Array(n * k), f = ['getX', 'getY', 'getZ', 'getW'];
  for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) a[i * k + j] = attr[f[j]](i);
  return new THREE.BufferAttribute(a, k);
}
Promise.all(NOMBRES_AUTO.map(k => new GLTFLoader().loadAsync('modelos/' + k + '.glb').then(g => {
  g.scene.updateMatrixWorld(true);
  let malla = null; g.scene.traverse(o => { if (o.isMesh && !malla) malla = o; });
  if (!malla) return;
  const src = malla.geometry, geo = new THREE.BufferGeometry();
  for (const n of ['position', 'normal', 'uv', 'tangent']) if (src.attributes[n]) geo.setAttribute(n, aFlotantes(src.attributes[n]));
  if (src.index) geo.setIndex(src.index.clone());
  geo.applyMatrix4(malla.matrixWorld);
  geo.rotateY(-Math.PI / 2);                          // en el archivo la cola mira a +X; en el juego, a +Z
  geo.computeBoundingBox(); const b = geo.boundingBox, e = LARGO_COCHE / (b.max.z - b.min.z);
  geo.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2); geo.scale(e, e, e);
  geo.computeBoundingBox(); geo.computeBoundingSphere();
  AUTOS[k] = { geo, map: malla.material.map, normalMap: malla.material.normalMap, mascaras: {} };
}))).then(() => { autosListos = NOMBRES_AUTO.every(k => AUTOS[k]); }).catch(e => console.warn('Rally 64: autos', e));

function copiarAjustes(t, de) {
  t.flipY = de.flipY; t.offset.copy(de.offset); t.repeat.copy(de.repeat); t.rotation = de.rotation; t.center.copy(de.center);
  t.wrapS = de.wrapS; t.wrapT = de.wrapT; t.channel = de.channel; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
}
// lo que es carrocería y su brillo, calculado una vez por modelo y tamaño
function mascara(k, tam) {
  const A = AUTOS[k]; if (A.mascaras[tam]) return A.mascaras[tam];
  const cv = document.createElement('canvas'); cv.width = cv.height = tam;
  const x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(A.map.image, 0, 0, tam, tam);
  const d = x.getImageData(0, 0, tam, tam), p = d.data, n = tam * tam, m = new Uint8Array(n), lum = new Float32Array(n);
  let suma = 0, cuenta = 0;
  for (let i = 0; i < n; i++) {
    const r = p[i * 4] / 255, g = p[i * 4 + 1] / 255, b = p[i * 4 + 2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), c = mx - mn;
    let h = 0; if (c > 1e-5) h = mx === r ? ((g - b) / c + 6) % 6 : mx === g ? (b - r) / c + 2 : (r - g) / c + 4;
    lum[i] = .2126 * r + .7152 * g + .0722 * b;
    if (CARROCERIA[k](h * 60, mx ? c / mx : 0, mx)) { m[i] = 1; suma += lum[i]; cuenta++; }
  }
  return (A.mascaras[tam] = { m, lum, ref: cuenta ? suma / cuenta : .5, base: d });
}
const matsAuto = new Map();
function materialAuto(k, color, Q) {
  const clave = k + '|' + (color || 'original') + '|' + Q.tex;
  if (matsAuto.has(clave)) return matsAuto.get(clave);
  const A = AUTOS[k];
  let map = A.map;
  if (color) {
    const tam = Q.tex >= 2048 ? 1024 : 512, M = mascara(k, tam), c = new THREE.Color(color), cr = c.r * 255, cg = c.g * 255, cb = c.b * 255;
    const cv = document.createElement('canvas'); cv.width = cv.height = tam; const x = cv.getContext('2d');
    const img = new ImageData(new Uint8ClampedArray(M.base.data), tam, tam), p = img.data;
    for (let i = 0; i < M.m.length; i++) if (M.m[i]) { const f = Math.pow(M.lum[i] / M.ref, .9); p[i * 4] = cr * f; p[i * 4 + 1] = cg * f; p[i * 4 + 2] = cb * f; }
    x.putImageData(img, 0, 0);
    map = new THREE.CanvasTexture(cv); copiarAjustes(map, A.map);
  }
  const mat = new THREE.MeshStandardMaterial({ map, normalMap: Q.tex >= 1024 ? A.normalMap : null, roughness: .42, metalness: .25, envMapIntensity: 1.15, side: THREE.DoubleSide });
  matsAuto.set(clave, mat); return mat;
}
function crearAuto(k, color, Q, brillo, flamaTex, sombraTex) {
  const A = AUTOS[k], g = new THREE.Group(), cuerpo = new THREE.Group(); g.add(cuerpo);
  const m = new THREE.Mesh(A.geo, materialAuto(k, color, Q)); m.castShadow = m.receiveShadow = true; cuerpo.add(m);
  const b = A.geo.boundingBox, cola = b.max.z, frente = b.min.z, alto = b.max.y, ancho = b.max.x;
  const luces = [-ancho * .6, ancho * .6].map(x => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: brillo, color: 0xff3020, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .5 })); s.position.set(x, alto * .42, cola + .18); s.scale.setScalar(.9); cuerpo.add(s); return s; });
  const faros = [-ancho * .6, ancho * .6].map(x => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: brillo, color: 0xfff0c8, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .85 })); s.position.set(x, alto * .36, frente - .2); s.scale.setScalar(1.3); s.visible = false; cuerpo.add(s); return s; });
  const flamas = [-.42, .42].map(x => {
    const grp = new THREE.Group(); grp.position.set(x, alto * .2, cola + .05);
    const mf = new THREE.MeshBasicMaterial({ map: flamaTex, color: 0x9ac8ff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
    for (const r of [0, Math.PI / 2]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(.55, 2.2), mf); p.rotation.set(Math.PI / 2, r, 0); p.position.z = 1.1; grp.add(p); }
    const fl = new THREE.Sprite(new THREE.SpriteMaterial({ map: brillo, color: 0x6aa8ff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); fl.scale.setScalar(1.6); grp.add(fl);
    grp.visible = false; g.add(grp); return grp;
  });
  const sombra = new THREE.Mesh(new THREE.PlaneGeometry(ancho * 2 * 1.3, LARGO_COCHE * 1.15), new THREE.MeshBasicMaterial({ map: sombraTex, transparent: true, depthWrite: false, opacity: .85 }));
  sombra.rotation.x = -Math.PI / 2; sombra.position.y = .04; sombra.renderOrder = 1; g.add(sombra);
  g.userData = { cuerpo, ruedas: [], luces, faros, flamas, sombra, modelo: k };
  return g;
}

/* ---------------- Las texturas de la hoja de DRPIELZ ---------------- */
const DIR = 'modelos/rally/';
const cargaTex = new THREE.TextureLoader();
function tx(n, { rep = false, espejo = false, aniso = 4 } = {}) {
  const t = cargaTex.load(DIR + n + '.png'); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso;
  if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (espejo) t.wrapS = THREE.MirroredRepeatWrapping;
  return t;
}

/* ---------------- El circuito "Paso del Fuji" ----------------
   Se traza como en las carreteras de verdad: rectas (S) y curvas de radio exacto a la
   derecha (R) o a la izquierda (L), cada tramo con lo que sube o baja. El último tramo
   regresa a la meta con una curva suave. */
const RUTA = [
  ['S', 300, 0], ['L', 90, 200, 6], ['R', 40, 100, 4], ['L', 40, 100, 4], ['S', 60, 3],                    // recta de salida, curva amplia y eses
  ['L', 90, 60, 4], ['S', 170, 11], ['R', 180, 24, 4], ['S', 130, 10], ['L', 180, 24, 4], ['S', 150, 10],   // la escalera de horquillas
  ['R', 90, 70, 4], ['S', 110, 3],
  ['L', 90, 150, 1], ['S', 320, -1],                                                                       // la meseta y el túnel
  ['L', 50, 80, -5], ['R', 60, 75, -6], ['L', 70, 70, -6], ['R', 40, 85, -5], ['L', 70, 110, -6],           // la bajada en eses
  ['S', 220, -3],                                                                                          // el puente sobre la cañada
  ['R', 60, 70, -3], ['L', 200, 55, -4], ['R', 50, 80, -2]                                                 // el gancho alrededor del cerro de la cueva
];
// tramos especiales, en metros desde la meta
const TUNEL = [1990, 2262], PUENTE = [2738, 2905];
const ATAJOS = [
  { nombre: 'Rampa secreta', tipo: 'rampa', a: 1035, b: 1224 },     // corta la primera horquilla por la ladera
  { nombre: 'La cueva', tipo: 'cueva', a: 2973, b: 3230 }           // atraviesa el cerro por dentro
];
function trazado(N) {
  let x = 0, z = 0, y = 0, th = 0; const pts = [[0, 0, 0]];
  for (const c of RUTA) {
    if (c[0] === 'S') { const n = Math.max(2, Math.floor(c[1] / 2)); for (let k = 0; k < n; k++) { x += Math.cos(th) * c[1] / n; z += Math.sin(th) * c[1] / n; y += c[2] / n; pts.push([x, y, z]); } }
    else {
      const sg = c[0] === 'R' ? 1 : -1, a = c[1] * Math.PI / 180, r = c[2], n = Math.max(4, Math.floor(a * r / 2)), da = a / n, ch = 2 * r * Math.sin(da / 2);
      for (let k = 0; k < n; k++) { const mid = th + sg * da / 2; th += sg * da; x += Math.cos(mid) * ch; z += Math.sin(mid) * ch; y += c[3] / n; pts.push([x, y, z]); }
    }
  }
  // de regreso a la meta (Hermite), respetando la dirección de llegada y la de salida
  const p0 = pts[pts.length - 1], t0 = [Math.cos(th), 0, Math.sin(th)], D = Math.hypot(p0[0], p0[2]), n = Math.max(4, Math.floor(D / 2));
  for (let k = 1; k < n; k++) {
    const t = k / n, h00 = 2 * t ** 3 - 3 * t * t + 1, h10 = t ** 3 - 2 * t * t + t, h11 = t ** 3 - t * t;
    pts.push([h00 * p0[0] + h10 * D * t0[0] + h11 * D, p0[1] * (1 - (3 * t * t - 2 * t ** 3)), h00 * p0[2] + h10 * D * t0[2]]);
  }
  // re-muestreo a pasos iguales
  const cum = [0]; for (let i = 1; i <= pts.length; i++) { const a = pts[i - 1], b = pts[i % pts.length]; cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])); }
  const L = cum[cum.length - 1], P = []; let j = 0;
  for (let i = 0; i < N; i++) {
    const s = i * L / N; while (cum[j + 1] < s) j++;
    const a = pts[j], b = pts[(j + 1) % pts.length], f = (s - cum[j]) / Math.max(1e-6, cum[j + 1] - cum[j]);
    P.push(new THREE.Vector3(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f));
  }
  return { P, L };
}
// ruido suave para el relieve
function hash2(i, j) { let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
function ruido(x, z) {
  const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash2(i, j), b = hash2(i + 1, j), c = hash2(i, j + 1), d = hash2(i + 1, j + 1);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}
const fbm = (x, z) => ruido(x / 300, z / 300) * .58 + ruido(x / 110 + 7, z / 110 - 3) * .28 + ruido(x / 40 - 11, z / 40 + 5) * .14;
// un eje de la rejilla del terreno: fino cerca del circuito, cada vez más espaciado hacia lo lejos
function eje(a0, a1, lo, hi, paso) {
  const v = []; for (let x = a0; x <= a1 + 1e-6; x += paso) v.push(x);
  let d = paso, x = v[0]; while (x > lo) { d *= 1.18; x -= d; v.unshift(Math.max(lo, x)); }
  d = paso; x = v[v.length - 1]; while (x < hi) { d *= 1.18; x += d; v.push(Math.min(hi, x)); }
  return v;
}
function buscar(v, x) { let a = 0, b = v.length - 1; if (x <= v[0]) return 0; if (x >= v[b]) return b - 1; while (b - a > 1) { const m = (a + b) >> 1; if (v[m] <= x) a = m; else b = m; } return a; }

/* los cielos de la hoja: arriba y abajo, para el domo y la niebla */
const CIELOS = [
  { nombre: 'despejado', tex: 'cielo_dia', arriba: '#0d60ed', niebla: '#8cc4f4', luz: 2.5, solCol: '#fff6e0', hemi: ['#dceaff', '#5a6a40'], hemiI: 1.15, solDir: [.45, .62, -.6], expo: 1.02, bloom: { fuerza: .3, radio: .45, umbral: .9 } },
  { nombre: 'atardecer', tex: 'cielo_tarde', arriba: '#603bb5', niebla: '#e8a070', luz: 1.9, solCol: '#ffb070', hemi: ['#ffc8a0', '#4a3a40'], hemiI: 1.0, solDir: [-.75, .2, -.55], expo: .98, bloom: { fuerza: .45, radio: .55, umbral: .8 } },
  { nombre: 'nublado', tex: 'cielo_nubes', arriba: '#3c4faf', niebla: '#9ab8e4', luz: 1.7, solCol: '#ffffff', hemi: ['#e8f0ff', '#5a6050'], hemiI: 1.2, solDir: [.2, .7, -.5], expo: 1.0, bloom: { fuerza: .3, radio: .45, umbral: .88 } },
  { nombre: 'noche', tex: 'cielo_noche', arriba: '#071358', niebla: '#0e2462', luz: .45, solCol: '#9ab4ff', hemi: ['#4a5a9a', '#0a0e14'], hemiI: .55, solDir: [-.3, .55, -.7], expo: 1.1, bloom: { fuerza: .65, radio: .6, umbral: .6 }, faros: true },
  { nombre: 'lluvia', tex: 'cielo_nubes', tinte: '#6a7486', arriba: '#2a3240', niebla: '#5e6878', luz: .8, solCol: '#c8d0dc', hemi: ['#9aa4b4', '#2a3028'], hemiI: .9, solDir: [.1, .8, -.4], expo: .95, bloom: { fuerza: .5, radio: .6, umbral: .72 }, lluvia: true, faros: true }
];

/* ======================================================================= */
export function crearRally(ctx) {
  const Q = ctx.Q, brillo = ctx.brillo, renderer = ctx.renderer;
  const aniso = renderer ? Math.min(Q.tex >= 2048 ? 16 : Q.tex >= 1024 ? 8 : 4, renderer.capabilities.getMaxAnisotropy()) : 1;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, 4 / 3, .3, 9000);
  const { P, L } = trazado(N);
  const M = m => Math.round(((m % L) + L) % L / L * N) % N;      // metros → muestra
  const desechables = [];
  const T_ = (n, o) => { const t = tx(n, Object.assign({ aniso }, o)); desechables.push(t); return t; };

  /* ---- muestras del circuito: punto, tangente, derecha, arriba (con peralte en las curvas) ---- */
  const T = [], R = [], U = [], K = new Float32Array(N), arriba = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < N; i++) T.push(P[(i + 1) % N].clone().sub(P[(i - 1 + N) % N]).normalize());
  for (let i = 0; i < N; i++) {
    const a = T[(i - 3 + N) % N], b = T[(i + 3) % N];
    const da = Math.atan2(b.x, b.z) - Math.atan2(a.x, a.z), d = ((da + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    K[i] = d / (6 * L / N);
  }
  const K2 = new Float32Array(N); for (let i = 0; i < N; i++) { let s = 0; for (let j = -8; j <= 8; j++) s += K[(i + j + N) % N]; K2[i] = s / 17; }
  for (let i = 0; i < N; i++) {
    const r = new THREE.Vector3().crossVectors(T[i], arriba).normalize();
    r.applyAxisAngle(T[i], clamp(-K2[i] * 22, -.14, .14));
    R.push(r); U.push(new THREE.Vector3().crossVectors(r, T[i]).normalize());
  }
  const en = (i, [a, b]) => { const m = i * L / N; return m >= a && m <= b; };
  const _p = new THREE.Vector3(), _t = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3();
  function marco(d) {
    const x = ((d % L) + L) % L / L * N, i = Math.floor(x) % N, j = (i + 1) % N, f = x - Math.floor(x);
    _p.lerpVectors(P[i], P[j], f); _t.lerpVectors(T[i], T[j], f).normalize(); _r.lerpVectors(R[i], R[j], f).normalize(); _u.lerpVectors(U[i], U[j], f).normalize();
    return i;
  }

  /* ---- los atajos: caminos de tierra (o la cueva) que salen de la pista y vuelven más adelante ---- */
  const atajos = ATAJOS.map((A, n) => {
    const ia = M(A.a), ib = M(A.b), p0 = P[ia], p1 = P[ib], t0 = T[ia], t1 = T[ib];
    const D = Math.hypot(p1.x - p0.x, p1.z - p0.z), m = D * .8, pts = [];
    const lado = Math.sign((p1.x - p0.x) * R[ia].x + (p1.z - p0.z) * R[ia].z) || 1, ladoB = Math.sign((p0.x - p1.x) * R[ib].x + (p0.z - p1.z) * R[ib].z) || 1;
    for (let k = 0; k <= 80; k++) {
      const t = k / 80, h00 = 2 * t ** 3 - 3 * t * t + 1, h10 = t ** 3 - 2 * t * t + t, h01 = -2 * t ** 3 + 3 * t * t, h11 = t ** 3 - t * t;
      const q = new THREE.Vector3().addScaledVector(p0, h00).addScaledVector(t0, h10 * m).addScaledVector(p1, h01).addScaledVector(t1, h11 * m);
      q.y = p0.y + (p1.y - p0.y) * (3 * t * t - 2 * t ** 3); pts.push(q);
    }
    // a pasos iguales de 2 m
    const cum = [0]; for (let k = 1; k < pts.length; k++) cum.push(cum[k - 1] + pts[k].distanceTo(pts[k - 1]));
    const largo = cum[cum.length - 1], nS = Math.max(8, Math.round(largo / 2)), SP = [], ST = [], SR = [], SU = [];
    let j = 0;
    for (let k = 0; k <= nS; k++) { const s = k / nS * largo; while (j < cum.length - 2 && cum[j + 1] < s) j++; const f = (s - cum[j]) / Math.max(1e-6, cum[j + 1] - cum[j]); SP.push(pts[j].clone().lerp(pts[j + 1], f)); }
    for (let k = 0; k <= nS; k++) { const t = SP[Math.min(nS, k + 1)].clone().sub(SP[Math.max(0, k - 1)]).normalize(); ST.push(t); const r = new THREE.Vector3().crossVectors(t, arriba).normalize(); SR.push(r); SU.push(new THREE.Vector3().crossVectors(r, t).normalize()); }
    return Object.assign({}, A, { n, ia, ib, lado, ladoB, largo, SP, ST, SR, SU, sA: ia * L / N, sB: ib * L / N, ancho: 4.6 });
  });
  function marcoAtajo(at, u) {      // u: metros dentro del atajo
    const x = clamp(u / at.largo, 0, 1) * (at.SP.length - 1), i = Math.min(at.SP.length - 2, Math.floor(x)), f = x - i;
    _p.lerpVectors(at.SP[i], at.SP[i + 1], f); _t.lerpVectors(at.ST[i], at.ST[i + 1], f).normalize(); _r.lerpVectors(at.SR[i], at.SR[i + 1], f).normalize(); _u.lerpVectors(at.SU[i], at.SU[i + 1], f).normalize();
  }

  /* ---- puntos de referencia del relieve ---- */
  const medio = (a, b) => { const p = new THREE.Vector3(); let n = 0; for (let i = 0; i < N; i++) if (en(i, [a, b])) { p.add(P[i]); n++; } return p.divideScalar(Math.max(1, n)); };
  const cTunel = medio(TUNEL[0], TUNEL[1]), cPuente = medio(PUENTE[0], PUENTE[1]), iPuente = M((PUENTE[0] + PUENTE[1]) / 2);
  const cCerro = medio(3005, 3197);   // el centro del gancho
  { const at = atajos[1]; const q = at.SP[Math.floor(at.SP.length / 2)]; cCerro.lerp(q, .5); }
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; P.forEach(p => { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); });
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const yPuente = P[iPuente].y, yRio = yPuente - 30;

  /* ---- el terreno: UNA sola superficie continua (sin huecos ni láminas sueltas) ----
     Sigue la altura de la pista, con cerros y laderas alrededor; la pista se "corta" en él,
     el túnel queda bajo una montaña, el puente cruza una cañada con río y, a lo lejos,
     montañas nevadas cierran el horizonte. */
  const ANCHO_C = ANCHO + 1.6;     // asfalto con acotamiento
  const ptsT = [];     // todos los puntos de carretera (pista y atajos) para medir distancias
  for (let i = 0; i < N; i++) {
    const pue = en(i, PUENTE), rh = Math.hypot(R[i].x, R[i].z);
    ptsT.push({ x: P[i].x, y: P[i].y, z: P[i].z, rx: R[i].x / rh, rz: R[i].z / rh, pend: R[i].y / rh, tipo: pue ? 2 : 0, ancho: ANCHO_C, rama: 0, i });
  }
  for (const at of atajos) {
    const n = at.SP.length;
    at.SP.forEach((p, k) => {
      ptsT.push({ x: p.x, y: p.y, z: p.z, rx: at.SR[k].x, rz: at.SR[k].z, pend: 0, tipo: 3, ancho: at.ancho + 1, rama: at.n + 1, i: k });
    });
  }
  const CELDA = 32, hashT = new Map(), llave = (a, b) => (a + 4096) * 8192 + (b + 4096);
  ptsT.forEach((p, k) => { const c = llave(Math.floor(p.x / CELDA), Math.floor(p.z / CELDA)); if (!hashT.has(c)) hashT.set(c, []); hashT.get(c).push(k); });
  function cercanos(x, z) {      // el punto más cercano de cada tramo de carretera cercano (hasta 4 tramos distintos)
    const a = Math.floor(x / CELDA), b = Math.floor(z / CELDA), r = [];
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const l = hashT.get(llave(a + i, b + j)); if (!l) continue;
      for (const k of l) {
        const p = ptsT[k], d2 = (p.x - x) ** 2 + (p.z - z) ** 2;
        let m = -1;
        for (let q = 0; q < r.length; q++) { const o = r[q].p; if (o.rama === p.rama && (p.rama ? Math.abs(o.i - p.i) < 25 : Math.min(Math.abs(o.i - p.i), N - Math.abs(o.i - p.i)) < 40)) { m = q; break; } }
        if (m >= 0) { if (d2 < r[m].d2) r[m] = { d2, p }; }
        else if (r.length < 4) r.push({ d2, p });
        else { let w = 0; for (let q = 1; q < 4; q++) if (r[q].d2 > r[w].d2) w = q; if (d2 < r[w].d2) r[w] = { d2, p }; }
      }
    }
    r.sort((u, v) => u.d2 - v.d2); for (const q of r) q.d = Math.sqrt(q.d2);
    return r;
  }
  // distancia suave a la carretera en todo el mapa (transformada de distancia en dos pasadas)
  const DG = 16, dgx0 = cx - 4200, dgz0 = cz - 4200, dgn = Math.ceil(8400 / DG) + 1, distG = new Float32Array(dgn * dgn).fill(1e6);
  for (const p of ptsT) { const i = Math.round((p.x - dgx0) / DG), j = Math.round((p.z - dgz0) / DG); if (i >= 0 && j >= 0 && i < dgn && j < dgn) { const d = Math.hypot(dgx0 + i * DG - p.x, dgz0 + j * DG - p.z); if (d < distG[j * dgn + i]) distG[j * dgn + i] = d; } }
  { const r2 = DG * Math.SQRT2;
    for (let j = 0; j < dgn; j++) for (let i = 0; i < dgn; i++) { const k = j * dgn + i; let d = distG[k]; if (i) d = Math.min(d, distG[k - 1] + DG); if (j) { d = Math.min(d, distG[k - dgn] + DG); if (i) d = Math.min(d, distG[k - dgn - 1] + r2); if (i < dgn - 1) d = Math.min(d, distG[k - dgn + 1] + r2); } distG[k] = d; }
    for (let j = dgn - 1; j >= 0; j--) for (let i = dgn - 1; i >= 0; i--) { const k = j * dgn + i; let d = distG[k]; if (i < dgn - 1) d = Math.min(d, distG[k + 1] + DG); if (j < dgn - 1) { d = Math.min(d, distG[k + dgn] + DG); if (i < dgn - 1) d = Math.min(d, distG[k + dgn + 1] + r2); if (i) d = Math.min(d, distG[k + dgn - 1] + r2); } distG[k] = d; } }
  function distPista(x, z) {
    const fx = clamp((x - dgx0) / DG, 0, dgn - 1.001), fz = clamp((z - dgz0) / DG, 0, dgn - 1.001), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    const a = distG[j * dgn + i], b = distG[j * dgn + i + 1], c = distG[(j + 1) * dgn + i], d = distG[(j + 1) * dgn + i + 1];
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  // base: la altura promedio de la pista alrededor (en una rejilla gruesa), para que el terreno la acompañe
  const BASE_P = 80, bx0 = cx - 4200, bz0 = cz - 4200, bn = Math.ceil(8400 / BASE_P) + 1, base = new Float32Array(bn * bn);
  const sub = P.filter((_, i) => i % 9 === 0);
  for (let j = 0; j < bn; j++) for (let i = 0; i < bn; i++) {
    const x = bx0 + i * BASE_P, z = bz0 + j * BASE_P; let sw = 0, sy = 0;
    for (const p of sub) { const w = 1 / ((p.x - x) ** 2 + (p.z - z) ** 2 + 900); sw += w; sy += w * p.y; }
    base[j * bn + i] = sy / sw;
  }
  function alturaBase(x, z) {
    const fx = clamp((x - bx0) / BASE_P, 0, bn - 1.001), fz = clamp((z - bz0) / BASE_P, 0, bn - 1.001), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    const a = base[j * bn + i], b = base[j * bn + i + 1], c = base[(j + 1) * bn + i], d = base[(j + 1) * bn + i + 1];
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  const g2 = (x, z, c, s) => Math.exp(-((x - c.x) ** 2 + (z - c.z) ** 2) / (2 * s * s));
  const tP = T[iPuente], rP = R[iPuente];
  function natural(x, z, dPista) {
    let h = alturaBase(x, z) + (fbm(x, z) * 18 + 9) * sm(14, 170, dPista);
    h += 125 * g2(x, z, cTunel, 165);                                       // la montaña del túnel
    h += 30 * g2(x, z, cCerro, 30);                                         // el cerro de la cueva
    const a = (x - cPuente.x) * tP.x + (z - cPuente.z) * tP.z, l = (x - cPuente.x) * rP.x + (z - cPuente.z) * rP.z;
    const cañada = Math.exp(-(a * a) / (2 * 26 * 26)) * sm(900, 400, Math.abs(l));
    h = h * (1 - cañada) + Math.min(h, yRio - 2 + Math.abs(a) * .25) * cañada;   // la cañada del río
    const rc = Math.hypot((x - cx) / 1.1, z - cz);
    h += sm(1050, 2700, rc) * (230 + 170 * fbm(x * .4 + 90, z * .4 - 40));   // montañas lejanas
    return h;
  }
  function objetivo(p, x, z, d, nat) {
    const s = (x - p.x) * p.rx + (z - p.z) * p.rz, a = Math.abs(s), yR = p.y + p.pend * s, W = p.ancho;
    if (p.tipo === 1) return [Math.max(nat, yR + 17), sm(W + 7, W + 24, a)];
    if (p.tipo === 2) return [Math.min(nat, yR - 9), sm(W + 3, W + 20, a)];
    if (p.tipo === 4) return [Math.max(nat, yR + 10), sm(W + 3, W + 13, a)];
    return [yR - .5, sm(W + 1, W + 1 + (p.rama ? 11 : 22), a)];
  }
  function altura(x, z) {
    const cs = cercanos(x, z), nat = natural(x, z, distPista(x, z));
    let sh = nat, sw = 1;
    for (const c of cs) { const [h, t] = objetivo(c.p, x, z, c.d, nat); const w = (1 - t) * (1 - t) / (t * t + 1e-4); sh += h * w; sw += w; }
    let h = sh / sw;
    for (const c of cs) if (c.p.rama === 0 && c.p.tipo !== 2) {      // sobre el asfalto (y su orilla) nunca sube el terreno
      const p = c.p, s = (x - p.x) * p.rx + (z - p.z) * p.rz;
      if (Math.abs(s) < p.ancho + 1.5) h = Math.min(h, p.y + p.pend * s - .5);
    }
    return h;
  }
  let matTerreno = null;
  // la rejilla
  const PASO = Q.tex >= 2048 ? 4 : Q.tex >= 1024 ? 5 : 6;
  const ejeX = eje(Math.floor((x0 - 280) / PASO) * PASO, x1 + 280, cx - 4000, cx + 4000, PASO), ejeZ = eje(Math.floor((z0 - 280) / PASO) * PASO, z1 + 280, cz - 4000, cz + 4000, PASO);
  const nx = ejeX.length, nz = ejeZ.length, alturas = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) alturas[j * nx + i] = altura(ejeX[i], ejeZ[j]);
  function alturaEn(x, z) {
    const i = buscar(ejeX, x), j = buscar(ejeZ, z), u = clamp((x - ejeX[i]) / (ejeX[i + 1] - ejeX[i]), 0, 1), v = clamp((z - ejeZ[j]) / (ejeZ[j + 1] - ejeZ[j]), 0, 1);
    const a = alturas[j * nx + i], b = alturas[j * nx + i + 1], c = alturas[(j + 1) * nx + i], d = alturas[(j + 1) * nx + i + 1];
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  {
    const pos = new Float32Array(nx * nz * 3), uv = new Float32Array(nx * nz * 2), col = new Float32Array(nx * nz * 3);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i, x = ejeX[i], z = ejeZ[j], y = alturas[k];
      pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z; uv[k * 2] = x / 14; uv[k * 2 + 1] = z / 14;
      const n = .86 + hash2(i * 7, j * 13) * .14; col[k * 3] = n; col[k * 3 + 1] = n; col[k * 3 + 2] = n;
    }
    const idx = new Uint32Array((nx - 1) * (nz - 1) * 6); let q = 0;
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1; idx[q++] = a; idx[q++] = c; idx[q++] = b; idx[q++] = b; idx[q++] = c; idx[q++] = d; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeVertexNormals();
    const pasto = T_('t_pasto', { rep: true }), roca = T_('t_roca', { rep: true });
    const mat = new THREE.MeshStandardMaterial({ map: pasto, vertexColors: true, roughness: .96, metalness: 0 });
    mat.onBeforeCompile = sh => {
      sh.uniforms.mapRoca = { value: roca }; sh.uniforms.alturaNieve = { value: 190 };
      sh.vertexShader = 'varying vec3 vMPos; varying vec3 vMNor;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vMPos = (modelMatrix * vec4(transformed, 1.)).xyz; vMNor = normalize(mat3(modelMatrix) * objectNormal);');
      sh.fragmentShader = 'uniform sampler2D mapRoca; uniform float alturaNieve; varying vec3 vMPos; varying vec3 vMNor;\n' + sh.fragmentShader.replace('#include <map_fragment>', `
        vec3 nW = normalize(vMNor); vec3 bw = pow(abs(nW), vec3(4.)); bw /= (bw.x + bw.y + bw.z);
        vec3 roca = texture2D(mapRoca, vMPos.zy / 12.).rgb * bw.x + texture2D(mapRoca, vMPos.xz / 12.).rgb * bw.y + texture2D(mapRoca, vMPos.xy / 12.).rgb * bw.z;
        vec3 pasto = texture2D(map, vMapUv).rgb;
        float pend = 1. - nW.y, kr = smoothstep(.26, .46, pend);
        float nieve = smoothstep(alturaNieve, alturaNieve + 45., vMPos.y + (roca.r - .5) * 40.) * smoothstep(.8, .45, pend);
        vec3 c = mix(pasto, roca, kr); c = mix(c, vec3(.92, .95, 1.), nieve);
        diffuseColor.rgb *= c;`);
    };
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; scene.add(m); matTerreno = mat;
  }
  // el río al fondo de la cañada
  {
    const g = new THREE.PlaneGeometry(1500, 46, 1, 1); g.rotateX(-Math.PI / 2);
    const agua = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x2e6a8e, roughness: .08, metalness: .35, transparent: true, opacity: .92 }));
    agua.position.set(cPuente.x, yRio + .6, cPuente.z); agua.rotation.y = -Math.atan2(rP.z, rP.x); scene.add(agua);
  }

  /* ---- cielo (las imágenes de la hoja en un domo), niebla y luces ---- */
  const texCielos = {}; for (const C of CIELOS) if (!texCielos[C.tex]) { const t = T_(C.tex); t.wrapS = THREE.MirroredRepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.repeat.set(C.tex === 'cielo_noche' ? 2 : 4, 1); texCielos[C.tex] = t; }   // de noche, 2 veces (una sola luna a la vista)
  const domo = (() => {
    const g = new THREE.SphereGeometry(6000, 48, 24), p = g.attributes.position, uv = g.attributes.uv;
    for (let k = 0; k < p.count; k++) { const el = Math.asin(clamp(p.getY(k) / 6000, -1, 1)); uv.setY(k, clamp(el / (Math.PI * .23), 0, 1)); }
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: texCielos.cielo_dia, side: THREE.BackSide, fog: false, depthWrite: false }));
    m.renderOrder = -10; return m;
  })();
  scene.add(domo);
  // el monte Fuji a lo lejos (con el cielo recortado): se ve desde casi todo el circuito
  {
    const t = T_('fuji_telon'), w = 4200, h = w * 183 / 363;
    const f = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, fog: false, depthWrite: false }));
    const dir = new THREE.Vector3(cTunel.x - cx, 0, cTunel.z - cz).normalize();
    f.position.set(cx + dir.x * 4700, -60 + h / 2, cz + dir.z * 4700); f.lookAt(cx, f.position.y, cz); f.renderOrder = -9; scene.add(f);
  }
  scene.fog = new THREE.Fog(0x8cc4f4, 300, 3600);
  const hemi = new THREE.HemisphereLight(0xdceaff, 0x5a6a40, 1.15); scene.add(hemi);
  const sol = new THREE.DirectionalLight(0xffffff, 2); scene.add(sol, sol.target);
  if (Q.sombras) {
    sol.castShadow = true; sol.shadow.mapSize.set(Q.sombras, Q.sombras);
    const sc = sol.shadow.camera; sc.left = -60; sc.right = 60; sc.top = 60; sc.bottom = -60; sc.near = 10; sc.far = 1100;
    sol.shadow.bias = -.0005; sol.shadow.normalBias = .05;
  }
  const pmrem = renderer ? new THREE.PMREMGenerator(renderer) : null;
  let envRT = null;
  function reflejos() {
    if (!pmrem) return;
    const sk = new THREE.Scene(), d = domo.clone(); d.position.set(0, 0, 0); sk.add(d);
    if (envRT) envRT.dispose();
    envRT = pmrem.fromScene(sk, 0, .1, 9000); scene.environment = envRT.texture; scene.environmentIntensity = cieloAct >= 3 ? .55 : .95;
  }
  const clima = crearClima(Q.lluvia); scene.add(clima.grupo);
  const faros = Q.luces ? new THREE.SpotLight(0xfff0d0, 0, 110, .5, .5, 1.2) : null;
  if (faros) scene.add(faros, faros.target);
  const luzTunel = new THREE.PointLight(0xffc860, 0, 45, 1.4); scene.add(luzTunel);    // el reflejo de las lámparas del túnel sobre tu auto
  let cieloAct = 0, oscuro = 0;
  function ponerCielo(k) {
    cieloAct = k; const C = CIELOS[k];
    domo.material.map = texCielos[C.tex]; domo.material.color.set(C.tinte || '#ffffff'); domo.material.needsUpdate = true;
    scene.fog.color.set(C.niebla); scene.fog.far = C.lluvia ? 2200 : k === 3 ? 2600 : 3600;
    hemi.color.set(C.hemi[0]); hemi.groundColor.set(C.hemi[1]); sol.color.set(C.solCol);
    sol.position.set(...C.solDir).normalize().multiplyScalar(500);
    clima.poner(C.lluvia ? 'lluvia' : 'despejado');
    mojar(!!C.lluvia);
    reflejos();
  }
  const mojables = [];
  function mojar(on) { mojables.forEach(([m, r]) => { m.roughness = on ? r * .38 : r; m.envMapIntensity = on ? 1.8 : 1; }); }

  /* ---- asfalto: el grano de la hoja con las líneas de 4 carriles ---- */
  const lienzoAsf = lienzo(256, 512, (x, w, h) => { x.fillStyle = '#55575c'; x.fillRect(0, 0, w, h); granos(x, w, h, 9000, ['#3c3e42', '#6e7074', '#4a4c50', '#7a7c80']); });
  const asf = new THREE.CanvasTexture(lienzoAsf); asf.colorSpace = THREE.SRGBColorSpace; asf.wrapS = asf.wrapT = THREE.RepeatWrapping; asf.anisotropy = aniso; desechables.push(asf);
  function pintarLineas(x, w, h) {
    // acotamiento de grava, orillas blancas, carriles discontinuos y doble línea amarilla al centro
    for (const x0 of [0, w - 16]) { x.fillStyle = '#7a6c58'; x.fillRect(x0, 0, 16, h); }
    granos(x, 16, h, 500, ['#6a5a44', '#b0a080', '#5a4a36'], 3); x.save(); x.translate(w - 16, 0); granos(x, 16, h, 500, ['#6a5a44', '#b0a080', '#5a4a36'], 3); x.restore();
    x.fillStyle = '#ecece4'; x.fillRect(18, 0, 6, h); x.fillRect(w - 24, 0, 6, h);
    for (const k of [.25, .75]) { x.fillStyle = '#e4e4dc'; for (let y = 0; y < h; y += 128) x.fillRect(18 + (w - 36) * k - 2, y, 4, 64); }
    x.fillStyle = '#e8c030'; x.fillRect(w / 2 - 6, 0, 4, h); x.fillRect(w / 2 + 2, 0, 4, h);
  }
  pintarLineas(lienzoAsf.getContext('2d'), 256, 512); asf.needsUpdate = true;
  { // en cuanto carga, el grano real de la hoja (la parte de asfalto de la imagen de carretera)
    const img = new Image(); img.onload = () => {
      const x = lienzoAsf.getContext('2d'); x.imageSmoothingEnabled = true;
      for (let yy = 0; yy < 512; yy += 128) for (let xx = 0; xx < 256; xx += 64) x.drawImage(img, 150, 120, 48, 80, xx, yy, 64, 128);
      x.globalAlpha = .35; granos(x, 256, 512, 3000, ['#3c3e42', '#6e7074']); x.globalAlpha = 1;
      pintarLineas(x, 256, 512); asf.needsUpdate = true;
    }; img.src = DIR + 'asfalto.png';
  }
  function cinta(rango, sIzq, sDer, alto, uvPor, opciones = {}) {      // una tira sobre la pista (o un atajo) entre dos distancias laterales
    const { pts = P, rs = R, us = U, cerrada = false } = opciones;
    if (cerrada) rango = rango.concat([rango[0]]);
    const pos = [], uv = [], idx = [], n = rango.length;
    rango.forEach((k, q) => {
      const p = pts[k], r = rs[k], u = us[k], v = q * (opciones.paso || L / N) / uvPor;
      for (const [s, uu] of [[sIzq, 0], [sDer, 1]]) { const w = p.clone().addScaledVector(r, s).addScaledVector(u, alto); pos.push(w.x, w.y, w.z); uv.push(uu, v); }
    });
    for (let q = 0; q < n - 1; q++) { const a = q * 2, b = (q + 1) * 2; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  }
  const todas = [...Array(N).keys()];
  {
    const mA = new THREE.MeshStandardMaterial({ map: asf, roughness: .86, metalness: 0 }); mojables.push([mA, .86]);
    const m = new THREE.Mesh(cinta(todas, -ANCHO_C, ANCHO_C, .02, 22, { cerrada: true }), mA); m.receiveShadow = true; scene.add(m);
  }
  // línea de meta a cuadros
  {
    const t = texMeta(); t.repeat.set(4, 1); t.anisotropy = aniso;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(ANCHO * 2, 2.4), new THREE.MeshStandardMaterial({ map: t, roughness: .8, polygonOffset: true, polygonOffsetFactor: -2 }));
    marco(0); m.position.copy(_p).addScaledVector(_u, .05); m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(_r, _t.clone(), _u)); scene.add(m);
  }
  // bordillos rojo y blanco por dentro de las curvas cerradas
  {
    const t = new THREE.CanvasTexture(lienzo(16, 64, (x, w, h) => { x.fillStyle = '#e8e8e8'; x.fillRect(0, 0, w, h); x.fillStyle = '#d8261e'; x.fillRect(0, 0, w, h / 2); }));
    t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; desechables.push(t);
    const mat = new THREE.MeshStandardMaterial({ map: t, roughness: .6, polygonOffset: true, polygonOffsetFactor: -3 });
    let tramo = [], lado = 0;
    const cerrar = () => { if (tramo.length > 4) { const s0 = lado > 0 ? ANCHO - .4 : -ANCHO - 1.2, s1 = lado > 0 ? ANCHO + 1.2 : -ANCHO + .4; scene.add(new THREE.Mesh(cinta(tramo, s0, s1, .06, 3.2), mat)); } tramo = []; };
    for (let i = 0; i < N; i++) {
      const l = -Math.sign(K2[i]);
      if (Math.abs(K2[i]) > 1 / 95 && !en(i, TUNEL) && !en(i, PUENTE)) { if (l !== lado) cerrar(); lado = l; tramo.push(i); } else cerrar();
    }
    cerrar();
  }
  // la sombra dentro del túnel (el asfalto se oscurece y se aclara en las bocas)
  {
    const rango = todas.filter(i => en(i, [TUNEL[0] - 2, TUNEL[1] + 2]));
    const g = cinta(rango, -ANCHO_C - .2, ANCHO_C + .2, .07, 1e9), col = [];
    rango.forEach(i => { const m = i * L / N, a = sm(TUNEL[0] - 2, TUNEL[0] + 22, m) * sm(TUNEL[1] + 2, TUNEL[1] - 22, m); col.push(a, a, a, a, a, a); });
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x000000, vertexColors: false, transparent: true, opacity: .62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
    m.material.onBeforeCompile = sh => { sh.vertexShader = 'attribute vec3 color; varying float vA;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vA = color.r;'); sh.fragmentShader = 'varying float vA;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', 'diffuseColor.a *= vA;\n#include <opaque_fragment>'); };
    scene.add(m);
  }

  /* ---- guardarrieles (la imagen de la hoja), con huecos en el túnel, el puente y la entrada de los atajos ---- */
  {
    const t = T_('riel_postes', { rep: true }); t.wrapT = THREE.ClampToEdgeWrapping;
    const mat = new THREE.MeshStandardMaterial({ map: t, alphaTest: .45, side: THREE.DoubleSide, metalness: .55, roughness: .4 });
    const hueco = (i, lado) => en(i, [TUNEL[0] - 3, TUNEL[1] + 3]) || en(i, [PUENTE[0] - 4, PUENTE[1] + 4]) || atajos.some(at => (at.lado === lado && Math.abs(i - at.ia) < 9) || (at.ladoB === lado && Math.abs(i - at.ib) < 9));
    for (const lado of [-1, 1]) {
      let tramo = [];
      const cerrar = () => {
        if (tramo.length > 2) {
          const pos = [], uv = [], idx = [];
          tramo.forEach((i, q) => { const b = P[i].clone().addScaledVector(R[i], (ANCHO + 2.2) * lado); pos.push(b.x, b.y - .05, b.z, b.x, b.y + 1.15, b.z); const v = q * L / N / 4.8; uv.push(v, 0, v, 1); if (q) { const a = (q - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } });
          const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
          const m = new THREE.Mesh(g, mat); m.castShadow = Q.sombras >= 2048; m.receiveShadow = true; scene.add(m);
        }
        tramo = [];
      };
      for (let i = 0; i <= N; i++) { const k = i % N; if (hueco(k, lado)) cerrar(); else tramo.push(k); }
      cerrar();
    }
  }

  /* ---- el techo de montaña sobre el túnel y la cueva ----
     El terreno se corta en zanja hasta la carretera; encima va la ladera "como si no estuviera
     cortada" y, en cada boca, una pared de roca desde la bóveda hasta la cima. Así la boca se ve
     abierta y la montaña, entera. */
  function techo(rango, pts, rs, us, sMax, sFlat, minAlto, sHueco, yHueco) {
    const nl = 24, col = [], pos = [], uv = [], idx = [];
    const altoEn = (p, r, u, s) => { const w = p.clone().addScaledVector(r, s), a = Math.abs(s); const yR = w.y; const nat = natural(w.x, w.z, distPista(w.x, w.z)); return [w, Math.max(nat, yR + minAlto * (1 - sm(sFlat, sMax - 2, a)))]; };
    rango.forEach((k, q) => { for (let j = 0; j <= nl; j++) { const s = -sMax + 2 * sMax * j / nl, [w, y] = altoEn(pts[k], rs[k], us[k], s); pos.push(w.x, y, w.z); uv.push(w.x / 14, w.z / 14); col.push(.9, .9, .9); } });
    for (let q = 0; q < rango.length - 1; q++) for (let j = 0; j < nl; j++) { const a = q * (nl + 1) + j, b = a + nl + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    // las dos paredes de las bocas
    for (const [k, sg] of [[rango[0], 1], [rango[rango.length - 1], -1]]) {
      const base = pos.length / 3;
      for (let j = 0; j <= nl; j++) {
        const s = -sMax + 2 * sMax * j / nl, [w, y] = altoEn(pts[k], rs[k], us[k], s);
        const abajo = Math.abs(s) < sHueco ? w.y + yHueco : Math.min(y, alturaEn(w.x, w.z) - .5);
        pos.push(w.x, y, w.z, w.x, abajo, w.z); uv.push(w.x / 14, y / 14, w.x / 14, abajo / 14); col.push(.85, .85, .85, .85, .85, .85);
      }
      for (let j = 0; j < nl; j++) { const a = base + j * 2, b = a + 2; if (sg > 0) idx.push(a, a + 1, b, a + 1, b + 1, b); else idx.push(a, b, a + 1, a + 1, b, b + 1); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, matTerreno.clone()); m.material.side = THREE.DoubleSide; m.material.onBeforeCompile = matTerreno.onBeforeCompile; m.receiveShadow = true; m.castShadow = !!Q.sombras; scene.add(m);
  }

  /* ---- el túnel: bóveda de piedra con lámparas, y la fachada de la hoja en cada boca ---- */
  const WT = 10.8, perfilT = [[-WT, -.4], [-WT, 0], [-WT * .88, 4.3], [-WT * .76, 8.57], [-WT * .4, 9.05], [0, 9.2], [WT * .4, 9.05], [WT * .76, 8.57], [WT * .88, 4.3], [WT, 0], [WT, -.4]];
  const lamparas = [];
  function tubo(rango, perfil, pts, rs, us, paso, mat) {
    const pos = [], uv = [], idx = [], np = perfil.length;
    const per = [0]; for (let k = 1; k < np; k++) per.push(per[k - 1] + Math.hypot(perfil[k][0] - perfil[k - 1][0], perfil[k][1] - perfil[k - 1][1]));
    rango.forEach((i, q) => perfil.forEach(([s, y], k) => { const w = pts[i].clone().addScaledVector(rs[i], s).addScaledVector(us[i], y); pos.push(w.x, w.y, w.z); uv.push(per[k] / 4, q * paso / 4); }));
    for (let q = 0; q < rango.length - 1; q++) for (let k = 0; k < np - 1; k++) { const a = q * np + k, b = a + np; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.castShadow = !!Q.sombras; m.receiveShadow = true; scene.add(m); return m;
  }
  {
    const rango = todas.filter(i => en(i, TUNEL));
    techo(rango.filter((_, q) => q % 2 === 0 || q === rango.length - 1), P, R, U, ANCHO_C + 23, ANCHO_C + 6, 14, WT + .2, 9.4);
    tubo(rango, perfilT, P, R, U, L / N, new THREE.MeshStandardMaterial({ map: T_('t_muro', { rep: true }), color: 0x8a8a8a, roughness: .9, side: THREE.DoubleSide }));
    // lámparas amarillas a los lados de la bóveda, como en la imagen
    const geoL = new THREE.BoxGeometry(1.1, .35, .6), matL = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc040).multiplyScalar(2.2), toneMapped: false });
    const im = new THREE.InstancedMesh(geoL, matL, Math.ceil(rango.length / 6) * 2); let n = 0; const o = new THREE.Object3D();
    for (let q = 3; q < rango.length; q += 6) for (const sg of [-1, 1]) {
      const i = rango[q], w = P[i].clone().addScaledVector(R[i], sg * WT * .74).addScaledVector(U[i], 7.9);
      o.position.copy(w); o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(R[i], U[i], T[i].clone().negate())); o.updateMatrix(); im.setMatrixAt(n++, o.matrix);
      if (q % 12 === 3) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: brillo, color: 0xffb030, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .8 })); s.position.copy(w); s.scale.setScalar(3.2); scene.add(s); lamparas.push(s); }
    }
    im.count = n; scene.add(im);
    // las dos fachadas (la imagen de la hoja con la boca recortada)
    const tf = T_('tunel_portal'), Wp = 2 * WT / .69, Hp = Wp * 143 / 299;
    const matF = new THREE.MeshStandardMaterial({ map: tf, transparent: true, alphaTest: .5, roughness: .85, side: THREE.DoubleSide });
    for (const [mm, haciaAfuera] of [[TUNEL[0], -1], [TUNEL[1], 1]]) {
      marco(mm); const f = new THREE.Mesh(new THREE.PlaneGeometry(Wp, Hp), matF);
      const atras = _t.clone().multiplyScalar(haciaAfuera);
      f.position.copy(_p).addScaledVector(_u, Hp / 2 - .4).addScaledVector(atras, .05);
      f.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(_u, atras), _u, atras)); f.castShadow = !!Q.sombras; scene.add(f);
    }
  }
  /* ---- el puente: losa de concreto con muretes y pilares hasta el fondo de la cañada ---- */
  {
    const rango = todas.filter(i => en(i, [PUENTE[0] - 6, PUENTE[1] + 6]));
    const muroT = T_('t_muro', { rep: true }), matC = new THREE.MeshStandardMaterial({ map: muroT, color: 0xb4b0a8, roughness: .85, side: THREE.DoubleSide });
    // losa: lados y panza
    for (const [s0, y0, s1, y1] of [[-ANCHO_C - .4, .05, -ANCHO_C - .4, -1.9], [ANCHO_C + .4, .05, ANCHO_C + .4, -1.9], [-ANCHO_C - .4, -1.9, ANCHO_C + .4, -1.9]]) {
      const pos = [], uv = [], idx = [];
      rango.forEach((i, q) => { for (const [s, y, u] of [[s0, y0, 0], [s1, y1, 1]]) { const w = P[i].clone().addScaledVector(R[i], s).addScaledVector(U[i], y); pos.push(w.x, w.y, w.z); uv.push(u, q * L / N / 4); } if (q) { const a = (q - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, matC); m.receiveShadow = true; m.castShadow = !!Q.sombras; scene.add(m);
    }
    // muretes a los lados
    for (const lado of [-1, 1]) tubo(rango, [[(ANCHO_C + .1) * lado, 0], [(ANCHO_C + .1) * lado, 1.1], [(ANCHO_C + .6) * lado, 1.1], [(ANCHO_C + .6) * lado, -.1]], P, R, U, L / N, matC);
    // pilares
    const geoP = new THREE.BoxGeometry(2.2, 1, 2.2); geoP.translate(0, -.5, 0);
    for (let q = 6; q < rango.length - 6; q += 14) for (const lado of [-1, 1]) {
      const i = rango[q], b = P[i].clone().addScaledVector(R[i], (ANCHO - 2) * lado).addScaledVector(U[i], -1.9), fondo = alturaEn(b.x, b.z);
      if (b.y - fondo < 2) continue;
      const p = new THREE.Mesh(geoP, matC); p.position.copy(b); p.scale.y = b.y - fondo + 1; p.castShadow = !!Q.sombras; p.receiveShadow = true; scene.add(p);
    }
  }

  /* ---- los atajos: camino de tierra; en la cueva, piso de piedra y bóveda de roca ---- */
  for (const at of atajos) {
    const n = at.SP.length, paso = at.largo / (n - 1);
    // el camino empieza donde termina el asfalto (no se encima a la pista)
    const fuera = k => { const p = at.SP[k], c = cercanos(p.x, p.z).find(q => q.p.rama === 0); return !c || c.d > ANCHO_C - .5; };
    const rango = [...Array(n).keys()].filter(fuera);
    const tierra = T_(at.tipo === 'cueva' ? 't_empedrado' : 't_pasto_seco', { rep: true });
    const m = new THREE.Mesh(cinta(rango, -at.ancho, at.ancho, .05, 6, { pts: at.SP, rs: at.SR, us: at.SU, paso }), new THREE.MeshStandardMaterial({ map: tierra, roughness: .95, polygonOffset: true, polygonOffsetFactor: -1 }));
    m.receiveShadow = true; scene.add(m);
    if (at.tipo === 'cueva') {
      const rc = [...Array(n).keys()].filter(k => { const mm = k * paso; return mm > 18 && mm < at.largo - 18; });
      const perfil = []; for (let k = 0; k <= 12; k++) { const a = Math.PI * k / 12; perfil.push([-Math.cos(a) * (at.ancho + 1.6), Math.sin(a) * 7.2 - .3]); }
      perfil.unshift([-(at.ancho + 1.6), -.8]); perfil.push([at.ancho + 1.6, -.8]);
      techo(rc, at.SP, at.SR, at.SU, at.ancho + 1 + 12, at.ancho + 3, 9.5, at.ancho + 1.9, 7.2);
      const cueva = tubo(rc, perfil, at.SP, at.SR, at.SU, paso, new THREE.MeshStandardMaterial({ map: T_('t_roca', { rep: true }), color: 0x6a645c, roughness: 1, side: THREE.DoubleSide }));
      // la roca se ve irregular: cada anillo se mueve un poco
      const pos = cueva.geometry.attributes.position; for (let k = 0; k < pos.count; k++) { const j = k % perfil.length; if (j > 1 && j < perfil.length - 2) { const q = (k / perfil.length) | 0, r = at.SR[rc[q]], o = (hash2(k, 77) - .5) * .9; pos.setXYZ(k, pos.getX(k) + r.x * o, pos.getY(k) + (hash2(k, 31) - .5) * .5, pos.getZ(k) + r.z * o); } }
      cueva.geometry.computeVertexNormals();
      // antorchas
      for (let q = 6; q < rc.length; q += 18) { const k = rc[q], w = at.SP[k].clone().addScaledVector(at.SR[k], (at.ancho + .9) * (q % 36 ? 1 : -1)).addScaledVector(at.SU[k], 4.2); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: brillo, color: 0xff9a30, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); s.position.copy(w); s.scale.setScalar(2.6); scene.add(s); lamparas.push(s); }
      // un arco de roca en cada boca
      for (const k of [rc[0], rc[rc.length - 1]]) {
        const arco = new THREE.Mesh(new THREE.TorusGeometry(at.ancho + 2.4, 1.6, 6, 10, Math.PI), cueva.material); arco.position.copy(at.SP[k]).addScaledVector(at.SU[k], -.3);
        arco.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(at.SR[k], at.SU[k], at.ST[k].clone().negate())); arco.scale.y = 1.25; scene.add(arco);
      }
    }
  }

  /* ---- árboles y matas: los dibujos de la hoja en dos planos cruzados ---- */
  const ESPECIES = [
    { n: 'pino1', w: 5.6, h: 9, p: .3 }, { n: 'pino2', w: 6.4, h: 8.5, p: .22 }, { n: 'cipres', w: 3.6, h: 10, p: .1 },
    { n: 'arbol', w: 6.7, h: 8, p: .2 }, { n: 'arbusto', w: 3.4, h: 2.6, p: .18 }
  ];
  const DECOR = [{ n: 'flores', w: 2.6, h: 1.2 }, { n: 'pasto', w: 1.1, h: 1.05 }];
  function cruzados(w, h) {
    const a = new THREE.PlaneGeometry(w, h), b = new THREE.PlaneGeometry(w, h); a.translate(0, h / 2 - .15, 0); b.translate(0, h / 2 - .15, 0); b.rotateY(Math.PI / 2);
    const g = mergeGeometries([a, b]); const nn = g.attributes.normal; for (let k = 0; k < nn.count; k++) nn.setXYZ(k, 0, 1, 0); return g;
  }
  function bajoTecho(x, z) {      // dentro de la zanja del túnel o de la cueva (ahí arriba va el techo de montaña)
    for (const c of cercanos(x, z)) {
      if (c.p.rama === 0 && c.d < ANCHO_C + 25 && en(c.p.i, [TUNEL[0] - 2, TUNEL[1] + 2])) return true;
      if (c.p.rama === 2 && c.d < atajos[1].ancho + 14) { const mm = c.p.i / (atajos[1].SP.length - 1) * atajos[1].largo; if (mm > 16 && mm < atajos[1].largo - 16) return true; }
    }
    return false;
  }
  const lejosDeTodo = (x, z, margen) => { const c = cercanos(x, z); return !c.length || c[0].d > (c[0].p.rama ? c[0].p.ancho : ANCHO_C) + margen; };
  function pendienteEn(x, z) { const e = 2, a = alturaEn(x + e, z) - alturaEn(x - e, z), b = alturaEn(x, z + e) - alturaEn(x, z - e); return Math.hypot(a, b) / (2 * e); }
  const unaCara = m => { m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;'); }; return m; };   // las dos caras del dibujo con la misma luz
  function sembrar(lista, total, radio, margen, alturaMax) {
    const ms = lista.map(E => { const t = T_(E.n); const mt = unaCara(new THREE.MeshStandardMaterial({ map: t, alphaTest: .5, side: THREE.DoubleSide, roughness: 1 })); return { E, im: new THREE.InstancedMesh(cruzados(E.w, E.h), mt, total), n: 0 }; });
    const o = new THREE.Object3D(), c = new THREE.Color();
    for (let k = 0, intentos = 0; k < total && intentos < total * 6; intentos++) {
      const i = (Math.random() * N) | 0, lado = Math.random() < .5 ? -1 : 1, d = ANCHO_C + margen + Math.random() * radio;
      const x = P[i].x + R[i].x * d * lado + (Math.random() - .5) * 20, z = P[i].z + R[i].z * d * lado + (Math.random() - .5) * 20;
      if (!lejosDeTodo(x, z, margen) || bajoTecho(x, z)) continue;
      const y = alturaEn(x, z); if (y > alturaMax || pendienteEn(x, z) > .62 || y < yRio + 3 && Math.abs((x - cPuente.x) * tP.x + (z - cPuente.z) * tP.z) < 60) continue;
      let r = Math.random(), e = ms[0]; if (lista.length > 1) for (const q of ms) { r -= q.E.p; if (r <= 0) { e = q; break; } }
      const s = .8 + Math.random() * .6; o.position.set(x, y, z); o.rotation.set(0, Math.random() * 6.3, 0); o.scale.set(s, s * (.9 + Math.random() * .25), s); o.updateMatrix();
      e.im.setMatrixAt(e.n, o.matrix); e.im.setColorAt(e.n, c.setHSL(0, 0, .82 + Math.random() * .2)); e.n++; k++;
    }
    ms.forEach(q => { q.im.count = q.n; q.im.castShadow = Q.sombras >= 2048; q.im.receiveShadow = !!Q.sombras; scene.add(q.im); });
  }
  sembrar(ESPECIES, Math.round(3200 * Math.max(.45, Q.densidad)), 230, 6, 205);
  sembrar(DECOR.map(d => Object.assign({ p: .5 }, d)), Math.round(900 * Math.max(.45, Q.densidad)), 14, 1.5, 200);
  // matas que esconden la entrada de los atajos (para eso son secretos)
  {
    const t = T_('arbusto'), mt = unaCara(new THREE.MeshStandardMaterial({ map: t, alphaTest: .5, side: THREE.DoubleSide, roughness: 1 })), g = cruzados(3.4, 2.6);
    for (const at of atajos) {
      const n = at.SP.length, libre = k => { const p = at.SP[k], c = cercanos(p.x, p.z).find(q => q.p.rama === 0); return !c || c.d > ANCHO_C + 4; };
      let k0 = 0; while (k0 < n - 1 && !libre(k0)) k0++;
      let k1 = n - 1; while (k1 > 0 && !libre(k1)) k1--;
      for (const k of [k0 + 2, k1 - 2]) for (let q = 0; q < 6; q++) {
        const kk = clamp(k + (q - 2.5) * 2 | 0, 0, n - 1), lado = q % 2 ? 1 : -1;
        const w = at.SP[kk].clone().addScaledVector(at.SR[kk], (at.ancho + 1.4 + (q >> 1) * .6) * lado);
        if (!lejosDeTodo(w.x, w.z, 1)) continue;
        const m = new THREE.Mesh(g, mt); m.position.set(w.x, alturaEn(w.x, w.z), w.z); m.scale.setScalar(1.1 + q * .08); scene.add(m);
      }
    }
  }

  /* ---- señales, letreros y adornos de la hoja ---- */
  function cartel(nombre, w, h, pos, mirarA, alto = 0, espejo = false, poste = true) {
    const t = T_(nombre); const g = new THREE.Group(); g.position.copy(pos);
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, alphaTest: .45, side: THREE.DoubleSide, roughness: .7 }));
    pl.position.y = alto + h / 2; if (espejo) pl.scale.x = -1; g.add(pl);
    if (poste && alto > .2) { const p = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, alto, 6), matPoste); p.position.y = alto / 2; g.add(p); }
    g.lookAt(mirarA.x, pos.y, mirarA.z); scene.add(g); return g;
  }
  const matPoste = new THREE.MeshStandardMaterial({ color: 0x8a8e96, metalness: .6, roughness: .45 });
  const enPista = (m, s, h = 0) => { marco(m); return _p.clone().addScaledVector(_r, s).addScaledVector(_u, h); };
  const mirando = (m, atras = 30) => { marco(m - atras); return _p.clone(); };     // un letrero mira al tráfico que viene
  // advertencias antes de las curvas cerradas (y la de camino sinuoso antes de las eses)
  {
    let m = 0;
    for (const c of RUTA) {
      const largo = c[0] === 'S' ? c[1] : (() => { const a = c[1] * Math.PI / 180, r = c[2], n = Math.max(4, Math.floor(a * r / 2)); return n * 2 * r * Math.sin(a / n / 2); })();
      if (c[0] !== 'S' && c[2] <= 80 && !(m > TUNEL[0] - 40 && m < TUNEL[1] + 40)) {
        const mm = m - 55, s = ANCHO + 4.2;
        const sinuosa = (m > 2280 && m < 2300) || (m > 610 && m < 620);
        cartel(sinuosa ? 'senal_sinuosa' : 'senal_curva', 2.2, 2.4, enPista(mm, s), mirando(mm), 1.8, !sinuosa && c[0] === 'L');
        // chevrones por fuera de la curva
        for (let q = 8; q < largo - 6; q += 14) { const lado = c[0] === 'R' ? -1 : 1; cartel('chevron', 1.6, 1.6, enPista(m + q, (ANCHO + 3.4) * lado), mirando(m + q, 20), .7, c[0] === 'L'); }
      }
      m += largo;
    }
  }
  // la recta de salida: anuncios, banderas y semáforo
  [['letrero_tubogp', 60, -1], ['letrero_speed', 140, 1], ['letrero_racing', 220, -1], ['letrero_tubogp', 1880, 1], ['letrero_racing', 2400, -1], ['letrero_speed', 3330, 1], ['letrero_racing', 3600, -1]]
    .forEach(([n, m, lado]) => cartel(n, 9, 4.6, enPista(m, (ANCHO + 6.5) * lado), mirando(m, 60), 0, false, false));
  for (let m = -60; m < 300; m += 24) for (const lado of [-1, 1]) {
    const n = ['bandera_azul', 'bandera_roja', 'bandera_meta'][(Math.round((m + 60) / 24) + (lado > 0 ? 1 : 0)) % 3];
    const g = cartel(n, 1.2, 3.2, enPista(m, (ANCHO + 3.4) * lado), mirando(m, -1), 2.2); g.rotateY(Math.PI / 2);
  }
  { const sem = cartel('semaforo', 1, 3.5, enPista(-3, ANCHO + 3.2), mirando(-3, 40), 3.6); }
  cartel('senal_fuji', 4.6, 1.9, enPista(TUNEL[0] - 140, ANCHO + 4), mirando(TUNEL[0] - 140), 2.6);
  cartel('senal_tokyo', 4.6, 1.9, enPista(3480, ANCHO + 4), mirando(3480), 2.6);
  // barreras: rojas y blancas en las bocas del túnel, amarillas y negras por fuera de las horquillas
  {
    const geo = new THREE.BoxGeometry(2.9, .8, .6); geo.translate(0, .4, 0);
    const mats = { barrera_roja: new THREE.MeshStandardMaterial({ map: T_('barrera_roja'), roughness: .6 }), barrera_amarilla: new THREE.MeshStandardMaterial({ map: T_('barrera_amarilla'), roughness: .6 }) };
    const poner = (n, m, s) => { marco(m); const b = new THREE.Mesh(geo, mats[n]); b.position.copy(_p).addScaledVector(_r, s); b.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(_t.clone().negate(), _u, _r.clone().negate())); b.castShadow = !!Q.sombras; scene.add(b); };
    for (const mm of [TUNEL[0] - 4, TUNEL[1] + 4]) for (let q = 0; q < 8; q++) for (const lado of [-1, 1]) poner('barrera_roja', mm + (mm < TUNEL[1] ? -q * 3 : q * 3), (ANCHO + 2.4) * lado);
    for (const [m0, m1, lado] of [[1080, 1150, -1], [1286, 1356, 1]]) for (let m = m0; m <= m1; m += 3) poner('barrera_amarilla', m, (ANCHO + 2.6) * lado);
  }
  // conos y bolardos que marcan los atajos (si sabes dónde buscar)
  for (const at of atajos) {
    const k0 = Math.min(at.SP.length - 1, 12);
    for (const sg of [-1, 1]) { const w = at.SP[k0].clone().addScaledVector(at.SR[k0], (at.ancho + .4) * sg); cartel('cono', .7, .9, w, at.SP[0], 0, false, false); }
    for (let k = 20; k < at.SP.length - 20; k += 10) for (const sg of [-1, 1]) { const w = at.SP[k].clone().addScaledVector(at.SR[k], (at.ancho + .6) * sg); if (at.tipo === 'rampa') cartel('bolardo', .35, 1.5, w, at.SP[k - 4], 0, false, false); }
  }

  /* ---- letreros de carrera: START en la meta, NITRO y CASH a lo largo del circuito ---- */
  const LETREROS = [{ s: 0, tipo: 'START' }, { s: .12, tipo: 'NITRO' }, { s: .22, tipo: 'CASH' }, { s: .4, tipo: 'NITRO' }, { s: .47, tipo: 'CASH' }, { s: .63, tipo: 'NITRO' }, { s: .765, tipo: 'CASH' }, { s: .9, tipo: 'NITRO' }];
  const texL = { START: texLetrero('START'), NITRO: texLetrero('NITRO'), CASH: texLetrero('CASH') };
  const matGantry = new THREE.MeshStandardMaterial({ color: 0x3a3e46, metalness: .6, roughness: .45 });
  const focos = [];
  for (const Lt of LETREROS) {
    marco(Lt.s * L - (Lt.s ? 0 : -1.5));
    const g = new THREE.Group(); g.position.copy(_p); g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(_r, _u, _t.clone().negate()));
    for (const x of [-ANCHO - 2.6, ANCHO + 2.6]) { const p = new THREE.Mesh(new THREE.BoxGeometry(.5, 8.2, .5), matGantry); p.position.set(x, 4.1, 0); p.castShadow = !!Q.sombras; g.add(p); }
    const viga = new THREE.Mesh(new THREE.BoxGeometry(ANCHO * 2 + 5.8, .45, .45), matGantry); viga.position.y = 7.6; g.add(viga);
    const tablero = new THREE.Mesh(new THREE.PlaneGeometry(Lt.tipo === 'START' ? 12 : 9, Lt.tipo === 'START' ? 3 : 2.25), new THREE.MeshBasicMaterial({ map: texL[Lt.tipo], side: THREE.DoubleSide, toneMapped: false }));
    tablero.position.set(0, Lt.tipo === 'START' ? 6.1 : 6.4, .36); g.add(tablero);
    const marcoT = new THREE.Mesh(new THREE.BoxGeometry(Lt.tipo === 'START' ? 12.4 : 9.4, Lt.tipo === 'START' ? 3.4 : 2.6, .2), matGantry); marcoT.position.set(0, tablero.position.y, .2); g.add(marcoT);
    if (Lt.tipo !== 'START') for (const x of [-4.7, 4.7]) {
      const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: brillo, color: Lt.tipo === 'NITRO' ? 0xff2020 : 0x3aff5a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      f.position.set(x, 7.6, -.2); f.scale.setScalar(2.4); g.add(f); focos.push({ f, fase: Math.random() * 6 });
    }
    scene.add(g);
  }
  const icoTex = { nitro: texIcono('nitro'), cash: texIcono('cash') };
  const premios = LETREROS.filter(l => l.tipo !== 'START').map(l => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: icoTex[l.tipo === 'NITRO' ? 'nitro' : 'cash'], transparent: true, depthWrite: false })); sp.scale.setScalar(1.7); scene.add(sp);
    return { sp, s: l.s * L, tipo: l.tipo, carril: 0, tomado: -1 };
  });

  /* ---- los autos ---- */
  const flamaTex = new THREE.TextureLoader().load('texturas/flamac_azul.webp'); flamaTex.colorSpace = THREE.SRGBColorSpace;
  const sombraTex = texSombra();
  const coches = [];
  let azar = semilla('rally'), miAuto = 'clipse';
  function armarParrilla(clave) {
    coches.forEach(c => { scene.remove(c.obj); const ud = c.obj.userData; ud.luces.forEach(l => l.material.dispose()); (ud.faros || []).forEach(l => l.material.dispose()); ud.flamas.forEach(f => f.children.forEach(o => o.material.dispose())); if (ud.pint) ud.pint.dispose(); });
    coches.length = 0; azar = semilla(clave || 'rally');
    const cols = COLORES.slice().sort(() => azar() - .5);
    miAuto = NOMBRES_AUTO[Math.floor(azar() * 3)];
    for (let g = 1; g <= TOTAL; g++) {
      const yo = g === TOTAL, fila = Math.floor((g - 1) / 2), carril = (g % 2 ? -1 : 1) * 3.6 + (azar() - .5) * .6;
      let obj;
      if (autosListos) { const k = yo ? miAuto : NOMBRES_AUTO[Math.floor(azar() * 3)]; obj = crearAuto(k, yo ? null : cols[g - 1], Q, brillo, flamaTex, sombraTex); }
      else obj = crearCoche(TIPOS[Math.floor(azar() * TIPOS.length)], yo ? '#d8261e' : cols[g - 1], brillo, flamaTex, sombraTex);
      if (Q.sombras) obj.userData.sombra.material.opacity = .45;
      scene.add(obj);
      const orden = TOTAL - 1 - g;
      const fPasa = yo ? 0 : clamp(.06 + orden / (TOTAL - 2) * .84 + (azar() - .5) * .04, .05, .93);
      const alto = fPasa * (240 + azar() * 160);
      // qué atajos toma en cada vuelta (tú los tomas más seguido; ellos casi nunca)
      const usa = []; for (let v = 0; v < 6; v++) usa.push(atajos.map(() => (yo && window.__rallyAtajos) || azar() < (yo ? .6 : .12)));
      coches.push({ obj, yo, grid: g, gap0: yo ? 0 : (Math.floor((TOTAL - 1) / 2) - fila) * 9 + (g % 2 ? 0 : -1.5), fPasa, alto, carril, x: carril, d: 0, dPrev: 0, ondas: azar() * 6, nitro: 0, rodar: 0, usa, enAtajo: null });
    }
  }
  const gap = (c, fe) => {
    const x = fe / c.fPasa;
    if (x <= 1) return c.gap0 * (1 - x) + c.alto * 4 * x * (1 - x);
    return -1100 * (fe - c.fPasa);
  };

  /* ---- estado de la carrera ---- */
  const T0 = 3.4;
  let ultPos = 0, extra = 0, nitros = 1, nitroT = 0, cash = 0, enfriar = 0, ultD = 0, vel = 0, oleaje = 0, camPos = new THREE.Vector3(), camMira = new THREE.Vector3(), camIni = false, fov = 62;
  const yaTomado = new Set();
  const carrera = {
    pos: TOTAL, total: TOTAL, vel: 0, nitro: 1, cash: 0, vuelta: 1, vueltas: VUELTAS, tiempo: 0, marcha: 1, enNitro: false, aviso: '', avisoK: '', cuenta: '',
    trazo: [], _caja: null, puntos: []
  };
  { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (let i = 0; i < N; i += 8) { a = Math.min(a, P[i].x); b = Math.max(b, P[i].x); c = Math.min(c, P[i].z); d = Math.max(d, P[i].z); }
    const e = Math.max(b - a, d - c); for (let i = 0; i < N; i += 10) carrera.trazo.push([(P[i].x - a) / e, (P[i].z - c) / e]); carrera._caja = { x0: a, z0: c, e }; }
  const lente = { vel: 0, gotas: 0, destello: 0, aberr: .0008, vineta: .26 };
  const avisar = (txt, k) => { carrera.aviso = txt; carrera.avisoK = k || ''; carrera.avisoN = (carrera.avisoN || 0) + 1; };
  function lanzamiento(fe) { const a = .012; return (fe - a * (1 - Math.exp(-fe / a))) / (1 - a * (1 - Math.exp(-1 / a))); }

  let claveAct = '', conModelos = false;
  function nuevaCancion(clave) {
    claveAct = clave; conModelos = autosListos;
    armarParrilla(clave); extra = 0; nitros = 1; cash = 0; nitroT = 0; enfriar = 0; yaTomado.clear(); camIni = false;
    ponerCielo(window.__rallyCielo != null ? window.__rallyCielo : Math.floor(semilla(clave + 'c')() * CIELOS.length));
    premios.forEach(p => { p.carril = [-5.4, -1.8, 1.8, 5.4][Math.floor(azar() * 4)]; });
  }
  nuevaCancion('');

  // ¿en qué atajo va un auto con este avance? (si le toca tomarlo en esta vuelta)
  function atajoDe(c, d) {
    const v = Math.max(0, Math.floor(d / L)), dl = ((d % L) + L) % L;
    for (const at of atajos) if (dl >= at.sA && dl < at.sB && c.usa[Math.min(v, c.usa.length - 1)][at.n]) return at;
    return null;
  }
  const qBase = new THREE.Quaternion(), qGiro = new THREE.Quaternion(), mBase = new THREE.Matrix4(), ejeY = new THREE.Vector3(0, 1, 0), _v = new THREE.Vector3(), _w = new THREE.Vector3();
  function colocar(c, d, x, giro, dt) {
    if (c.enAtajo) marcoAtajo(c.enAtajo.at, c.enAtajo.u); else marco(d);
    c.obj.position.copy(_p).addScaledVector(_r, x).addScaledVector(_u, .02);
    mBase.makeBasis(_r, _u, _v.copy(_t).negate()); qBase.setFromRotationMatrix(mBase);
    qGiro.setFromAxisAngle(ejeY, giro); c.obj.quaternion.copy(qBase).multiply(qGiro);
    const ud = c.obj.userData, v = Math.max(0, (d - c.dPrev) / Math.max(dt, 1e-3));
    c.rodar += v * dt / .37; ud.ruedas.forEach(r => { r.children[0].rotation.x = -c.rodar; });
    ud.cuerpo.position.y = Math.sin(c.rodar * .7 + c.ondas) * (c.enAtajo ? .05 : .015); ud.cuerpo.rotation.z = -giro * .4 + (c.enAtajo ? Math.sin(c.rodar * 1.3) * .02 : 0);
  }

  return {
    scene, cam, tono: true, get expo() { return CIELOS[cieloAct].expo * (1 - oscuro * .12); }, get bloom() { return CIELOS[cieloAct].bloom; }, lente, maxAncho: null,
    get mundo() { return 'Paso del Fuji'; }, get mundoClave() { return 'rally:fuji'; }, get clima() { return CIELOS[cieloAct].nombre; },
    carrera, setColores() {},
    onTrack(clave) { nuevaCancion(String(clave || '')); },
    _irA(f) { this._f = f; },
    _ver(m, lado = 0, alto = 4, atras = 14, mLado = 0, mAlto = 1.5, adelante = 20) { this._camara = { m, lado, alto, atras, mLado, mAlto, adelante }; },
    dispose() { Object.values(texL).forEach(t => t.dispose()); desechables.forEach(t => t.dispose()); if (envRT) envRT.dispose(); if (pmrem) pmrem.dispose(); },
    update(dt, au, t) {
      if (autosListos && !conModelos) { conModelos = true; armarParrilla(claveAct); }
      const Pl = typeof Player !== 'undefined' && Player.now ? Player.now() : { pos: 0, dur: 0, playing: false };
      const dur = Pl.dur > T0 + 8 ? Pl.dur : 200, pos = this._f != null ? this._f * dur : (Pl.pos || 0);
      const fe = clamp((pos - T0) / (dur - T0 - 1.2), 0, 1), corriendo = pos > T0 && Pl.playing !== false;
      const vueltas = clamp(Math.round(dur * 58 / L), 1, 5);
      const base = vueltas * L * lanzamiento(fe) + Math.max(0, pos - (dur - 1.2)) * 40;
      enfriar -= dt;
      if (corriendo && nitroT <= 0 && nitros > 0 && enfriar <= 0 && au.beat && au.bass > .62 && fe > .03 && fe < .97) { nitros--; nitroT = 2.6; enfriar = 7; avisar('¡NITRO!', 'nitro'); }
      if (nitroT > 0) { nitroT -= dt; extra += 17 * dt; } else extra = Math.max(0, extra - extra * .05 * dt);
      if (fe >= .97) extra *= Math.max(0, 1 - dt * .5);
      oleaje += ((au.level - .3) * 5 - oleaje) * Math.min(1, dt * 1.2);
      const yo = coches[coches.length - 1];
      let dYo = base - 4 + extra + (corriendo ? oleaje : 0);
      // los atajos: tú avanzas por el camino de tierra a tu velocidad y, al salir, ya ganaste lo que te ahorraste
      if (yo.enAtajo) {
        const ea = yo.enAtajo; ea.u = dYo - ea.d0;
        if (ea.u >= ea.at.largo) { extra += ea.at.sB - ea.at.sA - ea.at.largo; dYo += ea.at.sB - ea.at.sA - ea.at.largo; yo.enAtajo = null; }
        else if (dYo < ea.d0 - 5 || dYo - ea.d0 > ea.at.largo + 200) yo.enAtajo = null;     // un salto en la canción
      } else if (fe > 0 && fe < .97) {
        const at = atajoDe(yo, dYo), dl = ((dYo % L) + L) % L;
        if (at && dl - at.sA < 12) { yo.enAtajo = { at, d0: dYo - (dl - at.sA), u: dl - at.sA }; avisar('¡ATAJO! ' + at.nombre.toUpperCase(), 'sube'); }
      }
      let lugar = 1;
      for (const c of coches) {
        c.dPrev = c.d; c.d = c.yo ? dYo : base + gap(c, fe) + Math.sin(t * .3 + c.ondas) * 1.2 * (fe > 0 ? 1 : 0);
        if (!c.yo) { const at = atajoDe(c, c.d); c.enAtajo = at ? { at, u: (((c.d % L) + L) % L - at.sA) / (at.sB - at.sA) * at.largo } : null; }
        if (!c.yo && c.d > dYo) lugar++;
      }
      if (lugar < carrera.pos && fe > 0) avisar(lugar === 1 ? '¡PRIMER LUGAR!' : '', 'sube');
      carrera.pos = lugar;
      const LIM = ANCHO - 1.5;
      for (const c of coches) {
        let obj = c.carril + (c.yo ? 0 : Math.sin(t * .17 + c.ondas) * 1.4);
        if (c.enAtajo) obj = 0;
        else if (c.yo) {
          const delante = coches.filter(o => !o.yo && !o.enAtajo && o.d > c.d - 2 && o.d < c.d + 22);
          const prox = atajos.find(at => { const dd = ((at.sA - (c.d % L)) + L) % L; return dd > 0 && dd < 70 && atajoDe(c, c.d + dd + 1) === at; });
          if (prox) obj = prox.lado * (ANCHO - 2.2);      // se acomoda del lado del atajo
          else if (delante.length) { const libre = [-5.4, -1.8, 1.8, 5.4].map(l => ({ l, s: delante.reduce((a, o) => a + Math.max(0, 3.2 - Math.abs(o.x - l)) / (1 + (o.d - c.d) * .05), 0) + Math.abs(l - c.x) * .08 })).sort((a, b) => a.s - b.s); obj = libre[0].l; }
          else { const pr = premios.find(p => { const dd = ((p.s - (c.d % L)) + L) % L; return dd > 4 && dd < 70; }); obj = pr ? pr.carril : clamp(c.x, -LIM, LIM) * .98; }
        }
        if (!c.enAtajo) for (const o of coches) if (o !== c && !o.enAtajo && Math.abs(o.d - c.d) < 7 && Math.abs(o.x - obj) < 2.8) obj += (obj >= o.x ? 1 : -1) * (2.8 - Math.abs(o.x - obj)) * (c.yo ? 1 : .6);
        obj = c.enAtajo ? clamp(obj, -2, 2) : clamp(obj, -LIM, LIM);
        const vx = (obj - c.x) * Math.min(1, dt * (c.yo ? 2.2 : 1.4)); c.x += vx;
        const giro = clamp(-vx / Math.max(dt, 1e-3) * .025, -.25, .25);
        colocar(c, c.d, c.x, giro, dt);
        const ud = c.obj.userData, frena = !c.yo && c.d < dYo + 18 && c.d > dYo - 2;
        ud.luces.forEach(l => { l.material.opacity = frena ? .75 : .3; l.scale.setScalar(frena ? .75 : .45); });
        const conFaros = CIELOS[cieloAct].faros || en(M(c.d), TUNEL) || !!(c.enAtajo && c.enAtajo.at.tipo === 'cueva');
        (ud.faros || []).forEach(f => { f.visible = conFaros; });
        const nitroOn = c.yo ? nitroT > 0 : (c.nitro -= dt) > 0;
        if (!c.yo && au.beat && au.bass > .7 && Math.random() < .03 && corriendo) c.nitro = 1.6;
        ud.flamas.forEach(f => { f.visible = nitroOn; if (nitroOn) f.scale.set(1, 1, .8 + Math.random() * .5); });
        c.obj.visible = Math.abs(c.d - dYo) < 900;
      }
      const dPrevYo = yo.dPrev, vuelta = Math.floor(dYo / L);
      for (const p of premios) {
        marco(p.s); p.sp.position.copy(_p).addScaledVector(_r, p.carril).addScaledVector(_u, 1.2 + Math.sin(t * 4 + p.s) * .2);
        const llave = p.s + ':' + vuelta, cur = ((dYo % L) + L) % L, ant = cur - (dYo - dPrevYo);
        p.sp.visible = !yaTomado.has(llave);
        if (p.sp.visible && fe > 0 && !yo.enAtajo && dYo - dPrevYo < 300 && ant < p.s && cur >= p.s) {
          yaTomado.add(llave);
          if (p.tipo === 'NITRO') { nitros = Math.min(9, nitros + 1); avisar('NITRO +1', 'nitro'); } else { cash += 1000 + 250 * Math.floor(azar() * 5); avisar('$ ' + cash.toLocaleString('en-US'), 'cash'); }
        }
      }
      focos.forEach(f => { f.f.material.opacity = .4 + .6 * (Math.sin(t * 7 + f.fase) > 0 ? 1 : 0); });
      lamparas.forEach((l, k) => { l.material.opacity = .65 + Math.sin(t * 9 + k * 1.7) * .08 + (au.beat ? .15 : 0); });
      const dp = pos - ultPos; ultPos = pos;
      if (dp > 0 && dp < .5) { const v = (dYo - ultD) / dp; if (v >= 0 && v < 160) vel += (v - vel) * Math.min(1, dt * 3); } else if (dp === 0) vel *= Math.max(0, 1 - dt * 4);
      ultD = dYo;
      carrera.vel = Math.round(vel * 2.237); carrera.marcha = vel < 2 ? 1 : Math.min(6, 1 + Math.floor(vel / 10)); carrera.nitro = nitros; carrera.cash = cash; carrera.enNitro = nitroT > 0;
      carrera.vuelta = clamp(vuelta + 1, 1, vueltas); carrera.vueltas = vueltas; carrera.tiempo = Math.max(0, pos - T0); carrera.prog = fe;
      carrera.cuenta = !Pl.playing && pos < .05 ? '' : pos < T0 ? String(Math.max(1, Math.ceil(T0 - .4 - pos))) : pos < T0 + 1.1 ? 'GO!' : '';
      carrera.final = fe >= .995;
      const caja = carrera._caja;
      carrera.puntos = coches.map(c => { c.enAtajo ? marcoAtajo(c.enAtajo.at, c.enAtajo.u) : marco(c.d); return { x: (_p.x - caja.x0) / caja.e, y: (_p.z - caja.z0) / caja.e, yo: c.yo }; });
      // la cámara: detrás de tu auto (también dentro de los atajos); antes de arrancar, gira alrededor
      const pc = yo.obj.position;
      if (this._camara) {
        const cm = this._camara; marco(cm.m - cm.atras); _v.copy(_p).addScaledVector(_r, cm.lado).addScaledVector(_u, cm.alto); marco(cm.m + cm.adelante); _w.copy(_p).addScaledVector(_r, cm.mLado).addScaledVector(_u, cm.mAlto);
        camPos.copy(_v); camMira.copy(_w);
      } else if (!corriendo && pos < T0) {
        marco(dYo); const a = t * .22 + 2.6;
        _v.copy(pc).addScaledVector(_r, Math.sin(a) * 6 + 2).addScaledVector(_t, -Math.abs(Math.cos(a)) * 10 - 3).addScaledVector(_u, 3.6);
        _w.copy(pc).addScaledVector(_u, .9);
      } else if (yo.enAtajo) {
        const ea = yo.enAtajo, atras = 9.4;
        if (ea.u - atras >= 0) { marcoAtajo(ea.at, ea.u - atras); _v.copy(_p).addScaledVector(_u, ea.at.tipo === 'cueva' ? 2.6 : 3.5); }
        else { marco(ea.at.sA + ea.u - atras); _v.copy(_p).addScaledVector(_u, 3.5); }
        marcoAtajo(ea.at, ea.u + 9); _w.copy(_p).addScaledVector(_u, 1.3);
      } else {
        const atras = 9.4 + (nitroT > 0 ? 1.2 : 0);
        marco(dYo - atras); _v.copy(_p).addScaledVector(_r, yo.x * .75).addScaledVector(_u, 3.5);
        marco(dYo + 9); _w.copy(_p).addScaledVector(_r, yo.x * .5).addScaledVector(_u, 1.3);
      }
      if (!camIni || camPos.distanceToSquared(_v) > 30 * 30 || this._camara) { camPos.copy(_v); camMira.copy(_w); camIni = true; }
      camPos.lerp(_v, Math.min(1, dt * 7)); camMira.lerp(_w, Math.min(1, dt * 8));
      cam.position.copy(camPos); cam.up.set(0, 1, 0); cam.lookAt(camMira);
      fov += ((nitroT > 0 ? 74 : 62) - fov) * Math.min(1, dt * 3); if (Math.abs(cam.fov - fov) > .01) { cam.fov = fov; cam.updateProjectionMatrix(); }
      domo.position.copy(cam.position);
      // dentro del túnel o de la cueva: todo se oscurece y las lámparas iluminan tu auto
      const mCam = M(dYo), dentro = this._camara ? en(M(this._camara.m), [TUNEL[0] + 10, TUNEL[1] - 10]) : (en(mCam, [TUNEL[0] + 8, TUNEL[1] - 4]) || !!(yo.enAtajo && yo.enAtajo.at.tipo === 'cueva' && yo.enAtajo.u > 24 && yo.enAtajo.u < yo.enAtajo.at.largo - 20));
      oscuro += ((dentro ? 1 : 0) - oscuro) * Math.min(1, dt * 2.5);
      const C = CIELOS[cieloAct];
      hemi.intensity = C.hemiI * (1 - oscuro * .78); sol.intensity = C.luz * 1.25 * (1 - oscuro * .9);
      luzTunel.intensity = oscuro * 260; luzTunel.position.copy(pc).addScaledVector(_u.set(0, 1, 0), 7);
      if (Q.sombras) { sol.target.position.copy(pc); sol.position.copy(pc).add(_v.set(...C.solDir).normalize().multiplyScalar(500)); }
      if (faros) { faros.intensity = (C.faros ? 90 : 0) + oscuro * 120; if (faros.intensity > 0) { yo.enAtajo ? marcoAtajo(yo.enAtajo.at, yo.enAtajo.u) : marco(dYo); faros.position.copy(pc).addScaledVector(_u, 1.1).addScaledVector(_t, 1.5); faros.target.position.copy(pc).addScaledVector(_t, 30); } }
      const rel = clima.update(dt, t, cam.position, au.beat);
      lente.vel = nitroT > 0 ? .55 : Math.max(0, (vel - 40) / 50) * .22;
      lente.gotas = C.lluvia && !dentro ? .7 : 0;
      lente.destello = rel * .5 + (au.beat && nitroT > 0 ? .15 : 0);
      lente.aberr = .0007 + (nitroT > 0 ? .0012 : 0);
      lente.vineta = .24 + (nitroT > 0 ? .1 : 0) + oscuro * .12;
    }
  };
}
