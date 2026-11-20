/* =============================================================================
   Claudengine 2.0 · cinco circuitos nuevos
   - Frutiger Aero: cielo azul brillante, burbujas de vidrio, colinas verdes,
     torres ecológicas de vidrio, árboles redondos y molinos de viento.
   - Frutiger Night: lo mismo de noche, con aurora boreal, burbujas que brillan
     y luciérnagas.
   - Evil Frutiger Aero: la versión siniestra: cielo rojizo, esferas negras con
     brillo rojo, torres de vigilancia y árboles secos.
   - Bajo el agua: arrecife con peces, medusas, tortugas, mantarrayas y una
     ballena; la pista sale a la superficie entre islas con palmeras.
   - La montaña: un pico nevado en el centro, cordilleras, pinos y águilas.
============================================================================= */
import * as THREE from '../vendor/three.module.min.js';
import { util, follaje, rayoLuz } from './texturas.js';
import { mergeGeometries } from '../vendor/jsm/utils/BufferGeometryUtils.js';

export const MUNDOS2 = {
  aero: {
    nombre: 'Frutiger Aero', alambre: '#bfe8ff', suelo: 'aero', baseSuelo: '#62c845',
    arriba: '#1a8af0', horizonte: '#bfeaff', abajo: '#7fc8f0', sol: [.3, .55, -.7], solCol: '#fffbe8', nubeCol: '#ffffff', nubes: .5,
    niebla: '#cdeeff', densidad: .00045, hemiA: '#e8f8ff', hemiB: '#5aa040', luz: 2.6, hemi: 1.15, expo: .92,
    terreno: { base: -160, rugo: 40, borde: 360 }, roca: '#7ab860', cima: '#d8f4c8', lampara: '#7fe0ff',
    climas: ['despejado', 'despejado', 'nublado', 'lluvia']
  },
  aeronoche: {
    nombre: 'Frutiger Night', alambre: '#5ab0ff', suelo: 'aeronoche', baseSuelo: '#0e3a40', noche: true,
    arriba: '#020a24', horizonte: '#123a7a', abajo: '#040c1c', sol: [-.4, .45, -.7], solCol: '#bfe0ff', solTam: 2400, nubeCol: '#1a3060', nubes: .2, estrellas: .9,
    niebla: '#0a1e40', densidad: .0006, hemiA: '#4a8aff', hemiB: '#06202a', luz: .7, hemi: .5, expo: 1.1,
    terreno: { base: -160, rugo: 40, borde: 360 }, roca: '#164a50', cima: '#2a6a7a', lampara: '#5affd8',
    climas: ['despejado', 'despejado', 'niebla']
  },
  evil: {
    nombre: 'Evil Frutiger Aero', alambre: '#8a2a2a', suelo: 'evil', baseSuelo: '#4a4440',
    arriba: '#1a0608', horizonte: '#8a2a1a', abajo: '#2a1010', sol: [.1, .12, -1], solCol: '#ff4a2a', solTam: 600, nubeCol: '#5a2a2a', nubes: .65,
    niebla: '#4a1a18', densidad: .0009, hemiA: '#ff8a6a', hemiB: '#200808', luz: 1.4, hemi: .7, expo: 1.0,
    terreno: { base: -160, rugo: 45, borde: 380 }, roca: '#3a3030', cima: '#6a4a44', lampara: '#ff2a2a',
    climas: ['nublado', 'tormenta', 'niebla', 'lluvia']
  },
  marino: {
    nombre: 'Bajo el agua', alambre: '#7af0ff', suelo: 'marino', baseSuelo: '#d8c08a',
    arriba: '#2a88d8', horizonte: '#bfeaf8', abajo: '#1a5a8a', sol: [.25, .6, -.6], solCol: '#fff6dc', nubeCol: '#ffffff', nubes: .4,
    niebla: '#bfe6f4', densidad: .0004, hemiA: '#dff6ff', hemiB: '#2a6a8a', luz: 2.4, hemi: 1.1, expo: .95,
    terreno: { base: -150, rugo: 35, borde: 260 }, roca: '#b8a070', cima: '#e8d8a8', lampara: '#7affe8',
    agua: { nivel: 14, color: '#0a5a8a', densidad: .0065 },
    climas: ['despejado', 'despejado', 'nublado', 'lluvia']
  },
  montana: {
    nombre: 'La montaña', alambre: '#c8d2dc', suelo: 'montana', baseSuelo: '#4a6a3a',
    arriba: '#3a7ac8', horizonte: '#dcecf8', abajo: '#8aa0b0', sol: [.5, .45, -.5], solCol: '#fff4e0', nubeCol: '#ffffff', nubes: .45,
    niebla: '#d8e8f4', densidad: .00042, hemiA: '#e8f4ff', hemiB: '#3a4a30', luz: 2.6, hemi: 1.0, expo: .92,
    terreno: { base: -170, rugo: 90, borde: 760 }, roca: '#6a6a66', cima: '#ffffff', lampara: '#ffe0a0',
    climas: ['despejado', 'nublado', 'nieve', 'niebla', 'tormenta']
  }
};

/* ---------- texturas pequeñas ---------- */
function degradado(c1, c2, w = 32, h = 256, v = true) {
  const cv = util.lienzo(w, h), x = cv.getContext('2d'), g = v ? x.createLinearGradient(0, 0, 0, h) : x.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, c1); g.addColorStop(1, c2); x.fillStyle = g; x.fillRect(0, 0, w, h); return util.tex(cv, { rep: false });
}
function auroraTex() {
  const cv = util.lienzo(256, 256), x = cv.getContext('2d');
  for (let i = 0; i < 256; i += 2) { const a = Math.sin(i * .07) * .5 + .5; x.fillStyle = `rgba(80,255,190,${.08 + a * .25})`; x.fillRect(i, 0, 2, 256); }
  const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(.3, 'rgba(0,0,0,0)'); g.addColorStop(.75, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)');
  x.globalCompositeOperation = 'destination-out'; x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  x.globalCompositeOperation = 'source-atop'; const h = x.createLinearGradient(0, 0, 0, 256); h.addColorStop(0, '#a05aff'); h.addColorStop(.5, '#3affb0'); h.addColorStop(1, '#2a8aff'); x.fillStyle = h; x.fillRect(0, 0, 256, 256);
  return util.tex(cv, { rep: false });
}
function pantallaTex(texto, c) {
  const cv = util.lienzo(256, 160), x = cv.getContext('2d');
  x.fillStyle = '#05060a'; x.fillRect(0, 0, 256, 160); x.strokeStyle = c; x.lineWidth = 6; x.strokeRect(4, 4, 248, 152);
  x.fillStyle = c; x.beginPath(); x.ellipse(128, 70, 56, 30, 0, 0, 7); x.fill(); x.fillStyle = '#000'; x.beginPath(); x.arc(128, 70, 16, 0, 7); x.fill();
  x.font = '900 18px Arial'; x.textAlign = 'center'; x.fillStyle = c; x.fillText(texto, 128, 140);
  return util.tex(cv, { rep: false });
}

/* =========================== Frutiger (3 variantes) =========================== */
function frutiger(K, v) {
  const { D, rnd } = K, g = new THREE.Group(), noche = v === 'noche', evil = v === 'evil', k = new THREE.Color();
  // burbujas de vidrio que flotan
  const NB = Math.round(220 * D);
  // burbuja estilo Frutiger: casi transparente al centro, borde tornasol y un brillo blanco arriba
  const matB = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false,
    uniforms: { tinte: { value: new THREE.Color(evil ? 0x2a0000 : noche ? 0x2a8aff : 0x9fe0ff) }, borde: { value: evil ? 1.6 : noche ? 1.4 : 1.0 }, oscuro: { value: evil ? 1 : 0 }, emissiveIntensity: { value: 0 } },
    vertexShader: `varying vec3 vN, vV; varying vec2 vUv;
      void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal); vV = normalize(cameraPosition - w.xyz); vUv = uv; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec3 tinte; uniform float borde, oscuro, emissiveIntensity; varying vec3 vN, vV; varying vec2 vUv;
      vec3 arcoiris(float t){ return .5 + .5 * cos(6.2831 * (t + vec3(0., .33, .67))); }
      void main(){
        float f = pow(1. - abs(dot(normalize(vN), vV)), 2.2);
        vec3 c = mix(tinte, arcoiris(f * 1.3 + vUv.y * .4), .55 * (1. - oscuro));
        float spec = pow(max(dot(reflect(-vV, normalize(vN)), normalize(vec3(.3, .9, .2))), 0.), 40.);
        vec3 col = c * f * borde + vec3(1.) * spec * (1. - oscuro * .6) + tinte * emissiveIntensity * .4;
        if (oscuro > .5) col = mix(vec3(.02), vec3(1., .12, .08), f) * (1. + emissiveIntensity) + spec * .5;
        gl_FragColor = vec4(col, clamp(.05 + f * .85 + spec + oscuro * .55, 0., 1.));
      }`
  });
  const burb = [];
  for (let i = 0; i < NB; i++) { const a = rnd(0, 6.28), r = rnd(80, 1400), x = Math.cos(a) * r, z = Math.sin(a) * r; if (!K.lejosDePista(x, z, 26)) continue; burb.push({ x, z, y: K.alturaSuelo(x, z) + rnd(60, 320), s: Math.pow(Math.random(), 2) * 40 + 6, f: rnd(0, 6), v: rnd(.3, .9) }); }
  for (let i = burb.length - 1; i >= 0; i--) { const b = burb[i]; if (!K.libre(b.x, b.y, b.z, b.s * 1.15 + 9)) burb.splice(i, 1); }   // ninguna burbuja cruza el tubo
  const bM = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 24, 14), matB, Math.max(1, burb.length)); bM.count = burb.length; bM.userData.libre = true; bM.frustumCulled = false; g.add(bM);
  // brillo especular de las burbujas (un punto blanco en cada una)
  const brillos = K.puntosLuz(burb.length, 7); g.add(brillos.pts);
  burb.forEach((b, i) => brillos.color(i, evil ? '#ff2a2a' : '#ffffff', evil ? .5 : .35));
  // torres ecológicas: cápsulas blancas con bandas de vidrio y jardín arriba
  const sitios = K.lugares(Math.round(46 * D), 48, 1300, 90);
  const torreMat = new THREE.MeshPhysicalMaterial({ color: evil ? 0x1a1a20 : 0xf4f8fa, metalness: evil ? .6 : .15, roughness: evil ? .3 : .25, clearcoat: .8, envMapIntensity: 1.3 });
  const vidrio = new THREE.MeshPhysicalMaterial({ color: evil ? 0x400808 : noche ? 0x1a6aaa : 0x7fd8ff, metalness: .4, roughness: .05, clearcoat: 1, envMapIntensity: 2, emissive: evil ? 0xaa1010 : noche ? 0x2a8aff : 0x000000, emissiveIntensity: evil ? .5 : noche ? .7 : 0 });
  g.add(K.instancia(new THREE.CapsuleGeometry(1, 1, 6, 18), torreMat, sitios, (d, o) => { d.h = rnd(80, 240); d.w = rnd(14, 26); o.position.set(d.x, d.y + d.h / 2, d.z); o.scale.set(d.w, d.h / 2.2, d.w); }));
  const bandas = []; sitios.forEach(d => { for (let j = 1; j < 5; j++) bandas.push({ ...d, yy: d.y + d.h * j / 5 }); });
  g.add(K.instancia(new THREE.CylinderGeometry(1, 1, 1, 32, 1, true), vidrio, bandas, (d, o) => { o.position.set(d.x, d.yy, d.z); o.scale.set(d.w * 1.04, 8, d.w * 1.04); }));
  const jardin = K.instancia(new THREE.SphereGeometry(1, 20, 12, 0, 6.29, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: evil ? 0x2a2a2a : 0x5ad040, roughness: .8 }), sitios, (d, o) => { o.position.set(d.x, d.y + d.h + d.w * .8, d.z); o.scale.set(d.w * 1.1, d.w * .5, d.w * 1.1); });
  g.add(jardin);
  // ojos de vigilancia (sólo en la versión siniestra)
  if (evil) {
    const ojo = pantallaTex('OBEDECE · CONSUME', '#ff2a2a'), pants = [];
    sitios.slice(0, Math.round(20 * D)).forEach(d => { const m = new THREE.Mesh(new THREE.PlaneGeometry(22, 14), new THREE.MeshBasicMaterial({ map: ojo, toneMapped: false, color: new THREE.Color(1.4, 1.4, 1.4) })); const a = rnd(0, 6.28); m.position.set(d.x + Math.cos(a) * (d.w + .5), d.y + d.h * .6, d.z + Math.sin(a) * (d.w + .5)); m.rotation.y = -a + Math.PI / 2; pants.push(m); g.add(m); });
    g.userData.pantallas = pants;
  }
  // árboles redondos (o secos)
  const arb = K.lugares(Math.round(260 * D), 22, 1500, 18);
  g.add(K.instancia(new THREE.CylinderGeometry(.6, 1, 1, 8), new THREE.MeshStandardMaterial({ color: evil ? 0x2a2420 : 0xeae4d8, roughness: .9 }), arb, (d, o) => { d.h = rnd(14, 34); o.position.set(d.x, d.y + d.h / 2, d.z); o.scale.set(1.4, d.h, 1.4); }));
  if (!evil) {
    const copa = K.instancia(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshPhysicalMaterial({ map: follaje(), roughness: .5, clearcoat: .6 }), arb, (d, o) => { const s = rnd(8, 16); o.position.set(d.x, d.y + d.h + s * .5, d.z); o.scale.setScalar(s); });
    arb.forEach((d, i) => { k.setHSL(noche ? .48 : .28 + rnd(-.04, .04), noche ? .6 : .75, noche ? rnd(.18, .28) : rnd(.42, .55)); copa.setColorAt(i, k); });
    g.add(copa);
  } else {
    const ramas = []; arb.forEach(d => { for (let j = 0; j < 3; j++) ramas.push({ ...d, a: rnd(0, 6.28) }); });
    g.add(K.instancia(new THREE.CylinderGeometry(.2, .5, 1, 5), new THREE.MeshStandardMaterial({ color: 0x2a2420 }), ramas, (d, o) => { o.position.set(d.x + Math.cos(d.a) * 3, d.y + d.h * .8, d.z + Math.sin(d.a) * 3); o.rotation.set(0, -d.a, 0); o.rotateZ(-.9); o.scale.set(1, 10, 1); }));
  }
  // molinos de viento
  const mol = K.lugares(Math.round(14 * D) + 3, 60, 1300, 140).filter(d => K.libre(d.x, d.y + 80, d.z, 90)), aspas = [];   // torre y aspas girando lejos del tubo
  g.add(K.instancia(new THREE.CylinderGeometry(1, 2.2, 1, 12), new THREE.MeshStandardMaterial({ color: evil ? 0x2a2a2e : 0xffffff, roughness: .4 }), mol, (d, o) => { d.h = rnd(110, 170); o.position.set(d.x, d.y + d.h / 2, d.z); o.scale.set(1, d.h, 1); }));
  const aspaGeo = new THREE.BoxGeometry(3, 46, .6).translate(0, 23, 0), matA = new THREE.MeshStandardMaterial({ color: evil ? 0x3a3a40 : 0xffffff, roughness: .35 });
  const aspas3 = mergeGeometries([0, 1, 2].map(j => aspaGeo.clone().rotateZ(j * 2.094)));   // las tres aspas en una malla
  mol.forEach(d => { const c = new THREE.Group(); c.position.set(d.x, d.y + d.h, d.z); c.rotation.y = rnd(0, 6.28); c.add(new THREE.Mesh(aspas3, matA)); c.userData.v = rnd(.5, 1.1); aspas.push(c); g.add(c); });
  const lucesMol = K.puntosLuz(mol.length, 14); mol.forEach((d, i) => { lucesMol.pon(i, d.x, d.y + d.h + 4, d.z); lucesMol.color(i, evil ? '#ff2020' : '#ff5050', 1.4); }); lucesMol.listo(); g.add(lucesMol.pts);
  // nubes esponjosas o aurora
  const nubes = K.nubeHumo(Math.round(40 * D), evil ? 0x5a3030 : noche ? 0x2a3a6a : 0xffffff, evil ? .5 : noche ? .3 : .75);
  nubes.forEach(s => { const a = rnd(0, 6.28), r = rnd(600, 2000); s.position.set(Math.cos(a) * r, rnd(120, 420), Math.sin(a) * r); s.scale.set(rnd(260, 520), rnd(110, 200), 1); g.add(s); });
  let aurora = null;
  if (noche) {
    aurora = new THREE.Group(); const at = auroraTex();
    for (let i = 0; i < 7; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1400, 520, 24, 1), new THREE.MeshBasicMaterial({ map: at, transparent: true, opacity: .7, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false })); const a = i / 7 * 6.28; m.position.set(Math.cos(a) * 1900, 520, Math.sin(a) * 1900); m.lookAt(0, 520, 0); m.userData.f = rnd(0, 6); aurora.add(m); }
    g.add(aurora);
  }
  // luciérnagas / chispas rojas
  const NF = Math.round((evil ? 300 : noche ? 600 : 0) * D);
  const fl = NF ? K.puntosLuz(NF, evil ? 2.4 : 2.8) : null, fd = [];
  if (fl) { for (let i = 0; i < NF; i++) { fd.push({ x: rnd(-260, 260), y: rnd(-60, 80), z: rnd(-260, 260), f: rnd(0, 6) }); fl.color(i, evil ? '#ff3a1a' : i % 3 ? '#d8ff5a' : '#5affd8', 1.3); } g.add(fl.pts); }
  const dm = new THREE.Object3D();
  g.userData.tick = (dt, au, t) => {
    burb.forEach((b, i) => {
      const y = b.y + Math.sin(t * b.v + b.f) * 8, s = b.s * (1 + au.bass * .12 * (i % 3 === 0));
      dm.position.set(b.x, y, b.z); dm.scale.setScalar(s); dm.updateMatrix(); bM.setMatrixAt(i, dm.matrix);
      brillos.pon(i, b.x - s * .35, y + s * .45, b.z + s * .2);
    });
    bM.instanceMatrix.needsUpdate = true; brillos.listo();
    matB.uniforms.emissiveIntensity.value = (evil ? .3 : noche ? .5 : 0) + au.pulse * (evil ? .9 : noche ? 1 : .4);
    vidrio.emissiveIntensity = (evil ? .4 : noche ? .6 : 0) + au.bass * (noche || evil ? .7 : 0);
    aspas.forEach(a => { a.children.forEach(c => { c.rotation.z += dt * a.userData.v * (1 + au.level); }); });
    if (aurora) aurora.children.forEach((m, i) => { m.material.opacity = .45 + Math.sin(t * .4 + m.userData.f) * .2 + au.treble * .4; m.position.y = 520 + Math.sin(t * .2 + i) * 30; });
    if (fl) { const c = K.cam.position; fd.forEach((p, i) => fl.pon(i, c.x + p.x + Math.sin(t * .6 + p.f) * 6, c.y + p.y + Math.cos(t * .8 + p.f) * 4, c.z + p.z)); fl.listo(); }
    if (g.userData.pantallas) g.userData.pantallas.forEach((m, i) => { m.material.color.setScalar(1 + au.pulse * 1.2 + ((t * 2 + i) % 3 < .15 ? -.8 : 0)); });
  };
  return g;
}

/* =========================== Bajo el agua =========================== */
export function marino(K, M) {
  const { D, rnd } = K, g = new THREE.Group(), N = M.agua.nivel, k = new THREE.Color(), dm = new THREE.Object3D();
  // superficie del mar (se ve desde arriba y desde abajo)
  const olas = (() => { const cv = util.lienzo(256, 256), x = cv.getContext('2d'), n = util.fbm(4, 4, 33), im = x.createImageData(256, 256), d = im.data; for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) { const v = n(i / 256, j / 256) * 255, o = (j * 256 + i) * 4; d[o] = d[o + 1] = d[o + 2] = v; d[o + 3] = 255; } x.putImageData(im, 0, 0); const t = util.tex(cv, { color: false }); t.repeat.set(40, 40); return t; })();
  const mar = new THREE.Mesh(new THREE.PlaneGeometry(7000, 7000, 1, 1).rotateX(-Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: 0x1a7ab0, transparent: true, opacity: .72, roughness: .08, metalness: .1, clearcoat: 1, bumpMap: olas, bumpScale: 2, side: THREE.DoubleSide, envMapIntensity: 1.6, depthWrite: false }));
  mar.position.y = N; mar.renderOrder = 2; mar.userData.libre = true; g.add(mar);   // la pista cruza el agua a propósito
  // islas con palmeras
  const islas = K.lugares(Math.round(10 * D) + 3, 70, 1500, 260);
  g.add(K.instancia(new THREE.SphereGeometry(1, 28, 14), new THREE.MeshStandardMaterial({ color: 0xe8d4a0, roughness: 1 }), islas, (d, o) => { d.r = rnd(40, 90); o.position.set(d.x, N - d.r * .25, d.z); o.scale.set(d.r, d.r * .45, d.r); }));
  const palmas = []; islas.forEach(d => { for (let j = 0; j < 4; j++) palmas.push({ x: d.x + rnd(-.4, .4) * d.r, z: d.z + rnd(-.4, .4) * d.r, h: rnd(28, 46), inc: rnd(-.3, .3) }); });
  g.add(K.instancia(new THREE.CylinderGeometry(.8, 1.4, 1, 8), new THREE.MeshStandardMaterial({ color: 0x8a6a40 }), palmas, (d, o) => { o.position.set(d.x, N + d.h / 2 + 4, d.z); o.rotation.z = d.inc; o.scale.set(1, d.h, 1); }));
  const hojas = []; palmas.forEach(d => { for (let j = 0; j < 6; j++) hojas.push({ ...d, a: j / 6 * 6.28 }); });
  g.add(K.instancia(new THREE.ConeGeometry(1.2, 1, 4), new THREE.MeshStandardMaterial({ color: 0x3aa040, roughness: .8, flatShading: true }), hojas, (d, o) => { o.position.set(d.x + Math.sin(d.inc) * -d.h, N + d.h + 4, d.z); o.rotation.set(0, -d.a, 0); o.rotateZ(Math.PI / 2 + .35); o.scale.set(4, 18, 1.2); }));
  // gaviotas sobre el mar
  const NG = Math.round(30 * D), gav = new THREE.InstancedMesh(new THREE.ConeGeometry(.6, 6, 3).rotateZ(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff }), NG), gd = [];
  for (let t = 0; gd.length < NG && t < NG * 30; t++) { const p = { r: rnd(200, 1200), a: rnd(0, 6.28), y: N + rnd(40, 140), v: rnd(.03, .08) }; if (K.orbitaLibre(p.r, p.y, 6)) gd.push(p); }
  gav.count = gd.length; gav.userData.libre = true;
  gav.frustumCulled = false; g.add(gav);
  // arrecife: corales de colores y rocas
  const cor = K.lugares(Math.round(700 * D), 16, 1500, 0), formas = [new THREE.ConeGeometry(1, 2, 7), new THREE.SphereGeometry(1, 12, 8), new THREE.CylinderGeometry(.4, .7, 2, 6), new THREE.TorusKnotGeometry(.7, .22, 40, 6)];
  const matCor = new THREE.MeshStandardMaterial({ roughness: .7, emissive: 0xffffff, emissiveIntensity: 0 });
  formas.forEach((f, j) => {
    const sub = cor.filter((_, i) => i % 4 === j), m = K.instancia(f, matCor, sub, (d, o) => { const s = rnd(3, 11); o.position.set(d.x, d.y + s * .8, d.z); o.rotation.set(rnd(-.3, .3), rnd(0, 6), rnd(-.3, .3)); o.scale.setScalar(s); });
    sub.forEach((d, i) => { k.setHSL([.95, .08, .55, .8, .13][i % 5] + rnd(-.03, .03), .75, rnd(.5, .62)); m.setColorAt(i, k); }); g.add(m);
  });
  // algas altas que se mecen
  const algasD = K.lugares(Math.round(240 * D), 14, 1400, 0), algaTex = degradado('rgba(120,220,90,.95)', 'rgba(20,90,40,1)');
  const algaGeo = new THREE.PlaneGeometry(4, 1, 1, 6).translate(0, .5, 0); { const p = algaGeo.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (1 - p.getY(i) * .6)); }
  const algas = new THREE.InstancedMesh(algaGeo, new THREE.MeshStandardMaterial({ map: algaTex, side: THREE.DoubleSide, transparent: true, alphaTest: .2, roughness: .9 }), algasD.length * 2);
  algasD.forEach(d => { d.h = rnd(30, 90); d.f = rnd(0, 6); d.a = rnd(0, 3.14); });
  for (let i = algasD.length - 1; i >= 0; i--) { const d = algasD[i]; let ok = true; for (let y = 0; y <= d.h && ok; y += 8) ok = K.libre(d.x, d.y + y, d.z, 4); if (!ok) algasD.splice(i, 1); }   // ninguna alga atraviesa el tubo
  algas.count = algasD.length * 2; algas.userData.libre = true; algas.frustumCulled = false; g.add(algas);
  // peces en cardúmenes
  const pez = mergeGeometries([new THREE.ConeGeometry(.7, 3, 6).rotateX(Math.PI / 2).toNonIndexed(), new THREE.ConeGeometry(.8, 1.2, 3).rotateX(-Math.PI / 2).translate(0, 0, 2).toNonIndexed()]);
  const NC = 7, PPC = Math.round(46 * D), pecesM = new THREE.InstancedMesh(pez, new THREE.MeshStandardMaterial({ metalness: .5, roughness: .3, envMapIntensity: 1.5 }), NC * PPC);
  const cardumen = []; for (let c = 0; c < NC; c++) { let r = 0, y = 0; for (let t = 0; t < 60; t++) { r = rnd(120, 900); y = rnd(-150, N - 20); if (K.orbitaLibre(r, y, 26)) break; } cardumen.push({ r, a: rnd(0, 6.28), y, v: rnd(.04, .09) * (c % 2 ? 1 : -1), col: ['#ffb02a', '#3ad8ff', '#ff5a8a', '#f2f2a0', '#5aff9a', '#a07aff', '#ff8a3a'][c] }); }
  const off = []; for (let i = 0; i < NC * PPC; i++) { off.push({ x: rnd(-16, 16), y: rnd(-6, 6), z: rnd(-16, 16), f: rnd(0, 6) }); k.set(cardumen[Math.floor(i / PPC)].col).multiplyScalar(rnd(.8, 1.1)); pecesM.setColorAt(i, k); }
  pecesM.frustumCulled = false; pecesM.userData.libre = true; g.add(pecesM);
  // medusas
  const NJ = Math.round(36 * D), medusas = [], matJ = new THREE.MeshPhysicalMaterial({ color: 0xff9ad8, transparent: true, opacity: .45, roughness: .1, emissive: 0xff5ab8, emissiveIntensity: .6, side: THREE.DoubleSide, depthWrite: false });
  const geoMedusa = mergeGeometries([new THREE.SphereGeometry(3, 18, 10, 0, 6.29, 0, Math.PI / 2), ...[0, 1, 2, 3, 4, 5].map(t => new THREE.CylinderGeometry(.08, .02, 10, 4).translate(Math.cos(t) * 1.8, -5, Math.sin(t) * 1.8))]);
  for (let i = 0; i < NJ; i++) {
    // campana y tentáculos en una sola malla (una llamada de dibujo por medusa en vez de siete)
    const j = new THREE.Group(); j.add(new THREE.Mesh(geoMedusa, matJ));
    for (let t = 0; t < 40; t++) { const a = rnd(0, 6.28), r = rnd(60, 900); j.position.set(Math.cos(a) * r, rnd(-110, N - 25), Math.sin(a) * r); if (K.libre(j.position.x, j.position.y, j.position.z, 16)) break; } j.userData = { f: rnd(0, 6), y0: j.position.y }; j.userData.libre = true; medusas.push(j); g.add(j);
  }
  // tortugas y mantarrayas
  const animales = [];
  const tortuga = () => { const t = new THREE.Group(), cap = new THREE.Mesh(new THREE.SphereGeometry(4, 16, 10), new THREE.MeshStandardMaterial({ color: 0x6a7a3a, roughness: .7 })); cap.scale.set(1, .4, 1.3); t.add(cap); const cab = new THREE.Mesh(new THREE.SphereGeometry(1.3, 10, 8), new THREE.MeshStandardMaterial({ color: 0x9aa070 })); cab.position.z = -5.6; t.add(cab); for (const [x, z] of [[-4, -2], [4, -2], [-3, 3], [3, 3]]) { const f = new THREE.Mesh(new THREE.BoxGeometry(4, .4, 1.6), cab.material); f.position.set(x, 0, z); t.add(f); t.userData.aletas = (t.userData.aletas || []).concat(f); } return t; };
  const manta = () => { const s = new THREE.Shape(); s.moveTo(0, -6); s.lineTo(9, 1); s.lineTo(0, 4); s.lineTo(-9, 1); s.closePath(); const m = new THREE.Mesh(new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x2a3a4a, side: THREE.DoubleSide, roughness: .6 })); const c = new THREE.Mesh(new THREE.CylinderGeometry(.15, .02, 10, 4).rotateX(Math.PI / 2).translate(0, 0, 9), m.material); const gr = new THREE.Group(); gr.add(m, c); return gr; };
  for (let i = 0; i < Math.round(8 * D) + 2; i++) { const t = i % 2 ? tortuga() : manta(); for (let k = 0; k < 40; k++) { t.userData.r = rnd(150, 800); t.userData.y = rnd(-140, -20); if (K.orbitaLibre(t.userData.r, t.userData.y, 14)) break; } t.userData.a = rnd(0, 6.28); t.userData.v = rnd(.03, .06); t.userData.manta = !(i % 2); t.userData.libre = true; animales.push(t); g.add(t); }
  // una ballena que pasa despacio
  const ballena = new THREE.Group(); { const m = new THREE.MeshStandardMaterial({ color: 0x3a4a5a, roughness: .6 }), b = new THREE.Mesh(new THREE.CapsuleGeometry(14, 60, 8, 20).rotateX(Math.PI / 2), m); b.scale.set(1, .8, 1); ballena.add(b); const cola = new THREE.Mesh(new THREE.BoxGeometry(46, 2, 12), m); cola.position.z = 48; ballena.add(cola); ballena.userData.cola = cola; const vientre = new THREE.Mesh(new THREE.CapsuleGeometry(11, 50, 6, 16).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xd8dce0 })); vientre.position.y = -5; vientre.scale.set(1, .6, 1); ballena.add(vientre); }
  ballena.userData.y = [-90, -110, -130, -150, -170, -200].find(y => K.orbitaLibre(700, y, 34, 600 / 700)) ?? -220;   // su recorrido nunca cruza el tubo
  ballena.userData.libre = true; g.add(ballena);
  // rayos de luz desde la superficie y burbujas
  const ray = rayoLuz(), rayos = [];
  for (let i = 0; i < Math.round(30 * D); i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: ray, color: 0xbff6ff, transparent: true, opacity: .25, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); const a = rnd(0, 6.28), r = rnd(40, 900); m.position.set(Math.cos(a) * r, N - 110, Math.sin(a) * r); m.scale.set(rnd(20, 50), 240, 1); m.rotation.set(0, rnd(0, 6), .2); m.userData.b = rnd(.15, .35); rayos.push(m); g.add(m); }
  const NBu = Math.round(400 * D), bu = K.puntosLuz(NBu, 1.8), bd = []; for (let i = 0; i < NBu; i++) { bd.push({ x: rnd(-200, 200), y: rnd(-120, 0), z: rnd(-200, 200), v: rnd(6, 16) }); bu.color(i, '#e8ffff', .9); } g.add(bu.pts);
  g.userData.tick = (dt, au, t) => {
    olas.offset.set(t * .004, t * .003);
    gd.forEach((p, i) => { p.a += p.v * dt; dm.position.set(Math.cos(p.a) * p.r, p.y + Math.sin(t * 2 + i) * 2, Math.sin(p.a) * p.r); dm.rotation.set(0, -p.a, Math.sin(t * 6 + i) * .4); dm.scale.setScalar(1); dm.updateMatrix(); gav.setMatrixAt(i, dm.matrix); }); gav.instanceMatrix.needsUpdate = true;
    let n = 0; algasD.forEach(d => { for (let s = 0; s < 2; s++) { dm.position.set(d.x, d.y, d.z); dm.rotation.set(Math.sin(t * .8 + d.f) * .18, d.a + s * 1.57, Math.cos(t * .7 + d.f) * .15); dm.scale.set(1, d.h, 1); dm.updateMatrix(); algas.setMatrixAt(n++, dm.matrix); } }); algas.instanceMatrix.needsUpdate = true;
    cardumen.forEach(c => { c.a += c.v * dt * (1 + au.level * .8); });
    for (let i = 0; i < NC * PPC; i++) {
      const c = cardumen[Math.floor(i / PPC)], o = off[i], cx = Math.cos(c.a) * c.r, cz = Math.sin(c.a) * c.r;
      dm.position.set(cx + o.x + Math.sin(t * 1.3 + o.f) * 2, c.y + o.y + Math.sin(t * 2 + o.f), cz + o.z); dm.rotation.set(0, -c.a + (c.v > 0 ? Math.PI : 0), Math.sin(t * 8 + o.f) * .25); dm.scale.setScalar(1 + au.bass * .3); dm.updateMatrix(); pecesM.setMatrixAt(i, dm.matrix);
    }
    pecesM.instanceMatrix.needsUpdate = true;
    medusas.forEach(j => { const p = Math.sin(t * 1.6 + j.userData.f); j.scale.set(1 + p * .12, 1 - p * .15, 1 + p * .12); j.position.y = j.userData.y0 + Math.sin(t * .3 + j.userData.f) * 10; });
    matJ.emissiveIntensity = .4 + au.pulse * 1.2;
    animales.forEach((a, i) => { const u = a.userData; u.a += u.v * dt; a.position.set(Math.cos(u.a) * u.r, u.y + Math.sin(t * .5 + i) * 4, Math.sin(u.a) * u.r); a.rotation.y = -u.a + Math.PI; if (u.manta) a.children[0].rotation.z = Math.sin(t * 2 + i) * .3; else u.aletas.forEach((f, k2) => { f.rotation.y = Math.sin(t * 2 + k2) * .5; }); });
    const ba = t * .018; ballena.position.set(Math.cos(ba) * 700, ballena.userData.y, Math.sin(ba) * 600); ballena.rotation.y = -ba + Math.PI; ballena.userData.cola.rotation.x = Math.sin(t * .9) * .25;
    rayos.forEach((m, i) => { m.material.opacity = m.userData.b * (.6 + au.treble + Math.sin(t * .4 + i) * .2); });
    const c = K.cam.position; bd.forEach((b, i) => { b.y += b.v * dt; if (b.y > 10) b.y = -120; bu.pon(i, c.x + b.x, Math.min(N - 1, c.y + b.y), c.z + b.z); }); bu.listo();
    matCor.emissiveIntensity = au.pulse * .25;
  };
  return g;
}

/* =========================== La montaña =========================== */
function montana(K, M) {
  const { D, rnd } = K, g = new THREE.Group(), k = new THREE.Color(), dm = new THREE.Object3D();
  // pico central con nieve (perfil torneado con ruido)
  const perfil = []; for (let i = 0; i <= 40; i++) { const t = i / 40; perfil.push(new THREE.Vector2((1 - Math.pow(t, .8)) * 175 + 2, t * 640)); }
  const pico = new THREE.LatheGeometry(perfil, 96); { const p = pico.attributes.position, col = new Float32Array(p.count * 3), v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = K.r2(Math.atan2(v.z, v.x) * 4 + 9, v.y * .03) - .5, n2 = K.r2(Math.atan2(v.z, v.x) * 14, v.y * .1) - .5, r = Math.hypot(v.x, v.z), f = 1 + n * .35 + n2 * .12; p.setXYZ(i, v.x * f, v.y + n * 30, v.z * f); const al = v.y / 640, nieve = al > .55 + n * .2; k.set(nieve ? '#ffffff' : al > .3 ? '#7a7a76' : '#4a5a3a'); if (!nieve) k.multiplyScalar(.85 + n2 * .4); col.set([k.r, k.g, k.b], i * 3); } pico.setAttribute('color', new THREE.BufferAttribute(col, 3)); pico.computeVertexNormals(); }
  const picoM = new THREE.Mesh(pico, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, flatShading: true })); picoM.position.y = K.alturaSuelo(0, 0) - 30; picoM.castShadow = true; g.add(picoM);
  // cordillera lejana
  const cord = []; for (let i = 0; i < Math.round(60 * D) + 20; i++) { const a = i / (60 * D + 20) * 6.28 + rnd(-.05, .05), r = rnd(1700, 2300); cord.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, h: rnd(380, 900), w: rnd(240, 420) }); }
  const cono = new THREE.ConeGeometry(1, 1, 9, 4); { const p = cono.attributes.position, col = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const y = p.getY(i) + .5; const n = (K.r2(p.getX(i) * 7 + 3, p.getZ(i) * 7) - .5) * .25; p.setX(i, p.getX(i) * (1 + n)); p.setZ(i, p.getZ(i) * (1 + n)); k.set(y > .62 ? '#ffffff' : y > .3 ? '#6a6c70' : '#3a4a34'); col.set([k.r, k.g, k.b], i * 3); } cono.setAttribute('color', new THREE.BufferAttribute(col, 3)); cono.computeVertexNormals(); }
  g.add(K.instancia(cono, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }), cord, (d, o) => { o.position.set(d.x, K.alturaSuelo(d.x, d.z) + d.h / 2 - 40, d.z); o.rotation.y = rnd(0, 6); o.scale.set(d.w, d.h, d.w * rnd(.7, 1.2)); }));
  // pinos: tronco y tres pisos de ramas
  const pinos = K.lugares(Math.round(900 * D), 18, 1600, 0).filter(d => Math.hypot(d.x, d.z) > 200);
  g.add(K.instancia(new THREE.CylinderGeometry(.5, .8, 1, 6), new THREE.MeshStandardMaterial({ color: 0x4a3420 }), pinos, (d, o) => { d.h = rnd(18, 40); o.position.set(d.x, d.y + d.h * .25, d.z); o.scale.set(1.4, d.h * .5, 1.4); }));
  const pisos = []; pinos.forEach(d => { for (let j = 0; j < 3; j++) pisos.push({ ...d, j }); });
  const pm = K.instancia(new THREE.ConeGeometry(1, 1, 8), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .9, flatShading: true }), pisos, (d, o) => { const s = (1 - d.j * .25) * d.h * .32; o.position.set(d.x, d.y + d.h * (.35 + d.j * .22), d.z); o.scale.set(s, d.h * .4, s); });
  pisos.forEach((d, i) => { k.setHSL(.33 + rnd(-.03, .03), .45, rnd(.16, .26)); pm.setColorAt(i, k); }); pm.castShadow = true; g.add(K.partir(pm));
  // cabañas con ventanas encendidas
  const cab = K.lugares(Math.round(16 * D) + 4, 40, 1200, 100);
  g.add(K.instancia(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x7a5030, roughness: .9 }), cab, (d, o) => { o.position.set(d.x, d.y + 6, d.z); o.rotation.y = rnd(0, 3); o.scale.set(18, 12, 14); }));
  const tech = new THREE.CylinderGeometry(.01, 1, 1, 4); tech.rotateY(Math.PI / 4);
  g.add(K.instancia(tech, new THREE.MeshStandardMaterial({ color: 0xf0f4f8 }), cab, (d, o) => { o.position.set(d.x, d.y + 17, d.z); o.scale.set(15, 10, 13); }));
  const ven = K.puntosLuz(cab.length, 8); cab.forEach((d, i) => { ven.pon(i, d.x, d.y + 7, d.z); ven.color(i, '#ffc860', 1.3); }); ven.listo(); g.add(ven.pts);
  // nubes que rodean la montaña
  const nubes = K.nubeHumo(Math.round(50 * D), 0xffffff, .7);
  nubes.forEach((s, i) => { const a = i / nubes.length * 6.28, r = rnd(220, 700); s.position.set(Math.cos(a) * r, rnd(170, 380), Math.sin(a) * r); s.scale.set(rnd(200, 380), rnd(70, 130), 1); s.userData = { a, r, y: s.position.y }; g.add(s); });
  // águilas planeando
  const aguilas = [];
  for (let i = 0; i < 5; i++) { const a = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: 0x3a2a1a }); const ala = new THREE.Mesh(new THREE.BoxGeometry(14, .3, 3), m); a.add(ala, new THREE.Mesh(new THREE.ConeGeometry(.9, 5, 6).rotateX(Math.PI / 2), m)); a.userData = { r: rnd(250, 600), a: rnd(0, 6.28), y: rnd(250, 480), v: rnd(.05, .1), ala }; a.userData.libre = true; aguilas.push(a); g.add(a); }
  g.userData.tick = (dt, au, t) => {
    nubes.forEach((s, i) => { const u = s.userData; u.a += dt * .01; s.position.set(Math.cos(u.a) * u.r, u.y + Math.sin(t * .2 + i) * 6, Math.sin(u.a) * u.r); });
    aguilas.forEach((a, i) => { const u = a.userData; u.a += u.v * dt; a.position.set(Math.cos(u.a) * u.r, u.y + Math.sin(t * .4 + i) * 12, Math.sin(u.a) * u.r); a.rotation.set(0, -u.a, -.35); u.ala.rotation.z = Math.sin(t * 3 + i) * .15 * (1 + au.bass); });
  };
  return g;
}

export const CONSTRUIR2 = {
  aero: K => frutiger(K, 'dia'),
  aeronoche: K => frutiger(K, 'noche'),
  evil: K => frutiger(K, 'evil'),
  marino: K => marino(K, MUNDOS2.marino),
  montana: K => montana(K, MUNDOS2.montana)
};
