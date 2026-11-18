/* =============================================================================
   Fábrica de naves de carrera (diseños propios).
   8 diseños distintos hechos con cuerpos torneados (Lathe), alas extruidas con
   bisel, motores con turbina que gira, cabina de vidrio y pintura con barniz
   (clearcoat) que refleja el cielo. Cada nave lleva librea con su número.
   Mirando hacia -Z, arriba es +Y. Mide unos 5 m de largo.
============================================================================= */
import * as THREE from '../vendor/three.module.min.js';
import { util } from './texturas.js';
import { mergeGeometries } from '../vendor/jsm/utils/BufferGeometryUtils.js';

export const DISENOS = ['flecha', 'delta', 'gemela', 'garra', 'bala', 'escarabajo', 'mantis', 'cuna'];
export const LIBREAS = [
  ['#d8222c', '#f2f2f2', '#111'], ['#7a3ad8', '#16161e', '#c8ff3a'], ['#2ab8e8', '#f0f0f0', '#123'], ['#e8c020', '#2a2a2a', '#fff'],
  ['#1fa04a', '#eaeaea', '#111'], ['#f06a10', '#1a1a22', '#fff'], ['#e8e8ee', '#1e58c8', '#c81e28'], ['#c8287a', '#10101a', '#5ff'],
  ['#30343c', '#ff5a1a', '#fff'], ['#0a8a8a', '#f2e8d0', '#111']
];

/* ---------- utilidades de geometría ---------- */
function torno(perfil, seg = 40, achatar = .72) {
  const g = new THREE.LatheGeometry(perfil.map(([r, y]) => new THREE.Vector2(r, y)), seg);
  g.rotateX(Math.PI / 2); g.scale(1, achatar, 1); g.computeVertexNormals(); return g;
}
function ala(puntos, grosor = .07, bisel = .035) {
  const s = new THREE.Shape(); s.moveTo(puntos[0][0], puntos[0][1]); for (let i = 1; i < puntos.length; i++) s.lineTo(puntos[i][0], puntos[i][1]);
  const g = new THREE.ExtrudeGeometry(s, { depth: grosor, bevelEnabled: true, bevelThickness: bisel, bevelSize: bisel, bevelSegments: 3, curveSegments: 6 });
  g.rotateX(-Math.PI / 2); g.translate(0, -grosor / 2, 0); g.computeVertexNormals(); colorFijo(g); return g;
}
/* las piezas extruidas toman un solo tono de la librea (sin mosaico) */
function colorFijo(g) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, .15, .5); }
/* copia reflejada (lado izquierdo) conservando las caras hacia afuera */
function espejo(geo) {
  const g = (geo.index ? geo.toNonIndexed() : geo.clone()); g.scale(-1, 1, 1);
  for (const nombre of Object.keys(g.attributes)) {
    const a = g.attributes[nombre], n = a.itemSize, arr = a.array;
    for (let i = 0; i < a.count; i += 3) for (let k = 0; k < n; k++) { const t = arr[(i + 1) * n + k]; arr[(i + 1) * n + k] = arr[(i + 2) * n + k]; arr[(i + 2) * n + k] = t; }
  }
  g.computeVertexNormals(); return g;
}
const par = (geo, mat, x, y, z) => { const a = new THREE.Mesh(geo, mat), b = new THREE.Mesh(espejo(geo), mat); a.position.set(x, y, z); b.position.set(-x, y, z); return [a, b]; };

/* ---------- librea: pintura con franjas y número ---------- */
function librea(c1, c2, c3, num) {
  const W = 512, H = 256, cv = util.lienzo(W, H), x = cv.getContext('2d');
  x.fillStyle = c1; x.fillRect(0, 0, W, H);
  // franja central (arriba de la nave) y filetes
  x.fillStyle = c2; x.fillRect(W * .5 - 34, 0, 68, H); x.fillStyle = c3; x.fillRect(W * .5 - 44, 0, 6, H); x.fillRect(W * .5 + 38, 0, 6, H);
  // flechas en la panza
  x.fillStyle = c2; for (let y = 10; y < H; y += 46) { x.beginPath(); x.moveTo(0, y); x.lineTo(40, y + 20); x.lineTo(0, y + 40); x.fill(); x.beginPath(); x.moveTo(W, y); x.lineTo(W - 40, y + 20); x.lineTo(W, y + 40); x.fill(); }
  // número a cada lado
  for (const cx of [W * .25, W * .75]) {
    x.fillStyle = '#f4f4f4'; x.beginPath(); x.ellipse(cx, H * .5, 40, 30, 0, 0, 7); x.fill();
    x.strokeStyle = c3; x.lineWidth = 5; x.stroke();
    x.fillStyle = '#111'; x.font = 'italic 900 40px Arial Black, Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(num), cx, H * .5 + 2);
  }
  // líneas de paneles
  x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 1.5;
  for (let y = 40; y < H; y += 60) { x.beginPath(); x.moveTo(0, y); x.lineTo(W, y); x.stroke(); }
  const t = util.tex(cv); t.wrapS = THREE.RepeatWrapping; return t;
}

/* ---------- materiales compartidos ---------- */
let comunes = null;
function mats() {
  if (comunes) return comunes;
  comunes = {
    metal: new THREE.MeshStandardMaterial({ color: 0x2a2e36, metalness: .9, roughness: .28 }),
    cromo: new THREE.MeshStandardMaterial({ color: 0xd8dce4, metalness: 1, roughness: .12 }),
    vidrio: new THREE.MeshPhysicalMaterial({ color: 0x081428, metalness: .3, roughness: .04, clearcoat: 1, clearcoatRoughness: .02, envMapIntensity: 2.2 }),
    brasa: new THREE.MeshBasicMaterial({ color: 0xffa040, toneMapped: false }),
    nucleo: new THREE.MeshBasicMaterial({ color: 0xfff0d0, toneMapped: false })
  };
  return comunes;
}

/* ---------- motor con turbina ---------- */
function motor(r, largo, ctx) {
  const M = mats(), g = new THREE.Group();
  const casco = new THREE.Mesh(torno([[r * .7, -largo / 2], [r, -largo * .3], [r * 1.02, largo * .3], [r * .92, largo / 2], [r * .8, largo / 2]], 24, 1), M.metal); g.add(casco);
  const labio = new THREE.Mesh(new THREE.TorusGeometry(r * .88, r * .1, 8, 24), M.cromo); labio.position.z = largo / 2; g.add(labio);
  const brasa = new THREE.Mesh(new THREE.CircleGeometry(r * .78, 24), M.brasa); brasa.position.z = largo / 2 - .02; brasa.rotation.y = Math.PI; g.add(brasa);
  const hojas = [];
  for (let i = 0; i < 9; i++) { const b = new THREE.BoxGeometry(r * .08, r * .7, .04).rotateY(.5).translate(0, r * .35, 0).rotateZ(i / 9 * Math.PI * 2); hojas.push(b.toNonIndexed()); }
  hojas.push(new THREE.ConeGeometry(r * .22, r * .5, 12).rotateX(Math.PI / 2).toNonIndexed());
  const aspas = new THREE.Mesh(mergeGeometries(hojas), M.metal); aspas.userData.vivo = true;
  aspas.position.z = largo / 2 - .08; g.add(aspas);
  const fuego = ctx.sprite(0xffa040, r * 2.4); fuego.position.z = largo / 2 + r * .4; g.add(fuego);
  g.userData = { aspas, fuego, r, largo };
  return g;
}
/* estela de propulsión: dos planos cruzados que se estiran hacia atrás */
let estelaTex = null;
function estela(r) {
  if (!estelaTex) {
    const cv = util.lienzo(32, 256), x = cv.getContext('2d'), gr = x.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, 'rgba(255,240,255,1)'); gr.addColorStop(.15, 'rgba(190,110,255,.9)'); gr.addColorStop(1, 'rgba(90,30,200,0)');
    x.fillStyle = gr; for (let i = 0; i < 32; i += 3) x.fillRect(i, 0, 2, 256 - Math.random() * 90);
    estelaTex = util.tex(cv, { rep: false });
  }
  const mat = new THREE.MeshBasicMaterial({ map: estelaTex, color: 0xb090ff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
  const e = new THREE.Group(), a = new THREE.PlaneGeometry(r * 1.8, 1).rotateX(-Math.PI / 2).translate(0, 0, .5), b = a.clone().rotateZ(Math.PI / 2);
  e.add(new THREE.Mesh(a, mat), new THREE.Mesh(b, mat));
  return e;
}

/* ======================= Los diseños ======================= */
const FORMAS = {
  flecha(P, add, mot) {
    add(new THREE.Mesh(torno([[0, -3], [.18, -2.6], [.42, -1.6], [.62, -.4], [.66, .8], [.55, 1.8], [.42, 2.2], [0, 2.2]], 48), P.pintura));
    add(...par(torno([[0, -1.2], [.2, -.9], [.34, 0], [.34, 1.4], [.28, 1.9], [0, 1.9]], 32, .9), P.pintura2, 1.05, -.05, .2));
    add(...par(ala([[0, .4], [1, .6], [1, -.2], [0, -.6]]), P.pintura2, .4, 0, .4));
    add(...par(ala([[0, .2], [.9, .25], [1, -.35], [0, -.3]], .05), P.pintura, 0, .62, 1.65));
    add(...par(new THREE.BoxGeometry(.06, .5, .6), P.pintura2, .95, .45, 1.65));
    mot(1.05, .15, 2.15, .24); mot(1.05, -.22, 2.15, .24); mot(-1.05, .15, 2.15, .24); mot(-1.05, -.22, 2.15, .24);
    return { cab: [0, .34, -.7, 1] };
  },
  delta(P, add, mot) {
    add(new THREE.Mesh(torno([[0, -2.8], [.25, -2.2], [.55, -1], [.7, .4], [.65, 1.6], [.5, 2], [0, 2]], 48, .55), P.pintura));
    add(...par(ala([[0, 1.2], [2.1, -1.4], [2.1, -1.8], [0, -1.8]], .1), P.pintura2, .2, -.05, -.2 + 1.8 - 1.8));
    add(...par(ala([[0, .5], [.05, -.4], [-.9, -.5]], .05), P.pintura, .55, .35, 1.4).map(m => { m.rotation.z = m.position.x > 0 ? -1.2 : 1.2; return m; }));
    mot(0, 0, 2.2, .42); mot(.7, -.05, 1.9, .2); mot(-.7, -.05, 1.9, .2);
    return { cab: [0, .3, -.9, .9] };
  },
  gemela(P, add, mot) {
    add(...par(torno([[0, -2.9], [.2, -2.4], [.36, -1.2], [.4, .8], [.34, 1.9], [0, 1.9]], 40, .85), P.pintura, 1.05, 0, 0));
    add(new THREE.Mesh(torno([[0, -1.6], [.25, -1.2], [.42, -.2], [.4, .6], [.2, 1], [0, 1]], 40, .7), P.pintura2));
    add(...par(ala([[0, .5], [1.05, .45], [1.05, -.3], [0, -.25]], .08), P.pintura2, 0, 0, .2));
    add(...par(ala([[0, .3], [.7, .1], [.7, -.15], [0, -.1]], .05), P.pintura, 1.05, 0, -2));
    add(...par(new THREE.BoxGeometry(.05, .55, .7), P.pintura2, 1.05, .4, 1.45));
    mot(1.05, 0, 2.15, .3); mot(-1.05, 0, 2.15, .3);
    return { cab: [0, .28, -.5, .9] };
  },
  garra(P, add, mot) {
    add(new THREE.Mesh(torno([[0, -3.1], [.15, -2.7], [.4, -1.8], [.6, -.3], [.62, 1], [.5, 1.9], [0, 1.9]], 48, .62), P.pintura));
    add(...par(ala([[0, -.2], [1.4, 1.5], [1.9, 1.7], [2.0, 1.2], [1.2, -.2], [0, -1.2]], .08), P.pintura2, .45, 0, .4));
    add(...par(ala([[0, .2], [.25, .5], [.35, -.3], [0, -.4]], .04), P.pintura, 2.25, .05, -1.1));
    add(new THREE.Mesh(ala([[0, .8], [.05, -.6], [-.9, -.9], [-.5, .9]], .05).rotateZ(Math.PI / 2).translate(0, .45, 1.1), P.pintura2));
    mot(.55, -.05, 2.05, .3); mot(-.55, -.05, 2.05, .3);
    return { cab: [0, .3, -.8, 1] };
  },
  bala(P, add, mot) {
    add(new THREE.Mesh(torno([[0, -2.6], [.4, -2.2], [.75, -1.2], [.85, .2], [.8, 1.4], [.6, 2], [0, 2]], 48, .9), P.pintura));
    add(...par(ala([[0, .25], [.9, .05], [.95, -.2], [0, -.3]], .05), P.pintura2, .7, 0, -1.6));
    add(...par(ala([[0, .4], [.7, .2], [.7, -.3], [0, -.4]], .06), P.pintura2, .75, .05, 1.1));
    mot(0, .32, 2.1, .3); mot(.38, -.25, 2.1, .3); mot(-.38, -.25, 2.1, .3);
    return { cab: [0, .55, -.9, 1.15] };
  },
  escarabajo(P, add, mot) {
    add(new THREE.Mesh(torno([[0, -2.3], [.6, -2], [1.05, -1], [1.15, .3], [1.05, 1.5], [.7, 2], [0, 2]], 48, .45), P.pintura));
    add(...par(new THREE.BoxGeometry(.5, .3, 3.4), P.pintura2, 1.15, -.05, .1));
    add(...par(ala([[0, .3], [.5, .1], [.5, -.2], [0, -.3]], .05), P.pintura2, 1.35, .05, 1.2));
    mot(.75, .15, 2.15, .24); mot(-.75, .15, 2.15, .24); mot(.75, -.2, 2.15, .24); mot(-.75, -.2, 2.15, .24);
    return { cab: [0, .4, -.6, 1.2] };
  },
  mantis(P, add, mot) {
    add(new THREE.Mesh(torno([[0, -3.5], [.12, -3.1], [.28, -2], [.5, -.6], [.6, .6], [.55, 1.8], [0, 1.8]], 48, .7), P.pintura));
    add(...par(new THREE.BoxGeometry(.4, .45, 1.8), P.pintura2, .7, -.05, .6));
    add(...par(ala([[0, .4], [1.1, .1], [1.2, -.3], [0, -.5]], .06), P.pintura, .6, -.05, .6));
    for (const s of [1, -1]) { const f = new THREE.Mesh(ala([[0, .7], [.15, -.5], [-1.1, -.9], [-.7, .8]], .05).rotateZ(Math.PI / 2 + s * .25).translate(s * .45, .4, 1.1), P.pintura2); add(f); }
    mot(.7, -.05, 1.7, .26); mot(-.7, -.05, 1.7, .26);
    return { cab: [0, .34, .1, 1] };
  },
  cuna(P, add, mot) {
    const s = new THREE.Shape(); s.moveTo(0, -3); s.lineTo(.5, -3); s.lineTo(.62, 2); s.lineTo(0, 2.1);
    const lado = new THREE.Shape(); lado.moveTo(-2.9, 0); lado.lineTo(2.1, 0); lado.lineTo(2.1, .62); lado.lineTo(.4, .7); lado.lineTo(-2.9, .1);
    const cuerpo = new THREE.ExtrudeGeometry(lado, { depth: 1.4, bevelEnabled: true, bevelThickness: .08, bevelSize: .08, bevelSegments: 4 });
    cuerpo.rotateY(Math.PI / 2); cuerpo.translate(-.7, -.25, 0); cuerpo.computeVertexNormals(); colorFijo(cuerpo);
    add(new THREE.Mesh(cuerpo, P.pintura));
    add(new THREE.Mesh(new THREE.BoxGeometry(.36, .06, 4.6).translate(0, .47, -.4).rotateX(-.035), P.pintura2));
    add(...par(new THREE.BoxGeometry(.35, .35, 1.4), P.metalM, .9, .05, .2));
    add(new THREE.Mesh(new THREE.BoxGeometry(1.9, .06, .45).translate(0, .75, 1.85), P.pintura2));
    add(...par(new THREE.BoxGeometry(.06, .45, .5), P.pintura2, .92, .55, 1.85));
    mot(.48, .12, 2.2, .26); mot(-.48, .12, 2.2, .26);
    return { cab: [0, .5, -.6, 1] };
  }
};

/* ======================= Crear una nave ======================= */
export function crearNave(diseno, librIdx, numero, ctx) {
  const L = LIBREAS[librIdx % LIBREAS.length], M = mats();
  const P = {
    pintura: new THREE.MeshPhysicalMaterial({ map: librea(L[0], L[1], L[2], numero), metalness: .45, roughness: .35, clearcoat: 1, clearcoatRoughness: .06, envMapIntensity: 1.3 }),
    pintura2: new THREE.MeshPhysicalMaterial({ color: L[1], metalness: .5, roughness: .3, clearcoat: .8, clearcoatRoughness: .1, envMapIntensity: 1.2 }),
    metalM: M.metal
  };
  const g = new THREE.Group(), cuerpo = new THREE.Group(); g.add(cuerpo);
  const motores = [], estelas = [];
  const add = (...ms) => ms.forEach(m => { m.castShadow = true; cuerpo.add(m); });
  const mot = (x, y, z, r) => {
    const m = motor(r, .8, ctx); m.position.set(x, y, z); add(m); m.traverse(o => { o.castShadow = o.isMesh; });
    const e = estela(r); e.position.set(x, y, z + .4); cuerpo.add(e); motores.push(m); estelas.push(e);
  };
  const info = (FORMAS[diseno] || FORMAS.flecha)(P, add, mot);
  // cabina
  const [cx, cy, cz, cs] = info.cab;
  const cab = new THREE.Mesh(new THREE.SphereGeometry(.42, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), M.vidrio); cab.scale.set(cs, .75, 2.1 * cs); cab.position.set(cx, cy - .05, cz); add(cab);
  const aro = new THREE.Mesh(new THREE.TorusGeometry(.42, .035, 8, 32), M.cromo); aro.rotation.x = Math.PI / 2; aro.scale.set(cs, 2.1 * cs, 1); aro.position.set(cx, cy - .05, cz); add(aro);
  // luces de posición
  const luces = [];
  for (const s of [1, -1]) { const l = ctx.sprite(s > 0 ? 0x40ff70 : 0xff3040, .5); l.position.set(s * 1.1, .2, -.4); cuerpo.add(l); luces.push(l); }
  hornear(cuerpo);
  g.userData = { motores, estelas, cuerpo, luces, diseno };
  return g;
}
/* junta las piezas fijas de la nave en una malla por material (menos llamadas de dibujo) */
function hornear(cuerpo) {
  cuerpo.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(cuerpo.matrixWorld).invert(), grupos = new Map(), quitar = [];
  cuerpo.traverse(o => {
    if (!o.isMesh || o.userData.vivo || o.material.transparent) return;
    const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (!grupos.has(o.material)) grupos.set(o.material, []);
    grupos.get(o.material).push(g); quitar.push(o);
  });
  quitar.forEach(o => o.parent.remove(o));
  grupos.forEach((geos, mat) => { const m = new THREE.Mesh(mergeGeometries(geos), mat); m.castShadow = true; cuerpo.add(m); });
}
/* animación por cuadro: turbinas, fuego y estela */
export function animarNave(n, dt, empuje, t) {
  const u = n.userData;
  u.motores.forEach(m => { m.userData.aspas.rotation.z += dt * (20 + empuje * 40); m.userData.fuego.scale.setScalar(m.userData.r * (1.6 + empuje * 2.4)); });
  u.estelas.forEach(e => { e.scale.z = 1.5 + empuje * 7; });
  u.cuerpo.position.y = Math.sin(t * 6 + u.diseno.length) * .05;
}
