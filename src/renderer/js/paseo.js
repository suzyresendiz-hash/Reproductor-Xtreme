/* =============================================================================
   Claudengine 2.0 · Paseo Frutiger Aero

   Un personaje original —"Gotita", una burbuja de cristal con un brote de hoja—
   camina por un camino sin fin entre casas, torres de cristal, campos, molinos y
   burbujas. Cinco mapas, clima (despejado, nublado, lluvia, nieve, arcoíris) y un
   ciclo de día y noche que avanza con la canción. Todo se mueve con la música:
   el paso, el vaivén, las burbujas, las luces y los cortes de cámara.

   El mundo se arma alrededor del personaje: el terreno y el camino se rehacen cada
   tanto y las piezas del decorado que quedan atrás reaparecen adelante.
============================================================================= */
import * as THREE from '../vendor/three.module.min.js';
import { mergeGeometries } from '../vendor/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from '../vendor/jsm/geometries/RoundedBoxGeometry.js';
import { crearCielo, crearChispas } from './pista.js';
import { crearClima } from './clima.js';
import { bocanada, util } from './texturas.js';
import { GLTFLoader } from '../vendor/jsm/loaders/GLTFLoader.js';
import { crearArena } from './paseo-arenas.js';

/* ---------------- Personajes: Pancho (modelo de DRPIELZ) ----------------
   El modelo viene quieto, con los brazos en cruz y sin esqueleto. Aquí se parte en 5 piezas
   (cuerpo, 2 brazos, 2 piernas) con su articulación, y se anima caminando como en los juegos de antes. */
const ALTO_PANCHO = 1.78;
let geoPancho = null, matPancho = null;
export const cargaPancho = new GLTFLoader().loadAsync('modelos/pancho.glb').then(g => {
  g.scene.updateMatrixWorld(true);
  g.scene.traverse(o => { if (o.isMesh && !geoPancho) { geoPancho = o.geometry.clone().applyMatrix4(o.matrixWorld); matPancho = o.material; } });
  if (!geoPancho) return;
  matPancho.side = THREE.DoubleSide;   // al partirlo en piezas quedan bordes abiertos: así no se ve a través
  geoPancho.computeBoundingBox(); const b = geoPancho.boundingBox, e = ALTO_PANCHO / (b.max.y - b.min.y);
  geoPancho.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2); geoPancho.scale(e, e, e);
}).catch(() => {});

// Esqueleto completo (medido sobre el modelo): cadera, columna, pecho, cuello, cabeza,
// hombros, codos, muñecas, caderas, rodillas y tobillos. Pesos suaves en cada articulación: sin cortes.
export const JUNTAS = {
  cadera: [0, .88], columna: [0, 1.02], pecho: [0, 1.18], cuello: [0, 1.40], cabeza: [0, 1.47],
  hombro: [.19, 1.31], codo: [.415, 1.30], muneca: [.55, 1.29],
  muslo: [.12, .88], rodilla: [.14, .47], tobillo: [.15, .08]
};
const sst = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function crearPancho(sombras) {
  if (!geoPancho) return null;
  const g = geoPancho.clone(), P = g.attributes.position, n = P.count, J = JUNTAS;
  const huesos = [], hueso = (nombre, x, y, padre) => {
    const b = new THREE.Bone(); b.name = nombre; b.userData.w = new THREE.Vector3(x, y, 0);
    if (padre) { b.position.copy(b.userData.w).sub(padre.userData.w); padre.add(b); } else b.position.set(x, y, 0);
    huesos.push(b); return b;
  };
  const cadera = hueso('cadera', 0, J.cadera[1]), columna = hueso('columna', 0, J.columna[1], cadera), pecho = hueso('pecho', 0, J.pecho[1], columna);
  const cuello = hueso('cuello', 0, J.cuello[1], pecho), cabeza = hueso('cabeza', 0, J.cabeza[1], cuello);
  const lado = (sg) => {
    const brazo = hueso('brazo', sg * J.hombro[0], J.hombro[1], pecho), ante = hueso('antebrazo', sg * J.codo[0], J.codo[1], brazo), mano = hueso('mano', sg * J.muneca[0], J.muneca[1], ante);
    const muslo = hueso('muslo', sg * J.muslo[0], J.muslo[1], cadera), pierna = hueso('pierna', sg * J.rodilla[0], J.rodilla[1], muslo), pie = hueso('pie', sg * J.tobillo[0], J.tobillo[1], pierna);
    return { brazo, ante, mano, muslo, pierna, pie };
  };
  const I = lado(1), D = lado(-1);
  const id = b => huesos.indexOf(b);
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  for (let v = 0; v < n; v++) {
    const x = P.getX(v), y = P.getY(v), ax = Math.abs(x), L = x > 0 ? I : D, w = new Map();
    const pon = (b, k) => { if (k > 1e-3) w.set(b, (w.get(b) || 0) + k); };
    // tronco por altura
    const tronco = (k) => {
      const a1 = sst(.94, 1.08, y), a2 = sst(1.12, 1.24, y), a3 = sst(1.36, 1.43, y), a4 = sst(1.43, 1.50, y);
      pon(cadera, k * (1 - a1)); pon(columna, k * (a1 - a2)); pon(pecho, k * (a2 - a3)); pon(cuello, k * (a3 - a4)); pon(cabeza, k * a4);
    };
    if (y > 1.12) {
      // brazos: a partir del hombro, a lo largo de x
      const br = sst(.15, .23, ax) * sst(1.12, 1.2, y);
      const e = sst(.38, .45, ax), m = sst(.53, .57, ax);
      pon(L.brazo, br * (1 - e)); pon(L.ante, br * (e - m)); pon(L.mano, br * m);
      tronco(1 - br);
    } else if (y < .98) {
      // piernas: la que corresponde por lado; arriba se mezcla con la cadera
      const pierna = (1 - sst(.82, .98, y)) * (ax < .02 ? .5 + .5 * sst(.62, .55, y) : 1);
      const r = sst(.42, .52, y), t = sst(.06, .11, y);
      pon(L.pie, pierna * (1 - t)); pon(L.pierna, pierna * (t - r)); pon(L.muslo, pierna * r);
      tronco(1 - pierna);
    } else tronco(1);
    const lista = [...w.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4); let tot = 0; lista.forEach(e => tot += e[1]);
    lista.forEach((e, k) => { si[v * 4 + k] = id(e[0]); sw[v * 4 + k] = e[1] / (tot || 1); });
  }
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  const malla = new THREE.SkinnedMesh(g, matPancho); malla.castShadow = !!sombras; malla.frustumCulled = false;
  malla.add(cadera); malla.bind(new THREE.Skeleton(huesos));
  const raiz = new THREE.Group(); raiz.add(malla);
  raiz.userData = { cadera, columna, pecho, cuello, cabeza, I, D, fase: 0, corre: 0, salto: -1, saltoDur: .8, saltoAlto: 1, saltoY: 0, rebote: 1, y0: J.cadera[1], piernaL: J.cadera[1] - J.tobillo[1] };
  animarPancho(raiz, 0, 0, { pulse: 0, beat: false, bass: 0, level: 0 }, 0);
  return raiz;
}
// caminar o trotar con articulaciones: pasos, rodillas, codos, columna, cabeza
function animarPancho(p, dt, vel, au, t) {
  const u = p.userData;
  u.corre += (sst(2.7, 3.7, vel) - u.corre) * Math.min(1, dt * 2); const r = u.corre;
  const zancada = 1.45 + r * .7; u.fase += dt * Math.PI * 2 * vel / zancada;
  const f = u.fase, sn = Math.sin(f), cs = Math.cos(f);
  const A = .36 + r * .22, K = .55 + r * .7, quieto = vel < .05 ? 0 : 1;
  // piernas: muslo adelante/atrás; la rodilla se dobla al pasar la pierna adelante; el pie sigue al suelo
  const pierna = (Lg, ph) => {
    const th = -A * Math.sin(ph) * quieto, rod = (.08 + K * Math.max(0, Math.cos(ph)) ** 1.5) * quieto;
    Lg.muslo.rotation.set(th, 0, 0); Lg.pierna.rotation.set(rod, 0, 0); Lg.pie.rotation.set(-th * .6 - rod * .5, 0, 0);
    return th;
  };
  const a1 = pierna(u.I, f), a2 = pierna(u.D, f + Math.PI);
  // la cadera baja cuando las piernas se abren (así los pies no flotan) y rebota en cada paso
  const baja = u.piernaL * (1 - Math.cos(Math.max(Math.abs(a1), Math.abs(a2))));
  u.cadera.position.y = u.y0 - baja * .9 + Math.abs(cs) * (.012 + r * .03) * quieto;
  u.cadera.rotation.set(0, sn * .12 * quieto, -sn * .04 * quieto);
  // columna: contrarresta el giro de la cadera, se inclina al trotar y con el bajo
  u.columna.rotation.set(.05 + r * .14 + au.bass * .03, -sn * .14 * quieto, sn * .03 * quieto);
  u.pecho.rotation.set(.02, -sn * .06 * quieto, 0);
  // cabeza estable, mira al frente; asiente con los golpes de la música
  u.cabezaNod = Math.max(0, (u.cabezaNod || 0) - dt * 4); if (au.beat) u.cabezaNod = 1;
  u.cuello.rotation.set(-.04 - r * .1 + u.cabezaNod * .12, sn * .1 * quieto, 0);
  u.cabeza.rotation.set(u.cabezaNod * .06, Math.sin(t * .37) * .12, Math.sin(t * .23) * .03);
  // brazos: bajan desde la pose en cruz, se balancean al revés de las piernas y doblan el codo
  const brazo = (L, sg, ph) => {
    const sw = A * (.9 + r * .4) * Math.sin(ph) * quieto, codo = .22 + r * 1.1 + Math.max(0, -Math.sin(ph)) * (.25 + r * .2) * quieto;
    L.brazo.rotation.set(sw, 0, -sg * (1.22 - r * .08));
    L.ante.rotation.set(0, -sg * codo, 0);
    L.mano.rotation.set(0, -sg * .1, -sg * .15);
  };
  brazo(u.I, 1, f); brazo(u.D, -1, f + Math.PI);
  // rebote: en superficies blandas (el pan) cada paso lo levanta un poquito
  u.saltoY = Math.max(0, (u.rebote || 1) - 1) * .14 * Math.abs(cs) * quieto;
  // salto: se agacha, despega con las piernas recogidas y los brazos arriba, y aterriza doblando las rodillas
  if (u.salto >= 0) {
    u.salto += dt; const p = u.salto / u.saltoDur;
    if (p >= 1) { u.salto = -1; return; }
    const w = sst(0, .08, p) * (1 - sst(.9, 1, p)), mx = (a, b) => a + (b - a) * w;
    const aire = p > .2 && p < .8 ? Math.sin(Math.PI * (p - .2) / .6) : 0;
    const agacha = p < .2 ? Math.sin(Math.PI * .5 * p / .2) : p > .8 ? Math.sin(Math.PI * .5 * (1 - p) / .2) : 0;
    for (const [L, sg, k] of [[u.I, 1, 1], [u.D, -1, .85]]) {
      L.muslo.rotation.x = mx(L.muslo.rotation.x, -(.6 * agacha + .95 * aire * k));
      L.pierna.rotation.x = mx(L.pierna.rotation.x, 1.15 * agacha + 1.55 * aire * k);
      L.pie.rotation.x = mx(L.pie.rotation.x, -.5 * agacha + .25 * aire);
      L.brazo.rotation.x = mx(L.brazo.rotation.x, .75 * agacha - 1.2 * aire);
      L.brazo.rotation.z = mx(L.brazo.rotation.z, -sg * (1.22 - .75 * aire));
      L.ante.rotation.y = mx(L.ante.rotation.y, -sg * (.35 + .5 * aire));
    }
    u.cadera.position.y -= w * agacha * .32;
    u.columna.rotation.x = mx(u.columna.rotation.x, .3 * agacha - .08 * aire);
    u.cuello.rotation.x = mx(u.cuello.rotation.x, -.15 * aire);
    u.saltoY += u.saltoAlto * aire;
  }
}

const rnd = (a, b) => a + Math.random() * (b - a);
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mezcla = (a, b, k) => a + (b - a) * k;

/* ---------------- Los mapas ---------------- */
export const MAPAS = {
  pueblo:  { nombre: 'Pueblo burbuja',      pasto: ['#3cb82a', '#7ad84a'], relieve: .6, casas: 1,  torres: .25, arboles: 1,   molinos: .2, flores: 1,   burbujas: 1,   agua: false, globos: .3, barcos: 0,  lejos: 'colinas' },
  ciudad:  { nombre: 'Ciudad de cristal',   pasto: ['#4cc070', '#86e09a'], relieve: .25, casas: .45, torres: 1.4, arboles: .7, molinos: 0,  flores: .5,  burbujas: 1.4, agua: false, globos: .2, barcos: 0,  lejos: 'ciudad' },
  campos:  { nombre: 'Campos de energía',   pasto: ['#5cc020', '#b0e040'], relieve: 1.3, casas: .3, torres: 0,   arboles: .6, molinos: 1.4, flores: 1.6, burbujas: .6, agua: false, globos: 1,  barcos: 0,  lejos: 'colinas' },
  lago:    { nombre: 'Orilla del lago',     pasto: ['#4ec35a', '#9ee27a'], relieve: .5, casas: .7, torres: .2,  arboles: 1,   molinos: .3, flores: .8,  burbujas: 1,   agua: true,  globos: .4, barcos: 1,  lejos: 'colinas' },
  parque:  { nombre: 'Parque del arcoíris', pasto: ['#2fc05a', '#86e070'], relieve: .8, casas: .2, torres: .1,  arboles: 1.6, molinos: .2, flores: 1.4, burbujas: 1.8, agua: false, globos: .6, barcos: 0,  lejos: 'colinas', arcoiris: true },
  hamburguesa: { nombre: 'Hamburguesa gigante', arena: 'hamburguesa', pasto: ['#c8782c', '#e6a554'], relieve: 0, casas: 0, torres: 0, arboles: 0, molinos: 0, flores: 0, burbujas: 0, agua: false, globos: 0, barcos: 0, lejos: 'colinas' },
  ruleta:      { nombre: 'Ruleta del casino',   arena: 'ruleta',      pasto: ['#0d6a36', '#18a048'], relieve: 0, casas: 0, torres: 0, arboles: 0, molinos: 0, flores: 0, burbujas: 0, agua: false, globos: 0, barcos: 0, lejos: 'colinas' },
};
export const ORDEN_MAPAS = Object.keys(MAPAS);
export const CLIMAS_PASEO = ['despejado', 'nublado', 'lluvia', 'nieve', 'arcoiris'];

/* hora del día: 0 = medianoche, .25 amanecer, .5 mediodía, .75 atardecer */
const CIELOS = [
  { h: 0,    arriba: '#040a24', horiz: '#0a1e4a', sol: '#8aa0ff', luz: .12, hemi: .35, estrellas: 1 },
  { h: .22,  arriba: '#1a2a64', horiz: '#ff9a6a', sol: '#ffb07a', luz: .6,  hemi: .55, estrellas: .3 },
  { h: .32,  arriba: '#2a8cff', horiz: '#a8dcff', sol: '#fff2d8', luz: 1.7, hemi: .8,  estrellas: 0 },
  { h: .5,   arriba: '#1478f0', horiz: '#9ad4ff', sol: '#ffffff', luz: 2,   hemi: .85, estrellas: 0 },
  { h: .68,  arriba: '#2a7ae0', horiz: '#ffd898', sol: '#fff0c8', luz: 1.8, hemi: .8,  estrellas: 0 },
  { h: .77,  arriba: '#3a3a8a', horiz: '#ff7a4a', sol: '#ff9a5a', luz: .9,  hemi: .6,  estrellas: .2 },
  { h: .86,  arriba: '#0a1240', horiz: '#2a3a7a', sol: '#9ab0ff', luz: .18, hemi: .4,  estrellas: .85 },
  { h: 1,    arriba: '#040a24', horiz: '#0a1e4a', sol: '#8aa0ff', luz: .12, hemi: .35, estrellas: 1 }
];
export function cieloEn(h) {
  h = ((h % 1) + 1) % 1;
  let i = 0; while (i < CIELOS.length - 2 && CIELOS[i + 1].h < h) i++;
  const a = CIELOS[i], b = CIELOS[i + 1], k = sm(0, 1, (h - a.h) / (b.h - a.h));
  const c = (x, y) => new THREE.Color(x).lerp(new THREE.Color(y), k);
  return { arriba: c(a.arriba, b.arriba), horiz: c(a.horiz, b.horiz), sol: c(a.sol, b.sol), luz: mezcla(a.luz, b.luz, k), hemi: mezcla(a.hemi, b.hemi, k), estrellas: mezcla(a.estrellas, b.estrellas, k) };
}

/* ---------------- Texturas pintadas ---------------- */
function texPasto(c1, c2) {
  const S = 256, cv = util.lienzo(S, S), x = cv.getContext('2d'), n = util.fbm(5, 4, 11);
  const a = new THREE.Color(c1), b = new THREE.Color(c2), k = new THREE.Color(), im = x.createImageData(S, S), d = im.data;
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const v = n(i / S, j / S), o = (j * S + i) * 4; k.copy(a).lerp(b, Math.min(1, Math.max(0, v * 1.4 - .2)));
    const g = .9 + Math.random() * .12; d[o] = k.r * 255 * g; d[o + 1] = k.g * 255 * g; d[o + 2] = k.b * 255 * g; d[o + 3] = 255;
  }
  x.putImageData(im, 0, 0);
  for (let i = 0; i < 900; i++) { x.strokeStyle = `rgba(${Math.random() < .5 ? '40,120,20' : '200,255,140'},.35)`; x.beginPath(); const px = Math.random() * S, py = Math.random() * S; x.moveTo(px, py); x.lineTo(px + rnd(-1.5, 1.5), py - rnd(2, 5)); x.stroke(); }
  return util.tex(cv);
}
function texCamino() {
  const cv = util.lienzo(128, 256), x = cv.getContext('2d');
  x.fillStyle = '#eef4f6'; x.fillRect(0, 0, 128, 256);
  for (let j = 0; j < 256; j += 32) for (let i = (j / 32) % 2 ? -16 : 0; i < 128; i += 32) {
    const g = x.createLinearGradient(i, j, i + 30, j + 30); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#cfdde4');
    x.fillStyle = g; x.beginPath(); x.roundRect(i + 1.5, j + 1.5, 29, 29, 6); x.fill();
  }
  const b = x.createLinearGradient(0, 0, 128, 0); b.addColorStop(0, 'rgba(60,160,60,.9)'); b.addColorStop(.1, 'rgba(60,160,60,0)'); b.addColorStop(.9, 'rgba(60,160,60,0)'); b.addColorStop(1, 'rgba(60,160,60,.9)');
  x.fillStyle = b; x.fillRect(0, 0, 128, 256);
  return util.tex(cv);
}
function texVentanas() {
  const cv = util.lienzo(128, 128), x = cv.getContext('2d');
  x.fillStyle = '#000'; x.fillRect(0, 0, 128, 128);
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { x.fillStyle = Math.random() < .75 ? '#ffd890' : '#ffeec8'; x.beginPath(); x.roundRect(i * 32 + 8, j * 32 + 8, 16, 18, 4); x.fill(); }
  return util.tex(cv);
}
function texArcoiris() {
  const cv = util.lienzo(8, 256), x = cv.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256);
  ['rgba(255,60,60,0)', '#ff3a3a', '#ff9a2a', '#ffe82a', '#4ae04a', '#2ab8ff', '#5a5aff', '#b04aff', 'rgba(176,74,255,0)'].forEach((c, i, a) => g.addColorStop(i / (a.length - 1), c));
  x.fillStyle = g; x.fillRect(0, 0, 8, 256); return util.tex(cv, { rep: false });
}

/* burbuja iridiscente (efecto fresnel, como las de Frutiger Aero) */
function matBurbuja() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, brillo: { value: 1 } },
    vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vec4 p = vec4(position,1.);
      #ifdef USE_INSTANCING
        p = instanceMatrix * p; vN = normalize(mat3(modelViewMatrix) * mat3(instanceMatrix) * normal);
      #else
        vN = normalize(normalMatrix * normal);
      #endif
      vec4 mv = modelViewMatrix * p; vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float t, brillo; varying vec3 vN; varying vec3 vV; void main(){
      float r = 1. - abs(dot(normalize(vN), normalize(vV))); float f = pow(r, 2.2);
      vec3 iri = .55 + .45 * cos(6.2832 * (r * 1.3 + t * .05 + vec3(0., .33, .67)));
      float spec = pow(max(0., dot(reflect(-normalize(vV), normalize(vN)), normalize(vec3(-.4,.7,.6)))), 40.);
      gl_FragColor = vec4(mix(vec3(1.), iri, .75) * brillo + spec, f * .85 + .06 + spec); }`
  });
}

/* ---------------- Gotita: el personaje (diseño original) ---------------- */
function crearGotita() {
  const g = new THREE.Group(), cuerpo = new THREE.Group(); g.add(cuerpo);
  const vidrio = new THREE.MeshPhysicalMaterial({ color: 0x5fd8ff, roughness: .05, metalness: 0, clearcoat: 1, clearcoatRoughness: .04, transparent: true, opacity: .78, envMapIntensity: 1.6 });
  const nucleo = new THREE.MeshStandardMaterial({ color: 0xbff4ff, emissive: 0x2ab8ff, emissiveIntensity: .25, roughness: .3 });
  const blanco = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .25, clearcoat: .8 });
  const negro = new THREE.MeshStandardMaterial({ color: 0x0a1420, roughness: .2 });
  const hoja = new THREE.MeshPhysicalMaterial({ color: 0x5ad83a, roughness: .35, clearcoat: .7, side: THREE.DoubleSide });
  const brillo = new THREE.MeshBasicMaterial({ color: 0xffffff });
  // cuerpo: una gota redonda de cristal con su corazón de luz
  const bola = new THREE.Mesh(new THREE.SphereGeometry(.62, 40, 28), vidrio); bola.scale.set(1, 1.08, .96); bola.position.y = 1.05; bola.castShadow = true; cuerpo.add(bola);
  const cor = new THREE.Mesh(new THREE.SphereGeometry(.32, 24, 16), nucleo); cor.position.set(0, .98, 0); cuerpo.add(cor);
  // visor blanco con dos ojos grandes
  const visor = new THREE.Mesh(new THREE.SphereGeometry(.4, 28, 16, -1.1, 2.2, 1.05, .75), blanco); visor.position.set(0, 1.12, .3); cuerpo.add(visor);
  const ojos = [];
  for (const sx of [-1, 1]) {
    const o = new THREE.Mesh(new THREE.SphereGeometry(.085, 16, 12), negro); o.scale.set(.85, 1.25, .5); o.position.set(sx * .14, 1.17, .64); cuerpo.add(o); ojos.push(o);
    const b = new THREE.Mesh(new THREE.SphereGeometry(.026, 8, 6), brillo); b.position.set(sx * .14 + .025, 1.22, .69); cuerpo.add(b); ojos.push(b);
  }
  // brote de hoja en la cabeza
  const brote = new THREE.Group(); brote.position.set(0, 1.66, 0); cuerpo.add(brote);
  const tallo = new THREE.Mesh(new THREE.CylinderGeometry(.025, .035, .22, 8), hoja); tallo.position.y = .1; brote.add(tallo);
  const forma = new THREE.Shape(); forma.moveTo(0, 0); forma.quadraticCurveTo(.16, .08, .26, 0); forma.quadraticCurveTo(.16, -.08, 0, 0);
  const geoHoja = new THREE.ShapeGeometry(forma, 10);
  for (const sx of [-1, 1]) { const h = new THREE.Mesh(geoHoja, hoja); h.position.set(0, .2, 0); h.rotation.set(0, sx > 0 ? 0 : Math.PI, .5); brote.add(h); }
  // bracitos y piernas con tenis blancos
  const brazos = [], piernas = [];
  for (const sx of [-1, 1]) {
    const hb = new THREE.Group(); hb.position.set(sx * .58, 1.02, 0); cuerpo.add(hb);
    const b = new THREE.Mesh(new THREE.CapsuleGeometry(.075, .22, 6, 10), vidrio); b.position.y = -.16; b.rotation.z = sx * .25; hb.add(b);
    const m = new THREE.Mesh(new THREE.SphereGeometry(.1, 12, 10), blanco); m.position.set(sx * .05, -.33, 0); hb.add(m);
    brazos.push(hb);
    const hp = new THREE.Group(); hp.position.set(sx * .22, .52, 0); g.add(hp);
    const p = new THREE.Mesh(new THREE.CapsuleGeometry(.09, .24, 6, 10), vidrio); p.position.y = -.2; hp.add(p);
    const z = new THREE.Mesh(new THREE.SphereGeometry(.16, 16, 10), blanco); z.scale.set(1, .62, 1.45); z.position.set(0, -.42, .06); z.castShadow = true; hp.add(z);
    piernas.push(hp);
  }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  g.userData = { cuerpo, brazos, piernas, brote, bola, cor, ojos, vidrio, nucleo, fase: 0, salto: 0, parpadeo: 2 };
  return g;
}
function animarGotita(g, dt, paso, au, t) {
  const u = g.userData;
  u.fase += dt * paso * 2.4;
  const s = Math.sin(u.fase), c = Math.cos(u.fase), ab = Math.min(1, paso / 2.6);
  u.piernas[0].rotation.x = s * .7 * ab; u.piernas[1].rotation.x = -s * .7 * ab;
  u.brazos[0].rotation.x = -s * .6 * ab; u.brazos[1].rotation.x = s * .6 * ab;
  u.brazos[0].rotation.z = -.15 - au.treble * .3; u.brazos[1].rotation.z = .15 + au.treble * .3;
  u.salto = Math.max(0, u.salto - dt * 2.6);
  const brinco = Math.sin(Math.min(1, 1 - u.salto) * Math.PI) * (u.salto > 0 ? .55 : 0);
  u.cuerpo.position.y = Math.abs(c) * .07 * ab + brinco + au.bass * .05;
  u.cuerpo.rotation.z = s * .06 * ab; u.cuerpo.rotation.x = .06 * ab;
  u.brote.rotation.z = Math.sin(t * 5 + u.fase) * .25 + au.pulse * .3; u.brote.rotation.x = -c * .15;
  const e = 1 + au.pulse * .05; u.bola.scale.set(e, 1.08 * e, .96 * e);
  u.nucleo.emissiveIntensity = .25 + au.bass * 1.1 + au.pulse * .6;
  // parpadeo
  u.parpadeo -= dt; const ojoY = u.parpadeo < .12 ? .15 : 1.25; if (u.parpadeo < 0) u.parpadeo = rnd(2, 5);
  for (let i = 0; i < u.ojos.length; i += 2) u.ojos[i].scale.y = ojoY;
}

/* ---------------- Geometrías del decorado ---------------- */
function geoCasa(v) {
  // casita ecológica: cuerpo blanco redondeado, techo verde (o cúpula de vidrio), ventanas que se encienden de noche
  const cuerpo = new RoundedBoxGeometry(1, 1, 1, 4, .16).translate(0, .5, 0);   // esquinas redondas y brillantes
  let techo;
  if (v === 0) techo = new THREE.CylinderGeometry(.62, .62, 1.12, 24, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).scale(1, .5, 1).translate(0, 1, 0);
  else if (v === 1) techo = new THREE.SphereGeometry(.68, 24, 12, 0, 6.29, 0, Math.PI / 2).scale(1, .7, 1).translate(0, 1, 0);
  else techo = new RoundedBoxGeometry(1.15, .14, 1.15, 3, .06).translate(0, 1.04, 0);
  const vent = [];
  for (const [x, z, ry] of [[0, .505, 0], [0, -.505, Math.PI], [.505, 0, Math.PI / 2], [-.505, 0, -Math.PI / 2]]) vent.push(new THREE.PlaneGeometry(.62, .42).rotateY(ry).translate(x, .55, z));
  return { cuerpo, techo, vent: mergeGeometries(vent) };
}
function geoTorre() {
  const cuerpo = new THREE.CapsuleGeometry(.5, 1, 8, 28).translate(0, 1, 0);
  const anillos = []; for (let i = 0; i < 4; i++) anillos.push(new THREE.TorusGeometry(.52, .05, 6, 32).rotateX(Math.PI / 2).translate(0, .35 + i * .42, 0));
  const verde = []; for (let i = 0; i < 4; i++) verde.push(new THREE.CylinderGeometry(.56, .54, .07, 28).translate(0, .3 + i * .42, 0));
  return { cuerpo, anillos: mergeGeometries(anillos), verde: mergeGeometries(verde) };
}
function geoArbol() {
  const tronco = new THREE.CylinderGeometry(.08, .13, 1, 8).translate(0, .5, 0);
  const copa = new THREE.IcosahedronGeometry(.62, 2).translate(0, 1.35, 0);
  return { tronco, copa };
}
function geoMolino() {
  const torre = new THREE.CylinderGeometry(.03, .07, 1, 12).translate(0, .5, 0);
  const aspas = mergeGeometries([0, 1, 2].map(i => new THREE.BoxGeometry(.06, .42, .012).translate(0, .22, 0).rotateZ(i * 2.094)));
  const buje = new THREE.SphereGeometry(.05, 12, 8);
  return { torre, aspas, buje };
}
function geoFarola() {
  const poste = new THREE.CylinderGeometry(.035, .05, 1, 8).translate(0, .5, 0);
  const globo = new THREE.SphereGeometry(.12, 16, 10).translate(0, 1.05, 0);
  return { poste, globo };
}
function geoGlobo() {
  const tela = new THREE.SphereGeometry(1, 20, 14).scale(1, 1.2, 1);
  const canasta = new THREE.BoxGeometry(.35, .3, .35).translate(0, -1.75, 0);
  return { tela, canasta };
}
function geoBarco() {
  const casco = new THREE.CylinderGeometry(.5, .25, 2.4, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(Math.PI / 2).scale(1, .6, 1);
  const vela = new THREE.BufferGeometry(); vela.setAttribute('position', new THREE.Float32BufferAttribute([0, .2, -.6, 0, 2.4, -.1, 0, .2, .9], 3)); vela.computeVertexNormals();
  return { casco, vela };
}

/* ======================= El motor del paseo ======================= */
export function crearPaseo(ctx) {
  const { Q, renderer } = ctx, D = Math.max(.5, Q.densidad || .85);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(55, 16 / 9, .1, 5200);
  scene.fog = new THREE.FogExp2(0xbfe8ff, .0026);
  const cielo = crearCielo(); scene.add(cielo);
  const sol = new THREE.DirectionalLight(0xffffff, 2.4); scene.add(sol, sol.target);
  if (Q.sombras) { sol.castShadow = true; sol.shadow.mapSize.set(Q.sombras, Q.sombras); const sc = sol.shadow.camera; sc.left = -28; sc.right = 28; sc.top = 28; sc.bottom = -28; sc.near = 5; sc.far = 400; sol.shadow.bias = -.0005; sol.shadow.normalBias = .05; }
  const hemi = new THREE.HemisphereLight(0xcfefff, 0x4a8a3a, 1); scene.add(hemi);
  const pmrem = new THREE.PMREMGenerator(renderer); let envRT = null;

  /* ---------- camino y terreno ---------- */
  let M = MAPAS.pueblo, mapa = 'pueblo';
  const xCamino = z => Math.sin(z * .0042) * 38 + Math.sin(z * .011 + 1.3) * 9;
  const alturaBase = (x, z) => M.relieve * (Math.sin(x * .013) * Math.cos(z * .011) * 7 + Math.sin((x + z) * .031) * 2.4 + Math.sin(x * .07 - z * .05) * .5);
  const NIVEL_AGUA = -2.6;
  function altura(x, z) { return arena ? arena.suelo(x, z) : alturaMundo(x, z); }
  function alturaMundo(x, z) {
    const xc = xCamino(z), d = x - xc, hc = alturaBase(xc, z);
    let h = mezcla(hc, alturaBase(x, z), sm(4, 14, Math.abs(d)));
    if (M.agua && d < -12) h -= sm(12, 40, -d) * 11;           // el lago a la izquierda del camino
    return h;
  }
  const alturaCamino = z => alturaBase(xCamino(z), z);
  const TS = 760, TN = Math.round(110 + D * 40);
  const terrGeo = new THREE.PlaneGeometry(TS, TS, TN, TN).rotateX(-Math.PI / 2);
  terrGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(terrGeo.attributes.position.count * 3), 3));
  const base0 = Float32Array.from(terrGeo.attributes.position.array);
  const terrMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9 });
  const terreno = new THREE.Mesh(terrGeo, terrMat); terreno.receiveShadow = true; scene.add(terreno);
  const camMat = new THREE.MeshStandardMaterial({ map: texCamino(), roughness: .55, metalness: 0 });
  const NC = 520, caminoGeo = new THREE.BufferGeometry();
  { const pos = new Float32Array((NC + 1) * 2 * 3), uv = new Float32Array((NC + 1) * 2 * 2), idx = [];
    for (let i = 0; i < NC; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    caminoGeo.setIndex(idx); caminoGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); caminoGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); }
  const camino = new THREE.Mesh(caminoGeo, camMat); camino.receiveShadow = true; scene.add(camino);
  const agua = new THREE.Mesh(new THREE.PlaneGeometry(TS, TS).rotateX(-Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: 0x2a9ad8, roughness: .06, metalness: .1, clearcoat: 1, transparent: true, opacity: .82, envMapIntensity: 1.4 }));
  agua.position.y = NIVEL_AGUA; scene.add(agua);
  let centroZ = -1e9;
  function rehacerSuelo(zc) {
    centroZ = zc;
    const p = terrGeo.attributes.position, col = terrGeo.attributes.color, a = new THREE.Color(M.pasto[0]), b = new THREE.Color(M.pasto[1]), k = new THREE.Color(), arena = new THREE.Color('#f2e2b0');
    const xc0 = xCamino(zc);
    for (let i = 0; i < p.count; i++) {
      const x = base0[i * 3] + xc0, z = base0[i * 3 + 2] + zc, h = altura(x, z); p.setXYZ(i, x, h, z);
      const n = Math.sin(x * .05) * Math.cos(z * .045) * .5 + .5 + Math.sin(x * .21 + z * .17) * .12;
      k.copy(a).lerp(b, Math.min(1, Math.max(0, n)));
      if (M.agua && h < NIVEL_AGUA + 1.4) k.lerp(arena, sm(NIVEL_AGUA + 1.4, NIVEL_AGUA + .2, h));
      col.setXYZ(i, k.r, k.g, k.b);
    }
    p.needsUpdate = true; col.needsUpdate = true; terrGeo.computeVertexNormals(); terrGeo.computeBoundingSphere();
    // camino: una cinta de piedra clara que sigue el terreno
    const cp = caminoGeo.attributes.position, cu = caminoGeo.attributes.uv, z0 = zc - TS * .45, paso = TS * .9 / NC;
    for (let i = 0; i <= NC; i++) {
      const z = z0 + i * paso, x = xCamino(z), dx = (xCamino(z + 1) - x), l = Math.hypot(dx, 1), nx = 1 / l, nz = -dx / l, y = alturaCamino(z) + .06, w = 1.7;
      cp.setXYZ(i * 2, x - nx * w, y, z - nz * w); cp.setXYZ(i * 2 + 1, x + nx * w, y, z + nz * w);
      cu.setXY(i * 2, 0, z / 3.4); cu.setXY(i * 2 + 1, 1, z / 3.4);
    }
    cp.needsUpdate = true; cu.needsUpdate = true; caminoGeo.computeVertexNormals(); caminoGeo.computeBoundingSphere();
    agua.position.x = xc0; agua.position.z = zc; agua.visible = !!M.agua;
  }

  /* ---------- el decorado: piezas que se reciclan a lo largo del camino ---------- */
  const VENTANA = { atras: 140, adelante: 600 };
  const tipos = [];
  // un tipo de pieza: varias partes (geometría + material) que comparten la misma posición
  function tipo(nombre, partes, n, colocar, opc = {}) {
    const ims = partes.map(([g, m, sombra]) => { const im = new THREE.InstancedMesh(g, m, Math.max(1, n)); im.castShadow = !!sombra && !!Q.sombras; im.receiveShadow = true; im.frustumCulled = false; scene.add(im); return im; });
    const T = { nombre, ims, n, colocar, slots: [], opc, d: new THREE.Object3D() };
    for (let i = 0; i < n; i++) T.slots.push({ s: 0, x: 0, y: 0, z: 0, esc: 1, rot: 0, dat: {} });
    tipos.push(T); return T;
  }
  function ponerSlot(T, i, s) {
    const sl = T.slots[i]; sl.s = s;
    if (!T.colocar(sl, s)) { sl.esc = 0; }
    const d = T.d; d.position.set(sl.x, sl.y, sl.z); d.rotation.set(0, sl.rot, 0); d.scale.set(sl.esc * (sl.sx || 1), sl.esc * (sl.sy || 1), sl.esc * (sl.sz || 1)); d.updateMatrix();
    T.ims.forEach((im, k) => { im.setMatrixAt(i, d.matrix); if (sl.color && k === (T.opc.parteColor ?? 0)) im.setColorAt(i, sl.color); });
  }
  function repartir(T, s0) { const tramo = VENTANA.atras + VENTANA.adelante; for (let i = 0; i < T.n; i++) ponerSlot(T, i, s0 - VENTANA.atras + (i + Math.random()) * tramo / Math.max(1, T.n)); T.ims.forEach(im => { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }); }
  // posición a un lado del camino (sin pisarlo)
  function aUnLado(sl, s, dmin, dmax, lado = Math.random() < .5 ? -1 : 1) {
    const z = s, xc = xCamino(z), d = rnd(dmin, dmax) * lado;
    if (M.agua && lado < 0 && dmin > 9) return false;          // del lado del lago no se construye
    sl.x = xc + d; sl.z = z; sl.y = altura(sl.x, z); sl.rot = rnd(0, 6.28); return true;
  }
  const C = c => new THREE.Color(c);
  const blanco = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .3, clearcoat: .6 });
  const verdeTecho = new THREE.MeshStandardMaterial({ color: 0x5ad83a, roughness: .7 });
  const vidrioAzul = new THREE.MeshPhysicalMaterial({ color: 0x8adfff, roughness: .04, metalness: .15, clearcoat: 1, transparent: true, opacity: .62, envMapIntensity: 1.8 });
  const ventMat = new THREE.MeshStandardMaterial({ color: 0x3a6a8a, map: texVentanas(), emissive: 0xffc870, emissiveMap: texVentanas(), emissiveIntensity: 0, roughness: .2 });
  const cromo = new THREE.MeshStandardMaterial({ color: 0xe8eef2, metalness: .8, roughness: .2 });
  const tronco = new THREE.MeshStandardMaterial({ color: 0x8a6a4a, roughness: .9 });
  const copaMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .35, clearcoat: .8 });
  const flor = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .5, emissive: 0x000000 });
  const globoLuz = new THREE.MeshBasicMaterial({ color: 0xfff4d8, toneMapped: false });
  const telaGlobo = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .4, clearcoat: .5 });
  const COPAS = ['#5ad83a', '#7ae04a', '#3ac860', '#9ae85a', '#4ad8a0'], FLORES = ['#ff5aa8', '#ffd23a', '#ffffff', '#ff7a3a', '#a07aff', '#5ad8ff'], GLOBOS = ['#ff5a7a', '#ffd23a', '#5ad8ff', '#7ae04a', '#ff9a3a'];
  const CASAS = [0, 1, 2].map(v => { const g = geoCasa(v); return tipo('casa' + v, [[g.cuerpo, blanco, 1], [g.techo, v === 1 ? vidrioAzul : verdeTecho, 1], [g.vent, ventMat, 0]], Math.round(10 * D), (sl, s) => {
    if (Math.random() > M.casas) return false;
    if (!aUnLado(sl, s, 9, 26)) return false; sl.esc = rnd(4, 6.5); sl.sx = rnd(1, 1.5); sl.sy = rnd(.8, 1.3); sl.rot = Math.atan2(xCamino(s) - sl.x, 0) + rnd(-.3, .3); return true; }); });
  const tg = geoTorre();
  const TORRES = tipo('torre', [[tg.cuerpo, vidrioAzul, 1], [tg.anillos, cromo, 0], [tg.verde, verdeTecho, 0]], Math.round(14 * D), (sl, s) => {
    if (Math.random() > M.torres * .7) return false;
    if (!aUnLado(sl, s, 30, 120)) return false; sl.esc = rnd(14, 26); sl.sy = rnd(1.6, 3.6); return true; });
  const ag = geoArbol();
  const ARBOLES = tipo('arbol', [[ag.copa, copaMat, 1], [ag.tronco, tronco, 1]], Math.round(70 * D), (sl, s) => {
    if (Math.random() > Math.min(1, M.arboles * .8)) return false;
    if (!aUnLado(sl, s, 4.5, 60)) return false; sl.esc = rnd(2.2, 4.8); sl.color = C(COPAS[Math.floor(Math.random() * COPAS.length)]).multiplyScalar(rnd(.85, 1.1)); return true; }, { parteColor: 0 });
  const mg = geoMolino();
  const MOLINOS = tipo('molino', [[mg.torre, blanco, 1], [mg.buje, blanco, 0]], Math.round(10 * D), (sl, s) => {
    if (Math.random() > M.molinos * .6) return false;
    if (!aUnLado(sl, s, 40, 160)) return false; sl.esc = rnd(26, 42); sl.rot = 0; return true; });
  const aspasM = new THREE.InstancedMesh(mg.aspas, blanco, MOLINOS.n); aspasM.frustumCulled = false; aspasM.castShadow = !!Q.sombras; scene.add(aspasM);
  const fg = geoFarola();
  const FAROLAS = tipo('farola', [[fg.poste, blanco, 1], [fg.globo, globoLuz, 0]], Math.round(26 * D), (sl, s) => {
    if (M === MAPAS.campos && Math.random() < .6) return false;
    const lado = (Math.floor(s / 22) % 2) ? 1 : -1; sl.x = xCamino(s) + lado * 2.5; sl.z = s; sl.y = alturaCamino(s); sl.esc = 2.8; sl.sx = .7; sl.sz = .7; sl.rot = 0; return true; });
  const FLORES_T = tipo('flor', [[new THREE.SphereGeometry(.12, 8, 6).translate(0, .14, 0), flor, 0]], Math.round(420 * D), (sl, s) => {
    if (Math.random() > Math.min(1, M.flores * .7)) return false;
    if (!aUnLado(sl, s, 2.2, 22)) return false; sl.esc = rnd(.7, 1.6); sl.color = C(FLORES[Math.floor(Math.random() * FLORES.length)]); return true; }, { parteColor: 0 });
  const gg = geoGlobo();
  const GLOBOS_T = tipo('globo', [[gg.tela, telaGlobo, 0], [gg.canasta, tronco, 0]], 6, (sl, s) => {
    if (Math.random() > M.globos) return false;
    if (!aUnLado(sl, s, 40, 200)) return false; sl.y = altura(sl.x, sl.z) + rnd(30, 80); sl.esc = rnd(4, 7); sl.color = C(GLOBOS[Math.floor(Math.random() * GLOBOS.length)]); sl.dat.y0 = sl.y; return true; }, { parteColor: 0 });
  const bg = geoBarco();
  const BARCOS = tipo('barco', [[bg.casco, blanco, 0], [bg.vela, new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide, roughness: .6 }), 0]], 6, (sl, s) => {
    if (!M.agua || Math.random() > M.barcos) return false;
    sl.x = xCamino(s) - rnd(55, 160); sl.z = s; sl.y = NIVEL_AGUA + .1; sl.esc = rnd(2, 3.4); sl.rot = rnd(0, 6.28); sl.dat.y0 = sl.y; return true; });
  // burbujas iridiscentes que flotan y laten con la música
  const mB = matBurbuja();
  const BURBUJAS = tipo('burbuja', [[new THREE.SphereGeometry(1, 28, 18), mB, 0]], Math.round(90 * D), (sl, s) => {
    if (Math.random() > Math.min(1, M.burbujas * .6)) return false;
    const lado = Math.random() < .5 ? -1 : 1; sl.x = xCamino(s) + lado * rnd(1.5, 40); sl.z = s; sl.dat.y0 = altura(sl.x, s) + rnd(1.2, 22); sl.y = sl.dat.y0; sl.esc = rnd(.3, 2.2) * (Math.random() < .15 ? 2.5 : 1); sl.dat.f = rnd(0, 6); sl.dat.v = rnd(.3, 1); return true; });
  BURBUJAS.ims[0].renderOrder = 3;

  // arcoíris
  const arco = new THREE.Mesh(new THREE.TorusGeometry(260, 22, 4, 64, Math.PI), new THREE.MeshBasicMaterial({ map: texArcoiris(), transparent: true, opacity: 0, depthWrite: false, fog: false, side: THREE.DoubleSide, toneMapped: false }));
  { const uv = arco.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, .5, uv.getY(i)); }
  arco.renderOrder = -1; scene.add(arco);
  // colinas y ciudad a lo lejos: un anillo que acompaña a la cámara
  const lejos = new THREE.Group(); scene.add(lejos);
  const colinasMat = new THREE.MeshStandardMaterial({ color: 0x7ab890, roughness: 1, flatShading: true, fog: true });
  for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283, r = rnd(1100, 1500), h = rnd(90, 260); const m = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8, 0, 6.29, 0, Math.PI / 2), colinasMat); m.scale.set(rnd(180, 360), h, rnd(180, 360)); m.position.set(Math.cos(a) * r, -40, Math.sin(a) * r); m.userData.colina = true; lejos.add(m); }
  const skyMat = new THREE.MeshPhysicalMaterial({ color: 0x9adfff, roughness: .1, metalness: .2, transparent: true, opacity: .7 });
  for (let i = 0; i < 34; i++) { const a = rnd(0, 6.283), r = rnd(900, 1300), h = rnd(120, 420); const m = new THREE.Mesh(new THREE.CapsuleGeometry(1, 1, 4, 12), skyMat); m.scale.set(rnd(18, 40), h / 2, rnd(18, 40)); m.position.set(Math.cos(a) * r, h / 2 - 30, Math.sin(a) * r); m.userData.ciudad = true; lejos.add(m); }
  // nubes
  const nubeTex = bocanada(), nubes = [];
  for (let i = 0; i < 22; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: nubeTex, color: 0xffffff, transparent: true, opacity: .85, depthWrite: false, fog: false })); s.userData = { a: rnd(0, 6.28), r: rnd(250, 900), h: rnd(110, 220) }; s.scale.set(rnd(140, 260), rnd(50, 90), 1); scene.add(s); nubes.push(s); }
  // luciérnagas (noche) y mariposas (día)
  const NL = 90, lucesGeo = new THREE.BufferGeometry(), lucesPos = new Float32Array(NL * 3), lucesDat = [];
  lucesGeo.setAttribute('position', new THREE.BufferAttribute(lucesPos, 3));
  for (let i = 0; i < NL; i++) lucesDat.push({ x: rnd(-30, 30), y: rnd(.5, 6), z: rnd(-30, 60), f: rnd(0, 6) });
  const lucesMat = new THREE.PointsMaterial({ size: .5, map: ctx.brillo, color: 0xd8ff7a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const luces = new THREE.Points(lucesGeo, lucesMat); luces.frustumCulled = false; scene.add(luces);
  // luz de las farolas de noche: puntos brillantes sobre los globos
  const halosGeo = new THREE.BufferGeometry(), halosPos = new Float32Array(FAROLAS.n * 3); halosGeo.setAttribute('position', new THREE.BufferAttribute(halosPos, 3));
  const halos = new THREE.Points(halosGeo, new THREE.PointsMaterial({ size: 4, map: ctx.brillo, color: 0xffe2a0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  halos.frustumCulled = false; scene.add(halos);
  // destellos al ritmo (burbujas que revientan)
  const chispas = crearChispas(400); scene.add(chispas.obj);
  // el clima: lluvia y nieve del motor
  const clima = crearClima(Math.round((Q.lluvia || 3500) * .7)); scene.add(clima.grupo);

  /* ---------- Gotita ---------- */
  const gotita = crearGotita(); scene.add(gotita);
  // todo lo del mundo abierto (se oculta dentro de una arena)
  const mundo = scene.children.filter(o => ![sol, sol.target, hemi, chispas.obj, gotita].includes(o));
  let arena = null; const arenas = {};
  // datos del recorrido: velocidad (km/h) y distancia de la canción
  let distancia = 0, sprint = 0, saltoEspera = 3, hud = null, hudT = 0;
  function ponerHud(kmh) {
    // la escena 3D se copia al lienzo del visualizador que se ve: el más grande visible
    let lz = null; document.querySelectorAll('canvas[data-vis]').forEach(c => { if (c.offsetWidth > 120 && (!lz || c.offsetWidth * c.offsetHeight > lz.offsetWidth * lz.offsetHeight)) lz = c; });
    const quiereHud = quiere('paseoHud') !== false, padre = lz && lz.parentElement;
    if (!quiereHud || !padre) { if (hud) hud.style.display = 'none'; return; }
    if (!hud) {
      hud = document.createElement('div'); hud.className = 'paseoHud';
      hud.innerHTML = '<div class="ph-vel"><b>0</b><small>km/h</small></div><div class="ph-dist"><span>Recorrido</span><b>0 m</b></div><div class="ph-est"></div>';
    }
    if (hud.parentElement !== padre) { if (getComputedStyle(padre).position === 'static') padre.style.position = 'relative'; padre.appendChild(hud); }
    hud.style.display = ''; hud.style.top = (lz.offsetTop + 10) + 'px'; hud.style.right = Math.max(4, padre.clientWidth - lz.offsetLeft - lz.offsetWidth + 12) + 'px';
    hud.querySelector('.ph-vel b').textContent = kmh.toFixed(1);
    hud.querySelector('.ph-dist b').textContent = distancia < 1000 ? Math.floor(distancia) + ' m' : (distancia / 1000).toFixed(2) + ' km';
    const u = pancho && pancho.visible ? pancho.userData : null;
    hud.querySelector('.ph-est').textContent = u && u.salto >= 0 ? '¡Salto!' : sprint > 0 ? '¡Corriendo!' : kmh > 11 ? 'Trotando' : 'Caminando';
  }
  // personajes (Opciones › Paseo Frutiger Aero › Personajes): Pancho reemplaza a Gotita
  let pancho = null;
  const ponerPancho = () => { if (pancho || !geoPancho) return; pancho = crearPancho(Q.sombras); if (pancho) { pancho.visible = false; scene.add(pancho); } };
  ponerPancho(); cargaPancho.then(ponerPancho);
  const quiere = k => (window.setting ? window.setting(k) : undefined);
  let s = 0, velPaseo = 2.2;

  /* ---------- mapa, clima y hora por canción ---------- */
  let climaAct = 'despejado', hora = .45, horaVel = .0006, arcoAlfa = 0;
  function ponerMapa(k, cl, hr) {
    mapa = MAPAS[k] ? k : ORDEN_MAPAS[Math.floor(Math.random() * ORDEN_MAPAS.length)]; M = MAPAS[mapa];
    if (arena) arena.grupo.visible = false;
    arena = M.arena ? (arenas[M.arena] || (arenas[M.arena] = crearArena(M.arena, Q))) : null;
    if (arena && !arena.grupo.parent) scene.add(arena.grupo);
    if (arena) arena.grupo.visible = true;
    mundo.forEach(o => { o.visible = !arena; });
    scene.background = arena ? arena.fondo : null;
    if (arena) { climaAct = 'despejado'; clima.poner('despejado'); hora = .45; actualizarEnv = true; camPos.set(1e9, 0, 0); return; }
    climaAct = CLIMAS_PASEO.includes(cl) ? cl : (Math.random() < .5 ? 'despejado' : CLIMAS_PASEO[Math.floor(Math.random() * CLIMAS_PASEO.length)]);
    hora = hr === 'dia' ? .42 : hr === 'atardecer' ? .7 : hr === 'noche' ? .9 : hr === 'amanecer' ? .24 : [.3, .45, .55, .7, .88][Math.floor(Math.random() * 5)];
    clima.poner(climaAct === 'lluvia' ? 'lluvia' : climaAct === 'nieve' ? 'nieve' : climaAct === 'nublado' ? 'nublado' : 'despejado');
    lejos.children.forEach(m => { m.visible = m.userData.ciudad ? M.lejos === 'ciudad' || Math.random() < .25 : true; });
    colinasMat.color.set(M.pasto[0]).lerp(new THREE.Color('#9ac8e8'), .55);
    rehacerSuelo(s + 200);
    for (const T of tipos) repartir(T, s);
    for (let i = 0; i < MOLINOS.n; i++) aspasM.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0));
    terrMat.roughness = climaAct === 'lluvia' ? .45 : .9; camMat.roughness = climaAct === 'lluvia' ? .2 : .55;
    actualizarEnv = true;
  }
  let actualizarEnv = true;
  function ambiente() {
    const k = cieloEn(hora), nub = climaAct === 'nublado' ? .85 : climaAct === 'lluvia' ? 1 : climaAct === 'nieve' ? .9 : .32;
    const gris = new THREE.Color(climaAct === 'nieve' ? '#dfe8f2' : '#8a96a4'), osc = climaAct === 'lluvia' ? .55 : climaAct === 'nublado' ? .3 : climaAct === 'nieve' ? .35 : 0;
    const u = cielo.material.uniforms;
    u.arriba.value.copy(k.arriba).lerp(gris, osc); u.horizonte.value.copy(k.horiz).lerp(gris, osc * .8); u.abajo.value.set(M.pasto[0]).multiplyScalar(.6);
    const ang = (hora - .25) * Math.PI * 2;                    // el sol sale a las .25 y se pone a las .75
    u.solDir.value.set(Math.cos(ang) * .6, Math.sin(ang), -.55).normalize(); u.solCol.value.copy(k.sol); u.solTam.value = 700;
    u.nubeCol.value.set('#ffffff').lerp(gris, osc); u.nubes.value = nub; u.oscuro.value = osc; u.estrellas.value = k.estrellas * (1 - osc);
    sol.color.copy(k.sol); sol.intensity = k.luz * (1 - osc * .6); hemi.intensity = k.hemi * (1 - osc * .3);
    hemi.color.copy(k.arriba).lerp(new THREE.Color('#ffffff'), .5); hemi.groundColor.set(M.pasto[0]).multiplyScalar(.5);
    scene.fog.color.copy(k.horiz).lerp(gris, osc); scene.fog.density = .0011 + osc * .003 + (climaAct === 'nieve' ? .002 : 0);
    const noche = sm(.78, .9, hora) + sm(.2, .1, hora) * (hora < .5 ? 1 : 0);
    ventMat.emissiveIntensity = noche * 1.6; lucesMat.opacity = noche; halos.visible = noche > .05; halos.material.opacity = noche;
    nubes.forEach(n => n.material.color.copy(k.horiz).lerp(new THREE.Color('#ffffff'), .6).lerp(gris, osc));
    return { noche, osc };
  }

  /* ---------- cámaras ---------- */
  const TOMAS = { lado: [7, 11], detras: [6, 10], frente: [5, 8], grua: [6, 9], lejos: [6, 9], cara: [3, 5],
    zoomCara: [5, 7], orbita: [9, 12], tercera: [7, 10], arriba: [6, 9], cerca: [5, 8] };
  const ORDEN_TOMAS = Object.keys(TOMAS);
  let toma = 'lado', enToma = 0, durToma = 8, ladoCam = 1, fijo = new THREE.Vector3(), previas = [];
  const pos = new THREE.Vector3(), mira = new THREE.Vector3(), dir = new THREE.Vector3(), der = new THREE.Vector3(), camPos = new THREE.Vector3(), camMira = new THREE.Vector3();
  function ponerToma(k) {
    toma = k; enToma = 0; durToma = rnd(...TOMAS[k]); ladoCam = Math.random() < .5 ? -1 : 1; previas.unshift(k); previas.length = Math.min(3, previas.length);
    if (k === 'lejos' && arena) { fijo.copy(arena.recta ? arena.lejos(s, ladoCam) : arena.lejos(s / arena.R(0) + 1.1, arena.R(0))); }
    else if (k === 'lejos') { const z = s + rnd(28, 45); fijo.set(xCamino(z) + ladoCam * rnd(14, 22), 0, z); fijo.y = altura(fijo.x, z) + rnd(3, 7); }
    camPos.set(1e9, 0, 0);                                     // corte directo: sin deslizarse desde la toma anterior
  }
  function elegirToma() { const c = ORDEN_TOMAS.filter(k => !previas.includes(k)); return c[Math.floor(Math.random() * c.length)] || 'lado'; }

  const lente = { vel: 0, gotas: 0, destello: 0, aberr: .0004, vineta: .22 };
  const bloom = { fuerza: .22, radio: .5, umbral: .9 };
  ponerMapa(ctx.pref && ctx.pref().mapa, ctx.pref && ctx.pref().clima, ctx.pref && ctx.pref().hora);
  ponerToma('lado');

  return {
    scene, cam, tono: true, bloom, lente, expo: .92,
    get mundo() { return M.nombre; }, get mundoClave() { return 'paseo:' + mapa; }, get clima() { return climaAct; },
    setColores() {},
    irMapa(k, cl, hr) { ponerMapa(k, cl, hr); },
    onTrack() {
      const p = ctx.pref ? ctx.pref() : {}; distancia = 0;
      const sig = p.mapa && MAPAS[p.mapa] ? p.mapa : ORDEN_MAPAS[(ORDEN_MAPAS.indexOf(mapa) + 1) % ORDEN_MAPAS.length];
      ponerMapa(sig, p.clima, p.hora);
    },
    set toma(k) { ponerToma(typeof k === 'string' ? k : ORDEN_TOMAS[k % ORDEN_TOMAS.length]); }, get toma() { return toma + ':' + enToma.toFixed(1); }, set _enToma(v) { enToma = v; },
    dispose() { if (envRT) envRT.dispose(); pmrem.dispose(); if (hud) hud.remove(); hud = null; },
    update(dt, au, t) {
      // paso al ritmo de la música
      // de vez en cuando se echa a correr unos segundos (más seguido si la canción viene fuerte)
      sprint -= dt; if (sprint <= -4 && Math.random() < dt * (.05 + au.level * .25)) sprint = rnd(2.5, 5);
      const objetivo = 1.6 + au.level * 2.2 + au.pulse * .6 + (sprint > 0 ? 3 : 0);
      velPaseo += (objetivo - velPaseo) * Math.min(1, dt * (sprint > 0 ? 2.2 : 1.5));
      s += velPaseo * dt; distancia += velPaseo * dt;
      if (gotita.visible && au.beat && au.bass > .55 && gotita.userData.salto <= 0 && Math.random() < .25) gotita.userData.salto = 1;   // un brinquito con los golpes fuertes
      if (arena && arena.recta) {
        // camino infinito sobre la arena (la hamburguesa)
        const x = arena.xCam(s), x2 = arena.xCam(s + 1);
        dir.set(x2 - x, arena.suelo(x2, s + 1) - arena.suelo(x, s), 1).normalize();
        gotita.position.set(x, arena.suelo(x, s) + .06, s);
      } else if (arena) {
        // en la arena da vueltas: el ángulo avanza según la distancia caminada
        const a = s / arena.R(0), r = arena.R(a), a2 = a + .02, r2 = arena.R(a2);
        const px = Math.cos(a) * r, pz = Math.sin(a) * r, qx = Math.cos(a2) * r2, qz = Math.sin(a2) * r2;
        dir.set(qx - px, arena.superficie(r2) - arena.superficie(r), qz - pz).normalize();
        gotita.position.set(px, arena.superficie(r) + .06, pz);
      } else {
        const x = xCamino(s), y = alturaCamino(s) + .06; dir.set(xCamino(s + 1) - x, alturaCamino(s + 1) - alturaCamino(s), 1).normalize();
        gotita.position.set(x, y, s);
      }
      gotita.rotation.set(0, Math.atan2(dir.x, dir.z), 0);
      animarGotita(gotita, dt, velPaseo, au, t);
      const conPancho = !!pancho && quiere('personaje') !== 'gotita';
      if (pancho) pancho.visible = conPancho;
      gotita.visible = !conPancho;
      if (conPancho) {
        const u = pancho.userData; u.rebote = arena ? arena.rebote : 1;
        // saltos: con los golpes fuertes o de vez en cuando
        saltoEspera -= dt;
        if (u.salto < 0 && saltoEspera <= 0 && ((au.beat && au.bass > .5 && Math.random() < .35) || Math.random() < dt * .08)) {
          u.salto = 0; u.saltoDur = .78 + u.corre * .15; u.saltoAlto = (.7 + Math.random() * .5 + u.corre * .4) * (arena ? arena.rebote * .8 : 1); saltoEspera = rnd(2.5, 6);
        }
        pancho.position.copy(gotita.position); pancho.position.y -= .04; pancho.rotation.copy(gotita.rotation); animarPancho(pancho, dt, velPaseo, au, t);
        pancho.position.y += u.saltoY;
      }
      hudT -= dt; if (hudT <= 0) { hudT = .1; ponerHud(velPaseo * 3.6); }
      if (arena) arena.update(dt, t, au, s);
      if (!arena && s + 200 - centroZ > 110) rehacerSuelo(s + 200);
      // reciclar el decorado
      if (!arena) for (const T of tipos) {
        let cambio = false;
        for (let i = 0; i < T.n; i++) if (T.slots[i].s < s - VENTANA.atras) { ponerSlot(T, i, T.slots[i].s + VENTANA.atras + VENTANA.adelante); cambio = true; }
        if (cambio) T.ims.forEach(im => { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; });
      }
      // burbujas flotando
      const bim = BURBUJAS.ims[0], d0 = BURBUJAS.d;
      for (let i = 0; i < BURBUJAS.n; i++) {
        const sl = BURBUJAS.slots[i]; if (!sl.esc) continue;
        const e = sl.esc * (1 + au.bass * .18 * (i % 3 === 0));
        d0.position.set(sl.x + Math.sin(t * .4 * sl.dat.v + sl.dat.f) * 1.5, sl.dat.y0 + Math.sin(t * .7 * sl.dat.v + sl.dat.f) * 1.2, sl.z); d0.rotation.set(0, 0, 0); d0.scale.setScalar(e); d0.updateMatrix(); bim.setMatrixAt(i, d0.matrix);
      }
      bim.instanceMatrix.needsUpdate = true; mB.uniforms.t.value = t; mB.uniforms.brillo.value = 1 + au.pulse * .4;
      if (au.beat) for (let k = 0; k < 2; k++) { const sl = BURBUJAS.slots[Math.floor(Math.random() * BURBUJAS.n)]; if (sl.esc && Math.abs(sl.z - s) < 40) chispas.emitir(new THREE.Vector3(sl.x, sl.dat.y0, sl.z), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, -1, 0), 14, 6); }
      // molinos girando
      for (let i = 0; i < MOLINOS.n; i++) {
        const sl = MOLINOS.slots[i]; if (!sl.esc) { aspasM.setMatrixAt(i, d0.matrix.makeScale(0, 0, 0)); continue; }
        d0.position.set(sl.x, sl.y + sl.esc, sl.z + sl.esc * .06); d0.rotation.set(0, 0, t * (1 + au.level * 2) + i); d0.scale.setScalar(sl.esc); d0.updateMatrix(); aspasM.setMatrixAt(i, d0.matrix);
      }
      aspasM.instanceMatrix.needsUpdate = true;
      // globos que suben y bajan; barcos que se mecen
      const gim = GLOBOS_T.ims;
      for (let i = 0; i < GLOBOS_T.n; i++) { const sl = GLOBOS_T.slots[i]; if (!sl.esc) continue; d0.position.set(sl.x, sl.dat.y0 + Math.sin(t * .3 + i) * 3, sl.z); d0.rotation.set(0, t * .05, 0); d0.scale.setScalar(sl.esc); d0.updateMatrix(); gim.forEach(im => im.setMatrixAt(i, d0.matrix)); }
      gim.forEach(im => { im.instanceMatrix.needsUpdate = true; });
      // flores que se mecen con los agudos
      flor.emissive.setRGB(1, .8, .9).multiplyScalar(au.treble * .25);
      // luces de las farolas
      for (let i = 0; i < FAROLAS.n; i++) { const sl = FAROLAS.slots[i]; halosPos.set(sl.esc ? [sl.x, sl.y + sl.esc * 1.05, sl.z] : [0, -999, 0], i * 3); }
      halosGeo.attributes.position.needsUpdate = true; halos.material.size = 4 + au.bass * 2;
      // luciérnagas alrededor de Gotita
      for (let i = 0; i < NL; i++) { const l = lucesDat[i]; let lz = l.z + s; const lx = xCamino(lz) + l.x + Math.sin(t * .8 + l.f) * 1.5; lucesPos.set([lx, alturaCamino(lz) + l.y + Math.sin(t * 1.3 + l.f) * .6, lz], i * 3); }
      lucesGeo.attributes.position.needsUpdate = true;
      // hora: el día avanza poco a poco durante la canción
      hora = (hora + dt * horaVel) % 1;
      const amb = ambiente();
      if (arena) {
        sol.color.copy(arena.sol.color); sol.intensity = arena.sol.int; cielo.material.uniforms.solDir.value.copy(arena.sol.dir);
        hemi.color.copy(arena.hemi.arriba); hemi.groundColor.copy(arena.hemi.abajo); hemi.intensity = arena.hemi.int;
        scene.fog.color.copy(arena.fondo); scene.fog.density = arena.niebla; amb.noche = arena.noche; halos.visible = false;
      }
      // arcoíris: en el parque, con el clima "arcoíris" o al despejarse tras la lluvia
      const quiereArco = (climaAct === 'arcoiris' || (M.arcoiris && climaAct !== 'lluvia' && climaAct !== 'nieve')) && amb.noche < .5;
      arcoAlfa += ((quiereArco ? .55 : 0) - arcoAlfa) * Math.min(1, dt * .5); arco.material.opacity = arcoAlfa; arco.visible = !arena && arcoAlfa > .01;
      const haciaCam = toma === 'frente' || toma === 'cara' ? -1 : 1; arco.position.set(gotita.position.x - 80, -40, s + 700 * haciaCam); arco.rotation.set(0, .35, 0);
      lejos.position.set(gotita.position.x, 0, s);
      nubes.forEach(n => { const u = n.userData; u.a += dt * .004; n.position.set(gotita.position.x + Math.cos(u.a) * u.r, u.h, s + 250 + Math.sin(u.a) * u.r); });
      // sombras y mapa de entorno siguen a Gotita
      if (Q.sombras) { sol.target.position.copy(gotita.position); sol.position.copy(gotita.position).addScaledVector(cielo.material.uniforms.solDir.value, 160); }
      if (actualizarEnv && arena) { actualizarEnv = false; if (envRT) envRT.dispose(); envRT = pmrem.fromScene(arena.entorno, 0, .1, 1000); scene.environment = envRT.texture; }
      if (actualizarEnv) { actualizarEnv = false; const sk = new THREE.Scene(), cc = cielo.clone(); cc.material = cielo.material; cc.position.set(0, 0, 0); sk.add(cc); if (envRT) envRT.dispose(); envRT = pmrem.fromScene(sk, 0, .1, 3000); scene.environment = envRT.texture; }
      if (Math.floor(t * 2) !== Math.floor((t - dt) * 2) && Math.random() < .1 && !arena) actualizarEnv = true;   // refrescar reflejos de vez en cuando (la hora avanza)
      chispas.update(dt);
      const rel = clima.update(dt, t, cam.position, au.beat); cielo.material.uniforms.relampago.value = rel || 0;

      /* cámara */
      enToma += dt;
      const tomaFija = quiere('aToma');
      if (tomaFija && tomaFija !== 'auto' && TOMAS[tomaFija]) { if (toma !== tomaFija || enToma > durToma + 2) ponerToma(tomaFija); }
      else if (enToma > durToma && (au.beat || enToma > durToma + 2)) ponerToma(elegirToma());
      const G = gotita.position; der.crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize();
      let fov = 50;
      switch (toma) {
        case 'lado': pos.copy(G).addScaledVector(der, ladoCam * 7.5).addScaledVector(dir, 1.2 + Math.sin(enToma * .3) * 1.5); pos.y = Math.max(altura(pos.x, pos.z) + 1.2, G.y + 1.9); mira.copy(G).addScaledVector(dir, 1.2); mira.y += 1.1; fov = 46; break;
        case 'detras': pos.copy(G).addScaledVector(dir, -7).addScaledVector(der, ladoCam * 1.6); pos.y = G.y + 3.4; mira.copy(G).addScaledVector(dir, 6); mira.y += 1; fov = 58; break;
        case 'frente': pos.copy(G).addScaledVector(dir, 5.2 - enToma * .05).addScaledVector(der, ladoCam * .8); pos.y = G.y + 1.4; mira.copy(G); mira.y += 1; fov = 44; break;
        case 'grua': pos.copy(G).addScaledVector(der, ladoCam * (6 + enToma * 1.2)).addScaledVector(dir, -4 + enToma * .4); pos.y = G.y + 2 + enToma * 2.6; mira.copy(G).addScaledVector(dir, 4 + enToma); mira.y += 1; fov = 55; break;
        case 'lejos': pos.copy(fijo); mira.copy(G); mira.y += 1; fov = Math.max(14, Math.min(48, 2 * Math.atan(3.5 / Math.max(1, fijo.distanceTo(G))) * 57.3 * 2.2)); if ((!arena || arena.recta) && G.z - fijo.z > 12) ponerToma('lado'); break;
        case 'cara': pos.copy(G).addScaledVector(dir, 2.1).addScaledVector(der, ladoCam * .6); pos.y = G.y + 1.25; mira.copy(G); mira.y += 1.1; fov = 40; break;
        // zoom a la cara: arranca de cuerpo entero y se cierra hasta el rostro
        case 'zoomCara': pos.copy(G).addScaledVector(dir, 3.8).addScaledVector(der, ladoCam * .35); pos.y = G.y + 1.15; mira.copy(G); mira.y += 1.12; fov = 46 - 34 * sst(.4, 4, enToma); break;
        // vuelta alrededor: empieza pegada al personaje y se abre hasta verlo de cuerpo entero
        case 'orbita': { const an = enToma * .5 + (ladoCam > 0 ? 0 : Math.PI), rr = 2.1 + 4 * sst(0, 7, enToma);
          pos.copy(G).addScaledVector(der, Math.cos(an) * rr).addScaledVector(dir, Math.sin(an) * rr); pos.y = Math.max(altura(pos.x, pos.z) + .5, G.y + .75 + rr * .18); mira.copy(G); mira.y += .75 + .2 * (1 - sst(0, 7, enToma)); fov = 52; break; }
        // tercera persona: sobre el hombro, mirando el camino
        case 'tercera': pos.copy(G).addScaledVector(dir, -2.6).addScaledVector(der, ladoCam * .55); pos.y = G.y + 1.3; mira.copy(G).addScaledVector(dir, 9); mira.y += .95; fov = 60; break;
        // desde arriba: casi cenital, subiendo despacio
        case 'arriba': pos.copy(G).addScaledVector(dir, -2.5 - enToma * .2); pos.y = G.y + 7.5 + enToma * .5; mira.copy(G).addScaledVector(dir, 1.5); fov = 42; break;
        // de cerca: acompañándolo a un lado, plano medio
        case 'cerca': pos.copy(G).addScaledVector(der, ladoCam * 1.9).addScaledVector(dir, 1.1 + Math.sin(enToma * .5) * .3); pos.y = Math.max(altura(pos.x, pos.z) + .4, G.y + .85); mira.copy(G).addScaledVector(dir, .3); mira.y += .7; fov = 48; break;
      }
      if (pancho && pancho.visible) {   // Pancho es más alto que Gotita: la cámara sube y se aleja un poco
        const alto = toma === 'cara' ? .55 : .5; pos.y += alto; mira.y += alto;
        if (toma === 'cara' || toma === 'frente') pos.addScaledVector(dir, toma === 'cara' ? .6 : .8);
      }
      if (camPos.x > 1e8) { camPos.copy(pos); camMira.copy(mira); }
      const k = toma === 'lejos' ? 1 : Math.min(1, dt * 4);
      camPos.lerp(pos, k); camMira.lerp(mira, Math.min(1, dt * 6));
      cam.position.copy(camPos); cam.up.set(0, 1, 0); cam.lookAt(camMira);
      if (toma === 'zoomCara' && enToma > .3) cam.fov = fov;   // el zoom manda: sin suavizado extra
      else if (Math.abs(cam.fov - fov) > .1) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 3); }
      cielo.material.uniforms.t.value = t; cielo.position.copy(cam.position);
      bloom.fuerza = .16 + au.pulse * .12 + amb.noche * .18; bloom.umbral = amb.noche > .5 ? .82 : .9;
      if (arena) { bloom.fuerza = arena.bloom.fuerza + au.pulse * .15; bloom.umbral = arena.bloom.umbral; }
      lente.gotas = climaAct === 'lluvia' && toma !== 'lejos' ? .5 : 0; lente.destello = au.pulse * .05; lente.vineta = .2 + amb.noche * .15;
    }
  };
}
