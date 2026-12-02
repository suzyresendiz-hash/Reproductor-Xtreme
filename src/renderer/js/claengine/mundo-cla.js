/* =============================================================================
   ClaEngineMobile · construcción del mundo (estilo PS2)
   Todo se arma con figuras simples, juntas en pocos bloques, con la luz pintada
   en los colores de cada vértice (como en PlayStation 2). Casi nada necesita
   luces de verdad: la pista y el escenario usan MeshBasicMaterial + colores.
   Un solo atlas de 256×256 para todo (piso, ventanas, blanco liso).
============================================================================= */
import * as THREE from '../../vendor/three.module.min.js';
import { mergeGeometries } from '../../vendor/jsm/utils/BufferGeometryUtils.js';

/* ---------------- Atlas: 4 cuadros de 128 px ----------------
   (0,0) piso de rejilla · (1,0) ventanas encendidas · (0,1) blanco liso · (1,1) paneles metálicos */
export const ATLAS = { piso: [0, .5, .5, 1], ventanas: [.5, .5, 1, 1], blanco: [.02, .02, .48, .48], panel: [.5, 0, 1, .5] };
let atlasTex = null;
export function atlas() {
  if (atlasTex) return atlasTex;
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  // piso: rejilla con línea central (arriba a la izquierda en la imagen = v alto)
  x.fillStyle = '#9aa0aa'; x.fillRect(0, 0, 128, 128);
  x.fillStyle = '#7c828c'; for (let i = 0; i < 128; i += 16) { x.fillRect(i, 0, 2, 128); x.fillRect(0, i, 128, 2); }
  x.fillStyle = '#c8ccd4'; x.fillRect(62, 0, 4, 128);
  // ventanas
  x.fillStyle = '#20242e'; x.fillRect(128, 0, 128, 128);
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const on = Math.random() < .55; x.fillStyle = on ? ['#ffe9a8', '#bfe6ff', '#ffd08a'][(i + j) % 3] : '#2c3240'; x.fillRect(128 + i * 16 + 3, j * 16 + 3, 10, 10); }
  // blanco liso
  x.fillStyle = '#ffffff'; x.fillRect(0, 128, 128, 128);
  // paneles
  x.fillStyle = '#b8bcc4'; x.fillRect(128, 128, 128, 128); x.fillStyle = '#8e939c';
  for (let i = 0; i < 128; i += 32) { x.fillRect(128 + i, 128, 2, 128); x.fillRect(128, 128 + i, 128, 2); }
  atlasTex = new THREE.CanvasTexture(c); atlasTex.colorSpace = THREE.SRGBColorSpace;
  atlasTex.magFilter = THREE.LinearFilter; atlasTex.anisotropy = 1;
  return atlasTex;
}
export const matAtlas = () => new THREE.MeshBasicMaterial({ map: atlas(), vertexColors: true });
export const matColor = () => new THREE.MeshBasicMaterial({ vertexColors: true });

/* ---------------- Ayudas para armar geometría ---------------- */
// pinta toda una figura de un color (con un poco de sombra pintada según hacia dónde mira cada cara)
export function pintar(g, color, luzDir = new THREE.Vector3(.4, 1, .3).normalize(), amb = .55) {
  const n = g.attributes.normal, cnt = g.attributes.position.count, col = new Float32Array(cnt * 3), c = new THREE.Color(color), v = new THREE.Vector3();
  for (let i = 0; i < cnt; i++) {
    let k = 1;
    if (n) { v.fromBufferAttribute(n, i); k = amb + (1 - amb) * Math.max(0, v.dot(luzDir)); }
    col[i * 3] = c.r * k; col[i * 3 + 1] = c.g * k; col[i * 3 + 2] = c.b * k;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
// lleva las coordenadas de textura a un cuadro del atlas (repitiendo rx × ry veces "a mano")
export function enAtlas(g, cuadro, rx = 1, ry = 1) {
  const uv = g.attributes.uv; if (!uv) return g;
  const [u0, v0, u1, v1] = cuadro;
  for (let i = 0; i < uv.count; i++) { const u = (uv.getX(i) * rx) % 1, v = (uv.getY(i) * ry) % 1; uv.setXY(i, u0 + (u1 - u0) * Math.min(.999, u), v0 + (v1 - v0) * Math.min(.999, v)); }
  return g;
}
const limpia = g => { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) n.deleteAttribute(k); if (!n.attributes.uv) n.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2)); if (!n.attributes.color) pintar(n, '#ffffff'); return n; };
export function juntar(geos) { const g = mergeGeometries(geos.map(limpia), false); geos.forEach(x => x.dispose()); return g; }

/* ---------------- Cielo: una esfera con degradado pintado en sus vértices ---------------- */
export function crearCielo() {
  const g = new THREE.SphereGeometry(1200, 16, 10);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  m.renderOrder = -10; m.frustumCulled = false;
  m.userData.pintar = (arriba, horizonte, abajo) => {
    const p = g.attributes.position, col = new Float32Array(p.count * 3), a = new THREE.Color(arriba), h = new THREE.Color(horizonte), b = new THREE.Color(abajo), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) / 1200;
      if (y >= 0) c.copy(h).lerp(a, Math.pow(y, .6)); else c.copy(h).lerp(b, Math.min(1, -y * 2.5));
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  };
  return m;
}
export function crearEstrellas(n = 700) {
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const v = new THREE.Vector3().randomDirection(); if (v.y < -.2) v.y = -v.y; v.multiplyScalar(1100); pos.set([v.x, v.y, v.z], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, fog: false, depthWrite: false }));
  p.frustumCulled = false; p.renderOrder = -9; return p;
}

/* ---------------- La pista: piso, bordillos y costillas, en trozos de una sola pieza ----------------
   pista = { SEG, R, BANDA, marco(u) → {P, Nn, Bn, Tg} } ; estilo = colores del mundo */
export function crearTubo(pista, estilo, NCH = 24) {
  const { SEG, R, BANDA, L, marco } = pista;
  const grupo = new THREE.Group(); grupo.name = 'tubo-cla';
  const PISO = 8, ANCHO_B = .16;                 // divisiones del piso y ancho de bordillo (rad)
  const neon = new THREE.Color(estilo.neon), piso = new THREE.Color(estilo.piso).lerp(new THREE.Color('#ffffff'), .35), rojo = new THREE.Color('#e8202c'), blanco = new THREE.Color('#f2f2f2');
  const metal = new THREE.Color(estilo.metal || '#7a808a');
  const pos = [], col = [], uv = [], ini = [];
  const dir = (a, f, out) => out.set(0, 0, 0).addScaledVector(f.Nn, Math.cos(a)).addScaledVector(f.Bn, Math.sin(a));
  const v = new THREE.Vector3(), d = new THREE.Vector3();
  // anillos de vértices a lo largo del circuito
  const filas = [];
  for (let i = 0; i <= SEG; i++) {
    const f = marco(i / SEG), fila = [];
    // piso: de -BANDA-bordillo a +BANDA+bordillo
    const angs = [];
    angs.push(-BANDA - ANCHO_B); for (let k = 0; k <= PISO; k++) angs.push(-BANDA + 2 * BANDA * k / PISO); angs.push(BANDA + ANCHO_B);
    for (const a of angs) { dir(a, f, d); v.copy(f.P).addScaledVector(d, R); fila.push([v.x, v.y, v.z, a]); }
    filas.push(fila);
  }
  const cada = Math.ceil(SEG / NCH);
  for (let ch = 0; ch < NCH; ch++) {
    const P = [], C = [], U = [];
    const tri = (a, b, c, ca, cb, cc, ua, ub, uc) => { P.push(...a, ...b, ...c); C.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b); U.push(...ua, ...ub, ...uc); };
    const i0 = ch * cada, i1 = Math.min(SEG, i0 + cada);
    for (let i = i0; i < i1; i++) {
      const A = filas[i], B = filas[i + 1];
      for (let k = 0; k < A.length - 1; k++) {
        const borde = k === 0 || k === A.length - 2;
        // luz pintada: el centro del piso más claro, las orillas más oscuras
        const luz = k2 => .62 + .38 * Math.cos(A[k2][3] * .9);
        let c1, c2;
        if (borde) { c1 = c2 = (Math.floor(i * L / SEG / 4) % 2 ? rojo : blanco); }
        else { c1 = piso.clone().multiplyScalar(luz(k)); c2 = piso.clone().multiplyScalar(luz(k + 1)); }
        const cu = borde ? ATLAS.blanco : ATLAS.piso, uu = (t, s) => [cu[0] + (cu[2] - cu[0]) * t, cu[1] + (cu[3] - cu[1]) * s];
        // la textura del piso se repite una vez por tramo (~5 m)
        const s0 = 0, S1 = .999, t0 = k / (A.length - 1), t1 = (k + 1) / (A.length - 1);
        const a0 = A[k].slice(0, 3), a1 = A[k + 1].slice(0, 3), b0 = B[k].slice(0, 3), b1 = B[k + 1].slice(0, 3);
        tri(a0, b0, a1, c1, c1, c2, uu(t0, s0), uu(t0, S1), uu(t1, s0));
        tri(a1, b0, b1, c2, c1, c2, uu(t1, s0), uu(t0, S1), uu(t1, S1));
      }
    }
    // costillas (anillos) cada ~22 m: tiras planas por dentro del tubo, sin cerrar sobre el piso
    const paso = 22, desdeS = i0 / SEG * L, hastaS = i1 / SEG * L;
    for (let s = Math.ceil(desdeS / paso) * paso; s < hastaS; s += paso) {
      const f = marco(s / L), f2 = marco((s + .6) / L), n = 14, inicio = BANDA + ANCHO_B, fin = Math.PI * 2 - BANDA - ANCHO_B;
      const esNeon = Math.round(s / paso) % 2 === 0, cc = esNeon ? neon : metal;
      for (let k = 0; k < n; k++) {
        const a = inicio + (fin - inicio) * k / n, b = inicio + (fin - inicio) * (k + 1) / n;
        const p = (ang, fr) => { dir(ang, fr, d); const q = fr.P.clone().addScaledVector(d, R - .05); return [q.x, q.y, q.z]; };
        const w = ATLAS.blanco, uw = [w[0] + .1, w[1] + .1];
        tri(p(a, f), p(a, f2), p(b, f), cc, cc, cc, uw, uw, uw);
        tri(p(b, f), p(a, f2), p(b, f2), cc, cc, cc, uw, uw, uw);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: atlas(), vertexColors: true, side: THREE.DoubleSide }));
    m.name = 'tramo'; m.matrixAutoUpdate = false;
    grupo.add(m);
  }
  return grupo;
}

/* ---------------- Escenario por tipo de mundo ----------------
   Todo lo de un sector del circuito va junto en una sola figura (1 dibujo por sector). */
const rnd = (r, a, b) => a + r() * (b - a);
function azar(sem) { return () => { sem = (sem * 1664525 + 1013904223) >>> 0; return sem / 4294967296; }; }

export function crearEscenario(tipo, M, ctx) {
  const { lejos, bbox, sueloY } = ctx;          // lejos(x,z,min) = ¿está lejos de la pista?; bbox del circuito
  const r = azar(Math.floor(bbox.min.x * 13 + bbox.max.z * 7 + tipo.length * 977) >>> 0);
  const grupo = new THREE.Group(); grupo.name = 'escenario-' + tipo;
  const cx = (bbox.min.x + bbox.max.x) / 2, cz = (bbox.min.z + bbox.max.z) / 2, rad = Math.max(bbox.max.x - bbox.min.x, bbox.max.z - bbox.min.z) / 2 + 380;
  const SECT = 8, sectores = Array.from({ length: SECT }, () => []);
  const sectorDe = (x, z) => Math.floor(((Math.atan2(z - cz, x - cx) / (Math.PI * 2)) + 1) % 1 * SECT) % SECT;
  const poner = (g, x, z) => sectores[sectorDe(x, z)].push(g);
  const luz = new THREE.Vector3(.5, 1, .35).normalize();

  // suelo (menos en el espacio)
  if (tipo !== 'espacio') {
    const tam = rad * 2.6, sg = new THREE.PlaneGeometry(tam, tam, 24, 24).rotateX(-Math.PI / 2);
    const p = sg.attributes.position, col = new Float32Array(p.count * 3), c1 = new THREE.Color(M.baseSuelo || '#555'), c2 = new THREE.Color(M.roca || M.baseSuelo || '#444'), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), dc = Math.hypot(x, z) / (tam / 2);
      const h = tipo === 'montana' || tipo === 'bosque' ? Math.sin(x * .004) * Math.cos(z * .005) * 40 + dc * dc * 220 : dc * dc * 60;
      p.setY(i, h); c.copy(c1).lerp(c2, Math.min(1, .3 + (Math.sin(x * .02) + Math.cos(z * .017)) * .2 + dc * .4)).multiplyScalar(.8 + r() * .2);
      col.set([c.r, c.g, c.b], i * 3);
    }
    sg.setAttribute('color', new THREE.BufferAttribute(col, 3)); sg.computeVertexNormals();
    const suelo = new THREE.Mesh(sg, matColor()); suelo.position.set(cx, sueloY, cz); suelo.name = 'suelo'; suelo.matrixAutoUpdate = false; suelo.updateMatrix();
    if (tipo === 'marino') suelo.material.color = new THREE.Color('#9ab8c8');
    grupo.add(suelo);
  }

  const N = Math.round((ctx.densidad || .3) * 400);
  const lugar = (min, max) => { for (let k = 0; k < 30; k++) { const a = r() * Math.PI * 2, d = rad * Math.sqrt(rnd(r, min, max)); const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; if (lejos(x, z, 26)) return [x, z]; } return null; };

  if (['ciudad', 'nocturna', 'futurista', 'aeronoche', 'evil', 'aero'].includes(tipo)) {
    const noche = !!M.noche;
    for (let i = 0; i < N * 1.6; i++) {
      const p = lugar(.02, 1); if (!p) continue;
      const w = rnd(r, 14, 34), d = rnd(r, 14, 34), h = rnd(r, 30, 160) * (tipo === 'futurista' ? 1.3 : 1);
      const g = new THREE.BoxGeometry(w, h, d); g.deleteAttribute('normal'); g.computeVertexNormals();
      enAtlas(g, ATLAS.ventanas, Math.max(1, Math.round(w / 12)), Math.max(1, Math.round(h / 12)));
      const base = new THREE.Color(noche ? '#5a6078' : ['#c8d0dc', '#a8b4c4', '#d8d4cc'][i % 3]);
      pintar(g, base, luz, noche ? .9 : .5);
      g.translate(p[0], sueloY + h / 2, p[1]); poner(g, p[0], p[1]);
    }
  } else if (tipo === 'fabrica') {
    for (let i = 0; i < N * .8; i++) {
      const p = lugar(.02, 1); if (!p) continue;
      const w = rnd(r, 20, 50), d = rnd(r, 20, 40), h = rnd(r, 14, 40);
      const g = new THREE.BoxGeometry(w, h, d); enAtlas(g, ATLAS.panel, 2, 1); pintar(g, ['#8a6a52', '#6a5a50', '#9a7a5a'][i % 3], luz, .45);
      g.translate(p[0], sueloY + h / 2, p[1]); poner(g, p[0], p[1]);
      if (r() < .4) { const ch = new THREE.CylinderGeometry(2.2, 3, h * 2.2, 6); enAtlas(ch, ATLAS.blanco); pintar(ch, '#4a3a34', luz, .5); ch.translate(p[0] + w * .3, sueloY + h * 1.1, p[1]); poner(ch, p[0], p[1]); }
    }
  } else if (tipo === 'bosque' || tipo === 'montana') {
    for (let i = 0; i < N * 1.6; i++) {
      const p = lugar(.02, 1); if (!p) continue;
      const h = rnd(r, 18, 50);
      const copa = new THREE.ConeGeometry(h * .28, h * .8, 5); copa.translate(0, h * .6, 0); enAtlas(copa, ATLAS.blanco);
      pintar(copa, tipo === 'montana' ? '#3a5a44' : ['#2e6a30', '#3a7a2a', '#285a34'][i % 3], luz, .5);
      const tronco = new THREE.CylinderGeometry(h * .04, h * .05, h * .25, 4); tronco.translate(0, h * .12, 0); enAtlas(tronco, ATLAS.blanco); pintar(tronco, '#5a3a24', luz, .5);
      for (const g of [copa, tronco]) { g.translate(p[0], sueloY + 2, p[1]); poner(g, p[0], p[1]); }
    }
  } else if (tipo === 'marino') {
    for (let i = 0; i < N; i++) {
      const p = lugar(.0, 1); if (!p) continue;
      const s = rnd(r, 6, 26), g = new THREE.IcosahedronGeometry(s, 0); g.scale(1, rnd(r, .5, 1.4), 1); enAtlas(g, ATLAS.blanco);
      pintar(g, ['#3a5a6a', '#4a6a5a', '#6a5a7a', '#e8708a'][i % 4], luz, .5); g.translate(p[0], sueloY + s * .4, p[1]); poner(g, p[0], p[1]);
    }
  } else if (tipo === 'espacio') {
    for (let i = 0; i < N * .7; i++) {
      const p = lugar(.0, 1.2); if (!p) continue;
      const s = rnd(r, 3, 18), g = new THREE.IcosahedronGeometry(s, 0); enAtlas(g, ATLAS.blanco); pintar(g, ['#5a5a66', '#6a6058', '#48505e'][i % 3], luz, .35);
      g.translate(p[0], rnd(r, bbox.min.y - 120, bbox.max.y + 120), p[1]); poner(g, p[0], p[1]);
    }
    // planetas lejanos
    [['#c86a3a', 260, [1, .4, -.6]], ['#3a7ac8', 140, [-.8, .25, .5]]].forEach(([c, s, d]) => {
      const g = new THREE.SphereGeometry(s, 16, 10); enAtlas(g, ATLAS.blanco); pintar(g, c, new THREE.Vector3(.6, .3, .7).normalize(), .15);
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: atlas(), vertexColors: true, fog: false }));
      m.position.set(d[0], d[1], d[2]).normalize().multiplyScalar(950); m.userData.sigueCamara = true; m.name = 'planeta'; grupo.add(m);
    });
  }

  sectores.forEach((geos, i) => {
    if (!geos.length) return;
    const g = juntar(geos); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: atlas(), vertexColors: true }));
    m.name = 'sector-' + i; m.matrixAutoUpdate = false; grupo.add(m);
  });
  return grupo;
}

/* pilares bajo el tubo (todos en una figura) */
export function crearPilares(pista, sueloY, color = '#5a606a') {
  const { L, marco, R } = pista, geos = [], luz = new THREE.Vector3(.5, 1, .35).normalize();
  for (let s = 0; s < L; s += 96) {
    const f = marco(s / L), top = f.P.y - R - .5, alto = top - sueloY; if (alto < 4) continue;
    const g = new THREE.BoxGeometry(2.4, alto, 2.4); enAtlas(g, ATLAS.panel); pintar(g, color, luz, .45);
    g.translate(f.P.x, sueloY + alto / 2, f.P.z); geos.push(g);
  }
  if (!geos.length) return null;
  const m = new THREE.Mesh(juntar(geos), new THREE.MeshBasicMaterial({ map: atlas(), vertexColors: true }));
  m.name = 'pilares'; m.matrixAutoUpdate = false; m.geometry.computeBoundingSphere();
  return m;
}
