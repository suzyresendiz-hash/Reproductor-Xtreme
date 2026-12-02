/* =============================================================================
   ClaEngineMobile · motor gráfico ligero, estilo PlayStation 2
   Lo usa el tema «Tubo GrandPrix Alter». Reutiliza los mismos mapas y la misma
   carrera de Tubo GP (Claudengine 2.0), pero los dibuja de otra manera:
   - Sin efectos de pantalla: ni brillo (bloom), ni lente, ni sombras calculadas.
   - Materiales sencillos (Lambert): color, textura y lo que brilla, sin reflejos
     ni relieve. Los colores neón siguen brillando porque son color, no efecto.
   - Imagen a resolución de consola (854 px de ancho; 640 en modo teléfono).
   - Neblina cerrada: lo que queda detrás no se dibuja.
   - Figuras redondas con menos caras y versiones sencillas a menor distancia.
   - Naves sencillas (mientras llegan los modelos nuevos) con sombra pintada.
   Tubo GP original (Claudengine 2.0) no se toca.
============================================================================= */
import * as THREE from '../vendor/three.module.min.js';
import { mergeGeometries } from '../vendor/jsm/utils/BufferGeometryUtils.js';

const LIMITES = { triangulos: 60000, piezas: 80 };       // lo que debe aguantar un teléfono de gama media
const PC = { ancho: 854, lejos: 240, lod: .35, seg: .5 };
const TEL = { ancho: 640, lejos: 200, lod: .3, seg: .4 };

let convertir = true, conf = PC, escena = null, cuadros = 0, renderer = null;
let pares = [], hechos = new WeakMap(), geoHechas = new Map(), cullables = [], ocultos = new Set();
const enTelefono = () => !!(window.setting && window.setting('claTelefono'));

/* ---------------- Materiales estilo PS2 ---------------- */
function ps2(m) {
  if (!m || m.isMeshBasicMaterial || m.isShaderMaterial || m.isSpriteMaterial || m.isPointsMaterial || m.isLineBasicMaterial || m.isMeshLambertMaterial) return m;
  if (hechos.has(m)) return hechos.get(m);
  const n = new THREE.MeshLambertMaterial({
    color: m.color ? m.color.clone() : 0xffffff, map: m.map || null,
    emissive: m.emissive ? m.emissive.clone() : 0x000000, emissiveMap: m.emissiveMap || null, emissiveIntensity: m.emissiveIntensity ?? 1,
    transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest, alphaMap: m.alphaMap || null, side: m.side,
    vertexColors: m.vertexColors, fog: m.fog !== false, depthWrite: m.depthWrite, depthTest: m.depthTest,
    polygonOffset: m.polygonOffset, polygonOffsetFactor: m.polygonOffsetFactor, polygonOffsetUnits: m.polygonOffsetUnits,
    blending: m.blending, toneMapped: m.toneMapped, visible: m.visible
  });
  // lo metálico sin reflejos se ve apagado: un poco más de color propio
  if (m.metalness > .5 && !m.map) n.color.multiplyScalar(1.25);
  n.name = (m.name || '') + ' (ps2)';
  hechos.set(m, n); pares.push([m, n]);
  return n;
}
// la carrera anima sus materiales (neones al ritmo, luces de freno…): lo que cambie en el original
// se copia al material sencillo (sólo cuando cambia, para no pisar lo que se haya escrito directo en él)
function foto(o) { return { c: o.color ? o.color.getHex() : 0, e: o.emissive ? o.emissive.getHex() : 0, ei: o.emissiveIntensity, op: o.opacity, v: o.visible, m: o.map, em: o.emissiveMap }; }
function sincronizar() {
  for (const par of pares) {
    const [o, n] = par, f = par[2] || (par[2] = foto(o));
    if (o.color && o.color.getHex() !== f.c) { f.c = o.color.getHex(); n.color.copy(o.color); }
    if (o.emissive && o.emissive.getHex() !== f.e) { f.e = o.emissive.getHex(); n.emissive.copy(o.emissive); }
    if (o.emissiveIntensity !== f.ei) { f.ei = o.emissiveIntensity; n.emissiveIntensity = o.emissiveIntensity; }
    if (o.opacity !== f.op) { f.op = o.opacity; n.opacity = o.opacity; }
    if (o.visible !== f.v) { f.v = o.visible; n.visible = o.visible; }
    if (o.map !== f.m) { f.m = o.map; n.map = o.map || null; n.needsUpdate = true; }
    if (o.emissiveMap !== f.em) { f.em = o.emissiveMap; n.emissiveMap = o.emissiveMap || null; n.needsUpdate = true; }
  }
}

/* ---------------- Geometría más sencilla ---------------- */
const seg = (n, min) => Math.max(min, Math.round(n * conf.seg));
function simplificar(o) {
  const g = o.geometry; if (!g || !g.parameters || g.userData.__cla) return;
  if (geoHechas.has(g.uuid)) { o.geometry = geoHechas.get(g.uuid); return; }
  const P = g.parameters; let n = null;
  try {
    if (g.type === 'IcosahedronGeometry' && P.detail > 0) n = new THREE.IcosahedronGeometry(P.radius, 0);
    else if (g.type === 'TorusGeometry' && P.tubularSegments > 10) n = new THREE.TorusGeometry(P.radius, P.tube, seg(P.radialSegments, 3), seg(P.tubularSegments, 10), P.arc);
    else if (g.type === 'SphereGeometry' && P.widthSegments > 8) n = new THREE.SphereGeometry(P.radius, seg(P.widthSegments, 8), seg(P.heightSegments, 6), P.phiStart, P.phiLength, P.thetaStart, P.thetaLength);
    else if (g.type === 'CylinderGeometry' && P.radialSegments > 6) n = new THREE.CylinderGeometry(P.radiusTop, P.radiusBottom, P.height, seg(P.radialSegments, 6), P.heightSegments, P.openEnded, P.thetaStart, P.thetaLength);
    else if (g.type === 'ConeGeometry' && P.radialSegments > 6) n = new THREE.ConeGeometry(P.radius, P.height, seg(P.radialSegments, 5), P.heightSegments, P.openEnded);
  } catch (e) { n = null; }
  if (!n) { g.userData.__cla = true; return; }
  // si la figura venía girada o movida (rotateX, translate…), no se puede rehacer igual: se deja
  n.computeBoundingBox(); g.computeBoundingBox();
  const a = g.boundingBox, b = n.boundingBox, tol = .06 * Math.max(1e-3, a.max.distanceTo(a.min));
  if (a.min.distanceTo(b.min) > tol || a.max.distanceTo(b.max) > tol) { n.dispose(); g.userData.__cla = true; return; }
  n.userData.__cla = true; geoHechas.set(g.uuid, n); o.geometry = n;
}

/* ---------------- Sombra pintada bajo cada nave ---------------- */
let texMancha = null, geoMancha = null;
function mancha(nave) {
  if (nave.userData.__mancha) return;
  if (!texMancha) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 32);
    g.addColorStop(0, 'rgba(0,0,0,.6)'); g.addColorStop(.55, 'rgba(0,0,0,.3)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    texMancha = new THREE.CanvasTexture(c); geoMancha = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  }
  const u = nave.userData, esc = u.cuerpo && u.cuerpo.scale ? u.cuerpo.scale.x : 1;
  const m = new THREE.Mesh(geoMancha, new THREE.MeshBasicMaterial({ map: texMancha, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
  m.scale.set((u.hw || .9) * 3 * esc, 1, (u.largo || 5) * 1.15 * esc);
  m.position.y = -((u.hb || .5) + .2) * esc; m.renderOrder = 2; m.frustumCulled = false;
  nave.add(m); u.__mancha = m;
}
/* ---------------- Naves en una sola pieza ----------------
   Cada nave hecha por código trae ~10 piezas (pintura, cromo, vidrio…) y cada una es un dibujo aparte.
   Aquí se juntan en UNA figura con el color en cada vértice (como en PS2): 1 dibujo por nave.
   Las luces, flamas y calcas (lo que brilla o es transparente) quedan aparte. */
const _m = new THREE.Matrix4(), _c = new THREE.Color();
function unaPieza(nave) {
  const u = nave.userData; if (u.__unaPieza || !u.cuerpo) return;
  const cuerpo = u.cuerpo; cuerpo.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(cuerpo.matrixWorld).invert();
  const geos = [], usadas = [];
  cuerpo.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || o === u.__mancha || !o.visible) return;
    const m = Array.isArray(o.material) ? null : o.material;
    if (!m || m.transparent || m.isMeshBasicMaterial || m.isShaderMaterial || m.isSpriteMaterial || m.blending !== THREE.NormalBlending) return;
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals();
    g.applyMatrix4(_m.multiplyMatrices(inv, o.matrixWorld));
    const base = m.color ? m.color.clone() : new THREE.Color(1, 1, 1);
    if (m.metalness > .5) base.multiplyScalar(1.2);
    if (m.emissive) base.add(_c.copy(m.emissive).multiplyScalar(Math.min(1, m.emissiveIntensity ?? 1)));
    const n = g.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = Math.min(1, base.r); col[i * 3 + 1] = Math.min(1, base.g); col[i * 3 + 2] = Math.min(1, base.b); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geos.push(g); usadas.push(o);
  });
  u.__unaPieza = true;
  if (geos.length < 2) return;
  const junta = mergeGeometries(geos, false); geos.forEach(g => g.dispose());
  if (!junta) return;
  const pieza = new THREE.Mesh(junta, new THREE.MeshLambertMaterial({ vertexColors: true }));
  pieza.name = 'nave-ps2'; pieza.userData.__cla = true;
  cuerpo.add(pieza);
  usadas.forEach(o => { o.visible = false; o.userData.__fuera = true; });
}
// lo que es "efecto" en las naves (estelas de puntos, destellos): fuera, sin pelear con la carrera
function sinEfectosNave(nave) {
  nave.traverse(o => { if ((o.isPoints || o.isSprite) && o.material && !o.material.__cla) { o.material = o.material.clone(); o.material.visible = false; o.material.__cla = true; } });
}
const esNave = o => { for (let p = o; p; p = p.parent) if (p.userData && p.userData.cuerpo && p.userData.motores) return true; return false; };
const esFondo = o => { const m = o.material; const l = Array.isArray(m) ? m : [m]; return l.some(x => x && x.fog === false) || o.isSprite || o.isPoints; };

/* ---------------- Revisión de la escena ---------------- */
function revisar(raiz) {
  cullables = [];
  raiz.traverse(o => {
    if (o.isLight) { if (o.isPointLight || o.isSpotLight) { o.visible = false; } o.castShadow = false; return; }
    if (o.isLOD && !o.userData.__cla) { o.userData.__cla = true; o.levels.forEach(l => { l.distance *= conf.lod; }); }
    if (o.userData && o.userData.cuerpo && o.userData.motores) { mancha(o); unaPieza(o); sinEfectosNave(o); }
    if (!o.isMesh) return;
    if (o.userData.__fuera) { o.visible = false; return; }
    o.castShadow = o.receiveShadow = false;
    o.material = Array.isArray(o.material) ? o.material.map(ps2) : ps2(o.material);
    const nave = esNave(o);
    if (!nave) simplificar(o);
    if (!nave && !esFondo(o) && !(o.parent && o.parent.isLOD) && o.geometry) {
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      if (o.isInstancedMesh && !o.boundingSphere) o.computeBoundingSphere();
      cullables.push(o);
    }
  });
}
function recortar(cam) {
  const cx = cam.position.x, cy = cam.position.y, cz = cam.position.z, lim = conf.lejos * 1.08;
  for (const o of cullables) {
    const bs = o.isInstancedMesh && o.boundingSphere ? o.boundingSphere : o.geometry && o.geometry.boundingSphere;
    if (!bs) continue;
    const e = o.matrixWorld.elements, s = Math.max(Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6]), Math.hypot(e[8], e[9], e[10]));
    const x = e[0] * bs.center.x + e[4] * bs.center.y + e[8] * bs.center.z + e[12];
    const y = e[1] * bs.center.x + e[5] * bs.center.y + e[9] * bs.center.z + e[13];
    const z = e[2] * bs.center.x + e[6] * bs.center.y + e[10] * bs.center.z + e[14];
    const d = Math.hypot(x - cx, y - cy, z - cz) - bs.radius * s;
    if (d > lim) { if (o.visible) { o.visible = false; ocultos.add(o); } }
    else if (ocultos.has(o)) { o.visible = true; ocultos.delete(o); }
  }
}

/* ---------------- Medidor ---------------- */
let medidor = null, ultimo = 0, fpsMedia = 0, pasoMedio = 16.7, ultimaPintada = 0;
function pintarMedidor(r) {
  const on = !!(window.setting && window.setting('claMedidor'));
  if (!on) { if (medidor) medidor.hidden = true; return; }
  if (!medidor) { medidor = document.createElement('div'); medidor.id = 'claMedidor'; document.body.append(medidor); }
  medidor.hidden = false;
  const t = performance.now(); if (t - ultimaPintada < 400) return; ultimaPintada = t;
  const i = r.info, tri = i.render.triangles, piezas = i.render.calls;
  const col = (v, lim) => v <= lim ? 'ok' : v <= lim * 1.6 ? 'medio' : 'mal';
  const fps = Math.round(1000 / Math.max(1, pasoMedio));
  medidor.innerHTML = `<b>ClaEngineMobile${enTelefono() ? ' · teléfono' : ''}</b>`
    + `<span class="${fps >= 55 ? 'ok' : fps >= 28 ? 'medio' : 'mal'}">${fps} cuadros/s</span>`
    + `<span class="${col(tri, LIMITES.triangulos)}">${(tri / 1000).toFixed(1)} k triángulos <i>/ ${LIMITES.triangulos / 1000} k</i></span>`
    + `<span class="${col(piezas, LIMITES.piezas)}">${piezas} piezas <i>/ ${LIMITES.piezas}</i></span>`
    + `<span>${i.memory.textures} texturas · ${i.memory.geometries} figuras</span>`
    + `<span>${r.domElement.width}×${r.domElement.height} px</span>`;
}

export const ClaEngine = {
  LIMITES,
  get activo() { return document.documentElement.dataset.theme === 'tuboalter'; },
  // la escena recién armada (la misma carrera de Tubo GP) se pasa a ClaEngineMobile
  preparar(actual, r) {
    renderer = r; conf = enTelefono() ? TEL : PC;
    escena = actual; pares = []; hechos = new WeakMap(); geoHechas = new Map(); ocultos = new Set(); cuadros = 0;
    actual.sinEfectos = true; actual.bloom = null; actual.maxAncho = conf.ancho;
    if (r) r.shadowMap.enabled = false;
    // la pista propia de ClaEngineMobile ya viene armada así; sólo la de Claudengine se convierte
    convertir = !actual.claEngine;
    if (convertir) revisar(actual.scene);
  },
  // cada cuadro, antes de mover la escena
  cuadro(actual, r) {
    if (!actual || actual !== escena) return;
    const c = enTelefono() ? TEL : PC;
    if (c !== conf) { conf = c; actual.maxAncho = conf.ancho; }
    const t0 = performance.now(), p0 = t0 - ultimo; ultimo = t0; if (p0 < 500) pasoMedio = pasoMedio * .9 + p0 * .1;
    if (!convertir) return;
    const sc = actual.scene, dMin = 1.52 / conf.lejos;
    if (sc.fog && sc.fog.isFogExp2 && sc.fog.density < dMin) sc.fog.density = dMin;
    if (++cuadros % 120 === 0) revisar(sc);           // piezas nuevas (cambio de mundo, de nave…)
    if (cuadros % 6 === 0 && actual.cam) recortar(actual.cam);
    sincronizar();
  },
  despues(r) { pintarMedidor(r); },
  ocultarMedidor() { if (medidor && !medidor.hidden) medidor.hidden = true; },
  // cuántos cuadros se dibujan: en modo teléfono, 30 fijos como en el teléfono
  get fps() { return enTelefono() ? 30 : 0; },
  // naves: ClaEngine usa la versión sencilla del modelo (hasta que lleguen los modelos nuevos)
  nivelNave(d) { return d < 60 ? 0 : 3; }
};
window.ClaEngine = ClaEngine;
// al salir del tema Alter, el medidor se va (aunque la pista no se esté dibujando)
new MutationObserver(() => { if (!ClaEngine.activo) ClaEngine.ocultarMedidor(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
