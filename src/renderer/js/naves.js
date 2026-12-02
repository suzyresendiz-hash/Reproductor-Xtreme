/* =============================================================================
   Claudengine 2.0 · Hangar de naves (diseños propios).
   Naves mecánicas y pesadas al estilo de las carreras de tubos de principios
   de los 2000: cascos con bordes biselados, tuberías, pernos, rejillas,
   racimos de propulsores con toberas quemadas por el calor, calcas con número
   y pintura gastada (rayones, mugre, hollín, desconchones).

   Rendimiento: todas las piezas de un mismo material se funden en una sola
   malla (mergeGeometries). Una nave completa son ~12 llamadas de dibujo aunque
   tenga cientos de piezas. Las turbinas giran moviendo la textura, sin mallas extra.
   Mirando hacia -Z, arriba es +Y; mide unos 5.5 m.
============================================================================= */
import * as THREE from '../vendor/three.module.min.js';
import { mergeGeometries } from '../vendor/jsm/utils/BufferGeometryUtils.js';
import { GLTFLoader } from '../vendor/jsm/loaders/GLTFLoader.js';
import { util } from './texturas.js';

/* Las 8 máquinas del hangar (conceptos de la usuaria, modelados en 3D) */
/* la flota: los 7 modelos 3D completos del usuario (las 8 del hangar modeladas por código quedan
   como respaldo y como base para el fuego y las toberas) */
export const DISENOS = ['delta', 'turbogx', 'xeno', 'bastion', 'aracnia', 'zumbon', 'cobalto'];
export const INFO = {
  aurora:   { nombre: 'Aurora Vex',   num: '01', clase: 'Equilibrada',  equipo: 'Helix Dynamics',        vmax: 1120 },
  delta:    { nombre: 'Delta 07',     num: '07', clase: 'Velocidad',    equipo: 'Future Racing Craft',   vmax: 1290 },
  pixie:    { nombre: 'Pixie Drift',  num: '03', clase: 'Ligera',       equipo: 'Lumen Soda Racing',     vmax: 1010 },
  viper:    { nombre: 'Red Viper GX', num: '04', clase: 'Velocidad',    equipo: 'Scarlet Motorsport',    vmax: 1310 },
  mantis:   { nombre: 'Neon Mantis',  num: '05', clase: 'Técnica',      equipo: 'Cyberia Labs',          vmax: 1150 },
  orbital:  { nombre: 'Orbital Zero', num: '06', clase: 'Experimental', equipo: 'Stellar Frontier Co.',  vmax: 1280 },
  bulldog:  { nombre: 'Bulldog Rex',  num: '08', clase: 'Pesada',       equipo: 'Grind Works',           vmax: 1180 },
  silver:   { nombre: 'Silver Gale',  num: '02', clase: 'Velocidad',    equipo: 'Aeris Wing Corp.',      vmax: 1260 },
  turbogx:  { nombre: 'Turbo GX',     num: '03', clase: 'Equilibrada',  equipo: 'Verde Rojo Racing',     vmax: 1230 },
  xeno:     { nombre: 'Xeno Vortex',  num: '13', clase: 'Experimental', equipo: 'Nebula Collective',     vmax: 1270 },
  bastion:  { nombre: 'Bastión 44',   num: '44', clase: 'Pesada',       equipo: 'Ironclad Works',        vmax: 1160 },
  aracnia:  { nombre: 'Aracnia',      num: '08', clase: 'Técnica',      equipo: 'Silk Venom Labs',       vmax: 1210 },
  zumbon:   { nombre: 'Zumbón',       num: '21', clase: 'Ligera',       equipo: 'Hive Speed',            vmax: 1110 },
  cobalto:  { nombre: 'Cobalto Zero', num: '00', clase: 'Velocidad',    equipo: 'Azure Dynamics',        vmax: 1300 }
};
/* segundas decoraciones: con 12 naves en la pista, cuatro equipos corren una versión alterna */
export const VARIANTES = {
  /* versiones en otros colores: el mismo modelo con la pintura girada de tono (tono en grados) */
  delta:   { nombre: 'Delta 17 Azul',      num: '17', tono: 215, sat: 1.1,  colores: ['#1a5ad8', '#eceef2', '#2a2d34', '#ff7a3a'] },
  turbogx: { nombre: 'Turbo GX Ártico',    num: '33', tono: 180, sat: 1.0,  colores: ['#2ab8e8', '#e8f0f4', '#20242c', '#ffd23a'] },
  xeno:    { nombre: 'Xeno Vortex Ámbar',  num: '31', tono: 140, sat: 1.15, colores: ['#e8a01a', '#3a2a10', '#141014', '#ffd23a'] },
  bastion: { nombre: 'Bastión 45 Arena',   num: '45', tono: 35,  sat: 1.6,  colores: ['#c8a060', '#6a5434', '#24201a', '#ffb03a'] },
  aracnia: { nombre: 'Aracnia Carmesí',    num: '18', tono: 230, sat: 1.2,  colores: ['#d02a3a', '#1a1014', '#0e0a0c', '#ff4a5a'] },
  zumbon:  { nombre: 'Zumbón Menta',       num: '12', tono: 95,  sat: 1.0,  colores: ['#3ae8a8', '#0e2a20', '#101418', '#3affd0'] },
  cobalto: { nombre: 'Cobalto Rubí',       num: '01', tono: 145, sat: 1.1,  colores: ['#d81a4a', '#c8ccd4', '#202228', '#ff4a7a'] }
};
export const NOMBRES_NAVES = Object.fromEntries(DISENOS.map(d => [d, INFO[d].nombre]));
/* pintura principal, secundaria, metal oscuro, acento/neón */
const COLORES = {
  aurora:   ['#e8eef6', '#9aa8b8', '#40454c', '#2ad8ff'],
  delta:    ['#d0121c', '#eceef2', '#2a2d34', '#3aa8ff'],
  turbogx:  ['#d01a1a', '#5ad83a', '#1a1c20', '#7aff5a'],
  xeno:     ['#7a2ad8', '#2a1440', '#100a18', '#b07aff'],
  bastion:  ['#5a5e66', '#2e3036', '#16181c', '#ffb03a'],
  aracnia:  ['#1e2420', '#3ae870', '#0c0e0c', '#5aff8a'],
  zumbon:   ['#f0e018', '#18181c', '#0c0c10', '#7aff3a'],
  cobalto:  ['#1a4ad8', '#9aa2b0', '#1c1e24', '#3ad8ff'],
  pixie:    ['#f070b0', '#f2c018', '#453839', '#ffe04a'],
  viper:    ['#c8141e', '#eef0f2', '#1e202e', '#ff4aa0'],
  mantis:   ['#1f9a46', '#2d3230', '#2d3230', '#b6ff3b'],
  orbital:  ['#d8dee8', '#2a6ad8', '#0d1838', '#5aa8ff'],
  bulldog:  ['#f2c018', '#141414', '#1c1c1e', '#ff9a2a'],
  silver:   ['#e6eef7', '#94a1b0', '#444950', '#3a8ae8']
};

/* ======================= Texturas compartidas (se hacen una vez) ======================= */
let TX = null;
function texturas() {
  if (TX) return TX;
  const S = 512, F = util.fbm(4, 5, 13), G = util.fbm(16, 3, 17);
  // pintura gastada: base clara (se tiñe con el color del material), paneles, rayones, mugre y desconchones
  const col = util.lienzo(S, S), cx = col.getContext('2d'), alt = util.lienzo(S, S), ax = alt.getContext('2d'), rug = util.lienzo(S, S), rx = rug.getContext('2d');
  cx.fillStyle = '#e6e6e6'; cx.fillRect(0, 0, S, S); ax.fillStyle = '#808080'; ax.fillRect(0, 0, S, S); rx.fillStyle = 'rgb(0,90,30)'; rx.fillRect(0, 0, S, S);
  const paneles = [[0, 0, 256, 192], [256, 0, 256, 128], [256, 128, 256, 128], [0, 192, 160, 320], [160, 192, 352, 144], [160, 336, 352, 176]];
  for (const [x, y, w, h] of paneles) {
    cx.strokeStyle = 'rgba(40,40,40,.55)'; cx.lineWidth = 3; cx.strokeRect(x + 2, y + 2, w - 4, h - 4);
    ax.strokeStyle = '#303030'; ax.lineWidth = 4; ax.strokeRect(x + 2, y + 2, w - 4, h - 4);
    for (let k = 10; k < w - 6; k += 22) for (const yy of [y + 10, y + h - 10]) {
      cx.fillStyle = 'rgba(70,70,70,.8)'; cx.beginPath(); cx.arc(x + k, yy, 2.6, 0, 7); cx.fill();
      ax.fillStyle = '#d0d0d0'; ax.beginPath(); ax.arc(x + k, yy, 3.2, 0, 7); ax.fill();
    }
  }
  // escotillas y rejillas pequeñas
  for (let i = 0; i < 6; i++) { const x = 30 + Math.random() * 420, y = 30 + Math.random() * 420; ax.fillStyle = '#505050'; ax.fillRect(x, y, 46, 22); for (let k = 0; k < 5; k++) { ax.fillStyle = '#202020'; ax.fillRect(x + 4 + k * 8, y + 3, 4, 16); cx.fillStyle = 'rgba(30,30,30,.7)'; cx.fillRect(x + 4 + k * 8, y + 3, 4, 16); } }
  // rayones
  for (let i = 0; i < 260; i++) {
    const x = Math.random() * S, y = Math.random() * S, a = Math.random() * 6.28, l = 6 + Math.random() * 40;
    cx.strokeStyle = `rgba(255,255,255,${.25 + Math.random() * .35})`; cx.lineWidth = Math.random() < .2 ? 1.6 : .8;
    cx.beginPath(); cx.moveTo(x, y); cx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); cx.stroke();
    rx.strokeStyle = 'rgb(0,60,140)'; rx.lineWidth = 1; rx.beginPath(); rx.moveTo(x, y); rx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); rx.stroke();
  }
  // mugre, hollín y pintura desconchada (deja ver metal)
  const im = cx.getImageData(0, 0, S, S), d = im.data, ri = rx.getImageData(0, 0, S, S), rd = ri.data;
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const o = (j * S + i) * 4, u = i / S, v = j / S, m = Math.max(0, F(u, v) - .45) * 1.6, h = Math.max(0, v - .6) * 1.2 * F(u * 2 % 1, v);
    const k = 1 - Math.min(.4, m * .4 + h * .55);
    d[o] *= k; d[o + 1] *= k * .97; d[o + 2] *= k * .93;
    if (G(u, v) > .83) { d[o] = 150; d[o + 1] = 152; d[o + 2] = 158; rd[o + 1] = 70; rd[o + 2] = 220; }   // desconchón: metal desnudo
    rd[o + 1] = Math.min(255, rd[o + 1] + m * 120);
  }
  cx.putImageData(im, 0, 0); rx.putImageData(ri, 0, 0);
  const pin = util.tex(col), nrm = normalDesde(alt, 3), rgh = util.tex(rug, { color: false });
  // metal oscuro cepillado
  const mc = util.lienzo(256, 256), mx = mc.getContext('2d'); mx.fillStyle = '#5a5e66'; mx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 400; i++) { mx.fillStyle = `rgba(${Math.random() < .5 ? '255,255,255' : '0,0,0'},.06)`; mx.fillRect(0, Math.random() * 256, 256, 1); }
  for (let i = 0; i < 40; i++) { mx.fillStyle = 'rgba(30,20,15,.25)'; mx.beginPath(); mx.arc(Math.random() * 256, Math.random() * 256, 4 + Math.random() * 16, 0, 7); mx.fill(); }
  const met = util.tex(mc);
  // tobera quemada por el calor: azul, violeta y dorado
  const tc = util.lienzo(64, 256), tx = tc.getContext('2d'), gr = tx.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#6a6e78'); gr.addColorStop(.55, '#8a8e98'); gr.addColorStop(.8, '#6a6470'); gr.addColorStop(1, '#4a5068');
  tx.fillStyle = gr; tx.fillRect(0, 0, 64, 256); for (let y = 0; y < 256; y += 16) { tx.fillStyle = 'rgba(0,0,0,.35)'; tx.fillRect(0, y, 64, 2); }
  const tob = util.tex(tc);
  // disco de turbina (aspas sobre brasa) — gira moviendo la textura
  const dc = util.lienzo(128, 128), dx = dc.getContext('2d'), rg = dx.createRadialGradient(64, 64, 4, 64, 64, 64);
  rg.addColorStop(0, '#fff6e0'); rg.addColorStop(.35, '#ffb050'); rg.addColorStop(.8, '#ff5a20'); rg.addColorStop(1, '#601808');
  dx.fillStyle = rg; dx.fillRect(0, 0, 128, 128);
  dx.translate(64, 64); for (let i = 0; i < 11; i++) { dx.rotate(Math.PI * 2 / 11); dx.fillStyle = 'rgba(30,20,20,.75)'; dx.beginPath(); dx.moveTo(6, -3); dx.quadraticCurveTo(40, -14, 60, -2); dx.lineTo(60, 6); dx.quadraticCurveTo(36, 2, 6, 4); dx.fill(); }
  dx.setTransform(1, 0, 0, 1, 0, 0); dx.fillStyle = '#2a2a30'; dx.beginPath(); dx.arc(64, 64, 9, 0, 7); dx.fill();
  const disco = util.tex(dc, { rep: false }); disco.center.set(.5, .5);
  // la misma turbina con brasa azul (motores de plasma)
  const dc2 = util.lienzo(128, 128), d2 = dc2.getContext('2d'), rg2 = d2.createRadialGradient(64, 64, 4, 64, 64, 64);
  rg2.addColorStop(0, '#f4fbff'); rg2.addColorStop(.35, '#8ad4ff'); rg2.addColorStop(.75, '#2a78ff'); rg2.addColorStop(1, '#0a1860');
  d2.fillStyle = rg2; d2.fillRect(0, 0, 128, 128);
  d2.translate(64, 64); for (let i = 0; i < 11; i++) { d2.rotate(Math.PI * 2 / 11); d2.fillStyle = 'rgba(10,20,50,.6)'; d2.beginPath(); d2.moveTo(6, -3); d2.quadraticCurveTo(40, -14, 60, -2); d2.lineTo(60, 6); d2.quadraticCurveTo(36, 2, 6, 4); d2.fill(); }
  d2.setTransform(1, 0, 0, 1, 0, 0); d2.fillStyle = '#1a2040'; d2.beginPath(); d2.arc(64, 64, 9, 0, 7); d2.fill();
  const discoAzul = util.tex(dc2, { rep: false }); discoAzul.center.set(.5, .5);
  // franjas de peligro
  const hc = util.lienzo(128, 128), hx = hc.getContext('2d'); hx.fillStyle = '#f2c018'; hx.fillRect(0, 0, 128, 128); hx.fillStyle = '#141414';
  for (let i = -128; i < 256; i += 48) { hx.beginPath(); hx.moveTo(i, 0); hx.lineTo(i + 24, 0); hx.lineTo(i + 24 - 128, 128); hx.lineTo(i - 128, 128); hx.fill(); }
  const rayas = util.tex(hc);
  // estela de propulsión
  const ec = util.lienzo(32, 256), ex = ec.getContext('2d'), eg = ex.createLinearGradient(0, 0, 0, 256);
  eg.addColorStop(0, 'rgba(255,240,255,1)'); eg.addColorStop(.15, 'rgba(190,110,255,.9)'); eg.addColorStop(1, 'rgba(90,30,200,0)');
  ex.fillStyle = eg; for (let i = 0; i < 32; i += 3) ex.fillRect(i, 0, 2, 256 - Math.random() * 90);
  const estela = util.tex(ec, { rep: false });
  const qc = util.lienzo(128, 128), qx = qc.getContext('2d'); qx.fillStyle = '#f2c018'; qx.fillRect(0, 0, 128, 128); qx.fillStyle = '#111';
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) if ((i + j) % 2) qx.fillRect(i * 32, j * 32, 32, 32);
  const cuadros = util.tex(qc);
  TX = { pin, nrm, rgh, met, tob, disco, discoAzul, rayas, estela, cuadros };
  return TX;
}
function normalDesde(cv, fuerza) {
  const w = cv.width, h = cv.height, src = cv.getContext('2d').getImageData(0, 0, w, h).data, out = util.lienzo(w, h), ox = out.getContext('2d'), im = ox.createImageData(w, h), d = im.data;
  const a = (i, j) => src[(((j + h) % h) * w + ((i + w) % w)) * 4] / 255;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const nx = (a(i - 1, j) - a(i + 1, j)) * fuerza, ny = (a(i, j + 1) - a(i, j - 1)) * fuerza, k = 1 / Math.hypot(nx, ny, 1), o = (j * w + i) * 4;
    d[o] = (nx * k * .5 + .5) * 255; d[o + 1] = (ny * k * .5 + .5) * 255; d[o + 2] = (k * .5 + .5) * 255; d[o + 3] = 255;
  }
  ox.putImageData(im, 0, 0); return util.tex(out, { color: false });
}
/* calca con el número de la nave */
function calca(num, c1, c2) {
  const cv = util.lienzo(256, 128), x = cv.getContext('2d');
  x.fillStyle = '#f4f4f0'; x.beginPath(); x.ellipse(64, 64, 52, 46, 0, 0, 7); x.fill(); x.lineWidth = 7; x.strokeStyle = c1; x.stroke();
  x.fillStyle = '#111'; x.font = 'italic 900 56px Arial Black, Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(num), 64, 68);
  x.fillStyle = c2; x.fillRect(128, 30, 120, 16); x.fillRect(128, 82, 120, 16);
  x.fillStyle = '#f4f4f0'; x.font = 'italic 900 24px Arial Black, Arial'; x.textAlign = 'left'; x.fillText('TUBO GP', 132, 66);
  const t = util.tex(cv, { rep: false }); return t;
}

/* calcas de Delta 07 (fondo transparente, se pegan sobre la carrocería) */
const DECALES = {
  num07() { const cv = util.lienzo(256, 128), x = cv.getContext('2d'); x.font = 'italic 900 104px Arial Black, Arial'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.lineWidth = 10; x.strokeStyle = 'rgba(90,0,6,.55)'; x.strokeText('07', 128, 68); x.fillStyle = '#f6f6f2'; x.fillText('07', 128, 68); return cv; },
  delta() { const cv = util.lienzo(128, 128), x = cv.getContext('2d'); x.strokeStyle = '#f6f6f2'; x.lineWidth = 13; x.lineJoin = 'miter';
    x.beginPath(); x.moveTo(64, 12); x.lineTo(116, 112); x.lineTo(12, 112); x.closePath(); x.stroke();
    x.fillStyle = '#f6f6f2'; x.beginPath(); x.moveTo(64, 52); x.lineTo(86, 96); x.lineTo(42, 96); x.closePath(); x.fill(); return cv; },
  chevron() { const cv = util.lienzo(256, 64), x = cv.getContext('2d'); x.fillStyle = '#f6f6f2';
    for (let i = 0; i < 3; i++) { const o = 20 + i * 64; x.beginPath(); x.moveTo(o, 6); x.lineTo(o + 26, 6); x.lineTo(o + 52, 32); x.lineTo(o + 26, 58); x.lineTo(o, 58); x.lineTo(o + 26, 32); x.closePath(); x.fill(); } return cv; },
  glifo() { const cv = util.lienzo(128, 128), x = cv.getContext('2d'); x.strokeStyle = '#f6f6f2'; x.lineWidth = 12; x.lineCap = 'square';
    x.beginPath(); x.moveTo(30, 18); x.lineTo(84, 18); x.lineTo(44, 64); x.lineTo(98, 64); x.lineTo(58, 112); x.stroke();
    x.lineWidth = 6; x.beginPath(); x.moveTo(98, 18); x.lineTo(110, 18); x.moveTo(18, 112); x.lineTo(34, 112); x.stroke(); return cv; },
  rombo() { const cv = util.lienzo(128, 128), x = cv.getContext('2d'); x.strokeStyle = 'rgba(40,0,4,.75)'; x.lineWidth = 9;
    x.beginPath(); x.moveTo(64, 10); x.lineTo(118, 64); x.lineTo(64, 118); x.lineTo(10, 64); x.closePath(); x.stroke();
    x.beginPath(); x.moveTo(64, 36); x.lineTo(92, 64); x.lineTo(64, 92); x.lineTo(36, 64); x.closePath(); x.stroke(); return cv; },
  franja() { const cv = util.lienzo(64, 128), x = cv.getContext('2d'); x.fillStyle = '#f6f6f2'; x.fillRect(4, 4, 56, 120);
    x.fillStyle = '#1a1c22'; x.fillRect(16, 20, 10, 40); x.fillRect(36, 20, 10, 40); x.fillRect(16, 72, 30, 8); return cv; }
};

/* ======================= Kit de modelado ======================= */
const M4 = new THREE.Matrix4(), QQ = new THREE.Quaternion(), EE = new THREE.Euler(), V1 = new THREE.Vector3(), V2 = new THREE.Vector3();
function colocarGeo(g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  M4.compose(V1.set(x, y, z), QQ.setFromEuler(EE.set(rx, ry, rz)), V2.set(sx, sy, sz)); g.applyMatrix4(M4); return g;
}
const sinIndice = g => { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k); if (!n.attributes.uv) n.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2)); return n; };
function escalarUV(g, su, sv) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv); return g; }
function cajaGeo(w, h, d, b = .06) {
  b = Math.min(b, w / 2.2, h / 2.2, d / 2.2);
  const s = new THREE.Shape(), x = -w / 2 + b, y = -h / 2 + b, W = w - 2 * b, H = h - 2 * b, r = Math.min(b, W / 2, H / 2);
  s.moveTo(x + r, y); s.lineTo(x + W - r, y); s.quadraticCurveTo(x + W, y, x + W, y + r); s.lineTo(x + W, y + H - r); s.quadraticCurveTo(x + W, y + H, x + W - r, y + H);
  s.lineTo(x + r, y + H); s.quadraticCurveTo(x, y + H, x, y + H - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(.001, d - 2 * b), bevelEnabled: true, bevelThickness: b, bevelSize: b * .999, bevelSegments: 3, curveSegments: 3 });
  g.translate(0, 0, -(d - 2 * b) / 2); return g;
}
function alaGeo(pts, grosor = .07, b = .03) {
  const s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
  const g = new THREE.ExtrudeGeometry(s, { depth: grosor, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 3, curveSegments: 4 });
  g.rotateX(-Math.PI / 2); g.translate(0, -grosor / 2, 0); return g;
}
function tornoGeo(perfil, seg = 32, achatar = 1) {
  const g = new THREE.LatheGeometry(perfil.map(([r, y]) => new THREE.Vector2(r, y)), seg);
  g.rotateX(Math.PI / 2); g.scale(1, achatar, 1);
  const rm = perfil.reduce((a, p) => Math.max(a, p[0]), 0), lg = Math.abs(perfil[perfil.length - 1][1] - perfil[0][1]);
  escalarUV(g, Math.PI * 2 * rm, lg); return g;
}
function espejoGeo(geo) {
  const g = geo.clone(); g.scale(-1, 1, 1);
  const p = g.attributes, n = p.position.count;
  for (const k of Object.keys(p)) { const a = p[k], s = a.itemSize, arr = a.array; for (let i = 0; i < n; i += 3) for (let c = 0; c < s; c++) { const t = arr[(i + 1) * s + c]; arr[(i + 1) * s + c] = arr[(i + 2) * s + c]; arr[(i + 2) * s + c] = t; } }
  g.computeVertexNormals(); return g;
}

function kit(ctx) {
  const partes = {};
  const motores = [];
  const calcas = [], decas = [];
  const add = (mat, g) => { (partes[mat] ||= []).push(sinIndice(g)); };
  const K = {
    caja(mat, w, h, d, x, y, z, o = {}) { const g = cajaGeo(w, h, d, o.b ?? .07); colocarGeo(g, x, y, z, o.rx || 0, o.ry || 0, o.rz || 0); add(mat, g); },
    cajas(mat, w, h, d, x, y, z, o = {}) { K.caja(mat, w, h, d, x, y, z, o); K.caja(mat, w, h, d, -x, y, z, { ...o, ry: -(o.ry || 0), rz: -(o.rz || 0) }); },
    cil(mat, r1, r2, h, x, y, z, o = {}) { const g = new THREE.CylinderGeometry(r1, r2, h, o.seg || 20, 1, !!o.abierto); escalarUV(g, Math.PI * 2 * Math.max(r1, r2), h); if (o.eje === 'z') g.rotateX(Math.PI / 2); if (o.eje === 'x') g.rotateZ(Math.PI / 2); colocarGeo(g, x, y, z, o.rx || 0, o.ry || 0, o.rz || 0); add(mat, g); },
    cils(mat, r1, r2, h, x, y, z, o = {}) { K.cil(mat, r1, r2, h, x, y, z, o); K.cil(mat, r1, r2, h, -x, y, z, { ...o, ry: -(o.ry || 0), rz: -(o.rz || 0) }); },
    torno(mat, perfil, x, y, z, o = {}) { const g = tornoGeo(perfil, o.seg || 40, o.achatar ?? 1); colocarGeo(g, x, y, z, o.rx || 0, o.ry || 0, o.rz || 0, o.sx || 1, o.sy || 1, o.sz || 1); add(mat, g); },
    tornos(mat, perfil, x, y, z, o = {}) { K.torno(mat, perfil, x, y, z, o); K.torno(mat, perfil, -x, y, z, { ...o, ry: -(o.ry || 0), rz: -(o.rz || 0) }); },
    ala(mat, pts, x, y, z, o = {}) { const g = alaGeo(pts, o.grosor || .07, o.b ?? .03); colocarGeo(g, 0, 0, 0, o.rx || 0, o.ry || 0, o.rz || 0); g.translate(x, y, z); add(mat, g); },
    alas(mat, pts, x, y, z, o = {}) { const g = alaGeo(pts, o.grosor || .07, o.b ?? .03); colocarGeo(g, 0, 0, 0, o.rx || 0, o.ry || 0, o.rz || 0); const e = espejoGeo(g); g.translate(x, y, z); e.translate(-x, y, z); add(mat, g); add(mat, e); },
    tubo(mat, pts, r, o = {}) { const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))); const g = new THREE.TubeGeometry(c, o.seg || 24, r, 8, false); escalarUV(g, c.getLength(), Math.PI * 2 * r); add(mat, g); if (o.espejo !== false) { const c2 = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(-p[0], p[1], p[2]))); add(mat, escalarUV(new THREE.TubeGeometry(c2, o.seg || 24, r, 8, false), c2.getLength(), Math.PI * 2 * r)); } },
    domo(mat, r, x, y, z, sx = 1, sy = .7, sz = 2) { const g = new THREE.SphereGeometry(r, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2); colocarGeo(g, x, y, z, 0, 0, 0, sx, sy, sz); add(mat, g); },
    esfera(mat, r, x, y, z, sx = 1, sy = 1, sz = 1) { const g = new THREE.SphereGeometry(r, 36, 24); escalarUV(g, Math.PI * 2 * r, Math.PI * r); colocarGeo(g, x, y, z, 0, 0, 0, sx, sy, sz); add(mat, g); },
    anillo(mat, r, t, x, y, z, o = {}) { const g = new THREE.TorusGeometry(r, t, 10, o.seg || 32); if (o.eje === 'z' || !o.eje) { /* plano XY: mira hacia z */ } if (o.eje === 'y') g.rotateX(Math.PI / 2); colocarGeo(g, x, y, z, o.rx || 0, o.ry || 0, o.rz || 0); add(mat, g); },
    rejilla(mat, w, d, n, x, y, z, o = {}) { for (let i = 0; i < n; i++) { const g = cajaGeo(w / n * .55, .06, d, .015); colocarGeo(g, x - w / 2 + (i + .5) * w / n, y, z, 0, o.ry || 0, 0); add(mat, g); } },
    pernos(mat, lista, r = .035) { for (const [x, y, z, eje] of lista) { const g = new THREE.CylinderGeometry(r, r, .04, 8); if (eje === 'x') g.rotateZ(Math.PI / 2); if (eje === 'z') g.rotateX(Math.PI / 2); g.translate(x, y, z); add(mat, g); } },
    /* propulsor: tobera acampanada, aro, disco de turbina, fuego y estela */
    propulsor(x, y, z, r, largo = .9) {
      const perfil = [[r * .82, -largo / 2], [r, -largo * .3], [r * 1.04, largo * .1], [r * 1.18, largo / 2], [r * 1.05, largo / 2], [r * .8, largo * .1]];
      K.torno('tobera', perfil, x, y, z, { seg: 28 });
      K.anillo('cromo', r * 1.12, r * .07, x, y, z + largo / 2, { seg: 28 });
      K.anillo('oscuro', r * .9, r * .12, x, y, z - largo * .2, { seg: 24 });
      const disco = new THREE.CircleGeometry(r * .86, 24); disco.rotateY(Math.PI); disco.translate(x, y, z + largo * .12); add('brasa', disco);
      motores.push({ x, y, z: z + largo / 2, r });
    },
    calca(x, y, z, ry, s = .5) { calcas.push({ x, y, z, ry, s }); },
    /* casco por secciones: cada sección es media silueta (x >= 0) de abajo al centro hacia arriba;
       cada arista entre dos puntos lleva su propio material (franjas de color del casco) */
    casco(secciones, mats) {
      const n = secciones[0].pts.length;
      for (let e = 0; e < n - 1; e++) {
        const pos = [], uv = [];
        const arco = sec => { let a = 0; for (let k = 0; k < e; k++) a += Math.hypot(sec.pts[k + 1][0] - sec.pts[k][0], sec.pts[k + 1][1] - sec.pts[k][1]); return a; };
        for (let i = 0; i < secciones.length - 1; i++) {
          const A = secciones[i], B = secciones[i + 1], la = Math.hypot(A.pts[e + 1][0] - A.pts[e][0], A.pts[e + 1][1] - A.pts[e][1]), lb = Math.hypot(B.pts[e + 1][0] - B.pts[e][0], B.pts[e + 1][1] - B.pts[e][1]);
          const ua = arco(A), ub = arco(B);
          const P = [[A.pts[e], A.z, ua, A.z], [A.pts[e + 1], A.z, ua + la, A.z], [B.pts[e + 1], B.z, ub + lb, B.z], [B.pts[e], B.z, ub, B.z]];
          for (const sg of [1, -1]) {
            const orden = sg > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
            for (const k of orden) { const [[x, y], z, u0, v0] = P[k]; pos.push(x * sg, y, z); uv.push(u0, v0); }
          }
        }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
        add(mats[e], g);
      }
    },
    /* disco octagonal (toma de aire o boca de tobera); hacia = 1 mira atrás, -1 adelante */
    octa(mat, r, x, y, z, hacia = 1) { const g = new THREE.CircleGeometry(r, 8); g.rotateZ(Math.PI / 8); if (hacia < 0) g.rotateY(Math.PI); g.translate(x, y, z); add(mat, g); },
    motor(x, y, z, r) { motores.push({ x, y, z, r }); },
    deca(clave, x, y, z, rx, ry, rz, w, h) { decas.push({ clave, x, y, z, rx, ry, rz, w, h }); },
    geo(mat, g) { add(mat, g); }
  };
  return { K, partes, motores, calcas, decas };
}

/* ======================= Los diseños ======================= */
const FORMAS = {
  /* #01 Aurora Vex: casco blanco con turbina octagonal, dos góndolas y alerón alto cian */
  aurora(K) {
    K.caja('p1', 1.0, .7, 3.4, 0, 0, .1, { b: .14 });
    K.torno('p1', [[0, -2.9], [.2, -2.6], [.42, -2.1], [.5, -1.6]], 0, 0, 0, { achatar: .7 });
    K.cil('p2', .52, .5, .9, 0, 0, 1.55, { eje: 'z', seg: 8 });
    K.propulsor(0, 0, 2.05, .32);
    for (const s of [1, -1]) {
      K.cil('p1', .3, .34, 3.0, s * 1.38, -.05, .35, { eje: 'z', seg: 24 });
      K.torno('p1', [[0, -1.6], [.18, -1.4], [.3, -1.1]], s * 1.38, -.05, 0, { seg: 24 });
      K.caja('p2', .9, .14, .9, s * .82, -.05, .4, { b: .04 });
      K.anillo('neon', .36, .035, s * 1.38, -.05, 1.95);
      K.propulsor(s * 1.38, -.05, 2.05, .3);
      K.caja('p2', .08, 1.05, .25, s * 1.55, .45, 1.45, { b: .02, rz: s * -.12 });
    }
    K.caja('p3', 3.4, .09, .42, 0, .98, 1.5, { b: .03 });
    K.caja('neon', 3.3, .02, .06, 0, 1.03, 1.3, { b: .005 });
    K.caja('oscuro', .5, .18, 1.2, 0, .4, .9, { b: .05 }); K.rejilla('oscuro', .44, .8, 5, 0, .5, .9);
    K.calca(.51, 0, -.4, Math.PI / 2, .34); K.calca(-.51, 0, -.4, -Math.PI / 2, .34);
    return { cab: [0, .4, -.9, .9] };
  },
  /* #07 Delta 07 (diseño del usuario): casco en cuña roja y blanca con la nariz partida en dos
     cuchillas, cabina negra, aleta trasera, dos pontones octagonales con el 07 y cuatro toberas
     de plasma azul (dos grandes en los pontones y dos pequeñas al centro) */
  delta(K) {
    const sec = (z, w, yb, yt, cr = .03) => ({ z, pts: [[0, yb], [w * .55, yb], [w, yb + (yt - yb) * .28], [w * .98, yb + (yt - yb) * .52], [w * .82, yb + (yt - yb) * .8], [w * .42, yt], [w * .1, yt + cr * .8], [0, yt + cr]] });
    // casco: panza oscura, faldón rojo, franja negra, costados blancos, lomo rojo con raya negra al centro
    K.casco([sec(-3.05, .03, -.1, -.05, 0), sec(-2.6, .27, -.17, .08), sec(-1.9, .46, -.23, .2), sec(-1.1, .62, -.27, .32), sec(-.2, .7, -.3, .4), sec(.8, .68, -.3, .42), sec(1.7, .58, -.28, .38), sec(2.2, .5, -.26, .34)],
      ['oscuro', 'p1', 'negro', 'p2', 'p2', 'p1', 'negro']);
    // nariz partida: dos cuchillas blancas con filo rojo y una púa negra al centro
    K.alas('p2', [[.15, 1.9], [.34, 2.0], [.41, 2.7], [.31, 3.48], [.24, 3.48], [.18, 2.7]], 0, -.07, 0, { grosor: .09 });
    K.alas('p1', [[.19, 2.05], [.29, 2.1], [.33, 2.7], [.27, 3.28], [.23, 3.28], [.21, 2.7]], 0, -.01, 0, { grosor: .03, b: .01 });
    K.ala('negro', [[-.07, 2.6], [.07, 2.6], [.02, 3.62], [-.02, 3.62]], 0, -.16, 0, { grosor: .07 });
    // cuchillas negras bajo el casco
    K.alas('negro', [[.18, -.6], [.44, -.25], [.5, 1.2], [.3, 2.65], [.2, 2.65]], 0, -.31, 0, { grosor: .05 });
    // tomas de aire laterales y luces azules bajo la nariz
    K.cajas('negro', .05, .1, .7, .69, -.02, -.2, { b: .015 });
    K.cajas('neon', .03, .03, .5, .7, -.14, -.25, { b: .008 });
    K.cajas('neon', .06, .025, .34, .2, -.2, -2.15, { b: .006 });
    // cabina: cristal negro alargado dentro de un marco rojo, con filetes amarillos
    K.esfera('p1', .32, 0, .33, -.62, 1.05, .5, 2.95);
    K.esfera('vidrio', .3, 0, .36, -.66, 1, .62, 2.9);
    K.cajas('amarillo', .035, .03, .62, .31, .4, -.5, { b: .01, ry: .06 });
    // lomo detrás de la cabina con mecánica
    K.caja('p2', .5, .2, 1.3, 0, .48, .75, { b: .06 });
    K.caja('p1', .28, .12, 1.1, 0, .6, .8, { b: .04 });
    K.caja('oscuro', .56, .14, .5, 0, .46, 1.55, { b: .04 }); K.rejilla('negro', .5, .3, 6, 0, .54, 1.55);
    K.cajas('oscuro', .14, .14, .4, .3, .5, 1.1, { b: .03 });
    K.cajas('amarillo', .06, .04, .04, .2, .58, .2, { b: .01 });
    // aleta trasera roja con borde blanco
    K.ala('p1', [[0, .6], [.32, .2], [.62, -1.0], [.58, -1.25], [.36, -1.25], [0, -.4]], 0, .5, .9, { grosor: .08, rz: Math.PI / 2 });
    K.ala('p2', [[.02, .62], [.33, .22], [.4, -.05], [.08, .35]], 0, .5, .9, { grosor: .1, b: .02, rz: Math.PI / 2 });
    // bloque trasero central, dos toberas pequeñas y la quilla de abajo
    K.caja('oscuro', 1.0, .62, .55, 0, .02, 2.15, { b: .08 });
    K.rejilla('negro', .8, .4, 5, 0, .36, 2.15);
    const tobera = (x, y, z, r) => {
      K.torno('tobera', [[r * .8, -.25], [r * .95, -.1], [r, .05], [r * 1.12, .22], [r, .22], [r * .78, .05]], x, y, z, { seg: 8, rz: Math.PI / 8 });
      K.anillo('negro', r * 1.07, r * .09, x, y, z + .21, { seg: 8, rz: Math.PI / 8 });
      K.anillo('neon', r * .86, r * .05, x, y, z + .12, { seg: 8, rz: Math.PI / 8 });
      K.octa('brasa', r * .8, x, y, z + .02, 1);
      K.motor(x, y, z + .22, r);
    };
    tobera(.27, -.04, 2.42, .19); tobera(-.27, -.04, 2.42, .19);
    K.ala('negro', [[0, .5], [-.5, -.4], [-.54, -.66], [-.3, -.66], [0, -.1]], 0, -.28, 1.9, { grosor: .06, rz: Math.PI / 2 });
    // pontones octagonales
    const O = Math.PI / 8;
    for (const s of [1, -1]) {
      const px = s * 1.12, py = -.02;
      K.cil('oscuro', .44, .44, 2.6, px, py, .95, { eje: 'z', seg: 8, rz: O });
      K.cil('p1', .5, .5, .34, px, py, -.18, { eje: 'z', seg: 8, rz: O });
      K.anillo('negro', .41, .06, px, py, -.37, { seg: 8, rz: O });
      K.octa('neon', .37, px, py, -.38, -1);                                         // toma de aire azul al frente
      K.cil('p1', .54, .54, 1.25, px, py, .85, { eje: 'z', seg: 8, rz: O });             // blindaje octagonal con el 07
      K.cil('p1', .5, .54, .12, px, py, .17, { eje: 'z', seg: 8, rz: O }); K.cil('p1', .54, .5, .12, px, py, 1.53, { eje: 'z', seg: 8, rz: O });
      for (const z of [.45, 1.25]) K.cil('negro', .555, .555, .035, px, py, z, { eje: 'z', seg: 8, rz: O });
      K.caja('p2', .04, .26, .22, px + s * .5, py + .06, 1.38, { b: .01 });
      K.caja('p1', .44, .24, .85, px + s * .08, py + .55, .5, { b: .06, rx: .22 });    // cuerno superior
      K.ala('p1', [[0, .3], [.44, -.1], [.47, -.38], [0, -.2]], px + s * .22, py + .62, .25, { grosor: .06, rz: Math.PI / 2 - s * .35 });
      K.caja('amarillo', .12, .05, .05, px + s * .3, py + .45, -.12, { b: .01 });
      for (const z of [1.72, 1.96, 2.2]) K.cil('negro', .47, .47, .07, px, py, z, { eje: 'z', seg: 8, rz: O });
      K.caja('oscuro', .5, .3, 1.4, s * .75, -.06, 1.0, { b: .06 });                 // unión con el casco
      K.caja('p2', .45, .08, .9, s * .75, .14, .8, { b: .03 });
      tobera(px, py, 2.36, .4);
      K.deca('num07', px + s * .504, py, .8, 0, s * Math.PI / 2, 0, .8, .4);
      K.deca('franja', px + s * .523, py + .06, 1.38, 0, s * Math.PI / 2, 0, .12, .24);
      K.deca('glifo', px, py + .505, 1.05, -Math.PI / 2, 0, 0, .48, .48);
      K.deca('rombo', px, py - .505, .85, Math.PI / 2, 0, 0, .62, .62);
    }
    // patines bajo los pontones
    K.tubo('negro', [[1.02, -.44, 1.35], [1.02, -.62, 1.6], [1.02, -.66, 2.0]], .035);
    K.cajas('negro', .07, .05, 1.0, 1.02, -.68, 1.75, { b: .02 });
    // logo en la nariz y flechas en los costados
    K.deca('delta', 0, .17, -2.15, -Math.PI / 2 - .17, 0, 0, .42, .42);
    K.deca('chevron', .655, -.06, -1.05, 0, Math.PI / 2, 0, .5, .13); K.deca('chevron', -.655, -.06, -1.05, 0, -Math.PI / 2, 0, .5, .13);
    return { cab: null };
  },
  /* #03 Pixie Drift: cápsula rosa redonda con un gran propulsor y aletas amarillas */
  pixie(K) {
    K.torno('p1', [[0, -2.3], [.42, -2.0], [.72, -1.1], [.8, .4], [.72, 1.4], [.55, 1.8]], 0, 0, 0, { achatar: .82 });
    K.anillo('p2', .62, .07, 0, 0, 1.55);
    K.propulsor(0, 0, 2.0, .52, 1);
    for (const s of [1, -1]) {
      K.caja('p2', .24, .95, 1.9, s * 1.05, .12, .5, { b: .1, rz: s * -.3 });
      K.caja('p2', .5, .1, .6, s * .7, -.05, .4, { b: .03 });
      K.propulsor(s * 1.12, -.25, 1.55, .14, .5);
      K.caja('neon', .04, .7, .05, s * 1.13, .2, -.42, { b: .01, rz: s * -.3 });
    }
    K.calca(.8, 0, -.2, Math.PI / 2, .36); K.calca(-.8, 0, -.2, -Math.PI / 2, .36);
    return { cab: [0, .56, -.8, .95] };
  },
  /* #04 Red Viper GX: monoplaza bajo, piso blanco ancho y alerón trasero de F1 */
  viper(K) {
    K.caja('p1', 1.4, .46, 3.6, 0, 0, .1, { b: .14 });
    K.torno('p1', [[0, -3.3], [.2, -2.9], [.4, -2.2], [.55, -1.6]], 0, -.04, 0, { achatar: .55 });
    K.ala('p2', [[-1.55, 1.6], [1.55, 1.6], [1.5, -.9], [.9, -2.2], [-.9, -2.2], [-1.5, -.9]], 0, -.27, .2, { grosor: .06 });
    K.ala('p2', [[-.9, .2], [.9, .2], [.8, -.25], [-.8, -.25]], 0, -.2, -2.9, { grosor: .05 });
    K.caja('p2', 3.0, .1, .75, 0, .9, 1.65, { b: .03, rx: -.1 });
    K.caja('p2', 2.8, .07, .45, 0, .68, 1.75, { b: .02, rx: -.15 });
    for (const s of [1, -1]) { K.caja('p1', .08, 1.0, 1.1, s * 1.52, .52, 1.6, { b: .02 }); K.caja('oscuro', .22, .7, .3, s * .3, .52, 1.6, { b: .03 }); }
    K.caja('oscuro', .6, .35, 1.0, 0, .3, .9, { b: .08 });
    K.propulsor(.42, 0, 2.0, .3); K.propulsor(-.42, 0, 2.0, .3);
    K.calca(.71, 0, -.6, Math.PI / 2, .32); K.calca(-.71, 0, -.6, -Math.PI / 2, .32);
    return { cab: [0, .3, -1.0, .85] };
  },
  /* #05 Neon Mantis: cuerpo verde compacto y cuatro alas largas en X */
  mantis(K) {
    K.caja('p1', .85, .55, 2.6, 0, 0, .2, { b: .14 });
    K.torno('p1', [[0, -2.4], [.2, -2.0], [.38, -1.4], [.42, -1.1]], 0, 0, 0, { achatar: .7 });
    for (const [x, z] of [[.18, -.3], [-.2, .2], [.15, .7], [-.15, 1.0], [0, -.7]]) K.caja('p3', .22, .14, .3, x, .34, z, { b: .03 });
    for (const [rz, y] of [[.42, .12], [-.32, -.1]]) {
      K.alas('p1', [[0, .5], [2.6, -.4], [2.65, -.62], [0, -.2]], .35, y, .6, { grosor: .06, rz: -rz });
      K.alas('neon', [[0, .51], [2.6, -.39], [2.6, -.42], [0, .47]], .35, y + .04, .6, { grosor: .015, b: .004, rz: -rz });
    }
    K.propulsor(.25, -.02, 1.8, .24); K.propulsor(-.25, -.02, 1.8, .24);
    K.calca(.43, 0, -.2, Math.PI / 2, .26); K.calca(-.43, 0, -.2, -Math.PI / 2, .26);
    return { cab: [0, .34, -.75, .8] };
  },
  /* #06 Orbital Zero: aguja central rodeada por un gran anillo segmentado */
  orbital(K) {
    K.torno('p1', [[0, -3.3], [.15, -2.9], [.32, -1.8], [.4, -.2], [.4, 1.4], [.34, 1.85]], 0, 0, 0, { achatar: .9 });
    K.propulsor(0, 0, 2.15, .32, 1);
    const RA = 1.55, NSEG = 12, AY = .66;
    { const g = new THREE.TorusGeometry(RA, .2, 10, 64); g.scale(1, AY, 1.6); g.translate(0, .15, .9); K.geo('p1', g); }
    for (let i = 0; i < NSEG; i++) {
      const a = (i + .5) / NSEG * Math.PI * 2;
      K.caja(i % 3 === 0 ? 'p2' : 'oscuro', .14, .46, .7, Math.cos(a) * RA, Math.sin(a) * RA * AY + .15, .9, { b: .04, rz: Math.atan2(Math.sin(a) * AY, Math.cos(a)) });
      if (i % 3 === 0) K.caja('neon', .1, .1, .12, Math.cos(a) * (RA + .26), Math.sin(a) * (RA + .26) * AY + .15, .9, { b: .02, rz: a });
    }
    for (const a of [Math.PI / 4, 3 * Math.PI / 4, 5 * Math.PI / 4, 7 * Math.PI / 4]) {
      K.caja('oscuro', .1, RA * .85, .14, Math.cos(a) * RA * .5, Math.sin(a) * RA * .5 * AY + .08, .9, { b: .03, rz: Math.atan2(Math.sin(a) * AY, Math.cos(a)) - Math.PI / 2 });
    }
    K.alas('p2', [[0, .3], [.5, -.2], [.5, -.4], [0, -.2]], .38, 0, 1.6, { grosor: .04 });
    K.calca(.41, 0, -.6, Math.PI / 2, .3); K.calca(-.41, 0, -.6, -Math.PI / 2, .3);
    return { cab: [0, .32, -1.0, .8] };
  },
  /* #08 Bulldog Rex: caja amarilla con banda de cuadros, jaula antivuelco y pontones */
  bulldog(K) {
    K.caja('p1', 2.1, .85, 3.2, 0, 0, .1, { b: .2 });
    K.caja('cuadros', 2.12, .22, 3.0, 0, .12, .1, { b: .02 });
    K.caja('p1', 1.7, .5, .9, 0, -.05, -1.85, { b: .2 });
    for (const s of [1, -1]) {
      K.caja('oscuro', .45, .72, 3.5, s * 1.3, -.12, .1, { b: .18 });
      for (let i = 0; i < 7; i++) K.caja('oscuro', .5, .1, .14, s * 1.3, .26, -1.4 + i * .48, { b: .02 });
      K.caja('neon', .08, .08, .08, s * .9, .3, 1.7, { b: .01 });
    }
    // jaula antivuelco
    K.tubo('cromo', [[.75, .4, -.6], [.7, 1.05, -.4], [.7, 1.1, .9], [.75, .45, 1.2]], .06);
    K.tubo('cromo', [[.7, 1.08, -.3], [0, 1.12, -.3], [-.7, 1.08, -.3]], .06, { espejo: false });
    K.tubo('cromo', [[.7, 1.1, .85], [0, 1.14, .85], [-.7, 1.1, .85]], .06, { espejo: false });
    K.caja('vidrio', 1.0, .35, .5, 0, .6, -.5, { b: .1, rx: -.2 });
    K.propulsor(.55, -.05, 1.95, .42, 1); K.propulsor(-.55, -.05, 1.95, .42, 1);
    K.calca(1.53, -.1, -.3, Math.PI / 2, .42); K.calca(-1.53, -.1, -.3, -Math.PI / 2, .42);
    return { cab: null };
  },
  /* #02 Silver Gale: casco fino con grandes alas en flecha, franjas azules y tres propulsores */
  silver(K) {
    K.torno('p1', [[0, -3.2], [.18, -2.8], [.4, -1.8], [.52, -.4], [.5, 1.2], [.42, 1.85]], 0, 0, 0, { achatar: .72 });
    K.alas('p1', [[0, .9], [2.7, -.2], [2.75, -.55], [0, -.9]], .4, -.02, .5, { grosor: .07 });
    K.alas('p3', [[.5, .38], [2.55, -.28], [2.55, -.38], [.5, .26]], .4, .04, .5, { grosor: .015, b: .005 });
    K.cajas('p2', .06, .55, .55, 3.12, .18, .95, { b: .02, rz: -.35 });
    K.cajas('p1', .2, .2, 1.1, 1.3, -.2, .8, { b: .06 });
    K.propulsor(0, 0, 2.05, .3); K.propulsor(1.3, -.2, 1.55, .19, .6); K.propulsor(-1.3, -.2, 1.55, .19, .6);
    K.calca(.52, 0, -.8, Math.PI / 2, .32); K.calca(-.52, 0, -.8, -Math.PI / 2, .32);
    return { cab: [0, .36, -.9, .85] };
  }
};

/* ======================= Crear una nave ======================= */
FORMAS.delta.azul = true;   // motores de plasma azul

/* ---------- Modelos 3D completos (.glb) hechos por el usuario ----------
   Se cargan al abrir el programa. Mientras no estén listos (o si fallan) se usa la versión
   modelada por código, que también da las posiciones de las toberas para el fuego y la estela. */
export const MODELOS = {};
/* toberas [x, y, radio], parte de atrás (z), luces de freno [x, y] y color de flama de cada modelo,
   medidas sobre la rejilla (vista trasera y lateral) */
export const NAVES3D = {
  delta:   { z: 2.5,  flama: 'azul',     toberas: [[.89, -.07, .27], [-.89, -.07, .27], [.33, .07, .13], [-.33, .07, .13]], frenos: [[.55, .3], [-.55, .3]] },
  turbogx: { z: 2.4,  flama: 'verde',    toberas: [[1.17, -.07, .3], [-1.17, -.07, .3], [.4, .1, .14], [-.4, .1, .14]],     frenos: [[1.17, .3], [-1.17, .3]] },
  xeno:    { z: 2.05, flama: 'morado',   toberas: [[0, .27, .22], [.5, .05, .12], [-.5, .05, .12]],                         frenos: [[1.05, .05], [-1.05, .05]] },
  bastion: { z: 2.05, flama: 'amarillo', toberas: [[1.07, -.5, .32], [-1.07, -.5, .32]],                                    frenos: [[1.5, .2], [-1.5, .2]] },
  aracnia: { z: 2.05, flama: 'verde',    toberas: [[0, .4, .16], [.63, .3, .15], [-.63, .3, .15]],                          frenos: [[1.25, .1], [-1.25, .1]] },
  zumbon:  { z: 1.95, flama: 'amarillo', toberas: [[0, -.07, .36], [.8, -.36, .12], [-.8, -.36, .12]],                      frenos: [[1.0, .55], [-1.0, .55]] },
  cobalto: { z: 2.25, flama: 'azul',     toberas: [[0, -.2, .22], [1.36, -.2, .26], [-1.36, -.2, .26]],                     frenos: [[1.2, .3], [-1.2, .3]] }
};
/* flama de las versiones en otros colores (combina con su pintura) */
const FLAMA_VARIANTE = { delta: 'rojo', turbogx: 'azul', xeno: 'amarillo', bastion: 'rojo', aracnia: 'rojo', zumbon: 'verde', cobalto: 'morado' };
export const COLOR_FLAMA = { azul: 0x3aa8ff, morado: 0xb05aff, verde: 0x4aff5a, rojo: 0xff3a2a, amarillo: 0xffc030 };
const texCache = {};
function texArchivo(nombre) {
  if (texCache[nombre]) return texCache[nombre];
  const t = new THREE.TextureLoader().load('texturas/' + nombre + '.webp'); t.colorSpace = THREE.SRGBColorSpace;
  return (texCache[nombre] = t);
}
/* pintura más rica: barniz brillante (clearcoat), sin brillo de neón en los bordes */
function pinturaRica(m, acento) {
  const p = new THREE.MeshPhysicalMaterial();
  for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap']) if (m[k]) p[k] = m[k];
  p.color.copy(m.color); p.roughness = m.roughness; p.metalness = m.metalness; if (m.normalScale) p.normalScale.copy(m.normalScale);
  p.emissive.copy(m.emissive || new THREE.Color(0)); p.transparent = m.transparent; p.alphaTest = m.alphaTest; p.side = THREE.FrontSide;
  p.clearcoat = .45; p.clearcoatRoughness = .22; p.envMapIntensity = 1.15; p.specularIntensity = .9;
  return p;
}
const MODELOS_LOD = {};
/* las luces pintadas en el modelo (franjas de neón, faros, toberas) se vuelven partes que brillan:
   de la textura se toman los pixeles muy claros y de color intenso; lo demás queda apagado */
const BRILLOS = new Map();
function brilloDe(tx, filtro) {
  const im = tx && tx.image; if (!im || !im.width) return null;
  const clave = (im.src || im.uuid || tx.uuid) + (filtro || ''); if (BRILLOS.has(clave)) return BRILLOS.get(clave);
  const w = Math.min(512, im.width), h = Math.min(512, im.height), cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const x = cv.getContext('2d', { willReadFrequently: true }); if (filtro) x.filter = filtro; x.drawImage(im, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h), p = d.data; let hay = 0;
  for (let i = 0; i < p.length; i += 4) {
    const r = p[i], g = p[i + 1], b = p[i + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b), sat = mx ? (mx - mn) / mx : 0;
    const k = Math.max(0, Math.min(1, (mx - 228) / 22)) * Math.max(0, Math.min(1, (sat - .6) / .25)) + Math.max(0, Math.min(1, (mn - 245) / 10));
    if (k > .05) hay++; p[i] = r * k; p[i + 1] = g * k; p[i + 2] = b * k; p[i + 3] = 255;
  }
  let t = null;
  if (hay > w * h * .0015 && hay < w * h * .12) { /* si brilla más de la octava parte es pintura, no luces */ x.putImageData(d, 0, 0); t = new THREE.CanvasTexture(cv); t.flipY = tx.flipY; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = tx.wrapS; t.wrapT = tx.wrapT; t.userData.cache = true; }
  BRILLOS.set(clave, t); return t;
}
function ponerBrillo(mat, filtro) { const e = brilloDe(mat.map, filtro); if (e) { mat.emissiveMap = e; mat.emissive = new THREE.Color(1, 1, 1); mat.emissiveIntensity = 1.3; mat.needsUpdate = true; } }
const ARCHIVOS = Object.fromEntries(['delta', 'turbogx', 'xeno', 'bastion', 'aracnia', 'zumbon', 'cobalto'].map(k => [k, 'modelos/' + k + '.glb']));
// largo real de cada nave en metros (las anchas un poco más cortas para que quepan en el tubo)
const LARGO = { delta: 6.0, turbogx: 5.8, xeno: 5.2, bastion: 5.2, aracnia: 5.2, zumbon: 5.0, cobalto: 5.6 };
export const modelosListos = Promise.all(Object.entries(ARCHIVOS).map(([k, url]) => new Promise(res => {
  new GLTFLoader().load(url, gltf => {
    const raiz = gltf.scene; raiz.updateMatrixWorld(true);
    // orientar: el eje más largo es el de la nave; la nariz es la punta más delgada
    const caja = new THREE.Box3().setFromObject(raiz), tam = caja.getSize(new THREE.Vector3()), cen = caja.getCenter(new THREE.Vector3());
    const eje = tam.x >= tam.z ? 'x' : 'z', otro = eje === 'x' ? 'z' : 'x';
    let ancho0 = 0, ancho1 = 0; const v = new THREE.Vector3();
    raiz.traverse(o => { if (!o.isMesh) return; const pa = o.geometry.attributes.position;
      for (let i = 0; i < pa.count; i += 7) { v.fromBufferAttribute(pa, i).applyMatrix4(o.matrixWorld); const f = (v[eje] - caja.min[eje]) / tam[eje], a = Math.abs(v[otro] - cen[otro]) + Math.abs(v.y - cen.y);
        if (f < .15) ancho0 = Math.max(ancho0, a); else if (f > .85) ancho1 = Math.max(ancho1, a); } });
    const narizEnMin = ancho0 < ancho1;     // la nariz es el extremo angosto
    const piv = new THREE.Group(), cont = new THREE.Group(); cont.add(raiz); piv.add(cont);
    cont.position.set(-cen.x, -cen.y, -cen.z);
    // girar para que la nariz quede hacia -z (adelante en el motor)
    if (eje === 'x') piv.rotation.y = narizEnMin ? -Math.PI / 2 : Math.PI / 2; else if (!narizEnMin) piv.rotation.y = Math.PI;
    const esc = (LARGO[k] || 6) / tam[eje]; piv.scale.setScalar(esc);
    const fin = new THREE.Group(); fin.add(piv); fin.position.z = -.45;   // la parte de atrás coincide con las toberas
    const acentoK = (COLORES[k] || ['#fff', '#fff', '#fff', '#8ad0ff'])[3];
    fin.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; if (o.material) { o.material = pinturaRica(o.material, acentoK); ponerBrillo(o.material); } } });
    fin.updateMatrixWorld(true);
    // toberas: dos bocas en la parte de atrás (Delta 07 usa las suyas, ya medidas)
    const bb = new THREE.Box3().setFromObject(fin), w = bb.max.x - bb.min.x, cy = (bb.min.y + bb.max.y) / 2;
    const T3 = NAVES3D[k];
    fin.userData.motores = T3 ? T3.toberas.map(([x, y, r]) => ({ x, y, z: T3.z, r })) : [-1, 1].map(sg => ({ x: sg * w * .2, y: cy, z: bb.max.z - .15, r: Math.min(.42, w * .09) }));
    MODELOS[k] = fin;
    // niveles de detalle para los rivales: la misma nave simplificada (≈8 500 y ≈2 000 triángulos).
    // No traen textura: usan los materiales del modelo completo, en el mismo orden de piezas.
    const matsFull = []; fin.traverse(o => { if (o.isMesh) matsFull.push(o.material); });
    const nivel = suf => new Promise(ok => new GLTFLoader().load('modelos/' + k + '-' + suf + '.glb', g2 => {
      const r2 = g2.scene, p2 = new THREE.Group(), c2 = new THREE.Group(); c2.add(r2); p2.add(c2);
      c2.position.copy(cont.position); p2.rotation.copy(piv.rotation); p2.scale.copy(piv.scale);
      const f2 = new THREE.Group(); f2.add(p2); f2.position.copy(fin.position);
      let i = 0; f2.traverse(o => { if (o.isMesh) { o.material = matsFull[Math.min(i++, matsFull.length - 1)]; o.castShadow = false; o.receiveShadow = true; } });
      ok(f2);
    }, undefined, () => ok(null)));
    Promise.all([nivel('m'), nivel('b'), nivel('x')]).then(([m, b, x]) => { if (m && b && x) MODELOS_LOD[k] = { m, b, x }; res(true); });
  }, undefined, e => { console.warn('No se pudo cargar el modelo', url, e && e.message); res(false); });
})));

/* recolorear la pintura de un modelo (versiones en otros colores): gira el tono de la textura */
const RECOLOR = {};
function modeloRecoloreado(diseno, v) {
  const clave = diseno + ':' + v.tono; if (RECOLOR[clave]) return RECOLOR[clave];
  const m = MODELOS[diseno].clone(true), hechos = new Map();
  m.traverse(o => {
    if (!o.isMesh || !o.material) return;
    if (!hechos.has(o.material)) {
      const mat = pinturaRica(o.material, v.colores[3]), img = mat.map && mat.map.image;
      if (img) {
        const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
        const x = cv.getContext('2d'); x.filter = `hue-rotate(${v.tono}deg) saturate(${v.sat || 1})`; x.drawImage(img, 0, 0);
        const t = new THREE.CanvasTexture(cv); t.flipY = mat.map.flipY; t.colorSpace = mat.map.colorSpace; t.wrapS = mat.map.wrapS; t.wrapT = mat.map.wrapT; t.anisotropy = 4;
        mat.map = t;
        ponerBrillo(mat);
      }
      hechos.set(o.material, mat);
    }
    o.material = hechos.get(o.material);
  });
  const L = MODELOS_LOD[diseno];
  if (L) {
    const cambia = g => { const c = g.clone(true); c.traverse(o => { if (o.isMesh && hechos.has(o.material)) o.material = hechos.get(o.material); }); return c; };
    RECOLOR_LOD[clave] = { m: cambia(L.m), b: cambia(L.b), x: cambia(L.x) };
  }
  return (RECOLOR[clave] = m);
}
const RECOLOR_LOD = {};
for (const k of ['turbogx', 'xeno', 'bastion', 'aracnia', 'zumbon', 'cobalto']) {
  // si el modelo no carga, una cápsula sencilla en sus colores
  FORMAS[k] = K => {
    const M = MODELOS[k];
    if (M) { M.userData.motores.forEach(m => K.motor(m.x, m.y, m.z, m.r)); return { cab: null }; }
    K.casco([{ z: -2.6, pts: [[0, -.1], [.1, -.1], [.15, 0], [.1, .1], [0, .12]] }, { z: -.5, pts: [[0, -.35], [.6, -.35], [.8, 0], [.6, .35], [0, .45]] }, { z: 2, pts: [[0, -.35], [.7, -.35], [.9, 0], [.7, .35], [0, .4]] }], ['oscuro', 'p1', 'p1', 'p2']);
    K.propulsor(0, 0, 2.1, .5); return { cab: null };
  };
  FORMAS[k].azul = k === 'cobalto' || k === 'zumbon';
}
FORMAS.turbogx.azul = false;

/* ClaEngineMobile (Tubo GrandPrix Alter): las naves hechas por código de las primeras versiones,
   en lugar de los modelos .glb, para medir el rendimiento real del motor ligero */
let SIN_MODELOS = false;
const NAVES_VIEJAS = { delta: 'delta', turbogx: 'pixie', xeno: 'viper', bastion: 'bulldog', aracnia: 'mantis', zumbon: 'orbital', cobalto: 'silver' };
export function navesSinModelos(on) { SIN_MODELOS = !!on; }

export function crearNave(diseno, librIdx, numero, ctx, paleta = null, conNiveles = false) {
  if (SIN_MODELOS && NAVES_VIEJAS[diseno]) diseno = NAVES_VIEJAS[diseno];
  if (!FORMAS[diseno]) diseno = DISENOS[0];
  const T = texturas(), C = paleta || COLORES[diseno];   // paleta: decoración alterna (otro equipo con la misma nave)
  const pintura = (color, rug = .38) => new THREE.MeshPhysicalMaterial({ color, map: T.pin, normalMap: T.nrm, normalScale: new THREE.Vector2(.6, .6), roughnessMap: T.rgh, roughness: rug * 2.2, metalness: .35, metalnessMap: T.rgh, clearcoat: .6, clearcoatRoughness: .25, envMapIntensity: 1.1 });
  const mats = {
    p1: pintura(C[0]), p2: pintura(C[1]), p3: pintura(C[3], .3),
    cuadros: new THREE.MeshStandardMaterial({ map: T.cuadros, roughness: .5, metalness: .2 }),
    oscuro: new THREE.MeshStandardMaterial({ color: C[2], map: T.met, metalness: .85, roughness: .5 }),
    cromo: new THREE.MeshStandardMaterial({ color: 0xd8dce4, metalness: 1, roughness: .18 }),
    tobera: new THREE.MeshStandardMaterial({ map: T.tob, metalness: .9, roughness: .35, side: THREE.DoubleSide }),
    rayas: new THREE.MeshStandardMaterial({ map: T.rayas, metalness: .3, roughness: .55 }),
    vidrio: new THREE.MeshPhysicalMaterial({ color: 0x141c2a, metalness: .4, roughness: .08, clearcoat: 1, clearcoatRoughness: .03, envMapIntensity: 1.6, flatShading: true }),
    neon: new THREE.MeshBasicMaterial({ color: new THREE.Color(C[3]).multiplyScalar(1.0), toneMapped: false }),
    brasa: new THREE.MeshBasicMaterial({ map: (FORMAS[diseno].azul ? T.discoAzul : T.disco).clone(), toneMapped: false }),
    negro: new THREE.MeshStandardMaterial({ color: 0x121418, map: T.met, metalness: .7, roughness: .45 }),
    amarillo: new THREE.MeshStandardMaterial({ color: 0xf2b818, emissive: 0xf2a010, emissiveIntensity: .7, roughness: .4 })
  };
  mats.brasa.map.center.set(.5, .5); mats.brasa.map.needsUpdate = true;
  const { K, partes, motores, calcas, decas } = kit(ctx);
  const info = FORMAS[diseno](K);
  // con modelo .glb completo (y la decoración original): se usa el modelo en vez de las piezas por código
  const variante = paleta && VARIANTES[diseno] && VARIANTES[diseno].colores === paleta ? VARIANTES[diseno] : null;
  const modelo = !SIN_MODELOS && MODELOS[diseno] ? (variante && variante.tono != null ? modeloRecoloreado(diseno, variante) : MODELOS[diseno]) : null;
  if (modelo) { for (const k of Object.keys(partes)) delete partes[k]; decas.length = 0; calcas.length = 0; info.cab = null; motores.length = 0; MODELOS[diseno].userData.motores.forEach(m => motores.push(m)); }
  if (info.cab) { const [cx, cy, cz, cs] = info.cab; K.domo('vidrio', .42, cx, cy - .05, cz, cs, 1.0, 1.5 * cs); K.anillo('cromo', .42, .03, cx, cy - .05, cz, { rx: Math.PI / 2, seg: 40 }); }
  const g = new THREE.Group(), cuerpo = new THREE.Group(); g.add(cuerpo);
  let niveles = null;
  if (modelo) {
    const L = conNiveles && (variante && variante.tono != null ? RECOLOR_LOD[diseno + ':' + variante.tono] : MODELOS_LOD[diseno]);
    if (L) { niveles = { a: modelo.clone(), m: L.m.clone(), b: L.b.clone(), x: L.x.clone() }; niveles.m.visible = niveles.b.visible = niveles.x.visible = false; cuerpo.add(niveles.a, niveles.m, niveles.b, niveles.x); }
    else cuerpo.add(modelo.clone());
  }
  for (const [k, lista] of Object.entries(partes)) {
    const geo = mergeGeometries(lista, false); if (!geo) continue;
    geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, mats[k]); m.castShadow = k !== 'brasa' && k !== 'neon'; m.receiveShadow = true; cuerpo.add(m);
  }
  // calcas con el número
  if (calcas.length) {
    const tx = calca(INFO[diseno].num, C[0], C[3]), geos = calcas.map(c => { const p = new THREE.PlaneGeometry(c.s * 2, c.s); colocarGeo(p, c.x, c.y, c.z, 0, c.ry, 0); return sinIndice(p); });
    const m = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshStandardMaterial({ map: tx, transparent: true, alphaTest: .3, roughness: .45, polygonOffset: true, polygonOffsetFactor: -2 }));
    cuerpo.add(m);
  }
  // calcas propias del diseño (números, logos, franjas)
  if (decas.length) {
    const porClave = {}; for (const d of decas) (porClave[d.clave] ||= []).push(d);
    for (const [k, lista] of Object.entries(porClave)) {
      const tx = util.tex(DECALES[k](), { rep: false });
      const geos = lista.map(d => { const p = new THREE.PlaneGeometry(d.w, d.h); colocarGeo(p, d.x, d.y, d.z, d.rx, d.ry, d.rz); return sinIndice(p); });
      cuerpo.add(new THREE.Mesh(mergeGeometries(geos), new THREE.MeshStandardMaterial({ map: tx, transparent: true, alphaTest: .3, roughness: .45, polygonOffset: true, polygonOffsetFactor: -2 })));
    }
  }
  const flama = !SIN_MODELOS && MODELOS[diseno] ? (variante ? FLAMA_VARIANTE[diseno] : NAVES3D[diseno].flama) : (FORMAS[diseno].azul ? 'azul' : 'amarillo');
  const colFlama = new THREE.Color(COLOR_FLAMA[flama]);
  /* flamas: la textura de flama (corta y larga) en planos cruzados desde cada tobera, más un
     destello en la boca; se alargan con el empuje y el turbo */
  const flamas = new THREE.Group(); flamas.name = 'flamas';
  const texL = texArchivo('flama_' + flama), texC = texArchivo('flamac_' + flama);
  const matL = new THREE.MeshBasicMaterial({ map: texL, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false, opacity: 0 });
  const matC = new THREE.MeshBasicMaterial({ map: texC, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
  const geoFlama = (largo, ancho) => { const a = new THREE.PlaneGeometry(largo, ancho).translate(largo / 2, 0, 0).rotateY(-Math.PI / 2), b = a.clone().rotateZ(Math.PI / 2); return mergeGeometries([sinIndice(a), sinIndice(b)]); };
  const destMat = new THREE.SpriteMaterial({ map: ctx.brillo, color: colFlama.clone().lerp(new THREE.Color(1, 1, 1), .25).multiplyScalar(.75), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  for (const m of motores) {
    const k = new THREE.Group(); k.position.set(m.x, m.y, m.z); k.userData.r = m.r;
    const l = new THREE.Mesh(geoFlama(1, 1), matL), c = new THREE.Mesh(geoFlama(1, 1), matC); l.frustumCulled = c.frustumCulled = false;
    k.add(l, c); k.userData.l = l; k.userData.c = c;
    const d = new THREE.Sprite(destMat); d.scale.setScalar(m.r * 2.2); d.position.z = .05; k.add(d); k.userData.d = d;
    flamas.add(k);
  }
  cuerpo.add(flamas);
  /* luces de freno: rojas, en la parte de atrás; se encienden fuerte al frenar */
  const fr = !SIN_MODELOS && MODELOS[diseno] ? NAVES3D[diseno].frenos.map(([x, y]) => [x, y, NAVES3D[diseno].z - .05]) : [[.6, .2, 2], [-.6, .2, 2]];
  const frenoMat = new THREE.SpriteMaterial({ map: ctx.brillo, color: 0xff1a1a, transparent: true, opacity: .45, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const frenos = fr.map(([x, y, z]) => { const sp = new THREE.Sprite(frenoMat); sp.position.set(x, y, z); sp.scale.setScalar(.45); cuerpo.add(sp); return sp; });
  // fuego de los propulsores: una sola nube de puntos
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(motores.flatMap(m => [m.x, m.y, m.z + m.r * .3])), 3));
  const fuego = new THREE.Points(fg, new THREE.PointsMaterial({ map: ctx.brillo, color: colFlama.clone().lerp(new THREE.Color(1, 1, 1), .4), size: 1.4, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  fuego.frustumCulled = false; cuerpo.add(fuego);
  // estela: planos cruzados por motor, fundidos en una malla que se estira hacia atrás
  const zMed = motores.reduce((a, m) => a + m.z, 0) / motores.length;
  const eg = motores.flatMap(m => { const a = new THREE.PlaneGeometry(m.r * 1.8, 1).rotateX(-Math.PI / 2).translate(m.x, m.y, .5), b = new THREE.PlaneGeometry(m.r * 1.8, 1).rotateX(-Math.PI / 2).rotateZ(Math.PI / 2).translate(m.x, m.y, .5); return [sinIndice(a), sinIndice(b)]; });
  const estela = new THREE.Mesh(mergeGeometries(eg), new THREE.MeshBasicMaterial({ map: T.estela, color: colFlama, transparent: true, opacity: .55, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false }));
  estela.position.z = zMed; estela.frustumCulled = false; cuerpo.add(estela);
  var abanico = null;   // (se quitó el abanico de rayos de turbo: se veía como láseres hacia la cámara)
  // luces de posición
  const lp = new THREE.BufferGeometry(); lp.setAttribute('position', new THREE.BufferAttribute(new Float32Array([1.2, .3, -.3, -1.2, .3, -.3]), 3)); lp.setAttribute('color', new THREE.BufferAttribute(new Float32Array([.3, 1.6, .5, 1.6, .25, .3]), 3));
  const luces = new THREE.Points(lp, new THREE.PointsMaterial({ map: ctx.brillo, size: .55, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  luces.frustumCulled = false; if (!modelo) cuerpo.add(luces);   // los modelos 3D ya traen sus luces pintadas
  g.userData = { cuerpo, fuego, estela, abanico, niveles, nivel: 0, brasa: mats.brasa, motores, diseno, color: variante ? variante.colores[0] : C[0], acento: variante ? variante.colores[3] : C[3], mats, info: INFO[diseno], flamas, frenos, frenoMat, matL, matC, colFlama, freno: 0 };
  return g;
}
/* animación por cuadro: turbinas, fuego, estela y un leve vaivén */
export function animarNave(n, dt, empuje, t, turbo = 0) {
  const u = n.userData;
  u.cuerpo.position.y = Math.sin(t * 6 + u.diseno.length) * .05;
  u.cuerpo.rotation.z = Math.sin(t * 2.3 + u.diseno.length) * .02;
  if (u.nivel >= 2) return;          // muy lejos: sólo el destello de las toberas, sin animar nada más
  u.brasa.map.rotation += dt * (14 + empuje * 30);
  u.fuego.material.size = .3 + empuje * .5;
  // flamas: corta en crucero, larga con empuje fuerte y turbo; parpadeo semi realista
  const k = Math.min(1, Math.max(0, (empuje - .45) * 1.1 + turbo));
  u.matL.opacity = Math.min(.85, k * .9); u.matC.opacity = 1 - k * .5;
  for (const f of u.flamas.children) {
    const r = f.userData.r, pa = .88 + Math.random() * .24;
    const largo = r * (3 + empuje * 2.2 + turbo * 6) * pa, ancho = r * (2.1 + turbo * .6) * (.92 + Math.random() * .16);   // llamas, no rayos: ya no cruzan la pantalla
    f.userData.l.scale.set(ancho, ancho, largo); f.userData.c.scale.set(ancho * .95, ancho * .95, r * (3.2 + empuje * 1.5) * pa);
    f.userData.d.scale.setScalar(r * (1.9 + empuje * 1 + turbo * 2) * pa);
  }
  u.matL.map.offset.x = (Math.random() - .5) * .015;
  // luces de freno
  u.frenoMat.opacity = .35 + u.freno * .65; for (const sp of u.frenos) sp.scale.setScalar(.38 + u.freno * .5);
  u.estela.scale.z = 1.2 + empuje * 3;
}
/* nivel de detalle de un rival según qué tan lejos está de la cámara (en metros):
   0 = cerca (< 20 m): modelo completo y todos los efectos
   1 = lejos (20–90 m): ≈6 000 triángulos, sin estela, fuego ni sombra
   2 = muy lejos (90–170 m): ≈2 000 triángulos, sólo la llama corta y el brillo de las toberas
   3 = a lo lejos (> 170 m): ≈300 triángulos y un solo destello por tobera, nada más */
export function nivelNave(n, dist) {
  const u = n.userData, nuevo = dist < 20 ? 0 : dist < 90 ? 1 : dist < 170 ? 2 : 3;
  if (nuevo === u.nivel) return;
  u.nivel = nuevo;
  if (u.niveles) { u.niveles.a.visible = nuevo === 0; u.niveles.m.visible = nuevo === 1; u.niveles.b.visible = nuevo === 2; u.niveles.x.visible = nuevo === 3; }
  u.fuego.visible = u.estela.visible = nuevo === 0;
  for (const sp of u.frenos) sp.visible = nuevo < 2;
  for (const f of u.flamas.children) { f.userData.l.visible = nuevo === 0; f.userData.c.visible = nuevo < 3; }
}
/* posiciones (en el mundo) de las toberas, para explosiones de turbo */
export function toberasMundo(n, out = []) {
  out.length = 0; n.updateMatrixWorld();
  for (const m of n.userData.motores) out.push(new THREE.Vector3(m.x, m.y, m.z).applyMatrix4(n.userData.cuerpo.matrixWorld));
  return out;
}
