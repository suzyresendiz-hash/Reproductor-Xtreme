/* Reproductor Xtreme · Casino: Pancho juega a la ruleta (Código hecho por Claude · Idea por DRPIELZ)
   Mesa de ruleta a tamaño real: Pancho camina a lo largo de la mesa y pone fichas en casillas concretas
   (pleno, color, par/impar, docenas, mitades); las que no alcanza las lanza. La ruleta gira, la bola cae
   en el número sorteado, el crupier se lleva lo perdido y paga lo ganado. Pancho reacciona: si gana se
   emociona (brinca, levanta los brazos, festeja con el puño, gira), si pierde se enoja (golpea la mesa,
   se agarra la cabeza, da pisotones) y mientras gira la bola reza, cruza los dedos o se pone nervioso. */
import * as THREE from '../vendor/three.module.min.js';
import { cargaPancho, crearPancho, JUNTAS } from './paseo.js';
import { lienzo, ruido, juntador, neon, cil, caja } from './paseo-arenas.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const elegir = a => a[Math.floor(Math.random() * a.length)];
const sst = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const suave = t => t * t * (3 - 2 * t);

const ORDEN = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
const ROJOS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const colorDe = n => n === 0 ? 'verde' : ROJOS.has(n) ? 'rojo' : 'negro';

/* ---------- medidas de la mesa (metros) ---------- */
const MESA_Y = .78, ZP = .62;                                   // altura del paño; Pancho parado en z = .5 viendo hacia -z
const XN0 = -.40, CW = .126, ZR0 = -.30, CH = .105;            // números: 12 columnas × 3 filas
const ZD0 = ZR0 + 3 * CH, ZDH = .08, ZO0 = ZD0 + ZDH, ZOH = .08; // docenas y apuestas de afuera
const XZ0 = -.52;                                              // casilla del cero
const RUEDA = V(-1.08, MESA_Y, -.06), R_PISTA = .335, R_CASILLA = .245;
// centro de cada casilla del paño
function celda(tipo, valor) {
  const y = MESA_Y + .002;
  if (tipo === 'pleno') {
    if (valor === 0) return V((XZ0 + XN0) / 2, y, ZR0 + 1.5 * CH);
    const col = Math.floor((valor - 1) / 3), fila = 2 - ((valor - 1) % 3);   // el 3 arriba (lejos), el 1 abajo (cerca de Pancho)
    return V(XN0 + (col + .5) * CW, y, ZR0 + (fila + .5) * CH);
  }
  if (tipo === 'docena') return V(XN0 + (valor * 4 + 2) * CW, y, ZD0 + ZDH / 2);
  const i = { bajo: 0, par: 1, rojo: 2, negro: 3, impar: 4, alto: 5 }[valor];
  return V(XN0 + (i * 2 + 1) * CW, y, ZO0 + ZOH / 2);
}
function gana(ap, n) {
  if (ap.tipo === 'pleno') return ap.valor === n ? 35 : -1;
  if (n === 0) return -1;
  if (ap.tipo === 'docena') return Math.floor((n - 1) / 12) === ap.valor ? 2 : -1;
  const ok = { bajo: n <= 18, alto: n >= 19, par: n % 2 === 0, impar: n % 2 === 1, rojo: ROJOS.has(n), negro: !ROJOS.has(n) }[ap.valor];
  return ok ? 1 : -1;
}
const NOMBRE_AP = { bajo: '1-18', alto: '19-36', par: 'PAR', impar: 'IMPAR', rojo: 'ROJO', negro: 'NEGRO' };
const nombreAp = ap => ap.tipo === 'pleno' ? 'pleno al ' + ap.valor : ap.tipo === 'docena' ? (ap.valor + 1) + 'ª docena' : NOMBRE_AP[ap.valor];

/* ---------- fichas ---------- */
const VALORES = [[100, '#141414'], [50, '#c81e24'], [25, '#1a9a3a'], [10, '#1e5ad8']];
const geoFicha = cil(.023, .023, .0075, 20);
const matsFicha = {};
function matFicha(v) {
  if (matsFicha[v]) return matsFicha[v];
  const col = VALORES.find(x => x[0] === v)[1];
  const lado = lienzo(128, 16, (c, w, h) => { c.fillStyle = col; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; for (let x = 0; x < w; x += 21) c.fillRect(x, 0, 8, h); });
  const cara = lienzo(64, 64, (c, w, h) => { c.fillStyle = col; c.fillRect(0, 0, w, h); c.strokeStyle = '#fff'; c.lineWidth = 5; c.setLineDash([7, 6]); c.beginPath(); c.arc(32, 32, 27, 0, 7); c.stroke(); c.setLineDash([]); c.fillStyle = '#fff'; c.font = 'bold 20px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(v, 32, 33); });
  return (matsFicha[v] = [new THREE.MeshStandardMaterial({ map: lado, roughness: .4 }), new THREE.MeshStandardMaterial({ map: cara, roughness: .35 }), new THREE.MeshStandardMaterial({ map: cara, roughness: .35 })]);
}
function ficha(v) { const m = new THREE.Mesh(geoFicha, matFicha(v)); m.castShadow = true; m.userData.v = v; return m; }
function desglose(monto) { const r = []; for (const [v] of VALORES) while (monto >= v && r.length < 4) { r.push(v); monto -= v; } return r; }

/* ======================= Escena ======================= */
export function crearCasino(ctx) {
  const { Q, renderer } = ctx, sombras = !!Q.sombras;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(48, 16 / 9, .02, 120);
  scene.background = new THREE.Color('#12060e'); scene.fog = new THREE.FogExp2(0x1a0a14, .045);
  const hemi = new THREE.HemisphereLight(0xc8a0ff, 0x401018, .9); scene.add(hemi);
  const lampara = new THREE.DirectionalLight(0xffe6c0, 2.6); lampara.position.set(.3, 6, 1.2); lampara.target.position.set(0, MESA_Y, 0); scene.add(lampara, lampara.target);
  if (sombras) { lampara.castShadow = true; lampara.shadow.mapSize.set(Q.sombras, Q.sombras); const sc = lampara.shadow.camera; sc.left = -2.4; sc.right = 2.4; sc.top = 2; sc.bottom = -2; sc.near = 2; sc.far = 9; lampara.shadow.bias = -.0005; lampara.shadow.normalBias = .01; }
  const pmrem = new THREE.PMREMGenerator(renderer);
  { // reflejos: un cuarto oscuro con luces de colores
    const t = lienzo(512, 256, (c, w, h) => { c.fillStyle = '#1a0818'; c.fillRect(0, 0, w, h); const cols = ['#ff2a4a', '#ffd23a', '#3af0ff', '#ff4fd8']; for (let i = 0; i < 50; i++) { c.fillStyle = cols[i % 4]; c.fillRect(Math.random() * w, 95 + Math.random() * 50, 12, 5); } c.fillStyle = '#ffe2b0'; for (let i = 0; i < 16; i++) { c.beginPath(); c.arc(Math.random() * w, 18 + Math.random() * 30, 7, 0, 7); c.fill(); } c.fillStyle = '#fff2d8'; c.fillRect(200, 0, 110, 14); c.fillStyle = '#5a0c1a'; c.fillRect(0, 170, w, 86); });
    t.mapping = THREE.EquirectangularReflectionMapping; const s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide })));
    scene.environment = pmrem.fromScene(s, 0, .1, 200).texture;
  }
  const d = new THREE.Object3D();

  /* ---------- la mesa ---------- */
  const J = juntador();
  const matMadera = new THREE.MeshStandardMaterial({ color: '#4a200c', roughness: .35, metalness: .1 }), matRiel = new THREE.MeshStandardMaterial({ color: '#2a1006', roughness: .3 });
  const matOro = new THREE.MeshStandardMaterial({ color: '#f2c14e', metalness: 1, roughness: .22 });
  const fieltro = lienzo(256, 256, (c, w, h) => { c.fillStyle = '#0d6a36'; c.fillRect(0, 0, w, h); ruido(c, w, h, 900, ['#0b5e30', '#107a3e'], [1, 2]); }, [6, 3]);
  const pano = new THREE.Mesh(caja(2.9, .04, 1.05), new THREE.MeshStandardMaterial({ map: fieltro, roughness: .95 })); pano.position.set(-.2, MESA_Y - .02, -.14); pano.receiveShadow = sombras; scene.add(pano);
  J.add(caja(3, .08, .1), matRiel, -.2, MESA_Y + .01, .43); J.add(caja(3, .08, .1), matRiel, -.2, MESA_Y + .01, -.71); J.add(caja(.1, .08, 1.24), matRiel, -1.7, MESA_Y + .01, -.14); J.add(caja(.1, .08, 1.24), matRiel, 1.3, MESA_Y + .01, -.14);
  J.add(caja(2.8, MESA_Y - .1, 1), matMadera, -.2, (MESA_Y - .1) / 2, -.14);
  // paño de apuestas pintado exactamente sobre las casillas
  const AX0 = XZ0 - .02, AX1 = XN0 + 12 * CW + .02, AZ0 = ZR0 - .02, AZ1 = ZO0 + ZOH + .02, AW = AX1 - AX0, AD = AZ1 - AZ0, PX = 2048, PY = Math.round(PX * AD / AW);
  const tx = x => (x - AX0) / AW * PX, tz = z => (z - AZ0) / AD * PY;
  const texPano = lienzo(PX, PY, (c) => {
    c.clearRect(0, 0, PX, PY); c.strokeStyle = '#f4f0d0'; c.lineWidth = 5; c.textAlign = 'center'; c.textBaseline = 'middle';
    const caj = (x0, z0, x1, z1) => c.strokeRect(tx(x0), tz(z0), tx(x1) - tx(x0), tz(z1) - tz(z0));
    for (let n = 1; n <= 36; n++) {
      const p = celda('pleno', n); caj(p.x - CW / 2, p.z - CH / 2, p.x + CW / 2, p.z + CH / 2);
      c.fillStyle = ROJOS.has(n) ? '#d0181e' : '#161616'; c.beginPath(); c.ellipse(tx(p.x), tz(p.z), 46, 56, 0, 0, 7); c.fill();
      c.fillStyle = '#fff'; c.font = 'bold 60px Arial'; c.fillText(n, tx(p.x), tz(p.z) + 2);
    }
    c.fillStyle = 'rgba(24,170,72,.9)'; c.beginPath(); const z0 = celda('pleno', 0); c.moveTo(tx(XN0), tz(ZR0)); c.lineTo(tx(XZ0 + .03), tz(ZR0)); c.lineTo(tx(XZ0), tz(z0.z)); c.lineTo(tx(XZ0 + .03), tz(ZR0 + 3 * CH)); c.lineTo(tx(XN0), tz(ZR0 + 3 * CH)); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#fff'; c.font = 'bold 72px Arial'; c.fillText('0', tx(z0.x), tz(z0.z));
    c.font = 'bold 46px Arial';
    for (let k = 0; k < 3; k++) { const p = celda('docena', k); caj(p.x - 2 * CW, ZD0, p.x + 2 * CW, ZD0 + ZDH); c.fillStyle = '#f4f0d0'; c.fillText(['1ª 12', '2ª 12', '3ª 12'][k], tx(p.x), tz(p.z)); }
    for (const k of ['bajo', 'par', 'rojo', 'negro', 'impar', 'alto']) {
      const p = celda('afuera', k); caj(p.x - CW, ZO0, p.x + CW, ZO0 + ZOH);
      if (k === 'rojo' || k === 'negro') { c.fillStyle = k === 'rojo' ? '#d0181e' : '#111'; c.beginPath(); c.moveTo(tx(p.x - .07), tz(p.z)); c.lineTo(tx(p.x), tz(p.z - .028)); c.lineTo(tx(p.x + .07), tz(p.z)); c.lineTo(tx(p.x), tz(p.z + .028)); c.closePath(); c.fill(); }
      else { c.fillStyle = '#f4f0d0'; c.fillText(NOMBRE_AP[k], tx(p.x), tz(p.z)); }
    }
  });
  const panoAp = new THREE.Mesh(new THREE.PlaneGeometry(AW, AD), new THREE.MeshStandardMaterial({ map: texPano, transparent: true, roughness: .9 })); panoAp.rotation.x = -Math.PI / 2; panoAp.position.set((AX0 + AX1) / 2, MESA_Y + .001, (AZ0 + AZ1) / 2); panoAp.receiveShadow = sombras; scene.add(panoAp);
  // la ruleta: tazón, pista, rotor con números, separadores, torreta y la bola
  const tazon = new THREE.Mesh(new THREE.LatheGeometry([[.43, -.04], [.44, .05], [.42, .085], [.39, .08], [.36, .06], [.33, .045], [.31, .03], [.3, .01]].map(p => new THREE.Vector2(p[0], p[1])).reverse(), 72), matMadera);
  tazon.position.copy(RUEDA); tazon.castShadow = sombras; tazon.receiveShadow = sombras; scene.add(tazon);
  const rotor = new THREE.Group(); rotor.position.copy(RUEDA); scene.add(rotor);
  const texNum = lienzo(1024, 1024, (c, w, h) => {
    const cx = w / 2, cy = h / 2, R1 = 512, R0 = 512 * .19 / .3;
    c.fillStyle = '#3a1a0a'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 37; i++) {
      const a0 = i / 37 * Math.PI * 2, a1 = (i + 1) / 37 * Math.PI * 2, n = ORDEN[i];
      c.fillStyle = n === 0 ? '#0c9a3c' : ROJOS.has(n) ? '#c8141e' : '#141414'; c.beginPath(); c.arc(cx, cy, R1, a0, a1); c.arc(cx, cy, R0, a1, a0, true); c.fill();
      c.save(); c.translate(cx, cy); c.rotate((a0 + a1) / 2); c.translate(R1 - 34, 0); c.rotate(Math.PI / 2); c.fillStyle = '#fff'; c.font = 'bold 36px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(n, 0, 0); c.restore();
    }
    c.strokeStyle = '#f2c14e'; c.lineWidth = 5; c.beginPath(); c.arc(cx, cy, R1 - 70, 0, 7); c.stroke();
  });
  const casG = new THREE.RingGeometry(.19, .3, 111, 1); casG.rotateX(-Math.PI / 2);
  const cas = new THREE.Mesh(casG, new THREE.MeshStandardMaterial({ map: texNum, roughness: .3 })); cas.position.y = .012; cas.receiveShadow = sombras; rotor.add(cas);
  for (let i = 0; i < 37; i++) { const a = i / 37 * Math.PI * 2, m = new THREE.Mesh(caja(.05, .012, .003), matOro); m.position.set(Math.cos(a) * .23, .018, Math.sin(a) * .23); m.rotation.y = -a; rotor.add(m); }
  const cono = new THREE.Mesh(new THREE.LatheGeometry([[.19, .012], [.12, .03], [.05, .05], [.02, .055], [.001, .055]].map(p => new THREE.Vector2(p[0], p[1])).reverse(), 48), matMadera); cono.castShadow = sombras; rotor.add(cono);
  const tor = [[cil(.02, .025, .02, 16), .065], [cil(.006, .008, .06, 10), .1], [new THREE.SphereGeometry(.012, 12, 8), .135]]; tor.forEach(([g, y]) => { const m = new THREE.Mesh(g, matOro); m.position.y = y; rotor.add(m); });
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, b = new THREE.Mesh(cil(.004, .004, .1, 6), matOro); b.rotation.z = Math.PI / 2; b.rotation.y = a; b.position.set(Math.cos(a) * .05, .118, -Math.sin(a) * .05); rotor.add(b); const s = new THREE.Mesh(new THREE.SphereGeometry(.008, 8, 6), matOro); s.position.set(Math.cos(a) * .1, .118, -Math.sin(a) * .1); rotor.add(s); }
  const bola = new THREE.Mesh(new THREE.SphereGeometry(.011, 16, 12), new THREE.MeshStandardMaterial({ color: '#fff', roughness: .1 })); bola.castShadow = true; scene.add(bola);
  // marcador del número ganador (la "muñeca" del crupier)
  const marca = new THREE.Group(); const mb = new THREE.Mesh(cil(.018, .022, .035, 16), new THREE.MeshStandardMaterial({ color: '#e8f4ff', transparent: true, opacity: .65, roughness: .05 })); mb.position.y = .018; marca.add(mb);
  const mt = new THREE.Mesh(new THREE.SphereGeometry(.014, 12, 8), matOro); mt.position.y = .042; marca.add(mt); marca.visible = false; scene.add(marca);
  // rastrillo del crupier
  const rastrillo = new THREE.Group(); const rp = new THREE.Mesh(cil(.006, .006, .9, 8), new THREE.MeshStandardMaterial({ color: '#c8a060', roughness: .5 })); rp.rotation.x = Math.PI / 2; rp.position.z = -.45; rastrillo.add(rp);
  rastrillo.add(new THREE.Mesh(caja(.14, .02, .012), new THREE.MeshStandardMaterial({ color: '#c8a060' }))); rastrillo.visible = false; scene.add(rastrillo);

  /* ---------- el casino alrededor ---------- */
  const texAlf = lienzo(128, 128, (c, w, h) => { c.fillStyle = '#6a0c1c'; c.fillRect(0, 0, w, h); c.strokeStyle = '#d8a23a'; c.lineWidth = 3; c.beginPath(); c.moveTo(64, 8); c.lineTo(120, 64); c.lineTo(64, 120); c.lineTo(8, 64); c.closePath(); c.stroke(); c.fillStyle = '#1a2a6a'; c.beginPath(); c.arc(64, 64, 14, 0, 7); c.fill(); }, [26, 20]);
  const piso = new THREE.Mesh(new THREE.PlaneGeometry(40, 30), new THREE.MeshStandardMaterial({ map: texAlf, roughness: .95 })); piso.rotation.x = -Math.PI / 2; piso.receiveShadow = sombras; scene.add(piso);
  const texPared = lienzo(512, 256, (c, w, h) => { const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#2a0a3a'); gr.addColorStop(1, '#4a1030'); c.fillStyle = gr; c.fillRect(0, 0, w, h); c.strokeStyle = '#d8a23a'; c.lineWidth = 4; for (let x = 0; x < w; x += 64) c.strokeRect(x + 10, 40, 44, 150); c.fillStyle = '#d8a23a'; c.fillRect(0, 210, w, 6); }, [8, 1]);
  const matPared = new THREE.MeshStandardMaterial({ map: texPared, emissiveMap: texPared, emissive: '#ffffff', emissiveIntensity: .45, roughness: .7, side: THREE.DoubleSide });
  for (const [w, x, z, ry] of [[24, 0, -7, 0], [24, 0, 8, Math.PI], [15, -12, .5, Math.PI / 2], [15, 12, .5, -Math.PI / 2]]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, 5), matPared); p.position.set(x, 2.5, z); p.rotation.y = ry; scene.add(p); }
  const techo = new THREE.Mesh(new THREE.PlaneGeometry(24, 15), new THREE.MeshStandardMaterial({ color: '#160612', roughness: .8 })); techo.rotation.x = Math.PI / 2; techo.position.set(0, 5, .5); scene.add(techo);
  for (let x = -10; x <= 10; x += 5) for (const z of [-6.4, 7.4]) J.add(cil(.25, .28, 5, 14), matOro, x, 2.5, z);
  // lámpara sobre la mesa
  const matLuz = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.9, 1.4), toneMapped: false });
  J.add(caja(2.4, .08, .6), matOro, -.2, 2.3, -.14); const luzPanel = new THREE.Mesh(caja(2.3, .02, .5), matLuz); luzPanel.position.set(-.2, 2.25, -.14); scene.add(luzPanel);
  for (const x of [-1.3, .9]) J.add(cil(.008, .008, 2.7, 6), matOro, x, 3.6, -.14);
  // otras mesas (póker y blackjack) con sillas
  const matVerde = new THREE.MeshStandardMaterial({ color: '#0d6a36', roughness: .9 }), matSilla = new THREE.MeshStandardMaterial({ color: '#8a0c1e', roughness: .5 });
  for (const [x, z] of [[-5, -3.5], [5, -3.2], [-5.5, 3.5], [5.5, 3.8]]) {
    const top = cil(1, 1, .08, 32); top.scale(1.6, 1, 1); J.add(top, matVerde, x, .78, z); J.add(cil(.25, .35, .74, 12), matMadera, x, .37, z); J.add(cil(1.03, 1.03, .06, 32).scale(1.6, 1, 1), matRiel, x, .8, z);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; J.add(caja(.45, .5, .45), matSilla, x + Math.cos(a) * 1.9, .25, z + Math.sin(a) * 1.15); J.add(caja(.45, .6, .08), matSilla, x + Math.cos(a) * 2.15, .75, z + Math.sin(a) * 1.3, -a + Math.PI / 2); }
  }
  J.mallas(sombras).forEach(m => scene.add(m));
  // tragamonedas
  const posT = [];
  for (let x = -11; x <= 11; x += .85) posT.push([x, -6.6, 0]);
  for (let z = -5.8; z <= 7; z += .85) { posT.push([-11.6, z, Math.PI / 2]); posT.push([11.6, z, -Math.PI / 2]); }
  const cuerpoT = new THREE.InstancedMesh(caja(.7, 1.6, .6), new THREE.MeshStandardMaterial({ roughness: .35, metalness: .4 }), posT.length);
  const pantT = new THREE.InstancedMesh(new THREE.PlaneGeometry(.5, .42), new THREE.MeshBasicMaterial({ toneMapped: false }), posT.length);
  const topeT = new THREE.InstancedMesh(caja(.7, .3, .6), new THREE.MeshBasicMaterial({ toneMapped: false }), posT.length);
  const colT = ['#c8141e', '#6a1ab8', '#1a4ac8', '#d87a1a'].map(c => new THREE.Color(c)), baseT = [], tmpC = new THREE.Color();
  posT.forEach(([x, z, ry], i) => {
    d.rotation.set(0, ry, 0); d.scale.set(1, 1, 1);
    d.position.set(x, .8, z); d.updateMatrix(); cuerpoT.setMatrixAt(i, d.matrix); cuerpoT.setColorAt(i, colT[i % 4]);
    const f = V(0, 0, .305).applyEuler(d.rotation); d.position.set(x + f.x, 1.1, z + f.z); d.updateMatrix(); pantT.setMatrixAt(i, d.matrix);
    d.position.set(x, 1.75, z); d.updateMatrix(); topeT.setMatrixAt(i, d.matrix);
    baseT.push(new THREE.Color().setHSL(Math.random(), 1, .6)); pantT.setColorAt(i, baseT[i]); topeT.setColorAt(i, baseT[i]);
  });
  scene.add(cuerpoT, pantT, topeT);
  // candelabros
  const focos = new THREE.InstancedMesh(new THREE.SphereGeometry(.07, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2, 1.3), toneMapped: false }), 4 * 20); let nf = 0;
  for (const [x, z] of [[-5, -3.4], [5, -3.2], [-5.5, 3.5], [5.5, 3.8]]) {
    const aro = new THREE.Mesh(new THREE.TorusGeometry(.9, .05, 8, 32), matOro); aro.rotation.x = Math.PI / 2; aro.position.set(x, 4.2, z); scene.add(aro);
    for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2; d.position.set(x + Math.cos(a) * .9, 4.15 - (i % 2) * .12, z + Math.sin(a) * .9); d.rotation.set(0, 0, 0); d.scale.setScalar(1); d.updateMatrix(); focos.setMatrixAt(nf++, d.matrix); }
  }
  scene.add(focos);
  const neones = [['CASINO', '#ff2a4a', 0, 3.6, -6.95, 0, 6], ['JACKPOT', '#ffd23a', 11.95, 3.6, 0, -Math.PI / 2, 5], ['7 7 7', '#3af0ff', -11.95, 3.6, 0, Math.PI / 2, 4], ['BUENA SUERTE', '#ff4fd8', 0, 3.6, 7.95, Math.PI, 6]].map(([tx, col, x, y, z, ry, w]) => { const l = neon(tx, col, w, w / 4, tx.length > 9 ? 'bold 110px Arial Black, Arial, sans-serif' : undefined); l.position.set(x, y, z); l.rotation.y = ry; scene.add(l); return l; });

  /* ---------- Pancho ---------- */
  let pancho = null;
  cargaPancho.then(() => { if (!pancho) { pancho = crearPancho(sombras); if (pancho) { pancho.position.set(.3, 0, ZP); pancho.rotation.y = Math.PI; scene.add(pancho); } } });
  const LA = V(JUNTAS.codo[0] - JUNTAS.hombro[0], JUNTAS.codo[1] - JUNTAS.hombro[1], 0).length(), LB = V(JUNTAS.muneca[0] - JUNTAS.codo[0], JUNTAS.muneca[1] - JUNTAS.codo[1], 0).length();
  const S = V(), E = V(), T = V(), U = V(), P2 = V(), d1 = V(), d2 = V(), qPadre = new THREE.Quaternion(), qU = new THREE.Quaternion(), qF = new THREE.Quaternion();
  function ik(L, sg, objetivo, polo) {
    L.brazo.parent.getWorldQuaternion(qPadre); L.brazo.getWorldPosition(S);
    U.subVectors(objetivo, S); let dd = U.length(); U.normalize(); dd = Math.min(LA + LB - .002, Math.max(Math.abs(LA - LB) + .01, dd));
    const x = (LA * LA - LB * LB + dd * dd) / (2 * dd), h = Math.sqrt(Math.max(0, LA * LA - x * x));
    P2.copy(polo).addScaledVector(U, -polo.dot(U)).normalize();
    E.copy(S).addScaledVector(U, x).addScaledVector(P2, h); T.copy(S).addScaledVector(U, dd);
    d1.subVectors(E, S).normalize(); d2.subVectors(T, E).normalize();
    qU.setFromUnitVectors(V(sg, 0, 0), d1); L.brazo.quaternion.copy(qPadre).invert().multiply(qU);
    qF.setFromUnitVectors(V(sg, 0, 0), d2); L.ante.quaternion.copy(qU).invert().multiply(qF);
    L.mano.quaternion.identity();
  }
  // estado del cuerpo (se suaviza hacia lo que pide cada gesto)
  const cuerpo = { x: .3, giro: 0, salto: 0, columna: .15, colY: 0, cuello: 0, cabX: .3, cabY: 0, cabZ: 0, rod: .1, pisa: 0, mano: { 1: V(.22, .84, .22), [-1]: V(-.22, .84, .22) }, manoMundo: { 1: null, [-1]: null } };
  const obj = { columna: .15, colY: 0, cuello: 0, cabX: .3, cabY: 0, cabZ: 0, rod: .1, pisa: 0, salto: 0, mano: { 1: V(), [-1]: V() } };
  let gesto = 'espera', gT = 0, latido = 9, fase = 0, periodo = .5, ultBeat = 0;
  function ponerGesto(g) { if (g !== gesto) { gesto = g; gT = 0; } }
  const local = (x, y, z) => pancho ? pancho.localToWorld(V(x, y, z)) : V(x, y, z);
  function pedirGesto(dt, t) {
    const b = Math.exp(-latido * 6), ph = fase;
    Object.assign(obj, { columna: .15, colY: 0, cuello: 0, cabX: .3, cabY: 0, cabZ: 0, rod: .1 + b * .05, pisa: 0, salto: 0 });
    obj.mano[1].set(.22, .84, .22); obj.mano[-1].set(-.22, .84, .22);
    const s = Math.sin(t * Math.PI * 2 / Math.max(.3, periodo));
    switch (gesto) {
      case 'espera': obj.cabX = .35; obj.cabY = Math.sin(t * .5) * .15; break;
      case 'piensa': obj.mano[-1].set(-.02, 1.47, .15); obj.mano[1].set(.07, 1.13, .17); obj.cabZ = .12; obj.cabX = .2; obj.cabY = -.15 + Math.sin(t * .8) * .1; obj.columna = .05; break;
      case 'reza': obj.mano[1].set(.025, 1.33, .2); obj.mano[-1].set(-.025, 1.33, .2); obj.cabX = .35 + Math.sin(t * 3) * .05; obj.columna = .1 + s * .04; obj.cabY = .5; break;
      case 'dedos': obj.mano[1].set(.07, 1.45 + Math.sin(t * 18) * .01, .18); obj.mano[-1].set(-.07, 1.45 + Math.cos(t * 18) * .01, .18); obj.cabX = .15; obj.cabY = .55; obj.cuello = .1; break;
      case 'nervioso': obj.mano[1].y += Math.abs(Math.sin(t * 13)) * .035; obj.mano[-1].y += Math.abs(Math.sin(t * 13 + 1.6)) * .035; obj.cabY = .6; obj.cabX = .3; obj.columna = .22 + s * .03; obj.colY = .15; break;
      case 'mira': obj.columna = .3; obj.colY = .35; obj.cabY = .55; obj.cabX = .35; obj.mano[1].set(.2, .84, .25); obj.mano[-1].set(-.2, .84, .25); break;
      case 'feliz': obj.mano[1].set(.33, 1.95 + b * .05, .05); obj.mano[-1].set(-.33, 1.95 + b * .05, .05); obj.columna = -.15; obj.cabX = -.25; obj.salto = Math.abs(Math.sin(Math.PI * ph)) * .2; obj.rod = .15; obj.cabY = Math.sin(t * 4) * .2; break;
      case 'giro': obj.mano[1].set(.36, 1.85, .05); obj.mano[-1].set(-.36, 1.85, .05); obj.columna = -.1; obj.cabX = -.2; obj.salto = Math.abs(Math.sin(Math.PI * ph)) * .15; break;
      case 'puno': { const arriba = (Math.floor(t / Math.max(.3, periodo)) % 2) === 0; obj.mano[-1].set(-.2, arriba ? 1.9 : 1.2, arriba ? .06 : .2); obj.mano[1].set(.22, .98, .05); obj.columna = arriba ? -.08 : .1; obj.cabX = arriba ? -.2 : .2; obj.rod = arriba ? .08 : .35; obj.salto = arriba ? .05 : 0; break; }
      case 'enojado': { const golpe = Math.max(0, Math.cos(Math.PI * ph)); obj.mano[1].set(.17, .82 + golpe * .5, .24); obj.mano[-1].set(-.17, .82 + golpe * .5, .24); obj.columna = .35; obj.cabX = .45; obj.cabY = Math.sin(t * 7) * .08; break; }
      case 'cabeza': obj.mano[1].set(.13, 1.72, -.01); obj.mano[-1].set(-.13, 1.72, -.01); obj.columna = -.1; obj.cabX = -.2; obj.cabY = Math.sin(t * 4) * .45; obj.cabZ = Math.sin(t * 2) * .1; break;
      case 'pisoton': obj.mano[1].set(-.09, 1.2, .16); obj.mano[-1].set(.09, 1.23, .19); obj.pisa = Math.max(0, Math.sin(Math.PI * ph)); obj.cabY = Math.sin(t * 6) * .35; obj.cabX = .1; obj.columna = .05; break;
      case 'encoge': obj.mano[1].set(.36, 1.02, .25); obj.mano[-1].set(-.36, 1.02, .25); obj.cabZ = .22; obj.columna = 0; obj.cabX = .05; break;
    }
  }
  function posar(dt, t) {
    const P = pancho, u = P.userData, k = Math.min(1, dt * 10), kr = Math.min(1, dt * (gesto === 'enojado' ? 22 : 12));
    for (const c of ['columna', 'colY', 'cuello', 'cabX', 'cabY', 'cabZ', 'rod', 'pisa', 'salto']) cuerpo[c] += (obj[c] - cuerpo[c]) * k;
    // camina a lo largo de la mesa
    const dx = cuerpo.objX - cuerpo.x; const vel = Math.abs(dx) > .01 ? Math.min(.9, Math.abs(dx) * 3) : 0; cuerpo.x += Math.sign(dx) * Math.min(Math.abs(dx), vel * dt); cuerpo.paso = (cuerpo.paso || 0) + vel * dt * 9;
    P.position.set(cuerpo.x, cuerpo.salto, ZP); P.rotation.set(0, Math.PI + cuerpo.giro, 0);
    for (const [L, sg] of [[u.I, 1], [u.D, -1]]) {
      const lev = vel > 0 ? Math.max(0, Math.sin(cuerpo.paso + (sg > 0 ? 0 : Math.PI))) * .5 : sg > 0 ? cuerpo.pisa : 0;
      const rod = cuerpo.rod + lev * .9 + cuerpo.salto * 1.5;
      L.muslo.rotation.set(-rod * .55 - lev * .3, 0, sg * (vel > 0 ? .06 : 0)); L.pierna.rotation.set(rod, 0, 0); L.pie.rotation.set(-rod * .45, 0, 0);
    }
    u.cadera.position.y = u.y0 - .02 - cuerpo.rod * .06; u.cadera.rotation.set(0, 0, 0);
    u.columna.rotation.set(cuerpo.columna, cuerpo.colY, 0); u.pecho.rotation.set(.04, cuerpo.colY * .4, 0);
    u.cuello.rotation.set(cuerpo.cuello, cuerpo.cabY * .4, 0); u.cabeza.rotation.set(cuerpo.cabX, cuerpo.cabY * .6, cuerpo.cabZ);
    P.updateMatrixWorld(true);
    for (const [L, sg] of [[u.I, 1], [u.D, -1]]) {
      const w = cuerpo.manoMundo[sg] || local(obj.mano[sg].x, obj.mano[sg].y, obj.mano[sg].z);
      if (!cuerpo.manoW) cuerpo.manoW = { 1: V().copy(w), [-1]: V().copy(w) };
      cuerpo.manoW[sg].lerp(w, cuerpo.manoMundo[sg] ? Math.min(1, dt * 14) : kr);
      const polo = local(sg * 1.2, -1, -.3).sub(local(0, 0, 0));
      ik(L, sg, cuerpo.manoW[sg], polo);
    }
    P.updateMatrixWorld(true);
  }
  cuerpo.objX = .3;

  /* ---------- el juego ---------- */
  const estiloDe = () => (window.setting ? window.setting('rEstilo') : 'normal') || 'normal';
  let saldo = +(window.setting && window.setting('rSaldo')) || 1000;
  const cuenta = { rondas: 0, ganado: 0, perdido: 0, ultimo: 0, numero: null, mejor: 0 };
  let ronda = null, faseJ = 'apuesta', tJ = 0, apuestas = [], accion = null, fichasEnMesa = [], volando = [];
  let rotA = 0, rotV = .6, bolaA = 0, bolaV = 0, bolaR = R_PISTA, bolaY = .07, ganador = 0, caida = null;
  // fichas del jugador en el riel (muestran el saldo)
  const pilas = new THREE.Group(); scene.add(pilas);
  function verSaldo() {
    pilas.clear(); let resto = Math.min(saldo, 6000), i = 0;
    for (const [v] of VALORES) { const cuantos = Math.min(14, Math.floor(resto / v)); for (let k = 0; k < cuantos; k++) { const f = ficha(v); f.position.set(.92 + i * .045, MESA_Y + .05 + k * .0076, .43); pilas.add(f); } resto -= cuantos * v; i++; }
  }
  verSaldo();
  function planear() {
    const est = estiloDe(), lista = [];
    const n = est === 'arriesgado' ? 2 + Math.floor(Math.random() * 3) : est === 'prudente' ? 1 + Math.floor(Math.random() * 2) : 1 + Math.floor(Math.random() * 3);
    const base = saldo >= 2000 ? 50 : saldo >= 400 ? 25 : 10;
    for (let i = 0; i < n; i++) {
      const r = Math.random(), plenoP = est === 'arriesgado' ? .5 : est === 'prudente' ? .1 : .3;
      let ap;
      if (r < plenoP) ap = { tipo: 'pleno', valor: Math.floor(Math.random() * 37) };
      else if (r < plenoP + .2) ap = { tipo: 'docena', valor: Math.floor(Math.random() * 3) };
      else ap = { tipo: 'afuera', valor: elegir(['rojo', 'negro', 'par', 'impar', 'bajo', 'alto']) };
      if (lista.some(a => a.tipo === ap.tipo && a.valor === ap.valor)) continue;
      ap.monto = Math.min(base * (1 + Math.floor(Math.random() * (est === 'arriesgado' ? 4 : 2))), saldo - lista.reduce((s, a) => s + a.monto, 0));
      if (ap.monto < 10) break;
      ap.chips = desglose(ap.monto); ap.monto = ap.chips.reduce((s, v) => s + v, 0); ap.pos = celda(ap.tipo, ap.valor); ap.fichas = [];
      lista.push(ap);
    }
    return lista;
  }
  const colaFichas = [];
  function nuevaRonda() {
    if (saldo < 10) { saldo = +(window.setting && window.setting('rSaldo')) || 1000; aviso('Recarga de fichas: $' + saldo, '#ffd23a'); verSaldo(); }
    apuestas = planear(); colaFichas.length = 0;
    apuestas.forEach(ap => ap.chips.forEach(v => colaFichas.push({ ap, v })));
    saldo -= apuestas.reduce((s, a) => s + a.monto, 0); verSaldo();
    faseJ = 'apuesta'; tJ = 0; marca.visible = false; cuenta.numero = null; reacPuesta = false;
    aviso('¡Hagan sus apuestas!', '#f4f0d0');
  }
  // una ficha: camina a la casilla, la saca de la bolsa, la lleva (o la lanza) y la deja en su pila
  function siguienteFicha() {
    const c = colaFichas.shift(); if (!c) return false;
    const p = c.ap.pos, sg = p.x > cuerpo.x ? -1 : 1;           // mano derecha (sg -1) queda hacia +x
    cuerpo.objX = Math.max(-.55, Math.min(1.15, p.x + (sg < 0 ? -.14 : .14)));
    accion = { c, sg, t: 0, etapa: Math.random() < .35 ? 'piensa' : 'camina', f: null };
    return true;
  }
  const tmp = V(), tmp2 = V(), adelante = () => V(0, 0, -1);
  function moverAccion(dt) {
    const a = accion; if (!a) return; a.t += dt;
    const sg = a.sg, p = a.c.ap.pos, pila = a.c.ap.fichas;
    if (a.etapa === 'piensa') { ponerGesto('piensa'); if (a.t > Math.max(.7, periodo * 1.6)) { a.etapa = 'camina'; a.t = 0; } return; }
    ponerGesto('espera');
    if (a.etapa === 'camina') { if (Math.abs(cuerpo.objX - cuerpo.x) < .03) { a.etapa = 'saca'; a.t = 0; } return; }
    if (a.etapa === 'saca') {                                       // la mano va a la bolsa del pantalón
      cuerpo.manoMundo[sg] = local(sg * .24, .92, .02);
      if (a.t > .3) { a.f = ficha(a.c.v); scene.add(a.f); a.etapa = 'lleva'; a.t = 0; }
      return;
    }
    const alto = MESA_Y + .004 + pila.length * .0076;
    if (a.etapa === 'lleva') {
      const k = suave(Math.min(1, a.t / .45));
      const dest = tmp.copy(p).setY(alto + .05).add(V(0, 0, .07));   // la muñeca queda un poco antes de la casilla
      L_HOMBRO(sg, tmp2); const alcanza = tmp2.distanceTo(dest) < LA + LB + .02;
      if (!alcanza) dest.copy(tmp2).addScaledVector(V().subVectors(dest, tmp2).normalize(), LA + LB - .01);
      const cur = local(sg * .24, .92, .02).lerp(dest, k); cur.y = Math.max(MESA_Y + .03, cur.y + Math.sin(k * Math.PI) * .08); cuerpo.manoMundo[sg] = cur;
      if (pancho) { pancho.userData[sg > 0 ? 'I' : 'D'].mano.getWorldPosition(tmp2); a.f.position.copy(tmp2).add(V(0, -.02, -.06)); }
      if (a.t > .45) {
        if (alcanza) { a.etapa = 'suelta'; a.t = 0; }
        else { volando.push({ f: a.f, de: V().copy(a.f.position), a: V().copy(p).setY(alto), t: 0, dur: .45, pila }); a.f = null; a.etapa = 'regresa'; a.t = 0; }
      }
      return;
    }
    if (a.etapa === 'suelta') { a.f.position.lerp(V().copy(p).setY(alto), Math.min(1, dt * 20)); if (a.t > .12) { a.f.position.copy(p).setY(alto); a.f.userData.y0 = alto; a.f.rotation.y = Math.random() * 3; pila.push(a.f); fichasEnMesa.push(a.f); a.f = null; a.etapa = 'regresa'; a.t = 0; } return; }
    if (a.etapa === 'regresa') { cuerpo.manoMundo[sg] = null; if (a.t > .2) accion = null; }
  }
  function L_HOMBRO(sg, out) { if (pancho) pancho.userData[sg > 0 ? 'I' : 'D'].brazo.getWorldPosition(out); else out.set(cuerpo.x, 1.3, ZP); return out; }
  // la ruleta
  function girar() {
    faseJ = 'gira'; tJ = 0; ganador = ORDEN[Math.floor(Math.random() * 37)];
    rotV = rnd(1.4, 2); bolaV = -rnd(9, 12); bolaR = R_PISTA; bolaY = .07; caida = null;
    aviso('¡No va más!', '#ffd23a');
  }
  function actualizarRueda(dt) {
    rotV += (.35 - rotV) * dt * .15; rotA += rotV * dt; rotor.rotation.y = rotA;
    if (faseJ === 'gira' || faseJ === 'cae') {
      if (!caida) { bolaV *= Math.exp(-dt * .32); bolaA += bolaV * dt; if (Math.abs(bolaV) < 2.3) { caida = { t: 0, de: bolaA }; faseJ = 'cae'; } }
      else {
        caida.t += dt; const k = Math.min(1, caida.t / 1.6), i = ORDEN.indexOf(ganador);
        const objetivo = (i + .5) / 37 * Math.PI * 2 - rotA;                        // ángulo del bolsillo ganador en el mundo
        let dA = objetivo - bolaA; dA = Math.atan2(Math.sin(dA), Math.cos(dA)); if (dA > 0) dA -= Math.PI * 2;   // sigue girando hacia el mismo lado
        bolaA += (dA) * Math.min(1, dt * (1.5 + k * 6)); bolaR = R_PISTA + (R_CASILLA - R_PISTA) * suave(k); bolaY = .07 - .045 * suave(k) + Math.abs(Math.sin(k * 14)) * .02 * (1 - k);
        if (k >= 1) { faseJ = 'resuelve'; tJ = 0; resolver(); }
      }
    } else if (faseJ !== 'apuesta' || cuenta.numero !== null) { const i = ORDEN.indexOf(ganador); bolaA = (i + .5) / 37 * Math.PI * 2 - rotA; bolaR = R_CASILLA; bolaY = .025; }
    else { bolaA = 0; bolaR = R_PISTA; bolaY = .075; }
    bola.position.set(RUEDA.x + Math.cos(bolaA) * bolaR, RUEDA.y + bolaY, RUEDA.z + Math.sin(bolaA) * bolaR);
  }
  let neto = 0, plenoGanado = false;
  function resolver() {
    cuenta.numero = ganador; cuenta.rondas++;
    const p = celda('pleno', ganador); marca.position.copy(p); marca.position.y += .0; marca.visible = true;
    let pago = 0, apostado = 0; plenoGanado = false;
    for (const ap of apuestas) {
      const m = gana(ap, ganador); apostado += ap.monto;
      if (m > 0) { pago += ap.monto * (m + 1); if (ap.tipo === 'pleno') plenoGanado = true; ap.gano = m; }
      else ap.gano = 0;
    }
    neto = pago - apostado; cuenta.ultimo = neto; if (neto > 0) cuenta.ganado += neto; else cuenta.perdido += -neto; saldo += pago; cuenta.mejor = Math.max(cuenta.mejor, neto);
    const col = colorDe(ganador);
    aviso(ganador + ' ' + col.toUpperCase() + (neto > 0 ? '  ·  +$' + neto : neto < 0 ? '  ·  −$' + (-neto) : '  ·  $0'), col === 'rojo' ? '#ff4040' : col === 'verde' ? '#30e070' : '#f4f0d0', true);
    // lo perdido se lo lleva el rastrillo; lo ganado se paga encima y luego viaja a las pilas de Pancho
    for (const ap of apuestas) {
      if (ap.gano) { const extra = desglose(Math.min(ap.monto * ap.gano, 400)); extra.concat(ap.gano >= 35 ? desglose(400).concat(desglose(400)) : []).slice(0, 12).forEach((v, k) => { const f = ficha(v); f.position.copy(ap.pos).setY(MESA_Y + .004 + (ap.fichas.length + k) * .0076).add(V(.04, 0, 0)); f.userData.y0 = f.position.y; scene.add(f); ap.fichas.push(f); f.userData.pago = true; }); }
    }
    rastrillo.visible = apuestas.some(a => !a.gano); rastrillo.position.set(.3, MESA_Y + .012, -.6);
  }
  function limpiarMesa(dt) {
    // 0–1 s: el rastrillo barre lo perdido; 1–2 s: lo ganado viaja a Pancho
    for (const ap of apuestas) {
      ap.fichas.forEach((f, k) => {
        if (!f.parent) return;
        if (!ap.gano && tJ > .4) { f.position.z -= dt * .9; f.position.x += (rastrillo.position.x - f.position.x) * dt * 1.5; if (f.position.z < -.62) scene.remove(f); }
        else if (ap.gano && tJ > 1.2) { f.position.lerp(V(1.05, MESA_Y + .05, .43), Math.min(1, dt * 3)); if (f.position.distanceTo(V(1.05, MESA_Y + .05, .43)) < .03) scene.remove(f); }
      });
    }
    if (rastrillo.visible) { const k = Math.min(1, Math.max(0, (tJ - .3) / .9)); const lejos = apuestas.filter(a => !a.gano); const cx = lejos.length ? lejos.reduce((s, a) => s + a.pos.x, 0) / lejos.length : 0; rastrillo.position.set(cx, MESA_Y + .012, .1 - k * .75); if (tJ > 1.4) rastrillo.visible = false; }
  }
  function reaccion() {
    if (neto > 0) return plenoGanado ? ['giro', 'feliz'] : [elegir(['feliz', 'puno']), elegir(['puno', 'feliz'])];
    if (neto < 0) { const r = elegir(['enojado', 'cabeza', 'pisoton']); return [r, elegir(['enojado', 'cabeza', 'pisoton', 'encoge'].filter(x => x !== r))]; }
    return ['encoge', 'espera'];
  }
  let colaReac = [], reacPuesta = false;

  /* ---------- marcador y avisos ---------- */
  let hud = null, avisoEl = null, hudT = 0;
  const quiere = k => (window.setting ? window.setting(k) : undefined);
  function lienzoVis() { let lz = null; document.querySelectorAll('canvas[data-vis]').forEach(c => { if (c.offsetWidth > 120 && (!lz || c.offsetWidth * c.offsetHeight > lz.offsetWidth * lz.offsetHeight)) lz = c; }); return lz; }
  function aviso(texto, color, grande) {
    const lz = lienzoVis(); if (!lz) return; const padre = lz.parentElement;
    if (!avisoEl) { avisoEl = document.createElement('div'); avisoEl.className = 'casinoAviso'; }
    if (avisoEl.parentElement !== padre) padre.appendChild(avisoEl);
    avisoEl.style.left = (lz.offsetLeft + lz.offsetWidth / 2) + 'px'; avisoEl.style.top = (lz.offsetTop + lz.offsetHeight * (grande ? .3 : .16)) + 'px';
    avisoEl.textContent = texto; avisoEl.style.color = color; avisoEl.classList.toggle('grande', !!grande);
    avisoEl.classList.remove('ver'); void avisoEl.offsetWidth; avisoEl.classList.add('ver');
  }
  function ponerHud() {
    const lz = lienzoVis(), padre = lz && lz.parentElement;
    if (quiere('casinoHud') === false || !padre) { if (hud) hud.style.display = 'none'; return; }
    if (!hud) { hud = document.createElement('div'); hud.className = 'paseoHud'; hud.innerHTML = '<div class="ph-vel"><b class="s">$0</b><small>saldo</small></div><div class="ph-dist"><span>Apuesta</span><b class="a">$0</b></div><div class="ph-dist"><span>Última</span><b class="u">—</b></div><div class="ph-dist"><span>Ganado</span><b class="g">$0</b></div><div class="ph-dist"><span>Perdido</span><b class="p">$0</b></div><div class="ph-dist"><span>Ronda</span><b class="r">0</b></div><div class="ph-est"></div><div class="ph-dist ph-ap"></div>'; }
    if (hud.parentElement !== padre) { if (getComputedStyle(padre).position === 'static') padre.style.position = 'relative'; padre.appendChild(hud); }
    hud.style.display = ''; hud.style.top = (lz.offsetTop + 10) + 'px'; hud.style.right = Math.max(4, padre.clientWidth - lz.offsetLeft - lz.offsetWidth + 12) + 'px';
    const $ = c => hud.querySelector(c), ap = apuestas.reduce((s, a) => s + a.monto, 0);
    $('.s').textContent = '$' + saldo.toLocaleString('es-MX'); $('.a').textContent = '$' + ap;
    const u = $('.u'); u.textContent = cuenta.rondas ? (cuenta.ultimo > 0 ? '+$' + cuenta.ultimo : cuenta.ultimo < 0 ? '−$' + (-cuenta.ultimo) : '$0') : '—'; u.style.color = cuenta.ultimo > 0 ? '#0a8a30' : cuenta.ultimo < 0 ? '#c81e24' : '';
    $('.g').textContent = '+$' + cuenta.ganado; $('.p').textContent = '−$' + cuenta.perdido; $('.r').textContent = cuenta.rondas;
    $('.ph-est').textContent = { apuesta: 'Apostando', gira: '¡No va más!', cae: '¡No va más!', resuelve: neto > 0 ? '¡Ganó!' : neto < 0 ? 'Perdió' : 'Ni gana ni pierde', reaccion: neto > 0 ? '¡Ganó!' : neto < 0 ? 'Perdió' : 'Ni gana ni pierde' }[faseJ] || '';
    $('.ph-ap').innerHTML = apuestas.map(a => '<span>' + nombreAp(a) + ' $' + a.monto + (faseJ === 'resuelve' || faseJ === 'reaccion' ? (a.gano ? ' ✔' : ' ✘') : '') + '</span>').join('');
  }

  /* ---------- cámaras ---------- */
  const TOMAS = { mesa: [5, 8], ruleta: [4, 7], bola: [4, 6], fichas: [3, 5], cara: [3, 5], zoomCara: [4, 6], orbita: [7, 10], arriba: [5, 8], lado: [5, 8], tercera: [5, 8], lejos: [5, 8] };
  const POR_FASE = { apuesta: ['fichas', 'tercera', 'mesa', 'arriba', 'lado', 'fichas', 'lejos'], gira: ['ruleta', 'bola', 'mesa', 'cara', 'ruleta'], cae: ['bola', 'ruleta'], resuelve: ['arriba', 'fichas', 'mesa'], reaccion: ['cara', 'zoomCara', 'orbita', 'mesa', 'lado'] };
  let toma = 'mesa', enToma = 0, durToma = 6, ladoCam = 1, faseCam = '';
  const camPos = V(1e9, 0, 0), camMira = V(), pos = V(), mir = V(), cabeza = V();
  function ponerToma(k) { toma = k; enToma = 0; durToma = rnd(...TOMAS[k]); ladoCam = Math.random() < .5 ? -1 : 1; camPos.set(1e9, 0, 0); }
  const lente = { vel: 0, gotas: 0, destello: 0, aberr: .0005, vineta: .3 }, bloom = { fuerza: .4, radio: .5, umbral: .76 };

  nuevaRonda();
  return {
    scene, cam, tono: true, bloom, lente, expo: 1,
    get mundo() { return 'Casino'; }, get mundoClave() { return 'casino'; }, get clima() { return 'despejado'; },
    setColores() {}, irMapa() {}, onTrack() {},
    set toma(k) { ponerToma(typeof k === 'string' ? k : Object.keys(TOMAS)[k % 11]); }, get toma() { return toma + ':' + enToma.toFixed(1); }, set _enToma(v) { enToma = v; },
    get _juego() { return { faseJ, saldo, ...cuenta, apuestas: apuestas.map(nombreAp), gesto }; },
    dispose() { pmrem.dispose(); if (hud) hud.remove(); if (avisoEl) avisoEl.remove(); hud = avisoEl = null; },
    update(dt, au, t) {
      latido += dt; if (au.beat) { const dtb = t - ultBeat; if (dtb > .25 && dtb < 1.2) periodo += (dtb - periodo) * .3; ultBeat = t; latido = 0; }
      fase = Math.min(1, latido / Math.max(.3, periodo));
      tJ += dt; gT += dt;
      // el juego
      if (faseJ === 'apuesta') {
        if (!accion && pancho) { if (!siguienteFicha()) { if (tJ > 1.5 && (au.beat || tJ > 3)) { girar(); ponerGesto('mira'); cuerpo.objX = Math.max(-.55, cuerpo.x - .25); } } }
        moverAccion(dt);
      } else if (faseJ === 'gira' || faseJ === 'cae') {
        if (gT > Math.max(1.2, periodo * 3) && au.beat || gT > 2.5) ponerGesto(elegir(['reza', 'dedos', 'nervioso', 'mira']));
      } else if (faseJ === 'resuelve') {
        limpiarMesa(dt);
        if (tJ > .35 && !reacPuesta) { reacPuesta = true; colaReac = reaccion(); ponerGesto(colaReac.shift()); cuerpo.manoMundo[1] = cuerpo.manoMundo[-1] = null; }
        if (tJ > 2.2) { faseJ = 'reaccion'; tJ = 0; verSaldo(); }
      } else if (faseJ === 'reaccion') {
        limpiarMesa(dt);
        if (gT > 2.4 && colaReac.length) ponerGesto(colaReac.shift());
        if (tJ > 3.4) { colaReac = []; ponerGesto('espera'); apuestas.forEach(ap => ap.fichas.forEach(f => f.parent && scene.remove(f))); fichasEnMesa = []; nuevaRonda(); }
      }
      // fichas lanzadas
      for (let i = volando.length - 1; i >= 0; i--) { const v = volando[i]; v.t += dt; const k = Math.min(1, v.t / v.dur); v.f.position.lerpVectors(v.de, v.a, k); v.f.position.y += Math.sin(k * Math.PI) * .12; v.f.rotation.x = k * 9; if (k >= 1) { v.f.rotation.set(0, Math.random() * 3, 0); v.f.position.copy(v.a); v.f.userData.y0 = v.a.y; v.pila.push(v.f); fichasEnMesa.push(v.f); volando.splice(i, 1); } }
      // giro de festejo
      cuerpo.giro = gesto === 'giro' ? Math.min(1, gT / 1.1) * Math.PI * 2 : 0;
      // golpe en la mesa: las fichas brincan
      // golpe en la mesa (al caer los puños con el golpe de la música): las fichas brincan y el paño tiembla
      if (gesto === 'enojado' && gT > .3 && latido < dt * 1.5) { for (const ap of apuestas) for (const f of ap.fichas) f.userData.brinco = 1; pilas.children.forEach(f => { f.userData.brinco = 1; f.userData.y0 = f.userData.y0 ?? f.position.y; }); pano.position.y = MESA_Y - .026; }
      pano.position.y += (MESA_Y - .02 - pano.position.y) * Math.min(1, dt * 20);
      const brincar = f => { const u = f.userData; if (u.brinco > 0 && u.y0 !== undefined) { u.brinco = Math.max(0, u.brinco - dt * 4); f.position.y = u.y0 + Math.sin(u.brinco * Math.PI) * .015; } };
      for (const ap of apuestas) ap.fichas.forEach(f => { if (f.parent && (faseJ === 'resuelve' ? true : true)) brincar(f); }); pilas.children.forEach(brincar);
      actualizarRueda(dt);
      if (pancho) { pedirGesto(dt, t); posar(dt, t); }
      // tragamonedas y neones
      if (au.beat || Math.random() < dt * 2) { for (let i = 0; i < posT.length; i++) if (Math.random() < .25) { tmpC.copy(baseT[i]).multiplyScalar(Math.random() < .5 ? 2 : .5); pantT.setColorAt(i, tmpC); topeT.setColorAt(i, tmpC); } pantT.instanceColor.needsUpdate = topeT.instanceColor.needsUpdate = true; }
      neones.forEach((l, i) => l.material.color.setScalar(Math.sin(t * 3 + i * 1.7) > -.85 ? 1.3 + au.pulse * .8 : .3));
      focos.material.color.setRGB(2.2 + au.pulse, 1.8 + au.pulse * .8, 1.2);
      hudT -= dt; if (hudT <= 0) { hudT = .1; ponerHud(); }

      /* cámara: cambia sola según lo que pasa en el juego */
      enToma += dt;
      const fija = quiere('rToma');
      if (fija && fija !== 'auto' && TOMAS[fija]) { if (toma !== fija) ponerToma(fija); }
      else if (faseCam !== faseJ) { faseCam = faseJ; ponerToma(elegir(POR_FASE[faseJ] || ['mesa'])); }
      else if (enToma > durToma && (au.beat || enToma > durToma + 2)) ponerToma(elegir(POR_FASE[faseJ] || ['mesa']));
      if (pancho) pancho.userData.cabeza.getWorldPosition(cabeza); else cabeza.set(.3, 1.6, ZP);
      const px = cuerpo.x, foco = accion ? accion.c.ap.pos : apuestas.length ? apuestas[apuestas.length - 1].pos : V(.3, MESA_Y, -.05);
      let fov = 46;
      switch (toma) {
        case 'mesa': pos.set(px * .5 + ladoCam * .5, 1.5, -1.45); mir.set(px * .6, .98, .25); fov = 44; break;
        case 'ruleta': pos.copy(RUEDA).add(V(ladoCam * .32, .5, .5)); mir.copy(RUEDA).add(V(0, .02, 0)); fov = 40; break;
        case 'bola': { const fuera = V(Math.cos(bolaA), 0, Math.sin(bolaA)); pos.copy(bola.position).addScaledVector(fuera, .32).add(V(0, .2, 0)); mir.copy(bola.position).addScaledVector(fuera, -.05); fov = 38; break; }
        case 'fichas': pos.set(foco.x + ladoCam * .22, MESA_Y + .32, foco.z + .42); mir.copy(foco); fov = 40; break;
        case 'cara': pos.copy(cabeza).add(V(ladoCam * .12, .03, -.75)); mir.copy(cabeza); fov = 40; break;
        case 'zoomCara': pos.copy(cabeza).add(V(ladoCam * .3, -.1, -2.4)); mir.copy(cabeza); fov = 46 - 33 * sst(.3, 3.5, enToma); break;
        case 'orbita': { const an = enToma * .45 + (ladoCam > 0 ? 0 : Math.PI), rr = 1 + 1.6 * sst(0, 6, enToma); pos.set(px + Math.sin(an) * rr, 1.35 + rr * .1, ZP + Math.cos(an) * rr); if (pos.z < -.2 && Math.abs(pos.x + .2) < 1.6) pos.y = Math.max(pos.y, 1.3); mir.set(px, 1.15, ZP); fov = 50; break; }
        case 'arriba': pos.set(.05 + ladoCam * .15, 2.6, .35); mir.set(.05, MESA_Y, -.08); fov = 50; break;
        case 'lado': pos.set(px + ladoCam * 1.5, 1.35, ZP + .3); mir.set(px, 1.05, .2); fov = 46; break;
        case 'tercera': pos.set(px + ladoCam * .35, 1.95, ZP + .95); mir.set(px, MESA_Y, -.1); fov = 52; break;
        case 'lejos': pos.set(ladoCam * 3.4, 2.3, 4.2); mir.set(-.2, .95, -.1); fov = 40; break;
      }
      if (camPos.x > 1e8) { camPos.copy(pos); camMira.copy(mir); }
      camPos.lerp(pos, Math.min(1, dt * (toma === 'bola' ? 8 : 4))); camMira.lerp(mir, Math.min(1, dt * (toma === 'bola' ? 10 : 6)));
      cam.position.copy(camPos); cam.up.set(0, 1, 0); cam.lookAt(camMira);
      if (toma === 'zoomCara' && enToma > .3) cam.fov = fov; else if (Math.abs(cam.fov - fov) > .1) cam.fov += (fov - cam.fov) * Math.min(1, dt * 3);
      bloom.fuerza = .36 + au.pulse * .15; lente.destello = au.pulse * .05;
    }
  };
}
