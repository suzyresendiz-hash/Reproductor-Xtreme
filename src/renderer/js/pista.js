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
import { crearNave, animarNave, DISENOS } from './naves.js';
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
  const NF = Math.floor(L / 32), q = new THREE.Quaternion(), eje = new THREE.Vector3(0, 0, 1), uno = new THREE.Vector3(1, 1, 1), m4 = new THREE.Matrix4();
  const dm = new THREE.Object3D();
  const marcosM = new THREE.InstancedMesh(new THREE.TorusGeometry(R + 1.1, .55, 6, 40), matMetal, NF);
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
  scene.add(marcosM, lucesM, lampM);

  /* luces reales: unas pocas que saltan a las lámparas más cercanas, y la del motor */
  const pool = [];
  for (let i = 0; i < Q.luces; i++) { const l = new THREE.PointLight(0xffffff, 0, 26, 2); scene.add(l); pool.push(l); }
  const luzMotor = new THREE.PointLight(0xff8a40, 0, 14, 2); scene.add(luzMotor);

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

  /* ---------- Kit para construir mundos ---------- */
  const humoTex = bocanada();
  const K = {
    D, rnd, sm, r2, cam, matMetal, brillo: ctx.brillo, sprite, alturaSuelo, lejosDePista,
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

  /* ---------- Las naves ---------- */
  const TOTAL = Q.naves;
  const navesK = { sprite, brillo: ctx.brillo };
  const miNave = (ctx.pref && DISENOS.includes(ctx.pref().nave)) ? ctx.pref().nave : 'flecha';
  const jugador = crearNave(miNave, 0, 7, navesK); scene.add(jugador);
  const otros = DISENOS.filter(d => d !== miNave);
  const rivales = [];
  for (let i = 0; i < TOTAL - 1; i++) {
    const n = crearNave(otros[i % otros.length], i + 1, [3, 12, 21, 5, 44, 9, 18, 31][i], navesK);
    n.traverse(o => { if (o.isMesh) o.receiveShadow = true; });
    scene.add(n); rivales.push({ nave: n, gap0: 0, cruce: 0, ang0: 0, empuje: 0, choque: 0 });
  }
  jugador.traverse(o => { if (o.isMesh) o.receiveShadow = true; });

  /* ---------- La carrera: cada canción es una carrera ---------- */
  const carrera = { pos: TOTAL, total: TOTAL, inicio: TOTAL };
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
    carrera.inicio = inicio; carrera.pos = inicio;
  }
  nuevaCarrera('inicio');
  const brecha = (rv, f) => rv.cruce ? Math.max(-400, rv.gap0 * (1 - f / rv.cruce)) : rv.gap0;

  /* chispas, clima */
  const chispas = crearChispas(Q.naves * 90); scene.add(chispas.obj);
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
  function ponerMundo(nombre, climaPref) {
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
    moldearTerreno(M, cl === 'nieve');
    const t = tuboTex(nombre, M.alambre), rep = L / 16;
    for (const k of ['map', 'normalMap', 'ormMap']) t[k].repeat.set(rep, 1);
    tubeMat.map = t.map; tubeMat.normalMap = t.normalMap; tubeMat.roughnessMap = t.ormMap; tubeMat.metalnessMap = t.ormMap;
    tubeMat.roughness = mojado ? .5 : 1; tubeMat.color.setScalar(mojado ? .78 : 1); tubeMat.envMapIntensity = mojado ? 1.25 : .75; tubeMat.needsUpdate = true;
    tubeSombra.map = t.map; tubeSombra.needsUpdate = true;
    terrMat.roughness = mojado ? .45 : .95;
    colLamp.set(M.lampara);
    pool.forEach(l => l.color.set(M.lampara));
    clima.poner(cl);
    // reflejos: el cielo de este mundo y clima como mapa de entorno
    const sk = new THREE.Scene(), cc = cielo.clone(); cc.material = cielo.material; cc.position.set(0, 0, 0); sk.add(cc);
    if (envRT) envRT.dispose();
    envRT = pmrem.fromScene(sk, 0, .1, 3000); scene.environment = envRT.texture;
    if (!hechos[nombre]) { hechos[nombre] = CONSTRUIR[nombre](K); scene.add(hechos[nombre]); }
    for (const k in hechos) hechos[k].visible = k === nombre;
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
  let toma = 0, enToma = 0, lado = 1;
  let u = 0, vel = 70, angulo = 0, sacudida = 0, destello = 0, fUlt = 0;
  const pos = new THREE.Vector3(), up = new THREE.Vector3(), mira = new THREE.Vector3(), lat = new THREE.Vector3(), J = new THREE.Vector3();
  function colocar(obj, uu, ang, alto) {
    enPared(uu, ang, R - alto, pos); obj.position.copy(pos);
    up.set(0, 0, 0).addScaledVector(Nn, -Math.cos(ang)).addScaledVector(Bn, -Math.sin(ang));
    obj.up.copy(up); obj.lookAt(tmp.copy(pos).sub(Tg));
  }
  const brilloBloom = { fuerza: .3, radio: .4, umbral: .92 };
  const lente = { vel: 0, gotas: 0, destello: 0, aberr: .0015, vineta: .35 };

  return {
    scene, cam, tono: true, bloom: brilloBloom, lente, carrera,
    get expo() { return M.expo; }, get mundo() { return M.nombre; }, get clima() { return climaAct; },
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
      angulo = Math.sin(t * .45) * .55 + Math.sin(t * 1.3) * au.mid * .4;
      colocar(jugador, u, angulo, .8);
      jugador.rotateZ(Math.sin(t * 1.3) * -.25);
      const empuje = Math.min(1.4, au.bass * .9 + au.pulse * .7);
      animarNave(jugador, dt, empuje, t);
      J.copy(jugador.position); marco(u);
      const upJ = new THREE.Vector3().addScaledVector(Nn, -Math.cos(angulo)).addScaledVector(Bn, -Math.sin(angulo));
      luzMotor.position.copy(J).addScaledVector(Tg, 4.5).addScaledVector(upJ, .3); luzMotor.intensity = 1.5 + empuje * 5;

      /* rivales y posición */
      let pos1 = 1;
      rivales.forEach((rv, i) => {
        const base = brecha(rv, f); if (base > 0) pos1++;
        const g = base + Math.sin(t * (.3 + i * .05) + rv.fase) * 2.5 * sm(2, 10, Math.abs(base));
        rv.nave.visible = g > -140 && g < 420;
        if (!rv.nave.visible) return;
        let a = rv.ang0 + Math.sin(t * (.5 + i * .13) + rv.fase) * .45;
        if (Math.abs(g) < 7) a += (angulo + (rv.ang0 >= 0 ? .55 : -.55) - a) * sm(7, 2, Math.abs(g));   // duelo lado a lado
        a += rv.choque; rv.choque *= .92;
        colocar(rv.nave, u + g / L, a, .8);
        animarNave(rv.nave, dt, .4 + au.bass * .6, t + i);
        // ¿se tocan? chispas
        const dAng = Math.abs(a - angulo) * R;
        if (Math.abs(g) < 3.2 && dAng < 2.1 && (au.beat || Math.random() < dt * 2)) {
          tmp2.copy(J).lerp(rv.nave.position, .5);
          chispas.emitir(tmp2, Tg.clone().multiplyScalar(-1), upJ.clone().negate(), 40, 22);
          rv.choque += (a >= angulo ? .25 : -.25); sacudida = Math.max(sacudida, .5); destello = Math.max(destello, .25);
        }
      });
      carrera.pos = pos1;
      // roce con la pared en los golpes fuertes
      if (au.beat && Math.abs(angulo) > .7) {
        const lado2 = Math.sign(angulo); enPared(u, angulo + lado2 * .18, R - .3, tmp2); marco(u);
        chispas.emitir(tmp2, Tg.clone().multiplyScalar(-1), upJ.clone().negate(), 30, 18);
      }
      if (au.beat) { sacudida = Math.max(sacudida, .3); enPared(u, angulo, R - .2, tmp2); marco(u); chispas.emitir(tmp2.addScaledVector(Tg, 2.4), Tg.clone().multiplyScalar(-1), upJ.clone().negate(), 12, 10); }
      sacudida *= .9; destello *= .85;
      chispas.update(dt);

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
        fov = 70 + (vel - 75) * .1;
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
      if (Math.abs(cam.fov - fov) > .3) cam.fov = fov;

      /* sombras: el área de sombra sigue a la nave */
      if (Q.sombras) { sol.target.position.copy(J); sol.position.copy(J).addScaledVector(cielo.material.uniforms.solDir.value, 400); }

      /* luces reales en las lámparas más cercanas */
      if (pool.length) {
        const n = lampPos.length, k0 = Math.round(u * n) - 1;
        pool.forEach((l, i) => { l.position.copy(lampPos[(k0 + i + n) % n]); l.intensity = (M.noche ? 32 : 22) * (1 + au.bass * .6 + au.pulse * .4); });
      }

      /* clima */
      const rel = clima.update(dt, t, cam.position, au.beat);
      cielo.material.uniforms.relampago.value = rel;
      hemi.intensity = M.hemi * (climaAct === 'tormenta' ? .4 : 1) + rel * 3;

      /* luces de la pista y post-proceso */
      lucesM.material.color.copy(colTema).multiplyScalar(.6 + au.pulse * 3 + au.treble * 1.5);
      lampM.material.color.copy(colLamp).multiplyScalar(1.4 + au.bass * 1.8);
      brilloBloom.fuerza = (M.noche ? .38 : .28) + au.pulse * .3; brilloBloom.umbral = M.noche ? .86 : .92;
      lente.vel = modo === 'dentro' ? Math.max(0, (vel - 120) / 90) : 0;
      lente.gotas = mojado ? (climaAct === 'tormenta' ? 1 : .7) : 0;
      lente.destello = rel * .5 + destello;
      lente.aberr = .0015 + empuje * .003;
      cielo.material.uniforms.t.value = t; cielo.position.copy(cam.position);
      if (hechos[mundo].userData.tick) hechos[mundo].userData.tick(dt, au, t, climaAct);
      const p = portada();
      if (p !== anuncioCon) { anuncioCon = p; anuncios.forEach((a, i) => { const tx = (p && i % 2 === 0) ? p : a.userData.base; a.material.map = tx; a.material.emissiveMap = tx; a.material.needsUpdate = true; }); }
    }
  };
}
