/* Reproductor Xtreme · Cocina al aire libre — escenario "Pancho del tamaño de un insecto"
   (Código hecho por Claude · Idea por DRPIELZ)
   Todo alrededor es gigante: pasto de 20 m, tréboles, margaritas, un hongo, gotas de rocío y piedritas
   que parecen rocas. Hormigas negras hacen fila para recibir las hamburguesas que arma Pancho, se
   sientan en mesitas a comérselas a mordidas y se van cuando terminan; llegan otras a formarse. */
import * as THREE from '../vendor/three.module.min.js';
import { mergeGeometries } from '../vendor/jsm/utils/BufferGeometryUtils.js';
import { lienzo, ruido, cil, caja } from './paseo-arenas.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const suave = t => t * t * (3 - 2 * t);
const en = (m, p) => { m.position.copy(p); return m; };
const ESC = .7;   // tamaño de las hormigas (y sus mesitas) respecto a Pancho
// cilindro entre dos puntos (para patas y antenas)
function palo(a, b, r1, r2 = r1, n = 6) {
  const d = V().subVectors(b, a), g = cil(r2, r1, d.length(), n);
  g.translate(0, d.length() / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize())); g.translate(a.x, a.y, a.z);
  return g;
}
const esfera = (r, x, y, z, sx = 1, sy = 1, sz = 1, n = 14) => new THREE.SphereGeometry(r, n, Math.max(6, n * .7 | 0)).scale(sx, sy, sz).translate(x, y, z);

/* ---------------- hormiga ---------------- */
const MAT_H = { cuerpo: new THREE.MeshStandardMaterial({ color: '#141210', roughness: .28, metalness: .15 }), ojo: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .3 }) };
let GEO_H = null;
function geosHormiga() {
  if (GEO_H) return GEO_H;
  const cuerpo = mergeGeometries([
    esfera(.17, 0, .02, -.3, 1, .85, 1.35), esfera(.05, 0, 0, -.13), esfera(.1, 0, 0, 0, 1, .9, 1.5), esfera(.045, 0, .02, .12),
    esfera(.12, 0, .05, .24, 1.05, .95, 1), esfera(.024, .072, .1, .338, 1, 1, .6, 8), esfera(.024, -.072, .1, .338, 1, 1, .6, 8),
    palo(V(.03, -.01, .33), V(.012, -.03, .39), .016, .006), palo(V(-.03, -.01, .33), V(-.012, -.03, .39), .016, .006)
  ]);
  const ojos = mergeGeometries([esfera(.042, .068, .095, .31, 1, 1, .8, 10), esfera(.042, -.068, .095, .31, 1, 1, .8, 10)]);
  const pata = s => mergeGeometries([palo(V(0, 0, 0), V(s * .15, .09, 0), .016, .013), palo(V(s * .15, .09, 0), V(s * .27, -.19, 0), .013, .007)]);
  const antena = mergeGeometries([palo(V(0, 0, 0), V(0, .13, .05), .008), palo(V(0, .13, .05), V(0, .16, .15), .008, .005), esfera(.013, 0, .16, .15, 1, 1, 1, 6)]);
  GEO_H = { cuerpo, ojos, pata: { 1: pata(1), [-1]: pata(-1) }, antena };
  return GEO_H;
}
function crearHormiga(sombras) {
  const G = geosHormiga(), raiz = new THREE.Group(), c = new THREE.Group(); c.position.y = .2; raiz.add(c);
  const b = new THREE.Mesh(G.cuerpo, MAT_H.cuerpo); b.castShadow = sombras; c.add(b); c.add(new THREE.Mesh(G.ojos, MAT_H.ojo));
  const patas = [];
  for (const s of [1, -1]) for (let k = 0; k < 3; k++) {
    const p = new THREE.Group(); p.position.set(s * .06, -.03, .06 - k * .06); p.userData = { s, k, base: s * (k === 0 ? -.6 : k === 2 ? .6 : 0), grupo: (k + (s > 0 ? 0 : 1)) % 2 };
    p.add(new THREE.Mesh(G.pata[s], MAT_H.cuerpo)); c.add(p); patas.push(p);
  }
  const antenas = [1, -1].map(s => { const a = new THREE.Group(); a.position.set(s * .04, .14, .28); a.rotation.z = -s * .35; a.add(new THREE.Mesh(G.antena, MAT_H.cuerpo)); c.add(a); return a; });
  raiz.userData = { c, patas, antenas, fase: Math.random() * 6, sent: 0 };
  return raiz;
}
// pose: caminando/parada (horizontal) o sentada comiendo (erguida, con la hamburguesa en las patas de enfrente)
function poseHormiga(h, dt, t, vel, sentada, bancoY, latido, mordida) {
  const u = h.userData; u.sent += ((sentada ? 1 : 0) - u.sent) * Math.min(1, dt * 6); const st = u.sent;
  u.fase += dt * (vel * 14 + 1.5);
  u.c.rotation.x = -1.2 * st + Math.sin(u.fase * 2) * .03 * vel - mordida * .12 * st;
  u.c.position.y = .2 + (bancoY + .38 - .2) * st + Math.abs(Math.sin(u.fase)) * .02 * vel + latido * .03 * (1 - st);
  for (const p of u.patas) {
    const d = p.userData, ph = u.fase + d.grupo * Math.PI, sw = Math.sin(ph) * .4 * Math.min(1, vel * 2), lev = Math.max(0, Math.cos(ph)) * .35 * Math.min(1, vel * 2);
    let yaw = d.base + sw, rz = d.s * lev;
    if (st > .01) {                                       // sentada: patas de enfrente sostienen la hamburguesa, las de atrás cuelgan
      const fy = d.k === 0 ? -d.s * 1.15 : d.k === 1 ? -d.s * .3 : d.s * .9, fz = d.k === 0 ? d.s * (.75 + mordida * .3) : d.k === 1 ? d.s * .2 : -d.s * .6;
      yaw += (fy - yaw) * st; rz += (fz - rz) * st;
    }
    p.rotation.set(0, yaw, rz);
  }
  u.antenas.forEach((a, i) => { a.rotation.x = Math.sin(t * 3 + i + u.fase * .2) * .25 - latido * .3; a.rotation.y = Math.sin(t * 2.3 + i * 2) * .2; });
}

/* ---------------- mundo gigante ---------------- */
export function crearMundoHormiga(Q, dep) {
  const g = new THREE.Group(), sombras = !!Q.sombras, d = new THREE.Object3D(), uT = { value: 0 };
  // tierra con granitos
  const texTierra = lienzo(256, 256, (c, w, h) => { c.fillStyle = '#b8946a'; c.fillRect(0, 0, w, h); ruido(c, w, h, 2200, ['#a8845a', '#c8a87a', '#d8c098', '#9a7650', '#e0d0b0'], [1, 4]); }, [40, 40]);
  const suelo = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), new THREE.MeshStandardMaterial({ map: texTierra, roughness: .95 })); suelo.rotation.x = -Math.PI / 2; suelo.receiveShadow = sombras; g.add(suelo);
  // pasto gigante (navajas de 4 a 24 m) que se mece con el viento
  const hoja = new THREE.PlaneGeometry(1, 1, 1, 8); hoja.translate(0, .5, 0); const hp = hoja.attributes.position;
  for (let i = 0; i < hp.count; i++) { const y = hp.getY(i); hp.setX(i, hp.getX(i) * Math.pow(1 - y, .7)); hp.setZ(i, y * y * .25); }
  hoja.computeVertexNormals();
  const matPasto = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .6, side: THREE.DoubleSide });
  matPasto.onBeforeCompile = sh => { sh.uniforms.uT = uT; sh.vertexShader = 'uniform float uT;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  float vi = instanceMatrix[3].x * .37 + instanceMatrix[3].z * .23;\n  transformed.z += sin(uT * 1.1 + vi) * position.y * position.y * .18;\n  transformed.x += cos(uT * .8 + vi * 1.3) * position.y * position.y * .06;'); };
  const NP = 520, pasto = new THREE.InstancedMesh(hoja, matPasto, NP), colP = ['#3f9a2e', '#57b33a', '#2e8424', '#6cc24a', '#86c850'].map(c => new THREE.Color(c));
  for (let i = 0; i < NP; i++) {
    let x, z; do { const a = Math.random() * Math.PI * 2, r = 6 + Math.pow(Math.random(), .7) * 55; x = Math.cos(a) * r; z = Math.sin(a) * r; } while (z > 0 && z < 12 && Math.abs(x) < 7);   // claro enfrente para las mesas
    const h = rnd(4, 24) * (Math.hypot(x, z) < 10 ? .55 : 1); d.position.set(x, 0, z); d.rotation.set(0, Math.random() * 6.28, rnd(-.12, .12)); d.scale.set(rnd(.6, 1.6), h, 1); d.updateMatrix(); pasto.setMatrixAt(i, d.matrix); pasto.setColorAt(i, colP[i % colP.length]);
  }
  pasto.castShadow = sombras; g.add(pasto);
  // tréboles
  const corazon = new THREE.Shape(); corazon.moveTo(0, 0); corazon.bezierCurveTo(-.9, .6, -1.1, 1.6, -.4, 1.8); corazon.bezierCurveTo(-.1, 1.9, 0, 1.6, 0, 1.45); corazon.bezierCurveTo(0, 1.6, .1, 1.9, .4, 1.8); corazon.bezierCurveTo(1.1, 1.6, .9, .6, 0, 0);
  const hojaT = new THREE.ShapeGeometry(corazon, 10); hojaT.rotateX(-Math.PI / 2 - .25);
  const matTrebol = new THREE.MeshStandardMaterial({ color: '#3cae3a', roughness: .55, side: THREE.DoubleSide }), matTallo = new THREE.MeshStandardMaterial({ color: '#4a9a30', roughness: .7 });
  for (const [x, z, h, s] of [[-5.5, -3.5, 3.2, 1.3], [6, -2, 2.6, 1.1], [-7.5, 2, 4.2, 1.6], [7.5, 5, 3.6, 1.4], [-3.8, -6, 5, 1.8], [10, -7, 4.5, 2]]) {
    const tr = new THREE.Group(); tr.position.set(x, 0, z); g.add(tr);
    const tl = new THREE.Mesh(cil(.08 * s, .1 * s, h, 8), matTallo); tl.position.y = h / 2; tr.add(tl);
    for (let k = 0; k < 3; k++) { const m = new THREE.Mesh(hojaT, matTrebol); m.scale.setScalar(s); m.position.y = h; m.rotation.y = k * 2.09 + x; m.castShadow = sombras; tr.add(m); }
  }
  // margaritas gigantes
  const matPetalo = new THREE.MeshStandardMaterial({ color: '#fbfbf4', roughness: .5 }), matCentro = new THREE.MeshStandardMaterial({ color: '#ffc21a', roughness: .7, emissive: '#ff9a00', emissiveIntensity: .1 });
  const petaloG = esfera(1, 0, 0, 0, .55, .12, 2.1, 10).translate(0, 0, 2.3);
  for (const [x, z, h, inc] of [[-9, -9, 16, .4], [8.5, -11, 20, -.35], [14, 2, 13, -.5]]) {
    const f = new THREE.Group(); f.position.set(x, 0, z); g.add(f);
    f.add(en(new THREE.Mesh(cil(.25, .32, h, 10), matTallo), V(0, h / 2, 0)));
    const cab = new THREE.Group(); cab.position.y = h; cab.rotation.set(inc, 0, inc * .5); f.add(cab);
    const cen = new THREE.Mesh(cil(1.4, 1.2, .7, 24), matCentro); cab.add(cen);
    for (let k = 0; k < 20; k++) { const p = new THREE.Mesh(petaloG, matPetalo); p.rotation.y = k / 20 * Math.PI * 2; p.rotation.x = -.15; p.castShadow = sombras; cab.add(p); }
  }
  // hongo rojo con puntos
  const hongo = new THREE.Group(); hongo.position.set(-6, 0, 6.5); g.add(hongo);
  hongo.add(en(new THREE.Mesh(cil(.55, .75, 3.6, 16), new THREE.MeshStandardMaterial({ color: '#f4efe2', roughness: .8 })), V(0, 1.8, 0)));
  const som = new THREE.Mesh(new THREE.SphereGeometry(2.6, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, .62, 1), new THREE.MeshStandardMaterial({ color: '#d8261e', roughness: .4 })); som.position.y = 3.4; som.castShadow = sombras; hongo.add(som);
  const matPunto = new THREE.MeshStandardMaterial({ color: '#fffaf0', roughness: .6 });
  for (let k = 0; k < 16; k++) { const a = k * 2.4, r = .4 + (k % 4) * .55, y = 3.4 + 1.6 * Math.sqrt(Math.max(0, 1 - (r / 2.6) ** 2)); hongo.add(en(new THREE.Mesh(new THREE.SphereGeometry(.22, 8, 6).scale(1, .4, 1), matPunto), V(Math.cos(a) * r, y, Math.sin(a) * r))); }
  // hoja seca caída
  const hs = new THREE.Shape(); hs.moveTo(0, -4); hs.bezierCurveTo(2.6, -2.2, 2.8, 2, 0, 4.5); hs.bezierCurveTo(-2.8, 2, -2.6, -2.2, 0, -4);
  const hojaSeca = new THREE.Mesh(new THREE.ShapeGeometry(hs, 16), new THREE.MeshStandardMaterial({ color: '#c8742a', roughness: .8, side: THREE.DoubleSide }));
  hojaSeca.rotation.set(-Math.PI / 2 + .06, 0, .8); hojaSeca.position.set(5.5, .06, 7.5); hojaSeca.receiveShadow = sombras; g.add(hojaSeca);
  // piedritas (rocas a esta escala) y gotas de rocío
  const piedras = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: .9 }), 70);
  const colPi = ['#8a8278', '#a49a8c', '#6e665c', '#b8aa94'].map(c => new THREE.Color(c));
  for (let i = 0; i < 70; i++) { let x, z; do { x = rnd(-30, 30); z = rnd(-25, 30); } while (Math.hypot(x, z - 1) < 5.5); const r = rnd(.2, 1.8); d.position.set(x, r * .3, z); d.rotation.set(rnd(0, 3), rnd(0, 3), rnd(0, 3)); d.scale.set(r, r * rnd(.5, .9), r * rnd(.8, 1.2)); d.updateMatrix(); piedras.setMatrixAt(i, d.matrix); piedras.setColorAt(i, colPi[i % 4]); }
  piedras.castShadow = sombras; piedras.receiveShadow = sombras; g.add(piedras);
  const gotas = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshStandardMaterial({ color: '#cfeeff', roughness: 0, metalness: .2, transparent: true, opacity: .38, depthWrite: false }), 18);
  for (let i = 0; i < 18; i++) { let x, z; do { x = rnd(-14, 14); z = rnd(-10, 14); } while (Math.hypot(x, z - 1) < 5); const r = rnd(.25, .9); d.position.set(x, r * .8, z); d.rotation.set(0, 0, 0); d.scale.set(r, r * .85, r); d.updateMatrix(); gotas.setMatrixAt(i, d.matrix); }
  g.add(gotas);
  // tallos donde se amarra la tira de foquitos (donde estaba la casa)
  for (const x of [-4.2, 4.2]) { const t = new THREE.Mesh(cil(.18, .26, 7, 8), matTallo); t.position.set(x, 3.5, -3.1); t.castShadow = sombras; g.add(t); }

  /* ---------- mesitas para las hormigas ---------- */
  const matMesa = new THREE.MeshStandardMaterial({ color: '#c88a4a', roughness: .6 }), matPata = new THREE.MeshStandardMaterial({ color: '#8a5a2a', roughness: .7 });
  const MESAS = [[2.4, 2.5, .3], [-2.5, 2.7, -.25], [.2, 3.7, 0]], ASIENTOS = [], BANCO = .26, ALTO_MESA = .5;
  for (const [x, z, r] of MESAS) {
    const m = new THREE.Group(); m.position.set(x, 0, z); m.rotation.y = r; m.scale.setScalar(ESC); g.add(m);
    const top = new THREE.Mesh(caja(1, .05, .62), matMesa); top.position.y = ALTO_MESA; top.castShadow = top.receiveShadow = sombras; m.add(top);
    for (const [px, pz] of [[-.42, -.24], [.42, -.24], [-.42, .24], [.42, .24]]) m.add(en(new THREE.Mesh(caja(.05, ALTO_MESA, .05), matPata), V(px, ALTO_MESA / 2, pz)));
    for (const sz of [-1, 1]) {
      const b = new THREE.Mesh(caja(1, .04, .2), matMesa); b.position.set(0, BANCO, sz * .52); b.castShadow = sombras; m.add(b);
      for (const px of [-.4, .4]) m.add(en(new THREE.Mesh(caja(.04, BANCO, .04), matPata), V(px, BANCO / 2, sz * .52)));
      for (const px of [-.25, .25]) {
        const p = V(px, 0, sz * .56).multiplyScalar(ESC).applyAxisAngle(V(0, 1, 0), r).add(V(x, 0, z));
        ASIENTOS.push({ pos: p, yaw: r + (sz > 0 ? Math.PI : 0), libre: true, entrada: V(px, 0, sz * 1.05).multiplyScalar(ESC).applyAxisAngle(V(0, 1, 0), r).add(V(x, 0, z)) });
      }
    }
  }

  /* ---------- las hormigas ---------- */
  const FILA = [0, 1, 2, 3, 4, 5].map(i => V(1.3 + i * .5, 0, -.62));
  const hormigas = [];
  function nueva() { let h = hormigas.find(a => !a.activa); if (!h) { h = { obj: crearHormiga(sombras) }; h.obj.scale.setScalar(ESC); g.add(h.obj); hormigas.push(h); } Object.assign(h, { activa: true, estado: 'llega', ruta: [], vel: 0, fila: -1, asiento: null, burger: null, comer: 0, mordT: rnd(.5, 1.5), mord: 0, espera: 0 }); h.obj.visible = true; h.obj.userData.sent = 0; return h; }
  function irA(h, puntos, luego) { h.ruta = puntos.map(p => p.clone()); h.luego = luego; h.estado = h.estado === 'llega' ? 'llega' : 'camina'; }
  function sentar(h, asiento, burger) {
    asiento.libre = false; h.asiento = asiento; h.burger = burger;
    irA(h, [V(2.3, 0, .5), asiento.entrada, asiento.pos], () => { h.estado = 'come'; h.obj.rotation.y = asiento.yaw; h.comer = rnd(14, 24); });
  }
  // al principio: unas comiendo y otras formadas
  ASIENTOS.slice().sort(() => Math.random() - .5).slice(0, 4).forEach(a => { const h = nueva(), b = dep.hamburguesaEntera(); g.add(b); a.libre = false; h.asiento = a; h.burger = b; h.estado = 'come'; h.obj.position.copy(a.pos); h.obj.rotation.y = a.yaw; h.obj.userData.sent = 1; h.comer = rnd(6, 24); });
  FILA.forEach((p, i) => { const h = nueva(); h.fila = i; h.estado = 'fila'; h.obj.position.copy(p).add(V(rnd(-.05, .05), 0, rnd(-.06, .06))); h.obj.rotation.y = -Math.PI / 2; });
  let atendidas = 0, nuevaEn = 0;
  const tmp = V(), tmp2 = V();

  function actualizar(dt, t, au, tomar, latido) {
    uT.value = t;
    // la fila se recorre: cada una toma el lugar que le toca según su orden de llegada
    hormigas.filter(h => h.activa && h.estado === 'fila').sort((x, y) => x.fila - y.fila).forEach((h, i) => { h.fila = i; });
    // la primera de la fila recibe la hamburguesa en cuanto hay una lista en el platón
    const primera = hormigas.find(h => h.activa && h.estado === 'fila' && h.fila === 0 && h.obj.position.distanceTo(FILA[0]) < .08);
    if (primera) {
      const b = tomar();
      if (b) {
        atendidas++; primera.fila = -1; primera.burger = b;
        const libre = ASIENTOS.filter(a => a.libre);
        if (libre.length) sentar(primera, libre[Math.floor(Math.random() * libre.length)], b);
        else irA(primera, [V(2.4, 0, .6), V(9, 0, 7)], () => { primera.activa = false; primera.obj.visible = false; if (primera.burger) { g.remove(primera.burger); primera.burger = null; } });   // para llevar
        hormigas.forEach(h => { if (h.activa && h.estado === 'fila' && h.fila > 0) h.fila--; });
      }
    }
    // llegan nuevas a formarse si hay lugar
    nuevaEn -= dt;
    const enFila = hormigas.filter(h => h.activa && (h.estado === 'fila' || h.estado === 'llega')).length;
    if (enFila < FILA.length && nuevaEn <= 0) {
      const h = nueva(); h.obj.position.set(rnd(8, 11), 0, rnd(-4, 2)); h.fila = enFila; nuevaEn = rnd(1.5, 4);
      h.fila = 99; irA(h, [FILA[FILA.length - 1]], () => { h.estado = 'fila'; h.fila = 98; });
    }
    for (const h of hormigas) {
      if (!h.activa) continue;
      const o = h.obj; let vel = 0, sentada = false, mordida = 0;
      if (h.estado === 'camina' || h.estado === 'llega') {
        const dest = h.ruta[0];
        if (dest) {
          tmp.subVectors(dest, o.position); tmp.y = 0; const dist = tmp.length();
          if (dist < .05) { h.ruta.shift(); if (!h.ruta.length && h.luego) { const f = h.luego; h.luego = null; f(); } }
          else { vel = Math.min(1.1, .4 + dist); const paso = Math.min(dist, vel * ESC * dt); o.position.addScaledVector(tmp.normalize(), paso); const yaw = Math.atan2(tmp.x, tmp.z); let dy = yaw - o.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); o.rotation.y += dy * Math.min(1, dt * 10); }
        }
        if (h.burger) { tmp2.set(0, .5 * ESC, .12 * ESC).applyAxisAngle(V(0, 1, 0), o.rotation.y).add(o.position); h.burger.position.lerp(tmp2, Math.min(1, dt * 12)); h.burger.rotation.y = o.rotation.y; }
      } else if (h.estado === 'fila') {
        const p = FILA[Math.min(FILA.length - 1, Math.max(0, h.fila))]; tmp.subVectors(p, o.position); tmp.y = 0;
        if (tmp.length() > .05) { vel = .6; o.position.addScaledVector(tmp.normalize(), Math.min(tmp.length(), .6 * ESC * dt)); }
        let dy = -Math.PI / 2 - o.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); o.rotation.y += dy * Math.min(1, dt * 6);
      } else if (h.estado === 'come') {
        sentada = true; o.position.lerp(h.asiento.pos, Math.min(1, dt * 6));
        h.mordT -= dt; if (h.mordT <= 0) { h.mordT = rnd(.6, 1.3); h.mord = 1; if (h.burger) h.burger.scale.multiplyScalar(.93); }
        h.mord = Math.max(0, h.mord - dt * 3); mordida = Math.sin(h.mord * Math.PI);
        if (h.burger) { tmp2.set(0, (BANCO + .58 + mordida * .03) * ESC, (.2 - mordida * .07) * ESC).applyAxisAngle(V(0, 1, 0), o.rotation.y).add(o.position); h.burger.position.lerp(tmp2, Math.min(1, dt * 10)); h.burger.rotation.y = o.rotation.y; }
        h.comer -= dt;
        if (h.comer <= 0) {
          if (h.burger) { g.remove(h.burger); h.burger = null; }
          const a = h.asiento; h.asiento = null; h.obj.userData.sent = .99;
          irA(h, [a.entrada, V(Math.sign(a.pos.x || 1) * 10, 0, rnd(6, 10))], () => { h.activa = false; h.obj.visible = false; });
          setTimeout(() => { a.libre = true; }, 1200);
        }
      }
      poseHormiga(o, dt, t, vel, sentada, BANCO, h.estado === 'fila' ? latido : 0, mordida);
    }
    return atendidas;
  }
  return { grupo: g, actualizar, get atendidas() { return atendidas; }, get _hormigas() { return hormigas.map(h => [h.estado, h.activa, h.obj.visible, +h.obj.position.x.toFixed(2), +h.obj.position.z.toFixed(2), !!h.burger, h.burger ? +h.burger.position.y.toFixed(2) : 0]); } };
}
