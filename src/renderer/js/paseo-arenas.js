/* Reproductor Xtreme · Paseo Frutiger Aero — mapas "arena" (Código hecho por Claude · Idea por DRPIELZ)
   Mapas cerrados donde el personaje da vueltas sobre algo gigante:
   - hamburguesa: camina sobre el pan de una hamburguesa enorme, en la mesa de un restaurante (escala ×200)
   - ruleta: camina por la pista de una ruleta gigante, sobre la mesa de un casino (escala ×55)
   Cada arena entrega su camino (R por ángulo y altura de la superficie), su luz y sus animaciones. */
import * as THREE from '../vendor/three.module.min.js';
import { mergeGeometries } from '../vendor/jsm/utils/BufferGeometryUtils.js';

/* ---------- utilidades ---------- */
const sst = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function lienzo(w, h, dibujar, rep) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; dibujar(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
  return t;
}
function ruido(ctx, w, h, n, colores, tam = [1, 3]) {
  for (let i = 0; i < n; i++) { ctx.fillStyle = colores[i % colores.length]; const s = tam[0] + Math.random() * (tam[1] - tam[0]); ctx.globalAlpha = .25 + Math.random() * .5; ctx.beginPath(); ctx.ellipse(Math.random() * w, Math.random() * h, s, s * (.5 + Math.random()), Math.random() * 3, 0, 7); ctx.fill(); }
  ctx.globalAlpha = 1;
}
// letrero de neón: texto con resplandor, material que no se apaga con la luz
function neon(texto, color, ancho, alto, fuente = 'bold 150px Arial Black, Arial, sans-serif') {
  const t = lienzo(1024, 256, (c, w, h) => {
    c.clearRect(0, 0, w, h); c.font = fuente; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.shadowColor = color; for (const b of [40, 20, 8]) { c.shadowBlur = b; c.fillStyle = color; c.fillText(texto, w / 2, h / 2); }
    c.shadowBlur = 0; c.fillStyle = '#fff'; c.globalAlpha = .75; c.fillText(texto, w / 2, h / 2);
  });
  const m = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false, color: new THREE.Color(1.6, 1.6, 1.6), side: THREE.DoubleSide, fog: false });
  return new THREE.Mesh(new THREE.PlaneGeometry(ancho, alto), m);
}
// junta piezas por material y al final hace una sola malla por material (pocas llamadas de dibujo)
function juntador() {
  const grupos = new Map();
  return {
    add(geo, mat, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) {
      const g = geo.index ? geo.toNonIndexed() : geo.clone();
      g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
      if (!grupos.has(mat)) grupos.set(mat, []); grupos.get(mat).push(g);
    },
    mallas(sombra) { const r = []; for (const [m, gs] of grupos) { const mm = new THREE.Mesh(mergeGeometries(gs), m); mm.receiveShadow = !!sombra; r.push(mm); } return r; }
  };
}
// entorno para los reflejos: una esfera con colores de la sala (no hace falta renderizar el cuarto)
function escenaEntorno(dibujar) {
  const t = lienzo(512, 256, dibujar); t.mapping = THREE.EquirectangularReflectionMapping;
  const s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide })));
  return s;
}
const caja = (x, y, z) => new THREE.BoxGeometry(x, y, z);
const cil = (r1, r2, h, n = 24) => new THREE.CylinderGeometry(r1, r2, h, n);

/* ======================= Hamburguesa infinita en un restaurante ======================= */
// Extruye un perfil (x,y) a lo largo de z. "desplaza" deforma cada punto (lechuga ondulada, queso que escurre).
function extruir(perfil, L, nz, desplaza) {
  const np = perfil.length, pos = [], uv = [], idx = [], acum = [0];
  for (let i = 1; i < np; i++) acum.push(acum[i - 1] + Math.hypot(perfil[i][0] - perfil[i - 1][0], perfil[i][1] - perfil[i - 1][1]));
  for (let j = 0; j <= nz; j++) {
    const z = j / nz * L;
    for (let i = 0; i < np; i++) { let [x, y] = perfil[i]; if (desplaza) { const dd = desplaza(x, y, z, i, np); x += dd[0]; y += dd[1]; } pos.push(x, y, z); uv.push(acum[i] / 24, z / 24); }
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < np - 1; i++) { const a = j * np + i, b = a + 1, c = a + np, e = c + 1; idx.push(a, c, b, b, c, e); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
function crearHamburguesa(Q) {
  const g = new THREE.Group(), sombras = !!Q.sombras, d = new THREE.Object3D();
  // escala ×1000: el pan mide 130 m de ancho, un ajonjolí 3 m, la mesa 750 m de alto
  const RB = 64.5, HD = 18, MESA = -33.4, PISO = MESA - 750, L = 600, NSEG = 7;
  const panTop = x => HD * Math.sqrt(Math.max(0, 1 - (x / RB) ** 2));
  const xCam = z => Math.sin(z * .011) * 14 + Math.sin(z * .027 + 1) * 5;
  // perfiles de cada capa (de izquierda a derecha por arriba)
  const pPan = [[-60, -1.2], [-64.5, .4]]; for (let i = 1; i < 40; i++) { const x = -RB + i / 40 * 2 * RB; pPan.push([x, panTop(x)]); } pPan.push([64.5, .4], [60, -1.2]);
  const pJit = [[-67, -3.4], [-68.3, -2.2], [-67, -1], [67, -1], [68.3, -2.2], [67, -3.4]];
  const pLech = [[-75, -7], [-72, -4.4], [-68, -3.6], [68, -3.6], [72, -4.4], [75, -7]];
  const pQueso = [[-70.5, -15], [-69.5, -9], [-67.5, -5], [-60, -4.4], [60, -4.4], [67.5, -5], [69.5, -9], [70.5, -15]];
  const pCarne = [[-63, -17.5], [-66, -15], [-66.8, -10], [-65.5, -5.6], [65.5, -5.6], [66.8, -10], [66, -15], [63, -17.5]];
  const pBase = [[-57, MESA], [-62, -30], [-63.5, -24.5], [-61, -18.5], [61, -18.5], [63.5, -24.5], [62, -30], [57, MESA]];
  const ola = (x, y, z, i, n) => (i < 2 || i > n - 3) ? [Math.sign(x) * Math.sin(z * .21) * 1.2, Math.sin(z * .13 + x) * 1.4] : [0, 0];
  const escurre = (x, y, z, i, n) => (i === 0 || i === n - 1) ? [0, -Math.max(0, Math.sin(z * .07) * 6 + Math.sin(z * .19) * 3)] : (i === 1 || i === n - 2) ? [0, -Math.max(0, Math.sin(z * .07) * 2)] : [0, 0];
  const bulto = (x, y, z, i, n) => (i > 0 && i < 3) || (i > n - 4 && i < n - 1) ? [Math.sign(x) * (Math.sin(z * .37 + y) * .7 + Math.sin(z * .11) * .5), 0] : [0, 0];
  const texPan = lienzo(256, 256, (c, w, h) => { c.fillStyle = '#c8782c'; c.fillRect(0, 0, w, h); ruido(c, w, h, 900, ['#d98e3c', '#b0601e', '#e6a554', '#9c5418'], [2, 7]); }); texPan.wrapS = texPan.wrapT = THREE.RepeatWrapping;
  const texCarne = lienzo(256, 256, (c, w, h) => { c.fillStyle = '#4a2412'; c.fillRect(0, 0, w, h); ruido(c, w, h, 1400, ['#3a1a0a', '#6a3418', '#2a1206', '#7a4422'], [1, 4]); }); texCarne.wrapS = texCarne.wrapT = THREE.RepeatWrapping;
  const texJit = lienzo(128, 128, (c, w, h) => { c.fillStyle = '#e0301c'; c.fillRect(0, 0, w, h); ruido(c, w, h, 120, ['#ff7a5a', '#b81a10', '#ffd27a'], [2, 6]); }); texJit.wrapS = texJit.wrapT = THREE.RepeatWrapping;
  const matPan = new THREE.MeshStandardMaterial({ map: texPan, roughness: .62, side: THREE.DoubleSide });
  const matQueso = new THREE.MeshStandardMaterial({ color: '#ffb820', roughness: .35, emissive: '#ff9a00', emissiveIntensity: .12, side: THREE.DoubleSide });
  const capas = [
    [extruir(pPan, L, 30), matPan, true],
    [extruir(pJit, L, 4), new THREE.MeshStandardMaterial({ map: texJit, roughness: .35, side: THREE.DoubleSide }), false],
    [extruir(pLech, L, 160, ola), new THREE.MeshStandardMaterial({ color: '#5fcf3a', roughness: .5, side: THREE.DoubleSide }), false],
    [extruir(pQueso, L, 120, escurre), matQueso, false],
    [extruir(pCarne, L, 90, bulto), new THREE.MeshStandardMaterial({ map: texCarne, roughness: .85, side: THREE.DoubleSide }), false],
    [extruir(pBase, L, 6), matPan, false]
  ];
  const segs = [];
  for (let k = 0; k < NSEG; k++) { const sg = new THREE.Group(); capas.forEach(([geo, m, top]) => { const ms = new THREE.Mesh(geo, m); ms.receiveShadow = sombras && top; sg.add(ms); }); g.add(sg); segs.push(sg); }
  // ajonjolí: piedras de 3 m sobre el pan, fuera del camino
  const NS = 700, VENT = 2400, sem = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 7), new THREE.MeshStandardMaterial({ color: '#fff3d2', roughness: .5 }), NS);
  sem.castShadow = sombras; sem.frustumCulled = false; g.add(sem);
  const semZ = new Float32Array(NS).fill(-1e9);
  const ponerSem = (i, z) => {
    let x; do { x = (Math.random() * 2 - 1) * 60; } while (Math.abs(x - xCam(z)) < 4.5);
    semZ[i] = z; const y = panTop(x), dy = (panTop(x + .2) - y) / .2;
    d.position.set(x, y + .15, z); d.rotation.set(0, 0, -Math.atan(-dy)); d.rotateY(Math.random() * 3); d.scale.set(1.6, .45, .8); d.updateMatrix(); sem.setMatrixAt(i, d.matrix);
  };

  /* --- restaurante a la misma escala, que también se repite --- */
  const texMantel = lienzo(64, 64, (c) => { c.fillStyle = '#fff'; c.fillRect(0, 0, 64, 64); c.fillStyle = '#d8262e'; c.fillRect(0, 0, 32, 32); c.fillRect(32, 32, 32, 32); }, [40, 40]);
  texMantel.magFilter = THREE.NearestFilter;
  const mantel = new THREE.Mesh(new THREE.PlaneGeometry(9600, 9600), new THREE.MeshStandardMaterial({ map: texMantel, roughness: .8 })); mantel.rotation.x = -Math.PI / 2; mantel.position.y = MESA; mantel.receiveShadow = sombras; g.add(mantel);
  const texPared = lienzo(1024, 512, (c, w, h) => {
    c.fillStyle = '#f6ecd6'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#2fb3b0'; c.fillRect(0, h * .62, w, h * .38); c.fillStyle = '#d8dde2'; c.fillRect(0, h * .6, w, h * .03); c.fillStyle = '#c81e2a'; c.fillRect(0, h * .66, w, h * .02);
    for (let x = 60; x < w; x += 260) { const gr = c.createLinearGradient(0, 70, 0, 280); gr.addColorStop(0, '#9fd8ff'); gr.addColorStop(1, '#fff6d8'); c.fillStyle = '#d8dde2'; c.fillRect(x - 8, 62, 196, 236); c.fillStyle = gr; c.fillRect(x, 70, 180, 220); c.fillStyle = '#d8dde2'; c.fillRect(x + 86, 70, 8, 220); c.fillRect(x, 175, 180, 8); }
  }, [8, 1]);
  const matPared = new THREE.MeshStandardMaterial({ map: texPared, emissiveMap: texPared, emissive: '#ffffff', emissiveIntensity: .45, roughness: .8, side: THREE.DoubleSide });
  const PER_PARED = 9600 / 8, ALTO = 3200, XP = 2600;
  const paredes = [-1, 1].map(sx => { const p = new THREE.Mesh(new THREE.PlaneGeometry(9600, ALTO), matPared); p.rotation.y = sx * Math.PI / 2; p.position.set(sx * XP, PISO + ALTO / 2, 0); g.add(p); return p; });
  const techo = new THREE.Mesh(new THREE.PlaneGeometry(2 * XP, 9600), new THREE.MeshStandardMaterial({ color: '#f4ead6', roughness: .9, emissive: '#f4ead6', emissiveIntensity: .25 })); techo.rotation.x = Math.PI / 2; techo.position.y = PISO + ALTO; g.add(techo);
  // cosas gigantes en la mesa (refrescos, papas, catsup, mostaza, servilletero, salero) que van apareciendo a los lados
  const matCromo = new THREE.MeshStandardMaterial({ color: '#e8ecf0', metalness: .9, roughness: .2 });
  const matRojo = new THREE.MeshStandardMaterial({ color: '#d0202a', roughness: .35 }), matBlanco = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .4 });
  const matMostaza = new THREE.MeshStandardMaterial({ color: '#f4c41a', roughness: .35 }), matPapa = new THREE.MeshStandardMaterial({ color: '#ffd24a', roughness: .6 });
  const pieza = (lista) => { const gr = new THREE.Group(); lista.forEach(([geo, m, x, y, z, rx = 0, rz = 0]) => { const ms = new THREE.Mesh(geo, m); ms.position.set(x, y, z); ms.rotation.set(rx, 0, rz); gr.add(ms); }); return gr; };
  const fabricas = [
    () => pieza([[cil(48, 38, 160, 32), matRojo, 0, 80, 0], [cil(49, 49, 6, 32), matBlanco, 0, 163, 0], [cil(4, 4, 110, 8), matBlanco, 6, 200, 0, 0, .18], [cil(48.5, 48.5, 30, 32), matBlanco, 0, 100, 0]]),
    () => { const gr = pieza([[caja(120, 80, 60), matRojo, 0, 40, 0]]); for (let i = 0; i < 26; i++) { const m = new THREE.Mesh(caja(8, 70, 8), matPapa); m.position.set((Math.random() - .5) * 100, 85 + Math.random() * 25, (Math.random() - .5) * 45); m.rotation.set((Math.random() - .5) * .5, 0, (Math.random() - .5) * .5); gr.add(m); } return gr; },
    () => pieza([[cil(34, 36, 170, 24), matRojo, 0, 85, 0], [cil(14, 26, 34, 24), matRojo, 0, 187, 0], [cil(6, 10, 16, 12), matBlanco, 0, 212, 0]]),
    () => pieza([[cil(34, 36, 170, 24), matMostaza, 0, 85, 0], [cil(14, 26, 34, 24), matMostaza, 0, 187, 0], [cil(6, 10, 16, 12), matMostaza, 0, 212, 0]]),
    () => pieza([[caja(130, 110, 70), matCromo, 0, 55, 0], [caja(110, 95, 50), matBlanco, 0, 62, 0]]),
    () => pieza([[cil(20, 23, 80, 20), matBlanco, 0, 40, 0], [cil(18, 20, 14, 20), matCromo, 0, 86, 0]])
  ];
  const NP = 12, ESP = 480, props = [];
  for (let i = 0; i < NP; i++) { const p = fabricas[i % fabricas.length](); g.add(p); props.push(p); }
  const ponerProp = (p, z, i) => { const sx = i % 2 ? 1 : -1; p.position.set(sx * (170 + Math.random() * 380), MESA, z); p.rotation.y = Math.random() * 6; p.userData.z = z; };
  // lámparas colgantes encima del camino
  const matFoco = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.9, 1.4), toneMapped: false, fog: false });
  const lamps = [];
  for (let i = 0; i < 8; i++) { const lp = pieza([[cil(3, 3, 1400, 6), matCromo, 0, 700, 0], [new THREE.ConeGeometry(160, 130, 24, 1, true), matRojo, 0, 0, 0], [new THREE.SphereGeometry(60, 16, 10), matFoco, 0, -40, 0]]); g.add(lp); lamps.push(lp); }
  // letreros de neón en las paredes
  const textos = [['BURGERS', '#ff3b8d'], ['ABIERTO 24 H', '#39e6ff'], ['MALTEADAS', '#ffe23a'], ['PAPAS · REFRESCOS', '#7dff5a']];
  const letreros = [];
  for (let i = 0; i < 8; i++) { const [tx, col] = textos[i % 4], sx = i % 2 ? 1 : -1, l = neon(tx, col, 1400, 350, tx.length > 10 ? 'bold 110px Arial Black, Arial, sans-serif' : undefined); l.rotation.y = -sx * Math.PI / 2; g.add(l); letreros.push(l); }

  let base = -1e9;
  function recolocar(s) {
    // pan y capas: tramos de 600 m desde un poco atrás hasta muy adelante
    const k0 = Math.floor((s - 700) / L);
    if (k0 !== base) { base = k0; segs.forEach((sg, k) => { sg.position.z = (k0 + k) * L; }); }
    let cambio = false;
    for (let i = 0; i < NS; i++) {
      if (semZ[i] < -1e8) { ponerSem(i, s - 150 + Math.random() * (VENT + 150)); cambio = true; }
      else if (semZ[i] < s - 150) { ponerSem(i, semZ[i] + VENT + 150); cambio = true; }
    }
    if (cambio) sem.instanceMatrix.needsUpdate = true;
    props.forEach((p, i) => { if (p.userData.z === undefined) ponerProp(p, s - 400 + i * ESP, i); else if (p.userData.z < s - 700) ponerProp(p, p.userData.z + NP * ESP, i); });
    lamps.forEach((lp, i) => { const z = Math.round(s / 900) * 900 + (i - 2) * 900; lp.position.set((i % 2 ? 1 : -1) * 260 + xCam(z), 520, z); });
    letreros.forEach((l, i) => { const sx = i % 2 ? 1 : -1, z = Math.round(s / 1600) * 1600 + (Math.floor(i / 2) - 1) * 1600 + (sx > 0 ? 800 : 0); l.position.set(sx * (XP - 8), PISO + 1900, z); });
    // mantel y paredes se mueven en saltos del tamaño de su dibujo: así parecen fijos
    mantel.position.z = Math.round(s / 240) * 240; paredes.forEach(p => { p.position.z = Math.round(s / PER_PARED) * PER_PARED; }); techo.position.z = s;
  }
  return {
    grupo: g, recta: true, rebote: 1.8, noche: .05, fondo: new THREE.Color('#f1dcc0'), niebla: .00018,
    sol: { color: new THREE.Color('#fff0d8'), int: 2.4, dir: new THREE.Vector3(.18, 1, .12).normalize() },
    hemi: { arriba: new THREE.Color('#fff1d8'), abajo: new THREE.Color('#8a4a28'), int: 1.15 },
    bloom: { fuerza: .2, umbral: .88 }, expo: .95,
    entorno: escenaEntorno((c, w, h) => { const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#fff8e8'); gr.addColorStop(.45, '#f3dcbc'); gr.addColorStop(.55, '#2fb3b0'); gr.addColorStop(1, '#d8262e'); c.fillStyle = gr; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; for (let x = 20; x < w; x += 70) c.fillRect(x, 60, 40, 40); }),
    xCam, suelo(x, z) { const ax = Math.abs(x); return ax < RB ? panTop(x) : ax < 70 ? -1 : MESA; },
    lejos(s, lado) { const z = s + 30 + Math.random() * 20, x = xCam(z) + lado * (12 + Math.random() * 10); return new THREE.Vector3(x, panTop(x) + 4 + Math.random() * 5, z); },
    update(dt, t, au, s) {
      recolocar(s);
      matQueso.emissiveIntensity = .1 + au.treble * .25;
      const k = 1.3 + au.pulse * .7; letreros.forEach((l, i) => l.material.color.setScalar(i % 4 === Math.floor(t * .5) % 4 ? k * 1.2 : k));
      matFoco.color.setRGB(2 + au.pulse * .5, 1.8 + au.pulse * .4, 1.3);
    }
  };
}

/* ======================= Ruleta gigante en un casino ======================= */
const ORDEN_RULETA = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
const ROJOS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
function crearRuleta(Q) {
  const g = new THREE.Group(), sombras = !!Q.sombras, d = new THREE.Object3D();
  const matOro = new THREE.MeshStandardMaterial({ color: '#f2c14e', metalness: 1, roughness: .22 });
  const texMadera = lienzo(512, 64, (c, w, h) => { c.fillStyle = '#5a2a12'; c.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 2) { c.fillStyle = `rgba(${30 + Math.random() * 40},${10 + Math.random() * 15},0,.35)`; c.fillRect(0, y, w, 1 + Math.random() * 2); } }, [8, 1]);
  const matMadera = new THREE.MeshStandardMaterial({ map: texMadera, roughness: .35, metalness: .1, side: THREE.DoubleSide });
  // pista de la bola: por aquí camina el personaje
  const pista = r => 1.35 + (r - 16) * .25;
  const perfil = [[22.6, -3], [22.9, 1], [22.6, 3.2], [21.8, 3.6], [21, 3.3], [20.2, pista(20.2)], [18, pista(18)], [16, pista(16)], [15.6, .9], [15.6, .2]];
  const tazon = new THREE.Mesh(new THREE.LatheGeometry(perfil.map(p => new THREE.Vector2(p[0], p[1])).reverse(), 128), matMadera); tazon.receiveShadow = sombras; tazon.castShadow = sombras; g.add(tazon);
  const pistaMat = new THREE.MeshStandardMaterial({ color: '#2a1408', roughness: .25, metalness: .2 });
  const pistaG = new THREE.RingGeometry(16, 20.2, 128, 2); pistaG.rotateX(-Math.PI / 2); const pp = pistaG.attributes.position;
  for (let i = 0; i < pp.count; i++) pp.setY(i, pista(Math.hypot(pp.getX(i), pp.getZ(i))) + .01);
  pistaG.computeVertexNormals(); const pistaM = new THREE.Mesh(pistaG, pistaMat); pistaM.receiveShadow = sombras; g.add(pistaM);
  // desviadores (rombos dorados) en el borde interior de la pista
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, m = new THREE.Mesh(new THREE.OctahedronGeometry(.7), matOro); m.position.set(Math.cos(a) * 16.4, pista(16.4) + .35, Math.sin(a) * 16.4); m.scale.set(.7, .45, 1.6); m.rotation.y = -a; g.add(m); }
  // rotor que gira: casillas con números, separadores, cono y torreta
  const rotor = new THREE.Group(); g.add(rotor);
  const texNum = lienzo(1024, 1024, (c, w, h) => {
    const cx = w / 2, cy = h / 2, R1 = 512, R0 = 512 * 11 / 15.5, n = 37;
    c.fillStyle = '#3a1a0a'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < n; i++) {
      const a0 = i / n * Math.PI * 2, a1 = (i + 1) / n * Math.PI * 2, num = ORDEN_RULETA[i];
      c.fillStyle = num === 0 ? '#0c9a3c' : ROJOS.has(num) ? '#c8141e' : '#141414';
      c.beginPath(); c.arc(cx, cy, R1, a0, a1); c.arc(cx, cy, R0, a1, a0, true); c.fill();
      c.save(); c.translate(cx, cy); c.rotate((a0 + a1) / 2); c.translate((R1 + R0) / 2, 0); c.rotate(Math.PI / 2);
      c.fillStyle = '#fff'; c.font = 'bold 66px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(num), 0, 0); c.restore();
    }
    c.strokeStyle = '#f2c14e'; c.lineWidth = 5; for (const rr of [R0 + 3, R1 - 3]) { c.beginPath(); c.arc(cx, cy, rr, 0, 7); c.stroke(); }
  });
  const casG = new THREE.RingGeometry(11, 15.5, 148, 1); casG.rotateX(-Math.PI / 2);
  const cas = new THREE.Mesh(casG, new THREE.MeshStandardMaterial({ map: texNum, roughness: .3, metalness: .1 })); cas.position.y = .6; cas.receiveShadow = sombras; rotor.add(cas);
  for (let i = 0; i < 37; i++) { const a = i / 37 * Math.PI * 2; const m = new THREE.Mesh(caja(4.3, .1, .14), matOro); m.position.set(Math.cos(a) * 13.25, .66, -Math.sin(a) * 13.25); m.rotation.y = a; rotor.add(m); }
  const cono = new THREE.Mesh(new THREE.LatheGeometry([[11, .6], [8, 1.2], [4, 2.1], [2.2, 2.4], [.01, 2.4]].map(p => new THREE.Vector2(p[0], p[1])).reverse(), 64), matMadera); cono.castShadow = sombras; rotor.add(cono);
  const tor = new THREE.Group(); rotor.add(tor);
  [[cil(2, 2.3, 1.2, 24), 0, 3], [cil(.45, .6, 4.5, 12), 0, 5.4], [new THREE.SphereGeometry(.9, 16, 10), 0, 8]].forEach(([geo, x, y]) => { const m = new THREE.Mesh(geo, matOro); m.position.set(x, y, 0); m.castShadow = sombras; tor.add(m); });
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, b = new THREE.Mesh(cil(.25, .25, 7, 8), matOro); b.rotation.z = Math.PI / 2; b.rotation.y = a; b.position.set(Math.cos(a) * 3.5, 6.6, -Math.sin(a) * 3.5); tor.add(b); const s = new THREE.Mesh(new THREE.SphereGeometry(.55, 12, 8), matOro); s.position.set(Math.cos(a) * 7, 6.6, -Math.sin(a) * 7); tor.add(s); }
  // la bola
  const bola = new THREE.Mesh(new THREE.SphereGeometry(.85, 24, 16), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .12 })); bola.castShadow = sombras; g.add(bola);
  let bolaA = 0, bolaV = 2.2, bolaR = 14, bolaY = 0;

  /* --- el casino (escala ×55: la mesa mide 44 m de alto) --- */
  const J = juntador(), PISO = -47;
  const texFieltro = lienzo(1024, 512, (c, w, h) => {
    c.fillStyle = '#0d6a36'; c.fillRect(0, 0, w, h); c.strokeStyle = '#f4f0d0'; c.lineWidth = 4;
    const x0 = 420, y0 = 90, cw = 46, ch = 100;
    for (let col = 0; col < 12; col++) for (let row = 0; row < 3; row++) {
      const n = col * 3 + (3 - row), x = x0 + col * cw, y = y0 + row * ch;
      c.strokeRect(x, y, cw, ch); c.fillStyle = ROJOS.has(n) ? '#c8141e' : '#151515'; c.beginPath(); c.ellipse(x + cw / 2, y + ch / 2, 16, 22, 0, 0, 7); c.fill();
      c.fillStyle = '#fff'; c.font = 'bold 20px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(n, x + cw / 2, y + ch / 2);
    }
    c.fillStyle = '#0c9a3c'; c.strokeRect(x0 - 50, y0, 50, ch * 3); c.fillStyle = '#fff'; c.font = 'bold 28px Arial'; c.fillText('0', x0 - 25, y0 + ch * 1.5);
    ['1ª 12', '2ª 12', '3ª 12'].forEach((s, i) => { c.strokeRect(x0 + i * cw * 4, y0 + ch * 3, cw * 4, 54); c.fillStyle = '#f4f0d0'; c.font = 'bold 24px Arial'; c.fillText(s, x0 + i * cw * 4 + cw * 2, y0 + ch * 3 + 28); });
    ['1-18', 'PAR', 'ROJO', 'NEGRO', 'IMPAR', '19-36'].forEach((s, i) => { c.strokeRect(x0 + i * cw * 2, y0 + ch * 3 + 54, cw * 2, 54); c.fillStyle = s === 'ROJO' ? '#ff5050' : '#f4f0d0'; c.font = 'bold 18px Arial'; c.fillText(s, x0 + i * cw * 2 + cw, y0 + ch * 3 + 82); });
  });
  const mesa = new THREE.Mesh(caja(320, 4, 160), new THREE.MeshStandardMaterial({ map: texFieltro, roughness: .9 })); mesa.position.set(110, -5, 0); mesa.receiveShadow = sombras; g.add(mesa);
  const matMaderaOsc = new THREE.MeshStandardMaterial({ color: '#3a1a0c', roughness: .4 });
  J.add(caja(330, 6, 8), matMaderaOsc, 110, -3, 84); J.add(caja(330, 6, 8), matMaderaOsc, 110, -3, -84); J.add(caja(8, 6, 176), matMaderaOsc, -54, -3, 0); J.add(caja(8, 6, 176), matMaderaOsc, 274, -3, 0);
  J.add(caja(300, 38, 140), matMaderaOsc, 110, PISO + 19, 0);
  // fichas apiladas en la mesa
  const fichas = new THREE.InstancedMesh(cil(1.15, 1.15, .2, 20), new THREE.MeshStandardMaterial({ roughness: .4, metalness: .1 }), 170); let nf = 0;
  const colF = ['#d8202a', '#1e5ad8', '#1a1a1a', '#f4f4f4', '#18a048', '#8a2ad8'].map(c => new THREE.Color(c));
  for (const [x, z] of [[34, -18], [36, -14], [31, -24], [38, 20], [42, 16], [30, 28], [62, -40], [66, -36], [120, 30], [150, -20], [180, 40], [200, -30]]) {
    const n = 6 + Math.floor(Math.random() * 12), c = colF[Math.floor(Math.random() * colF.length)];
    for (let k = 0; k < n && nf < 170; k++) { d.position.set(x + (Math.random() - .5) * .1, -2.9 + k * .21, z + (Math.random() - .5) * .1); d.rotation.set(0, Math.random() * 3, 0); d.scale.setScalar(1); d.updateMatrix(); fichas.setMatrixAt(nf, d.matrix); fichas.setColorAt(nf++, c); }
  }
  fichas.count = nf; fichas.castShadow = sombras; g.add(fichas);
  // cuarto
  const texAlfombra = lienzo(128, 128, (c, w, h) => { c.fillStyle = '#6a0c1c'; c.fillRect(0, 0, w, h); c.strokeStyle = '#d8a23a'; c.lineWidth = 3; c.beginPath(); c.moveTo(64, 8); c.lineTo(120, 64); c.lineTo(64, 120); c.lineTo(8, 64); c.closePath(); c.stroke(); c.fillStyle = '#1a2a6a'; c.beginPath(); c.arc(64, 64, 14, 0, 7); c.fill(); c.fillStyle = '#d8a23a'; c.fillRect(0, 0, 10, 10); c.fillRect(118, 118, 10, 10); c.fillRect(118, 0, 10, 10); c.fillRect(0, 118, 10, 10); }, [40, 30]);
  const piso = new THREE.Mesh(new THREE.PlaneGeometry(2400, 1800), new THREE.MeshStandardMaterial({ map: texAlfombra, roughness: .95 })); piso.rotation.x = -Math.PI / 2; piso.position.y = PISO; g.add(piso);
  const texPared = lienzo(512, 256, (c, w, h) => { const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#2a0a3a'); gr.addColorStop(1, '#4a1030'); c.fillStyle = gr; c.fillRect(0, 0, w, h); c.strokeStyle = '#d8a23a'; c.lineWidth = 4; for (let x = 0; x < w; x += 64) { c.strokeRect(x + 10, 40, 44, 150); } c.fillStyle = '#d8a23a'; c.fillRect(0, 210, w, 6); }, [6, 1]);
  const matPared = new THREE.MeshStandardMaterial({ map: texPared, emissiveMap: texPared, emissive: '#ffffff', emissiveIntensity: .5, roughness: .7, side: THREE.DoubleSide });
  const ALTO = 300, AN = 2400, FO = 1800;
  for (const [w, x, z, ry] of [[AN, 0, -FO / 2, 0], [AN, 0, FO / 2, Math.PI], [FO, -AN / 2, 0, Math.PI / 2], [FO, AN / 2, 0, -Math.PI / 2]]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, ALTO), matPared); p.position.set(x, PISO + ALTO / 2, z); p.rotation.y = ry; g.add(p); }
  const techo = new THREE.Mesh(new THREE.PlaneGeometry(AN, FO), new THREE.MeshStandardMaterial({ color: '#1a0818', roughness: .8 })); techo.rotation.x = Math.PI / 2; techo.position.y = PISO + ALTO; g.add(techo);
  // columnas doradas
  for (let x = -1000; x <= 1000; x += 400) for (const z of [-700, 700]) J.add(cil(16, 18, ALTO, 16), matOro, x, PISO + ALTO / 2, z);
  // mesas de póker con sillas
  const matVerde = new THREE.MeshStandardMaterial({ color: '#0d6a36', roughness: .9 }), matSilla = new THREE.MeshStandardMaterial({ color: '#8a0c1e', roughness: .5 });
  for (const [x, z] of [[-600, -350], [-600, 350], [600, 420], [-250, 520], [350, -470]]) {
    const top = cil(70, 70, 5, 32); top.scale(1.6, 1, 1); J.add(top, matVerde, x, PISO + 42, z); J.add(cil(12, 12, 40, 12), matMaderaOsc, x, PISO + 20, z);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; J.add(caja(26, 26, 26), matSilla, x + Math.cos(a) * 140, PISO + 13 + 13, z + Math.sin(a) * 80); J.add(caja(26, 40, 6), matSilla, x + Math.cos(a) * 156, PISO + 46, z + Math.sin(a) * 90, -a + Math.PI / 2); }
  }
  J.mallas(sombras).forEach(m => g.add(m));
  // tragamonedas en filas, con pantallas que parpadean
  const posT = [];
  for (let x = -1080; x <= 1080; x += 52) posT.push([x, -FO / 2 + 30, 0]);
  for (let z = -780; z <= 780; z += 52) posT.push([-AN / 2 + 30, z, Math.PI / 2]);
  for (let z = -780; z <= 780; z += 52) posT.push([AN / 2 - 30, z, -Math.PI / 2]);
  const cuerpoT = new THREE.InstancedMesh(caja(40, 100, 36), new THREE.MeshStandardMaterial({ roughness: .35, metalness: .4 }), posT.length);
  const pantT = new THREE.InstancedMesh(new THREE.PlaneGeometry(30, 26), new THREE.MeshBasicMaterial({ toneMapped: false, fog: false }), posT.length);
  const topeT = new THREE.InstancedMesh(caja(40, 18, 36), new THREE.MeshBasicMaterial({ toneMapped: false, fog: false }), posT.length);
  const colT = ['#c8141e', '#6a1ab8', '#1a4ac8', '#d87a1a'].map(c => new THREE.Color(c)), base = [];
  posT.forEach(([x, z, ry], i) => {
    d.rotation.set(0, ry, 0); d.scale.set(1, 1, 1);
    d.position.set(x, PISO + 50, z); d.updateMatrix(); cuerpoT.setMatrixAt(i, d.matrix); cuerpoT.setColorAt(i, colT[i % 4]);
    const f = new THREE.Vector3(0, 0, 18.2).applyEuler(d.rotation); d.position.set(x + f.x, PISO + 66, z + f.z); d.updateMatrix(); pantT.setMatrixAt(i, d.matrix);
    d.position.set(x, PISO + 109, z); d.updateMatrix(); topeT.setMatrixAt(i, d.matrix);
    base.push(new THREE.Color().setHSL(Math.random(), 1, .6)); pantT.setColorAt(i, base[i]); topeT.setColorAt(i, base[i]);
  });
  g.add(cuerpoT, pantT, topeT);
  // candelabros: aros dorados con focos
  const focos = new THREE.InstancedMesh(new THREE.SphereGeometry(4, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2, 1.3), toneMapped: false, fog: false }), 6 * 24);
  let nfo = 0; const aros = [];
  for (const [x, z] of [[0, 0], [-600, -300], [-600, 300], [600, -300], [600, 300], [110, 420]]) {
    const aro = new THREE.Mesh(new THREE.TorusGeometry(50, 3, 8, 32), matOro); aro.rotation.x = Math.PI / 2; aro.position.set(x, PISO + 230, z); g.add(aro); aros.push(aro);
    for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; d.position.set(x + Math.cos(a) * 50, PISO + 226 - (i % 2) * 8, z + Math.sin(a) * 50); d.rotation.set(0, 0, 0); d.scale.setScalar(1); d.updateMatrix(); focos.setMatrixAt(nfo++, d.matrix); }
  }
  g.add(focos);
  // letreros de neón
  const l1 = neon('CASINO', '#ff2a4a', 600, 150); l1.position.set(0, PISO + 200, -FO / 2 + 6); g.add(l1);
  const l2 = neon('JACKPOT', '#ffd23a', 520, 130); l2.position.set(AN / 2 - 6, PISO + 200, 0); l2.rotation.y = -Math.PI / 2; g.add(l2);
  const l3 = neon('7 7 7', '#3af0ff', 420, 105); l3.position.set(-AN / 2 + 6, PISO + 200, 0); l3.rotation.y = Math.PI / 2; g.add(l3);
  const l4 = neon('BUENA SUERTE', '#ff4fd8', 640, 160, 'bold 120px Arial Black, Arial, sans-serif'); l4.position.set(0, PISO + 200, FO / 2 - 6); l4.rotation.y = Math.PI; g.add(l4);

  const R = a => 13.3 + Math.sin(a * 3) * .5, tmpC = new THREE.Color();
  let parp = 0;
  return {
    grupo: g, rebote: 1.15, noche: .85, fondo: new THREE.Color('#14060f'), niebla: .0008,
    sol: { color: new THREE.Color('#ffe8c4'), int: 3.6, dir: new THREE.Vector3(-.2, 1, .25).normalize() },
    hemi: { arriba: new THREE.Color('#d0a8ff'), abajo: new THREE.Color('#5a1a24'), int: 1.35 },
    bloom: { fuerza: .42, umbral: .74 }, expo: 1,
    entorno: escenaEntorno((c, w, h) => { c.fillStyle = '#1a0818'; c.fillRect(0, 0, w, h); const cols = ['#ff2a4a', '#ffd23a', '#3af0ff', '#ff4fd8']; for (let i = 0; i < 40; i++) { c.fillStyle = cols[i % 4]; c.fillRect(Math.random() * w, 90 + Math.random() * 60, 10, 4); } c.fillStyle = '#ffe2b0'; for (let i = 0; i < 14; i++) { c.beginPath(); c.arc(Math.random() * w, 20 + Math.random() * 30, 6, 0, 7); c.fill(); } c.fillStyle = '#5a0c1a'; c.fillRect(0, 170, w, 86); }),
    R, superficie: r => (r > 11 && r < 15.5 ? .62 : pista(r)),
    suelo(x, z) { const r = Math.hypot(x, z); return r < 11 ? 2.5 : r < 15.6 ? .62 : r < 20.2 ? pista(r) : r < 23 ? 3.6 : Math.abs(x - 110) < 165 && Math.abs(z) < 85 ? -3 : PISO; },
    lejos(a, r) { return new THREE.Vector3(Math.cos(a) * 20, 8, Math.sin(a) * 20); },
    update(dt, t, au) {
      rotor.rotation.y += dt * (.22 + au.level * .35);
      // la bola corre al revés del rotor y de vez en cuando rebota entre casillas
      bolaV += (2.4 + au.level * 1.5 - bolaV) * dt * .5; bolaA -= dt * bolaV * .09;
      if (au.beat && au.bass > .6 && bolaY <= 0) bolaY = .01;
      if (bolaY > 0) { bolaY += dt * 1.6; if (bolaY >= 1) bolaY = 0; }
      const by = Math.sin(Math.min(1, bolaY) * Math.PI) * 2.2;
      bolaR = 18.6 + Math.sin(t * .7) * .8;
      bola.position.set(Math.cos(bolaA) * bolaR, pista(bolaR) + .85 + by, Math.sin(bolaA) * bolaR); bola.rotation.z -= dt * bolaV;
      // tragamonedas y neones con la música
      parp += dt; if (au.beat || parp > .5) { parp = 0; for (let i = 0; i < posT.length; i++) { if (Math.random() < .3) { tmpC.copy(base[i]).multiplyScalar(Math.random() < .5 ? 2 : .5); pantT.setColorAt(i, tmpC); topeT.setColorAt(i, tmpC); } } pantT.instanceColor.needsUpdate = topeT.instanceColor.needsUpdate = true; }
      const k = 1.2 + au.pulse * .9; [l1, l2, l3, l4].forEach((l, i) => l.material.color.setScalar(Math.sin(t * 3 + i * 1.7) > -.8 ? k : .3));
      focos.material.color.setRGB(2.2 + au.pulse, 1.8 + au.pulse * .8, 1.2);
    }
  };
}

const FABRICAS = { hamburguesa: crearHamburguesa, ruleta: crearRuleta };
export function crearArena(tipo, Q) { return FABRICAS[tipo] ? FABRICAS[tipo](Q) : null; }

export { lienzo, ruido, juntador, neon, cil, caja };
