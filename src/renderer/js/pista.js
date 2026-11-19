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
import { tuboTex, sueloTex, sueloLuces, metal, bocanada, util } from './texturas.js';
import { MUNDOS, ORDEN_MUNDOS, CONSTRUIR } from './mundos.js';
import { crearNave, animarNave, DISENOS, toberasMundo, INFO } from './naves.js';
import { mergeGeometries } from '../vendor/jsm/utils/BufferGeometryUtils.js';
import { crearClima } from './clima.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = s => { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const azar = sem => () => { sem = (sem * 1664525 + 1013904223) >>> 0; return sem / 4294967296; };

/* ---------------- Cielo: degradado, sol o luna, nubes, estrellas, nebulosa y relámpagos ---------------- */
function crearCielo() {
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
function crearChispas(n) {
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

export function crearPista(ctx) {
  const { c, Q, sprite, renderer, portada } = ctx;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(72, 16 / 9, .2, 5200);
  const D = Q.densidad, SEG = Q.seg, R = 7;

  /* ---------- El circuito ---------- */
  const ctrl = [];
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2, rr = 380 + Math.sin(i * 2.3) * 120 + Math.cos(i * 1.1) * 40;
    ctrl.push(new THREE.Vector3(Math.cos(a) * rr, Math.sin(i * 1.7) * 46 + Math.cos(i * .9) * 22, Math.sin(a) * rr * .8));
  }
  const curva = new THREE.CatmullRomCurve3(ctrl, true, 'catmullrom', .5);
  const L = curva.getLength(), marcos = curva.computeFrenetFrames(SEG, true);
  const P = new THREE.Vector3(), Tg = new THREE.Vector3(), Nn = new THREE.Vector3(), Bn = new THREE.Vector3(), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
  function marco(u) {
    u = ((u % 1) + 1) % 1;
    curva.getPointAt(u, P);
    const f = u * SEG, i = Math.floor(f) % SEG, j = (i + 1) % SEG, k = f - Math.floor(f);
    Tg.copy(marcos.tangents[i]).lerp(marcos.tangents[j], k).normalize();
    Nn.copy(marcos.normals[i]).lerp(marcos.normals[j], k).normalize();
    Bn.copy(marcos.binormals[i]).lerp(marcos.binormals[j], k).normalize();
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
    const m = new THREE.Mesh(g, tubeMat); m.matrixAutoUpdate = false; m.receiveShadow = true; m.castShadow = !!Q.sombras; m.customDepthMaterial = tubeSombra;
    scene.add(m); tramos.push(m);
  }

  const metalTex = metal();
  const matMetal = new THREE.MeshStandardMaterial({ map: metalTex, metalness: .75, roughness: .45, envMapIntensity: 1 });
  for (const ang of [.9, -.9, 2.2, -2.2, Math.PI]) {
    const pts = []; for (let i = 0; i < 400; i++) pts.push(enPared(i / 400, ang, R + .9, new THREE.Vector3()));
    const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), Math.round(SEG * .6), ang === Math.PI ? .55 : .3, 8, true), matMetal);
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
  const NF = Math.floor(L / 32), q = new THREE.Quaternion(), eje = new THREE.Vector3(0, 0, 1), uno = new THREE.Vector3(1, 1, 1), m4 = new THREE.Matrix4();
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
  const marcosM = new THREE.InstancedMesh(celosia, matMetal, NF);
  const lucesM = new THREE.InstancedMesh(new THREE.TorusGeometry(R + .2, .1, 4, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), NF);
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
  marcosM.castShadow = !!Q.sombras;
  // de lejos el marco de celosía se ve sólo como sus dos aros, y el aro de luz con menos lados
  const celosiaLejos = mergeGeometries([new THREE.TorusGeometry(R + .85, .2, 4, 18).toNonIndexed(), new THREE.TorusGeometry(R + 2.1, .26, 4, 18).toNonIndexed()]);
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
      k.copy(base).lerp(roca, sm(.1, .5, alto)).lerp(cima, sm(.62, .85, alto) * (M === MUNDOS.fabrica ? .5 : 1));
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
  const anunciosTex = [texAnuncio('TUBO GP', '#c81e28'), texAnuncio('TURBO', '#1e58c8'), texAnuncio('XP RADIO', '#1a9a48')];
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

  /* ---------- Las naves ---------- */
  const TOTAL = Q.naves;
  const navesK = { sprite, brillo: ctx.brillo };
  const miNave = (ctx.pref && DISENOS.includes(ctx.pref().nave)) ? ctx.pref().nave : DISENOS[0];
  const jugador = crearNave(miNave, 0, 7, navesK); scene.add(jugador);
  const otros = DISENOS.filter(d => d !== miNave);
  const rivales = [];
  for (let i = 0; i < TOTAL - 1; i++) {
    const n = crearNave(otros[i % otros.length], i + 1, [3, 12, 21, 5, 44, 9, 18, 31][i], navesK);
    n.traverse(o => { if (o.isMesh) o.receiveShadow = true; });
    scene.add(n); rivales.push({ nave: n, gap0: 0, cruce: 0, ang0: 0, empuje: 0, choque: 0, turbo: 0, enfr: rnd(2, 6), cinta: null });
  }
  jugador.traverse(o => { if (o.isMesh) o.receiveShadow = true; });
  /* Medidas reales de cada nave (sin el fuego ni la estela) para que nunca atraviese el piso
     curvo del tubo ni las barreras: medio ancho, cuánto baja bajo su centro y su largo. */
  function medir(n) {
    n.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(n.matrixWorld).invert(), b = new THREE.Box3(), bb = new THREE.Box3(), mm = new THREE.Matrix4();
    n.userData.cuerpo.traverse(o => {
      if (!o.isMesh || !o.geometry || o.material.blending === THREE.AdditiveBlending) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      b.union(bb.copy(o.geometry.boundingBox).applyMatrix4(mm.multiplyMatrices(inv, o.matrixWorld)));
    });
    const d = n.userData;
    d.hw = Math.max(.8, -b.min.x, b.max.x); d.hb = Math.max(0, -b.min.y); d.largo = Math.max(2, b.max.z - b.min.z);
    d.angMax = BANDA - (d.hw + .45) / R;                               // carril útil sin tocar la barrera
  }
  medir(jugador); rivales.forEach(rv => medir(rv.nave));
  /* altura sobre el piso: lo que baja la nave + el piso que sube hacia las orillas + lo que baja el ala al inclinarse */
  const alturaNave = (n, giro = 0) => { const d = n.userData; return d.hb + .22 + d.hw * d.hw / (2 * R) + d.hw * Math.abs(Math.sin(giro)) + .06; };

  const cintaJ = crearCinta(0xff3040);
  /* ---------- La carrera: cada canción es una carrera ---------- */
  const carrera = { pos: TOTAL, total: TOTAL, inicio: TOTAL, vel: 0, velMax: 0, turbos: 0, choques: 0, rebases: 0,
    /* clasificación para la tabla de resultados: tu nave y las rivales con su diferencia en segundos */
    clasificacion() {
      const f = fUlt, lista = [{ nombre: INFO[miNave].nombre, num: INFO[miNave].num, color: jugador.userData.color, gap: 0, yo: true }];
      rivales.forEach(rv => { const d = rv.nave.userData.diseno; lista.push({ nombre: INFO[d].nombre, num: INFO[d].num, color: rv.nave.userData.color, gap: -brecha(rv, f) / Math.max(40, vel) }); });
      return lista.sort((a, b) => a.gap - b.gap);
    }
  };
  function nuevaCarrera(clave) {
    const r = azar(hash(clave || Math.random()));
    const inicio = 4 + Math.floor(r() * (TOTAL - 3));               // sales entre 4º y último
    const delante = inicio - 1;
    const orden = rivales.slice().sort(() => r() - .5);
    orden.forEach((rv, i) => {
      if (i < delante) { rv.gap0 = 9 + i * 13 + r() * 4; rv.cruce = .07 + (i + 1) / delante * .8; }   // los que te toca rebasar
      else { rv.gap0 = -(10 + (i - delante) * 13 + r() * 4); rv.cruce = 0; }                         // los que vienen detrás
      rv.ang0 = (r() - .5) * 1.2; rv.fase = r() * 6;
    });
    carrera.inicio = inicio; carrera.pos = inicio; carrera.velMax = 0; carrera.turbos = 0; carrera.choques = 0;
  }
  nuevaCarrera('inicio');
  const brecha = (rv, f) => rv.cruce ? Math.max(-400, rv.gap0 * (1 - f / rv.cruce)) : rv.gap0;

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
    chispas.emitir(p, dir, abajo, 70, 24);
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
        hist.unshift({ a: p.clone().addScaledVector(lado, .55), b: p.clone().addScaledVector(lado, -.55) }); if (hist.length > N) hist.pop();
        m.visible = fuerza > .02; if (!m.visible) return;
        for (let i = 0; i < N; i++) {
          const h = hist[Math.min(i, hist.length - 1)], al = fuerza * (1 - i / N) * Math.min(1, i / 4) * .38;
          pos.set([h.a.x, h.a.y, h.a.z, h.b.x, h.b.y, h.b.z], i * 6); col.set([c.r, c.g, c.b, al, c.r, c.g, c.b, al], i * 8);
        }
        g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true;
      }
    };
  }
  const clima = crearClima(Q.lluvia); scene.add(clima.grupo);

  /* ======================= Mundo y clima ======================= */
  const hechos = {};
  let mundo = '', M = null, climaAct = 'despejado', mojado = false;
  const colLamp = new THREE.Color(), colTema = new THREE.Color(c[0]);
  function elegirClima(M, pref) {
    if (pref && pref !== 'auto') {
      if (M === MUNDOS.espacio) return pref === 'lluvia' || pref === 'tormenta' || pref === 'meteoros' ? 'meteoros' : 'despejado';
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
  let mundoAnterior = '';
  function ponerMundo(nombre, climaPref) {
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
    const t = tuboTex(nombre, M.alambre, Q.tex || 1024), rep = L / 16;
    for (const k of ['map', 'normalMap', 'ormMap']) t[k].repeat.set(rep, 1);
    tubeMat.map = t.map; tubeMat.normalMap = t.normalMap; tubeMat.roughnessMap = t.ormMap; tubeMat.metalnessMap = t.ormMap;
    tubeMat.roughness = mojado ? .5 : 1; tubeMat.color.setScalar(mojado ? .78 : 1); tubeMat.envMapIntensity = mojado ? 1.25 : .75; tubeMat.needsUpdate = true;
    tubeSombra.map = t.map; tubeSombra.needsUpdate = true;
    terrMat.roughness = mojado ? .45 : .95;
    colLamp.set(M.lampara); if (typeof semVer !== 'undefined') semVer = -1;
    pool.forEach(l => l.color.set(M.lampara));
    clima.poner(cl);
    // reflejos: el cielo de este mundo y clima como mapa de entorno
    const sk = new THREE.Scene(), cc = cielo.clone(); cc.material = cielo.material; cc.position.set(0, 0, 0); sk.add(cc);
    if (envRT) envRT.dispose();
    envRT = pmrem.fromScene(sk, 0, .1, 3000); scene.environment = envRT.texture;
    if (!hechos[nombre]) { hechos[nombre] = CONSTRUIR[nombre](K); if (M.terreno) hechos[nombre].add(relleno(nombre)); scene.add(hechos[nombre]); hechos[nombre].userData.despejados = despejar(hechos[nombre]); }
    for (const k in hechos) { if (k !== nombre && k !== mundoAnterior) liberarMundo(k); else hechos[k].visible = k === nombre; }
  }
  function siguienteMundo() {
    const p = ctx.pref ? ctx.pref() : {};
    const nombre = p.mundo && MUNDOS[p.mundo] ? p.mundo : ORDEN_MUNDOS[(ORDEN_MUNDOS.indexOf(mundo) + 1) % ORDEN_MUNDOS.length];
    ponerMundo(nombre, p.clima);
  }
  {
    const p = ctx.pref ? ctx.pref() : {};
    ponerMundo(p.mundo && MUNDOS[p.mundo] ? p.mundo : ORDEN_MUNDOS[Math.floor(Math.random() * ORDEN_MUNDOS.length)], p.clima);
  }

  /* ======================= Cámara ======================= */
  const PLAN = [['dentro', 14], ['fuera', 7], ['dentro', 10], ['frente', 5], ['dentro', 10], ['aerea', 6]];
  let toma = 0, enToma = 0, lado = 1, vitrina = null;
  let u = 0, vel = 70, angulo = 0, sacudida = 0, destello = 0, fUlt = 0, turbo = 0, enfriar = 3;
  const tob = [], lado3 = new THREE.Vector3(); let turboYa = false;
  const pos = new THREE.Vector3(), up = new THREE.Vector3(), mira = new THREE.Vector3(), lat = new THREE.Vector3(), J = new THREE.Vector3();
  function colocar(obj, uu, ang, alto) {
    enPared(uu, ang, R - alto, pos); obj.position.copy(pos);
    up.set(0, 0, 0).addScaledVector(Nn, -Math.cos(ang)).addScaledVector(Bn, -Math.sin(ang));
    obj.up.copy(up); obj.lookAt(tmp.copy(pos).sub(Tg));
  }
  const brilloBloom = { fuerza: .3, radio: .4, umbral: .92 };
  const lente = { vel: 0, gotas: 0, destello: 0, aberr: .0008, vineta: .28 };

  return {
    scene, cam, tono: true, bloom: brilloBloom, lente, carrera,
    setColores(cs) { colTema.set(cs[0]); },
    get _medidas() { return [jugador, ...rivales.map(r => r.nave)].map(n => [n.userData.diseno, +n.userData.hw.toFixed(2), +n.userData.hb.toFixed(2), +n.userData.largo.toFixed(2), +n.userData.angMax.toFixed(2), +alturaNave(n).toFixed(2)].join(" ")); },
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
    get expo() { return M.expo; }, get mundoClave() { return mundo; }, _saltarSem(i, d = 30) { u = (SEM[i % SEM.length].u - d / L + 1) % 1; },
    set _nivelAgua(n) { if (M.agua) { M.agua.nivel = n; bajoAgua = null; } }, get _agua() { return [Math.round(cam.position.y), bajoAgua, M.agua ? M.agua.nivel : null]; }, get mundo() { return M.nombre; }, get clima() { return climaAct; },
    turbo() { turboYa = true; },
    set vitrina(v) { vitrina = v; }, get vitrina() { return vitrina; },
    set toma(i) { toma = i; enToma = 0; },
    get toma() { return PLAN[toma][0] + ':' + enToma.toFixed(1); },
    onTrack(n) {
      if (MUNDOS[n]) ponerMundo(n, ctx.pref ? ctx.pref().clima : 'auto'); else siguienteMundo();
      nuevaCarrera(n || Math.random());
    },
    irMundo(n, cl) { ponerMundo(MUNDOS[n] ? n : mundo, cl || 'auto'); },
    dispose() { if (envRT) envRT.dispose(); pmrem.dispose(); },
    update(dt, au, t) {
      const f = au.prog || 0;
      if (f < fUlt - .2) nuevaCarrera(au.clave || Math.random());          // la canción volvió a empezar
      fUlt = f;
      const objetivo = 75 + au.level * 120 + au.pulse * 80;
      vel += (objetivo - vel) * Math.min(1, dt * 2.5);
      u = (u + vel * dt / L) % 1;
      const am = jugador.userData.angMax;
      angulo = Math.max(-am, Math.min(am, Math.sin(t * .45) * .55 + Math.sin(t * 1.3) * au.mid * .4));
      const giro = Math.sin(t * 1.3) * -.25;
      colocar(jugador, u, angulo, alturaNave(jugador, giro));
      jugador.rotateZ(giro);
      const empuje = Math.min(1.4, au.bass * .9 + au.pulse * .7);
      animarNave(jugador, dt, empuje, t, turbo);
      J.copy(jugador.position); marco(u);
      const upJ = new THREE.Vector3().addScaledVector(Nn, -Math.cos(angulo)).addScaledVector(Bn, -Math.sin(angulo));
      /* turbo: en los golpes fuertes la nave dispara el turbo con explosión en las toberas */
      enfriar -= dt;
      if (turboYa || (enfriar <= 0 && au.beat && au.bass > .42)) {
        turboYa = false;
        turbo = 1; carrera.turbos++; enfriar = 2.4 + Math.random() * 1.8; vel += 70; sacudida = Math.max(sacudida, .8); destello = Math.max(destello, .03);
        const atras = Tg.clone().negate(), abajo = upJ.clone().negate();
        toberasMundo(jugador, tob).forEach(p => explotar(p, atras, abajo, .75));
      }
      turbo = Math.max(0, turbo - dt * .55);
      cintaJ.update(tmp2.copy(J).addScaledVector(upJ, .2), lado3.crossVectors(Tg, upJ).normalize(), (PLAN[toma][0] === 'fuera' || PLAN[toma][0] === 'aerea') ? turbo : 0);
      

      /* rivales y posición */
      let pos1 = 1;
      rivales.forEach((rv, i) => {
        const base = brecha(rv, f); if (base > 0) pos1++;
        const g = base + Math.sin(t * (.3 + i * .05) + rv.fase) * 2.5 * sm(2, 10, Math.abs(base));
        rv.nave.visible = g > -140 && g < 420;
        if (!rv.nave.visible) { if (rv.cinta) rv.cinta.update(rv.nave.position, lado3.set(1, 0, 0), 0); return; }
        let a = rv.ang0 + Math.sin(t * (.5 + i * .13) + rv.fase) * .45;
        if (Math.abs(g) < 7) a += (angulo + (rv.ang0 >= 0 ? .55 : -.55) - a) * sm(7, 2, Math.abs(g));   // duelo lado a lado
        a += rv.choque; rv.choque *= .92;
        // sin encimarse con el jugador cuando van lado a lado
        const dRv = rv.nave.userData, dJ = jugador.userData;
        if (Math.abs(g) < (dRv.largo + dJ.largo) * .5 + .5) {
          const sep = (dRv.hw + dJ.hw + .35) / R, da = a - angulo;
          if (Math.abs(da) < sep) a = angulo + (da >= 0 ? sep : -sep);
          if (Math.abs(a) > dRv.angMax) a = angulo + (a > 0 ? -sep : sep);     // si no cabe de ese lado, pasa por el otro
        }
        a = Math.max(-dRv.angMax, Math.min(dRv.angMax, a));
        colocar(rv.nave, u + g / L, a, alturaNave(rv.nave));
        rv.enfr -= dt;
        if (rv.enfr < 0 && au.beat && Math.abs(g) < 90) {
          rv.turbo = 1; rv.enfr = rnd(4, 10);
          const atras = Tg.clone().negate(), abajo = up.clone().negate();
          toberasMundo(rv.nave, tob).forEach(p => explotar(p, atras, abajo, .6));
        }
        rv.turbo = Math.max(0, rv.turbo - dt * .6);
        animarNave(rv.nave, dt, .4 + au.bass * .6 + rv.turbo * .6, t + i, rv.turbo);
        if (!rv.cinta) rv.cinta = crearCinta(rv.nave.userData.color);
        rv.cinta.update(tmp2.copy(rv.nave.position).addScaledVector(up, .35), lado3.set(1, 0, 0).applyQuaternion(rv.nave.quaternion), rv.turbo);
        // ¿se tocan? chispas
        const dAng = Math.abs(a - angulo) * R;
        if (Math.abs(g) < 3.2 && dAng < 2.1 && (au.beat || Math.random() < dt * 2)) {
          tmp2.copy(J).lerp(rv.nave.position, .5);
          chocar(tmp2.clone(), Tg.clone().multiplyScalar(-1), upJ.clone().negate()); carrera.choques++;
          rv.choque += (a >= angulo ? .25 : -.25); sacudida = Math.max(sacudida, .5); destello = Math.max(destello, .25);
        }
      });
      carrera.rebases = Math.max(0, carrera.inicio - pos1); carrera.pos = pos1; carrera.vel = vel * 3.6; carrera.velMax = Math.max(carrera.velMax, vel * 3.6);
      // roce con la pared en los golpes fuertes
      if (au.beat && Math.abs(angulo) > .7) {
        const lado2 = Math.sign(angulo); enPared(u, angulo + lado2 * .18, R - .3, tmp2); marco(u);
        chispas.emitir(tmp2, Tg.clone().multiplyScalar(-1), upJ.clone().negate(), 30, 18);
      }
      if (au.beat) { sacudida = Math.max(sacudida, .3); enPared(u, angulo, R - .2, tmp2); marco(u); chispas.emitir(tmp2.addScaledVector(Tg, 2.4), Tg.clone().multiplyScalar(-1), upJ.clone().negate(), 12, 10); }
      sacudida *= .9; destello *= .85;
      chispas.update(dt); moverFX(dt);

      /* cámara */
      enToma += dt;
      if (enToma > PLAN[toma][1] && (au.beat || enToma > PLAN[toma][1] + 2.5)) { toma = (toma + 1) % PLAN.length; enToma = 0; lado = Math.random() < .5 ? -1 : 1; }
      const modo = PLAN[toma][0];
      marco(u); up.copy(upJ); lat.crossVectors(Tg, up).normalize();
      let fov;
      if (modo === 'dentro') {
        enPared(u - 10 / L, angulo * .85, R - 3.4, pos); marco(u);
        cam.position.copy(pos).addScaledVector(up, (Math.random() - .5) * sacudida).addScaledVector(Bn, (Math.random() - .5) * sacudida);
        cam.up.copy(up); enPared(u + 10 / L, angulo, R - 2, mira); cam.lookAt(mira); marco(u);
        fov = 70 + (vel - 75) * .1 + turbo * 9;
      } else if (modo === 'frente') {
        enPared(u + (8 - enToma * .5) / L, angulo * .8, R - 3, pos); marco(u);
        cam.position.copy(pos); cam.up.copy(up); cam.lookAt(mira.copy(J).addScaledVector(up, .4)); fov = 62;
      } else if (modo === 'fuera') {
        cam.position.copy(J).addScaledVector(up, 15).addScaledVector(lat, lado * 15).addScaledVector(Tg, -20 + enToma * 2.2);
        cam.up.copy(up); cam.lookAt(mira.copy(J).addScaledVector(Tg, 5)); fov = 58;
      } else {
        cam.position.copy(J).addScaledVector(up, 60).addScaledVector(lat, lado * 28).addScaledVector(Tg, 46 - enToma * 14);
        cam.up.copy(up); cam.lookAt(J); fov = 55;
      }
      if (vitrina) {   // vista de exhibición: la cámara gira alrededor de una nave
        const ang = vitrina === 'atras' ? Math.PI + .35 : t * .45;
        enPared(u + Math.cos(ang) * (vitrina === 'atras' ? 6.5 : 5.5) / L, angulo + Math.sin(ang) * .75, R - (vitrina === 'atras' ? 2.9 : 2.4), pos); marco(u);
        cam.position.copy(pos); cam.up.copy(up); cam.lookAt(J); fov = 52;
      }
      if (Math.abs(cam.fov - fov) > .3) cam.fov = fov;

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
      lucesM.material.color.copy(colTema).multiplyScalar(.45 + au.pulse * 1.1 + au.treble * .5);
      lampM.material.color.copy(colLamp).multiplyScalar(.95 + au.bass * .5);
      brilloBloom.fuerza = (M.noche ? .22 : .14) + au.pulse * .12; brilloBloom.umbral = M.noche ? .9 : .96;
      lente.vel = modo === 'dentro' ? Math.max(0, (vel - 120) / 90) * .5 + turbo * .3 : 0;
      lente.gotas = mojado ? (climaAct === 'tormenta' ? 1 : .7) : 0;
      lente.destello = rel * .5 + destello;
      lente.aberr = .0007 + empuje * .001 + turbo * .0006;
      cielo.material.uniforms.t.value = t; cielo.position.copy(cam.position);
      /* bajo el agua: niebla azul profunda y sin cielo; al salir a la superficie vuelve todo */
      if (M.agua) {
        const bajo = cam.position.y < M.agua.nivel;
        if (bajo !== bajoAgua) {
          bajoAgua = bajo; colAgua.set(M.agua.color);
          if (bajo) { scene.fog.color.copy(colAgua); scene.fog.density = M.agua.densidad; cielo.visible = false; scene.background = colAgua; hemi.color.set('#7ad8ff'); }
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
