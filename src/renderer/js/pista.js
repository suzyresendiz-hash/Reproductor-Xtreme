/* =============================================================================
   Motor de la "Pista de tubos".
   Una carrera futurista dentro de un tubo de malla, con paisajes completos
   alrededor: fábrica al atardecer, megaciudad y bosque gigante.

   Cómo está hecho para verse bien y correr ligero:
   - Texturas generadas una sola vez (texturas.js) con color, relieve, aspereza y metal.
   - Cielo con sol y nubes en un solo shader; el mismo cielo se usa como reflejo
     (mapa de entorno) para que el metal y el vidrio brillen de verdad.
   - Todo lo que se repite (torres, árboles, anillos, pilares) usa instancias:
     miles de piezas en pocas llamadas a la tarjeta de video.
   - Los mundos se construyen sólo cuando se visitan y se guardan.
   - La niebla de distancia esconde el horizonte y ahorra dibujo.
   - Lo que baila con la música cambia colores y brillos, no geometría,
     para no recalcular miles de piezas en cada cuadro.
============================================================================= */
import * as THREE from '../vendor/three.module.min.js';
import { tuboTex, sueloTex, fachadaFabrica, fachadaCiudad, corteza, follaje, bocanada, rayoLuz, metal, util } from './texturas.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/* ---------------- Cielo: degradado, sol, halo y nubes que avanzan ---------------- */
function crearCielo() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      arriba: { value: new THREE.Color() }, horizonte: { value: new THREE.Color() }, abajo: { value: new THREE.Color() },
      solDir: { value: new THREE.Vector3(0, .3, -1).normalize() }, solCol: { value: new THREE.Color() },
      nubeCol: { value: new THREE.Color() }, nubes: { value: .5 }, t: { value: 0 }
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize((modelMatrix * vec4(position,1.)).xyz - cameraPosition); gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position,1.); gl_Position.z = gl_Position.w; }`,
    fragmentShader: `
      uniform vec3 arriba, horizonte, abajo, solDir, solCol, nubeCol; uniform float nubes, t; varying vec3 vDir;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      float fbm(vec2 p){ float s = 0., a = .5; for(int i=0;i<5;i++){ s += n(p)*a; p *= 2.03; a *= .5; } return s; }
      void main(){
        vec3 d = normalize(vDir); float y = d.y;
        vec3 c = y > 0. ? mix(horizonte, arriba, pow(y, .55)) : mix(horizonte, abajo, pow(-y, .4));
        float s = max(dot(d, solDir), 0.);
        c += solCol * (pow(s, 900.) * 7. + pow(s, 40.) * .45 + pow(s, 6.) * .18);
        if (y > .01) {
          vec2 uv = d.xz / (y + .12) * .9 + vec2(t * .012, t * .004);
          float k = fbm(uv * 1.6), cob = smoothstep(1. - nubes, 1.15 - nubes * .6, k) * smoothstep(.01, .25, y);
          float luz = .65 + .35 * fbm(uv * 1.6 + solDir.xz * .08) + pow(s, 8.) * .6;
          c = mix(c, nubeCol * luz + solCol * pow(s, 10.) * .3, cob * .9);
        }
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(2600, 32, 16), mat);
  m.frustumCulled = false; m.renderOrder = -10;
  return m;
}

/* ---------------- Ruido no repetible para el terreno ---------------- */
const r1 = util.ruido(256, 3), r2 = util.ruido(256, 4);
const fbmT = (x, z) => { let s = 0, a = 1, f = 1 / 260; for (let i = 0; i < 5; i++) { s += r1(x * f + 50, z * f + 50) * a; a *= .5; f *= 2.05; } return s / 1.94; };

/* ======================= Los tres mundos ======================= */
const MUNDOS = {
  fabrica: {
    nombre: 'Fábrica al atardecer', alambre: '#a07a5a',
    arriba: '#3a2c48', horizonte: '#f4a868', abajo: '#6a4a3a', sol: [.62, .1, -.78], solCol: '#ffb070', nubeCol: '#d8a088', nubes: .45,
    niebla: '#d09070', densidad: .0007, hemiA: '#ffc89a', hemiB: '#4a3428', luz: 2.4, hemi: 1.0, expo: 1.0,
    terreno: { base: -150, rugo: 50, borde: 460 }, roca: '#7a5a48', cima: '#c8a088',
    lampara: '#ffb050'
  },
  ciudad: {
    nombre: 'Megaciudad', alambre: '#c8d2de',
    arriba: '#3a78c0', horizonte: '#e2eefc', abajo: '#9aaabb', sol: [.35, .62, .5], solCol: '#fff4e0', nubeCol: '#ffffff', nubes: .55,
    niebla: '#d4e4f4', densidad: .00055, hemiA: '#dfeeff', hemiB: '#6a707a', luz: 2.2, hemi: .9, expo: .8,
    terreno: { base: -160, rugo: 20, borde: 520 }, roca: '#8a94a4', cima: '#f2f6fa',
    lampara: '#9fe0ff'
  },
  bosque: {
    nombre: 'Bosque gigante', alambre: '#5ab83a',
    arriba: '#4a8ac0', horizonte: '#cfe8d8', abajo: '#2a4028', sol: [-.42, .55, .6], solCol: '#fff0c8', nubeCol: '#f4fff8', nubes: .4,
    niebla: '#a8c8b0', densidad: .0008, hemiA: '#d8f0d0', hemiB: '#2a3a20', luz: 2.6, hemi: 1.2, expo: 1.0,
    terreno: { base: -165, rugo: 55, borde: 380 }, roca: '#6a7060', cima: '#ffffff',
    lampara: '#c8ff9a'
  }
};
export const NOMBRES_MUNDO = Object.fromEntries(Object.entries(MUNDOS).map(([k, v]) => [k, v.nombre]));

export function crearPista(ctx) {
  const { c, Q, sprite, chispas, estallido, moverChispas, renderer, portada } = ctx;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(72, 16 / 9, .2, 5200);
  const D = Q.densidad, SEG = Q.seg, R = 7;
  const desechar = [];

  /* ---------- El circuito ---------- */
  const ctrl = [];
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2, rr = 380 + Math.sin(i * 2.3) * 120 + Math.cos(i * 1.1) * 40;
    ctrl.push(new THREE.Vector3(Math.cos(a) * rr, Math.sin(i * 1.7) * 46 + Math.cos(i * .9) * 22, Math.sin(a) * rr * .8));
  }
  const curva = new THREE.CatmullRomCurve3(ctrl, true, 'catmullrom', .5);
  const L = curva.getLength(), marcos = curva.computeFrenetFrames(SEG, true);
  const P = new THREE.Vector3(), Tg = new THREE.Vector3(), Nn = new THREE.Vector3(), Bn = new THREE.Vector3(), tmp = new THREE.Vector3();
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
  const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1); scene.add(hemi);
  scene.fog = new THREE.FogExp2(0xffffff, .001);
  const pmrem = new THREE.PMREMGenerator(renderer);
  let envRT = null;

  /* ---------- El tubo ---------- */
  const tubeGeo = new THREE.TubeGeometry(curva, SEG, R, Q.radial, true);
  const tubeMat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, alphaTest: .5, alphaToCoverage: Q.msaa > 0, metalness: 1, roughness: 1, envMapIntensity: .75, normalScale: new THREE.Vector2(.9, .9) });
  const tubo = new THREE.Mesh(tubeGeo, tubeMat); tubo.matrixAutoUpdate = false; scene.add(tubo);

  /* rieles exteriores a lo largo de todo el circuito */
  const metalTex = metal(); metalTex.repeat.set(1, 1);
  const matMetal = new THREE.MeshStandardMaterial({ map: metalTex, metalness: .75, roughness: .45, envMapIntensity: 1 });
  for (const ang of [.9, -.9, 2.2, -2.2, Math.PI]) {
    const pts = []; for (let i = 0; i < 400; i++) pts.push(enPared(i / 400, ang, R + .9, new THREE.Vector3()));
    const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), Math.round(SEG * .6), ang === Math.PI ? .55 : .3, 6, true), matMetal);
    m.matrixAutoUpdate = false; scene.add(m);
  }
  /* marcos estructurales, anillos de luz y lámparas del techo */
  const NF = Math.floor(L / 32), q = new THREE.Quaternion(), eje = new THREE.Vector3(0, 0, 1), uno = new THREE.Vector3(1, 1, 1), m4 = new THREE.Matrix4();
  const marcosM = new THREE.InstancedMesh(new THREE.TorusGeometry(R + 1.1, .55, 5, 32), matMetal, NF);
  const lucesM = new THREE.InstancedMesh(new THREE.TorusGeometry(R + .2, .1, 4, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), NF);
  const lampM = new THREE.InstancedMesh(new THREE.BoxGeometry(2.2, .25, 3.4), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), NF * 2);
  for (let i = 0; i < NF; i++) {
    marco(i / NF); q.setFromUnitVectors(eje, Tg); m4.compose(P, q, uno); marcosM.setMatrixAt(i, m4); lucesM.setMatrixAt(i, m4);
    for (let s = 0; s < 2; s++) {
      const uu = (i + s * .5) / NF; enPared(uu, Math.PI, R - .15, tmp); marco(uu);
      dummyLook(tmp, Tg, tmp.clone().sub(P).normalize()); lampM.setMatrixAt(i * 2 + s, dummy.matrix);
    }
  }
  scene.add(marcosM, lucesM, lampM);

  /* pilares que sostienen la pista hasta el suelo */
  const T = MUNDOS.fabrica.terreno;
  let terr = T;
  const alturaSuelo = (x, z) => {
    const dist = Math.hypot(x, z * 1.15), bowl = sm(820, 1900, dist) * terr.borde * (1 + fbmT(x * .5, z * .5));
    return terr.base + (fbmT(x, z) - .5) * terr.rugo * 2 + bowl + Math.max(0, (fbmT(x * 2.3, z * 2.3) - .6)) * terr.rugo * 3 * sm(600, 1400, dist);
  };
  const NP = Math.floor(L / 96), pilares = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), matMetal, NP), zapatas = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), matMetal, NP);
  function ponerPilares() {
    for (let i = 0; i < NP; i++) {
      marco(i / NP); const piso = alturaSuelo(P.x, P.z), top = P.y - R - 1, h = Math.max(2, top - piso);
      dummy.position.set(P.x, piso + h / 2, P.z); dummy.rotation.set(0, Math.atan2(Tg.x, Tg.z), 0); dummy.scale.set(3.2, h, 3.2); dummy.updateMatrix(); pilares.setMatrixAt(i, dummy.matrix);
      dummy.position.set(P.x, top + .5, P.z); dummy.scale.set(10, 1.6, 4); dummy.updateMatrix(); zapatas.setMatrixAt(i, dummy.matrix);
    }
    pilares.instanceMatrix.needsUpdate = true; zapatas.instanceMatrix.needsUpdate = true;
  }
  scene.add(pilares, zapatas);

  /* ---------- Terreno: valle con montañas alrededor ---------- */
  const TS = 4400, TN = Q.terreno;
  const terrGeo = new THREE.PlaneGeometry(TS, TS, TN, TN); terrGeo.rotateX(-Math.PI / 2);
  terrGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(terrGeo.attributes.position.count * 3), 3));
  const terrMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, metalness: 0 });
  const terreno = new THREE.Mesh(terrGeo, terrMat); terreno.matrixAutoUpdate = false; scene.add(terreno);
  function moldearTerreno(M) {
    terr = M.terreno;
    const p = terrGeo.attributes.position, col = terrGeo.attributes.color, base = new THREE.Color(), roca = new THREE.Color(M.roca), cima = new THREE.Color(M.cima), k = new THREE.Color();
    base.set(M === MUNDOS.bosque ? '#4a6a32' : M === MUNDOS.ciudad ? '#9aa2ae' : '#9a6a4a');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), y = alturaSuelo(x, z); p.setY(i, y);
      const alto = sm(terr.base + 60, terr.base + terr.borde * .9, y);
      k.copy(base).lerp(roca, sm(.1, .5, alto)).lerp(cima, sm(.62, .85, alto) * (M === MUNDOS.fabrica ? .5 : 1));
      const v = .85 + fbmT(x * 3, z * 3) * .3; col.setXYZ(i, k.r * v, k.g * v, k.b * v);
    }
    p.needsUpdate = true; col.needsUpdate = true; terrGeo.computeVertexNormals(); terrGeo.computeBoundingSphere();
    const s = sueloTex(M === MUNDOS.bosque ? 'bosque' : M === MUNDOS.ciudad ? 'ciudad' : 'fabrica');
    s.map.repeat.set(60, 60); s.normalMap.repeat.set(60, 60);
    terrMat.map = s.map; terrMat.normalMap = s.normalMap; terrMat.needsUpdate = true;
    ponerPilares();
  }

  /* ---------- Lugares libres para edificios, árboles, etc. ---------- */
  function lugares(n, min, rmax, sep = 0) {
    const out = [];
    for (let t = 0; t < n * 20 && out.length < n; t++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * rmax, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (!lejosDePista(x, z, min)) continue;
      if (sep && out.some(o => (o.x - x) ** 2 + (o.z - z) ** 2 < sep * sep)) continue;
      out.push({ x, z, y: alturaSuelo(x, z) });
    }
    return out;
  }
  const dummy2 = new THREE.Object3D();
  const instancia = (geo, mat, datos, fn) => {
    const im = new THREE.InstancedMesh(geo, mat, Math.max(1, datos.length));
    datos.forEach((d, i) => { dummy2.position.set(0, 0, 0); dummy2.rotation.set(0, 0, 0); dummy2.scale.set(1, 1, 1); fn(d, dummy2, i); dummy2.updateMatrix(); im.setMatrixAt(i, dummy2.matrix); });
    im.count = datos.length; im.computeBoundingSphere(); return im;
  };

  /* humo / niebla en sprites reutilizables */
  const humoTex = bocanada();
  function nubeHumo(n, color, opac) {
    const arr = [];
    for (let i = 0; i < n; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: humoTex, color, transparent: true, opacity: opac, depthWrite: false, fog: true })); arr.push(s); }
    return arr;
  }

  /* ======================= Constructores de cada mundo ======================= */
  const constructores = {
    fabrica(M) {
      const g = new THREE.Group(), fac = fachadaFabrica();
      fac.map.repeat.set(2, 1); fac.emissiveMap.repeat.set(2, 1); fac.normalMap.repeat.set(2, 1);
      const matFab = new THREE.MeshStandardMaterial({ map: fac.map, normalMap: fac.normalMap, emissiveMap: fac.emissiveMap, emissive: 0xffa040, emissiveIntensity: 1.2, roughness: .8, metalness: .35 });
      const naves = lugares(Math.round(70 * D), 46, 1250, 70);
      g.add(instancia(new THREE.BoxGeometry(1, 1, 1), matFab, naves, (d, o) => { const w = rnd(60, 150), h = rnd(90, 210); d.h = h; o.position.set(d.x, d.y + h / 2 - 4, d.z); o.rotation.y = rnd(0, 3.14); o.scale.set(w, h, rnd(50, 110)); }));
      // techos a dos aguas
      const techo = new THREE.CylinderGeometry(.5, .5, 1, 3, 1); techo.rotateZ(Math.PI / 2);
      g.add(instancia(techo, new THREE.MeshStandardMaterial({ color: 0x6a4a3a, roughness: .7, metalness: .5 }), naves, (d, o, i) => { const im = g.children[0]; im.getMatrixAt(i, m4); m4.decompose(o.position, o.quaternion, o.scale); o.position.y += o.scale.y / 2 + 6; o.scale.set(o.scale.x, 14, o.scale.z * 1.1); }));
      // chimeneas a rayas con humo
      const cv = util.lienzo(64, 256), x = cv.getContext('2d');
      for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#e8e2da' : '#b8322a'; x.fillRect(0, i * 32, 64, 32); }
      x.fillStyle = 'rgba(30,20,15,.6)'; x.fillRect(0, 0, 64, 18);
      const chim = lugares(Math.round(16 * D) + 4, 60, 1100, 120), matChim = new THREE.MeshStandardMaterial({ map: util.tex(cv), roughness: .7 });
      g.add(instancia(new THREE.CylinderGeometry(.7, 1, 1, 16), matChim, chim, (d, o) => { const h = rnd(300, 460), r = rnd(8, 13); d.top = new THREE.Vector3(d.x, d.y + h, d.z); o.position.set(d.x, d.y + h / 2, d.z); o.scale.set(r, h, r); }));
      // torres de enfriamiento (hiperboloide)
      const perfil = []; for (let i = 0; i <= 12; i++) { const t = i / 12; perfil.push(new THREE.Vector2(1 - Math.sin(t * Math.PI) * .32 + t * .05, t)); }
      const torres = lugares(Math.round(6 * D) + 2, 90, 1000, 200);
      g.add(instancia(new THREE.LatheGeometry(perfil, 28), new THREE.MeshStandardMaterial({ color: 0xc8beb4, roughness: .95, side: THREE.DoubleSide }), torres, (d, o) => { const r = rnd(45, 65), h = rnd(190, 260); d.top = new THREE.Vector3(d.x, d.y + h, d.z); o.position.set(d.x, d.y - 4, d.z); o.scale.set(r, h, r); }));
      // tanques
      const tanques = lugares(Math.round(24 * D), 40, 1100, 40);
      g.add(instancia(new THREE.SphereGeometry(1, 20, 12), new THREE.MeshStandardMaterial({ color: 0xe0dcd4, roughness: .4, metalness: .6 }), tanques, (d, o) => { const r = rnd(10, 18); o.position.set(d.x, d.y + r * .9, d.z); o.scale.setScalar(r); }));
      // grúas de pórtico
      const gruas = lugares(Math.round(8 * D) + 2, 70, 900, 120), matG = new THREE.MeshStandardMaterial({ color: 0xe8b020, roughness: .6, metalness: .5 });
      const pat = [], vig = [];
      gruas.forEach(d => { const a = rnd(0, 3.14), h = rnd(160, 220), ca = Math.cos(a), sa = Math.sin(a); for (const s of [-1, 1]) pat.push({ x: d.x + ca * 30 * s, z: d.z + sa * 30 * s, y: d.y, h, a }); vig.push({ ...d, h, a }); });
      g.add(instancia(new THREE.BoxGeometry(1, 1, 1), matG, pat, (d, o) => { o.position.set(d.x, d.y + d.h / 2, d.z); o.rotation.y = d.a; o.scale.set(3, d.h, 3); }));
      g.add(instancia(new THREE.BoxGeometry(1, 1, 1), matG, vig, (d, o) => { o.position.set(d.x, d.y + d.h, d.z); o.rotation.y = -d.a; o.scale.set(4, 5, 90); }));
      // humo
      const focos = [...chim, ...torres].map(d => d.top);
      const humo = nubeHumo(Math.round(90 * D), 0xb8a8a0, .55);
      humo.forEach((s, i) => { s.userData = { f: focos[i % focos.length], v: rnd(0, 1) }; g.add(s); });
      g.userData.tick = (dt, au) => {
        matFab.emissiveIntensity = .8 + au.bass * 1.6 + au.pulse * 1.2;
        humo.forEach(s => {
          const u = s.userData; u.v += dt * (.05 + au.level * .06); if (u.v > 1) u.v -= 1;
          s.position.set(u.f.x + u.v * 90, u.f.y + u.v * 140, u.f.z + u.v * 30);
          s.scale.setScalar(20 + u.v * 110); s.material.opacity = .6 * (1 - u.v) * Math.min(1, u.v * 8);
        });
      };
      return g;
    },

    ciudad(M) {
      const g = new THREE.Group(), estilos = [fachadaCiudad(0), fachadaCiudad(1)];
      const mats = estilos.map((e, i) => {
        e.map.repeat.set(1, 3); e.emissiveMap.repeat.set(1, 3); e.ormMap.repeat.set(1, 3);
        return new THREE.MeshStandardMaterial({ map: e.map, emissiveMap: e.emissiveMap, emissive: 0xffffff, emissiveIntensity: .5, roughnessMap: e.ormMap, metalnessMap: e.ormMap, roughness: 1, metalness: 1, envMapIntensity: 1.3 });
      });
      const sitios = lugares(Math.round(170 * D), 38, 1500, 36);
      const grupoA = sitios.filter((_, i) => i % 2 === 0), grupoB = sitios.filter((_, i) => i % 2 === 1);
      const alto = d => { const r = Math.hypot(d.x, d.z); return rnd(120, 300) + sm(1300, 300, r) * rnd(60, 260); };
      g.add(instancia(new THREE.BoxGeometry(1, 1, 1), mats[0], grupoA, (d, o) => { const h = alto(d), w = rnd(26, 48); d.h = h; d.w = w; o.position.set(d.x, d.y + h / 2, d.z); o.rotation.y = rnd(0, 1.5); o.scale.set(w, h, w * rnd(.7, 1.3)); }));
      g.add(instancia(new THREE.CylinderGeometry(1, 1, 1, 24), mats[1], grupoB, (d, o) => { const h = alto(d), w = rnd(16, 26); d.h = h; d.w = w; o.position.set(d.x, d.y + h / 2, d.z); o.scale.set(w, h, w); }));
      // remates escalonados y antenas
      const remates = grupoA.filter((_, i) => i % 3 === 0);
      g.add(instancia(new THREE.BoxGeometry(1, 1, 1), mats[1], remates, (d, o) => { const h = d.h * .25; o.position.set(d.x, d.y + d.h + h / 2, d.z); o.scale.set(d.w * .55, h, d.w * .55); d.h2 = d.h + h; }));
      const antenas = sitios.filter(d => d.h > 260);
      g.add(instancia(new THREE.CylinderGeometry(.5, 1, 1, 6), new THREE.MeshStandardMaterial({ color: 0xd0d6de, metalness: .8, roughness: .3 }), antenas, (d, o) => { const top = d.h2 || d.h; o.position.set(d.x, d.y + top + 30, d.z); o.scale.set(1.2, 60, 1.2); d.punta = new THREE.Vector3(d.x, d.y + top + 62, d.z); }));
      const balizas = antenas.map(d => { const s = sprite(0xff3040, 14); s.position.copy(d.punta); g.add(s); return s; });
      // tráfico aéreo: luces que circulan entre las torres
      const autos = [];
      for (let i = 0; i < Math.round(80 * D); i++) {
        const s = sprite(i % 3 ? 0xfff0c0 : 0xff6040, 5);
        s.userData = { r: rnd(500, 1300), a: rnd(0, 6.28), y: rnd(-40, 160), v: rnd(.02, .06) * (i % 2 ? 1 : -1) };
        autos.push(s); g.add(s);
      }
      g.userData.tick = (dt, au, t) => {
        mats.forEach(m => { m.emissiveIntensity = .35 + au.bass * .9 + au.pulse * .6; });
        const on = (t * 1.2 % 1) < .5 || au.pulse > .5;
        balizas.forEach(b => { b.visible = on; });
        autos.forEach(s => { const u = s.userData; u.a += u.v * dt * (1 + au.level); s.position.set(Math.cos(u.a) * u.r, u.y, Math.sin(u.a) * u.r * .85); });
      };
      return g;
    },

    bosque(M) {
      const g = new THREE.Group(), co = corteza();
      co.map.repeat.set(4, 6); co.normalMap.repeat.set(4, 6);
      const matT = new THREE.MeshStandardMaterial({ map: co.map, normalMap: co.normalMap, normalScale: new THREE.Vector2(1.6, 1.6), roughness: .95 });
      const tronco = new THREE.CylinderGeometry(.6, 1, 1, 16, 6);
      { const p = tronco.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), y = p.getY(i), k = 1 + Math.sin(a * 5 + y * 3) * .06 + Math.sin(a * 2 - y * 5) * .05; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } tronco.computeVertexNormals(); }
      const arboles = lugares(Math.round(64 * D) + 10, 34, 1500, 60);
      g.add(instancia(tronco, matT, arboles, (d, o) => { const h = rnd(380, 520), r = rnd(11, 22); d.h = h; d.r = r; o.position.set(d.x, d.y + h / 2 - 10, d.z); o.rotation.y = rnd(0, 6); o.scale.set(r, h, r); }));
      // raíces
      const raices = []; arboles.forEach(d => { for (let k = 0; k < 5; k++) raices.push({ ...d, a: k / 5 * 6.28 + rnd(0, .8) }); });
      g.add(instancia(new THREE.ConeGeometry(1, 1, 6), matT, raices, (d, o) => { o.position.set(d.x + Math.cos(d.a) * d.r * 1.1, d.y + d.r * .6, d.z + Math.sin(d.a) * d.r * 1.1); o.rotation.set(0, -d.a, 0); o.rotateZ(Math.PI / 2 + .9); o.scale.set(d.r * .5, d.r * 2.6, d.r * .5); }));
      // ramas
      const ramas = []; arboles.forEach(d => { for (let k = 0; k < 4; k++) ramas.push({ ...d, a: rnd(0, 6.28), hh: d.h * rnd(.55, .85) }); });
      g.add(instancia(new THREE.CylinderGeometry(.5, 1, 1, 8), matT, ramas, (d, o) => { o.position.set(d.x + Math.cos(d.a) * d.r * 2.2, d.y + d.hh, d.z + Math.sin(d.a) * d.r * 2.2); o.rotation.set(0, -d.a, 0); o.rotateZ(-1.1); o.scale.set(d.r * .3, d.r * 5, d.r * .3); }));
      // copas: bolas de hojas
      const hoja = follaje(); hoja.repeat.set(3, 2);
      const copaGeo = new THREE.IcosahedronGeometry(1, 2);
      { const p = copaGeo.attributes.position; for (let i = 0; i < p.count; i++) { const v = tmp.fromBufferAttribute(p, i), k = 1 + (r2(v.x * 3 + 9, v.z * 3 + v.y * 2) - .5) * .5; p.setXYZ(i, v.x * k, v.y * k * .7, v.z * k); } copaGeo.computeVertexNormals(); }
      const matC = new THREE.MeshStandardMaterial({ map: hoja, roughness: .9, flatShading: true });
      const copas = []; arboles.forEach(d => { for (let k = 0; k < 7; k++) { const a = rnd(0, 6.28), rr = rnd(0, d.r * 4); copas.push({ x: d.x + Math.cos(a) * rr, z: d.z + Math.sin(a) * rr, y: d.y + d.h * rnd(.72, 1.0), s: d.r * rnd(3.5, 6) }); } });
      const copasM = instancia(copaGeo, matC, copas, (d, o) => { o.position.set(d.x, d.y, d.z); o.rotation.y = rnd(0, 6); o.scale.setScalar(d.s); });
      const kc = new THREE.Color(); copas.forEach((d, i) => { kc.setHSL(.24 + rnd(-.04, .05), rnd(.35, .6), rnd(.32, .5)); copasM.setColorAt(i, kc); });
      g.add(copasM);
      // rayos de sol entre los árboles
      const ray = rayoLuz(), rayos = [];
      for (let i = 0; i < Math.round(26 * D); i++) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: ray, color: 0xfff4d0, transparent: true, opacity: .35, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
        const d = arboles[i % arboles.length], a = rnd(0, 6.28);
        m.position.set(d.x + Math.cos(a) * rnd(40, 120), d.y + 160, d.z + Math.sin(a) * rnd(40, 120)); m.scale.set(rnd(20, 45), 420, 1);
        m.rotation.set(0, rnd(0, 6), M.sol[0] * .5); m.userData.b = rnd(.2, .4); rayos.push(m); g.add(m);
      }
      // bruma baja y esporas que flotan
      const bruma = nubeHumo(Math.round(40 * D), 0xe8f4ec, .35);
      bruma.forEach(s => { const a = rnd(0, 6.28), r = rnd(100, 1300); s.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); s.position.y = alturaSuelo(s.position.x, s.position.z) + rnd(10, 50); s.scale.set(rnd(200, 360), rnd(60, 110), 1); g.add(s); });
      const NS = Math.round(500 * D), esp = new THREE.BufferGeometry(), ep = new Float32Array(NS * 3);
      for (let i = 0; i < NS; i++) { ep[i * 3] = rnd(-600, 600); ep[i * 3 + 1] = rnd(-120, 120); ep[i * 3 + 2] = rnd(-600, 600); }
      esp.setAttribute('position', new THREE.BufferAttribute(ep, 3));
      const esporas = new THREE.Points(esp, new THREE.PointsMaterial({ size: 3, map: ctx.brillo, color: 0xfff0a0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      g.add(esporas);
      g.userData.tick = (dt, au, t) => {
        rayos.forEach((m, i) => { m.material.opacity = m.userData.b * (.6 + au.treble * 1.2 + au.pulse * .6) * (.8 + Math.sin(t * .5 + i) * .2); });
        esporas.rotation.y += dt * (.01 + au.level * .03); esporas.position.copy(cam.position).multiplyScalar(1).setY(cam.position.y);
        matC.emissive.setRGB(.05, .12, .02).multiplyScalar(au.pulse * 2);
      };
      return g;
    }
  };

  /* ---------- Anuncios a los lados (con la portada si hay) ---------- */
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
    enPared(u, ang, R + 7, m.position); marco(u);
    m.up.copy(Nn).negate(); m.lookAt(tmp.copy(P)); m.userData.base = anunciosTex[i % 3];
    const marcoA = new THREE.Mesh(new THREE.BoxGeometry(19.4, 10.4, .6), matMetal); marcoA.position.copy(m.position); marcoA.quaternion.copy(m.quaternion); marcoA.translateZ(-.4);
    scene.add(m, marcoA); anuncios.push(m);
  }
  let anuncioCon = undefined;

  /* ---------- Naves (diseño propio) ---------- */
  function nave(c1, c2) {
    const g = new THREE.Group();
    const m1 = new THREE.MeshStandardMaterial({ color: c1, metalness: .55, roughness: .25, envMapIntensity: 1.4 }), m2 = new THREE.MeshStandardMaterial({ color: c2, metalness: .4, roughness: .3, envMapIntensity: 1.2 });
    const mg = new THREE.MeshStandardMaterial({ color: 0x2a2e36, metalness: .9, roughness: .25 });
    const cuerpo = new THREE.Mesh(new THREE.CylinderGeometry(.3, .66, 3.4, 10), m1); cuerpo.rotation.x = -Math.PI / 2; g.add(cuerpo);
    const nariz = new THREE.Mesh(new THREE.ConeGeometry(.3, 1.6, 10), m2); nariz.rotation.x = -Math.PI / 2; nariz.position.z = -2.5; g.add(nariz);
    const cab = new THREE.Mesh(new THREE.SphereGeometry(.4, 14, 10), new THREE.MeshStandardMaterial({ color: 0x0a1830, metalness: 1, roughness: .05, envMapIntensity: 2 })); cab.scale.set(1, .6, 1.9); cab.position.set(0, .38, -.6); g.add(cab);
    for (const sx of [-1, 1]) {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(.6, .55, 2.6), m2); pod.position.set(sx * 1, -.05, .3); g.add(pod);
      const raya = new THREE.Mesh(new THREE.BoxGeometry(.62, .12, 2.62), m1); raya.position.set(sx * 1, .12, .3); g.add(raya);
      const ala = new THREE.Mesh(new THREE.BoxGeometry(1, .08, 1.2), m1); ala.position.set(sx * .6, .05, .4); ala.rotation.z = sx * -.15; g.add(ala);
      for (const sy of [-.18, .2]) {
        const tob = new THREE.Mesh(new THREE.CylinderGeometry(.21, .26, .7, 12), mg); tob.rotation.x = Math.PI / 2; tob.position.set(sx * 1, sy, 1.8); g.add(tob);
        const fu = sprite(0xffa040, .7); fu.position.set(sx * 1, sy, 2.2); g.add(fu); (g.userData.fuegos ||= []).push(fu);
      }
    }
    const al = new THREE.Mesh(new THREE.BoxGeometry(1.8, .06, .45), m1); al.position.set(0, .6, 1.35); g.add(al);
    for (const sx of [-.8, .8]) { const p = new THREE.Mesh(new THREE.BoxGeometry(.06, .5, .3), m2); p.position.set(sx, .35, 1.35); g.add(p); }
    // sombra suave en el piso
    const sombra = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 5.4), new THREE.MeshBasicMaterial({ map: ctx.brillo, color: 0x000000, transparent: true, opacity: .55, depthWrite: false }));
    sombra.rotation.x = -Math.PI / 2; sombra.position.y = -.75; g.add(sombra);
    return g;
  }
  const estelaTex = (() => {
    const cv = util.lienzo(32, 256), x = cv.getContext('2d'), gr = x.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, 'rgba(255,240,255,1)'); gr.addColorStop(.15, 'rgba(190,110,255,.9)'); gr.addColorStop(1, 'rgba(90,30,200,0)');
    x.fillStyle = gr; for (let i = 0; i < 32; i += 3) x.fillRect(i, 0, 2, 256 - Math.random() * 90);
    return util.tex(cv, { rep: false });
  })();
  function estela(g) {
    const e = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ map: estelaTex, color: 0xb090ff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
    for (const sx of [-1, 1]) {
      const a = new THREE.PlaneGeometry(.9, 1).rotateX(-Math.PI / 2).translate(0, 0, .5), b = a.clone().rotateZ(Math.PI / 2);
      for (const geo of [a, b]) { const pl = new THREE.Mesh(geo, mat); pl.position.x = sx; e.add(pl); }
    }
    e.position.z = 2.1; g.add(e); g.userData.estela = e; return e;
  }
  const jugador = nave(0xd8222c, 0xf2f2f2); estela(jugador); scene.add(jugador);
  const rivales = [[0x7a3ad8, 0x1a1a22], [0x2ab8e8, 0xf0f0f0], [0xe8c020, 0x2a2a2a]].map(([a, b]) => { const n = nave(a, b); estela(n); scene.add(n); return n; });

  /* rayas de velocidad y chispas */
  const NL = 160, rayas = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xd8b0ff, transparent: true, opacity: .7, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  rayas.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NL * 6), 3));
  const rd = []; for (let i = 0; i < NL; i++) rd.push({ d: rnd(0, 160), a: rnd(0, Math.PI * 2), r: rnd(1.5, R - .4) });
  rayas.frustumCulled = false; scene.add(rayas);
  const chis = chispas(300); chis.material.size = .35; chis.frustumCulled = false; scene.add(chis);

  /* ======================= Cambiar de mundo ======================= */
  const orden = ['fabrica', 'ciudad', 'bosque'], hechos = {};
  let mundo = orden[Math.floor(Math.random() * 3)], M = MUNDOS[mundo];
  const colLamp = new THREE.Color(), colTema = new THREE.Color(c[0]);
  function ponerMundo(nombre) {
    mundo = nombre; M = MUNDOS[nombre];
    const u = cielo.material.uniforms;
    u.arriba.value.set(M.arriba); u.horizonte.value.set(M.horizonte); u.abajo.value.set(M.abajo);
    u.solDir.value.set(...M.sol).normalize(); u.solCol.value.set(M.solCol); u.nubeCol.value.set(M.nubeCol); u.nubes.value = M.nubes;
    sol.color.set(M.solCol); sol.intensity = M.luz; sol.position.copy(u.solDir.value).multiplyScalar(1000); sol.target.position.set(0, 0, 0);
    hemi.color.set(M.hemiA); hemi.groundColor.set(M.hemiB); hemi.intensity = M.hemi;
    scene.fog.color.set(M.niebla); scene.fog.density = M.densidad;
    moldearTerreno(M);
    const t = tuboTex(nombre, M.alambre), rep = L / 16;
    for (const k of ['map', 'normalMap', 'ormMap']) t[k].repeat.set(rep, 1);
    tubeMat.map = t.map; tubeMat.normalMap = t.normalMap; tubeMat.roughnessMap = t.ormMap; tubeMat.metalnessMap = t.ormMap; tubeMat.needsUpdate = true;
    colLamp.set(M.lampara);
    // reflejos: el cielo de este mundo como mapa de entorno
    const sk = new THREE.Scene(), cc = cielo.clone(); cc.material = cielo.material; sk.add(cc);
    if (envRT) envRT.dispose();
    envRT = pmrem.fromScene(sk, 0, .1, 3000); scene.environment = envRT.texture;
    // construir el paisaje la primera vez y mostrar sólo el de este mundo
    if (!hechos[nombre]) { hechos[nombre] = constructores[nombre](M); scene.add(hechos[nombre]); }
    for (const k in hechos) hechos[k].visible = k === nombre;
  }
  ponerMundo(mundo);

  /* ======================= Cada cuadro ======================= */
  let u = 0, vel = 70, angulo = 0, sacudida = 0;
  // tomas de cámara: dentro del tubo, persecución desde afuera y pasada aérea (cambian al ritmo)
  const PLAN = [['dentro', 14], ['fuera', 7], ['dentro', 12], ['aerea', 6]];
  let toma = 0, enToma = 0, lado = 1;
  const lat = new THREE.Vector3(), J = new THREE.Vector3();
  const pos = new THREE.Vector3(), up = new THREE.Vector3(), mira = new THREE.Vector3();
  function colocar(obj, uu, ang, alto) {
    enPared(uu, ang, R - alto, pos); obj.position.copy(pos);
    up.set(0, 0, 0).addScaledVector(Nn, -Math.cos(ang)).addScaledVector(Bn, -Math.sin(ang));
    obj.up.copy(up); obj.lookAt(tmp.copy(pos).sub(Tg));
  }
  const brilloBloom = { fuerza: .3, radio: .4, umbral: .92 };
  return {
    scene, cam, tono: true, bloom: brilloBloom, get expo() { return M.expo; }, get mundo() { return M.nombre; },
    set toma(i) { toma = i; enToma = 0; },
    onTrack(n) { ponerMundo(MUNDOS[n] ? n : orden[(orden.indexOf(mundo) + 1) % 3]); },
    dispose() { if (envRT) envRT.dispose(); pmrem.dispose(); desechar.forEach(f => f()); },
    update(dt, au, t) {
      const objetivo = 75 + au.level * 120 + au.pulse * 80;
      vel += (objetivo - vel) * Math.min(1, dt * 2.5);
      u = (u + vel * dt / L) % 1;
      angulo = Math.sin(t * .45) * .55 + Math.sin(t * 1.3) * au.mid * .4;
      colocar(jugador, u, angulo, .8);
      jugador.rotateZ(Math.sin(t * 1.3) * -.25);
      const est = 1.4 + au.bass * 4 + au.pulse * 3;
      jugador.userData.estela.scale.set(1, 1, est * 1.6);
      jugador.userData.fuegos.forEach(f => f.scale.setScalar(.6 + au.bass * .6 + au.pulse * .4));
      rivales.forEach((n, i) => {
        const d = 22 + i * 14 + Math.sin(t * (.25 + i * .07) + i * 2) * 10;
        const a = Math.sin(t * (.6 + i * .2) + i) * 1.1 + (i - 1) * .5;
        colocar(n, u + d / L, a, .8);
        n.userData.estela.scale.set(1, 1, (1.4 + au.bass * 3) * 1.6);
      });
      if (au.beat) { sacudida = .35; enPared(u, angulo, R - .8, tmp); estallido(chis, tmp, '#ffd8a0', 18, 9); }
      sacudida *= .9;
      // cámara
      enToma += dt;
      if (enToma > PLAN[toma][1] && (au.beat || enToma > PLAN[toma][1] + 2.5)) { toma = (toma + 1) % PLAN.length; enToma = 0; lado = Math.random() < .5 ? -1 : 1; }
      const modo = PLAN[toma][0];
      J.copy(jugador.position); marco(u);
      up.set(0, 0, 0).addScaledVector(Nn, -Math.cos(angulo)).addScaledVector(Bn, -Math.sin(angulo));
      lat.crossVectors(Tg, up).normalize();
      let fov;
      if (modo === 'dentro') {
        enPared(u - 10 / L, angulo * .85, R - 3.4, pos); marco(u);
        cam.position.copy(pos).addScaledVector(up, (Math.random() - .5) * sacudida).addScaledVector(Bn, (Math.random() - .5) * sacudida);
        cam.up.copy(up);
        enPared(u + 10 / L, angulo, R - 2, mira); cam.lookAt(mira);
        fov = 70 + (vel - 75) * .1;
      } else if (modo === 'fuera') {
        cam.position.copy(J).addScaledVector(up, 15).addScaledVector(lat, lado * 15).addScaledVector(Tg, -20 + enToma * 2.2);
        cam.up.copy(up); cam.lookAt(mira.copy(J).addScaledVector(Tg, 5)); fov = 58;
      } else {
        cam.position.copy(J).addScaledVector(up, 60).addScaledVector(lat, lado * 28).addScaledVector(Tg, 46 - enToma * 14);
        cam.up.copy(up); cam.lookAt(J); fov = 55;
      }
      if (Math.abs(cam.fov - fov) > .3) cam.fov = fov;
      // rayas de velocidad
      const arr = rayas.geometry.attributes.position.array, largo = .6 + vel * .03;
      rd.forEach((r, i) => {
        r.d -= vel * dt; if (r.d < -4) { r.d = rnd(120, 160); r.a = rnd(0, Math.PI * 2); r.r = rnd(1.5, R - .4); }
        enPared(u + r.d / L, r.a, r.r, tmp); arr[i * 6] = tmp.x; arr[i * 6 + 1] = tmp.y; arr[i * 6 + 2] = tmp.z;
        tmp.addScaledVector(Tg, largo); arr[i * 6 + 3] = tmp.x; arr[i * 6 + 4] = tmp.y; arr[i * 6 + 5] = tmp.z;
      });
      rayas.geometry.attributes.position.needsUpdate = true; rayas.material.opacity = .2 + au.level * .5 + au.pulse * .3;
      moverChispas(chis, dt, 0);
      // luces de la pista: anillos del color del tema, lámparas del mundo
      lucesM.material.color.copy(colTema).multiplyScalar(.6 + au.pulse * 3 + au.treble * 1.5);
      lampM.material.color.copy(colLamp).multiplyScalar(1.4 + au.bass * 1.8);
      brilloBloom.fuerza = .28 + au.pulse * .35;
      cielo.material.uniforms.t.value = t; cielo.position.copy(cam.position);
      if (hechos[mundo].userData.tick) hechos[mundo].userData.tick(dt, au, t);
      const p = portada();
      if (p !== anuncioCon) { anuncioCon = p; anuncios.forEach((a, i) => { const tx = (p && i % 2 === 0) ? p : a.userData.base; a.material.map = tx; a.material.emissiveMap = tx; a.material.needsUpdate = true; }); }
    }
  };
  function dummyLook(p, fwd, upv) { dummy.position.copy(p); dummy.up.copy(upv); dummy.lookAt(tmp2.copy(p).add(fwd)); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); }
}
const dummy = new THREE.Object3D(), tmp2 = new THREE.Vector3();
