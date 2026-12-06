/* =============================================================================
   Concierto (Héroes de Guitarra) · la banda
   Basas canta (boca animada con su voz), Teto toca la guitarra (parpadea, sonríe y mira
   a todos lados), Pancho el bajo y Yayo la batería. Modelos de DRPIELZ.
   · Esqueletos: Basas y Yayo ya traen el suyo; a Teto se le arma con el esqueleto
     automático de Claudengine (esqueleto.js) y Pancho usa el del Paseo.
   · Brazos y piernas por cinemática inversa de dos huesos: las manos van a puntos reales
     de la guitarra, del bajo, del micrófono y de la batería; los pies se quedan en el piso
     y dan pasitos cuando el cuerpo se mueve.
   · Nada robótico: cada movimiento sale de resortes (aceleran y frenan suave) y de ruido
     suave con frecuencias que no se repiten; cada músico tiene su propio "carácter".
   Espacio de cada personaje: mira a +z, su izquierda es +x, pies en y = 0.
============================================================================= */
import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/jsm/loaders/GLTFLoader.js';
import { armarEsqueleto, pararModelo } from './esqueleto.js';
import { cargaPancho, crearPancho } from './paseo.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const sst = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mezcla = (a, b, k) => a + (b - a) * k;
const rnd = (a, b) => a + Math.random() * (b - a);
const _v1 = V(), _v2 = V(), _v3 = V(), _v4 = V(), _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _e = new THREE.Euler();
const cargador = new GLTFLoader();
const cargar = url => cargador.loadAsync(url);

/* ---------- movimiento natural ---------- */
// ruido suave: suma de senos con frecuencias que no se repiten (cada quien con su semilla)
function ruido(semilla) {
  const f = [], p = []; for (let i = 0; i < 4; i++) { f.push(rnd(.6, 1.4) * Math.pow(1.93, i)); p.push(rnd(0, 6.28)); }
  return (t, vel = 1) => { let s = 0, a = 1, n = 0; for (let i = 0; i < 4; i++) { s += Math.sin(t * vel * f[i] * .35 + p[i] + semilla) * a; n += a; a *= .5; } return s / n; };
}
// resorte críticamente amortiguado (llega sin rebotar; "rigidez" alta = más rápido)
// (solución exacta: estable aunque un cuadro tarde mucho; la versión por pasos se disparaba con cuadros lentos)
class Resorte {
  constructor(x = 0, rig = 40) { this.x = x; this.v = 0; this.k = rig; }
  ir(obj, dt, k = this.k) {
    const w = Math.sqrt(k), e = this.x - obj, f = Math.exp(-w * dt), t1 = (this.v + w * e) * dt;
    this.x = obj + (e + t1) * f; this.v = (this.v - w * t1) * f; return this.x;
  }
}
class Resorte3 {
  constructor(v = V(), rig = 40) { this.x = v.clone(); this.v = V(); this.k = rig; }
  ir(obj, dt, k = this.k) {
    const w = Math.sqrt(k), f = Math.exp(-w * dt);
    for (const c of ['x', 'y', 'z']) { const e = this.x[c] - obj[c], t1 = (this.v[c] + w * e) * dt; this.x[c] = obj[c] + (e + t1) * f; this.v[c] = (this.v[c] - w * t1) * f; }
    return this.x;
  }
  poner(v) { this.x.copy(v); this.v.set(0, 0, 0); }
}

/* ---------- como capturado con sensores: cada tiempo distinto, respiración, el peso que va de una pierna a otra ---------- */
// el golpe de cada tiempo: su propia fuerza (más en el 1 del compás) y un poquito adelantado o atrasado;
// las rodillas bajan rápido y suben despacio (como una persona, no como un resorte)
function golpeHumano(st, pul) {
  if (pul.beat !== st.beatH) { st.beatH = pul.beat; st.acento = rnd(.7, 1.3) * (pul.enCompas === 0 ? 1.18 : 1); st.retraso = rnd(-.03, .07); }
  const f = ((pul.fase - (st.retraso || 0)) % 1 + 1) % 1;
  return (f < .13 ? sst(0, .13, f) : 1 - sst(.13, .92, f)) * (st.acento || 1);
}
function capaHumana(rig, st, t, en) {
  if (!st.mh) { st.mh = [0, 1, 2, 3, 4, 5].map(() => ruido(rnd(0, 99))); st.resp = rnd(3, 4.2); }
  const [a, b, c, d, e, f] = st.mh;
  const resp = Math.sin(t * 2 * Math.PI / st.resp), peso = a(t, .16) * (1 - en * .4);
  rig.b.cadera.position.x += peso * .035;
  rig.rot('cadera', 0, f(t, .3) * .04, -peso * .06);
  rig.rot('columna', resp * .01, b(t, .5) * .03, peso * .04 + b(t, 2.2) * .008);
  rig.rot('pecho', resp * .022 + c(t, 2.6) * .008, d(t, 1.8) * .02, peso * .025);
  rig.rot('cuello', e(t, 3) * .016, c(t, 2.4) * .022, f(t, 1.3) * .01);
  rig.rot('cabeza', b(t, 3.4) * .016, e(t, 2.1) * .026, d(t, 2.7) * .016);
  if (rig.b.hombroI) { rig.rot('hombroI', 0, 0, resp * .02 + a(t, 1.1) * .015); rig.rot('hombroD', 0, 0, -resp * .02 - c(t, 1.2) * .015); }
  return peso;
}
// dedos (Basas y Yayo los traen): cuánto se cierran (a1 nudillos, a2 puntas) y el pulgar hacia la palma
const EJE_X = V(1, 0, 0), EJE_Y = V(0, 1, 0), EJE_Z = V(0, 0, 1);
function dedos(rig, L, a1, a2, a3, palmaAbajo) {
  const b = rig.b; if (!b['dedos' + L]) return;
  const s = L === 'I' ? 1 : -1, eje = palmaAbajo ? EJE_Z : EJE_Y;
  b['dedos' + L].quaternion.setFromAxisAngle(eje, -s * a1);
  if (b['puntas' + L]) b['puntas' + L].quaternion.setFromAxisAngle(eje, -s * a2);
  if (b['pulgar' + L]) b['pulgar' + L].quaternion.setFromAxisAngle(EJE_X, a3).multiply(_q1.setFromAxisAngle(EJE_Y, -s * a3 * .4));
}

/* ======================= Esqueleto: poses e IK ======================= */
class Rig {
  constructor(raiz, b, lados) {
    this.raiz = raiz; this.b = b; this.rest = new Map();
    for (const k in b) if (b[k]) this.rest.set(b[k], { q: b[k].quaternion.clone(), p: b[k].position.clone() });
    raiz.updateMatrixWorld(true);
    // largos de brazos y piernas (en el espacio del personaje)
    this.largo = {};
    for (const L of ['I', 'D']) {
      for (const [a, m, z] of [['brazo', 'ante', 'mano'], ['muslo', 'pierna', 'pie']]) {
        const A = b[a + L], M = b[m + L], Z = b[z + L]; if (!A || !M || !Z) continue;
        this.largo[a + L] = [M.position.length(), Z.position.length()];
      }
    }
  }
  reset() { for (const [bn, r] of this.rest) { bn.quaternion.copy(r.q); bn.position.copy(r.p); } }
  rot(k, x, y, z) { const bn = this.b[k]; if (!bn) return; _q1.setFromEuler(_e.set(x, y, z, 'YXZ')); bn.quaternion.multiply(_q1); }
  mundo(k, out = V()) { return this.b[k].getWorldPosition(out); }
  // gira un hueso para que su dirección (dirLocal, en el hueso) apunte a dirMundo
  apuntar(bn, dirLocal, dirMundo) {
    bn.getWorldQuaternion(_q2);
    _v1.copy(dirLocal).applyQuaternion(_q2).normalize();
    _v2.copy(dirMundo).normalize();
    _q1.setFromUnitVectors(_v1, _v2);
    _q2.premultiply(_q1);
    bn.parent.getWorldQuaternion(_q3).invert();
    bn.quaternion.copy(_q3.multiply(_q2));
    bn.updateMatrixWorld(true);
  }
  // dos huesos (brazo-antebrazo o muslo-pierna) hacia un objetivo en el mundo; el codo/rodilla hacia el polo
  ik(a, m, z, objetivo, polo) {
    const A = this.b[a], M = this.b[m], Z = this.b[z]; if (!A || !M || !Z) return;
    A.parent.updateMatrixWorld(true);
    const [la, lb] = [M.position.length(), Z.position.length()].map(l => l * this.raiz.scale.x);
    const S = A.getWorldPosition(V());
    const d = _v3.copy(objetivo).sub(S); let dist = d.length(); if (dist < 1e-5) return; d.divideScalar(dist);
    dist = clamp(dist, Math.abs(la - lb) + 1e-3, la + lb - 1e-3);
    const p = V().copy(polo).sub(S); p.addScaledVector(d, -p.dot(d)); if (p.lengthSq() < 1e-8) p.set(0, -1, 0); p.normalize();
    const cosA = clamp((la * la + dist * dist - lb * lb) / (2 * la * dist), -1, 1), sinA = Math.sqrt(1 - cosA * cosA);
    const codo = V().copy(S).addScaledVector(d, la * cosA).addScaledVector(p, la * sinA);
    this.apuntar(A, M.position, codo.clone().sub(S));
    const fin = V().copy(S).addScaledVector(d, dist);
    this.apuntar(M, Z.position, fin.sub(codo));
  }
  brazo(L, objetivo, polo) { this.ik('brazo' + L, 'ante' + L, 'mano' + L, objetivo, polo); }
  pierna(L, objetivo, polo) { this.ik('muslo' + L, 'pierna' + L, 'pie' + L, objetivo, polo); }
  // la mano (o el pie) apuntando a una dirección: su dirección de reposo hacia afuera
  mano(L, dir) { const bn = this.b['mano' + L]; if (!bn) return; this.apuntar(bn, V(L === 'I' ? 1 : -1, 0, 0), dir); }
}

/* ---------- materiales: estilo de consola (PS2): color plano con un brillo de contorno ---------- */
function materialPS2(map, opc = {}) {
  const m = new THREE.MeshStandardMaterial({ map, normalMap: opc.normal || null, roughness: opc.rough ?? .7, metalness: opc.metal ?? 0, envMapIntensity: opc.env ?? .55, side: opc.doble ? THREE.DoubleSide : THREE.FrontSide });
  m.userData.rim = { value: new THREE.Color(opc.rim || '#ff6a40') };
  m.customProgramCacheKey = () => opc.cara ? 'ps2-cara' : 'ps2';   // si no, three.js reutiliza el sombreador sin la cara
  m.onBeforeCompile = sh => {
    sh.uniforms.rimCol = m.userData.rim;
    if (opc.cara) Object.assign(sh.uniforms, opc.cara.uniforms);
    sh.fragmentShader = 'uniform vec3 rimCol;\n' + (opc.cara ? 'uniform sampler2D caraMap; uniform vec4 caraRect;\n' : '') + sh.fragmentShader;
    if (opc.cara) sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      { vec2 cu = (vMapUv - caraRect.xy) / caraRect.zw; if (cu.x > 0. && cu.x < 1. && cu.y > 0. && cu.y < 1.) diffuseColor.rgb = texture2D(caraMap, cu).rgb; }`);
    // contorno iluminado (luces de atrás del escenario) + un poco de luz propia para que no se vean apagados
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { float r = 1. - max(0., dot(normalize(vNormal), normalize(vViewPosition))); totalEmissiveRadiance += rimCol * pow(r, 3.) * .38 + diffuseColor.rgb * .03; }`);
  };
  return m;
}

/* ---------- la cara de Teto: parpadeo, mirada y sonrisa en una textura chiquita ---------- */
async function caraTeto() {
  const carga = src => new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = mal; i.src = src; });
  const [meta, base, bI, iI, bD, iD] = await Promise.all([fetch('modelos/concierto/teto-cara.json').then(r => r.json()), carga('modelos/concierto/teto-cara.png'),
    carga('modelos/concierto/ojoI-base.png'), carga('modelos/concierto/ojoI-iris.png'), carga('modelos/concierto/ojoD-base.png'), carga('modelos/concierto/ojoD-iris.png')]);
  const W = base.width, H = base.height, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const x = cv.getContext('2d'); x.imageSmoothingEnabled = false;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.flipY = false; tex.magFilter = THREE.NearestFilter;
  const [rx0, ry0, rx1, ry1] = meta.rect, T = meta.tex;
  const uniforms = { caraMap: { value: tex }, caraRect: { value: new THREE.Vector4(rx0 / T, ry0 / T, (rx1 - rx0) / T, (ry1 - ry0) / T) } };
  const piel = `rgb(${meta.piel.join(',')})`, ojos = { I: [bI, iI], D: [bD, iD] };
  let clave = '';
  function dibujar(par, mx, my, sonrisa) {
    const k = [par.toFixed(2), mx.toFixed(1), my.toFixed(1), sonrisa.toFixed(2)].join(); if (k === clave) return; clave = k;
    x.drawImage(base, 0, 0);
    for (const L of ['I', 'D']) {
      const o = meta.ojos[L], [x0, y0] = o.box, [b, ir] = ojos[L];
      // ojo sin iris, iris movido (dentro del ojo) y el párpado bajando
      x.drawImage(b, x0, y0);
      const tmp = dibujar.tmp || (dibujar.tmp = document.createElement('canvas')); tmp.width = b.width; tmp.height = b.height;
      const t = tmp.getContext('2d'); t.imageSmoothingEnabled = false; t.clearRect(0, 0, tmp.width, tmp.height);
      t.drawImage(ir, Math.round(mx), Math.round(my)); t.globalCompositeOperation = 'destination-in'; t.drawImage(b, 0, 0); t.globalCompositeOperation = 'source-over';
      x.drawImage(tmp, x0, y0);
      const alto = o.bot - o.top, cierra = clamp(par, 0, 1);
      if (cierra > .02) {
        const yb = Math.round(o.top + alto * cierra);
        x.fillStyle = piel;
        for (let yy = o.top; yy <= Math.min(o.bot, yb); yy++) { const f = o.filas[yy]; if (f) x.fillRect(x0 + f[0] - 1, y0 + yy, f[1] - f[0] + 3, 1); }
        // pestañas: línea oscura en el borde del párpado (curva hacia abajo si sonríe con los ojos cerrados)
        x.fillStyle = '#2a1414';
        const f = o.filas[clamp(yb, o.top, o.bot)] || [o.izq, o.der], ancho = f[1] - f[0];
        for (let i = 0; i <= ancho; i++) { const u = i / ancho - .5, curva = (cierra > .9 && sonrisa > .5 ? -1 : 1) * (1 - 4 * u * u) * 5 * Math.min(1, cierra); x.fillRect(x0 + f[0] + i, y0 + yb - 2 + Math.round(curva * (cierra > .9 ? 1 : .3)), 1, 4); }
      }
    }
    // boca: de la sonrisita original a una sonrisa abierta
    if (sonrisa > .05) {
      const [cx, cy] = meta.boca.centro, w = 15 + sonrisa * 7, h = 2 + sonrisa * 9;
      x.fillStyle = piel; x.fillRect(cx - 26, cy - 9, 52, 20);
      x.beginPath(); x.moveTo(cx - w, cy - 2); x.quadraticCurveTo(cx, cy - 2 + h * 2.1, cx + w, cy - 2); x.quadraticCurveTo(cx, cy + 1, cx - w, cy - 2); x.closePath();
      x.fillStyle = '#7a1c2a'; x.fill();
      if (sonrisa > .45) { x.beginPath(); x.ellipse(cx, cy - 2 + h * .95, w * .45, h * .38, 0, 0, Math.PI * 2); x.fillStyle = '#ff7f8f'; x.fill(); }
      x.strokeStyle = '#5a2a20'; x.lineWidth = 2.5; x.beginPath(); x.moveTo(cx - w, cy - 2); x.quadraticCurveTo(cx, cy - 2 + h * 2.1, cx + w, cy - 2); x.stroke();
      x.lineWidth = 2; x.beginPath(); x.moveTo(cx - w - 3, cy - 4); x.lineTo(cx - w + 1, cy - 1); x.moveTo(cx + w + 3, cy - 4); x.lineTo(cx + w - 1, cy - 1); x.stroke();
    }
    tex.needsUpdate = true;
  }
  dibujar(0, 0, 0, 0);
  return { uniforms, dibujar };
}

/* ======================= Instrumentos ======================= */
// geometría parada: largo en y (de 0 al largo), centrada en x/z
function geoParada(esc, largo) {
  esc.updateMatrixWorld(true);
  let geo = null, mat = null;
  esc.traverse(o => { if (o.isMesh && !geo) { geo = o.geometry.clone().applyMatrix4(o.matrixWorld); mat = o.material; } });
  geo.computeBoundingBox(); const b = geo.boundingBox, k = largo / (b.max.y - b.min.y);
  geo.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2); geo.scale(k, k, k); geo.computeBoundingBox();
  return { geo, mat };
}
function instrumento(esc, largo) {
  const { geo, mat } = geoParada(esc, largo);
  const m = new THREE.Mesh(geo, materialPS2(mat.map, { rim: '#ffd0a0', rough: .3, metal: .25, env: 1 })); m.castShadow = true;
  const g = new THREE.Group(); g.add(m);
  return g;
}

/* ======================= La banda ======================= */
export function crearBanda({ scene, sombras }) {
  const banda = { listo: false, musicos: {}, puntos: {} };
  const PISO = 1.3;   // altura del escenario

  /* ---------- Teto (guitarra) ---------- */
  const ALTO_TETO = 1.55, k = ALTO_TETO;
  const DEF_TETO = {
    torsoX: .07 * k, caderaY: .48 * k,
    huesos: [
      ['cadera', null, [0, .5 * k, 0], [0, .6 * k, 0], 0, 'tronco'],
      ['columna', 'cadera', [0, .6 * k, 0], [0, .67 * k, 0], 0, 'tronco'],
      ['pecho', 'columna', [0, .67 * k, 0], [0, .75 * k, 0], 0, 'tronco'],
      ['cuello', 'pecho', [0, .75 * k, 0], [0, .79 * k, 0], 0, 'cabeza'],
      ['cabeza', 'cuello', [0, .79 * k, 0], [0, .97 * k, 0], 0, 'cabeza'],
      ...[[1, 'I'], [-1, 'D']].flatMap(([s, L]) => {
        const caja = s > 0 ? [.035 * k, .64 * k, -.15, .6 * k, .748 * k, .15] : [-.6 * k, .64 * k, -.15, -.035 * k, .748 * k, .15];
        // antebrazo y mano: también las mangas anchas que cuelgan (más abajo, pero lejos del torso)
        const caja2 = s > 0 ? [.11 * k, .5 * k, -.2, .6 * k, .748 * k, .2] : [-.6 * k, .5 * k, -.2, -.11 * k, .748 * k, .2];
        return [
          ['brazo' + L, 'pecho', [s * .07 * k, .7 * k, 0], [s * .25 * k, .7 * k, 0], s, 'brazo', .05, caja],
          ['ante' + L, 'brazo' + L, [s * .25 * k, .7 * k, 0], [s * .39 * k, .7 * k, 0], s, 'brazo', .09, caja2],
          ['mano' + L, 'ante' + L, [s * .39 * k, .7 * k, 0], [s * .48 * k, .7 * k, 0], s, 'brazo', .06, caja2],
          ['muslo' + L, 'cadera', [s * .05 * k, .48 * k, 0], [s * .055 * k, .27 * k, 0], s, 'pierna'],
          ['pierna' + L, 'muslo' + L, [s * .055 * k, .27 * k, 0], [s * .06 * k, .06 * k, 0], s, 'pierna'],
          ['pie' + L, 'pierna' + L, [s * .06 * k, .06 * k, 0], [s * .06 * k, 0, .07 * k], s, 'pierna']
        ];
      })
    ]
  };

  const listos = [];
  // Teto
  listos.push(Promise.all([cargar('modelos/concierto/teto.glb'), caraTeto()]).then(([g, cara]) => {
    const { geo, mat } = pararModelo(g.scene, 0, ALTO_TETO);
    const material = materialPS2(mat.map, { rim: '#ff4f8a', cara, doble: true, rough: .6 });
    const r = armarEsqueleto(geo, material, DEF_TETO, sombras);
    banda.musicos.teto = { tipo: 'teto', raiz: r.raiz, malla: r.malla, rig: new Rig(r.raiz, r.huesos), cara };
  }));
  // Basas y Yayo (con su esqueleto)
  for (const n of ['basas', 'yayo']) listos.push(cargar('modelos/ruta/' + n + '.glb').then(g => {
    let malla = null; g.scene.traverse(o => { if (o.isSkinnedMesh && !malla) malla = o; });
    g.scene.traverse(o => { if (o.isMesh) { o.material = materialPS2(o.material.map, { rim: n === 'basas' ? '#7fb2ff' : '#ffb04a', doble: true, normal: o.material.normalMap, rough: .75 }); o.castShadow = !!sombras; o.frustumCulled = false; } });
    const b = {}; malla.skeleton.bones.forEach(h => b[h.name] = h);
    const raiz = new THREE.Group(); raiz.add(g.scene);
    banda.musicos[n] = { tipo: n, raiz, malla, rig: new Rig(raiz, b) };
    if (n === 'basas' && b.cabeza) {
      raiz.updateMatrixWorld(true);
      const P = malla.geometry.attributes.position; let zMax = -9;
      for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); if (Math.abs(x) < .02 && Math.abs(y - 1.572) < .012 && z > zMax) zMax = z; }
      if (zMax > -9) {
        const boca = new THREE.Mesh(new THREE.CircleGeometry(1, 20), new THREE.MeshBasicMaterial({ color: '#070304', polygonOffset: true, polygonOffsetFactor: -2 }));
        const c0 = b.cabeza.getWorldPosition(V()); boca.position.set(0, 1.566 - c0.y, zMax + .004 - c0.z); boca.visible = false;
        b.cabeza.add(boca); banda.musicos[n].boca = boca;
      }
    }
  }));
  // Pancho (esqueleto del Paseo)
  listos.push(cargaPancho.then(() => {
    const p = crearPancho(sombras); if (!p) return;
    const u = p.userData, b = { cadera: u.cadera, columna: u.columna, pecho: u.pecho, cuello: u.cuello, cabeza: u.cabeza };
    for (const [L, s] of [['I', u.I], ['D', u.D]]) Object.assign(b, { ['brazo' + L]: s.brazo, ['ante' + L]: s.ante, ['mano' + L]: s.mano, ['muslo' + L]: s.muslo, ['pierna' + L]: s.pierna, ['pie' + L]: s.pie });
    p.traverse(o => { if (o.isMesh) { o.material = materialPS2(o.material.map, { rim: '#9bff7a', doble: true, rough: .75 }); o.castShadow = !!sombras; } });
    // la pose del Paseo ya viene aplicada: se regresa a la pose en cruz para medir
    for (const k in b) b[k].rotation.set(0, 0, 0);
    b.cadera.position.y = u.y0;
    banda.musicos.pancho = { tipo: 'pancho', raiz: p, rig: new Rig(p, b) };
  }));
  // instrumentos
  const inst = {};
  listos.push(cargar('modelos/concierto/guitarra.glb').then(g => inst.guitarra = instrumento(g.scene, .98)));
  listos.push(cargar('modelos/concierto/bajo.glb').then(g => inst.bajo = instrumento(g.scene, 1.16)));
  listos.push(cargar('modelos/concierto/bateria.glb').then(g => inst.bateria = g.scene));

  /* ---------- micrófono y baquetas ---------- */
  const metal = new THREE.MeshStandardMaterial({ color: '#2a2a2e', roughness: .4, metalness: .7 });
  function microfono() {
    const g = new THREE.Group();
    const mango = new THREE.Mesh(new THREE.CylinderGeometry(.018, .013, .17, 10), metal); mango.position.y = -.02; g.add(mango);
    const rejilla = new THREE.Mesh(new THREE.SphereGeometry(.029, 12, 10), new THREE.MeshStandardMaterial({ color: '#b8bcc4', roughness: .35, metalness: .9 })); rejilla.position.y = .085; g.add(rejilla);
    return g;   // la rejilla hacia +y
  }
  function baqueta() {
    const g = new THREE.Group();
    const b = new THREE.Mesh(new THREE.CylinderGeometry(.006, .0075, .41, 6), new THREE.MeshStandardMaterial({ color: '#d9b77a', roughness: .6 }));
    b.position.y = .205; g.add(b);   // de 0 (agarre) a .41 (punta) en +y
    return g;
  }

  /* ======================= Armado en el escenario ======================= */
  const lugar = {
    basas: V(0, PISO, 1.75), teto: V(2.35, PISO, 1.0), pancho: V(-2.35, PISO, 1.0), yayo: V(0, PISO + .5, -1.75)
  };
  banda.lugar = lugar; banda.PISO = PISO;
  const riser = new THREE.Mesh(new THREE.BoxGeometry(3.4, .5, 2.6), new THREE.MeshStandardMaterial({ color: '#141418', roughness: .8 }));
  riser.position.set(0, PISO + .25, -1.85); riser.castShadow = riser.receiveShadow = true; scene.add(riser);
  const bordeRiser = new THREE.Mesh(new THREE.BoxGeometry(3.42, .04, 2.62), new THREE.MeshBasicMaterial({ color: '#c01010' })); bordeRiser.position.set(0, PISO + .5, -1.85); scene.add(bordeRiser);

  // estado de cada uno
  const E = {};
  function prepararPie(m) {
    const st = { pies: {}, cadera: new Resorte3(V(), 30), mira: new Resorte3(V(0, 1.5, 6), 18), giro: new Resorte(0, 20), n: ruido(rnd(0, 99)), n2: ruido(rnd(0, 99)), n3: ruido(rnd(0, 99)) };
    m.raiz.updateMatrixWorld(true);
    for (const L of ['I', 'D']) { const p = m.rig.mundo('pie' + L); p.y = m.raiz.position.y; const s = L === 'I' ? 1 : -1; p.x = m.raiz.position.x + s * .13; st.pies[L] = { pos: p, desde: p.clone(), hacia: p.clone(), t: 1 }; }
    return st;
  }

  Promise.all(listos).then(() => {
    const M = banda.musicos;
    for (const n of ['basas', 'teto', 'pancho', 'yayo']) { const m = M[n]; if (!m) continue; m.raiz.position.copy(lugar[n]); scene.add(m.raiz); }
    // guitarra de Teto y bajo de Pancho: colgados a la cadera (siguen al cuerpo)
    for (const [n, nombre] of [['teto', 'guitarra'], ['pancho', 'bajo']]) {
      const m = M[n], g = inst[nombre]; if (!m || !g) continue;
      const L = nombre === 'guitarra' ? .98 : 1.16;
      const pivote = new THREE.Group(); g.position.set(0, -L * .28, 0); pivote.add(g);
      pivote.rotation.set(-.12, .22, -1.08, 'YXZ');
      const esc = 1 / (m.raiz.scale.x || 1);
      const cad = m.rig.b.cadera; cad.add(pivote);
      // en el espacio de la cadera: un poco a la derecha, al frente de la panza
      const alto = n === 'teto' ? ALTO_TETO : 1.78;
      pivote.position.set(-.05 * esc, (alto * .035) * esc, (n === 'teto' ? .13 : .2) * esc);
      // puntos: trastes (a lo largo del mástil) y cuerdas (donde se rasguea)
      const pts = { trastes: [], cuerdas: new THREE.Object3D() };
      for (let i = 0; i < 6; i++) { const o = new THREE.Object3D(); o.position.set(0, L * (.5 + i * .065), .035); g.add(o); pts.trastes.push(o); }
      pts.cuerdas.position.set(0, L * (nombre === 'guitarra' ? .27 : .3), .05); g.add(pts.cuerdas);
      m.instr = { grupo: g, pivote, pts, L };
    }
    // micrófono de Basas
    if (M.basas) { M.basas.mic = microfono(); scene.add(M.basas.mic); }
    // batería: se quita el banquito del modelo (queda muy lejos) y se pone uno propio
    if (M.yayo && inst.bateria) armarBateria(inst.bateria, M.yayo);
    for (const n of ['basas', 'teto', 'pancho']) if (M[n]) E[n] = prepararPie(M[n]);
    E.yayo = { n: ruido(rnd(0, 99)), n2: ruido(rnd(0, 99)), manos: { I: crearMano(), D: crearMano() }, pies: { I: 0, D: 0 }, mira: new Resorte3(V(0, 1.6, 6), 14) };
    banda.listo = true;
  }).catch(e => console.warn('Concierto: modelos', e));

  /* ---------- batería ---------- */
  const golpesBat = {};   // dónde pega cada pieza (mundo)
  function armarBateria(esc, yayo) {
    esc.updateMatrixWorld(true);
    let geo = null, mat = null; esc.traverse(o => { if (o.isMesh && !geo) { geo = o.geometry.clone().applyMatrix4(o.matrixWorld); mat = o.material; } });
    // quitar los triángulos del banquito (z > .15 en el modelo)
    const P = geo.attributes.position, idx = geo.index ? Array.from(geo.index.array) : [...Array(P.count).keys()], nuevo = [];
    for (let i = 0; i < idx.length; i += 3) { const a = idx[i], b = idx[i + 1], c = idx[i + 2]; if (P.getZ(a) > .15 && P.getZ(b) > .15 && P.getZ(c) > .15) continue; nuevo.push(a, b, c); }
    geo.setIndex(nuevo);
    const S = 1.05;
    geo.computeBoundingBox(); const yb = geo.boundingBox.min.y; geo.translate(0, -yb, 0); geo.scale(S, S, S);   // sin girar: los tambores ya miran a -z (hacia Yayo) y la estrella del bombo al público
    const kit = new THREE.Mesh(geo, materialPS2(mat.map, { rim: '#ff3030', doble: true, rough: .35, metal: .3, env: 1.1 })); kit.castShadow = true;
    const base = V(0, PISO + .5, -2.3 + 1.15 * S);   // Yayo se sienta detrás (a -z del kit), la tarola a medio metro
    kit.position.copy(base); scene.add(kit);
    // puntos de golpe (medidos en el modelo: x, y, z; su izquierda es +x)
    const pt = (x, y, z) => V(x * S, (y - yb) * S, z * S).add(base);
    Object.assign(golpesBat, {
      hihat: pt(.7, .2, -.34), tarola: pt(.4, -.03, -.56), tom1: pt(.17, .33, -.44), tom2: pt(-.16, .33, -.44), piso: pt(-.5, -.06, -.55),
      crash: pt(.62, .5, -.42), crash2: pt(-.74, .44, -.44), ride: pt(-.72, .2, -.34),
      bombo: pt(-.04, -.5, -.72), hhPedal: pt(.4, -.53, -.74)
    });
    // banquito
    const banco = new THREE.Group();
    const asiento = new THREE.Mesh(new THREE.CylinderGeometry(.2, .19, .09, 16), new THREE.MeshStandardMaterial({ color: '#111', roughness: .9 })); asiento.position.y = .55; banco.add(asiento);
    const poste = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, .5, 8), metal); poste.position.y = .27; banco.add(poste);
    banco.position.set(0, PISO + .5, -2.3); scene.add(banco);
    yayo.raiz.position.set(0, PISO + .5, -2.3);
    yayo.baquetas = { I: baqueta(), D: baqueta() }; scene.add(yayo.baquetas.I, yayo.baquetas.D);
    banda.kit = kit;
  }
  function crearMano() { return { agarre: new Resorte3(V(), 260), alto: new Resorte(0, 400), plan: [], i: 0, ult: -9, pieza: 'tarola' }; }

  /* ======================= Animación ======================= */
  let tVivo = 0, golpesYayo = null, oidoAnt = null, contRasgo = 0;
  const camara = V();

  // plan de la batería: a cada golpe del análisis se le asigna una mano (o un pie) y una pieza
  function planear(oido) {
    const A = oido.analisis; if (!A) return null;
    const ev = [], add = (k, pieza, prio) => { const G = A.golpes[k]; for (let i = 0; i < G.length; i += 2) ev.push({ t: G[i], f: G[i + 1], k, pieza, prio }); };
    add('tarola', 'tarola', 3); add('plat', 'hihat', 1); add('toms', 'tom', 2);
    ev.sort((a, b) => a.t - b.t);
    const manos = { I: [], D: [] }, ult = { I: -9, D: -9 }, MIN = .085;
    const R = A.ritmo; let tomI = 0;
    for (const e of ev) {
      const sec = (() => { const kb = Math.floor((e.t - R.b0) / R.barra); return R.secc && kb >= 0 && kb < R.secc.length ? R.secc[kb] : 1; })();
      // los toms sólo cuando de verdad hay redoble (si no, es la misma tarola)
      if (e.pieza === 'tom' && e.f < .55) continue;
      let pieza = e.pieza;
      if (pieza === 'hihat' && (sec === 3 || sec === 5)) pieza = e.f > .7 ? 'crash' : 'ride';
      if (pieza === 'tom') pieza = ['tom1', 'tom2', 'piso'][tomI++ % 3];
      // inicio de compás fuerte con golpe grande: platillo
      const enBarra = ((e.t - R.b0) / R.barra) % 1;
      if (e.pieza === 'tarola' && e.f > .85 && (enBarra < .03 || enBarra > .985) && sec >= 2) pieza = Math.random() < .5 ? 'crash' : 'crash2';
      // la mano: derecha para platillos de la derecha y el contratiempo; izquierda para la tarola
      let mano = pieza === 'tarola' || pieza === 'crash' ? 'I' : 'D';
      if (pieza === 'tom1') mano = 'I';
      if (e.t - ult[mano] < MIN) { const otra = mano === 'I' ? 'D' : 'I'; if (e.t - ult[otra] < MIN) continue; mano = otra; }
      manos[mano].push({ t: e.t, f: e.f, pieza }); ult[mano] = e.t;
    }
    return manos;
  }

  function animarYayo(m, st, dt, t, oido, au) {
    const rig = m.rig, b = rig.b; rig.reset();
    const sec = oido.seccion(), en = oido.energia(), pul = oido.pulso();
    const n = st.n(t, 1), n2 = st.n2(t, 1);
    // sentado: cadera baja al banquito, muslos al frente
    b.cadera.position.y -= .36; b.cadera.position.z -= .02;
    const fuerza = oido.env('tarola') * .5 + oido.env('bombo') * .5;
    rig.rot('columna', .2 + fuerza * .08 + n * .03, n2 * .08, 0);
    rig.rot('pecho', .05, 0, 0);
    capaHumana(rig, st, t, en);
    // la cabeza va con el ritmo (más fuerte en los coros)
    st.cabR = st.cabR || new Resorte(0, 160); const cab = st.cabR.ir(golpeHumano(st, pul) * (.08 + (sec === 3 ? .16 : en * .08)), dt);
    rig.rot('cuello', -.1 + cab, n * .2, 0); rig.rot('cabeza', cab * .5, n2 * .25, n * .05);
    m.raiz.updateMatrixWorld(true);
    // piernas: pie derecho al bombo, izquierdo al pedal del contratiempo
    const pedal = (L, obj, pisa) => {
      const tgt = obj.clone(); tgt.y += .06 + (1 - pisa) * .07;
      rig.pierna(L, tgt, V(obj.x + (L === 'I' ? .2 : -.2), obj.y + .6, obj.z + .6));
    };
    const kb = oido.proximo('bombo', t - .02), kickT = kb ? kb.t - t : 9;
    const kPrev = st.kPrev || -9; if (kb && kickT < .015 && kickT > -.02) st.kPrev = t;
    const pisaD = oido.listo ? Math.max(sst(.09, 0, Math.abs(kickT)), sst(.12, 0, t - (st.kPrev || -9))) : (au.beat ? 1 : st.pies.D * .85);
    st.pies.D = pisaD;
    const pisaI = .5 + .5 * Math.cos(pul.fase * Math.PI * 2);
    if (golpesBat.bombo) { pedal('D', golpesBat.bombo.clone(), pisaD); pedal('I', golpesBat.hhPedal, pisaI); }
    // brazos: cada mano con su plan de golpes
    for (const L of ['I', 'D']) {
      const mn = st.manos[L], plan = golpesYayo ? golpesYayo[L] : null;
      let prox = null, prev = null;
      if (plan) {
        while (mn.i < plan.length && plan[mn.i].t < t - .001) mn.i++;
        if (mn.i > 0 && plan[mn.i - 1].t > t + 1) mn.i = 0;
        prox = plan[mn.i]; prev = mn.i > 0 ? plan[mn.i - 1] : null;
      } else {
        // sin análisis: al ritmo de lo que suena
        if (au.beat && (L === 'D' || Math.random() < .6)) { mn.ult = t; mn.pieza = L === 'I' ? (Math.random() < .7 ? 'tarola' : 'tom1') : 'hihat'; }
        prev = { t: mn.ult, f: .8, pieza: mn.pieza };
      }
      const pieza = (prox && prox.t - t < .35 ? prox.pieza : prev ? prev.pieza : (L === 'I' ? 'tarola' : 'hihat'));
      const P = golpesBat[pieza] || golpesBat.tarola; if (!P) continue;
      const dProx = prox ? Math.max(0, prox.t - t) : 9, dPrev = prev ? Math.max(0, t - prev.t) : 9;
      // altura de la punta: sube después de pegar y baja de golpe justo antes del siguiente
      const fz = prox ? prox.f : .5, alto = .1 + .22 * fz * (sec === 3 ? 1.2 : 1);
      let h = dProx < .075 ? alto * (dProx / .075) : alto * sst(0, .14, dPrev);
      if (dProx > 1.2 && dPrev > .6) h = .06 + n * .02;   // sin tocar: baquetas en reposo
      const hS = clamp(mn.alto.ir(clamp(h, 0, .5), dt, dProx < .075 ? 2600 : 380), -.02, .5);
      // agarre: detrás de la pieza, hacia Yayo; la baqueta apunta a la pieza
      const hombro = rig.mundo('brazo' + L);
      const hacia = V().copy(P).sub(hombro); hacia.y = 0; hacia.normalize();
      const agarreObj = V().copy(P).addScaledVector(hacia, -.33); agarreObj.y = P.y + .05 + hS * .35;
      const ag = mn.agarre.ir(agarreObj, dt);
      const punta = V().copy(P); punta.y += hS;
      rig.brazo(L, ag, V(hombro.x + (L === 'I' ? .5 : -.5), hombro.y - .4, hombro.z - .3));
      // muñeca y baqueta
      const dir = V().copy(punta).sub(ag).normalize();
      rig.mano(L, dir);
      // agarre de la baqueta: aprieta un poco al pegar
      const aprieta = dProx < .06 ? .15 : 0;
      dedos(rig, L, 1.15 + aprieta, 1.0 + aprieta, .65, false);
      const bq = m.baquetas[L]; bq.position.copy(rig.mundo('mano' + L)).addScaledVector(dir, .04);
      bq.quaternion.setFromUnitVectors(V(0, 1, 0), V().copy(punta).sub(bq.position).normalize());
    }
    // cara: grita un poquito en los golpes fuertes de los coros
    if (b.quijada) { const g = sec === 3 ? oido.env('bombo') * .18 : 0; b.quijada.rotation.x = g; }
    const cab2 = rig.mundo('cabeza'); st.cab = cab2;
  }

  /* ---------- de pie: pasitos, cadera y mirada ---------- */
  function pies(m, st, dt, rig, alturaPie = .07) {
    const base = m.raiz.position;
    for (const L of ['I', 'D']) {
      const p = st.pies[L], s = L === 'I' ? 1 : -1;
      // dónde "quiere" estar el pie: abajo de la cadera, un poco abierto
      const cad = rig.mundo('cadera');
      const ideal = V(cad.x + s * .15, base.y, cad.z + (L === 'I' ? .05 : -.03));
      if (p.t >= 1 && ideal.distanceTo(p.pos) > .2 && st.pies[L === 'I' ? 'D' : 'I'].t >= 1) { p.desde.copy(p.pos); p.hacia.copy(ideal); p.t = 0; }
      if (p.t < 1) { p.t = Math.min(1, p.t + dt / .28); const k = sst(0, 1, p.t); p.pos.lerpVectors(p.desde, p.hacia, k); p.pos.y = base.y + Math.sin(Math.PI * p.t) * .08; }
      const obj = p.pos.clone(); obj.y += alturaPie;
      rig.pierna(L, obj, V(cad.x + s * .1, cad.y - .2, cad.z + 1));
    }
  }
  function mirar(rig, st, dt, objetivo, fuerza = 1) {
    const cab = rig.mundo('cabeza'), d = V().copy(st.mira.ir(objetivo, dt)).sub(cab);
    const yaw = clamp(Math.atan2(d.x, d.z), -1.1, 1.1) * fuerza, pitch = clamp(-Math.atan2(d.y, Math.hypot(d.x, d.z)), -.5, .5) * fuerza;
    return { yaw, pitch };
  }

  /* ---------- Teto ---------- */
  function animarTeto(m, st, dt, t, oido, au, cam) {
    const rig = m.rig; rig.reset();
    const sec = oido.seccion(), en = oido.energia(), pul = oido.pulso(), g = oido.env('gtr'), voz = oido.env('voz');
    const n = st.n(t), n2 = st.n2(t), n3 = st.n3(t, .6);
    const fuerte = sec === 3;
    // cadera: rebote de rodillas con el tiempo y vaivén cada dos tiempos
    st.rebR = st.rebR || new Resorte(0, 260); const rebote = st.rebR.ir(golpeHumano(st, pul) * (.022 + en * .028 + (fuerte ? .03 : 0)), dt);
    const vaiven = Math.sin((pul.beat + pul.fase) * Math.PI) * (.03 + en * .03);
    st.paseo = st.paseo ?? 0; if (Math.random() < dt * .05) st.paseo = rnd(-.25, .25);
    const cadObj = V(vaiven + st.paseo + n * .04, -rebote - .03, n2 * .04);
    const c = st.cadera.ir(cadObj, dt);
    rig.b.cadera.position.add(V(c.x / m.raiz.scale.x, c.y, c.z));
    // torso: hacia atrás en los solos y en los coros; cabeceo con el ritmo
    const solo = g > .55 && voz < .3 && oido.densidad('gtrAg') > 3;
    rig.rot('cadera', 0, n3 * .15, -vaiven * .6);
    rig.rot('columna', (solo ? -.12 : .04) + n * .03, n2 * .1, vaiven * .4);
    rig.rot('pecho', fuerte ? -.06 : 0, n3 * .08, 0);
    capaHumana(rig, st, t, en);
    // a dónde mira: a la cámara (y sonríe), al público, a sus compañeros o al mástil
    st.cambio = (st.cambio || 0) - dt;
    if (st.cambio <= 0) {
      const r = Math.random();
      st.objetivo = r < .22 ? 'camara' : r < .5 ? 'publico' : r < .64 ? 'basas' : r < .74 ? 'pancho' : r < .82 ? 'yayo' : 'mastil';
      if (solo && Math.random() < .5) st.objetivo = 'mastil';
      st.cambio = rnd(1.4, 4.2); st.puntoPublico = V(rnd(-6, 6), rnd(1.4, 2.5), rnd(6, 14));
      if (Math.random() < .55) st.parpadeo = 0;   // al voltear se parpadea
      if (st.objetivo === 'camara' || (fuerte && Math.random() < .5)) st.sonrisaHasta = t + rnd(1.5, 3.5);
    }
    const M = banda.musicos, obj = st.objetivo === 'camara' ? cam : st.objetivo === 'publico' ? st.puntoPublico :
      st.objetivo === 'mastil' && m.instr ? m.instr.pts.trastes[2].getWorldPosition(V()) : M[st.objetivo] && E[st.objetivo] && E[st.objetivo].cab ? E[st.objetivo].cab : V(0, 2.5, 8);
    m.raiz.updateMatrixWorld(true);
    const { yaw, pitch } = mirar(rig, st, dt, obj, .8);
    st.cabR = st.cabR || new Resorte(0, 150); const cabeceo = st.cabR.ir(golpeHumano(st, pul) * (fuerte ? .28 : .07 + en * .06), dt);
    rig.rot('cuello', pitch * .4 + cabeceo * .5, yaw * .45, n * .05);
    rig.rot('cabeza', pitch * .6 + cabeceo, yaw * .55, -yaw * .12 + n2 * .06);
    m.raiz.updateMatrixWorld(true);
    pies(m, st, dt, rig, .045);
    // brazos: izquierda en el mástil, derecha rasgueando
    if (m.instr) {
      const pts = m.instr.pts;
      st.traste = st.traste ?? 2; st.trasteR = st.trasteR || new Resorte3(V(), 90);
      if (oido.entre('bajo', t - dt, t) || (solo && Math.random() < dt * 8)) { if (Math.random() < (solo ? .7 : .25)) st.traste = clamp(st.traste + (Math.random() < .5 ? -1 : 1) * (solo ? 1 : 2), 0, 5); }
      const tr = pts.trastes[st.traste].getWorldPosition(V());
      const izq = st.trasteR.ir(tr, dt);
      const hI = rig.mundo('brazoI');
      rig.brazo('I', V().copy(izq).add(V(0, -.02, .02)), V(hI.x + .1, hI.y - .5, hI.z - .2));
      // rasgueo: abajo/arriba con cada golpe de guitarra
      const sig = oido.proximo('gtr', t - .01), ant = st.ultRasgo || -9;
      if (sig && sig.t - t < .02 && sig.t - t > -.03 && sig.t !== st.rasgoT) { st.rasgoT = sig.t; st.dirRasgo = -(st.dirRasgo || 1); st.ultRasgo = t; st.fRasgo = sig.f; }
      if (!oido.listo && au.beat) { st.dirRasgo = -(st.dirRasgo || 1); st.ultRasgo = t; st.fRasgo = .8; }
      const pasado = t - (st.ultRasgo || -9), amp = (.05 + (st.fRasgo || .5) * .07) * (g > .15 || !oido.listo ? 1 : .3);
      st.rasgo = st.rasgo || new Resorte(0, 900);
      const objR = pasado < .3 ? (st.dirRasgo || 1) * amp : 0;
      const r = st.rasgo.ir(objR, dt);
      const cu = pts.cuerdas.getWorldPosition(V());
      // el rasgueo va a lo ancho de las cuerdas (eje x del instrumento)
      const eje = V(1, 0, 0).applyQuaternion(m.instr.grupo.getWorldQuaternion(new THREE.Quaternion()));
      const der = V().copy(cu).addScaledVector(eje, r).add(V(0, .015, .04));
      const hD = rig.mundo('brazoD');
      rig.brazo('D', der, V(hD.x - .35, hD.y - .25, hD.z - .3));
    }
    // cara: parpadeo, mirada y sonrisa
    st.parp = st.parp ?? 3; st.parp -= dt;
    if (st.parpadeo === undefined) st.parpadeo = 1;
    if (st.parp <= 0) { st.parpadeo = 0; st.parp = Math.random() < .2 ? .25 : rnd(2, 5.5); }
    let par = 0;
    if (st.parpadeo < 1) { st.parpadeo += dt / .17; const p = st.parpadeo; par = p < .35 ? p / .35 : p < .5 ? 1 : 1 - (p - .5) / .5; }
    // los ojos se adelantan a la cabeza (como las personas: primero los ojos, luego la cara)
    const dCab = V().copy(obj).sub(rig.mundo('cabeza'));
    const ojX = clamp(Math.atan2(dCab.x, dCab.z) - yaw * 1.1, -1, 1), ojY = clamp(-Math.atan2(dCab.y, Math.hypot(dCab.x, dCab.z)) - pitch, -1, 1);
    st.ojo = st.ojo || { x: new Resorte(0, 700), y: new Resorte(0, 700) };
    const mx = st.ojo.x.ir(-ojX * 4, dt), my = st.ojo.y.ir(ojY * 3, dt);
    st.son = st.son || new Resorte(0, 30);
    const quiere = t < (st.sonrisaHasta || 0) ? (fuerte ? 1 : .55) : (Math.random() < .002 ? .3 : 0);
    const son = st.son.ir(quiere, dt);
    const ojosFelices = son > .8 && fuerte ? .95 : par;   // en los coros a veces cierra los ojos de felicidad
    m.cara.dibujar(Math.max(par, ojosFelices > .9 && Math.sin(t * .7) > .6 ? .95 : 0), mx, my, son);
    st.cab = rig.mundo('cabeza');
  }

  /* ---------- Pancho ---------- */
  function animarPancho(m, st, dt, t, oido, au, cam) {
    const rig = m.rig; rig.reset();
    const sec = oido.seccion(), en = oido.energia(), pul = oido.pulso(), ba = oido.env('bajo');
    const n = st.n(t, .8), n2 = st.n2(t, .8), n3 = st.n3(t, .5);
    const fuerte = sec === 3;
    // más relajado: se balancea lento, cada cuatro tiempos, y a veces se acerca a la batería
    const balanceo = Math.sin((pul.beat + pul.fase) * Math.PI / 2) * (.04 + en * .02);
    if (Math.random() < dt * .04) st.paseo = rnd(-.2, .3);
    st.rebR = st.rebR || new Resorte(0, 220); const reb = st.rebR.ir(golpeHumano(st, pul) * (.015 + (fuerte ? .03 : .01)), dt);
    const c = st.cadera.ir(V(balanceo + (st.paseo || 0) + n * .03, -reb - .02, n2 * .03), dt);
    rig.b.cadera.position.add(c);
    rig.rot('cadera', 0, -.15 + n3 * .12, -balanceo * .4);
    rig.rot('columna', .06 + n * .03 + (fuerte ? .06 : 0), n2 * .08, balanceo * .3);
    capaHumana(rig, st, t, en);
    st.cambio = (st.cambio || 0) - dt;
    if (st.cambio <= 0) { const r = Math.random(); st.objetivo = r < .3 ? 'yayo' : r < .5 ? 'teto' : r < .65 ? 'camara' : r < .85 ? 'publico' : 'mastil'; st.cambio = rnd(2, 5); st.puntoPublico = V(rnd(-6, 6), rnd(1.4, 2.4), rnd(6, 14)); }
    const obj = st.objetivo === 'camara' ? cam : st.objetivo === 'publico' ? st.puntoPublico : st.objetivo === 'mastil' && m.instr ? m.instr.pts.trastes[3].getWorldPosition(V()) : E[st.objetivo] && E[st.objetivo].cab ? E[st.objetivo].cab : V(0, 2.5, 8);
    m.raiz.updateMatrixWorld(true);
    const { yaw, pitch } = mirar(rig, st, dt, obj, .75);
    st.cabR = st.cabR || new Resorte(0, 130); const cab = st.cabR.ir(golpeHumano(st, pul) * (fuerte ? .26 : .09 + ba * .07), dt);
    rig.rot('cuello', pitch * .4 + cab * .4, yaw * .45, 0); rig.rot('cabeza', pitch * .6 + cab, yaw * .55, n * .05);
    m.raiz.updateMatrixWorld(true);
    pies(m, st, dt, rig, .07);
    if (m.instr) {
      const pts = m.instr.pts;
      st.traste = st.traste ?? 2; st.trasteR = st.trasteR || new Resorte3(V(), 70);
      st.cuenta = st.cuenta || 0;
      oido.entre('bajo', t - dt, t, () => { st.pulsa = t; if (++st.cuenta % 4 === 0 && Math.random() < .6) st.traste = clamp(st.traste + (Math.random() < .5 ? -1 : 1), 0, 4); });
      if (!oido.listo && au.beat) st.pulsa = t;
      const izq = st.trasteR.ir(pts.trastes[st.traste].getWorldPosition(V()), dt), hI = rig.mundo('brazoI');
      rig.brazo('I', V().copy(izq).add(V(0, -.02, .02)), V(hI.x + .1, hI.y - .5, hI.z - .2));
      // punteo con los dedos: la mano se mete y sale de las cuerdas
      const p = t - (st.pulsa || -9), dedo = p < .18 ? Math.sin(p / .18 * Math.PI) * .035 : 0;
      const cu = pts.cuerdas.getWorldPosition(V()), hD = rig.mundo('brazoD');
      const eje = V(1, 0, 0).applyQuaternion(m.instr.grupo.getWorldQuaternion(new THREE.Quaternion()));
      rig.brazo('D', V().copy(cu).addScaledVector(eje, -.02 - dedo).add(V(0, .03, .05)), V(hD.x - .35, hD.y - .25, hD.z - .3));
    }
    st.cab = rig.mundo('cabeza');
  }

  /* ---------- Basas: canta ---------- */
  function animarBasas(m, st, dt, t, oido, au, cam) {
    const rig = m.rig, b = rig.b; rig.reset();
    const sec = oido.seccion(), en = oido.energia(), pul = oido.pulso(), voz = oido.env('voz');
    const n = st.n(t), n2 = st.n2(t), n3 = st.n3(t, .5);
    const fuerte = sec === 3;
    // ¿está cantando? (con un poco de memoria para no bajar el micrófono entre palabras)
    st.canta = st.canta || new Resorte(0, 12);
    const vozAdelante = Math.max(voz, oido.env('voz', oido.t + .25), oido.env('voz', oido.t + .5));
    const canta = st.canta.ir(vozAdelante > .3 ? 1 : 0, dt);
    // camina por el frente del escenario
    if (Math.random() < dt * (canta > .5 ? .06 : .12)) st.paseo = rnd(-1, 1);
    const balanceo = Math.sin((pul.beat + pul.fase) * Math.PI) * (.03 + en * .03);
    st.rebR = st.rebR || new Resorte(0, 240); const reb = st.rebR.ir(golpeHumano(st, pul) * (.02 + en * .02), dt);
    const c = st.cadera.ir(V((st.paseo || 0) * .9 + balanceo + n * .05, -reb - .03, n2 * .06 + canta * .04), dt);
    b.cadera.position.add(c);
    rig.rot('cadera', 0, n3 * .2, -balanceo * .5);
    rig.rot('columna', .04 + canta * .06 + n * .03 + (fuerte && canta < .5 ? .2 * Math.pow(1 - pul.fase, 3) : 0), n2 * .12, balanceo * .3);
    rig.rot('pecho', canta * .04, n3 * .08, 0);
    capaHumana(rig, st, t, en);
    // mira al público casi siempre; en notas largas sube la cara
    st.cambio = (st.cambio || 0) - dt;
    if (st.cambio <= 0) { const r = Math.random(); st.objetivo = r < .35 ? 'camara' : r < .85 ? 'publico' : r < .93 ? 'teto' : 'pancho'; st.cambio = rnd(1.2, 3.5); st.puntoPublico = V(rnd(-8, 8), rnd(1.5, 3.5), rnd(5, 16)); }
    const obj = st.objetivo === 'camara' ? cam : st.objetivo === 'publico' ? st.puntoPublico : E[st.objetivo] && E[st.objetivo].cab ? E[st.objetivo].cab : V(0, 2, 8);
    m.raiz.updateMatrixWorld(true);
    const { yaw, pitch } = mirar(rig, st, dt, obj, .85);
    const larga = canta > .6 && voz > .6 ? -.12 : 0;
    st.cabR = st.cabR || new Resorte(0, 150); const cab = st.cabR.ir(golpeHumano(st, pul) * (canta > .5 ? .05 : fuerte ? .32 : .09), dt);
    rig.rot('cuello', pitch * .4 + larga + cab * .4, yaw * .45, 0); rig.rot('cabeza', pitch * .6 + larga + cab, yaw * .55, n * .08);
    m.raiz.updateMatrixWorld(true);
    pies(m, st, dt, rig, .07);
    // boca: abre con la voz (rápido al abrir, un poco más lento al cerrar) y "articula" con los golpes de voz
    st.boca = st.boca || new Resorte(0, 900);
    let ab = canta > .3 ? clamp((voz - .18) * 1.5, 0, 1) : 0;
    const pv = oido.proximo('voz', t - .06); if (pv && Math.abs(pv.t - t) < .05) st.silaba = t;
    ab *= .65 + .35 * Math.abs(Math.sin((t - (st.silaba || 0)) * 13));
    if (!oido.listo) ab = canta > .3 ? clamp(au.mid * 1.6 - .15, 0, 1) : 0;
    const bo = st.boca.ir(ab, dt, ab > st.boca.x ? 1600 : 500);
    if (b.quijada) b.quijada.rotation.x = bo * .2;
    // la boca abierta: un óvalo negro que crece con la voz
    if (m.boca) { const vis = bo > .04; m.boca.visible = vis; if (vis) m.boca.scale.set(.016 + bo * .007, .004 + bo * .022, 1); }
    m.raiz.updateMatrixWorld(true);
    // brazo derecho con el micrófono: a la boca cuando canta; a la altura del pecho cuando no
    const cabW = rig.mundo('cabeza'), frente = V(0, 0, 1).applyQuaternion(b.cabeza.getWorldQuaternion(new THREE.Quaternion()));
    const boca = V().copy(cabW).add(V(0, .03, 0)).addScaledVector(frente, .11);
    const pecho = rig.mundo('pecho').add(V(-.12, .05, .3));
    st.mic = st.mic || new Resorte3(pecho, 60);
    const micObj = V().lerpVectors(pecho, boca, sst(.2, .7, canta));
    const micP = st.mic.ir(micObj, dt);
    const hD = rig.mundo('brazoD');
    rig.brazo('D', V().copy(micP).addScaledVector(frente, -.07).add(V(0, -.05, 0)), V(hD.x - .4, hD.y - .5, hD.z - .1));
    // la mano izquierda: libre; en los coros se levanta, a veces señala al público
    st.gesto = (st.gesto || 0) - dt;
    if (st.gesto <= 0) { st.gestoTipo = fuerte && Math.random() < .6 ? 'arriba' : canta > .5 && Math.random() < .5 ? 'abierta' : Math.random() < .3 ? 'señala' : 'baja'; st.gesto = rnd(1.5, 3.5); }
    const hI = rig.mundo('brazoI');
    const objI = st.gestoTipo === 'arriba' ? V(hI.x + .25, hI.y + .55 + Math.pow(1 - pul.fase, 2) * .05, hI.z + .15)
      : st.gestoTipo === 'abierta' ? V(hI.x + .3, hI.y - .22, hI.z + .32) : st.gestoTipo === 'señala' ? V(hI.x + .2, hI.y + .1, hI.z + .55) : V(hI.x + .18, hI.y - .5, hI.z + .12);
    st.manoI = st.manoI || new Resorte3(objI, 25);
    rig.brazo('I', st.manoI.ir(objI, dt), V(hI.x + .5, hI.y - .3, hI.z - .4));
    // dedos: el micrófono bien agarrado; la otra mano según el gesto (puño, abierta, relajada)
    dedos(rig, 'D', 1.3, 1.15, .75, true);
    const gI = st.gestoTipo === 'arriba' ? [1.5, 1.45, .9] : st.gestoTipo === 'abierta' ? [.08, .05, .05] : st.gestoTipo === 'señala' ? [.7, .9, .6] : [.38 + n * .08, .3, .2];
    st.dedI = st.dedI || [new Resorte(.3, 60), new Resorte(.3, 60), new Resorte(.2, 60)];
    dedos(rig, 'I', st.dedI[0].ir(gI[0], dt), st.dedI[1].ir(gI[1], dt), st.dedI[2].ir(gI[2], dt), true);
    // el micrófono en la mano
    if (m.mic) {
      const mano = rig.mundo('manoD'), haciaBoca = V().copy(boca).sub(mano).normalize();
      m.mic.position.copy(mano).addScaledVector(haciaBoca, .05).add(V(-.01, .02, 0));
      m.mic.quaternion.setFromUnitVectors(V(0, 1, 0), canta > .4 ? haciaBoca : V(0, 1, .3).normalize());
    }
    st.cab = cabW;
  }

  banda.update = (dt, t, oido, au, cam) => {
    if (!banda.listo) return;
    camara.copy(cam.position);
    if (oido.analisis !== oidoAnt) { oidoAnt = oido.analisis; golpesYayo = planear(oido); if (E.yayo) for (const L of ['I', 'D']) E.yayo.manos[L].i = 0; }
    const M = banda.musicos;
    try {
      if (M.basas) animarBasas(M.basas, E.basas, dt, t, oido, au, camara);
      if (M.teto) animarTeto(M.teto, E.teto, dt, t, oido, au, camara);
      if (M.pancho) animarPancho(M.pancho, E.pancho, dt, t, oido, au, camara);
      if (M.yayo) animarYayo(M.yayo, E.yayo, dt, t, oido, au);
    } catch (e) { if (!banda._err) { banda._err = 1; console.warn('Concierto: animación', e); } }
  };
  // para la cámara: dónde está la cabeza de cada uno
  banda.cabeza = n => (E[n] && E[n].cab) || (banda.musicos[n] ? banda.musicos[n].raiz.position.clone().add(V(0, 1.6, 0)) : V(0, 3, 0));
  banda.golpesBat = golpesBat; banda._E = E;
  return banda;
}
