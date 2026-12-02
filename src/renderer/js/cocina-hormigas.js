/* Reproductor Xtreme · Cocina al aire libre — escenario "Pancho del tamaño de un insecto"
   (Código hecho por Claude · Idea por DRPIELZ)
   Todo alrededor es gigante: pasto de 20 m, tréboles, margaritas, un hongo, gotas de rocío y piedritas
   que parecen rocas. Hormigas humanoides (modelo de DRPIELZ, con esqueleto automático) hacen fila para
   recibir las hamburguesas que arma Pancho, se las llevan en la cabeza a las mesas de parque, se las
   comen de pie a mordidas y se van cuando terminan; llegan otras a formarse. */
import * as THREE from '../vendor/three.module.min.js';
import { mergeGeometries } from '../vendor/jsm/utils/BufferGeometryUtils.js';
import { lienzo, ruido, cil, caja } from './paseo-arenas.js';
import { GLTFLoader } from '../vendor/jsm/loaders/GLTFLoader.js';
import { armarEsqueleto, pararModelo, clonarEsqueleto } from './esqueleto.js';
import { DEF_HORMIGA, GIRO_HORMIGA, ALTO_BASE_HORMIGA } from './hormiga-def.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const suave = t => t * t * (3 - 2 * t);
const en = (m, p) => { m.position.copy(p); return m; };
// cilindro entre dos puntos (para patas y antenas)
function palo(a, b, r1, r2 = r1, n = 6) {
  const d = V().subVectors(b, a), g = cil(r2, r1, d.length(), n);
  g.translate(0, d.length() / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize())); g.translate(a.x, a.y, a.z);
  return g;
}
const esfera = (r, x, y, z, sx = 1, sy = 1, sz = 1, n = 14) => new THREE.SphereGeometry(r, n, Math.max(6, n * .7 | 0)).scale(sx, sy, sz).translate(x, y, z);

/* ---------------- hormigas humanoides (modelo de DRPIELZ con esqueleto automático) ---------------- */
const ALTO_H = 1.3, KH = ALTO_H / ALTO_BASE_HORMIGA;
const CARGADOR = new GLTFLoader();
let BASE_H = null;
const cargaHormiga = CARGADOR.loadAsync('modelos/cocina/hormiga-chica.glb').then(g => {
  const r = pararModelo(g.scene, GIRO_HORMIGA, ALTO_BASE_HORMIGA); if (!r) return null;
  BASE_H = armarEsqueleto(r.geo, r.mat, DEF_HORMIGA, true); BASE_H.malla.receiveShadow = true; return BASE_H;
}).catch(() => null);
const cargaModelo = n => CARGADOR.loadAsync('modelos/cocina/' + n + '.glb').then(g => g.scene).catch(e => { console.error('modelo', n, e); return null; });
// cada hormiga es un grupo vacío que recibe su cuerpo con esqueleto en cuanto el modelo está listo
function vestir(h, sombras) {
  if (h.rig || !BASE_H) return;
  h.rig = clonarEsqueleto(BASE_H); h.rig.raiz.scale.setScalar(KH); h.rig.malla.castShadow = sombras; h.obj.add(h.rig.raiz);
  h.fase = Math.random() * 6; h.inclina = 0;
}
const POSE0 = ['cadera', 'columna', 'pecho', 'cuello', 'cabeza', 'musloI', 'musloD', 'piernaI', 'piernaD', 'pieI', 'pieD', 'brazoI', 'brazoD', 'anteI', 'anteD'];
// pose: camina (pasos cortos, brazos con poco vaivén), espera en la fila (se mece al ritmo) o come de pie (se agacha a morder)
function poseHormiga(h, dt, t, vel, modo, latido, mordida) {
  const r = h.rig; if (!r) return; const H = r.huesos;
  for (const k of POSE0) if (H[k]) H[k].rotation.set(0, 0, 0);
  const anda = Math.min(1, vel * 1.6); h.fase += dt * (2 + vel * 8.5);
  const f = h.fase, a = Math.sin(f) * .3 * anda;
  H.musloI.rotation.x = -a; H.musloD.rotation.x = a;
  H.piernaI.rotation.x = Math.max(0, Math.cos(f)) * .4 * anda; H.piernaD.rotation.x = Math.max(0, -Math.cos(f)) * .4 * anda;
  H.pieI.rotation.x = -H.piernaI.rotation.x * .4; H.pieD.rotation.x = -H.piernaD.rotation.x * .4;
  H.brazoI.rotation.x = a * .45; H.brazoD.rotation.x = -a * .45;
  H.anteI.rotation.x = -.12 - Math.max(0, a) * .2; H.anteD.rotation.x = -.12 - Math.max(0, -a) * .2;
  H.pecho.rotation.y = -a * .15; H.cadera.rotation.y = a * .1;
  r.raiz.position.y = Math.abs(Math.sin(f)) * .025 * anda;
  if (modo === 'fila') {                               // esperando: se balancea y cabecea con la música
    H.pecho.rotation.z = Math.sin(t * 1.4 + h.fase) * .05; H.cuello.rotation.x = latido * .18; H.cadera.rotation.z = Math.sin(t * 1.4 + h.fase) * .03;
    r.raiz.position.y += latido * .02;
  }
  const meta = modo === 'come' ? .35 + mordida * .65 : 0;
  h.inclina += (meta - h.inclina) * Math.min(1, dt * 8);
  if (h.inclina > .001) {                              // se agacha desde la cintura a darle una mordida
    const k = h.inclina; H.cadera.rotation.x += .14 * k; H.columna.rotation.x += .32 * k; H.pecho.rotation.x += .16 * k; H.cuello.rotation.x += .35 * k;
    H.anteI.rotation.x -= .5 * k; H.anteD.rotation.x -= .5 * k; H.brazoI.rotation.x -= .25 * k; H.brazoD.rotation.x -= .25 * k;
  }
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

  /* ---------- mesas de parque (modelo): las hormigas comen de pie en las cabeceras ---------- */
  const MESAS = [[2.5, 2.4, .3], [-2.6, 2.6, -.25], [.15, 4.1, 0]], PUESTOS = [], K_MESA = .85, ARRIBA_MESA = .745 * K_MESA;
  for (const [x, z, r] of MESAS) for (const s of [1, -1]) {
    const aMundo = (lx, lz) => V(lx, 0, lz).applyAxisAngle(V(0, 1, 0), r).add(V(x, 0, z));
    const pos = aMundo(s * 1.0, 0), plato = aMundo(s * .6, 0).setY(ARRIBA_MESA + .004), d = V().subVectors(plato, pos);
    PUESTOS.push({ pos, plato, yaw: Math.atan2(d.x, d.z), libre: true, entrada: aMundo(s * 1.55, s * .35) });
  }
  const mesas = [];
  cargaModelo('mesa-parque').then(esc => {
    if (!esc) return;
    for (const [x, z, r] of MESAS) {
      const m = esc.clone(true), w = new THREE.Group(); w.add(m);
      const b = new THREE.Box3().setFromObject(w), k = 1.76 * K_MESA / (b.max.x - b.min.x), c = b.getCenter(V());
      m.position.set(-c.x, -b.min.y, -c.z); w.scale.setScalar(k); w.position.set(x, 0, z); w.rotation.y = r;
      w.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = sombras; } }); g.add(w); mesas.push(w);
    }
  });
  // montículos de tierra (modelo) y matas de pasto (modelo) alrededor del claro
  cargaModelo('tierra-chica').then(esc => {
    if (!esc) return;
    for (const [x, z, a, r] of [[-9, -2, 9, .4], [9.5, -1, 8, 2.1], [-7, 9, 10, 1.2], [8, 10, 9, 3.6]]) {
      const m = esc.clone(true), w = new THREE.Group(); w.add(m);
      const b = new THREE.Box3().setFromObject(w), k = a / (b.max.x - b.min.x), c = b.getCenter(V());
      m.position.set(-c.x, -b.min.y, -c.z); w.scale.set(k, k * .55, k); w.position.set(x, -.05, z); w.rotation.y = r;
      w.traverse(o => { if (o.isMesh) { o.receiveShadow = sombras; } }); g.add(w);
    }
  });
  cargaModelo('pasto').then(esc => {
    if (!esc) return;
    for (const [x, z, a, r] of [[-4.6, 1.5, 6.5, 0], [5, 4.5, 7.5, 1], [-5.5, 6.5, 8, 2], [4.2, -3.5, 7, 3]]) {
      const m = esc.clone(true), w = new THREE.Group(); w.add(m);
      const b = new THREE.Box3().setFromObject(w), k = a / (b.max.y - b.min.y), c = b.getCenter(V());
      m.position.set(-c.x, -b.min.y, -c.z); w.scale.setScalar(k); w.position.set(x, 0, z); w.rotation.y = r;
      w.traverse(o => { if (o.isMesh) { o.castShadow = sombras; o.receiveShadow = sombras; if (o.material) o.material.side = THREE.DoubleSide; } }); g.add(w);
    }
  });

  /* ---------- las hormigas ---------- */
  const FILA = [0, 1, 2, 3, 4, 5].map(i => V(1.3 + i * .55, 0, -.62));
  const hormigas = [];
  function nueva() {
    let h = hormigas.find(a => !a.activa);
    if (!h) { h = { obj: new THREE.Group(), rig: null }; vestir(h, sombras); g.add(h.obj); hormigas.push(h); }
    Object.assign(h, { activa: true, estado: 'llega', ruta: [], fila: -1, puesto: null, burger: null, comer: 0, mordT: rnd(.5, 1.5), mord: 0 }); h.obj.visible = true; return h;
  }
  cargaHormiga.then(() => hormigas.forEach(h => vestir(h, sombras)));
  function irA(h, puntos, luego) { h.ruta = puntos.map(p => p.clone()); h.luego = luego; h.estado = h.estado === 'llega' ? 'llega' : 'camina'; }
  function aComer(h, puesto) {
    puesto.libre = false; h.puesto = puesto;
    irA(h, [V(2.3, 0, .5), puesto.entrada, puesto.pos], () => { h.estado = 'come'; h.comer = rnd(14, 24); if (h.burger) { h.burger.position.copy(puesto.plato); h.burger.rotation.y = puesto.yaw; } });
  }
  const cabezaH = V();
  // dónde va la hamburguesa cuando la carga: en equilibrio sobre la cabeza, como las hormigas de verdad
  function sobreCabeza(h, out) {
    if (h.rig) { h.obj.updateMatrixWorld(true); h.rig.huesos.cabeza.getWorldPosition(out); out.y += .2 * KH; }
    else out.copy(h.obj.position).setY(ALTO_H);
    return out;
  }
  // al principio: unas comiendo y otras formadas
  PUESTOS.slice().sort(() => Math.random() - .5).slice(0, 4).forEach(p => { const h = nueva(), b = dep.hamburguesaEntera(); b.scale.setScalar(1.3); g.add(b); p.libre = false; h.puesto = p; h.burger = b; b.position.copy(p.plato); b.rotation.y = p.yaw; h.estado = 'come'; h.obj.position.copy(p.pos); h.obj.rotation.y = p.yaw; h.comer = rnd(6, 24); });
  FILA.forEach((p, i) => { const h = nueva(); h.fila = i; h.estado = 'fila'; h.obj.position.copy(p).add(V(rnd(-.04, .04), 0, rnd(-.05, .05))); h.obj.rotation.y = -Math.PI / 2; });
  let atendidas = 0, nuevaEn = 0;
  const tmp = V();

  function actualizar(dt, t, au, tomar, latido) {
    uT.value = t;
    // la fila se recorre: cada una toma el lugar que le toca según su orden de llegada
    hormigas.filter(h => h.activa && h.estado === 'fila').sort((x, y) => x.fila - y.fila).forEach((h, i) => { h.fila = i; });
    // la primera de la fila recibe la hamburguesa en cuanto hay una lista en el platón
    const primera = hormigas.find(h => h.activa && h.estado === 'fila' && h.fila === 0 && h.obj.position.distanceTo(FILA[0]) < .08);
    if (primera) {
      const b = tomar();
      if (b) {
        atendidas++; primera.fila = -1; primera.burger = b; b.scale.setScalar(1.3);
        const libre = PUESTOS.filter(a => a.libre);
        if (libre.length) aComer(primera, libre[Math.floor(Math.random() * libre.length)]);
        else irA(primera, [V(2.4, 0, .6), V(9, 0, 7)], () => { primera.activa = false; primera.obj.visible = false; if (primera.burger) { g.remove(primera.burger); primera.burger = null; } });   // para llevar
        hormigas.forEach(h => { if (h.activa && h.estado === 'fila' && h.fila > 0) h.fila--; });
      }
    }
    // llegan nuevas a formarse si hay lugar
    nuevaEn -= dt;
    const enFila = hormigas.filter(h => h.activa && (h.estado === 'fila' || h.estado === 'llega')).length;
    if (enFila < FILA.length && nuevaEn <= 0) {
      const h = nueva(); h.obj.position.set(rnd(8, 11), 0, rnd(-4, 2)); nuevaEn = rnd(1.5, 4);
      h.fila = 99; irA(h, [FILA[FILA.length - 1]], () => { h.estado = 'fila'; h.fila = 98; });
    }
    for (const h of hormigas) {
      if (!h.activa) continue;
      const o = h.obj; let vel = 0, mordida = 0;
      if (h.estado === 'camina' || h.estado === 'llega') {
        const dest = h.ruta[0];
        if (dest) {
          tmp.subVectors(dest, o.position); tmp.y = 0; const dist = tmp.length();
          if (dist < .05) { h.ruta.shift(); if (!h.ruta.length && h.luego) { const f = h.luego; h.luego = null; f(); } }
          else { vel = Math.min(1, .35 + dist * .5); o.position.addScaledVector(tmp.normalize(), Math.min(dist, vel * dt)); const yaw = Math.atan2(tmp.x, tmp.z); let dy = yaw - o.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); o.rotation.y += dy * Math.min(1, dt * 8); }
        }
        if (h.burger && h.estado !== 'come') { sobreCabeza(h, cabezaH); h.burger.position.lerp(cabezaH, Math.min(1, dt * 14)); h.burger.rotation.y = o.rotation.y; }
      } else if (h.estado === 'fila') {
        const p = FILA[Math.min(FILA.length - 1, Math.max(0, h.fila))]; tmp.subVectors(p, o.position); tmp.y = 0;
        if (tmp.length() > .05) { vel = .5; o.position.addScaledVector(tmp.normalize(), Math.min(tmp.length(), .5 * dt)); }
        let dy = -Math.PI / 2 - o.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); o.rotation.y += dy * Math.min(1, dt * 6);
      } else if (h.estado === 'come') {
        o.position.lerp(h.puesto.pos, Math.min(1, dt * 6)); let dy = h.puesto.yaw - o.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); o.rotation.y += dy * Math.min(1, dt * 6);
        h.mordT -= dt; if (h.mordT <= 0) { h.mordT = rnd(.9, 1.7); h.mord = 1; }
        const antes = h.mord; h.mord = Math.max(0, h.mord - dt * 2.2); mordida = Math.sin(h.mord * Math.PI);
        if (antes > .5 && h.mord <= .5 && h.burger) h.burger.scale.multiplyScalar(.92);   // la mordida, cuando llega hasta abajo
        h.comer -= dt;
        if (h.comer <= 0) {
          if (h.burger) { g.remove(h.burger); h.burger = null; }
          const p = h.puesto; h.puesto = null;
          irA(h, [p.entrada, V(Math.sign(p.pos.x || 1) * 10, 0, rnd(6, 10))], () => { h.activa = false; h.obj.visible = false; });
          setTimeout(() => { p.libre = true; }, 1500);
        }
      }
      poseHormiga(h, dt, t, vel, h.estado === 'fila' ? 'fila' : h.estado === 'come' ? 'come' : 'anda', h.estado === 'fila' ? latido : 0, mordida);
    }
    return atendidas;
  }
  return { grupo: g, actualizar, get atendidas() { return atendidas; }, get _hormigas() { return hormigas.map(h => [h.estado, h.activa, !!h.rig, +h.obj.position.x.toFixed(2), +h.obj.position.z.toFixed(2), !!h.burger, h.burger ? +h.burger.position.y.toFixed(2) : 0]); } };
}
