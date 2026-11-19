/* =============================================================================
   Claudengine 1.5 · Hangar de naves (diseños propios).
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
import { util } from './texturas.js';

/* Las 8 máquinas del hangar (conceptos de la usuaria, modelados en 3D) */
export const DISENOS = ['aurora', 'kurogane', 'pixie', 'viper', 'mantis', 'orbital', 'bulldog', 'silver'];
export const INFO = {
  aurora:   { nombre: 'Aurora Vex',   num: '01', clase: 'Equilibrada',  equipo: 'Helix Dynamics',        vmax: 1120 },
  kurogane: { nombre: 'Kurogane 7',   num: '07', clase: 'Pesada',       equipo: 'Tetsuo Heavy Ind.',     vmax: 1240 },
  pixie:    { nombre: 'Pixie Drift',  num: '03', clase: 'Ligera',       equipo: 'Lumen Soda Racing',     vmax: 1010 },
  viper:    { nombre: 'Red Viper GX', num: '04', clase: 'Velocidad',    equipo: 'Scarlet Motorsport',    vmax: 1310 },
  mantis:   { nombre: 'Neon Mantis',  num: '05', clase: 'Técnica',      equipo: 'Cyberia Labs',          vmax: 1150 },
  orbital:  { nombre: 'Orbital Zero', num: '06', clase: 'Experimental', equipo: 'Stellar Frontier Co.',  vmax: 1280 },
  bulldog:  { nombre: 'Bulldog Rex',  num: '08', clase: 'Pesada',       equipo: 'Grind Works',           vmax: 1180 },
  silver:   { nombre: 'Silver Gale',  num: '02', clase: 'Velocidad',    equipo: 'Aeris Wing Corp.',      vmax: 1260 }
};
/* segundas decoraciones: con 12 naves en la pista, cuatro equipos corren una versión alterna */
export const VARIANTES = {
  aurora:   { nombre: 'Aurora Vex Noir',    num: '11', colores: ['#1c2230', '#3a4a66', '#0e1218', '#ff4ad8'] },
  kurogane: { nombre: 'Kurogane 7 Shiro',   num: '17', colores: ['#e8e2d6', '#b03a2e', '#2a2420', '#ffd84a'] },
  pixie:    { nombre: 'Pixie Drift Aqua',   num: '13', colores: ['#4ad8f0', '#7a4af2', '#2a2840', '#ff7ae0'] },
  viper:    { nombre: 'Viper GX Black',     num: '14', colores: ['#18181c', '#c8141e', '#0a0a0e', '#ff2a2a'] },
  mantis:   { nombre: 'Neon Mantis Desert', num: '15', colores: ['#f0e8d0', '#c87a1a', '#3a3020', '#ffb03a'] },
  orbital:  { nombre: 'Orbital Zero R',     num: '16', colores: ['#1a1a1e', '#e8e8f0', '#d82a3a', '#ff4a5a'] },
  bulldog:  { nombre: 'Bulldog Rex Azul',   num: '18', colores: ['#2a6ad8', '#f0f0f0', '#141a2a', '#3ad8ff'] },
  silver:   { nombre: 'Silver Gale Oro',    num: '12', colores: ['#e8b818', '#20242c', '#2a2420', '#ffe04a'] }
};
export const NOMBRES_NAVES = Object.fromEntries(DISENOS.map(d => [d, INFO[d].nombre]));
/* pintura principal, secundaria, metal oscuro, acento/neón */
const COLORES = {
  aurora:   ['#e8eef6', '#9aa8b8', '#40454c', '#2ad8ff'],
  kurogane: ['#3c3e46', '#2a2628', '#1a1616', '#ff7a1a'],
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
  TX = { pin, nrm, rgh, met, tob, disco, rayas, estela, cuadros };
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
  const calcas = [];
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
    geo(mat, g) { add(mat, g); }
  };
  return { K, partes, motores, calcas };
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
  /* #07 Kurogane 7: bloque pesado de metal oscuro, tres propulsores y cañones arriba */
  kurogane(K) {
    K.caja('p1', 2.6, .8, 3.4, 0, 0, .1, { b: .2 });
    K.caja('p1', 1.9, .35, 2.4, 0, .52, .2, { b: .12 });
    K.caja('p1', 2.0, .45, .9, 0, -.05, -2.0, { b: .18 });
    for (const s of [1, -1]) {
      K.caja('p3', .14, .1, 2.4, s * .96, .72, .2, { b: .03 });
      K.caja('p3', .5, .12, .3, s * 1.0, .55, 1.7, { b: .03 });
      K.caja('oscuro', .3, .6, 3.2, s * 1.35, -.1, .15, { b: .08 });
      K.rejilla('oscuro', .25, .1, 3, s * 1.35, .22, -1.2, { ry: Math.PI / 2 });
      K.cil('oscuro', .1, .12, 1.5, s * .42, .8, .0, { eje: 'z', seg: 14 });
      K.cil('tobera', .07, .07, .1, s * .42, .8, -.78, { eje: 'z', seg: 12 });
    }
    for (const x of [-.8, 0, .8]) { K.anillo('oscuro', .42, .08, x, -.05, 1.85); K.propulsor(x, -.05, 2.05, .35, 1); }
    K.pernos('cromo', [[1.31, .3, -.9, 'x'], [1.31, .3, -.3, 'x'], [1.31, .3, .3, 'x'], [1.31, .3, .9, 'x'], [-1.31, .3, -.9, 'x'], [-1.31, .3, -.3, 'x'], [-1.31, .3, .3, 'x'], [-1.31, .3, .9, 'x']]);
    K.calca(1.51, 0, -.2, Math.PI / 2, .45); K.calca(-1.51, 0, -.2, -Math.PI / 2, .45);
    return { cab: [0, .72, -.6, .85] };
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
export function crearNave(diseno, librIdx, numero, ctx, paleta = null) {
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
    brasa: new THREE.MeshBasicMaterial({ map: T.disco.clone(), toneMapped: false })
  };
  mats.brasa.map.center.set(.5, .5); mats.brasa.map.needsUpdate = true;
  const { K, partes, motores, calcas } = kit(ctx);
  const info = FORMAS[diseno](K);
  if (info.cab) { const [cx, cy, cz, cs] = info.cab; K.domo('vidrio', .42, cx, cy - .05, cz, cs, 1.0, 1.5 * cs); K.anillo('cromo', .42, .03, cx, cy - .05, cz, { rx: Math.PI / 2, seg: 40 }); }
  const g = new THREE.Group(), cuerpo = new THREE.Group(); g.add(cuerpo);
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
  // fuego de los propulsores: una sola nube de puntos
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(motores.flatMap(m => [m.x, m.y, m.z + m.r * .3])), 3));
  const fuego = new THREE.Points(fg, new THREE.PointsMaterial({ map: ctx.brillo, color: 0xffa050, size: 1.4, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  fuego.frustumCulled = false; cuerpo.add(fuego);
  // estela: planos cruzados por motor, fundidos en una malla que se estira hacia atrás
  const zMed = motores.reduce((a, m) => a + m.z, 0) / motores.length;
  const eg = motores.flatMap(m => { const a = new THREE.PlaneGeometry(m.r * 1.8, 1).rotateX(-Math.PI / 2).translate(m.x, m.y, .5), b = new THREE.PlaneGeometry(m.r * 1.8, 1).rotateX(-Math.PI / 2).rotateZ(Math.PI / 2).translate(m.x, m.y, .5); return [sinIndice(a), sinIndice(b)]; });
  const estela = new THREE.Mesh(mergeGeometries(eg), new THREE.MeshBasicMaterial({ map: T.estela, color: 0xa080ff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false }));
  estela.position.z = zMed; estela.frustumCulled = false; cuerpo.add(estela);
  // abanico de rayos morados de turbo (como en las carreras de tubo): planos finos en cono hacia atrás
  {
    const pl = [], cx = motores.reduce((a, m) => a + m.x, 0) / motores.length, cy = motores.reduce((a, m) => a + m.y, 0) / motores.length;
    for (let i = 0; i < 28; i++) {
      const g = new THREE.PlaneGeometry(.07 + Math.random() * .08, 1).rotateX(-Math.PI / 2).translate(0, 0, .5);
      g.rotateX(-(.03 + Math.random() * .3)); g.rotateY((Math.random() - .5) * .9); g.rotateZ(Math.random() * Math.PI);
      g.translate(cx + (Math.random() - .5) * .6, cy + (Math.random() - .5) * .3, 0); pl.push(sinIndice(g));
    }
    const ab = new THREE.Mesh(mergeGeometries(pl), new THREE.MeshBasicMaterial({ map: T.estela, color: 0x9a6aff, transparent: true, opacity: .0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false }));
    ab.position.z = zMed + .2; ab.frustumCulled = false; cuerpo.add(ab); var abanico = ab;
  }
  // luces de posición
  const lp = new THREE.BufferGeometry(); lp.setAttribute('position', new THREE.BufferAttribute(new Float32Array([1.2, .3, -.3, -1.2, .3, -.3]), 3)); lp.setAttribute('color', new THREE.BufferAttribute(new Float32Array([.3, 1.6, .5, 1.6, .25, .3]), 3));
  const luces = new THREE.Points(lp, new THREE.PointsMaterial({ map: ctx.brillo, size: .55, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  luces.frustumCulled = false; cuerpo.add(luces);
  g.userData = { cuerpo, fuego, estela, abanico, brasa: mats.brasa, motores, diseno, color: C[0], acento: C[3], mats, info: INFO[diseno] };
  return g;
}
/* animación por cuadro: turbinas, fuego, estela y un leve vaivén */
export function animarNave(n, dt, empuje, t, turbo = 0) {
  const u = n.userData;
  u.abanico.scale.set(1 + turbo * .6, 1 + turbo * .6, 2 + empuje * 3 + turbo * 16); u.abanico.material.opacity = Math.min(1, .25 + empuje * .35 + turbo);
  u.brasa.map.rotation += dt * (14 + empuje * 30);
  u.fuego.material.size = .55 + empuje * .9;
  u.estela.scale.z = 1.5 + empuje * 7;
  u.cuerpo.position.y = Math.sin(t * 6 + u.diseno.length) * .05;
  u.cuerpo.rotation.z = Math.sin(t * 2.3 + u.diseno.length) * .02;
}
/* posiciones (en el mundo) de las toberas, para explosiones de turbo */
export function toberasMundo(n, out = []) {
  out.length = 0; n.updateMatrixWorld();
  for (const m of n.userData.motores) out.push(new THREE.Vector3(m.x, m.y, m.z).applyMatrix4(n.userData.cuerpo.matrixWorld));
  return out;
}
