/* Reproductor Xtreme · Cocina al aire libre (Código hecho por Claude · Idea por DRPIELZ)
   Pancho cocina hamburguesas en una cocinita de patio con techo de lámina: voltea las carnes con dos
   espátulas (una en cada mano), las levanta o las lanza al aire al ritmo de la música, y de rato se
   da la vuelta rápido para armar hamburguesas en la mesa de atrás.
   Los brazos usan cinemática inversa (dos huesos) para que las manos lleguen a donde va cada espátula. */
import * as THREE from '../vendor/three.module.min.js';
import { crearCielo, crearChispas } from './pista.js';
import { bocanada } from './texturas.js';
import { cargaPancho, crearPancho, JUNTAS, cieloEn } from './paseo.js';
import { lienzo, ruido, juntador, cil, caja } from './paseo-arenas.js';
import { crearMundoHormiga } from './cocina-hormigas.js';
import { GLTFLoader } from '../vendor/jsm/loaders/GLTFLoader.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const sst = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const suave = t => t * t * (3 - 2 * t);
const mezclaV = (o, a, b, k) => o.copy(a).lerp(b, k);

/* medidas de la cocina (metros; Pancho mide 1.78) */
const PLANCHA_Y = .925, MESA_Y = .9;                                                         // parrilla del asador y mesa de armar (modelos)
const CARNES = [[-.27, .4], [0, .4], [.27, .4], [-.27, .6], [0, .6], [.27, .6]];      // lugares en la plancha
const MESA_Z = -.55;                                                                          // la mesa de armar, detrás
const ARMAR = V(0, MESA_Y, -.45);
const FUENTES = { panAbajo: V(-.38, MESA_Y, -.5), carne: V(.38, MESA_Y, -.48), queso: V(-.3, MESA_Y, -.74), lechuga: V(.08, MESA_Y, -.78), jitomate: V(.4, MESA_Y, -.74), panArriba: V(-.52, MESA_Y, -.7) };
// qué mano usa en cada capa (1 = izquierda de Pancho; volteado hacia la mesa su izquierda queda en x<0)
const CAPAS = [['panAbajo', 1], ['carne', -1], ['queso', 1], ['lechuga', -1], ['jitomate', -1], ['panArriba', 1]];

/* ---------- piezas de comida ---------- */
const COL_CRUDA = new THREE.Color('#b8606a'), COL_COCIDA = new THREE.Color('#3a1a0a'), COL_QUEMADA = new THREE.Color('#1e0e06');
function colorCoccion(k, out) { return k < 1 ? out.copy(COL_CRUDA).lerp(COL_COCIDA, suave(Math.min(1, k))) : out.copy(COL_COCIDA).lerp(COL_QUEMADA, Math.min(1, (k - 1) * .6)); }
const geoCarne = cil(.062, .064, .02, 20);
function crearCarne() {
  const lado = new THREE.MeshStandardMaterial({ color: '#7a3a22', roughness: .8 }), arriba = new THREE.MeshStandardMaterial({ color: COL_CRUDA.clone(), roughness: .75 }), abajo = new THREE.MeshStandardMaterial({ color: COL_CRUDA.clone(), roughness: .75 });
  const m = new THREE.Mesh(geoCarne, [lado, arriba, abajo]); m.castShadow = true;
  m.userData = { arriba: 0, abajo: 0, lado };
  return m;
}
const MAT = {
  pan: new THREE.MeshStandardMaterial({ color: '#d8903a', roughness: .55 }), panDentro: new THREE.MeshStandardMaterial({ color: '#f2d29a', roughness: .8 }),
  queso: new THREE.MeshStandardMaterial({ color: '#ffbe2a', roughness: .35, emissive: '#ff9a00', emissiveIntensity: .1 }),
  lechuga: new THREE.MeshStandardMaterial({ color: '#62d03c', roughness: .5, side: THREE.DoubleSide }),
  jitomate: new THREE.MeshStandardMaterial({ color: '#e2361e', roughness: .35 }), carne: new THREE.MeshStandardMaterial({ color: '#4a2210', roughness: .8 }),
  ajonjoli: new THREE.MeshStandardMaterial({ color: '#fff2cc', roughness: .5 })
};
const GEO = {
  panAbajo: cil(.068, .064, .028, 20), carne: cil(.064, .064, .02, 20), queso: caja(.12, .006, .12), jitomate: cil(.058, .058, .01, 16),
  panArriba: new THREE.SphereGeometry(.07, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, .62, 1),
  lechuga: (() => { const g = new THREE.CircleGeometry(.078, 24, 0, Math.PI * 2); g.rotateX(-Math.PI / 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z); p.setY(i, Math.sin(Math.atan2(z, x) * 9) * .006 * (r / .078)); } g.computeVertexNormals(); return g; })()
};
const ALTO_CAPA = { panAbajo: .028, carne: .025, queso: .009, lechuga: .008, jitomate: .01, panArriba: .048 };
GEO.panAbajo.translate(0, .014, 0); GEO.carne.translate(0, .01, 0); GEO.queso.translate(0, .003, 0); GEO.jitomate.translate(0, .005, 0);   // todas las piezas con el origen abajo

/* ---------- modelos de DRPIELZ (modelos/cocina/*.glb) ---------- */
const CARGADOR = new GLTFLoader(), CACHE_M = {};
export const modeloCocina = n => CACHE_M[n] || (CACHE_M[n] = CARGADOR.loadAsync('modelos/cocina/' + n + '.glb').then(g => g.scene).catch(() => null));
// la malla del modelo en metros: del ancho (x) o alto (y) pedido, centrada, con la base en y=0 (o el centro)
export function geoDe(esc, { ancho, alto, centro = false, giroX = 0 }) {
  esc.updateMatrixWorld(true); let geo = null, mat = null;
  esc.traverse(o => { if (o.isMesh && !geo) { geo = o.geometry.clone().applyMatrix4(o.matrixWorld); mat = o.material; } });
  if (!geo) return null;
  if (giroX) geo.rotateX(giroX);
  geo.computeBoundingBox(); const b = geo.boundingBox, k = ancho ? ancho / (b.max.x - b.min.x) : alto / (b.max.y - b.min.y);
  geo.translate(-(b.min.x + b.max.x) / 2, centro ? -(b.min.y + b.max.y) / 2 : -b.min.y, -(b.min.z + b.max.z) / 2); geo.scale(k, k, k);
  geo.computeBoundingBox(); geo.computeBoundingSphere();
  return { geo, mat };
}
// piezas de comida con los modelos: pan (arriba y, volteado y más delgado, abajo), carne y queso
const PZ = {};
const piezasListas = Promise.all(['pan-chico', 'carne-chica', 'queso-chico', 'carne'].map(modeloCocina)).then(([pan, carne, queso, carneGrande]) => {
  if (pan) { PZ.panArriba = geoDe(pan, { ancho: .135 }); const a = geoDe(pan, { ancho: .13, giroX: Math.PI }); a.geo.scale(1, .58, 1); a.geo.computeBoundingBox(); PZ.panAbajo = a; }
  if (carne) { PZ.carne = geoDe(carne, { ancho: .125 }); } if (carneGrande) PZ.carneCentro = geoDe(carneGrande, { ancho: .125, centro: true });
  if (queso) PZ.queso = geoDe(queso, { ancho: .12 });
});
// tono de cocción sobre la textura de la carne: cruda (más roja y clara) → dorada → quemada
const TONO_CRUDO = new THREE.Color(1.5, .92, .92), TONO_QUEMADO = new THREE.Color(.5, .44, .4), BLANCO = new THREE.Color(1, 1, 1);
function tonoCoccion(k, out) { return k < 1 ? out.copy(TONO_CRUDO).lerp(BLANCO, suave(Math.min(1, k))) : out.copy(BLANCO).lerp(TONO_QUEMADO, Math.min(1, (k - 1) * .6)); }
function crearPieza(tipo) {
  if (PZ[tipo]) { const m = new THREE.Mesh(PZ[tipo].geo, PZ[tipo].mat); m.castShadow = m.receiveShadow = true; if (tipo === 'queso') m.rotation.y = Math.PI / 4; m.userData.tipo = tipo; return m; }
  const m = new THREE.Mesh(GEO[tipo], MAT[tipo === 'panAbajo' || tipo === 'panArriba' ? 'pan' : tipo]); m.castShadow = true;
  if (tipo === 'queso') m.rotation.y = Math.PI / 4;
  if (tipo === 'panArriba') for (let i = 0; i < 9; i++) { const s = new THREE.Mesh(GEO.ajonjoli || (GEO.ajonjoli = new THREE.SphereGeometry(.006, 6, 4).scale(1.6, .6, 1)), MAT.ajonjoli); const a = i * 2.4, r = .02 + (i % 3) * .015; s.position.set(Math.cos(a) * r, .043 - r * r * 1.6, Math.sin(a) * r); s.rotation.y = a; m.add(s); }
  m.userData.tipo = tipo; return m;
}
// espátula: mango de madera y pala de acero (apunta hacia +z; el agarre está en el origen)
function crearEspatula() {
  const g = new THREE.Group();
  const mango = new THREE.Mesh(caja(.022, .018, .15), new THREE.MeshStandardMaterial({ color: '#6a3a1a', roughness: .6 })); mango.position.z = .02;
  const cuello = new THREE.Mesh(caja(.012, .006, .1), new THREE.MeshStandardMaterial({ color: '#cfd6dc', metalness: .9, roughness: .25 })); cuello.position.set(0, -.012, .14); cuello.rotation.x = .25;
  const pala = new THREE.Mesh(caja(.11, .003, .12), new THREE.MeshStandardMaterial({ color: '#dfe5ea', metalness: .95, roughness: .18 })); pala.position.set(0, -.03, .245);
  g.add(mango, cuello, pala); g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}
let PUNTA = .245, BAJA = -.03;   // centro de la pala respecto al agarre
// la espátula del modelo: 34 cm, la pala hacia +z y el agarre (el mango) en el origen
const espatulaLista = modeloCocina('espatula').then(esc => {
  if (!esc) return null;
  const { geo, mat } = geoDe(esc, { ancho: .34, centro: true });
  geo.rotateY(Math.PI / 2); geo.translate(0, 0, .11); PUNTA = .2; BAJA = 0;
  return { geo, mat };
});

/* ======================= Escena ======================= */
export function crearCocina(ctx) {
  const { Q, renderer } = ctx, sombras = !!Q.sombras;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(50, 16 / 9, .03, 900);
  scene.fog = new THREE.FogExp2(0xbfe8ff, .012);
  const cielo = crearCielo(); cielo.scale.setScalar(.12); scene.add(cielo);
  const sol = new THREE.DirectionalLight(0xffffff, 2.4); scene.add(sol, sol.target);
  if (sombras) { sol.castShadow = true; sol.shadow.mapSize.set(Q.sombras, Q.sombras); const sc = sol.shadow.camera; sc.left = -4.6; sc.right = 4.6; sc.top = 4.6; sc.bottom = -4.6; sc.near = 18; sc.far = 44; sol.shadow.bias = -.0003; sol.shadow.normalBias = .015; sol.shadow.radius = 3; }
  const hemi = new THREE.HemisphereLight(0xcfefff, 0x5a7a3a, 1); scene.add(hemi);
  const rebote = new THREE.DirectionalLight(0xffd8b0, .3); scene.add(rebote, rebote.target);   // luz cálida que rebota del piso y la casa (sin sombra)
  const foco = new THREE.PointLight(0xffc27a, 0, 7, 1.6); foco.position.set(0, 2.15, .1); scene.add(foco);
  const pmrem = new THREE.PMREMGenerator(renderer); let envRT = null, actualizarEnv = true;

  /* ---------- patio, casa y cocinita ---------- */
  const J = juntador(), JP = juntador();
  const patio = new THREE.Group(); scene.add(patio);
  const texPasto = lienzo(256, 256, (c, w, h) => { c.fillStyle = '#4caa34'; c.fillRect(0, 0, w, h); ruido(c, w, h, 2500, ['#3a8a28', '#6ac84a', '#2e7a20', '#88d860'], [1, 3]); }, [30, 30]);
  const pasto = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.MeshStandardMaterial({ map: texPasto, roughness: .95 })); pasto.rotation.x = -Math.PI / 2; pasto.receiveShadow = sombras; patio.add(pasto);
  const texPiso = lienzo(256, 256, (c, w, h) => { c.fillStyle = '#b8b0a4'; c.fillRect(0, 0, w, h); ruido(c, w, h, 1600, ['#a49c90', '#c8c2b8', '#8e877c'], [1, 2.5]); c.strokeStyle = 'rgba(80,70,60,.35)'; c.lineWidth = 2; c.strokeRect(0, 0, w, h); }, [3, 3]);
  const losa = new THREE.Mesh(caja(7, .06, 6.2), new THREE.MeshStandardMaterial({ map: texPiso, roughness: .9 })); losa.position.set(0, .0, -.9); losa.receiveShadow = sombras; patio.add(losa);
  // casa de atrás: pared pintada, ventana, puerta y repisa
  const texPared = lienzo(512, 256, (c, w, h) => { c.fillStyle = '#f0b44a'; c.fillRect(0, 0, w, h); ruido(c, w, h, 900, ['#e8a438', '#f6c460', '#d89a30'], [2, 6]); c.fillStyle = '#c0532a'; c.fillRect(0, h - 26, w, 26); }, [2, 1]);
  const matPared = new THREE.MeshStandardMaterial({ map: texPared, roughness: .9 });
  const matMadera = new THREE.MeshStandardMaterial({ color: '#7a4a24', roughness: .7 }), matMaderaClara = new THREE.MeshStandardMaterial({ color: '#b07a44', roughness: .7 });
  const matVidrio = new THREE.MeshStandardMaterial({ color: '#9ad0f0', roughness: .1, metalness: .3, emissive: '#ffcf7a', emissiveIntensity: 0 });
  // barda de block a los lados y una reja de madera al frente a lo lejos
  const matBlock = new THREE.MeshStandardMaterial({ color: '#cfc8bc', roughness: .95 });
  JP.add(caja(.2, 1.9, 9), matBlock, -5, .95, 1.2); JP.add(caja(.2, 1.9, 9), matBlock, 5, .95, 1.2);
  for (let x = -4.8; x <= 4.8; x += .32) JP.add(caja(.12, 1.2, .04), matMaderaClara, x, .6, 5.6);
  JP.add(caja(9.8, .08, .06), matMadera, 0, .95, 5.62); JP.add(caja(9.8, .08, .06), matMadera, 0, .3, 5.62);
  // plancha: base de ladrillo, placa de acero y lumbre abajo
  const texLadrillo = lienzo(256, 128, (c, w, h) => { c.fillStyle = '#8a8076'; c.fillRect(0, 0, w, h); for (let y = 0, f = 0; y < h; y += 21, f++) for (let x = (f % 2) * -22; x < w; x += 44) { c.fillStyle = ['#b2502e', '#a4462a', '#c05a34', '#9a4026'][(x + y) % 4 === 0 ? 0 : Math.floor(Math.random() * 4)]; c.fillRect(x + 2, y + 2, 40, 17); } }, [2, 2]);
  const matLadrillo = new THREE.MeshStandardMaterial({ map: texLadrillo, roughness: .9 });
  const placa = new THREE.Mesh(caja(1.06, .03, .62), new THREE.MeshStandardMaterial({ color: '#2a2c30', metalness: .8, roughness: .38 })); placa.position.set(0, PLANCHA_Y - .015, .56); placa.visible = false;
  const borde = new THREE.Mesh(caja(1.08, .06, .03), new THREE.MeshStandardMaterial({ color: '#1a1a1c', metalness: .7, roughness: .4 })); borde.visible = false;
  const lumbre = new THREE.Mesh(new THREE.PlaneGeometry(.8, .25), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, .9, .2), transparent: true, opacity: .8, toneMapped: false, blending: THREE.AdditiveBlending, depthWrite: false }));
  lumbre.material.opacity = .35; lumbre.rotation.x = -Math.PI / 2; lumbre.scale.set(1.05, 1.4, 1); lumbre.position.set(0, PLANCHA_Y - .12, .5); scene.add(lumbre);   // brasas debajo de la parrilla
  // tablas para picar, canasta de pan, charola y tazones (las fuentes de cada capa)
  J.add(caja(.32, .02, .24), new THREE.MeshStandardMaterial({ color: '#d8b07a', roughness: .7 }), ARMAR.x, MESA_Y + .01, ARMAR.z);
  const matTazon = new THREE.MeshStandardMaterial({ color: '#2a7ad8', roughness: .3 }), matCanasta = new THREE.MeshStandardMaterial({ color: '#c89a4a', roughness: .8 });
  J.add(cil(.13, .1, .07, 16), matCanasta, FUENTES.panAbajo.x, MESA_Y + .035, FUENTES.panAbajo.z - .04); J.add(caja(.26, .02, .2), new THREE.MeshStandardMaterial({ color: '#cfd6dc', metalness: .7, roughness: .3 }), FUENTES.carne.x, MESA_Y + .01, FUENTES.carne.z);
  for (const k of ['queso', 'lechuga']) J.add(cil(.09, .06, .05, 16), matTazon, FUENTES[k].x, MESA_Y + .025, FUENTES[k].z);
  J.add(caja(.5, .03, .32), new THREE.MeshStandardMaterial({ color: '#f4f2ee', roughness: .3 }), .36, MESA_Y + .015, -1.08);   // platón de las listas
  // mesa de plástico con sillas, hielera y macetas
  JP.add(caja(.6, .4, .38), new THREE.MeshStandardMaterial({ color: '#1e6ad8', roughness: .4 }), -2.3, .2, 1.4); JP.add(caja(.62, .06, .4), new THREE.MeshStandardMaterial({ color: '#f4f4f4' }), -2.3, .42, 1.4);
  const matMaceta = new THREE.MeshStandardMaterial({ color: '#b8562a', roughness: .8 }), matPlanta = new THREE.MeshStandardMaterial({ color: '#2e9a3a', roughness: .7 });
  for (const [x, z, s] of [[-4.4, -2.6, 1.2], [-3.6, -2.8, .9], [4.3, -2.7, 1.1], [3.5, -2.9, .8], [-4.5, 3, 1]]) { JP.add(cil(.2 * s, .14 * s, .32 * s, 12), matMaceta, x, .16 * s, z); JP.add(new THREE.IcosahedronGeometry(.32 * s, 1), matPlanta, x, .5 * s, z); }
  // árboles
  const matTronco = new THREE.MeshStandardMaterial({ color: '#6a4428', roughness: .9 }), matHojas = new THREE.MeshStandardMaterial({ color: '#3aa034', roughness: .8 });
  for (const [x, z, s] of [[-6.5, 4, 1.3], [7, 3, 1.1], [-8, -5, 1.5], [8.5, -6, 1.4], [0, 12, 1.6], [-12, 8, 1.8], [12, 10, 1.7]]) { JP.add(cil(.15 * s, .22 * s, 2.6 * s, 8), matTronco, x, 1.3 * s, z); JP.add(new THREE.IcosahedronGeometry(1.4 * s, 1), matHojas, x, 3 * s, z); JP.add(new THREE.IcosahedronGeometry(1 * s, 1), matHojas, x + .8 * s, 2.6 * s, z + .4); }
  J.mallas(sombras).forEach(m => { m.castShadow = sombras; scene.add(m); });
  JP.mallas(sombras).forEach(m => { m.castShadow = sombras; patio.add(m); });
  // techo de lámina acanalada (un poco oxidada), inclinado hacia atrás
  const texLamina = lienzo(256, 256, (c, w, h) => { c.fillStyle = '#9aa2a8'; c.fillRect(0, 0, w, h); ruido(c, w, h, 260, ['#8a5a3a', '#a86a40', '#b8c0c4', '#7a8288'], [2, 10]); });
  const lamG = new THREE.PlaneGeometry(4, 2.95, 220, 1), lp = lamG.attributes.position;
  for (let i = 0; i < lp.count; i++) lp.setZ(i, Math.sin(lp.getX(i) * Math.PI * 2 / .076) * .014);
  lamG.computeVertexNormals();
  const lamina = new THREE.Mesh(lamG, new THREE.MeshStandardMaterial({ map: texLamina, metalness: .6, roughness: .45, side: THREE.DoubleSide }));
  lamina.visible = false;   // la pérgola de troncos (modelo) es el techo ahora
  // foco colgando y una tira de foquitos de colores
  const matBombilla = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.8, 1.2), toneMapped: false });
  const bombilla = new THREE.Mesh(new THREE.SphereGeometry(.05, 12, 8), matBombilla); bombilla.position.set(0, 2.18, -.1); scene.add(bombilla);
  const cable = new THREE.Mesh(cil(.004, .004, .25, 4), new THREE.MeshStandardMaterial({ color: '#111' })); cable.position.set(0, 2.33, -.1); cable.scale.y = 1.2; scene.add(cable);
  const NF = 34, foquitos = new THREE.InstancedMesh(new THREE.SphereGeometry(.035, 8, 6), new THREE.MeshBasicMaterial({ toneMapped: false }), NF), colFoq = [];
  const dd = new THREE.Object3D();
  const ESQ = [V(-1.85, 2.34, 1.4), V(1.85, 2.34, 1.4), V(1.85, 2.34, -1.6), V(-1.85, 2.34, -1.6)];
  for (let i = 0; i < NF; i++) {
    const t = i / NF * 4, lado = Math.floor(t), k = t - lado, p = mezclaV(V(), ESQ[lado], ESQ[(lado + 1) % 4], k); p.y -= Math.sin(k * Math.PI) * .22;
    dd.position.copy(p); dd.updateMatrix(); foquitos.setMatrixAt(i, dd.matrix);
    colFoq.push(new THREE.Color().setHSL(i * .13 % 1, 1, .55)); foquitos.setColorAt(i, colFoq[i]);
  }
  scene.add(foquitos);
  // radio en la mesa: las bocinas laten con el bajo
  const bocinas = [];

  /* ---------- humo de la plancha y chispas de grasa ---------- */
  const NH = 60, humoPos = new Float32Array(NH * 3), humoDat = [];
  for (let i = 0; i < NH; i++) humoDat.push({ v: -1 });
  const humoGeo = new THREE.BufferGeometry(); humoGeo.setAttribute('position', new THREE.BufferAttribute(humoPos, 3));
  const humo = new THREE.Points(humoGeo, new THREE.PointsMaterial({ map: bocanada(), size: .35, transparent: true, opacity: .32, depthWrite: false, color: '#e8e4de', sizeAttenuation: true })); humo.frustumCulled = false; scene.add(humo);
  const chispas = crearChispas(160); scene.add(chispas.obj);

  /* ---------- comida ---------- */
  const carnes = CARNES.map(([x, z]) => { const c = crearCarne(); c.position.set(x, PLANCHA_Y + .01, z); c.userData.base = V(x, PLANCHA_Y + .01, z); c.userData.ocupada = false; scene.add(c); return c; });
  carnes.forEach(c => { c.userData.abajo = rnd(.35, .9); c.userData.arriba = rnd(.2, .7); });
  // fuentes visibles en la mesa (un poco de cada cosa); se rehacen cuando llegan los modelos
  let fuentesPz = [];
  function armarFuentes() {
    fuentesPz.forEach(p => scene.remove(p)); fuentesPz = [];
    for (const [tipo, n] of [['panAbajo', 3], ['panArriba', 2], ['carne', 4], ['queso', 3], ['lechuga', 3], ['jitomate', 4]]) for (let i = 0; i < n; i++) {
      if (tipo === 'jitomate' && jitomatesM) continue;
      const p = crearPieza(tipo), f = FUENTES[tipo]; p.position.set(f.x + rnd(-.03, .03), f.y + .02 + i * ALTO_CAPA[tipo] * 1.05, f.z + rnd(-.03, .03)); p.rotation.y += rnd(0, 1); scene.add(p); fuentesPz.push(p);
    }
  }
  let jitomatesM = null; armarFuentes();
  let pila = [], alturaPila = 0;                   // la hamburguesa que se está armando
  const listas = [];                               // hamburguesas terminadas en el platón
  const LUGARES = [[.2, -1.01], [.36, -1.01], [.52, -1.01], [.2, -1.15], [.36, -1.15], [.52, -1.15]];

  // una hamburguesa completa (para las hormigas que ya están comiendo al empezar)
  function hamburguesaEntera() {
    const gr = new THREE.Group(); let y = 0;
    for (const [tipo] of CAPAS) { const p = crearPieza(tipo); p.position.y = y; gr.add(p); y += ALTO_CAPA[tipo]; }
    return gr;
  }
  // la hormiga de la fila se lleva la hamburguesa más vieja del platón
  function tomarLista() {
    const l = listas[0]; if (!l || l.some(p => p.userData.mover && p.userData.mover.t < 1)) return null;
    listas.shift(); const gr = new THREE.Group(), b = l[0].position.clone(); gr.position.copy(b);
    l.forEach(p => { scene.remove(p); p.position.sub(b); gr.add(p); }); scene.add(gr); return gr;
  }
  /* ---------- escenarios: el patio de la casa, o Pancho del tamaño de un insecto ---------- */
  let escenario = 'patio', mundoH = null;
  function ponerEscenario(k) {
    if (!k || k === 'auto') k = escenario === 'patio' ? 'hormiga' : 'patio';
    escenario = k === 'hormiga' ? 'hormiga' : 'patio';
    if (escenario === 'hormiga' && !mundoH) { mundoH = crearMundoHormiga(Q, { hamburguesaEntera }); mundoH.grupo.traverse(o => { if (o.isMesh) o.receiveShadow = o.receiveShadow || false; }); scene.add(mundoH.grupo); }
    patio.visible = escenario === 'patio'; if (mundoH) mundoH.grupo.visible = escenario === 'hormiga';
    camPos.set(1e9, 0, 0);
  }

  /* ---------- Pancho ---------- */
  let pancho = null; const esp = { 1: crearEspatula(), [-1]: crearEspatula() }; scene.add(esp[1], esp[-1]);
  cargaPancho.then(() => { if (!pancho) { pancho = crearPancho(sombras); if (pancho) scene.add(pancho); } });

  /* ---------- los modelos de DRPIELZ en su lugar ---------- */
  let vivo = true; const modelos = {};
  // pone un modelo: alto o ancho en metros, girado, con la base en y y su centro (o su frente) en x/z
  function colocar(n, o) {
    return modeloCocina(n).then(esc => {
      if (!esc || !vivo) return null;
      const g = new THREE.Group(), m = o.clonar ? esc.clone(true) : esc; m.rotation.y = o.giro || 0; g.add(m);
      const b = new THREE.Box3().setFromObject(g), t = b.getSize(V());
      const k = o.alto ? o.alto / t.y : o.ancho / t.x; g.scale.set(k * (o.ex || 1), k, k * (o.ez || 1));
      b.setFromObject(g); const c = b.getCenter(V());
      g.position.set((o.x || 0) - c.x, (o.y || 0) - b.min.y, o.frente !== undefined ? o.frente - b.max.z : (o.z || 0) - c.z);
      if (o.ry) { const p = new THREE.Group(); p.position.set(o.x || 0, 0, o.frente !== undefined ? o.frente : o.z || 0); g.position.x -= p.position.x; g.position.z -= p.position.z; p.rotation.y = o.ry; p.add(g); (o.padre || scene).add(p); }
      else (o.padre || scene).add(g);
      g.traverse(x => { if (x.isMesh) { x.castShadow = sombras && o.sombra !== false; x.receiveShadow = sombras; if (x.material) x.material.envMapIntensity = o.env ?? 1; } });
      return g;
    });
  }
  colocar('parrilla', { alto: 1.3, giro: Math.PI, z: .5 }).then(g => modelos.parrilla = g);
  colocar('mesa', { alto: MESA_Y, ex: 1.25, ez: 1.25, z: -.8 }).then(g => modelos.mesa = g);
  colocar('techo', { alto: 2.5, z: -.1 }).then(g => { modelos.techo = g; });
  colocar('casa', { ancho: 10, frente: -3.4, padre: patio, env: .6 });
  colocar('tanque', { alto: .95, x: 1.18, z: -.05, giro: -.4 });
  colocar('radio', { ancho: .3, x: -.48, y: MESA_Y, z: -1.12, giro: .35 }).then(g => modelos.radio = g);
  colocar('coca-600', { alto: .235, x: -.58, y: MESA_Y, z: -.24 }).then(g => modelos.coca = g);
  colocar('mesa-parque', { ancho: 1.76, x: 3, z: 2.2, giro: Math.PI / 2 + .2, padre: patio });
  // tarimas de cocas: dos pilas para dar el ambiente
  for (const [x, z, n, r] of [[-1.55, -1.35, 3, .1], [-1.12, -1.42, 2, -.15], [1.5, -1.3, 2, .3]]) for (let i = 0; i < n; i++) colocar('coca-paquete-chico', { ancho: .42, x, z, y: i * .255, giro: r + (i % 2) * Math.PI, clonar: true, padre: patio });
  // hamburguesas listas (modelo) en una charolita junto al platón, y la pila de jitomates como fuente
  colocar('hamburguesa-chica', { ancho: .13, x: .02, y: MESA_Y + .015, z: -1.12, clonar: true });
  colocar('jitomates', { ancho: .16, x: FUENTES.jitomate.x, y: MESA_Y, z: FUENTES.jitomate.z }).then(g => { if (g) { jitomatesM = g; armarFuentes(); } });
  piezasListas.then(() => {
    if (!vivo) return; armarFuentes();
    if (PZ.carneCentro) for (const c of carnes) { c.geometry = PZ.carneCentro.geo; c.material = PZ.carneCentro.mat.clone(); c.userData.modelo = true; }
  });
  espatulaLista.then(m => { if (!m || !vivo) return; for (const sg of [1, -1]) { const e = esp[sg]; e.clear(); const malla = new THREE.Mesh(m.geo, m.mat); malla.castShadow = sombras; e.add(malla); } });
  let mira = 0, miraObj = 0, giro = null;          // hacia dónde ve (0 = plancha, π = mesa)
  const mano = { 1: { act: null, pala: V(), dir: V(0, -.25, 1).normalize(), incl: 0 }, [-1]: { act: null, pala: V(), dir: V(0, -.25, 1).normalize(), incl: 0 } };
  let modo = 'plancha', vueltasPlancha = 0, metaPlancha = 8, capa = 0;
  let periodo = .5, ultBeat = 0, desdeAccion = 9, ladoSig = 1, latido = 0;
  const cuenta = { volteadas: 0, lanzadas: 0, armadas: 0 };
  let estado = 'Volteando';
  const adelante = f => V(Math.sin(f), 0, Math.cos(f)), derecha = f => V(Math.cos(f), 0, -Math.sin(f));
  // posición de descanso de cada pala (relativa a hacia dónde ve)
  function reposo(sg, out) {
    const f = mira, fw = adelante(f), lf = derecha(f).multiplyScalar(sg);
    if (modo === 'mesa' || giro) return out.set(0, 1.04, 0).addScaledVector(fw, .34).addScaledVector(lf, .2);
    return out.set(0, PLANCHA_Y + .07, 0).addScaledVector(fw, .36).addScaledVector(lf, .22);
  }

  /* ---------- acciones ---------- */
  function libre() { return carnes.filter(c => !c.userData.ocupada); }
  function voltear(sg, lanzar) {
    // escoge la carne más cocida de su lado de la plancha
    const cand = libre().filter(c => Math.sign(c.userData.base.x || sg * 1e-3) === sg || c.userData.base.x === 0);
    if (!cand.length) return false;
    cand.sort((a, b) => b.userData.abajo - a.userData.abajo); const c = cand[Math.random() < .7 ? 0 : Math.floor(Math.random() * cand.length)];
    c.userData.ocupada = true;
    const dur = lanzar ? Math.max(1.05, periodo * 2.2) : Math.min(.85, Math.max(.4, periodo * .95));
    const dir = V(c.userData.base.x - sg * .23, 0, c.userData.base.z).normalize();
    mano[sg].act = { tipo: lanzar ? 'lanzar' : 'voltear', t: 0, dur, carne: c, dir, alto: lanzar ? rnd(.9, 1.5) : .16, vueltas: lanzar ? (Math.random() < .5 ? 1 : 2) : 0, ini: V().copy(mano[sg].pala), suelta: null };
    if (lanzar) { cuenta.lanzadas++; estado = '¡Lanzando!'; } else estado = 'Volteando';
    return true;
  }
  function ponerCapa(sg, tipo) {
    const pieza = crearPieza(tipo); scene.add(pieza); pieza.visible = false;
    mano[sg].act = { tipo: 'capa', t: 0, dur: Math.min(.8, Math.max(.42, periodo * .95)), pieza, fuente: FUENTES[tipo].clone(), ini: V().copy(mano[sg].pala), capa: tipo };
    estado = 'Armando';
  }
  const tmp = V(), tmp2 = V(), eje = V(), q = new THREE.Quaternion(), arriba = V(0, 1, 0);
  function moverMano(sg, dt) {
    const M = mano[sg], a = M.act, rp = reposo(sg, tmp2);
    if (!a) { M.pala.lerp(rp, Math.min(1, dt * 10)); M.incl += (0 - M.incl) * Math.min(1, dt * 8); M.dir.lerp(V(0, -.2, 0).add(adelante(mira)).normalize(), Math.min(1, dt * 8)).normalize(); return; }
    a.t += dt; const p = Math.min(1, a.t / a.dur);
    if (a.tipo === 'voltear' || a.tipo === 'lanzar') {
      const c = a.carne, B = c.userData.base, lan = a.tipo === 'lanzar';
      const pEntra = lan ? .22 : .32, pSube = lan ? .3 : .48;
      M.dir.copy(a.dir).setY(-.28).normalize();
      if (p < pEntra) {                                              // llega por un lado y mete la pala debajo
        const k = suave(p / pEntra); tmp.copy(B).addScaledVector(a.dir, -.07 + .07 * sst(.6, 1, p / pEntra)); tmp.y = PLANCHA_Y + .006 + (1 - sst(.5, 1, p / pEntra)) * .05;
        M.pala.copy(a.ini).lerp(tmp, k); M.incl = -.05;
      } else if (p < pSube) {                                        // la levanta
        const k = suave((p - pEntra) / (pSube - pEntra)); M.pala.copy(B).setY(PLANCHA_Y + .006 + k * (lan ? .22 : .1)); M.incl = -.05 - k * .15;
        c.position.copy(M.pala).y += .012; c.quaternion.identity();
      } else {
        if (!a.suelta) { a.suelta = V().copy(c.position); a.tVuelo = a.t; a.dVuelo = (1 - pSube) * a.dur * (lan ? .92 : .78); if (lan) chispas.emitir(V().copy(c.position), V(0, 1, 0), V(0, -.2, 0), 6, 1); }
        // la carne vuela: arco y giro sobre el eje de lado
        const kv = Math.min(1, (a.t - a.tVuelo) / a.dVuelo);
        c.position.lerpVectors(a.suelta, B, kv); c.position.y += Math.sin(kv * Math.PI) * a.alto * (lan ? 1 : .7) * (lan ? 1 : 1);
        eje.crossVectors(arriba, a.dir).normalize(); q.setFromAxisAngle(eje, -kv * Math.PI * (1 + 2 * a.vueltas)); c.quaternion.copy(q);
        if (kv >= 1 && !a.aterrizo) {
          a.aterrizo = true; c.position.copy(B); c.quaternion.identity();
          const u = c.userData, x = u.arriba; u.arriba = u.abajo; u.abajo = x; cuenta.volteadas++;
          chispas.emitir(V().copy(B).setY(PLANCHA_Y + .02), V(0, 1, 0), V(0, -.25, 0), lan ? 14 : 7, lan ? 1.4 : .9); soplo(B, lan ? 6 : 3);
          c.scale.set(1.12, .7, 1.12);
        }
        // la mano da el tirón y regresa
        const kr = sst(0, 1, (p - pSube) / (1 - pSube)); tmp.copy(B).setY(PLANCHA_Y + .1 + Math.sin(kr * Math.PI) * (lan ? .22 : .08)).addScaledVector(a.dir, -.05 * Math.sin(kr * Math.PI));
        M.pala.copy(tmp).lerp(rp, sst(.35, 1, kr)); M.incl = -.2 - Math.sin(kr * Math.PI) * (lan ? 1.1 : .7);
      }
      if (p >= 1 && (a.aterrizo || !a.suelta)) { if (!a.aterrizo) { c.position.copy(B); c.quaternion.identity(); } c.userData.ocupada = false; M.act = null; }
    } else if (a.tipo === 'capa') {
      const P = a.pieza, src = a.fuente;
      M.dir.copy(adelante(mira)).setY(-.25).normalize();
      const destino = tmp.copy(ARMAR).setY(MESA_Y + .02 + alturaPila);
      if (p < .3) { const k = suave(p / .3); M.pala.copy(a.ini).lerp(V().copy(src).setY(MESA_Y + .03), k); M.incl = 0; }
      else if (p < .78) {                                             // la lleva en la pala con un arquito
        const k = suave((p - .3) / .48); P.visible = true; M.pala.lerpVectors(V().copy(src).setY(MESA_Y + .03), V().copy(destino).setY(destino.y + .02), k); M.pala.y += Math.sin(k * Math.PI) * .14;
        P.position.copy(M.pala).y += .012; M.incl = -.1 * Math.sin(k * Math.PI);
      } else {
        if (!a.puesta) { a.puesta = true; P.position.copy(destino); pila.push(P); alturaPila += ALTO_CAPA[a.capa]; P.scale.set(1.1, .8, 1.1); }
        M.pala.lerp(reposo(sg, tmp2), Math.min(1, dt * 12)); M.incl = -.4 * (1 - (p - .78) / .22);
      }
      if (p >= 1) { if (!a.puesta) { a.puesta = true; P.position.copy(destino); pila.push(P); alturaPila += ALTO_CAPA[a.capa]; } M.act = null; }
    }
  }
  function soplo(p, n) { for (let i = 0, k = 0; i < NH && k < n; i++) if (humoDat[i].v < 0) { humoDat[i] = { v: 1, x: p.x + rnd(-.05, .05), y: p.y + .02, z: p.z + rnd(-.05, .05), vx: rnd(-.03, .03), vy: rnd(.25, .45) }; k++; } }

  /* ---------- pose: cuerpo + brazos con cinemática inversa ---------- */
  const LA = V(JUNTAS.codo[0] - JUNTAS.hombro[0], JUNTAS.codo[1] - JUNTAS.hombro[1], 0).length(), LB = V(JUNTAS.muneca[0] - JUNTAS.codo[0], JUNTAS.muneca[1] - JUNTAS.codo[1], 0).length();
  const S = V(), E = V(), T = V(), U = V(), P2 = V(), d1 = V(), d2 = V(), qPadre = new THREE.Quaternion(), qU = new THREE.Quaternion(), qF = new THREE.Quaternion();
  function ik(L, sg, objetivo, polo) {
    L.brazo.parent.getWorldQuaternion(qPadre); L.brazo.getWorldPosition(S);
    U.subVectors(objetivo, S); let d = U.length(); U.normalize(); d = Math.min(LA + LB - .002, Math.max(Math.abs(LA - LB) + .01, d));
    const x = (LA * LA - LB * LB + d * d) / (2 * d), h = Math.sqrt(Math.max(0, LA * LA - x * x));
    P2.copy(polo).addScaledVector(U, -polo.dot(U)).normalize();
    E.copy(S).addScaledVector(U, x).addScaledVector(P2, h); T.copy(S).addScaledVector(U, d);
    d1.subVectors(E, S).normalize(); d2.subVectors(T, E).normalize();
    qU.setFromUnitVectors(V(sg, 0, 0), d1); L.brazo.quaternion.copy(qPadre).invert().multiply(qU);
    qF.setFromUnitVectors(V(sg, 0, 0), d2); L.ante.quaternion.copy(qU).invert().multiply(qF);
    L.mano.quaternion.identity();
  }
  const muneca = V(), base3 = new THREE.Matrix4(), xr = V(), yr = V();
  function poseEspatula(sg, L) {
    // la pala sigue su punto; el agarre queda en la muñeca
    const M = mano[sg], e = esp[sg];
    L.mano.getWorldPosition(muneca);
    const fz = M.dir; xr.crossVectors(arriba, fz).normalize(); if (xr.lengthSq() < .01) xr.set(1, 0, 0); yr.crossVectors(fz, xr).normalize();
    base3.makeBasis(xr, yr, fz); e.quaternion.setFromRotationMatrix(base3); e.rotateZ(M.incl * sg);
    e.position.copy(muneca);
  }
  function posar(dt, au, t) {
    const u = pancho.userData, P = pancho;
    // girar rápido hacia la mesa o hacia la plancha, con pasitos
    if (giro) { giro.t += dt; const k = suave(Math.min(1, giro.t / giro.dur)); mira = giro.de + (giro.a - giro.de) * k; if (giro.t >= giro.dur) { mira = giro.a; giro = null; } }
    P.position.set(0, 0, 0); P.rotation.set(0, mira, 0);
    const bob = Math.exp(-latido * 7), paso = giro ? Math.sin(giro.t / giro.dur * Math.PI * 3) : 0;
    for (const [L, sg] of [[u.I, 1], [u.D, -1]]) {
      const lev = giro ? Math.max(0, paso * sg) : 0;
      const rod = .14 + bob * .12 + lev * .7;
      L.muslo.rotation.set(-rod * .55 - lev * .35, 0, 0); L.pierna.rotation.set(rod, 0, 0); L.pie.rotation.set(-rod * .45 + lev * .2, 0, 0);
    }
    u.cadera.position.y = u.y0 - .025 - bob * .025; u.cadera.rotation.set(0, 0, Math.sin(t * Math.PI / periodo) * .03);
    // se inclina hacia lo que está haciendo y gira el torso hacia la mano que trabaja
    const activa = mano[1].act ? 1 : mano[-1].act ? -1 : 0;
    u.columna.rotation.set(.2 + (modo === 'mesa' ? .05 : 0), activa * .18, 0); u.pecho.rotation.set(.06, activa * .08, 0);
    u.cuello.rotation.set(-.05 + bob * .12, -activa * .05, 0); u.cabeza.rotation.set(.28, activa * .25 + Math.sin(t * .4) * .05, Math.sin(t * .3) * .04);
    P.updateMatrixWorld(true);
    const f = mira, fw = adelante(f), rt = derecha(f);
    for (const [L, sg] of [[u.I, 1], [u.D, -1]]) {
      const M = mano[sg]; T.copy(M.pala).addScaledVector(M.dir, -PUNTA); T.y -= BAJA * .8;
      const polo = V().copy(rt).multiplyScalar(sg * 1.2).add(V(0, -1, 0)).addScaledVector(fw, -.4);
      ik(L, sg, T, polo);
    }
    P.updateMatrixWorld(true);
    poseEspatula(1, u.I); poseEspatula(-1, u.D);
  }

  /* ---------- cámaras ---------- */
  const SOLO_HORMIGA = ['hormigas', 'fila', 'gigante'];
  const TOMAS = { debug: [99, 99], hormigas: [6, 9], fila: [5, 8], gigante: [6, 9], frente: [6, 9], lado: [6, 9], tercera: [6, 9], cara: [3, 5], zoomCara: [5, 7], orbita: [9, 12], arriba: [6, 8], cerca: [5, 8], plancha: [5, 8], manos: [4, 6], lejos: [6, 9], grua: [6, 9] };
  const ORDEN_TOMAS = Object.keys(TOMAS);
  let modoCam = 'plancha', toma = 'frente', enToma = 0, durToma = 8, ladoCam = 1, previas = [];
  const camPos = V(1e9, 0, 0), camMira = V(), pos = V(), mir = V(), cabeza = V();
  function ponerToma(k) { toma = k; enToma = 0; durToma = rnd(...TOMAS[k]); ladoCam = Math.random() < .5 ? -1 : 1; previas.unshift(k); previas.length = Math.min(3, previas.length); camPos.set(1e9, 0, 0); }
  function elegirToma() { const c = ORDEN_TOMAS.filter(k => !previas.includes(k) && (escenario === 'hormiga' || !SOLO_HORMIGA.includes(k)) && k !== 'debug'); return c[Math.floor(Math.random() * c.length)] || 'frente'; }
  const quiere = k => (window.setting ? window.setting(k) : undefined);

  /* ---------- cielo y luz ---------- */
  let hora = .45, horaVel = .0005;
  function ponerHora(h) { hora = h === 'dia' ? .42 : h === 'atardecer' ? .72 : h === 'noche' ? .9 : h === 'amanecer' ? .25 : [.35, .45, .55, .7, .88][Math.floor(Math.random() * 5)]; actualizarEnv = true; }
  ponerHora(quiere('cHora'));
  function ambiente() {
    const k = cieloEn(hora), u = cielo.material.uniforms;
    u.arriba.value.copy(k.arriba); u.horizonte.value.copy(k.horiz); u.abajo.value.set('#3a7a2a');
    const ang = (hora - .25) * Math.PI * 2; u.solDir.value.set(Math.cos(ang) * .6, Math.sin(ang), -.55).normalize(); u.solCol.value.copy(k.sol); u.solTam.value = 700;
    u.nubeCol.value.set('#ffffff'); u.nubes.value = .35; u.oscuro.value = 0; u.estrellas.value = k.estrellas;
    sol.color.copy(k.sol); sol.intensity = k.luz; hemi.intensity = k.hemi; hemi.color.copy(k.arriba).lerp(new THREE.Color('#ffffff'), .5);
    scene.fog.color.copy(k.horiz); if (escenario === 'hormiga') { scene.fog.color.lerp(new THREE.Color('#9ad08a'), .35); scene.fog.density = .022; } else scene.fog.density = .012;
    const noche = sst(.78, .9, hora) + sst(.2, .1, hora) * (hora < .5 ? 1 : 0);
    sol.position.copy(u.solDir.value).multiplyScalar(30); sol.target.position.set(0, 0, 0);
    rebote.position.set(-u.solDir.value.x * 10, 2, -u.solDir.value.z * 10); rebote.intensity = k.luz * .16; rebote.color.copy(k.sol).lerp(new THREE.Color('#ffcfa0'), .6);
    return noche;
  }
  const lente = { vel: 0, gotas: 0, destello: 0, aberr: .0004, vineta: .22 }, bloom = { fuerza: .2, radio: .5, umbral: .88 };

  /* ---------- marcador ---------- */
  let hud = null, hudT = 0;
  function ponerHud() {
    let lz = null; document.querySelectorAll('canvas[data-vis]').forEach(c => { if (c.offsetWidth > 120 && (!lz || c.offsetWidth * c.offsetHeight > lz.offsetWidth * lz.offsetHeight)) lz = c; });
    const padre = lz && lz.parentElement;
    if (quiere('cocinaHud') === false || !padre) { if (hud) hud.style.display = 'none'; return; }
    if (!hud) { hud = document.createElement('div'); hud.className = 'paseoHud'; hud.innerHTML = '<div class="ph-dist"><span>Volteadas</span><b class="v">0</b></div><div class="ph-dist"><span>Lanzadas</span><b class="l">0</b></div><div class="ph-dist"><span>Armadas</span><b class="a">0</b></div><div class="ph-dist ph-h"><span>Hormigas atendidas</span><b class="h">0</b></div><div class="ph-est"></div>'; }
    if (hud.parentElement !== padre) { if (getComputedStyle(padre).position === 'static') padre.style.position = 'relative'; padre.appendChild(hud); }
    hud.style.display = ''; hud.style.top = (lz.offsetTop + 10) + 'px'; hud.style.right = Math.max(4, padre.clientWidth - lz.offsetLeft - lz.offsetWidth + 12) + 'px';
    hud.querySelector('.v').textContent = cuenta.volteadas; hud.querySelector('.l').textContent = cuenta.lanzadas; hud.querySelector('.a').textContent = cuenta.armadas; hud.querySelector('.ph-h').style.display = escenario === 'hormiga' ? '' : 'none'; hud.querySelector('.h').textContent = cuenta.hormigas || 0;
    hud.querySelector('.ph-est').textContent = giro ? '¡Se voltea!' : estado;
  }

  ponerToma('frente');
  { const e = quiere('cEscenario'); ponerEscenario(e && e !== 'auto' ? e : 'patio'); }
  return {
    scene, cam, tono: true, bloom, lente, expo: .95,
    ao: { fuerza: .9, radio: .28, grosor: 1, exponente: 1.6, muestras: 12 },   // oclusión ambiental: rincones y contactos más oscuros
    get mundo() { return 'Cocina al aire libre'; }, get mundoClave() { return 'cocina:' + escenario; }, get clima() { return 'despejado'; },
    setColores() {},
    irMapa(k, cl, hr) { if (k) ponerEscenario(k); if (hr) ponerHora(hr); },
    onTrack() { ponerHora(quiere('cHora')); const e = quiere('cEscenario'); ponerEscenario(e && e !== 'auto' ? e : 'auto'); },
    get escenario() { return escenario; }, get _mundoH() { return mundoH; },
    set toma(k) { ponerToma(typeof k === 'string' ? k : ORDEN_TOMAS[k % ORDEN_TOMAS.length]); }, get toma() { return toma + ':' + enToma.toFixed(1); }, set _enToma(v) { enToma = v; },
    set _meta(v) { metaPlancha = v; }, get _cuenta() { return Object.assign({ modo, mira }, cuenta); },
    dispose() { vivo = false; if (envRT) envRT.dispose(); pmrem.dispose(); if (hud) hud.remove(); hud = null; },
    update(dt, au, t) {
      // ritmo: tiempo entre golpes (si no hay golpes, un pulso propio)
      latido += dt; desdeAccion += dt;
      let golpe = au.beat;
      if (golpe) { const dtb = t - ultBeat; if (dtb > .25 && dtb < 1.2) periodo += (dtb - periodo) * .3; ultBeat = t; latido = 0; }
      if (!golpe && desdeAccion > periodo * 1.6) golpe = true;
      // cocción de las carnes en la plancha (la cara de abajo)
      for (const c of carnes) {
        const u = c.userData; if (!u.ocupada) u.abajo += dt * .07;
        if (u.modelo) tonoCoccion(u.arriba, c.material.color); else { colorCoccion(u.arriba, c.material[1].color); colorCoccion(u.abajo, c.material[2].color); }
        c.scale.lerp(V(1, 1, 1), Math.min(1, dt * 10));
        if (!u.ocupada && u.arriba > 1.15 && u.abajo > 1.15) { u.arriba = 0; u.abajo = 0; soplo(c.position, 4); }   // ya quedó: sale y entra una cruda
        if (!u.ocupada && Math.random() < dt * (.6 + au.bass * 2)) soplo(c.position, 1);
      }
      // qué hacer en cada golpe
      if (pancho && golpe && !giro) {
        if (modo === 'plancha') {
          if (vueltasPlancha >= metaPlancha && !mano[1].act && !mano[-1].act) { giro = { t: 0, dur: .38, de: mira, a: Math.PI }; modo = 'mesa'; capa = 0; }
          else if (!mano[ladoSig].act) { const lanzar = au.bass > .62 && Math.random() < .4; if (voltear(ladoSig, lanzar)) { vueltasPlancha++; desdeAccion = 0; } ladoSig = -ladoSig; }
          else if (!mano[-ladoSig].act) { if (voltear(-ladoSig, false)) { vueltasPlancha++; desdeAccion = 0; } }
        } else if (modo === 'mesa') {
          if (capa >= CAPAS.length && !mano[1].act && !mano[-1].act) {
            // hamburguesa lista: al platón, y de regreso a la plancha
            if (listas.length >= LUGARES.length) { const viejas = listas.shift(); viejas.forEach(p => scene.remove(p)); }
            const ocupados = new Set(listas.map(l => l.lugar)); let li = 0; while (ocupados.has(li)) li++;
            const lugar = LUGARES[li]; pila.lugar = li;
            const destino = V(lugar[0], MESA_Y + .03, lugar[1]), off = V().copy(destino).sub(ARMAR).setY(.01); pila.forEach(p => { p.userData.mover = { de: V().copy(p.position), a: V().copy(p.position).add(off), t: 0 }; }); listas.push(pila);
            pila = []; alturaPila = 0; cuenta.armadas++;
            giro = { t: 0, dur: .38, de: mira, a: 0 }; modo = 'plancha'; vueltasPlancha = 0; metaPlancha = 6 + Math.floor(Math.random() * 6);
          } else if (capa < CAPAS.length) { const [tipo, sg] = CAPAS[capa]; if (!mano[sg].act) { ponerCapa(sg, tipo); capa++; desdeAccion = 0; } }
        }
      }
      for (const lista of listas) for (const p of lista) { const m = p.userData.mover; if (m && m.t < 1) { m.t = Math.min(1, m.t + dt * 3.5); p.position.lerpVectors(m.de, m.a, suave(m.t)); } }
      for (const p of pila) p.scale.lerp(V(1, 1, 1), Math.min(1, dt * 12));
      moverMano(1, dt); moverMano(-1, dt);
      if (escenario === 'hormiga' && mundoH) cuenta.hormigas = mundoH.actualizar(dt, t, au, tomarLista, Math.exp(-latido * 7));
      if (pancho) posar(dt, au, t);
      // humo y chispas
      for (let i = 0; i < NH; i++) { const h = humoDat[i]; if (h.v < 0) { humoPos[i * 3 + 1] = -99; continue; } h.v -= dt * .5; h.x += h.vx * dt; h.y += h.vy * dt; h.z += dt * .02; humoPos.set([h.x, h.y, h.z], i * 3); }
      humoGeo.attributes.position.needsUpdate = true; chispas.update(dt);
      lumbre.material.opacity = .25 + Math.random() * .12 + au.bass * .15; lumbre.scale.y = 1.25 + Math.random() * .2;
      // radio y foquitos con la música
      if (modelos.radio) { const r = modelos.radio, k = r.userData.k ??= r.scale.y; r.scale.setScalar(k * (1 + au.bass * .04)); }   // la radio late con el bajo
      hora = (hora + dt * horaVel) % 1; const noche = ambiente();
      const kf = .3 + noche * 1.7 + au.pulse * .6;
      for (let i = 0; i < NF; i++) { tmp.set(colFoq[i].r, colFoq[i].g, colFoq[i].b).multiplyScalar(kf * (((i + Math.floor(t * 2)) % 3 === 0) ? 1.4 : 1)); foquitos.setColorAt(i, new THREE.Color(tmp.x, tmp.y, tmp.z)); }
      foquitos.instanceColor.needsUpdate = true;
      foco.intensity = noche * 6; matBombilla.color.setRGB(.6 + noche * 1.8, .5 + noche * 1.4, .35 + noche); matVidrio.emissiveIntensity = noche * 1.4;
      if (actualizarEnv) { actualizarEnv = false; const sk = new THREE.Scene(), cc = cielo.clone(); cc.material = cielo.material; cc.position.set(0, 0, 0); cc.scale.setScalar(1); sk.add(cc); if (envRT) envRT.dispose(); envRT = pmrem.fromScene(sk, 0, .1, 3000); scene.environment = envRT.texture; }
      if (Math.floor(t * 2) !== Math.floor((t - dt) * 2) && Math.random() < .08) actualizarEnv = true;
      hudT -= dt; if (hudT <= 0) { hudT = .1; ponerHud(); }

      /* cámara */
      enToma += dt;
      if (modo !== modoCam) { modoCam = modo; if (['frente', 'cerca', 'manos', 'cara', 'zoomCara'].includes(toma)) camPos.set(1e9, 0, 0); }   // al voltearse, corte directo
      const fija = quiere('cToma');
      if (escenario !== 'hormiga' && SOLO_HORMIGA.includes(toma)) ponerToma(elegirToma());
      if (fija && fija !== 'auto' && TOMAS[fija] && (escenario === 'hormiga' || !SOLO_HORMIGA.includes(fija))) { if (toma !== fija || enToma > durToma + 2) ponerToma(fija); }
      else if (enToma > durToma && (au.beat || enToma > durToma + 2)) ponerToma(elegirToma());
      if (pancho) pancho.userData.cabeza.getWorldPosition(cabeza); else cabeza.set(0, 1.6, 0);
      const fw = adelante(mira), M = mano[mano[1].act ? 1 : -1];
      let fov = 50;
      switch (toma) {
        case 'frente': pos.set(ladoCam * (.4 + Math.sin(enToma * .25) * .5), modo === 'mesa' ? 1.55 : 1.92, 0).addScaledVector(fw, modo === 'mesa' ? 2.1 : 2.5 - enToma * .04); mir.set(0, 1.12, 0).addScaledVector(fw, .2); fov = 46; break;
        case 'lado': pos.set(ladoCam * 2.4, 1.4, .5 + Math.sin(enToma * .3) * .4); mir.set(0, 1.1, .25); fov = 48; break;
        case 'tercera': pos.set(ladoCam * .55, 2.05, -1.25); mir.set(0, PLANCHA_Y, .5); if (modo === 'mesa') { pos.set(ladoCam * .55, 2.05, 1.15); mir.set(0, MESA_Y, -.55); } fov = 55; break;
        case 'cara': pos.copy(cabeza).addScaledVector(fw, .75).add(V(ladoCam * .15, .02, 0)); mir.copy(cabeza); fov = 42; break;
        case 'zoomCara': pos.copy(cabeza).addScaledVector(fw, 2.6).add(V(ladoCam * .3, -.1, 0)); mir.copy(cabeza); fov = 46 - 34 * sst(.4, 4, enToma); break;
        case 'orbita': { const an = enToma * .45 + (ladoCam > 0 ? 0 : Math.PI), rr = 1.1 + 2.3 * sst(0, 7, enToma); pos.set(Math.sin(an) * rr, 1.55 + rr * .15, Math.cos(an) * rr + .2); mir.set(0, 1.05, .2); fov = 52; break; }
        case 'arriba': pos.set(ladoCam * .3, 4.5 + enToma * .2, .6); mir.set(0, .95, .15); fov = 48; break;
        case 'cerca': pos.set(ladoCam * 1.1, modo === 'mesa' ? 1.3 : 1.75, 0).addScaledVector(fw, 1); mir.set(0, 1.05, 0).addScaledVector(fw, .3); fov = 46; break;
        case 'plancha': pos.set(ladoCam * (.62 + Math.sin(enToma * .4) * .12), 1.62, -.42); mir.set(0, PLANCHA_Y + .02, .5); fov = 44; break;
        case 'manos': pos.copy(M.pala).addScaledVector(fw, modo === 'mesa' ? .5 : -.38).add(V(ladoCam * .4, modo === 'mesa' ? .32 : .42, 0)); mir.copy(M.pala); fov = 46; break;
        case 'debug': pos.copy(window.__cd.p); mir.copy(window.__cd.m); fov = 40; break;
        case 'hormigas': pos.set(ladoCam * 1.4 + Math.sin(enToma * .2) * .6, 1.75, 6.6); mir.set(ladoCam * .6, .75, 3); fov = 44; break;
        case 'fila': pos.set(3.9, 1.25, 1.5 + Math.sin(enToma * .3) * .2); mir.set(1.7, .85, -.62); fov = 46; break;
        case 'gigante': pos.set(ladoCam * 2.2, .35, 3.6); mir.set(-ladoCam * 1.5, 5.5, -6); fov = 62; break;
        case 'lejos': pos.set(ladoCam * 3.9, 2.45, 4.9); mir.set(0, 1.15, -.2); fov = 40; break;
        case 'grua': pos.set(ladoCam * (1.5 + enToma * .35), 1.2 + enToma * .5, 2.4 + enToma * .3); mir.set(0, 1.1, 0); fov = 50; break;
      }
      if (camPos.x > 1e8) { camPos.copy(pos); camMira.copy(mir); }
      camPos.lerp(pos, Math.min(1, dt * (toma === 'manos' ? 6 : 4))); camMira.lerp(mir, Math.min(1, dt * 6));
      cam.position.copy(camPos); cam.up.set(0, 1, 0); cam.lookAt(camMira);
      if (toma === 'zoomCara' && enToma > .3) cam.fov = fov; else if (Math.abs(cam.fov - fov) > .1) cam.fov += (fov - cam.fov) * Math.min(1, dt * 3);
      if (modelos.techo) modelos.techo.visible = cam.position.y < 3.2;   // desde arriba se quita la pérgola para ver la parrilla
      cielo.material.uniforms.t.value = t; cielo.position.copy(cam.position);
      bloom.fuerza = .16 + au.pulse * .12 + noche * .25; bloom.umbral = noche > .5 ? .8 : .88;
      lente.destello = au.pulse * .05; lente.vineta = .2 + noche * .15;
    }
  };
}
