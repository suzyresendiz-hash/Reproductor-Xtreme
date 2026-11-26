/* =============================================================================
   Motor de la "Pista de tubos" (versión 3).

   Lo que hace:
   - Carrera de 8 naves que dura lo que dura la canción. Tu nave sale en una
     posición distinta cada vez y va rebasando a las demás hasta quedar primera
     antes de la meta. Si rozas a otra nave o la pared, saltan chispas.
   - 6 mundos (mundos.js) y 7 climas (clima.js).
   - Sombras reales del sol (la malla del tubo proyecta su sombra en el piso),
     luces de la pista que iluminan de verdad alrededor de la nave, reflejos del
     cielo en metal, vidrio y pintura.

   Cómo se mantiene ligero:
   - El tubo está partido en trozos: sólo se dibujan los que están a la vista.
   - Las sombras cubren un área pequeña que sigue a tu nave.
   - Pocas luces reales que se mueven a las lámparas más cercanas.
   - Lluvia y nieve calculadas en la tarjeta de video.
   - Los mundos se construyen al visitarlos y se guardan; lo lejano usa piezas simples.
============================================================================= */
import * as THREE from '../vendor/three.module.min.js';
import { tuboTex, tuboRemake, sueloTex, sueloLuces, metal, bocanada, util } from './texturas.js';
import { MUNDOS, ORDEN_MUNDOS, CONSTRUIR } from './mundos.js';
import { crearNave, animarNave, nivelNave, DISENOS, toberasMundo, INFO, VARIANTES } from './naves.js';
import { mergeGeometries } from '../vendor/jsm/utils/BufferGeometryUtils.js';
import { crearClima } from './clima.js';
import { crearSonidoNaves } from './sonido-naves.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = s => { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const azar = sem => () => { sem = (sem * 1664525 + 1013904223) >>> 0; return sem / 4294967296; };

/* ---------------- Cielo: degradado, sol o luna, nubes, estrellas, nebulosa y relámpagos ---------------- */
export function crearCielo() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      arriba: { value: new THREE.Color() }, horizonte: { value: new THREE.Color() }, abajo: { value: new THREE.Color() },
      solDir: { value: new THREE.Vector3(0, .3, -1).normalize() }, solCol: { value: new THREE.Color() }, solTam: { value: 900 },
      nubeCol: { value: new THREE.Color() }, nubes: { value: .5 }, t: { value: 0 }, estrellas: { value: 0 }, nebulosa: { value: 0 },
      relampago: { value: 0 }, oscuro: { value: 0 }
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize((modelMatrix * vec4(position,1.)).xyz - cameraPosition); gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position,1.); gl_Position.z = gl_Position.w; }`,
    fragmentShader: `
      uniform vec3 arriba, horizonte, abajo, solDir, solCol, nubeCol; uniform float solTam, nubes, t, estrellas, nebulosa, relampago, oscuro; varying vec3 vDir;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      float fbm(vec2 p){ float s = 0., a = .5; for(int i=0;i<5;i++){ s += n(p)*a; p *= 2.03; a *= .5; } return s; }
      void main(){
        vec3 d = normalize(vDir); float y = d.y;
        vec3 c = y > 0. ? mix(horizonte, arriba, pow(y, .55)) : mix(horizonte, abajo, pow(-y, .4));
        // nebulosa (espacio)
        if (nebulosa > 0.) {
          vec2 q = vec2(atan(d.z, d.x) * .8, d.y * 2.);
          float a = fbm(q * 1.6 + 3.), b = fbm(q * 2.4 - 7.);
          c += nebulosa * (vec3(.45, .12, .55) * pow(a, 3.) * 1.6 + vec3(.05, .25, .5) * pow(b, 3.) * 1.4);
        }
        // estrellas
        if (estrellas > 0.) {
          vec3 p = d * 260.; vec3 id = floor(p); float r = h3(id);
          float st = step(.996, r) * smoothstep(.45, .0, length(fract(p) - .5)) * (r - .996) * 250.;
          c += vec3(st) * estrellas * (1. - nubes * .8) * (.75 + .25 * sin(t * 3. + r * 50.));
        }
        float s = max(dot(d, solDir), 0.);
        c += solCol * (pow(s, solTam) * 7. + pow(s, 40.) * .45 + pow(s, 6.) * .18) * (1. - oscuro * .8);
        if (y > .01 && nubes > .01) {
          vec2 uv = d.xz / (y + .12) * .9 + vec2(t * .012, t * .004);
          float k = fbm(uv * 1.6), cob = smoothstep(1. - nubes, 1.15 - nubes * .6, k) * smoothstep(.01, .25, y);
          float luz = .65 + .35 * fbm(uv * 1.6 + solDir.xz * .08) + pow(s, 8.) * .6;
          vec3 nc = nubeCol * luz * (1. - oscuro * .55) + solCol * pow(s, 10.) * .3;
          nc += vec3(.8, .85, 1.) * relampago * 2.5 * (.5 + k);
          c = mix(c, nc, cob * .92);
        }
        c += vec3(.6, .65, .8) * relampago * .5;
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(2600, 32, 16), mat);
  m.frustumCulled = false; m.renderOrder = -10;
  return m;
}

const r1 = util.ruido(256, 3), r2 = util.ruido(256, 4);
const fbmT = (x, z) => { let s = 0, a = 1, f = 1 / 260; for (let i = 0; i < 5; i++) { s += r1(x * f + 50, z * f + 50) * a; a *= .5; f *= 2.05; } return s / 1.94; };

/* ---------------- Chispas: rayitas incandescentes con gravedad hacia el piso ---------------- */
export function crearChispas(n) {
  const pos = new Float32Array(n * 6), col = new Float32Array(n * 6), vel = new Float32Array(n * 3), vida = new Float32Array(n), grav = new Float32Array(n * 3);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const lin = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  lin.frustumCulled = false;
  let cursor = 0;
  return {
    obj: lin,
    emitir(p, dirBase, abajo, cuantas, fuerza) {
      for (let k = 0; k < cuantas; k++) {
        const i = cursor; cursor = (cursor + 1) % n;
        const v = new THREE.Vector3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize().multiplyScalar(fuerza * rnd(.3, 1)).addScaledVector(dirBase, fuerza * .6);
        vel.set([v.x, v.y, v.z], i * 3); grav.set([abajo.x * 40, abajo.y * 40, abajo.z * 40], i * 3);
        pos.set([p.x, p.y, p.z, p.x, p.y, p.z], i * 6); vida[i] = rnd(.35, .9);
      }
    },
    update(dt) {
      for (let i = 0; i < n; i++) {
        if (vida[i] <= 0) continue;
        vida[i] -= dt;
        const o = i * 3, q = i * 6;
        vel[o] += grav[o] * dt; vel[o + 1] += grav[o + 1] * dt; vel[o + 2] += grav[o + 2] * dt;
        pos[q] += vel[o] * dt; pos[q + 1] += vel[o + 1] * dt; pos[q + 2] += vel[o + 2] * dt;
        pos[q + 3] = pos[q] - vel[o] * .025; pos[q + 4] = pos[q + 1] - vel[o + 1] * .025; pos[q + 5] = pos[q + 2] - vel[o + 2] * .025;
        const f = Math.max(0, vida[i]) * 2.2;
        col[q] = 3 * f; col[q + 1] = 2.2 * f; col[q + 2] = 1.1 * f; col[q + 3] = 2 * f; col[q + 4] = .7 * f; col[q + 5] = .1 * f;
        if (vida[i] <= 0) col.fill(0, q, q + 6);
      }
      geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true;
    }
  };
}

/* trazado de cada circuito del remake: radio con armónicos (nunca se cruza consigo mismo en planta),
   alturas y tirabuzones propios */
export const TRAZADOS = {
  neo:        { n: 20, r: 420, sx: 1.25, sz: .85, h: [[2, 120, .4], [3, 70, 1.8], [5, 28, .2]], y: [[2, 30, 1.1], [3, 16, .3]], tb: [[.22, 1], [.6, -1]] },
  factory:    { n: 22, r: 400, sx: 1.1, sz: 1.0, h: [[2, 150, 2.2], [3, 40, .7], [4, 34, 1.4]], y: [[1, 40, 0], [3, 22, 1.4]], tb: [[.35, 1], [.78, -1]] },
  underwater: { n: 26, r: 420, sx: 1.0, sz: 1.0, h: [[3, 110, .9], [4, 46, 2.1], [6, 20, .4]], y: [[2, 34, .6], [5, 8, 1.2]], tb: [[.15, -1], [.45, 1], [.8, -1]] },
  space:      { n: 22, r: 480, sx: 1.15, sz: .9, h: [[2, 90, 1.5], [3, 90, .2], [5, 26, 2.5]], y: [[2, 80, .3], [3, 34, 2.0]], tb: [[.12, 1], [.37, -1], [.62, 1], [.87, -1]] },
  mega:       { n: 24, r: 440, sx: 1.5, sz: .7, h: [[2, 60, .1], [3, 50, 1.3], [4, 26, 2.6]], y: [[2, 40, 2.0], [4, 8, .9]], tb: [[.28, 1], [.71, 1]] }
};
const valido = m => ORDEN_MUNDOS.includes(m);
export function crearPista(ctx) {
  const { c, Q, sprite, renderer, portada } = ctx;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(72, 16 / 9, .2, 5200);
  const D = Q.densidad, SEG = Q.seg, R = 7;

  /* ---------- El circuito ---------- */
  const pref0 = ctx.pref ? ctx.pref() : {};
  const mundo0 = valido(ctx.mundoInicial) ? ctx.mundoInicial : valido(pref0.mundo) ? pref0.mundo : ORDEN_MUNDOS[Math.floor(Math.random() * ORDEN_MUNDOS.length)];
  const M0 = MUNDOS[mundo0], TR = TRAZADOS[M0.trazado], REMAKE = !!M0.estilo, OSCURO = !!(M0.noche || M0.submarino);
  const ctrl = [];
  if (TR) for (let i = 0; i < TR.n; i++) {
    const a = i / TR.n * Math.PI * 2; let r = TR.r, y = 0;
    for (const [k, am, f] of TR.h) r += am * Math.sin(k * a + f);
    for (const [k, am, f] of TR.y) y += am * Math.sin(k * a + f);
    ctrl.push(new THREE.Vector3(Math.cos(a) * r * TR.sx, y, Math.sin(a) * r * TR.sz));
  } else for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2, rr = 380 + Math.sin(i * 2.3) * 120 + Math.cos(i * 1.1) * 40;
    ctrl.push(new THREE.Vector3(Math.cos(a) * rr, Math.sin(i * 1.7) * 46 + Math.cos(i * .9) * 22, Math.sin(a) * rr * .8));
  }
  const curva = new THREE.CatmullRomCurve3(ctrl, true, 'catmullrom', .5);
  const L = curva.getLength(), marcos = curva.computeFrenetFrames(SEG, true);
  /* tirabuzones: en tres tramos del circuito el piso da una vuelta completa alrededor del tubo;
     todo (piso, bordillos, naves y cámaras) gira con él porque el marco del circuito gira */
  const TIRABUZONES = TR ? TR.tb : [[.2, 1], [.53, -1], [.82, 1]], MEDIO = 75 / L;
  const giroEn = u => { u = ((u % 1) + 1) % 1; let g = 0; for (const [c, sg] of TIRABUZONES) g += sg * Math.PI * 2 * sm(c - MEDIO, c + MEDIO, u); return g; };
  const _n2 = new THREE.Vector3();
  const P = new THREE.Vector3(), Tg = new THREE.Vector3(), Nn = new THREE.Vector3(), Bn = new THREE.Vector3(), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
  function marco(u) {
    u = ((u % 1) + 1) % 1;
    curva.getPointAt(u, P);
    const f = u * SEG, i = Math.floor(f) % SEG, j = (i + 1) % SEG, k = f - Math.floor(f);
    Tg.copy(marcos.tangents[i]).lerp(marcos.tangents[j], k).normalize();
    Nn.copy(marcos.normals[i]).lerp(marcos.normals[j], k).normalize();
    Bn.copy(marcos.binormals[i]).lerp(marcos.binormals[j], k).normalize();
    const g = giroEn(u); if (g) { const c = Math.cos(g), sn = Math.sin(g); _n2.copy(Nn).multiplyScalar(c).addScaledVector(Bn, sn); Bn.multiplyScalar(c).addScaledVector(Nn, -sn); Nn.copy(_n2); }
  }
  const enPared = (u, ang, rad, out) => { marco(u); return out.copy(P).addScaledVector(Nn, Math.cos(ang) * rad).addScaledVector(Bn, Math.sin(ang) * rad); };
  const muestras = []; for (let i = 0; i < 240; i++) muestras.push(curva.getPointAt(i / 240));
  const lejosDePista = (x, z, min) => muestras.every(m => (m.x - x) ** 2 + (m.z - z) ** 2 > min * min);

  /* ---------- Cielo, luces y niebla ---------- */
  const cielo = crearCielo(); scene.add(cielo);
  const sol = new THREE.DirectionalLight(0xffffff, 2.5); scene.add(sol, sol.target);
  if (Q.sombras) {
    sol.castShadow = true; sol.shadow.mapSize.set(Q.sombras, Q.sombras);
    const sc = sol.shadow.camera; sc.left = -45; sc.right = 45; sc.top = 45; sc.bottom = -45; sc.near = 10; sc.far = 900;
    sol.shadow.bias = -.0006; sol.shadow.normalBias = .06;
  }
  const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1); scene.add(hemi);
  scene.fog = new THREE.FogExp2(0xffffff, .001);
  const pmrem = new THREE.PMREMGenerator(renderer);
  let envRT = null;

  /* ---------- El tubo, partido en trozos para dibujar sólo lo visible ---------- */
  const tubeGeo = new THREE.TubeGeometry(curva, SEG, R, Q.radial, true);
  { // torcer el tubo igual que el marco (los tirabuzones)
    const pa = tubeGeo.attributes.position, na = tubeGeo.attributes.normal, P0 = new THREE.Vector3(), d = new THREE.Vector3();
    for (let i = 0; i <= SEG; i++) {
      const g = giroEn(i / SEG); if (!g) continue;
      const c = Math.cos(g), sn = Math.sin(g), N0 = marcos.normals[i % SEG], B0 = marcos.binormals[i % SEG], T0 = marcos.tangents[i % SEG];
      curva.getPointAt(i / SEG, P0);
      for (let j = 0; j <= Q.radial; j++) {
        const k = i * (Q.radial + 1) + j;
        for (const [at, base] of [[pa, P0], [na, null]]) {
          d.fromBufferAttribute(at, k); if (base) d.sub(base);
          const a = d.dot(N0), b = d.dot(B0), t0 = d.dot(T0);
          d.set(0, 0, 0).addScaledVector(N0, a * c - b * sn).addScaledVector(B0, a * sn + b * c).addScaledVector(T0, t0); if (base) d.add(base);
          at.setXYZ(k, d.x, d.y, d.z);
        }
      }
    }
    pa.needsUpdate = na.needsUpdate = true;
  }
  const tubeMat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, alphaTest: .5, alphaToCoverage: Q.msaa > 0, metalness: 1, roughness: 1, envMapIntensity: .75, normalScale: new THREE.Vector2(.9, .9) });
  const tubeSombra = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaTest: .5, side: THREE.DoubleSide });
  const NCH = 32, porTrozo = Math.ceil(SEG / NCH), idx = tubeGeo.index.array, tramos = [];
  for (let k = 0; k < NCH; k++) {
    const a = k * porTrozo, b = Math.min(SEG, a + porTrozo); if (a >= b) break;
    const g = new THREE.BufferGeometry();
    for (const nombre in tubeGeo.attributes) g.setAttribute(nombre, tubeGeo.attributes[nombre]);
    g.setIndex(new THREE.BufferAttribute(idx.slice(a * Q.radial * 6, b * Q.radial * 6), 1));
    const centro = new THREE.Vector3(); let rad = 0; const pts = [];
    for (let s = a; s <= b; s += Math.max(1, Math.floor((b - a) / 8))) pts.push(curva.getPointAt(s / SEG));
    pts.forEach(p => centro.add(p)); centro.divideScalar(pts.length); pts.forEach(p => { rad = Math.max(rad, p.distanceTo(centro)); });
    g.boundingSphere = new THREE.Sphere(centro, rad + R + 2);
    const m = new THREE.Mesh(g, tubeMat); m.matrixAutoUpdate = false; m.receiveShadow = true; m.castShadow = !!Q.sombras && !REMAKE;   // tubo de vidrio: sólo las costillas dan sombra m.customDepthMaterial = tubeSombra;
    scene.add(m); tramos.push(m);
  }
  /* vidrio del tubo (remake): una capa que sólo brilla en los bordes (efecto Fresnel) y con
     reflejos que corren, encima de las paredes transparentes; no tapa la vista del escenario */
  const vidrioMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    uniforms: { col: { value: new THREE.Color(0x6ad0ff) }, k: { value: .45 }, t: { value: 0 } },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying vec2 vU;
      void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vU = uv; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 col; uniform float k, t; varying vec3 vN; varying vec3 vV; varying vec2 vU;
      void main(){ float arriba = smoothstep(.255, .225, vU.y) + smoothstep(.745, .775, vU.y); if (arriba < .01) discard;
        float f = pow(1. - abs(dot(vN, vV)), 2.5);
        float vet = pow(.5 + .5 * sin(vU.x * 1400. + vU.y * 40. - t * 2.), 18.) * .35;
        gl_FragColor = vec4(col * (f * .9 + .04 + vet * f) * k * arriba, 1.); }`
  });
  let lucesNeon = null;
  if (REMAKE) for (const m of tramos) { const v = new THREE.Mesh(m.geometry, vidrioMat); v.matrixAutoUpdate = false; v.renderOrder = 3; v.castShadow = false; scene.add(v); }

  const metalTex = metal();
  const matMetal = new THREE.MeshStandardMaterial({ map: metalTex, metalness: .75, roughness: .45, envMapIntensity: 1 });
  for (const ang of [.9, -.9, 2.2, -2.2, Math.PI]) {
    const pts = []; for (let i = 0; i < 400; i++) pts.push(enPared(i / 400, ang, R + .9, new THREE.Vector3()));
    const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), Math.round(SEG * .35), ang === Math.PI ? .55 : .3, 6, true), matMetal);   // (antes 62 mil triángulos; a lo lejos se ve igual)
    m.matrixAutoUpdate = false; m.castShadow = !!Q.sombras; scene.add(m);
  }
  /* Un InstancedMesh que recorre toda la pista se dibuja completo aunque casi todo quede
     detrás de la cámara (y otra vez para las sombras). Partirlo en trozos a lo largo del
     circuito deja que el motor descarte lo que no se ve. */
  // geoLejos: versión ligera que se dibuja en los trozos lejanos (más allá de "dist")
  function trocear(im, largo = 8, geoLejos = null, dist = 220) {
    const n = im.count; if (n <= largo * 1.5) return [im];
    const out = [], m = new THREE.Matrix4(), c = new THREE.Color();
    for (let a = 0; a < n; a += largo) {
      const k = Math.min(largo, n - a), t = new THREE.InstancedMesh(im.geometry, im.material, k);
      for (let i = 0; i < k; i++) { im.getMatrixAt(a + i, m); t.setMatrixAt(i, m); if (im.instanceColor) { im.getColorAt(a + i, c); t.setColorAt(i, c); } }
      t.castShadow = im.castShadow; t.receiveShadow = im.receiveShadow; t.renderOrder = im.renderOrder; t.frustumCulled = im.frustumCulled; t.name = im.name;
      t.computeBoundingSphere();
      if (!geoLejos) { out.push(t); continue; }
      const lod = new THREE.LOD(), c = t.boundingSphere.center.clone(), tl = new THREE.InstancedMesh(geoLejos, im.material, k);
      for (let i = 0; i < k; i++) { t.getMatrixAt(i, m); tl.setMatrixAt(i, m); }
      tl.castShadow = false; tl.computeBoundingSphere();
      lod.position.copy(c); t.position.copy(c).negate(); tl.position.copy(c).negate();
      lod.addLevel(t, 0); lod.addLevel(tl, dist); out.push(lod);
    }
    im.dispose(); return out;
  }
  const NF = Math.floor(L / (REMAKE ? 22 : 32)), q = new THREE.Quaternion(), eje = new THREE.Vector3(0, 0, 1), uno = new THREE.Vector3(1, 1, 1), m4 = new THREE.Matrix4();
  const dm = new THREE.Object3D();
  /* marco de celosía: dos aros unidos por puntales en zigzag y rayos hacia la malla */
  const celosia = (() => {
    const partes = [], sinI = g => { const n = g.index ? g.toNonIndexed() : g; return n; };
    partes.push(sinI(new THREE.TorusGeometry(R + .85, .2, 6, Q.radial + 8)), sinI(new THREE.TorusGeometry(R + 2.1, .26, 6, Q.radial + 8)));
    const NZ = 24, a3 = new THREE.Vector3(), b3 = new THREE.Vector3(), o = new THREE.Object3D();
    for (let k = 0; k < NZ; k++) {
      const a = k / NZ * Math.PI * 2, b = (k + .5) / NZ * Math.PI * 2;
      for (const [r1, a1, r2, a2] of [[R + .85, a, R + 2.1, b], [R + 2.1, b, R + .85, (k + 1) / NZ * Math.PI * 2]]) {
        a3.set(Math.cos(a1) * r1, Math.sin(a1) * r1, (k % 2 ? .6 : -.6)); b3.set(Math.cos(a2) * r2, Math.sin(a2) * r2, (k % 2 ? -.6 : .6));
        const g = new THREE.BoxGeometry(.14, .14, a3.distanceTo(b3)); o.position.copy(a3).lerp(b3, .5); o.lookAt(b3); o.updateMatrix(); g.applyMatrix4(o.matrix); partes.push(sinI(g));
      }
      if (k % 2 === 0) { const g = new THREE.BoxGeometry(.3, 1.3, .3); g.translate(0, R + 1.48, 0); g.rotateZ(a - Math.PI / 2); partes.push(sinI(g)); }
    }
    for (const g of partes) for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    return mergeGeometries(partes);
  })();
  const costilla = REMAKE ? (() => {
    const partes = [new THREE.TorusGeometry(R + .55, .42, 6, Q.radial + 8).toNonIndexed(), new THREE.TorusGeometry(R + 1.15, .22, 5, Q.radial + 8).toNonIndexed()];
    for (let k = 0; k < 8; k++) { const g = new THREE.BoxGeometry(.5, 1.2, .9); g.translate(0, R + .9, 0); g.rotateZ(k / 8 * Math.PI * 2 + Math.PI / 8); partes.push(g.toNonIndexed()); }
    for (const g of partes) for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    return mergeGeometries(partes);
  })() : null;
  const marcosM = new THREE.InstancedMesh(costilla || celosia, matMetal, NF);
  const lucesM = new THREE.InstancedMesh(new THREE.TorusGeometry(R + .2, REMAKE ? .14 : .1, 4, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), NF);
  const lampM = new THREE.InstancedMesh(new THREE.BoxGeometry(2.2, .25, 3.4), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), NF * 2);
  const lampPos = [];
  for (let i = 0; i < NF; i++) {
    marco(i / NF); q.setFromUnitVectors(eje, Tg); m4.compose(P, q, uno); marcosM.setMatrixAt(i, m4); lucesM.setMatrixAt(i, m4);
    for (let s = 0; s < 2; s++) {
      const uu = (i + s * .5) / NF; enPared(uu, Math.PI, R - .15, tmp); marco(uu);
      dm.position.copy(tmp); dm.up.copy(tmp2.copy(tmp).sub(P).normalize()); dm.lookAt(tmp2.copy(tmp).add(Tg)); dm.updateMatrix(); lampM.setMatrixAt(i * 2 + s, dm.matrix);
      lampPos.push(enPared(uu, Math.PI, R - 1.2, new THREE.Vector3()));
    }
  }
  /* (se quitaron los haces de luz de las lámparas: se veían como láseres en la vista) */
  const conoMat = { uniforms: { col: { value: new THREE.Color() }, k: { value: 0 }, t: { value: 0 } } };

  marcosM.castShadow = !!Q.sombras;
  // de lejos el marco de celosía se ve sólo como sus dos aros, y el aro de luz con menos lados
  const celosiaLejos = REMAKE ? new THREE.TorusGeometry(R + .7, .45, 4, 18) : mergeGeometries([new THREE.TorusGeometry(R + .85, .2, 4, 18).toNonIndexed(), new THREE.TorusGeometry(R + 2.1, .26, 4, 18).toNonIndexed()]);
  scene.add(...trocear(marcosM, 5, celosiaLejos, 230), ...trocear(lucesM, 6, new THREE.TorusGeometry(R + .2, .1, 3, 20), 230), ...trocear(lampM, 10));

  /* ---------- Relieve de la pista: bordillos, tachas, refuerzos, flechas en curvas y pórticos ---------- */
  const BANDA = (.66 - .5) * Math.PI * 2;                       // medio ancho del piso (en radianes)
  const bordTex = (() => {
    const cv = util.lienzo(256, 64), x = cv.getContext('2d'); x.fillStyle = '#e8e8e8'; x.fillRect(0, 0, 256, 64); x.fillStyle = '#c81e28';
    for (let i = -64; i < 320; i += 64) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 32, 0); x.lineTo(i + 64, 64); x.lineTo(i + 32, 64); x.fill(); }
    x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(0, 0, 256, 6); x.fillRect(0, 58, 256, 6);
    return util.tex(cv);
  })();
  const matBord = new THREE.MeshStandardMaterial({ map: bordTex, roughness: .55, metalness: .3, side: THREE.DoubleSide });
  // remake: bordillos de metal oscuro con un leve brillo del neón del circuito (en vez de rojo y blanco)
  if (REMAKE) { matBord.map = null; matBord.color.set('#2c3038'); matBord.metalness = .8; matBord.roughness = .35; matBord.emissive.set(M0.estilo.neon).multiplyScalar(.18); }
  // barrido de un perfil a lo largo del circuito, partido en trozos para que se recorte lo que no se ve
  function barrido(perfil, angBase, desde, hasta, pasos) {
    const pos = [], uv = [], ind = [], nP = perfil.length, v3 = new THREE.Vector3();
    let dist = 0, prev = null;
    for (let i = 0; i <= pasos; i++) {
      const uu = desde + (hasta - desde) * i / pasos; marco(uu);
      if (prev) dist += prev.distanceTo(P); prev = P.clone();
      perfil.forEach(([dr, da], k) => { enPared(uu, angBase + da, R - dr, v3); pos.push(v3.x, v3.y, v3.z); uv.push(dist / 6, k / (nP - 1)); });
    }
    for (let i = 0; i < pasos; i++) for (let k = 0; k < nP - 1; k++) { const a = i * nP + k, b = a + nP; ind.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ind); g.computeVertexNormals(); g.computeBoundingSphere();
    return g;
  }
  const perfilBord = s => [[0, s * .01], [.22, s * 0], [.3, s * -.02], [.3, s * -.06], [.22, s * -.08], [0, s * -.09]];
  const TROZOS = 24;
  for (let k = 0; k < TROZOS; k++) {
    const a = k / TROZOS, b = (k + 1) / TROZOS, n = Math.ceil(SEG / TROZOS);
    for (const s of [1, -1]) { const m = new THREE.Mesh(barrido(perfilBord(s), s * (BANDA + .1), a, b, n), matBord); m.castShadow = m.receiveShadow = !!Q.sombras; m.matrixAutoUpdate = false; scene.add(m); }
  }
  // tachas reflejantes sobre las líneas de carril
  const NT = Math.floor(L / 6) * 2, tachas = new THREE.InstancedMesh(new THREE.BoxGeometry(.2, .1, .42), new THREE.MeshStandardMaterial({ color: 0xb8b8b8, emissive: 0xffc860, emissiveIntensity: .25, metalness: .5, roughness: .35 }), NT);
  for (let i = 0; i < NT / 2; i++) for (const s of [1, -1]) {
    const uu = i / (NT / 2); enPared(uu, s * BANDA / 3, R - .05, tmp); marco(uu);
    dm.position.copy(tmp); dm.up.copy(tmp2.copy(P).sub(tmp).normalize()); dm.lookAt(tmp2.copy(tmp).add(Tg)); dm.updateMatrix(); tachas.setMatrixAt(i * 2 + (s > 0 ? 0 : 1), dm.matrix);
  }
  tachas.computeBoundingSphere(); scene.add(...trocear(tachas, 40));
  // diagonales de refuerzo entre los rieles exteriores
  const rieles = [.9, 2.2, Math.PI, -2.2, -.9], NB = Math.floor(L / 8), braces = new THREE.InstancedMesh(new THREE.BoxGeometry(.16, .16, 1), matMetal, NB * 4);
  let nb = 0;
  for (let i = 0; i < NB; i++) for (let k = 0; k < 4; k++) {
    const u1 = i / NB, u2 = (i + 1) / NB, a1 = rieles[k], a2 = rieles[k + 1];
    const p1 = enPared(u1, i % 2 ? a1 : a2, R + .9, new THREE.Vector3()), p2 = enPared(u2, i % 2 ? a2 : a1, R + .9, new THREE.Vector3());
    dm.up.set(0, 1, 0); dm.position.copy(p1).lerp(p2, .5); dm.lookAt(p2); dm.scale.set(1, 1, p1.distanceTo(p2)); dm.updateMatrix(); braces.setMatrixAt(nb++, dm.matrix);
  }
  dm.scale.set(1, 1, 1); braces.count = nb; braces.computeBoundingSphere(); braces.castShadow = !!Q.sombras; scene.add(...trocear(braces, 30));
  // flechas amarillas en las paredes de las curvas
  const flechaTex = (() => {
    const cv = util.lienzo(256, 128), x = cv.getContext('2d'); x.fillStyle = '#16181c'; x.fillRect(0, 0, 256, 128);
    x.fillStyle = '#ffcf1a'; for (const ox of [20, 100, 180]) { x.beginPath(); x.moveTo(ox, 14); x.lineTo(ox + 40, 64); x.lineTo(ox, 114); x.lineTo(ox + 26, 114); x.lineTo(ox + 66, 64); x.lineTo(ox + 26, 14); x.fill(); }
    x.strokeStyle = '#ffcf1a'; x.lineWidth = 6; x.strokeRect(3, 3, 250, 122);
    return util.tex(cv, { rep: false });
  })();
  const senales = [], curv = new THREE.Vector3();
  for (let i = 0; i < Math.floor(L / 20); i++) {
    const uu = i / Math.floor(L / 20); marco(uu); const t1 = Tg.clone(); marco(uu + 6 / L); curv.copy(Tg).sub(t1);
    if (curv.length() < .03) continue;
    marco(uu); const lado = curv.dot(Bn) > 0 ? -1 : 1;                 // en la pared de afuera de la curva
    senales.push({ uu, lado });
  }
  const senalM = new THREE.InstancedMesh(new THREE.PlaneGeometry(5, 2.5), new THREE.MeshStandardMaterial({ map: flechaTex, emissive: 0xffffff, emissiveMap: flechaTex, emissiveIntensity: .35, roughness: .6, side: THREE.DoubleSide }), Math.max(1, senales.length));
  senales.forEach((d, i) => {
    const ang = d.lado * (BANDA + .55); enPared(d.uu, ang, R - .2, tmp); marco(d.uu);
    const centro = P.clone(); dm.position.copy(tmp); dm.up.copy(Tg).multiplyScalar(1); dm.lookAt(centro); dm.rotateZ(Math.PI / 2); dm.updateMatrix(); senalM.setMatrixAt(i, dm.matrix);
  });
  senalM.count = senales.length; senalM.computeBoundingSphere(); scene.add(...trocear(senalM, 8));
  // pórticos con pantallas cada ~240 m
  const NG = Math.floor(L / 240), porticoGeo = (() => {
    const g = []; const viga = new THREE.BoxGeometry(2 * R + 4, .9, 1.2); viga.translate(0, R + 1.2, 0); g.push(viga.toNonIndexed());
    for (const sx of [-1, 1]) { const p = new THREE.BoxGeometry(.9, 2 * R + 3, 1.2); p.translate(sx * (R + 1.6), 0, 0); g.push(p.toNonIndexed()); }
    return mergeGeometries(g);
  })();
  const porticos = new THREE.InstancedMesh(porticoGeo, matMetal, NG), pantallas = new THREE.InstancedMesh(new THREE.PlaneGeometry(6, 1.6), new THREE.MeshBasicMaterial({ map: flechaTex, color: new THREE.Color(1.3, 1.3, 1.3), toneMapped: false, side: THREE.DoubleSide }), NG);
  for (let i = 0; i < NG; i++) {
    const uu = (i + .5) / NG; marco(uu);
    dm.position.copy(P); dm.up.copy(Nn).negate(); dm.lookAt(tmp.copy(P).add(Tg)); dm.updateMatrix(); porticos.setMatrixAt(i, dm.matrix);
    enPared(uu, Math.PI, R - .9, tmp); marco(uu); dm.position.copy(tmp); dm.up.copy(Nn).negate(); dm.lookAt(tmp2.copy(tmp).sub(Tg)); dm.updateMatrix(); pantallas.setMatrixAt(i, dm.matrix);
  }
  porticos.castShadow = !!Q.sombras; porticos.computeBoundingSphere(); pantallas.computeBoundingSphere(); scene.add(porticos, pantallas);

  /* luces reales: unas pocas que saltan a las lámparas más cercanas, y la del motor */
  const pool = [];
  for (let i = 0; i < Q.luces; i++) { const l = new THREE.PointLight(0xffffff, 0, 26, 2); scene.add(l); pool.push(l); }


  /* ---------- Terreno y pilares ---------- */
  let terr = MUNDOS.fabrica.terreno;
  const alturaSuelo = (x, z) => {
    if (!terr) return -400;
    const dist = Math.hypot(x, z * 1.15), bowl = sm(820, 1900, dist) * terr.borde * (1 + fbmT(x * .5, z * .5));
    return terr.base + (fbmT(x, z) - .5) * terr.rugo * 2 + bowl + Math.max(0, (fbmT(x * 2.3, z * 2.3) - .6)) * terr.rugo * 3 * sm(600, 1400, dist);
  };
  const NP = Math.floor(L / 96), pilares = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), matMetal, NP), zapatas = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), matMetal, NP);
  function ponerPilares() {
    for (let i = 0; i < NP; i++) {
      marco(i / NP); const piso = alturaSuelo(P.x, P.z), top = P.y - R - 1, h = Math.max(2, top - piso);
      dm.up.set(0, 1, 0); dm.position.set(P.x, piso + h / 2, P.z); dm.rotation.set(0, Math.atan2(Tg.x, Tg.z), 0); dm.scale.set(3.2, h, 3.2); dm.updateMatrix(); pilares.setMatrixAt(i, dm.matrix);
      dm.position.set(P.x, top + .5, P.z); dm.scale.set(10, 1.6, 4); dm.updateMatrix(); zapatas.setMatrixAt(i, dm.matrix);
    }
    dm.scale.set(1, 1, 1);
    pilares.instanceMatrix.needsUpdate = true; zapatas.instanceMatrix.needsUpdate = true; pilares.computeBoundingSphere(); zapatas.computeBoundingSphere();
  }
  scene.add(pilares, zapatas);
  const TS = 4800, TN = Q.terreno;
  const terrGeo = new THREE.PlaneGeometry(TS, TS, TN, TN); terrGeo.rotateX(-Math.PI / 2);
  terrGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(terrGeo.attributes.position.count * 3), 3));
  const terrMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, metalness: 0 });
  const terreno = new THREE.Mesh(terrGeo, terrMat); terreno.matrixAutoUpdate = false; scene.add(terreno);
  function moldearTerreno(M, nieve) {
    terr = M.terreno;
    terreno.visible = pilares.visible = zapatas.visible = !!terr;
    if (!terr) return;
    const p = terrGeo.attributes.position, col = terrGeo.attributes.color, base = new THREE.Color(M.baseSuelo), roca = new THREE.Color(M.roca), cima = new THREE.Color(M.cima), k = new THREE.Color(), blanco = new THREE.Color(0xf4f8ff);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), y = alturaSuelo(x, z); p.setY(i, y);
      const alto = sm(terr.base + 60, terr.base + terr.borde * .9, y);
      k.copy(base).lerp(roca, sm(.1, .5, alto)).lerp(cima, sm(.62, .85, alto) * (M === MUNDOS.fabrica || M.base === 'fabrica' ? .5 : 1));
      if (nieve) k.lerp(blanco, .55 + alto * .4);
      const v = .85 + fbmT(x * 3, z * 3) * .3; col.setXYZ(i, k.r * v, k.g * v, k.b * v);
    }
    p.needsUpdate = true; col.needsUpdate = true; terrGeo.computeVertexNormals(); terrGeo.computeBoundingSphere();
    const luces = M.suelo === 'noche' || M.suelo === 'futura';
    const s = luces ? sueloLuces(M.suelo === 'noche' ? 'noche' : 'futura') : sueloTex(M.suelo);
    for (const t of Object.values(s)) t.repeat.set(60, 60);
    terrMat.map = s.map; terrMat.normalMap = s.normalMap || null; terrMat.emissiveMap = s.emissiveMap || null;
    terrMat.emissive.set(luces ? 0xffffff : 0x000000); terrMat.emissiveIntensity = M.suelo === 'noche' ? 1.4 : .6; terrMat.needsUpdate = true;
    ponerPilares();
  }

  /* ---------- Pasillo libre alrededor del tubo ----------
     Después de armar un mundo se revisa cada objeto con su tamaño y giro reales; lo que
     cruzaría el tubo (o quedaría pegado a él) se quita. Así nada se ve atravesado. */
  const PASILLO = R + 4.5, CELDA = 40, rejilla = new Map();
  {
    const n = Math.ceil(L / 3);
    for (let i = 0; i < n; i++) {
      const p = curva.getPointAt(i / n), k = Math.floor(p.x / CELDA) + ',' + Math.floor(p.y / CELDA) + ',' + Math.floor(p.z / CELDA);
      let c = rejilla.get(k); if (!c) rejilla.set(k, c = []); c.push(p);
    }
  }
  const _inv = new THREE.Matrix4(), _mw = new THREE.Matrix4(), _q = new THREE.Vector3(), _c = new THREE.Vector3(), _bb = new THREE.Box3(), _sph = new THREE.Sphere();
  // ¿la caja local "caja" (con la matriz mundo "mw") pasa a menos de PASILLO del eje del tubo?
  function tocaPista(caja, mw) {
    _sph.copy(caja.getBoundingSphere(_sph)).applyMatrix4(mw);
    const rr = _sph.radius + PASILLO, c = _sph.center;
    _inv.copy(mw).invert();
    const x0 = Math.floor((c.x - rr) / CELDA), x1 = Math.floor((c.x + rr) / CELDA), y0 = Math.floor((c.y - rr) / CELDA), y1 = Math.floor((c.y + rr) / CELDA), z0 = Math.floor((c.z - rr) / CELDA), z1 = Math.floor((c.z + rr) / CELDA);
    if ((x1 - x0 + 1) * (y1 - y0 + 1) * (z1 - z0 + 1) > 300000) return false;   // sólo el fondo enorme (cielo) no aplica
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) {
      const cel = rejilla.get(x + ',' + y + ',' + z); if (!cel) continue;
      for (const p of cel) {
        if (p.distanceToSquared(c) > rr * rr) continue;
        // punto más cercano de la caja (en su espacio), de vuelta al mundo
        _q.copy(p).applyMatrix4(_inv); caja.clampPoint(_q, _c); _c.applyMatrix4(mw);
        if (_c.distanceToSquared(p) < PASILLO * PASILLO) return true;
      }
    }
    return false;
  }
  const _cero = new THREE.Matrix4().makeScale(0, 0, 0);
  function despejar(grupo) {
    grupo.updateMatrixWorld(true);
    let quitados = 0; const grandes = [];
    const revisar = o => {
      if (o.userData.libre) return;        // libre: se mueve sola (ya esquiva el tubo) o cruza el tubo a propósito (el mar)
      o.children.forEach(revisar);
      if (!o.isMesh || !o.geometry) return;
      const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox(); if (!g.boundingBox || g.boundingBox.isEmpty()) return;
      if (o.isInstancedMesh) {
        let cambio = false;
        for (let i = 0; i < o.count; i++) {
          o.getMatrixAt(i, _mw); if (_mw.determinant() === 0) continue;
          _mw.premultiply(o.matrixWorld);
          if (tocaPista(g.boundingBox, _mw)) { o.setMatrixAt(i, _cero); cambio = true; quitados++; }
        }
        if (cambio) { o.instanceMatrix.needsUpdate = true; o.computeBoundingSphere(); }
      } else if (tocaPista(g.boundingBox, o.matrixWorld)) {
        // un objeto suelto grande (montaña, isla) no se quita: se empuja lejos del tubo
        const tam = g.boundingBox.getSize(_q).length() * o.matrixWorld.getMaxScaleOnAxis();
        if (tam < 120) { o.visible = false; quitados++; } else grandes.push(o);
      }
    };
    revisar(grupo);
    for (const o of grandes) {
      // alejarlo poco a poco desde el punto más cercano de la pista hasta que no toque
      o.getWorldPosition(_c); let mejor = null, dm2 = Infinity;
      for (const cel of rejilla.values()) for (const p of cel) { const d = (p.x - _c.x) ** 2 + (p.z - _c.z) ** 2; if (d < dm2) { dm2 = d; mejor = p; } }
      const dir = new THREE.Vector3(_c.x - mejor.x, 0, _c.z - mejor.z); if (dir.lengthSq() < 1e-6) dir.set(1, 0, 0); dir.normalize();
      for (let k = 0; k < 30 && tocaPista(o.geometry.boundingBox, o.matrixWorld); k++) { o.position.addScaledVector(dir, 12); o.updateMatrixWorld(true); }
      quitados++;
    }
    return quitados;
  }

  /* ---------- Kit para construir mundos ---------- */
  const humoTex = bocanada();
  // recursos compartidos con la pista: nunca se liberan al cambiar de mundo
  const protegidos = new Set([matMetal, humoTex, ctx.brillo, sprite].filter(Boolean));
  const K = {
    D, rnd, sm, r2, cam, matMetal, brillo: ctx.brillo, sprite, alturaSuelo, lejosDePista,
    /* parte un InstancedMesh grande por zonas del mapa: así la sombra y la cámara sólo
       dibujan las zonas cercanas en vez de todo el bosque */
    partir(im, celda = 450) {
      const grupos = new Map(), m = new THREE.Matrix4(), c = new THREE.Color(), p = new THREE.Vector3();
      for (let i = 0; i < im.count; i++) { im.getMatrixAt(i, m); p.setFromMatrixPosition(m); const k = Math.floor(p.x / celda) + ',' + Math.floor(p.z / celda); if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(i); }
      const g = new THREE.Group();
      for (const idx of grupos.values()) {
        const t = new THREE.InstancedMesh(im.geometry, im.material, idx.length);
        idx.forEach((i, j) => { im.getMatrixAt(i, m); t.setMatrixAt(j, m); if (im.instanceColor) { im.getColorAt(i, c); t.setColorAt(j, c); } });
        t.castShadow = im.castShadow; t.receiveShadow = im.receiveShadow; t.computeBoundingSphere(); g.add(t);
      }
      im.dispose(); return g;
    },
    /* ¿una esfera de radio "rad" en (x,y,z) queda fuera del pasillo del tubo? */
    libre(x, y, z, rad = 0) {
      const rr = PASILLO + rad; _c.set(x, y, z);
      const x0 = Math.floor((x - rr) / CELDA), x1 = Math.floor((x + rr) / CELDA), y0 = Math.floor((y - rr) / CELDA), y1 = Math.floor((y + rr) / CELDA), z0 = Math.floor((z - rr) / CELDA), z1 = Math.floor((z + rr) / CELDA);
      for (let a = x0; a <= x1; a++) for (let b = y0; b <= y1; b++) for (let c = z0; c <= z1; c++) {
        const cel = rejilla.get(a + ',' + b + ',' + c); if (cel) for (const p of cel) if (p.distanceToSquared(_c) < rr * rr) return false;
      }
      return true;
    },
    /* ¿una órbita (círculo de radio r a la altura y, con elipse ez en z) nunca toca el tubo? */
    orbitaLibre(r, y, rad = 0, ez = 1) {
      const n = Math.max(24, Math.ceil(r * 6.283 / (PASILLO + rad)));
      for (let i = 0; i < n; i++) { const a = i / n * 6.283; if (!K.libre(Math.cos(a) * r, y, Math.sin(a) * r * ez, rad)) return false; }
      return true;
    },
    lugares(n, min, rmax, sep = 0, rmin = 0) {
      const out = [];
      for (let t = 0; t < n * 20 && out.length < n; t++) {
        const a = Math.random() * Math.PI * 2, r = Math.sqrt(rmin * rmin + Math.random() * (rmax * rmax - rmin * rmin)), x = Math.cos(a) * r, z = Math.sin(a) * r;
        if (min && !lejosDePista(x, z, min)) continue;
        if (sep && out.some(o => (o.x - x) ** 2 + (o.z - z) ** 2 < sep * sep)) continue;
        out.push({ x, z, y: alturaSuelo(x, z) });
      }
      return out;
    },
    instancia(geo, mat, datos, fn) {
      const im = new THREE.InstancedMesh(geo, mat, Math.max(1, datos.length)), o = new THREE.Object3D();
      datos.forEach((d, i) => { o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); fn(d, o, i); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
      im.count = datos.length; im.computeBoundingSphere(); return im;
    },
    /* muchas lucecitas en una sola llamada de dibujo (balizas, ventanas, tráfico) */
    puntosLuz(n, tam) {
      const g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), cl = new Float32Array(n * 3), k = new THREE.Color();
      g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('color', new THREE.BufferAttribute(cl, 3));
      const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: tam, map: ctx.brillo, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      pts.frustumCulled = false;
      return {
        pts,
        pon(i, x, y, z) { p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z; },
        color(i, hex, f = 1) { k.set(hex).multiplyScalar(f); cl[i * 3] = k.r; cl[i * 3 + 1] = k.g; cl[i * 3 + 2] = k.b; },
        listo() { g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true; }
      };
    },
    nubeHumo(n, color, opac) { const a = []; for (let i = 0; i < n; i++) a.push(new THREE.Sprite(new THREE.SpriteMaterial({ map: humoTex, color, transparent: true, opacity: opac, depthWrite: false, fog: true }))); return a; }
  };

  /* ---------- Relleno del suelo: lo que da relieve visto desde lejos ---------- */
  function relleno(nombre) {
    const g = new THREE.Group(), rocaM = new THREE.MeshStandardMaterial({ color: 0x8a7a6a, roughness: 1, flatShading: true });
    const rocaGeo = new THREE.IcosahedronGeometry(1, 1); { const p = rocaGeo.attributes.position; for (let i = 0; i < p.count; i++) { const k = .75 + r2(p.getX(i) * 3 + 5, p.getZ(i) * 3 + p.getY(i)) * .5; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * .6, p.getZ(i) * k); } rocaGeo.computeVertexNormals(); }
    const caja = new THREE.BoxGeometry(1, 1, 1);
    const pal = { fabrica: [0x8a5a3a, 0x3a5a7a, 0xa8a090, 0x6a3a2a], ciudad: [0xb8c0cc, 0x8a96a6, 0xd8dce4, 0x6a7686], nocturna: [0x2a2a38, 0x3a3048, 0x1e2230, 0x4a3a50], futurista: [0xf0f4f6, 0xd8e4ea, 0xc0d0d8, 0xffffff], bosque: [0x6a7060, 0x5a6050, 0x7a8070, 0x4a5040] }[nombre] || [0x888888];
    const urbano = ['fabrica', 'ciudad', 'nocturna', 'futurista'].includes(nombre);
    if (urbano) {
      // manzanas bajas, contenedores y bodegas
      const sitios = K.lugares(Math.round(900 * D), 22, 1500, 9);
      const m = K.instancia(caja, new THREE.MeshStandardMaterial({ roughness: .8, metalness: .2 }), sitios, (d, o) => {
        const w = rnd(6, 18), h = nombre === 'fabrica' ? rnd(3, 9) : rnd(4, 26); o.position.set(d.x, d.y + h / 2 - 1, d.z); o.rotation.y = rnd(0, 3.14); o.scale.set(w, h, rnd(6, 18));
      });
      const k = new THREE.Color(); sitios.forEach((d, i) => { k.set(pal[i % pal.length]).multiplyScalar(rnd(.8, 1.1)); m.setColorAt(i, k); });
      m.receiveShadow = true; g.add(m);
      // calles: franjas oscuras en cuadrícula
      if (nombre !== 'fabrica') {
        const calles = []; for (let i = -14; i <= 14; i++) calles.push({ i, h: true }, { i, h: false });
        g.add(K.instancia(caja, new THREE.MeshStandardMaterial({ color: nombre === 'futurista' ? 0x9fb0b8 : 0x2a2c30, roughness: .9, emissive: nombre === 'nocturna' ? 0x302010 : 0x000000 }), calles, (d, o) => {
          const y = (terr ? terr.base : 0) + 1; o.position.set(d.h ? 0 : d.i * 110, y, d.h ? d.i * 110 : 0); o.scale.set(d.h ? 3200 : 8, .6, d.h ? 8 : 3200);
        }));
      }
    }
    const rocas = K.lugares(Math.round((urbano ? 220 : 520) * D), 18, 1700, 0);
    const rm = K.instancia(rocaGeo, rocaM, rocas, (d, o) => { const sc = Math.pow(Math.random(), 2) * 14 + 2; o.position.set(d.x, d.y + sc * .2, d.z); o.rotation.set(rnd(0, 3), rnd(0, 6), 0); o.scale.setScalar(sc); });
    const k2 = new THREE.Color(); rocas.forEach((d, i) => { k2.set(pal[i % pal.length]).multiplyScalar(rnd(.6, .9)); rm.setColorAt(i, k2); });
    g.add(rm);
    return g;
  }

  /* ---------- Anuncios a los lados ---------- */
  function texAnuncio(texto, c1) {
    const cv = util.lienzo(512, 256), x = cv.getContext('2d');
    x.fillStyle = c1; x.fillRect(0, 0, 512, 256); x.fillStyle = 'rgba(255,255,255,.9)';
    for (let i = -256; i < 512; i += 64) { x.beginPath(); x.moveTo(i, 256); x.lineTo(i + 28, 256); x.lineTo(i + 140, 0); x.lineTo(i + 112, 0); x.fill(); }
    x.fillStyle = '#111'; x.fillRect(24, 64, 464, 128); x.fillStyle = '#ffd21a'; x.font = 'italic 900 78px Arial Black, Arial'; x.textAlign = 'center'; x.fillText(texto, 256, 158);
    x.strokeStyle = '#fff'; x.lineWidth = 10; x.strokeRect(5, 5, 502, 246);
    return util.tex(cv, { rep: false });
  }
  // anuncios junto al tubo con tus materiales: el logo de Tubo GP, el panel de neón y la rejilla cian
  const anunciosTex = ['anuncio-logo', 'anuncio-neon', 'anuncio-rejilla'].map(n => { const t = new THREE.TextureLoader().load('texturas/mapas/' + n + '.webp'); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; });
  const anuncios = [];
  for (let i = 0; i < 12; i++) {
    const u = (i + .3) / 12, ang = (i % 2 ? 1 : -1) * 1.15;
    const mat = new THREE.MeshStandardMaterial({ map: anunciosTex[i % 3], emissive: 0xffffff, emissiveMap: anunciosTex[i % 3], emissiveIntensity: .35, roughness: .5, side: THREE.DoubleSide });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(18, 9), mat);
    enPared(u, ang, R + 7, m.position); marco(u); m.up.copy(Nn).negate(); m.lookAt(tmp.copy(P)); m.userData.base = anunciosTex[i % 3];
    const marcoA = new THREE.Mesh(new THREE.BoxGeometry(19.4, 10.4, .6), matMetal); marcoA.position.copy(m.position); marcoA.quaternion.copy(m.quaternion); marcoA.translateZ(-.4);
    m.castShadow = marcoA.castShadow = !!Q.sombras;
    scene.add(m, marcoA); anuncios.push(m);
  }
  let anuncioCon;
  /* ---------- Semáforos pequeños a la orilla de la pista, con parte de la letra (o el nombre de la canción) ---------- */
  const SEM = [], semTex = [0, 1, 2].map(() => { const cv = util.lienzo(512, 128); return { cv, tx: util.tex(cv, { rep: false }) }; });
  const NSEM = Math.round(18 * Math.max(.6, D));
  for (let i = 0; i < NSEM; i++) {
    // que el semáforo no quede encima de una flecha de curva de la misma pared
    let uu = (i + .62) / NSEM; const s0 = i % 2 ? 1 : -1;
    for (let k = 0; k < 20 && senales.some(d => d.lado === s0 && Math.abs(((d.uu - uu + 1.5) % 1) - .5) * L < 6); k++) uu = (uu + 7 / L) % 1;
    SEM.push({ u: uu, s: s0 });
  }
  const semMat = new THREE.MeshStandardMaterial({ color: 0x2a2e36, metalness: .7, roughness: .4 });
  const postes = new THREE.InstancedMesh(new THREE.CylinderGeometry(.07, .09, 1.6, 8).translate(0, .8, 0), semMat, NSEM);
  const cajas = new THREE.InstancedMesh(new THREE.BoxGeometry(.42, 1.05, .32).translate(0, 2.05, 0), semMat, NSEM);
  const focos = ['#ff2a2a', '#ffc21a', '#2aff6a'].map((c, j) => new THREE.InstancedMesh(new THREE.SphereGeometry(.12, 12, 8).translate(0, 2.4 - j * .33, .17), new THREE.MeshBasicMaterial({ color: c, toneMapped: false }), NSEM));
  const letreros = semTex.map(t => new THREE.InstancedMesh(new THREE.PlaneGeometry(1.68, .42), new THREE.MeshBasicMaterial({ map: t.tx, toneMapped: false, side: THREE.DoubleSide }), Math.ceil(NSEM / 3)));
  { const tmp3 = new THREE.Vector3(), m0 = new THREE.Matrix4(), m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), cnt = [0, 0, 0];
    SEM.forEach((d, i) => {
      const ang = d.s * (BANDA + .46); enPared(d.u, ang, R - .04, tmp); marco(d.u);
      dm.position.copy(tmp); dm.up.copy(tmp2.copy(P).sub(tmp).normalize()); dm.lookAt(tmp2.copy(tmp).sub(Tg)); dm.scale.setScalar(1.7); dm.updateMatrix(); m0.copy(dm.matrix);
      postes.setMatrixAt(i, m0); cajas.setMatrixAt(i, m0); focos.forEach(f => f.setMatrixAt(i, m0));
      // el letrero va a lo largo del poste para que el texto se lea horizontal desde la nave
      const g = i % 3; m1.makeRotationZ((tmp2.copy(P).sub(tmp).dot(tmp3.crossVectors(Tg, Nn).negate()) > 0 ? 1 : -1) * Math.PI / 2).setPosition(0, .92, .2); letreros[g].setMatrixAt(cnt[g]++, m2.multiplyMatrices(m0, m1));
    });
    letreros.forEach((l, g) => { l.count = cnt[g]; l.computeBoundingSphere(); });
    [postes, cajas, ...focos].forEach(m => m.computeBoundingSphere());
  }
  scene.add(...[postes, cajas, ...focos, ...letreros].flatMap(m => trocear(m, 3)));
  let semVer = -1, semTitulo = '';
  function pintarSemaforos(textos) {
    semTex.forEach((t, j) => {
      const x = t.cv.getContext('2d'), W = 512, H = 128, txt = textos[j] || '';
      x.fillStyle = '#05070a'; x.fillRect(0, 0, W, H); x.strokeStyle = colLamp.getStyle(); x.lineWidth = 8; x.strokeRect(4, 4, W - 8, H - 8);
      x.textAlign = 'center'; x.textBaseline = 'middle';
      // frases largas en dos renglones (más legibles a toda velocidad)
      let lineas = [txt];
      if (txt.length > 18) { const m = txt.length / 2; let c = -1; for (let k = 0; k < txt.length; k++) if (txt[k] === ' ' && (c < 0 || Math.abs(k - m) < Math.abs(c - m))) c = k; if (c > 0) lineas = [txt.slice(0, c), txt.slice(c + 1)]; }
      const maxF = lineas.length > 1 ? 50 : 62; let f = maxF; const ancho = () => Math.max(...lineas.map(l => x.measureText(l).width));
      x.font = `900 ${f}px Arial`; while (ancho() > W - 36 && f > 24) { f -= 2; x.font = `900 ${f}px Arial`; }
      x.fillStyle = '#fff6d0'; x.shadowColor = colLamp.getStyle(); x.shadowBlur = 16;
      lineas.forEach((l, k) => x.fillText(l, W / 2, H / 2 + 2 + (k - (lineas.length - 1) / 2) * f * .98)); x.shadowBlur = 0;
      t.tx.needsUpdate = true;
    });
  }
  /* ---------- Video en los anuncios (tus videos) ---------- */
  let videoTex = null, videoVer = -1, videoOn = false;
  /* letra de la canción en las pantallas de los pórticos y en algunos anuncios */
  const letraCv = util.lienzo(1024, 272), letraTex = util.tex(letraCv, { rep: false }), letraAnCv = util.lienzo(512, 256), letraAnTex = util.tex(letraAnCv, { rep: false });
  let letraVer = -1, hayLetra = false;
  function pintarLetra(l) {
    const ajustarF = (x, t, f, max) => { x.font = `italic 900 ${f}px Arial Black, Arial`; const m = x.measureText(t).width; if (m > max) x.font = `italic 900 ${Math.max(18, f * max / m)}px Arial Black, Arial`; };
    { const x = letraCv.getContext('2d'), W = 1024, H = 272;
      x.fillStyle = '#05070c'; x.fillRect(0, 0, W, H); x.fillStyle = 'rgba(42,255,224,.06)'; for (let y = 0; y < H; y += 6) x.fillRect(0, y, W, 2);
      x.strokeStyle = '#ffcf1a'; x.lineWidth = 8; x.strokeRect(6, 6, W - 12, H - 12);
      x.fillStyle = '#ffcf1a'; x.font = '900 28px Arial'; x.textAlign = 'left'; x.fillText('♪ LETRA', 26, 46);
      x.textAlign = 'center'; x.textBaseline = 'middle';
      ajustarF(x, l.txt, 92, W - 80); x.fillStyle = '#fff'; x.shadowColor = '#2affe0'; x.shadowBlur = 18; x.fillText(l.txt, W / 2, H * .55); x.shadowBlur = 0;
      if (l.sig) { x.font = '700 34px Arial'; x.fillStyle = 'rgba(255,255,255,.55)'; x.fillText(l.sig.length > 60 ? l.sig.slice(0, 58) + '…' : l.sig, W / 2, H * .86); }
      letraTex.needsUpdate = true; }
    { const x = letraAnCv.getContext('2d'), W = 512, H = 256;
      x.fillStyle = '#c81e28'; x.fillRect(0, 0, W, H); x.fillStyle = '#111'; x.fillRect(14, 14, W - 28, H - 28);
      x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#ffd21a'; x.font = '900 22px Arial'; x.fillText('♪ EN VIVO', W / 2, 40);
      const pal = l.txt.split(' '), lin = ['']; for (const p of pal) { if ((lin[lin.length - 1] + ' ' + p).length > 18 && lin.length < 3) lin.push(p); else lin[lin.length - 1] = (lin[lin.length - 1] + ' ' + p).trim(); }
      x.fillStyle = '#fff'; lin.forEach((t, i) => { ajustarF(x, t, 50, W - 60); x.fillText(t, W / 2, H / 2 + 14 + (i - (lin.length - 1) / 2) * 54); });
      letraAnTex.needsUpdate = true; }
  }

  /* ---------- Las naves ----------
     Cada nave es un cuerpo con su propia posición en el circuito (s, en metros recorridos),
     velocidad, carril (ángulo sobre la pared del tubo) y velocidad lateral. Todo se mueve de
     forma continua: nadie se teletransporta; los rebases salen de la física. */
  const TOTAL = Q.naves;
  const navesK = { sprite, brillo: ctx.brillo };
  const miNave = (ctx.pref && DISENOS.includes(ctx.pref().nave)) ? ctx.pref().nave : DISENOS[0];
  const NUMS = [3, 12, 21, 5, 44, 9, 18, 31, 27, 63, 77, 88];
  const flota = [{ d: miNave, alt: null }];
  DISENOS.filter(d => d !== miNave).forEach(d => flota.push({ d, alt: null }));
  for (const d of DISENOS.slice().sort(() => Math.random() - .5)) { if (flota.length >= TOTAL) break; flota.push({ d, alt: VARIANTES[d] }); }
  flota.length = Math.min(flota.length, TOTAL);
  /* medidas reales de cada nave (sin fuego ni estela): medio ancho, cuánto baja bajo su centro y su largo */
  function medir(n) {
    n.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(n.matrixWorld).invert(), b = new THREE.Box3(), bb = new THREE.Box3(), mm = new THREE.Matrix4();
    n.userData.cuerpo.traverse(o => {
      if (!o.isMesh || !o.geometry || o.material.blending === THREE.AdditiveBlending) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      b.union(bb.copy(o.geometry.boundingBox).applyMatrix4(mm.multiplyMatrices(inv, o.matrixWorld)));
    });
    const d = n.userData;
    d.hw = Math.max(.8, -b.min.x, b.max.x); d.hb = Math.max(0, -b.min.y); d.alto = Math.max(.5, b.max.y); d.largo = Math.max(2, b.max.z - b.min.z);
    d.angMax = BANDA - (d.hw + .45) / R;                               // carril útil sin tocar la barrera
  }
  /* altura sobre el piso: lo que baja la nave + el piso que sube hacia las orillas + lo que baja el ala al inclinarse */
  const alturaNave = (n, giro = 0) => { const d = n.userData; return d.hb + .22 + d.hw * d.hw / (2 * R) + d.hw * Math.abs(Math.sin(giro)) + .06; };
  const naves = flota.map((f, i) => {
    // los rivales usan niveles de detalle y son un poco más chicos que tu nave (90 %)
    const n = crearNave(f.d, i, NUMS[i % NUMS.length], navesK, f.alt ? f.alt.colores : null, i !== 0);
    if (i !== 0) n.userData.cuerpo.scale.setScalar(.9);
    n.traverse(o => { if (o.isMesh) o.receiveShadow = true; });
    scene.add(n); medir(n);
    const inf = INFO[f.d];
    return {
      nave: n, yo: i === 0, i, nombre: f.alt ? f.alt.nombre : inf.nombre, num: f.alt ? f.alt.num : inf.num, color: n.userData.color,
      s: 0, v: 70, a: 0, va: 0, aObj: 0, giro: 0, deriva: 0, alcance: 0,
      ritmo: 1, base: 1, fase: Math.random() * 6, carril: 0,
      energia: Math.random() * .6, cargas: 0, turbo: 0, enfr: rnd(2, 6), lento: 0, rebase: 0, ladoRebase: 0,
      choqueT: 0, cinta: null, lock: null
    };
  });
  const yo = naves[0], jugador = yo.nave, rivales = naves.slice(1);
  const sonido = crearSonidoNaves(), sonNaves = naves.map((n, i) => ({ id: i, yo: n === yo, diseno: '', vel: 0, turbo: 0, pos: new THREE.Vector3() }));
  const cargaTex = nombre => { const t = new THREE.TextureLoader().load('texturas/' + nombre + '.webp'); t.colorSpace = THREE.SRGBColorSpace; return t; };
  /* campo magnético bajo cada nave: franjas de energía suaves sobre el piso, del color de la nave
     (sin anillos ni halo, para que no parezca un escudo) */
  const franjasTex = cargaTex('franjas'); franjasTex.wrapS = franjasTex.wrapT = THREE.RepeatWrapping;
  const campoVert = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`;
  const campoFrag = `uniform sampler2D tex; uniform vec3 col; uniform float t, k; varying vec2 vUv;
    void main(){ vec2 c = vUv - .5; float d = length(c * 2.); float m = smoothstep(1., .3, d);
      vec3 s1 = texture2D(tex, vec2(fract(vUv.y * .9 - t * .9), .12 + vUv.x * .76)).rgb;
      vec3 s2 = texture2D(tex, vec2(fract(vUv.y * .6 + t * .55 + .3), .88 - vUv.x * .76)).rgb;
      float lum = dot(s1 + s2, vec3(.333));
      vec3 r = mix((s1 + s2) * .5, col * lum * 1.2, .65) + col * .05 * m;
      gl_FragColor = vec4(r * m * m * (.22 + k * .35), 1.); }`;
  for (const n of naves) {
    const d = n.nave.userData, w = Math.min(.7, (d.hw * 1.1) / R), lg = d.largo * .65, NS = 20, NZ = 10, pos = [], uv = [], idx = [];
    for (let iz = 0; iz <= NZ; iz++) for (let ia = 0; ia <= NS; ia++) { const ph = -w + 2 * w * ia / NS, z = -lg + 2 * lg * iz / NZ; pos.push((R - .07) * Math.sin(ph), (R - .07) * Math.cos(ph), z); uv.push(ia / NS, iz / NZ); }
    for (let iz = 0; iz < NZ; iz++) for (let ia = 0; ia < NS; ia++) { const a = iz * (NS + 1) + ia; idx.push(a, a + 1, a + NS + 1, a + 1, a + NS + 2, a + NS + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const mat = new THREE.ShaderMaterial({ uniforms: { tex: { value: franjasTex }, col: { value: new THREE.Color(d.acento).lerp(d.colFlama || new THREE.Color(1, 1, 1), .5) }, t: { value: Math.random() * 9 }, k: { value: .3 } }, vertexShader: campoVert, fragmentShader: campoFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    const campo = new THREE.Mesh(g, mat); campo.matrixAutoUpdate = false; campo.frustumCulled = false; campo.renderOrder = 2; scene.add(campo); n.campo = campo;
  }
  const _X = new THREE.Vector3(), _Y = new THREE.Vector3(), _Z = new THREE.Vector3();
  function ponerCampo(n, dt, au) {
    const c = n.campo; c.visible = n.nave.visible && n.nave.userData.nivel < 2; if (!c.visible) return;
    marco(uDe(n.s)); _Y.copy(Nn).multiplyScalar(Math.cos(n.a)).addScaledVector(Bn, Math.sin(n.a)); _X.copy(Nn).multiplyScalar(-Math.sin(n.a)).addScaledVector(Bn, Math.cos(n.a)); _Z.crossVectors(_X, _Y);
    c.matrix.makeBasis(_X, _Y, _Z).setPosition(P); c.matrixWorldNeedsUpdate = true;
    const u0 = c.material.uniforms; u0.t.value += dt * (1 + n.v / 120 + n.turbo * 2); u0.k.value = (.25 + au.bass * .55 + au.pulse * .3 + n.turbo * .8) * (OSCURO ? 1.7 : 1);
  }
  /* chispazos (tu foto de chispas), boost (tu animación de 64 cuadros) y destellos de luz reales
     que se reflejan en la pintura de las naves */
  const chispaTex = cargaTex('chispas'), boostTex = cargaTex('boost');
  const chispazos = Array.from({ length: 12 }, () => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: chispaTex, color: 0xd88a50, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); sp.visible = false; scene.add(sp); return { sp, vida: 0, max: 1, e0: 1, e1: 2 }; });
  const boosts = Array.from({ length: 10 }, () => { const tx = boostTex.clone(); tx.repeat.set(1 / 8, 1 / 8); const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); sp.visible = false; scene.add(sp); return { sp, vida: 0, max: .9, e: 3, sigue: null, off: new THREE.Vector3() }; });
  const destellos = Array.from({ length: 2 }, () => { const l = new THREE.PointLight(0xffa040, 0, 16, 2); scene.add(l); return { l, i0: 0, vida: 0, max: .3 }; });
  let iCh = 0, iBo = 0, iDe = 0;
  function flash(p, color, fuerza, dur = .3) { const d = destellos[iDe++ % destellos.length]; d.l.position.copy(p).addScaledVector(_X.copy(cam.position).sub(p).normalize(), 1.2); /* un poco fuera de la superficie */ d.l.color.set(color); d.i0 = fuerza; d.vida = d.max = dur; }
  function chispazo(p, tam = 1, luz = 60) {
    if (p.distanceToSquared(cam.position) > 160 * 160) return;
    const c = chispazos[iCh++ % chispazos.length]; c.sp.visible = true; c.sp.position.copy(p); c.vida = c.max = rnd(.22, .38); c.e0 = .6 * tam; c.e1 = rnd(2.6, 3.6) * tam; c.sp.material.rotation = Math.random() * 6.28;
    if (luz) flash(p, 0xff9a40, luz * .55, .22);
  }
  function boostEn(n) {
    if (!n.nave.visible) return;
    const col = n.nave.userData.colFlama ? n.nave.userData.colFlama.clone().lerp(new THREE.Color(1, 1, 1), .25) : new THREE.Color(0x7affe0);
    n.nave.userData.motores.forEach(m => { const b = boosts[iBo++ % boosts.length]; b.sp.visible = true; b.vida = b.max = .9; b.e = 1.4 + m.r * 6; b.sigue = n.nave; b.off.set(m.x, m.y, m.z + .4); b.sp.material.color.copy(col).multiplyScalar(1.15); });
    flash(_Y.set(0, 1.4, n.nave.userData.largo * .5 + 1.2).applyMatrix4(n.nave.userData.cuerpo.matrixWorld).clone(), n.nave.userData.colFlama || 0x7affe0, n.yo ? 35 : 22, .4);
  }
  function moverChispazos(dt) {
    for (const c of chispazos) { if (c.vida <= 0) continue; c.vida -= dt; if (c.vida <= 0) { c.sp.visible = false; continue; } const k = 1 - c.vida / c.max; c.sp.scale.setScalar(c.e0 + (c.e1 - c.e0) * Math.sqrt(k)); c.sp.material.opacity = Math.min(1, (1 - k) * 1.6); }
    for (const b of boosts) {
      if (b.vida <= 0) continue; b.vida -= dt; if (b.vida <= 0) { b.sp.visible = false; continue; }
      const k = 1 - b.vida / b.max, fr = Math.min(63, Math.floor(k * 64));
      b.sp.material.map.offset.set((fr % 8) / 8, 1 - (Math.floor(fr / 8) + 1) / 8);
      if (b.sigue) b.sp.position.copy(b.off).applyMatrix4(b.sigue.userData.cuerpo.matrixWorld);
      b.sp.scale.setScalar(b.e * (.7 + k * .6)); b.sp.material.opacity = Math.min(1, (1 - k) * 2.2);
    }
    for (const d of destellos) { if (d.vida <= 0) { d.l.intensity = 0; continue; } d.vida -= dt; d.l.intensity = d.i0 * Math.max(0, d.vida / d.max) ** 1.5; }
  }
  /* luces que acompañan a tu nave: la del campo magnético (abajo) y la de las flamas (atrás) */
  const luzCampo = new THREE.PointLight(new THREE.Color(jugador.userData.acento), 0, 9, 2), luzFlama = new THREE.PointLight(jugador.userData.colFlama || 0x7ab0ff, 0, 14, 2);
  scene.add(luzCampo, luzFlama);
  /* en los circuitos oscuros, las naves rivales cercanas también iluminan la pista y a las demás:
     dos luces reales que se pasan a las rivales más cercanas a la cámara (con el color de sus flamas) */
  const lucesRiv = OSCURO ? [0, 1].map(() => { const l = new THREE.PointLight(0xffffff, 0, 16, 2); scene.add(l); return l; }) : [];
  /* bajo el agua: cardúmenes y tiburones nadando alrededor del tubo */
  let peces = null;
  if (M0.submarino) {
    const cuerpo = new THREE.OctahedronGeometry(1, 0).scale(.45, .55, 1.6).toNonIndexed(), cola = new THREE.ConeGeometry(.6, 1, 3).rotateX(Math.PI / 2).scale(.15, 1, 1).translate(0, 0, 2).toNonIndexed();
    const geo = mergeGeometries([cuerpo, cola]); geo.computeVertexNormals();
    const NPZ = Math.round(160 * Math.max(.6, D)), im = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .4, metalness: .3 }), NPZ);
    const datos = [], kc = new THREE.Color();
    for (let i = 0; i < NPZ; i++) {
      const tib = i < 8, c = curva.getPointAt(Math.random()), lado = new THREE.Vector3(rnd(-1, 1), rnd(-.3, .6), rnd(-1, 1)).normalize();
      datos.push({ c: c.clone().addScaledVector(lado, rnd(30, 90)), r: tib ? rnd(30, 60) : rnd(6, 22), y: rnd(-12, 30), w: (tib ? .15 : .4) * (Math.random() < .5 ? 1 : -1), f: Math.random() * 6.28, e: tib ? rnd(3.5, 5) : rnd(.5, 1.1) });
      im.setColorAt(i, tib ? kc.set(0x5a6a7a) : kc.setHSL(rnd(.5, .6) + (Math.random() < .2 ? -.45 : 0), .7, rnd(.45, .65)));
    }
    im.frustumCulled = false; scene.add(im); peces = { im, datos, o: new THREE.Object3D() };
  }
  const cintaJ = crearCinta(0xff3040); yo.cinta = cintaJ;

  /* curvatura lateral del circuito (para derrapes y para abrirse en las curvas) */
  const NCURV = 1024, curvLat = new Float32Array(NCURV);
  { const t1 = new THREE.Vector3();
    for (let i = 0; i < NCURV; i++) { const uu = i / NCURV; marco(uu); t1.copy(Tg); const b = Bn.clone(); marco(uu + 8 / L); curvLat[i] = Tg.clone().sub(t1).dot(b) / (8 / 1); } }
  const curvaEn = s0 => { const k = ((s0 / L) % 1 + 1) % 1 * NCURV; const i = Math.floor(k), f = k - i; return curvLat[i % NCURV] * (1 - f) + curvLat[(i + 1) % NCURV] * f; };
  const uDe = s0 => ((s0 / L) % 1 + 1) % 1;

  /* ---------- La carrera: cada canción es una carrera ---------- */
  const carrera = { pos: TOTAL, total: TOTAL, inicio: TOTAL, vel: 0, velMax: 0, turbos: 0, choques: 0, rebases: 0, robos: 0, robado: 0,
    energia: 0, cargas: 0, aviso: null, mapa: [],
    /* clasificación para la tabla de resultados: diferencia en segundos con quien va primero */
    clasificacion() {
      const orden = naves.slice().sort((a, b) => b.s - a.s), v0 = Math.max(40, yo.v);
      return orden.map(n => ({ nombre: n.nombre, num: n.num, color: n.color, gap: (orden[0].s - n.s) / v0, yo: n.yo }));
    }
  };
  let director = { final: 1, inicio: TOTAL, r: Math.random };
  function nuevaCarrera(clave) {
    const r = azar(hash(clave || Math.random()));
    const inicio = Math.min(TOTAL, 5 + Math.floor(r() * (TOTAL - 4)));       // sales entre 5º y último
    const x = r(), final = x < .68 ? 1 : x < .9 ? 2 : 3;                      // casi siempre ganas... pero no siempre
    director = { final, inicio, r };
    // parrilla de salida en dos filas escalonadas, alrededor de donde estás ahora
    const orden = rivales.slice().sort(() => r() - .5);
    orden.splice(inicio - 1, 0, yo);
    const s0 = yo.s + (inicio - 1) * 11;
    orden.forEach((n, k) => {
      n.s = s0 - k * 11; n.a = n.aObj = (k % 2 ? -.4 : .4) * Math.min(1, n.nave.userData.angMax / .5); n.va = 0; n.v = 70;
      n.base = n.yo ? 1 : .975 + r() * .05; n.fase = r() * 6; n.carril = (r() - .5) * .7; n.nivel = 'puntera';
      n.energia = r() * .5; n.cargas = 0; n.turbo = 0; n.lento = 0; n.rebase = 0; n.lock = null; n.choqueT = 0;
    });
    // no todas son igual de rápidas: unas pelean contigo, otras se van quedando y terminan regadas por el circuito
    const porNivel = rivales.slice().sort(() => r() - .5), nL = Math.round(rivales.length / 4), nM = Math.round(rivales.length / 4);
    porNivel.forEach((n, k) => {
      if (k < nL) { n.nivel = 'lenta'; n.base = .84 + r() * .05; }
      else if (k < nL + nM) { n.nivel = 'media'; n.base = .93 + r() * .035; }
    });
    carrera.inicio = inicio; carrera.pos = inicio; carrera.velMax = 0; carrera.turbos = 0; carrera.choques = 0; carrera.robos = 0; carrera.robado = 0;
    locks.forEach(l => l.fin());
  }

  /* chispas, clima */
  const chispas = crearChispas(Q.naves * 120); scene.add(chispas.obj);

  /* ---------- Explosiones del turbo: bola de fuego, onda expansiva y humo ---------- */
  const fuegoTex = (() => {
    const S = 128, cv = util.lienzo(S, S), x = cv.getContext('2d');
    for (let i = 0; i < 26; i++) {
      const r = 14 + Math.random() * 30, px = 64 + (Math.random() - .5) * 46, py = 64 + (Math.random() - .5) * 46, g = x.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, 'rgba(255,250,220,.9)'); g.addColorStop(.35, 'rgba(255,190,80,.7)'); g.addColorStop(.7, 'rgba(230,80,20,.35)'); g.addColorStop(1, 'rgba(120,20,0,0)');
      x.fillStyle = g; x.fillRect(0, 0, S, S);
    }
    const m = x.createRadialGradient(64, 64, 30, 64, 64, 64); m.addColorStop(0, 'rgba(0,0,0,0)'); m.addColorStop(1, 'rgba(0,0,0,1)');
    x.globalCompositeOperation = 'destination-out'; x.fillStyle = m; x.fillRect(0, 0, S, S);
    return util.tex(cv, { rep: false });
  })();
  const humoT = bocanada(), FX = [], vtmp = new THREE.Vector3();
  const fxPool = (n, crear) => { const a = []; for (let i = 0; i < n; i++) { const o = crear(); o.visible = false; scene.add(o); a.push({ o, vida: 0, max: 1, vel: new THREE.Vector3(), e0: 1, e1: 2 }); } return a; };
  const bolas = fxPool(Math.round(56 * Math.max(.6, D)), () => new THREE.Sprite(new THREE.SpriteMaterial({ map: fuegoTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
  const humos = fxPool(30, () => new THREE.Sprite(new THREE.SpriteMaterial({ map: humoT, color: 0x50484a, transparent: true, depthWrite: false })));
  const ondas = fxPool(10, () => new THREE.Mesh(new THREE.RingGeometry(.86, 1, 48), new THREE.MeshBasicMaterial({ color: 0xffc890, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })));
  const restos = new THREE.InstancedMesh(new THREE.BoxGeometry(.12, .05, .18), matMetal, 60); restos.frustumCulled = false; scene.add(restos);
  const rdat = Array.from({ length: 60 }, () => ({ vida: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler() }));
  let iB = 0, iH = 0, iO = 0, iR = 0;
  const lanzar = (arr, i, p, vel, vida, e0, e1) => { const f = arr[i % arr.length]; f.o.visible = true; f.o.position.copy(p); f.vel.copy(vel); f.vida = f.max = vida; f.e0 = e0; f.e1 = e1; return f; };
  function explotar(p, dir, abajo, k = 1) {
    for (let i = 0; i < 5; i++) lanzar(bolas, iB++, vtmp.copy(p).add(new THREE.Vector3(rnd(-.3, .3), rnd(-.3, .3), rnd(-.3, .3)).multiplyScalar(k)), dir.clone().multiplyScalar(rnd(4, 12)).add(new THREE.Vector3(rnd(-2, 2), rnd(-2, 2), rnd(-2, 2))), rnd(.3, .55), .5 * k, rnd(2.2, 3.4) * k);
    for (let i = 0; i < 2; i++) lanzar(humos, iH++, p, dir.clone().multiplyScalar(rnd(2, 5)).addScaledVector(abajo, -1.5), rnd(.9, 1.4), 1 * k, 5 * k);
    const o = lanzar(ondas, iO++, p, new THREE.Vector3(), .3, .4 * k, 3.2 * k); o.o.lookAt(vtmp.copy(p).add(dir));
    chispas.emitir(p, dir, abajo, Math.round(22 * k), 16);
  }
  function chocar(p, dir, abajo) {
    chispas.emitir(p, dir, abajo, 90, 26); chispazo(p, 1.3, 40);
    lanzar(bolas, iB++, p, dir.clone().multiplyScalar(3), .18, .4, 1.8);
    for (let i = 0; i < 6; i++) { const r = rdat[iR++ % rdat.length]; r.vida = rnd(.6, 1.2); r.p.copy(p); r.v.set(rnd(-8, 8), rnd(-8, 8), rnd(-8, 8)).addScaledVector(dir, 6); r.g = abajo.clone().multiplyScalar(30); r.r.set(rnd(0, 6), rnd(0, 6), 0); }
  }
  function moverFX(dt) {
    for (const arr of [bolas, humos, ondas]) for (const f of arr) {
      if (f.vida <= 0) continue;
      f.vida -= dt; if (f.vida <= 0) { f.o.visible = false; continue; }
      const k = 1 - f.vida / f.max; f.o.position.addScaledVector(f.vel, dt); f.vel.multiplyScalar(.92);
      f.o.scale.setScalar(f.e0 + (f.e1 - f.e0) * Math.sqrt(k));
      f.o.material.opacity = arr === humos ? .45 * (1 - k) : arr === ondas ? (1 - k) * .45 : Math.min(.85, (1 - k) * 1.3);
      if (arr === bolas) f.o.material.color.setRGB(.85, .8 - k * .4, .7 - k * .6);
    }
    for (let i = 0; i < rdat.length; i++) {
      const r = rdat[i]; if (r.vida > 0) { r.vida -= dt; r.v.addScaledVector(r.g, dt); r.p.addScaledVector(r.v, dt); r.r.x += dt * 9; r.r.y += dt * 7; dm.position.copy(r.p); dm.rotation.copy(r.r); dm.scale.setScalar(r.vida > 0 ? 1 : 0); }
      else { dm.position.set(0, -9999, 0); dm.scale.setScalar(0); }
      dm.up.set(0, 1, 0); dm.updateMatrix(); restos.setMatrixAt(i, dm.matrix);
    }
    dm.scale.setScalar(1); restos.instanceMatrix.needsUpdate = true;
  }

  /* ---------- Cintas de turbo: estela roja translúcida que sigue el camino de cada nave ---------- */
  function crearCinta(color) {
    const N = 30, pos = new Float32Array(N * 6), col = new Float32Array(N * 8), g = new THREE.BufferGeometry(), idx = [];
    for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setIndex(idx); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 4));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    m.frustumCulled = false; scene.add(m);
    const hist = [], c = new THREE.Color(color);
    return {
      update(p, lado, fuerza) {
        hist.unshift({ a: p.clone().addScaledVector(lado, .3), b: p.clone().addScaledVector(lado, -.3) }); if (hist.length > N) hist.pop();
        m.visible = fuerza > .02; if (!m.visible) return;
        for (let i = 0; i < N; i++) {
          const h = hist[Math.min(i, hist.length - 1)], al = fuerza * (1 - i / N) * Math.min(1, i / 4) * .26;
          pos.set([h.a.x, h.a.y, h.a.z, h.b.x, h.b.y, h.b.z], i * 6); col.set([c.r, c.g, c.b, al, c.r, c.g, c.b, al], i * 8);
        }
        g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true;
      }
    };
  }
  const clima = crearClima(Q.lluvia); scene.add(clima.grupo);

  /* ---------- Lock On: robar energía (como en Tube Slider) ----------
     Si una nave va detrás de otra, le lanza un haz: AMARILLO mientras la busca, VERDE cuando
     la fija (aparecen los anillos de aproximación alrededor del rival) y ROJO cuando le roba la
     energía (la energía viaja por el haz hacia quien atacó). Si la víctima usa el turbo o el
     booster mientras la están fijando, hace un "loopback": invierte el robo (anillos amarillos). */
  const COL_LOCK = { busca: new THREE.Color('#ffd21a'), fija: new THREE.Color('#2aff6a'), roba: new THREE.Color('#ff2a2a'), reves: new THREE.Color('#ffb020') };
  const anilloTex = (() => {
    const S = 256, cv = util.lienzo(S, S), x = cv.getContext('2d'), c = S / 2;
    for (const [r, w] of [[112, 10], [70, 7]]) {
      x.lineWidth = w + 18; x.strokeStyle = 'rgba(255,255,255,.12)'; x.beginPath(); x.arc(c, c, r, 0, 6.29); x.stroke();
      x.lineWidth = w + 6; x.strokeStyle = 'rgba(255,255,255,.35)'; x.beginPath(); x.arc(c, c, r, 0, 6.29); x.stroke();
      x.lineWidth = w; x.strokeStyle = '#fff'; x.beginPath(); x.arc(c, c, r, 0, 6.29); x.stroke();
    }
    for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283; x.fillStyle = 'rgba(255,255,255,.9)'; x.fillRect(c + Math.cos(a) * 92 - 2, c + Math.sin(a) * 92 - 2, 4, 4); }
    return util.tex(cv, { rep: false });
  })();
  const hazTex = (() => {
    const cv = util.lienzo(128, 32), x = cv.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 32);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.5, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 32);
    x.globalCompositeOperation = 'destination-out'; x.fillStyle = 'rgba(0,0,0,.55)'; for (let i = 0; i < 128; i += 32) x.fillRect(i + 20, 0, 12, 32);
    const t = util.tex(cv); t.wrapS = THREE.RepeatWrapping; return t;
  })();
  const NH = 26, b0 = new THREE.Vector3(), b1 = new THREE.Vector3(), b2 = new THREE.Vector3(), bq = new THREE.Vector3(), bt = new THREE.Vector3(), bs = new THREE.Vector3(), bv = new THREE.Vector3();
  const bez = (t, out) => { const k = 1 - t; return out.copy(b0).multiplyScalar(k * k).addScaledVector(b1, 2 * k * t).addScaledVector(b2, t * t); };
  function crearLock() {
    const pos = new Float32Array(NH * 2 * 3), uv = new Float32Array(NH * 2 * 2), idx = [];
    for (let i = 0; i < NH - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    for (let i = 0; i < NH; i++) { uv.set([i / (NH - 1) * 6, 0, i / (NH - 1) * 6, 1], i * 4); }
    const g = new THREE.BufferGeometry(); g.setIndex(idx); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const mat = new THREE.MeshBasicMaterial({ map: hazTex.clone(), color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
    mat.map.needsUpdate = true;
    const haz = new THREE.Mesh(g, mat); haz.frustumCulled = false; haz.visible = false; scene.add(haz);
    const anillo = new THREE.Sprite(new THREE.SpriteMaterial({ map: anilloTex, color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    anillo.visible = false; scene.add(anillo);
    const NPt = 36, pp = new Float32Array(NPt * 3), pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pp, 3));
    const pts = new THREE.Points(pg, new THREE.PointsMaterial({ size: .9, map: ctx.brillo, color: 0xff3a2a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    pts.frustumCulled = false; pts.visible = false; scene.add(pts);
    const L0 = {
      activo: false, de: null, a: null, t: 0, fase: 'busca', fuerza: 0,
      empezar(de, a) { L0.activo = true; L0.de = de; L0.a = a; L0.t = 0; L0.fase = 'busca'; L0.fuerza = 0; de.lock = L0; },
      fin() { L0._congelar = false; if (L0.de && L0.de.lock === L0) L0.de.lock = null; L0.activo = false; L0.de = L0.a = null; haz.visible = anillo.visible = pts.visible = false; },
      dibujar(dt, t) {
        const A = L0.fase === 'reves' ? L0.a : L0.de, B = L0.fase === 'reves' ? L0.de : L0.a;     // en loopback el haz se invierte
        const nA = A.nave, nB = B.nave, dA = nA.userData, dB = nB.userData;
        L0.fuerza = Math.min(1, L0.fuerza + dt * 4);
        // del morro del atacante a la cola del rival, arqueado hacia el centro del tubo
        b0.set(0, .2, -dA.largo * .5).applyMatrix4(nA.matrixWorld); b2.set(0, .3, dB.largo * .45).applyMatrix4(nB.matrixWorld);
        bv.set(0, 1, 0).applyQuaternion(nA.quaternion);
        const dist = b0.distanceTo(b2);
        b1.copy(b0).lerp(b2, .5).addScaledVector(bv, Math.min(3.5, dist * .2) + Math.sin(t * 7) * .25);   // arco bajo: ya no cruza la vista
        const c = COL_LOCK[L0.fase], ancho = (L0.fase === 'busca' ? .16 : L0.fase === 'fija' ? .26 : .36 + Math.sin(t * 30) * .07) * L0.fuerza;   // haz delgado
        for (let i = 0; i < NH; i++) {
          const k = i / (NH - 1); bez(k, bq); bez(Math.min(1, k + .02), bt).sub(bq); bs.copy(cam.position).sub(bq); bs.crossVectors(bt, bs).normalize().multiplyScalar(ancho * (1 - k * .35));
          pos.set([bq.x + bs.x, bq.y + bs.y, bq.z + bs.z, bq.x - bs.x, bq.y - bs.y, bq.z - bs.z], i * 6);
        }
        g.attributes.position.needsUpdate = true;
        mat.color.copy(c).multiplyScalar(L0.fase === 'busca' ? (.55 + Math.random() * .35) : 1.05);
        mat.map.offset.x = -t * (L0.fase === 'roba' || L0.fase === 'reves' ? -3 : 2.4);       // la energía corre hacia el atacante
        haz.visible = true;
        // anillos de aproximación alrededor del rival (verde: se cierran; rojo/amarillo: laten)
        const objetivo = L0.fase === 'reves' ? A : B;
        if (L0.fase === 'busca') anillo.visible = false;
        else {
          anillo.visible = true; anillo.position.copy(objetivo.nave.position).addScaledVector(bv, .5);
          const tam = Math.max(objetivo.nave.userData.hw * 3.6, 6);
          const k = L0.fase === 'fija' ? 1 - ((L0.t * 1.4) % 1) * .55 : .62 + Math.sin(t * 18) * .08;
          anillo.scale.setScalar(tam * k * (L0.fase === 'fija' ? 1.5 : 1));
          anillo.material.color.copy(L0.fase === 'fija' ? COL_LOCK.fija.clone().lerp(new THREE.Color(1, 1, 1), .35) : L0.fase === 'reves' ? COL_LOCK.reves : COL_LOCK.roba).multiplyScalar(1.6);
          anillo.material.rotation = t * (L0.fase === 'fija' ? 1.5 : -4);
          anillo.material.opacity = L0.fuerza * (L0.fase === 'fija' ? .55 + .45 * (1 - ((L0.t * 1.4) % 1)) : 1);
        }
        // partículas de energía viajando por el haz
        pts.visible = L0.fase === 'roba' || L0.fase === 'reves';
        if (pts.visible) {
          for (let i = 0; i < NPt; i++) { const k = 1 - ((t * 1.7 + i / NPt) % 1); bez(k, bq); pp.set([bq.x + (Math.random() - .5) * .4, bq.y + (Math.random() - .5) * .4, bq.z + (Math.random() - .5) * .4], i * 3); }
          pg.attributes.position.needsUpdate = true; pts.material.color.copy(L0.fase === 'reves' ? COL_LOCK.reves : COL_LOCK.roba).multiplyScalar(1.8);
        }
      }
    };
    return L0;
  }
  const locks = Array.from({ length: 4 }, crearLock);
  nuevaCarrera('inicio');

  /* ======================= Mundo y clima ======================= */
  const hechos = {};
  let mundo = '', M = null, climaAct = 'despejado', mojado = false;
  const colLamp = new THREE.Color(), colTema = new THREE.Color(c[0]);
  function elegirClima(M, pref) {
    if (pref && pref !== 'auto') {
      if (M === MUNDOS.espacio || M.base === 'espacio') return pref === 'lluvia' || pref === 'tormenta' || pref === 'meteoros' ? 'meteoros' : 'despejado';
      return pref === 'meteoros' ? 'despejado' : pref;
    }
    return Math.random() < .35 ? 'despejado' : M.climas[Math.floor(Math.random() * M.climas.length)];
  }
  const niebla0 = new THREE.Color(), hemi0 = new THREE.Color(), colAgua = new THREE.Color(); let dens0 = .001, bajoAgua = null;
  /* Sólo se guardan en memoria el mundo actual y el anterior; los demás se liberan de la
     tarjeta de video (se vuelven a construir si se eligen otra vez). */
  function liberarMundo(k) {
    const g = hechos[k]; if (!g) return;
    scene.remove(g); delete hechos[k];
    const vistos = new Set();
    g.traverse(o => {
      if (o.geometry && !vistos.has(o.geometry)) { vistos.add(o.geometry); o.geometry.dispose(); }
      if (o.isInstancedMesh) o.dispose();
      for (const m of [].concat(o.material || [])) {
        if (vistos.has(m) || protegidos.has(m)) continue; vistos.add(m);
        for (const v of Object.values(m)) if (v && v.isTexture && !protegidos.has(v) && !vistos.has(v)) { vistos.add(v); v.dispose(); }
        if (m.uniforms) for (const u of Object.values(m.uniforms)) if (u && u.value && u.value.isTexture && !protegidos.has(u.value)) u.value.dispose();
        m.dispose();
      }
    });
  }
  /* fondos de los mundos (tus imágenes): un anillo lejano alrededor de todo el circuito que se
     funde con el cielo arriba y con la niebla abajo; en el Espacio, la galaxia como cielo; y bajo
     el agua, tu foto submarina de fondo */
  const FONDOS = { nocturna: 'fondo-nocturna', ciudad: 'fondo-megaciudad', fabrica: 'fondo-fabrica', aeronoche: 'fondo-neociudad' };
  const fondoDe = n => MUNDOS[n].fondo || FONDOS[n];
  const texMapa = n => { const t = new THREE.TextureLoader().load('texturas/mapas/' + n + '.webp'); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const fondoCache = {};
  const anillo = (() => {
    const bb = new THREE.Box3(); for (let i = 0; i < 64; i++) bb.expandByPoint(curva.getPointAt(i / 64));
    const c = bb.getCenter(new THREE.Vector3()), rad = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) / 2 + 1500, alto = rad * .55;
    const g = new THREE.CylinderGeometry(rad, rad, alto, 64, 1, true);
    const deg = document.createElement('canvas'); deg.width = 4; deg.height = 128; const dx = deg.getContext('2d'), gr = dx.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, '#000'); gr.addColorStop(.28, '#fff'); gr.addColorStop(.86, '#fff'); gr.addColorStop(1, '#000'); dx.fillStyle = gr; dx.fillRect(0, 0, 4, 128);
    const mat = new THREE.MeshBasicMaterial({ transparent: true, alphaMap: new THREE.CanvasTexture(deg), side: THREE.BackSide, fog: false, depthWrite: false });
    const m = new THREE.Mesh(g, mat); m.position.set(c.x, bb.min.y - 60 + alto * .42, c.z); m.renderOrder = -5; m.frustumCulled = false; m.visible = false; scene.add(m);
    return m;
  })();
  const galaxia = new THREE.Mesh(new THREE.SphereGeometry(2400, 48, 24), new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, depthWrite: false }));
  galaxia.renderOrder = -8; galaxia.frustumCulled = false; galaxia.visible = false; scene.add(galaxia);
  let aguaFondo = null;
  let mundoAnterior = '';
  let rearmar = null;
  function ponerMundo(nombre, climaPref) {
    if (mundo && MUNDOS[nombre].trazado !== M.trazado) { rearmar = { mundo: nombre, clima: climaPref }; return; }   // otro circuito: se arma de nuevo
    if (mundo && mundo !== nombre) mundoAnterior = mundo;
    mundo = nombre; M = MUNDOS[nombre];
    climaAct = elegirClima(M, climaPref);
    const cl = climaAct, nub = cl === 'nublado' ? 1 : cl === 'lluvia' ? 1.3 : cl === 'tormenta' ? 1.6 : cl === 'nieve' ? 1.2 : cl === 'niebla' ? .9 : 0;
    const oscuro = { nublado: .35, lluvia: .55, tormenta: .75, nieve: .3, niebla: .3 }[cl] || 0;
    mojado = cl === 'lluvia' || cl === 'tormenta';
    const gris = new THREE.Color(M.noche ? '#1a1a24' : cl === 'nieve' ? '#dfe6ee' : '#7a828c');
    const u = cielo.material.uniforms;
    u.arriba.value.set(M.arriba).lerp(gris, oscuro * .8); u.horizonte.value.set(M.horizonte).lerp(gris, oscuro * .7); u.abajo.value.set(M.abajo);
    u.solDir.value.set(...M.sol).normalize(); u.solCol.value.set(M.solCol); u.solTam.value = M.solTam || 900;
    u.nubeCol.value.set(M.nubeCol).lerp(gris, oscuro * .5); u.nubes.value = Math.min(.95, M.nubes + nub * .3); u.oscuro.value = oscuro;
    u.estrellas.value = M.estrellas || 0; u.nebulosa.value = M.nebulosa || 0;
    sol.color.set(M.solCol); sol.intensity = M.luz * (1 - oscuro * .75);
    hemi.color.set(M.hemiA); hemi.groundColor.set(M.hemiB); hemi.intensity = M.hemi * (1 - oscuro * .3);
    scene.fog.color.set(M.niebla).lerp(gris, oscuro * .6); scene.fog.density = M.densidad * (cl === 'niebla' ? 4.5 : cl === 'nieve' ? 2.2 : 1 + oscuro * 1.4);
    niebla0.copy(scene.fog.color); dens0 = scene.fog.density; hemi0.copy(hemi.color); bajoAgua = null; cielo.visible = true; scene.background = null;
    moldearTerreno(M, cl === 'nieve');
    { const f = fondoDe(nombre);
      anillo.visible = !!f;
      if (f) { const t = fondoCache[f] || (fondoCache[f] = texMapa(f)); t.wrapS = THREE.RepeatWrapping; t.repeat.set(5, 1); anillo.material.map = t; anillo.material.color.set(M.noche ? 0xffffff : 0xe8e8e8).lerp(new THREE.Color(M.niebla), .18); anillo.material.needsUpdate = true; }
      galaxia.visible = nombre === 'espacio' || M.base === 'espacio';
      if (galaxia.visible && !galaxia.material.map) { galaxia.material.map = texMapa('fondo-espacio'); galaxia.material.needsUpdate = true; }
      if (M.agua && !aguaFondo) aguaFondo = texMapa('fondo-agua');
    }
    const t = M.estilo ? tuboRemake(nombre, M.estilo, Q.tex || 1024) : tuboTex(nombre, M.alambre, Q.tex || 1024), rep = L / 16;
    for (const k of ['map', 'normalMap', 'ormMap', 'emissiveMap']) if (t[k]) t[k].repeat.set(rep, 1);
    tubeMat.emissiveMap = t.emissiveMap || null; tubeMat.emissive.set(t.emissiveMap ? 0xffffff : 0x000000); tubeMat.emissiveIntensity = OSCURO ? 1.1 : .55;
    if (M.estilo) { vidrioMat.uniforms.col.value.set(M.estilo.vidrio); vidrioMat.uniforms.k.value = OSCURO ? .55 : .4; lucesNeon = new THREE.Color(M.estilo.neon); }
    tubeMat.map = t.map; tubeMat.normalMap = t.normalMap; tubeMat.roughnessMap = t.ormMap; tubeMat.metalnessMap = t.ormMap;
    tubeMat.roughness = mojado ? .5 : 1; tubeMat.color.setScalar(mojado ? .78 : 1); tubeMat.envMapIntensity = mojado ? 1.25 : .75; tubeMat.needsUpdate = true;
    tubeSombra.map = t.map; tubeSombra.needsUpdate = true;
    terrMat.roughness = mojado ? .45 : .95;
    colLamp.set(M.lampara); if (typeof semVer !== 'undefined') semVer = -1;
    pool.forEach(l => l.color.set(M.lampara)); conoMat.uniforms.col.value.set(M.lampara);
    clima.poner(cl);
    // reflejos: el cielo de este mundo y clima como mapa de entorno
    const sk = new THREE.Scene(), cc = cielo.clone(); cc.material = cielo.material; cc.position.set(0, 0, 0); sk.add(cc);
    // iluminación global: el reflejo también trae el fondo del circuito y anillos de neón alrededor,
    // así la pintura y el metal de las naves reflejan la ciudad y las luces del tubo
    const extra = [];
    if (anillo.visible && anillo.material.map) { const a2 = new THREE.Mesh(anillo.geometry, anillo.material); a2.position.set(0, anillo.position.y - (curva.getPointAt(0).y), 0); sk.add(a2); extra.push(a2); }
    if (galaxia.visible) { sk.add(galaxia.clone()); }
    if (M.estilo) for (const [y, c, r] of [[-6, M.estilo.neon, 30], [-6, M.estilo.chev, 26], [10, M.estilo.neon, 34]]) { const n = new THREE.Mesh(new THREE.TorusGeometry(r, .9, 4, 32).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(3) })); n.position.y = y; sk.add(n); extra.push(n); }
    if (envRT) envRT.dispose();
    envRT = pmrem.fromScene(sk, 0, .1, 3000); scene.environment = envRT.texture;
    extra.forEach(o => { if (o.geometry !== anillo.geometry) { o.geometry.dispose(); o.material.dispose(); } });
    scene.environmentIntensity = OSCURO ? 1.35 : 1.05;
    // rebote de luz del piso iluminado hacia las naves (el suelo del hemisferio toma el color del neón)
    if (M.estilo) { hemi.groundColor.set(M.hemiB).lerp(new THREE.Color(M.estilo.neon), OSCURO ? .45 : .25); hemi0.copy(hemi.color); }
    if (!hechos[nombre]) { hechos[nombre] = CONSTRUIR[nombre](K); if (M.terreno) hechos[nombre].add(relleno(M.base || nombre)); scene.add(hechos[nombre]); hechos[nombre].userData.despejados = despejar(hechos[nombre]); }
    for (const k in hechos) { if (k !== nombre && k !== mundoAnterior) liberarMundo(k); else hechos[k].visible = k === nombre; }
  }
  function siguienteMundo() {
    const p = ctx.pref ? ctx.pref() : {};
    const nombre = valido(p.mundo) ? p.mundo : ORDEN_MUNDOS[(ORDEN_MUNDOS.indexOf(mundo) + 1) % ORDEN_MUNDOS.length];
    ponerMundo(nombre, p.clima);
  }
  ponerMundo(mundo0, ctx.climaInicial || pref0.clima);

  /* ======================= Cámara ======================= */
  let u = 0, vel = 70, angulo = 0, sacudida = 0, destello = 0, fUlt = 0, turbo = 0, enfriar = 3, vitrina = null;
  const tob = [], lado3 = new THREE.Vector3(); let turboYa = false;
  const pos = new THREE.Vector3(), up = new THREE.Vector3(), mira = new THREE.Vector3(), lat = new THREE.Vector3(), J = new THREE.Vector3(), upJ = new THREE.Vector3();
  function colocar(obj, uu, ang, alto) {
    enPared(uu, ang, R - alto, pos); obj.position.copy(pos);
    up.set(0, 0, 0).addScaledVector(Nn, -Math.cos(ang)).addScaledVector(Bn, -Math.sin(ang));
    obj.up.copy(up); obj.lookAt(tmp.copy(pos).sub(Tg));
  }

  /* ======================= Física de la carrera ======================= */
  const ruido = (t, k) => Math.sin(t * .13 + k) * .6 + Math.sin(t * .31 + k * 2.3) * .3 + Math.sin(t * .057 + k * 4.1) * .5;
  const sepLat = (a, b) => (a.nave.userData.hw + b.nave.userData.hw + .4) / R;              // separación mínima (en ángulo) lado a lado
  const largoPar = (a, b) => (a.nave.userData.largo + b.nave.userData.largo) * .5;
  let rankSuave = TOTAL, avisoT = 0, embT = rnd(14, 22); const diag = { lat: 0, tras: 0, latYo: 0, trasYo: 0 };
  const avisar = txt => { carrera.aviso = { txt, t: performance.now() }; };
  function disparar(n, abajo) {
    if (n.cargas <= 0) return false;
    n.cargas--; n.turbo = 1; n.empujon = .5; n.enfr = rnd(2.2, 4);
    marco(uDe(n.s)); const atras = Tg.clone().negate();
    if (n.nave.visible) { toberasMundo(n.nave, tob).forEach(p => explotar(p, atras, abajo, n.yo ? .55 : .45)); boostEn(n); }
    if (n.yo) { carrera.turbos++; sacudida = Math.max(sacudida, .8); destello = Math.max(destello, .03); }
    return true;
  }
  function fisica(dt, au, t, f) {
    const V0 = 75 + au.level * 120 + au.pulse * 80;                         // ritmo del pelotón: lo marca la música
    const orden = naves.slice().sort((a, b) => b.s - a.s); orden.forEach((n, k) => { n.rango = k + 1; });
    // el director decide a qué lugar "debería" ir tu nave en este momento; la física hace el resto
    const meta = director.inicio + (director.final - director.inicio) * sm(.04, .9, f);
    rankSuave += (yo.rango - rankSuave) * Math.min(1, dt * 1.2);
    // de vez en cuando una rival que va a tu lado se te echa encima (impacto lateral)
    embT -= dt;
    if (embT <= 0) {
      const rv = rivales.find(o => !o.embiste && Math.abs(o.s - yo.s) < largoPar(o, yo) * .7 && Math.abs(o.a - yo.a) < sepLat(o, yo) * 2.6);
      if (rv) { rv.embiste = .7; embT = rnd(18, 32); } else embT = .8;
    }
    for (const n of naves) {
      const d = n.nave.userData;
      if (n.yo) n.ritmo += (Math.max(.95, Math.min(1.1 + f * .08, 1 + (rankSuave - meta) * (.03 + f * .03))) - n.ritmo) * Math.min(1, dt * .8);
      else {
        // las punteras se mantienen cerca de ti; las medias se van alejando con la canción; las lentas van a su ritmo
        const ds = n.s - yo.s, ven = n.nivel === 'lenta' ? Infinity : n.nivel === 'media' ? 150 + f * 1400 : 150;
        const goma = ds > ven ? -Math.min(.12, (ds - ven) / 900) : ds < -ven ? Math.min(.15, (-ds - ven) / 700) : 0;
        n.ritmo = n.base + ruido(t, n.fase) * .028 + goma;
      }
      let vObj = V0 * n.ritmo * (n.lento > 0 ? .86 : 1);
      // ¿quién va delante en mi carril?
      let del = null, gapDel = 1e9, ladoOcupado = { '-1': false, '1': false };
      for (const o of naves) {
        if (o === n) continue;
        const ds = o.s - n.s, da = o.a - n.a, lp = largoPar(n, o), sl = sepLat(n, o);
        if (Math.abs(ds) < lp + 3 && Math.abs(da) < sl * 1.6) ladoOcupado[da > 0 ? '1' : '-1'] = true;   // alguien a mi lado
        if (ds > 0 && ds < 60 && Math.abs(da) < sl) { const g = ds - lp; if (g < gapDel) { gapDel = g; del = o; } }
      }
      // rebufo: detrás de otra nave se gana un poco
      if (del && gapDel < 26) vObj *= 1.025;
      // ¿lo rebaso o lo sigo?
      const am = d.angMax;
      if (del && gapDel < 7 + n.v * .1) {
        if (vObj > del.v + 1.5 || n.rebase > 0) {
          if (n.rebase <= 0) {
            const sl = sepLat(n, del), opciones = [-1, 1].filter(l => Math.abs(del.a + l * sl) <= am && !ladoOcupado[String(l)]);
            if (opciones.length) { opciones.sort((x, y) => Math.abs(del.a + x * sl - n.a) - Math.abs(del.a + y * sl - n.a)); n.ladoRebase = opciones[0]; n.rebase = 2.2; n.contra = del; }
          }
          if (n.rebase <= 0) vObj = Math.min(vObj, del.v + Math.max(-12, (gapDel - 2.5) * 1.6));        // sin hueco: se pega detrás
        } else vObj = Math.min(vObj, del.v + Math.max(-12, (gapDel - 2.5) * 1.6));
      }
      // empujón del booster
      if (n.empujon > 0) { vObj += 95; n.empujon -= dt; }
      // distancia segura: mientras siga en el mismo carril que el de adelante, nunca se le echa encima
      let fre = 95;
      if (del) {
        const permitido = del.v + Math.max(-20, (gapDel - 1.8) * 2.4);
        if (vObj > permitido) { vObj = permitido; if (gapDel < 6 || n.v - del.v > gapDel * 2) fre = 190; }
      }
      const acc = n.empujon > 0 ? 240 : 55;
      n.v += Math.max(-fre * dt, Math.min(acc * dt, vObj - n.v));
      n.v = Math.max(30, n.v);
      // carril: línea de carrera + abrirse en las curvas + maniobra de rebase
      const k = curvaEn(n.s);
      let aObj = n.yo ? Math.sin(t * .45) * .5 + Math.sin(t * 1.3) * au.mid * .35 : n.carril + Math.sin(t * (.35 + n.i * .06) + n.fase) * .3;
      aObj += Math.max(-.32, Math.min(.32, -k * n.v * n.v * .0011));
      if (n.rebase > 0 && n.contra) { aObj = n.contra.a + n.ladoRebase * sepLat(n, n.contra) * 1.05; n.rebase -= dt; if (n.s - n.contra.s > largoPar(n, n.contra) + 2) n.rebase = Math.min(n.rebase, .4); }
      if (n.embiste > 0) { aObj = yo.a; n.embiste -= dt; }
      // evasión: si alguien va a mi lado, mantengo la distancia en vez de chocarlo
      for (const o of (n.embiste > 0 ? [] : naves)) {
        if (o === n) continue;
        const ds = o.s - n.s, lp = largoPar(n, o) + 4; if (Math.abs(ds) > lp) continue;
        const sl = sepLat(n, o) * 1.18, da = aObj - o.a;
        if (Math.abs(da) < sl) { const w = 1 - Math.abs(ds) / lp, sg = (n.a - o.a) >= 0 ? 1 : -1; aObj = aObj + (o.a + sg * sl - aObj) * Math.min(1, w * 1.6); }
      }
      n.aObj = Math.max(-am, Math.min(am, aObj));
      const accLat = (n.aObj - n.a) * 14 - n.va * 7;
      n.va = Math.max(-1.15, Math.min(1.15, n.va + accLat * dt));
      n.deriva += (Math.max(-.3, Math.min(.3, k * n.v * n.v * .0009)) - n.deriva) * Math.min(1, dt * 3);   // derrape en las curvas
      n.giro = -n.va * .22 + (n.yo ? Math.sin(t * 1.3) * -.12 : 0);
      // energía: se carga con el tiempo y robándola
      n.energia += dt * (n.yo ? .2 : .14);
      if (n.energia >= 1) { if (n.cargas < 3) { n.cargas++; n.energia -= 1; } else n.energia = 1; }
      n.turbo = Math.max(0, n.turbo - dt * .6); n.lento = Math.max(0, n.lento - dt); n.enfr -= dt; n.choqueT = Math.max(0, n.choqueT - dt);
      n.lockCd = Math.max(0, (n.lockCd || 0) - dt);
    }
    // integrar
    for (const n of naves) { n.s += n.v * dt; n.a += n.va * dt; }
    // choques entre naves: se separan con un empujón, sin atravesarse
    for (let i = 0; i < naves.length; i++) for (let j = i + 1; j < naves.length; j++) {
      const A = naves[i], B = naves[j], ds = B.s - A.s, lp = largoPar(A, B) * .92;
      if (Math.abs(ds) >= lp) continue;
      const sl = sepLat(A, B) * .9, da = B.a - A.a;
      if (Math.abs(da) >= sl) continue;
      const penLat = (sl - Math.abs(da)) * R, penLon = lp - Math.abs(ds), sg = da >= 0 ? 1 : -1;
      let golpe = 0;
      if (penLat < penLon) {                                                  // roce lateral: se separan poco a poco y rebotan
        const c = (sl - Math.abs(da)) * .5 * .4; A.a -= sg * c; B.a += sg * c;
        const vr = B.va - A.va; golpe = Math.max(0, -vr * sg) * R;
        if (vr * sg < 0) { A.va += vr * .65; B.va -= vr * .65; }
        A.va -= sg * .22; B.va += sg * .22;
      } else {                                                                // por detrás: el de atrás frena, el de adelante recibe el empujón
        const at = ds > 0 ? A : B, de = ds > 0 ? B : A, c = penLon * .5 * .4;
        golpe = Math.max(0, at.v - de.v);
        at.s -= c; de.s += c; const vm = (at.v + de.v) * .5; at.v = Math.min(at.v, vm - 1.5); de.v = Math.max(de.v, vm + .8);
      }
      // si chocan, se rompe cualquier Lock On entre ellos (como en el juego)
      if (golpe > 5) for (const n of [A, B]) if (n.lock && (n.lock.a === A || n.lock.a === B) && n.lock.fase !== 'roba') { n.lock.fin(); n.lockCd = rnd(4, 7); }
      if (golpe > 5) { const k = penLat < penLon ? 'lat' : 'tras'; diag[k]++; if (A.yo || B.yo) diag[k + 'Yo']++; }
      if (golpe > 5 && A.choqueT <= 0 && B.choqueT <= 0) {
        A.choqueT = B.choqueT = 1.2;
        if (A.nave.visible || B.nave.visible) { tmp2.copy(A.nave.position).lerp(B.nave.position, .5); marco(uDe(A.s)); chocar(tmp2.clone(), Tg.clone().multiplyScalar(-1), A.nave.up.clone().negate()); }
        if (A.yo || B.yo) { carrera.choques++; sacudida = Math.max(sacudida, .5); destello = Math.max(destello, .25); }
      }
    }
    // paredes: rebote suave contra la barrera
    for (const n of naves) {
      const am = n.nave.userData.angMax;
      if (Math.abs(n.a) > am) {
        const sg = Math.sign(n.a); n.a = sg * am;
        if (n.va * sg > 0) { if (n.va * sg > .35 && n.nave.visible) { enPared(uDe(n.s), n.a + sg * .2, R - .3, tmp2); chispas.emitir(tmp2, Tg.clone().multiplyScalar(-1), n.nave.up.clone().negate(), 30, 18); chispazo(tmp2.clone(), .9, 55); } n.va = -n.va * .3; n.v *= .985; }
      }
    }
    // Lock On
    for (const n of naves) {
      if (n.lock || n.lockCd > 0) continue;
      let obj = null, mejor = 1e9;
      for (const o of naves) { if (o === n) continue; const ds = o.s - n.s, da = Math.abs(o.a - n.a) * R; if (ds > 12 && ds < 70 && da < 2.6 && ds < mejor) { mejor = ds; obj = o; } }
      if (!obj) continue;
      const cerca = n.yo || obj.yo || n.nave.position.distanceTo(cam.position) < 170;
      if (!cerca || Math.random() > dt * (n.yo ? .22 : obj.yo ? .06 : .05)) continue;
      const libre = locks.find(l => !l.activo); if (!libre) break;
      libre.empezar(n, obj);
    }
    for (const l of locks) {
      if (!l.activo) continue;
      const A = l.de, B = l.a; if (l._congelar) { B.s = A.s + 22; B.a = A.a; B.v = A.v; continue; } l.t += dt;
      const ds = B.s - A.s, da = Math.abs(B.a - A.a) * R;
      if (l.fase === 'busca' || l.fase === 'fija') {
        if (ds < 5 || ds > 90 || da > 4.2) { l.fin(); A.lockCd = rnd(6, 9); continue; }          // se escapó: falla el Lock On
        if (l.fase === 'busca' && l.t > .75) l.fase = 'fija';
        if (l.fase === 'fija') {
          // loopback: si la víctima usa su booster mientras la fijan, el robo se invierte
          if (!B.yo && B.cargas > 0 && Math.random() < dt * .5 && disparar(B, B.nave.up.clone().negate())) { l.fase = 'reves'; l.t = 2.4; }
          else if (B.yo && B.turbo > .9) { l.fase = 'reves'; l.t = 2.4; }
          else if (l.t > 2.4) l.fase = 'roba';
        }
      } else if (l.t > 3.35) {
        const gana = l.fase === 'reves' ? B : A, pierde = l.fase === 'reves' ? A : B;
        gana.energia += .55; pierde.energia = Math.max(0, pierde.energia - .45); pierde.lento = 1.3;
        if (gana.yo) carrera.robos++; else if (pierde.yo) carrera.robado++;
        l.fin(); A.lockCd = A.yo ? rnd(9, 15) : rnd(12, 20);
      }
    }
    // los boosters: el tuyo con los golpes fuertes de la música, los rivales al rebasar o con el ritmo
    for (const n of naves) {
      if (n.yo || n.cargas <= 0 || n.enfr > 0) continue;
      if ((au.beat && Math.random() < .25) || (n.rebase > 1.8 && Math.random() < .5) || n.cargas >= 3) disparar(n, n.nave.up.clone().negate());
    }
    return orden;
  }
  /* ======================= Cámaras =======================
     Todas van dentro del tubo, donde se ve la nave. Antes de usar una toma se revisa que no
     haya pared entre la cámara y la nave; si la curva la tapa, se corta a otra. */
  function adentro(p, margen = .35) {
    const cx = Math.floor(p.x / CELDA), cy = Math.floor(p.y / CELDA), cz = Math.floor(p.z / CELDA); let d2 = 1e9;
    for (let x = cx - 1; x <= cx + 1; x++) for (let y = cy - 1; y <= cy + 1; y++) for (let z = cz - 1; z <= cz + 1; z++) {
      const cel = rejilla.get(x + ',' + y + ',' + z); if (cel) for (const q of cel) { const d = q.distanceToSquared(p); if (d < d2) d2 = d; }
    }
    return d2 < (R - margen) * (R - margen);
  }
  const _v = new THREE.Vector3();
  function seVe(a, b) { for (let k = 1; k < 12; k++) if (!adentro(_v.copy(a).lerp(b, k / 12), .25)) return false; return true; }
  const TOMAS = {
    persecucion: { min: 7, max: 11, w: 3 },   // detrás, la clásica
    baja:        { min: 5, max: 8,  w: 2 },   // pegada al piso, a un lado
    aleta:       { min: 4, max: 6,  w: 2 },   // montada en la aleta de tu nave
    morro:       { min: 4, max: 6,  w: 1.6 }, // en el frente de la nave
    retro:       { min: 4, max: 6,  w: 1.4 }, // en la cola mirando hacia atrás
    frontal:     { min: 4, max: 6,  w: 1.5 }, // delante, mirando a tu nave
    estacion:    { min: 2, max: 12, w: 2.4 }, // cámara fija en el tubo que hace zoom a la nave que viene
    lateral:     { min: 5, max: 7,  w: 1.8 }, // al costado, como un travelling
    duelo:       { min: 5, max: 8,  w: 2.6 }, // tu nave y la rival más cercana
    techo:       { min: 4, max: 5,  w: 1 },   // desde el techo del tubo
    orbita:      { min: 4, max: 5,  w: .9 }   // girando alrededor de la nave
  };
  const ORDEN_TOMAS = Object.keys(TOMAS);
  const ABORDO = new Set(['aleta', 'morro', 'retro']);
  let toma = 'persecucion', enToma = 0, durToma = 9, lado = 1, previas = [], estacion = null, rivalCam = null, tapado = 0, forzar = null;
  function planEstacion() {
    // busca un punto adelante desde donde se vea a la nave todo el tiempo que se acerca
    const lad = yo.a > 0 ? -1 : 1;
    for (const d of [200, 170, 140, 115, 90, 70]) {
      const sC = yo.s + d, C = enPared(uDe(sC), lad * 1.38, R - 1.7, new THREE.Vector3());   // en la pared, arriba de la barrera: ninguna nave pasa por ahí
      let ok = seVe(C, J);
      for (const kk of [.25, .5, .75]) { if (!ok) break; enPared(uDe(yo.s + d * kk), yo.a, R - 1.6, _v); ok = seVe(C, _v.clone()); }
      if (ok) return { C, sC };
    }
    return null;
  }
  function masCercano(rango = 45) { let r = null, m = rango; for (const n of rivales) { const ds = Math.abs(n.s - yo.s); if (ds < m) { m = ds; r = n; } } return r; }
  function elegirToma(f) {
    const pesos = {};
    const cerca = masCercano(40), atras = rivales.some(n => n.s < yo.s && yo.s - n.s < 40), hayLock = locks.some(l => l.activo && (l.de === yo || l.a === yo));
    for (const k of ORDEN_TOMAS) {
      let w = TOMAS[k].w;
      if (previas.includes(k)) w *= .15;
      if (k === 'duelo') w *= cerca ? (hayLock ? 4 : 1.4) : 0;
      if (k === 'retro') w *= atras ? 1.6 : .4;
      if (k === 'orbita' || k === 'frontal') w *= f < .04 ? 3 : 1;
      if (hayLock && (k === 'persecucion' || k === 'baja')) w *= 2;
      pesos[k] = w;
    }
    if (forzar) { const k = forzar; forzar = null; if (pesos[k] > 0) return k; }
    let tot = 0; for (const k in pesos) tot += pesos[k];
    let x = Math.random() * tot; for (const k in pesos) { x -= pesos[k]; if (x <= 0) return k; }
    return 'persecucion';
  }
  function ponerToma(k) {
    if (k === 'estacion') { estacion = planEstacion(); if (!estacion) k = 'persecucion'; }
    if (k === 'duelo') { rivalCam = masCercano(45); if (!rivalCam) k = 'baja'; }
    toma = k; enToma = 0; tapado = 0; lado = Math.random() < .5 ? -1 : 1;
    durToma = rnd(TOMAS[k].min, TOMAS[k].max);
    previas.unshift(k); previas.length = Math.min(previas.length, 3);
  }
  const cLoc = new THREE.Vector3(), cMira = new THREE.Vector3();
  function camara(dt, t, au, f) {
    enToma += dt;
    const termino = toma === 'estacion' ? (!estacion || yo.s - estacion.sC > 16 || enToma > TOMAS.estacion.max) : (enToma > durToma && (au.beat || enToma > durToma + 2.5));
    if (termino) ponerToma(elegirToma(f));
    if (toma === 'duelo' && (!rivalCam || Math.abs(rivalCam.s - yo.s) > 70)) ponerToma('persecucion');
    const d = jugador.userData; let fov = 64, cerca = .2;
    marco(u); up.copy(upJ); lat.crossVectors(Tg, up).normalize();
    const temblor = (k) => cam.position.addScaledVector(up, (Math.random() - .5) * sacudida * k).addScaledVector(lat, (Math.random() - .5) * sacudida * k);
    switch (toma) {
      case 'persecucion':
        enPared(u - 10 / L, angulo * .85, R - 3.4, pos); cam.position.copy(pos); temblor(1);
        cam.up.copy(up); enPared(u + 10 / L, angulo, R - 2, mira); cam.lookAt(mira); marco(u);
        fov = 70 + (vel - 75) * .1 + turbo * 9; break;
      case 'baja':
        enPared(u - 6.5 / L, angulo + lado * .16, R - 1.3, pos); cam.position.copy(pos); temblor(.6);
        cam.up.copy(up); marco(u); cam.lookAt(mira.copy(J).addScaledVector(Tg, 9).addScaledVector(up, .4));
        fov = 76 + turbo * 8; break;
      case 'aleta': case 'morro': case 'retro': {
        jugador.updateMatrixWorld(true);
        if (toma === 'aleta') { cLoc.set(lado * d.hw * .82, .42, d.largo * .08); cMira.set(lado * d.hw * .3, .1, -40); fov = 80; }
        else if (toma === 'morro') { cLoc.set(0, Math.min(.55, d.alto * .55) + .1, -d.largo * .5 - .1); cMira.set(0, .2, -60); fov = 82; }
        else { cLoc.set(0, d.alto + .4, d.largo * .5 + .3); cMira.set(0, .3, 60); fov = 70; }
        cam.position.copy(cLoc).applyMatrix4(jugador.matrixWorld); temblor(.25);
        cam.up.set(0, 1, 0).applyQuaternion(jugador.quaternion); cam.lookAt(cMira.applyMatrix4(jugador.matrixWorld));
        cerca = .04; fov += turbo * 10; break;
      }
      case 'frontal':
        enPared(u + (9 - enToma * .45) / L, angulo * .8, R - 3, pos); marco(u);
        cam.position.copy(pos); cam.up.copy(up); cam.lookAt(mira.copy(J).addScaledVector(up, .4)); fov = 60; break;
      case 'estacion': {
        cam.position.copy(estacion.C); marco(uDe(estacion.sC)); cam.up.set(0, 0, 0).addScaledVector(Nn, -1); marco(u);
        cam.lookAt(mira.copy(J).addScaledVector(up, .3));
        const dist = cam.position.distanceTo(J);
        fov = Math.max(6, Math.min(60, 2 * Math.atan(3.4 / Math.max(1, dist)) * 180 / Math.PI));     // zoom: la nave siempre se ve grande
        break;
      }
      case 'lateral':
        enPared(u + Math.sin(enToma * .45) * 3.5 / L, angulo - lado * 1.35, R - 2.4, pos); marco(u);
        cam.position.copy(pos); cam.up.copy(up); cam.lookAt(mira.copy(J).addScaledVector(Tg, 2)); fov = 56; break;
      case 'duelo': {
        const r = rivalCam, sAtras = Math.min(yo.s, r.s), aM = (yo.a + r.a) * .5;
        enPared(uDe(sAtras - 9), aM * .75, R - 3.2, pos); cam.position.copy(pos); temblor(.6);
        marco(uDe(sAtras)); cam.up.set(0, 0, 0).addScaledVector(Nn, -Math.cos(aM)).addScaledVector(Bn, -Math.sin(aM));
        cam.lookAt(mira.copy(J).lerp(r.nave.position, .5)); marco(u);
        fov = Math.min(84, 58 + Math.abs(r.s - yo.s) * .45); break;
      }
      case 'techo':
        enPared(u + 4.5 / L, angulo + Math.PI, R - 1.1, pos); marco(u);
        cam.position.copy(pos); cam.up.copy(Tg); cam.lookAt(mira.copy(J).addScaledVector(Tg, 3)); fov = 72; break;
      case 'orbita': {
        const ang = t * .55;
        enPared(u + Math.cos(ang) * 6 / L, angulo + Math.sin(ang) * .8, R - 2.6, pos); marco(u);
        cam.position.copy(pos); cam.up.copy(up); cam.lookAt(J); fov = 54; break;
      }
    }
    // si una curva tapa a la nave (o una rival pasa encima de la cámara), se corta a la toma de persecución
    if (!ABORDO.has(toma) && toma !== 'persecucion' && rivales.some(n => n.nave.visible && n.nave.position.distanceToSquared(cam.position) < 3.2 * 3.2)) { ponerToma('persecucion'); return camara(0, t, au, f); }
    if (!ABORDO.has(toma)) {
      if (!seVe(cam.position, mira.copy(J).addScaledVector(up, .3))) tapado += dt; else tapado = 0;
      if (tapado > .25) { ponerToma('persecucion'); return camara(0, t, au, f); }
    }
    if (vitrina) {   // vista de exhibición: la cámara gira alrededor de una nave
      const ang = typeof vitrina === 'number' ? vitrina : vitrina === 'atras' ? Math.PI + .35 : t * .45;
      enPared(u + Math.cos(ang) * (vitrina === 'atras' ? 6.5 : 5.5) / L, angulo + Math.sin(ang) * .75, R - (vitrina === 'atras' ? 2.9 : 2.4), pos); marco(u);
      cam.position.copy(pos); cam.up.copy(up); cam.lookAt(J); fov = 52; cerca = .2;
    }
    if (Math.abs(cam.fov - fov) > .2 || cam.near !== cerca) { cam.fov = fov; cam.near = cerca; cam.updateProjectionMatrix(); }
    return toma;
  }
  const brilloBloom = { fuerza: .3, radio: .4, umbral: .92 };
  const lente = { vel: 0, gotas: 0, destello: 0, aberr: .0008, vineta: .28 };

  return {
    scene, cam, tono: true, bloom: brilloBloom, lente, carrera,
    setColores(cs) { colTema.set(cs[0]); },
    get _medidas() { return [jugador, ...rivales.map(r => r.nave)].map(n => [n.userData.diseno, +n.userData.hw.toFixed(2), +n.userData.hb.toFixed(2), +n.userData.largo.toFixed(2), +n.userData.angMax.toFixed(2), +alturaNave(n).toFixed(2)].join(" ")); },
    _sonido() { return sonido._voces; },
    _niveles() { return naves.filter(n => !n.yo).map(n => n.nave.userData.diseno + ':' + n.nave.userData.nivel + ':' + n.nave.position.distanceTo(cam.position).toFixed(0)).join(' '); },
    _escena() { let m = 0, v = 0; scene.traverse(o => { if (o.isMesh) m++; }); scene.traverseVisible(o => { if (o.isMesh) v++; }); return { hijos: scene.children.length, mallas: m, visibles: v, hechos: Object.keys(hechos), tipos: scene.children.slice(-6).map(o => o.type + ':' + (o.name || '') + ':' + (o.children ? o.children.length : 0)) }; },
    _perfil() {
      // triángulos por objeto visible (con instancias), para saber dónde se va el GPU
      const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)), out = {}, sph = new THREE.Sphere();
      scene.traverseVisible(o => {
        if (!(o.isMesh || o.isPoints || o.isLine) || !o.geometry) return;
        const g = o.geometry, tri = (g.index ? g.index.count : g.attributes.position.count) / 3, n = o.isInstancedMesh ? o.count : 1;
        let enVista = true; if (o.frustumCulled && g.boundingSphere) { sph.copy(o.isInstancedMesh && o.boundingSphere ? o.boundingSphere : g.boundingSphere).applyMatrix4(o.matrixWorld); enVista = fr.intersectsSphere(sph); }
        let k = o.name || ''; for (let p = o; !k && p; p = p.parent) if (p.userData && p.userData.diseno) k = 'nave:' + p.userData.diseno;
        if (!k) k = (o.isInstancedMesh ? 'inst:' : '') + g.type + ':' + (o.material && o.material.type || '');
        const e = out[k] || (out[k] = { tri: 0, calls: 0, sombra: 0 }); if (enVista) { e.tri += Math.round(tri * n); e.calls++; } if (o.castShadow) e.sombra += Math.round(tri * n);
      });
      return Object.entries(out).sort((a, b) => b[1].tri - a[1].tri).slice(0, 22).map(([k, v]) => k + ' tri=' + v.tri + ' calls=' + v.calls + ' sombra=' + v.sombra);
    },
    _prueba() {
      const p = curva.getPointAt(.3), b = new THREE.Box3(new THREE.Vector3(-1, -1, -1), new THREE.Vector3(1, 1, 1));
      const r = { libreEnPista: K.libre(p.x, p.y, p.z), cajaEnPista: tocaPista(b, new THREE.Matrix4().makeTranslation(p.x, p.y + 5, p.z)), cajaLejos: tocaPista(b, new THREE.Matrix4().makeTranslation(p.x, p.y + 60, p.z)) };
      // ¿el tubo se cruza consigo mismo? (distancia mínima entre tramos que no son vecinos)
      const n = 600, pts = []; for (let i = 0; i < n; i++) pts.push(curva.getPointAt(i / n));
      let dmin = 1e9, par = null;
      for (let i = 0; i < n; i++) for (let j = i + 40; j < n; j++) { if (n - (j - i) < 40) continue; const d = pts[i].distanceTo(pts[j]); if (d < dmin) { dmin = d; par = [i, j]; } }
      r.cruceMin = +dmin.toFixed(1); r.par = par; r.L = Math.round(L);
      // pilares que atraviesan otro tramo del tubo
      let pil = 0; const m = new THREE.Matrix4(), bb = new THREE.Box3(new THREE.Vector3(-.5, -.5, -.5), new THREE.Vector3(.5, .5, .5));
      for (let i = 0; i < NP; i++) { pilares.getMatrixAt(i, m); if (tocaPista(bb, m)) pil++; }
      r.pilaresTocan = pil; r.NP = NP;
      let otros = 0;
      for (let i = 0; i < NP; i++) { marco(i / NP); const x = P.x, z = P.z, top = P.y - R, piso = alturaSuelo(x, z), ui = i / NP;
        for (let j = 0; j < n; j++) { const du = Math.abs(j / n - ui), d2 = Math.min(du, 1 - du); if (d2 * L < 30) continue; const q = pts[j]; if ((q.x - x) ** 2 + (q.z - z) ** 2 < (R + 3) ** 2 && q.y < top && q.y + R > piso) { otros++; break; } } }
      r.pilaresCruzanOtroTramo = otros;
      let suelo = 0, peor = -1e9; for (const q of pts) { const h = alturaSuelo(q.x, q.z) - (q.y - R - 1); if (h > 0) suelo++; peor = Math.max(peor, h); }
      r.sueloSobreTubo = suelo; r.peorSuelo = +peor.toFixed(1); r.mundo = mundo;
      return r;
    },
    get _despejados() { return hechos[mundo] && hechos[mundo].userData.despejados; },
    get expo() { return M.expo; }, get mundoClave() { return mundo; }, _saltarSem(i, d = 30) { const s0 = (SEM[i % SEM.length].u * L - d), ds = s0 - ((yo.s % L) + L) % L; naves.forEach(n => { n.s += ds; }); },
    set _nivelAgua(n) { if (M.agua) { M.agua.nivel = n; bajoAgua = null; } }, get _agua() { return [Math.round(cam.position.y), bajoAgua, M.agua ? M.agua.nivel : null]; }, get mundo() { return M.nombre; }, get clima() { return climaAct; },
    turbo() { turboYa = true; },
    set vitrina(v) { vitrina = v; }, get vitrina() { return vitrina; },
    set toma(i) { ponerToma(typeof i === 'string' ? i : ORDEN_TOMAS[i % ORDEN_TOMAS.length]); },
    get toma() { return toma + ':' + enToma.toFixed(1); },
    get tomas() { return ORDEN_TOMAS.slice(); },
    _simular(seg = 180, semilla = 'prueba') {
      // corre una carrera completa sin dibujar, para medir la física
      nuevaCarrera(semilla); for (const k in diag) diag[k] = 0;
      const dt = 1 / 60, N = Math.round(seg / dt), out = { rangos: [], cambios: 0, maxSolape: 0, maxSalto: 0, maxSaltoLat: 0, locks: 0, robos: 0, loopbacks: 0, choques: 0, dispersion: 0, fallos: 0 };
      let prevR = null, prev = naves.map(n => [n.s, n.a]); const lockEstado = new Map();
      const c0 = carrera.choques;
      for (let k = 0; k < N; k++) {
        const t = k * dt, f = k / N, beat = (k % 30) === 0;
        const au = { level: .45 + Math.sin(t * .3) * .2, pulse: beat ? .8 : .2, bass: beat ? .6 : .3, mid: .4, treble: .3, beat, prog: f };
        fisica(dt, au, t, f);
        if (beat && yo.cargas > 0 && Math.random() < .4) disparar(yo, new THREE.Vector3(0, -1, 0));
        naves.forEach((n, i) => {
          const esperado = n.v * dt; out.maxSalto = Math.max(out.maxSalto, Math.abs(n.s - prev[i][0] - esperado)); out.maxSaltoLat = Math.max(out.maxSaltoLat, Math.abs(n.a - prev[i][1]) * R); prev[i] = [n.s, n.a];
        });
        for (let i = 0; i < naves.length; i++) for (let j = i + 1; j < naves.length; j++) {
          const A = naves[i], B = naves[j], lp = largoPar(A, B) * .92, sl = sepLat(A, B) * .9;
          const ol = Math.min(1 - Math.abs(B.s - A.s) / lp, 1 - Math.abs(B.a - A.a) / sl); if (ol > 0) out.maxSolape = Math.max(out.maxSolape, ol);
        }
        const r = naves.map(n => n.rango).join(','); if (prevR && r !== prevR) out.cambios++; prevR = r;
        if (k % Math.round(N / 10) === 0) out.rangos.push(yo.rango);
        for (const l of locks) { const e = l.activo ? l.fase : ''; const pe = lockEstado.get(l) || ''; if (e && !pe) out.locks++; if (e === 'reves' && pe !== 'reves') out.loopbacks++; if (!e && (pe === 'roba' || pe === 'reves')) out.robos++; else if (!e && pe) out.fallos++; lockEstado.set(l, e); }
        out.dispersion = Math.max(out.dispersion, Math.max(...naves.map(n => n.s)) - Math.min(...naves.map(n => n.s)));
      }
      out.diag = Object.assign({}, diag); for (const k in diag) diag[k] = 0;
      out.rangos.push(yo.rango); out.final = yo.rango; out.meta = director.final; out.inicio = director.inicio; out.choques = carrera.choques - c0;
      out.maxSalto = +out.maxSalto.toFixed(2); out.maxSaltoLat = +out.maxSaltoLat.toFixed(2); out.maxSolape = +out.maxSolape.toFixed(2); out.dispersion = Math.round(out.dispersion);
      out.orden = naves.slice().sort((a, b) => b.s - a.s).map(n => n.nombre.split(' ')[0] + (n.yo ? '*' : '')).join(' ');
      return out;
    },
    _irA(uu) { const ds = uu * L - (((yo.s % L) + L) % L); naves.forEach(n => { n.s += ds; }); },
    _chispazo() { chocar(jugador.position.clone().add(new THREE.Vector3(0, .5, 0)), Tg.clone().negate(), jugador.up.clone().negate()); },
    _boost() { yo.cargas = Math.max(1, yo.cargas); disparar(yo, jugador.up.clone().negate()); },
    _lockPrueba(fase = 'fija', d = 22) {
      const r = rivales[0]; r.s = yo.s + d; r.a = yo.a; r.v = yo.v; r.va = 0; r.lockCd = 99; yo.lockCd = 0;
      locks.forEach(l => l.fin()); const l = locks[0]; l.empezar(yo, r); l.fase = fase; l.t = { busca: .1, fija: 1.1, roba: 2.6, reves: 2.6 }[fase] || 1;
      l._congelar = true; return l.fase;
    },
    get _carrera() { return naves.slice().sort((a, b) => b.s - a.s).map(n => [n.nombre, Math.round(n.s - yo.s), +n.a.toFixed(2), Math.round(n.v), n.cargas, n.lock ? n.lock.fase : ''].join(' ')); },
    onTrack(n) {
      if (valido(n)) ponerMundo(n, ctx.pref ? ctx.pref().clima : 'auto'); else siguienteMundo();
      nuevaCarrera(n || Math.random());
    },
    irMundo(n, cl) { ponerMundo(valido(n) ? n : mundo, cl || 'auto'); },
    plano: (() => {   // el circuito visto desde arriba, para el minimapa (cabe en 100 × 140)
      const N = 160, pt = []; for (let i = 0; i < N; i++) { const q = curva.getPointAt(i / N); pt.push([q.x, q.z]); }
      const xs = pt.map(p => p[0]), zs = pt.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
      const rot = x1 - x0 > z1 - z0, w = rot ? z1 - z0 : x1 - x0, h = rot ? x1 - x0 : z1 - z0, k = Math.min(84 / w, 124 / h);
      return 'M' + pt.map(([x, z]) => { const a = rot ? z - z0 : x - x0, b = rot ? x - x0 : z - z0; return (8 + (84 - w * k) / 2 + a * k).toFixed(1) + ' ' + (8 + (124 - h * k) / 2 + b * k).toFixed(1); }).join(' L') + ' Z';
    })(),
    _ver(k) { const o = []; scene.traverse(x => { if (x.material && (k === 'vidrio' ? x.material === vidrioMat : k === 'campo' ? x.renderOrder === 2 && x.material.isShaderMaterial : k === 'cinta' ? x.material.vertexColors && x.isMesh && x.material.blending === THREE.AdditiveBlending : false)) o.push(x); }); o.forEach(x => { x.visible = false; x.userData.oculto = 1; }); return o.length; },
    get rearmar() { return rearmar; }, get trazado() { return M.trazado; }, trazadoDe(n) { return MUNDOS[n] ? MUNDOS[n].trazado : M.trazado; },
    reiniciar(c) { nuevaCarrera(c || Math.random()); },
    dispose() { sonido.detener(); if (envRT) envRT.dispose(); pmrem.dispose(); },
    update(dt, au, t) {
      const f = au.prog || 0;
      if (f < fUlt - .2) nuevaCarrera(au.clave || Math.random());          // la canción volvió a empezar
      fUlt = f;
      // física: varios pasos cortos si el cuadro tardó (así nada se atraviesa)
      const pasos = Math.min(4, Math.ceil(dt / (1 / 60)));
      for (let k = 0; k < pasos; k++) fisica(dt / pasos, k === 0 ? au : Object.assign({}, au, { beat: false }), t, f);
      // tu turbo: con los golpes fuertes de la música, si tienes una carga de booster
      enfriar -= dt;
      if (turboYa || (enfriar <= 0 && au.beat && au.bass > .42)) {
        if (turboYa && yo.cargas <= 0) yo.cargas = 1;
        turboYa = false;
        marco(uDe(yo.s)); upJ.set(0, 0, 0).addScaledVector(Nn, -Math.cos(yo.a)).addScaledVector(Bn, -Math.sin(yo.a));
        if (disparar(yo, upJ.clone().negate())) enfriar = 2.4 + Math.random() * 1.8;
      }
      // colocar todas las naves
      const empuje = Math.min(1.4, au.bass * .9 + au.pulse * .7);
      const modoCam = toma, cintasVisibles = !ABORDO.has(modoCam) && modoCam !== 'persecucion';
      for (const n of naves) {
        const nv = n.nave, uu = uDe(n.s);
        if (!n.yo) { const d2 = nv.position.distanceToSquared(cam.position); nv.visible = d2 < 620 * 620 || Math.abs(n.s - yo.s) < 200; nivelNave(nv, Math.sqrt(d2)); }
        // luces de freno: se encienden al bajar la velocidad
        const desac = n.vPrev != null ? (n.vPrev - n.v) / Math.max(dt, 1e-3) : 0; n.vPrev = n.v;
        nv.userData.freno += (Math.min(1, Math.max(0, desac / 35)) - nv.userData.freno) * Math.min(1, dt * 8);
        colocar(nv, uu, n.a, alturaNave(nv, n.giro));
        nv.rotateY(n.deriva); nv.rotateZ(n.giro);
        animarNave(nv, dt, n.yo ? Math.min(1.4, empuje + n.turbo * .5) : .4 + au.bass * .6 + n.turbo * .6, t + n.i, n.turbo);
        // estela roja del turbo y propulsores laterales en los derrapes
        if (!n.cinta) n.cinta = crearCinta(n.color);
        marco(uu); upJ.set(0, 0, 0).addScaledVector(Nn, -Math.cos(n.a)).addScaledVector(Bn, -Math.sin(n.a));
        n.cinta.update(tmp2.copy(nv.position).addScaledVector(upJ, .3), lado3.crossVectors(Tg, upJ).normalize(), (n.yo ? cintasVisibles : nv.visible) ? n.turbo : 0);
        if (nv.visible && Math.abs(n.deriva) > .13 && Math.random() < dt * 14) {
          const d = nv.userData, sg = -Math.sign(n.deriva);
          tmp2.set(sg * d.hw * .9, 0, d.largo * .2).applyMatrix4(nv.matrixWorld);
          chispas.emitir(tmp2.clone(), lado3.clone().multiplyScalar(sg), upJ.clone().negate(), 6, 10);
          if (Math.random() < .12) chispazo(tmp2.clone(), .45, n.yo ? 25 : 0);
        }
        if (n.lento > 0 && nv.visible && Math.random() < dt * 10) chispas.emitir(nv.position.clone(), upJ.clone(), upJ.clone().negate(), 3, 6);   // le robaron energía
      }
      for (const n of naves) ponerCampo(n, dt, au);
      if (lucesRiv.length) {
        const cerca = rivales.filter(r => r.nave.visible && r.nave.userData.nivel < 2).sort((a, b) => a.nave.position.distanceToSquared(cam.position) - b.nave.position.distanceToSquared(cam.position));
        lucesRiv.forEach((l, i) => { const r = cerca[i]; if (!r) { l.intensity = 0; return; } const d = r.nave.userData; l.color.copy(d.colFlama || l.color); l.position.set(0, .4, d.largo * .5 + 1.2).applyMatrix4(d.cuerpo.matrixWorld); l.intensity = 9 + au.bass * 6 + r.turbo * 12; });
      }
      if (peces) {
        const { im, datos, o } = peces;
        datos.forEach((d, i) => { const a = d.f + t * d.w; o.position.set(d.c.x + Math.cos(a) * d.r, d.c.y + d.y + Math.sin(t * .7 + d.f) * 2, d.c.z + Math.sin(a) * d.r); o.rotation.set(0, -a + (d.w > 0 ? Math.PI : 0), Math.sin(t * 6 + d.f) * .15); o.scale.setScalar(d.e); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
        im.instanceMatrix.needsUpdate = true;
      }
      u = uDe(yo.s); vel = yo.v; angulo = yo.a; turbo = yo.turbo;
      // luces de tu nave: el campo magnético ilumina la panza y las flamas la pista detrás
      enPared(u, yo.a, R - .35, luzCampo.position); luzCampo.intensity = 3 + au.bass * 4 + turbo * 4;
      luzFlama.position.set(0, .3, jugador.userData.largo * .5 + 1.4).applyMatrix4(jugador.userData.cuerpo.matrixWorld); luzFlama.intensity = 4 + empuje * 5 + turbo * 14;
      conoMat.uniforms.t.value = t; conoMat.uniforms.k.value = (M.noche ? .17 : .1) * (1 + au.bass * .45 + au.pulse * .25);
      J.copy(jugador.position); marco(u);
      upJ.set(0, 0, 0).addScaledVector(Nn, -Math.cos(angulo)).addScaledVector(Bn, -Math.sin(angulo));
      for (const l of locks) if (l.activo) l.dibujar(dt, t);
      carrera.pos = yo.rango || carrera.pos; carrera.rebases = Math.max(0, carrera.inicio - carrera.pos);
      carrera.vel = vel * 3.6; carrera.velMax = Math.max(carrera.velMax, vel * 3.6);
      // motores: cada nave con su sonido, el tono sigue su velocidad
      naves.forEach((n, i) => { const o = sonNaves[i]; o.diseno = n.nave.userData.diseno; o.vel = n.v; o.turbo = n.turbo; n.nave.getWorldPosition(o.pos); });
      sonido.actualizar(sonNaves, cam, dt, true);
      carrera.energia = yo.energia; carrera.cargas = yo.cargas;
      carrera.mapa = rivales.map(n => (n.s - yo.s) / (L * 3));
      carrera.lock = yo.lock ? yo.lock.fase : (locks.find(l => l.activo && l.a === yo) ? 'victima' : '');
      // roce con la pared en los golpes fuertes y chispas del piso con el ritmo
      if (au.beat && Math.abs(angulo) > jugador.userData.angMax - .04) {
        const lado2 = Math.sign(angulo); enPared(u, angulo + lado2 * .18, R - .3, tmp2); marco(u);
        chispas.emitir(tmp2, Tg.clone().multiplyScalar(-1), upJ.clone().negate(), 30, 18);
      }
      if (au.beat) { sacudida = Math.max(sacudida, .3); enPared(u, angulo, R - .2, tmp2); marco(u); chispas.emitir(tmp2.addScaledVector(Tg, 2.4), Tg.clone().multiplyScalar(-1), upJ.clone().negate(), 12, 10); }
      sacudida *= .9; destello *= .85;
      chispas.update(dt); moverFX(dt); moverChispazos(dt);

      /* cámara */
      const modo = camara(dt, t, au, f);

      /* sombras: el área de sombra sigue a la nave */
      if (Q.sombras) { sol.target.position.copy(J); sol.position.copy(J).addScaledVector(cielo.material.uniforms.solDir.value, 400); }

      /* luces reales en las lámparas más cercanas */
      if (pool.length) {
        const n = lampPos.length, k0 = Math.round(u * n) - 1;
        pool.forEach((l, i) => { l.position.copy(lampPos[(k0 + i + n) % n]); l.intensity = (M.noche ? 22 : 14) * (1 + au.bass * .4 + au.pulse * .25); });
      }

      /* clima */
      const rel = clima.update(dt, t, cam.position, au.beat);
      cielo.material.uniforms.relampago.value = rel;
      hemi.intensity = M.hemi * (climaAct === 'tormenta' ? .4 : 1) + rel * 3;

      /* luces de la pista y post-proceso */
      lucesM.material.color.copy(lucesNeon || colTema).multiplyScalar((lucesNeon ? .9 : .45) + au.pulse * 1.1 + au.treble * .5);
      vidrioMat.uniforms.t.value = t;
      lampM.material.color.copy(colLamp).multiplyScalar(.95 + au.bass * .5);
      brilloBloom.fuerza = (M.noche ? .22 : .14) + au.pulse * .12; brilloBloom.umbral = M.noche ? .9 : .96;
      lente.vel = (modo === 'persecucion' || modo === 'baja' || ABORDO.has(modo)) && modo !== 'retro' ? Math.max(0, (vel - 120) / 90) * .5 + turbo * .3 : 0;
      lente.gotas = mojado ? (climaAct === 'tormenta' ? 1 : .7) : 0;
      lente.destello = rel * .5 + destello;
      lente.aberr = .0007 + empuje * .001 + turbo * .0006;
      cielo.material.uniforms.t.value = t; cielo.position.copy(cam.position); if (galaxia.visible) galaxia.position.copy(cam.position);
      /* bajo el agua: niebla azul profunda y sin cielo; al salir a la superficie vuelve todo */
      if (M.agua) {
        const bajo = cam.position.y < M.agua.nivel;
        if (bajo !== bajoAgua) {
          bajoAgua = bajo; colAgua.set(M.agua.color);
          if (bajo) { scene.fog.color.copy(colAgua); scene.fog.density = M.agua.densidad; cielo.visible = false; scene.background = aguaFondo || colAgua; hemi.color.set('#7ad8ff'); }
          else { scene.fog.color.copy(niebla0); scene.fog.density = dens0; cielo.visible = true; scene.background = null; hemi.color.copy(hemi0); }
        }
        if (bajo) lente.vineta = .5;
      }
      if (hechos[mundo].userData.tick) hechos[mundo].userData.tick(dt, au, t, climaAct);
      const lt = ctx.letra ? ctx.letra() : { v: 0, l: null };
      if (lt.v !== letraVer) {
        letraVer = lt.v; const antes = hayLetra; hayLetra = !!(lt.l && lt.l.txt);
        if (hayLetra) pintarLetra(lt.l);
        if (antes !== hayLetra) { pantallas.material.map = hayLetra ? letraTex : flechaTex; pantallas.material.needsUpdate = true; anuncioCon = undefined; }
      }
      // semáforos: cambian de luz con el ritmo y muestran la letra (o el nombre de la canción)
      const fase = Math.floor(t * 1.2 + au.pulse * .5) % 3;
      focos.forEach((f, j) => { f.material.color.set(['#ff2a2a', '#ffc21a', '#2aff6a'][j]).multiplyScalar(j === fase ? 2.2 + au.pulse * 1.5 : .12); });
      const tit = ctx.titulo ? ctx.titulo() : '';
      if (lt.v !== semVer || tit !== semTitulo) {
        semVer = lt.v; semTitulo = tit;
        const L = lt.l, partes = tit.split(' — ');
        pintarSemaforos(L && L.txt ? [L.txt, L.sig || L.txt, L.sig2 || L.sig || L.txt] : [partes[0] || 'TUBO GP', partes[1] || '♪ ' + (partes[0] || ''), 'TUBO GP']);
      }
      // video en los anuncios: cuando suena uno, ocupa el lugar de la portada
      const vf = ctx.video ? ctx.video() : null;
      if (vf && vf.cv) { if (!videoTex) { videoTex = new THREE.CanvasTexture(vf.cv); videoTex.colorSpace = THREE.SRGBColorSpace; } if (vf.ver !== videoVer) { videoVer = vf.ver; videoTex.needsUpdate = true; } }
      const vOn = !!(vf && vf.cv && vf.activo);
      if (vOn !== videoOn) { videoOn = vOn; anuncioCon = undefined; }
      const p = portada();
      if (p !== anuncioCon || anuncioCon === undefined) { anuncioCon = p; anuncios.forEach((a, i) => { const tx = (videoOn && i % 2 === 0) ? videoTex : (hayLetra && i % 3 === 1) ? letraAnTex : (p && i % 2 === 0) ? p : a.userData.base; a.material.map = tx; a.material.emissiveMap = tx; a.material.needsUpdate = true; }); }
    }
  };
}
