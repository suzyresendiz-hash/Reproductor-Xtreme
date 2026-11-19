/* =============================================================================
   Escenas 3D que bailan con la música: ciudad neón, autopista nocturna,
   cielo con aviones, túnel, galaxia y ecualizador 3D.
   Todo está hecho con figuras simples (cajas, cilindros, partículas).
   Se dibuja en un lienzo propio y visualizador (vis.js) lo copia a las pantallas.
============================================================================= */
import * as THREE from '../vendor/three.module.min.js';
import { EffectComposer } from '../vendor/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from '../vendor/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../vendor/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '../vendor/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from '../vendor/jsm/postprocessing/ShaderPass.js';
import { crearPista } from './pista.js';
import { LenteShader } from './efectos.js';
import { MUNDOS } from './mundos.js';
import { CLIMAS } from './clima.js';

/* Calidad gráfica: cuánto se dibuja y con qué detalle */
const CALIDAD = {
  baja:  { escala: .6, max: 960,  bloom: false, msaa: 0, densidad: .5,  seg: 1000, radial: 24, terreno: 110, sombras: 0,    luces: 0, lluvia: 1500, naves: 8, lente: false, tex: 512 },
  media: { escala: .8, max: 1280, bloom: true,  msaa: 4, densidad: .85, seg: 1300, radial: 36, terreno: 160, sombras: 1024, luces: 4, lluvia: 3500, naves: 12, lente: true, tex: 1024 },
  alta:  { escala: 1,  max: 1920, bloom: true,  msaa: 4, densidad: 1.15, seg: 2400, radial: 48, terreno: 320, sombras: 2048, luces: 8, lluvia: 7000, naves: 12, lente: true, tex: 2048 }
};
let pista = { mundo: 'auto', clima: 'auto', nave: 'flecha' }, pasoLente = null;
let calidad = 'media', escalaDin = 1, composer = null, pasoRender = null, pasoBloom = null, ultimoT = 0, mediaMs = 16, cuadros = 0, objetivoMs = 16.7, modoMax = false, minPaso = 99, resDin = true;

const NOMBRES = {
  ciudad: 'Ciudad neón', autopista: 'Autopista nocturna', cielo: 'Cielo con aviones',
  tunel: 'Túnel de luz', galaxia: 'Galaxia', barras3d: 'Ecualizador 3D', tubo: 'Pista de tubos'
};
const ORDEN = Object.keys(NOMBRES);

let renderer = null, actual = null, nombreActual = '', reloj = new THREE.Clock(), colores = ['#3f3', '#ff3', '#fff'];
let portadaUrl = null, portadaTex = null, portadaSq = null, letraAct = null, letraVer = 0;

/* ---------------- Ayudas ---------------- */
const rnd = (a, b) => a + Math.random() * (b - a);
const col = c => new THREE.Color(c);
function texturaBrillo() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.25, 'rgba(255,255,255,.75)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function texturaVentanas() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128;
  const x = c.getContext('2d'); x.fillStyle = '#05060a'; x.fillRect(0, 0, 64, 128);
  for (let y = 4; y < 124; y += 8) for (let i = 4; i < 60; i += 8) {
    if (Math.random() < .55) { x.fillStyle = Math.random() < .8 ? '#ffd98a' : '#9fe0ff'; x.globalAlpha = rnd(.5, 1); x.fillRect(i, y, 4, 5); }
  }
  x.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}
function texturaSol(c1, c2) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, c2); g.addColorStop(1, c1);
  x.fillStyle = g; x.beginPath(); x.arc(128, 128, 126, 0, Math.PI * 2); x.fill();
  x.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 9; i++) { const y = 140 + i * 13; x.fillRect(0, y, 256, 2 + i * .9); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function texturaCircular(img) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d'); x.beginPath(); x.arc(128, 128, 126, 0, Math.PI * 2); x.clip();
  x.drawImage(img, 0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const brillo = texturaBrillo();
function sprite(color, escala) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: brillo, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  s.scale.setScalar(escala); return s;
}
function cielo(scene, arriba, abajo) {
  const g = new THREE.SphereGeometry(400, 24, 12), c = [], a = col(arriba), b = col(abajo), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const t = THREE.MathUtils.clamp((p.getY(i) + 40) / 300, 0, 1); const k = b.clone().lerp(a, t); c.push(k.r, k.g, k.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, depthWrite: false }));
  scene.add(m); return m;
}
function auto(colorCuerpo) {
  const g = new THREE.Group();
  const cuerpo = new THREE.Mesh(new THREE.BoxGeometry(1.8, .55, 3.8), new THREE.MeshStandardMaterial({ color: colorCuerpo, metalness: .6, roughness: .35 }));
  cuerpo.position.y = .45; g.add(cuerpo);
  const cabina = new THREE.Mesh(new THREE.BoxGeometry(1.4, .45, 1.8), new THREE.MeshStandardMaterial({ color: 0x0a1424, metalness: .9, roughness: .1 }));
  cabina.position.set(0, .9, -.2); g.add(cabina);
  for (const x of [-.7, .7]) for (const z of [-1.2, 1.2]) {
    const r = new THREE.Mesh(new THREE.CylinderGeometry(.33, .33, .3, 12), new THREE.MeshStandardMaterial({ color: 0x111111 }));
    r.rotation.z = Math.PI / 2; r.position.set(x, .33, z); g.add(r);
  }
  for (const x of [-.6, .6]) { const f = sprite(0xfff4d0, 1.4); f.position.set(x, .5, -1.95); g.add(f); const t = sprite(0xff2a2a, .9); t.position.set(x, .55, 1.95); g.add(t); }
  return g;
}
function avion(color) {
  const g = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color: 0xf2f4f8, metalness: .3, roughness: .4 });
  const fus = new THREE.Mesh(new THREE.CylinderGeometry(.55, .4, 8, 14), mat); fus.rotation.x = Math.PI / 2; g.add(fus);
  const nariz = new THREE.Mesh(new THREE.SphereGeometry(.55, 14, 10), mat); nariz.position.z = -4; nariz.scale.z = 1.4; g.add(nariz);
  const ala = new THREE.Mesh(new THREE.BoxGeometry(10, .14, 1.6), mat); ala.position.z = -.2; g.add(ala);
  const cola = new THREE.Mesh(new THREE.BoxGeometry(3.4, .1, .9), mat); cola.position.z = 3.6; g.add(cola);
  const aleta = new THREE.Mesh(new THREE.BoxGeometry(.12, 1.6, 1.1), new THREE.MeshStandardMaterial({ color })); aleta.position.set(0, .8, 3.6); g.add(aleta);
  for (const x of [-2.4, 2.4]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(.32, .32, 1.3, 10), new THREE.MeshStandardMaterial({ color: 0x9aa4b4 })); m.rotation.x = Math.PI / 2; m.position.set(x, -.35, -.6); g.add(m); }
  const luzR = sprite(0xff3030, 1.2); luzR.position.set(-5, 0, -.2); g.add(luzR);
  const luzV = sprite(0x30ff60, 1.2); luzV.position.set(5, 0, -.2); g.add(luzV);
  g.userData.luces = [luzR, luzV];
  return g;
}
function chispas(n) {
  const geo = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), colA = new Float32Array(n * 3);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(colA, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 1.2, map: brillo, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  pts.userData.vel = new Float32Array(n * 3); pts.userData.vida = new Float32Array(n); pts.userData.n = n;
  return pts;
}
function estallido(p, centro, color, cuantos, fuerza) {
  const ud = p.userData, pos = p.geometry.attributes.position.array, c = p.geometry.attributes.color.array, k = col(color);
  let hechos = 0;
  for (let i = 0; i < ud.n && hechos < cuantos; i++) {
    if (ud.vida[i] > 0) continue;
    const t = rnd(0, Math.PI * 2), f = rnd(-1, 1), s = Math.sqrt(1 - f * f), v = fuerza * rnd(.6, 1);
    pos[i * 3] = centro.x; pos[i * 3 + 1] = centro.y; pos[i * 3 + 2] = centro.z;
    ud.vel[i * 3] = Math.cos(t) * s * v; ud.vel[i * 3 + 1] = f * v; ud.vel[i * 3 + 2] = Math.sin(t) * s * v;
    ud.vida[i] = rnd(1, 1.8); c[i * 3] = k.r; c[i * 3 + 1] = k.g; c[i * 3 + 2] = k.b; hechos++;
  }
}
function moverChispas(p, dt, gravedad) {
  const ud = p.userData, pos = p.geometry.attributes.position.array, c = p.geometry.attributes.color.array;
  for (let i = 0; i < ud.n; i++) {
    if (ud.vida[i] <= 0) continue;
    ud.vida[i] -= dt;
    ud.vel[i * 3 + 1] -= gravedad * dt;
    pos[i * 3] += ud.vel[i * 3] * dt; pos[i * 3 + 1] += ud.vel[i * 3 + 1] * dt; pos[i * 3 + 2] += ud.vel[i * 3 + 2] * dt;
    if (ud.vida[i] <= 0) { pos[i * 3 + 1] = -9999; } else { const f = .985; c[i * 3] *= f; c[i * 3 + 1] *= f; c[i * 3 + 2] *= f; }
  }
  p.geometry.attributes.position.needsUpdate = true; p.geometry.attributes.color.needsUpdate = true;
}
const dummy = new THREE.Object3D();
let setTrackUlt = null;

/* ======================= Escenas ======================= */
const ESCENAS = {
  /* ---------- Ciudad neón: edificios que suben con cada frecuencia, autos y un sol (o tu portada) ---------- */
  ciudad(c) {
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, 16 / 9, .1, 600);
    scene.fog = new THREE.Fog(0x0a0414, 60, 230);
    cielo(scene, '#05020f', c[0] ? new THREE.Color(c[0]).lerp(new THREE.Color('#200a30'), .7).getStyle() : '#3a0a40');
    scene.add(new THREE.HemisphereLight(0x8899ff, 0x220022, .9));
    const luz = new THREE.PointLight(col(c[1]), 0, 120); luz.position.set(0, 18, -20); scene.add(luz);
    const rejilla = new THREE.GridHelper(400, 100, col(c[0]), col(c[1])); rejilla.material.transparent = true; rejilla.material.opacity = .45; scene.add(rejilla);
    const calle = new THREE.Mesh(new THREE.PlaneGeometry(14, 400), new THREE.MeshStandardMaterial({ color: 0x07070c, roughness: .9 }));
    calle.rotation.x = -Math.PI / 2; calle.position.y = .02; scene.add(calle);
    const rayas = new THREE.InstancedMesh(new THREE.BoxGeometry(.25, .03, 3), new THREE.MeshBasicMaterial({ color: 0xffe9a0 }), 40); scene.add(rayas);
    const N = 80, tex = texturaVentanas();
    const edif = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x14161f, emissive: col(c[1]), emissiveMap: tex, emissiveIntensity: .8, roughness: .7, metalness: .3 }), N);
    scene.add(edif);
    const datos = [];
    for (let i = 0; i < N; i++) datos.push({ x: (i % 2 ? 1 : -1) * rnd(11, 34), z: -rnd(0, 300), w: rnd(4, 9), d: rnd(4, 9), banda: Math.floor(rnd(0, 32)), base: rnd(5, 18), h: 6 });
    const sol = new THREE.Mesh(new THREE.CircleGeometry(38, 64), new THREE.MeshBasicMaterial({ map: texturaSol(c[0], c[2] || '#ffd36a'), transparent: true, fog: false }));
    sol.position.set(0, 40, -320); scene.add(sol);
    const halo = sprite(col(c[0]), 160); halo.position.set(0, 40, -322); halo.material.opacity = .45; scene.add(halo);
    const autos = [];
    const coloresAuto = [0xd8263a, 0x2b6bff, 0xf2f2f2, 0x18c06a, 0xffb000, 0x9a3cff];
    for (let i = 0; i < 8; i++) { const a = auto(coloresAuto[i % coloresAuto.length]); const ida = i % 2 === 0; a.position.set(ida ? -3.2 : 3.2, 0, -rnd(0, 200)); if (!ida) a.rotation.y = Math.PI; a.userData = { ida, v: rnd(.8, 1.3) }; scene.add(a); autos.push(a); }
    cam.position.set(0, 7, 22);
    let avance = 0, portadaHecha = null;
    return {
      scene, cam,
      update(dt, au, t) {
        const vel = 18 + au.level * 60 + au.bass * 40;
        avance += vel * dt;
        rejilla.position.z = avance % 4;
        for (let i = 0; i < 40; i++) { dummy.position.set(0, .03, ((i * 10 + avance) % 400) - 380); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); rayas.setMatrixAt(i, dummy.matrix); }
        rayas.instanceMatrix.needsUpdate = true;
        datos.forEach((b, i) => {
          b.z += vel * dt; if (b.z > 30) { b.z -= 330; b.x = (i % 2 ? 1 : -1) * rnd(11, 34); }
          const objetivo = b.base * (.35 + au.bands[b.banda] * 2.4);
          b.h += (objetivo - b.h) * Math.min(1, dt * 8);
          dummy.position.set(b.x, b.h / 2, b.z); dummy.scale.set(b.w, Math.max(1, b.h), b.d); dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); edif.setMatrixAt(i, dummy.matrix);
        });
        edif.instanceMatrix.needsUpdate = true;
        edif.material.emissiveIntensity = .55 + au.pulse * 1.4;
        autos.forEach(a => { const d = a.userData; a.position.z += vel * (d.ida ? .35 : 1.6) * d.v * dt; if (a.position.z > 40) a.position.z = -rnd(200, 240); });
        const s = 1 + au.bass * .25 + au.pulse * .1; sol.scale.setScalar(s); halo.material.opacity = .3 + au.pulse * .5;
        luz.intensity = au.pulse * 400;
        if (portadaTex && portadaHecha !== portadaTex) { sol.material.map = portadaTex; sol.material.needsUpdate = true; portadaHecha = portadaTex; }
        cam.position.x = Math.sin(t * .25) * 2.5; cam.position.y = 7 + Math.sin(t * .4) * .8 + au.pulse * .4;
        cam.lookAt(0, 6, -60);
      }
    };
  },

  /* ---------- Autopista nocturna: postes de luz, autos de frente y montañas que dibujan el sonido ---------- */
  autopista(c) {
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(70, 16 / 9, .1, 500);
    scene.fog = new THREE.Fog(0x02030a, 30, 220);
    cielo(scene, '#01010a', '#0d1a3a');
    const estrellas = new THREE.BufferGeometry(), ep = [];
    for (let i = 0; i < 900; i++) { const a = rnd(0, Math.PI * 2), h = rnd(.15, 1); ep.push(Math.cos(a) * 350 * Math.cos(h), Math.sin(h) * 350, Math.sin(a) * 350 * Math.cos(h)); }
    estrellas.setAttribute('position', new THREE.Float32BufferAttribute(ep, 3));
    scene.add(new THREE.Points(estrellas, new THREE.PointsMaterial({ color: 0xffffff, size: 1.2, fog: false })));
    scene.add(new THREE.AmbientLight(0x404a70, 1));
    const piso = new THREE.Mesh(new THREE.PlaneGeometry(400, 600), new THREE.MeshStandardMaterial({ color: 0x050608, roughness: 1 })); piso.rotation.x = -Math.PI / 2; scene.add(piso);
    const calle = new THREE.Mesh(new THREE.PlaneGeometry(16, 600), new THREE.MeshStandardMaterial({ color: 0x15161b, roughness: .8, metalness: .2 })); calle.rotation.x = -Math.PI / 2; calle.position.y = .02; scene.add(calle);
    const rayas = new THREE.InstancedMesh(new THREE.BoxGeometry(.25, .02, 4), new THREE.MeshBasicMaterial({ color: 0xffffff }), 60); scene.add(rayas);
    const bordes = new THREE.InstancedMesh(new THREE.BoxGeometry(.2, .02, 600), new THREE.MeshBasicMaterial({ color: col(c[0]) }), 2); scene.add(bordes);
    [-7.8, 7.8].forEach((x, i) => { dummy.position.set(x, .03, -200); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); bordes.setMatrixAt(i, dummy.matrix); });
    const postes = [], P = 16;
    for (let i = 0; i < P; i++) {
      const g = new THREE.Group(), lado = i % 2 ? 1 : -1;
      const palo = new THREE.Mesh(new THREE.CylinderGeometry(.12, .15, 8, 6), new THREE.MeshStandardMaterial({ color: 0x3a3f4a })); palo.position.y = 4; g.add(palo);
      const brazo = new THREE.Mesh(new THREE.BoxGeometry(2.4, .12, .12), palo.material); brazo.position.set(-lado * 1.1, 8, 0); g.add(brazo);
      const foco = sprite(0xffc870, 5); foco.position.set(-lado * 2.2, 7.8, 0); g.add(foco); g.userData.foco = foco;
      g.position.set(lado * 9.5, 0, -i * 25); scene.add(g); postes.push(g);
    }
    const montes = new THREE.Mesh(new THREE.PlaneGeometry(600, 60, 96, 1), new THREE.MeshBasicMaterial({ color: col(c[0]), wireframe: true, transparent: true, opacity: .55, fog: false }));
    montes.position.set(0, 0, -260); scene.add(montes);
    const base = montes.geometry.attributes.position.array.slice();
    const faros = [];
    for (let i = 0; i < 6; i++) { const g = new THREE.Group(); [-.7, .7].forEach(x => { const f = sprite(0xfff1c8, 2.4); f.position.x = x; g.add(f); }); g.position.set(-4, .6, -rnd(40, 300)); scene.add(g); faros.push(g); }
    const propio = auto(col(c[1]).getHex()); propio.position.set(4, 0, 6); scene.add(propio);
    let avance = 0;
    return {
      scene, cam,
      update(dt, au, t) {
        const vel = 30 + au.bass * 90 + au.level * 30;
        avance += vel * dt;
        for (let i = 0; i < 60; i++) { dummy.position.set(0, .03, ((i * 10 + avance) % 600) - 580); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); rayas.setMatrixAt(i, dummy.matrix); }
        rayas.instanceMatrix.needsUpdate = true;
        postes.forEach(p => { p.position.z += vel * dt; if (p.position.z > 20) p.position.z -= P * 25; p.userData.foco.scale.setScalar(4 + au.pulse * 4); });
        faros.forEach(f => { f.position.z += (vel + 40) * dt; if (f.position.z > 20) f.position.z = -rnd(200, 320); });
        const pos = montes.geometry.attributes.position.array;
        for (let i = 0; i <= 96; i++) {
          const b = au.bands[Math.floor(Math.abs((i / 96) * 2 - 1) * 31)] || 0;
          pos[i * 3 + 1] = base[i * 3 + 1] + 30 + b * 50;
        }
        montes.geometry.attributes.position.needsUpdate = true;
        montes.material.color.set(c[0]).lerp(col(c[2] || '#fff'), au.pulse * .5);
        propio.position.x = 4 + Math.sin(t * .7) * .4;
        const sacudida = au.pulse * .15;
        cam.position.set(4 + Math.sin(t * .7) * .4 + rnd(-sacudida, sacudida), 3 + rnd(-sacudida, sacudida), 15);
        cam.lookAt(2, 2, -40);
      }
    };
  },

  /* ---------- Cielo: aviones entre nubes y fuegos artificiales en cada golpe ---------- */
  cielo(c) {
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(60, 16 / 9, .1, 900);
    const fondo = cielo(scene, '#1d4fa8', '#ffb38a');
    scene.fog = new THREE.Fog(0xb7c9e6, 80, 420);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x7a8aa8, 1.4));
    const sol = new THREE.DirectionalLight(0xfff0d8, 1.6); sol.position.set(50, 80, -40); scene.add(sol);
    const N = 70, nubes = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true }), N);
    scene.add(nubes);
    const nd = []; for (let i = 0; i < N; i++) nd.push({ x: rnd(-160, 160), y: rnd(-30, 10), z: rnd(-400, 40), s: rnd(6, 16), sy: rnd(.35, .6) });
    const aviones = [];
    for (let i = 0; i < 3; i++) { const a = avion(col(c[i % 3] || '#e33')); a.userData.fase = i * 2.1; a.userData.carril = (i - 1) * 26; scene.add(a); aviones.push(a); }
    const estela = chispas(1500); scene.add(estela);
    const fuegos = chispas(2400); fuegos.material.size = 2.4; scene.add(fuegos);
    cam.position.set(0, 18, 40);
    let ultimo = 0;
    return {
      scene, cam,
      update(dt, au, t) {
        const vel = 20 + au.level * 40;
        nd.forEach((n, i) => { n.z += vel * dt; if (n.z > 60) { n.z -= 460; n.x = rnd(-160, 160); } dummy.position.set(n.x, n.y, n.z); dummy.scale.set(n.s, n.s * n.sy, n.s); dummy.rotation.set(0, i, 0); dummy.updateMatrix(); nubes.setMatrixAt(i, dummy.matrix); });
        nubes.instanceMatrix.needsUpdate = true;
        aviones.forEach((a, i) => {
          const f = t * .35 + a.userData.fase;
          a.position.set(a.userData.carril + Math.sin(f) * 18, 22 + Math.sin(f * 1.7) * 6 + au.mid * 10, -40 - i * 30 + Math.cos(f) * 20);
          a.rotation.set(Math.sin(f * 1.7) * .15, Math.PI, -Math.cos(f) * .6);
          a.userData.luces.forEach(l => l.material.opacity = (Math.sin(t * 8 + i) > .6 ? 1 : .2));
          if (Math.random() < .9) estallido(estela, new THREE.Vector3(a.position.x + rnd(-.3, .3), a.position.y, a.position.z + 4), '#ffffff', 2, 1);
        });
        moverChispas(estela, dt * .6, 0);
        if (au.beat && t - ultimo > .15) {
          ultimo = t;
          estallido(fuegos, new THREE.Vector3(rnd(-60, 60), rnd(30, 60), rnd(-160, -60)), c[Math.floor(rnd(0, 3))] || '#ff4', 160 + au.bass * 120, 22 + au.bass * 20);
        }
        moverChispas(fuegos, dt, 9);
        fondo.rotation.y = t * .01;
        cam.position.x = Math.sin(t * .15) * 10; cam.position.y = 18 + au.pulse * .6;
        cam.lookAt(0, 22, -60);
      }
    };
  },

  /* ---------- Túnel de luz: anillos que se abren con cada frecuencia ---------- */
  tunel(c) {
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(75, 16 / 9, .1, 400);
    scene.background = new THREE.Color(0x000000); scene.fog = new THREE.Fog(0x000000, 20, 160);
    const R = 64, anillos = [];
    for (let i = 0; i < R; i++) {
      const m = new THREE.Mesh(new THREE.TorusGeometry(8, .18, 6, 48), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      m.position.z = -i * 3; m.userData.banda = i % 32; scene.add(m); anillos.push(m);
    }
    const centro = sprite(col(c[2] || '#fff'), 30); centro.position.z = -180; scene.add(centro);
    const k1 = col(c[0]), k2 = col(c[1]);
    let avance = 0;
    return {
      scene, cam,
      update(dt, au, t) {
        avance += (14 + au.bass * 50) * dt;
        anillos.forEach((r, i) => {
          r.position.z = ((i * 3 + avance) % (R * 3)) - R * 3 + 6;
          const b = au.bands[r.userData.banda];
          r.scale.setScalar(.7 + b * 1.1 + au.pulse * .2);
          r.rotation.z = t * (.2 + au.treble) + i * .08;
          r.material.color.copy(k1).lerp(k2, (Math.sin(i * .3 + t) + 1) / 2).offsetHSL(b * .1, 0, b * .2);
        });
        centro.scale.setScalar(20 + au.pulse * 40);
        cam.rotation.z = Math.sin(t * .3) * .3;
      }
    };
  },

  /* ---------- Galaxia: brazos de estrellas que giran más rápido con la música ---------- */
  galaxia(c) {
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(60, 16 / 9, .1, 1000);
    scene.background = new THREE.Color(0x02010a);
    const N = 9000, geo = new THREE.BufferGeometry(), pos = new Float32Array(N * 3), cl = new Float32Array(N * 3), base = new Float32Array(N * 3);
    const k1 = col(c[0]), k2 = col(c[1]), k3 = col(c[2] || '#fff');
    for (let i = 0; i < N; i++) {
      const brazo = i % 4, r = Math.pow(Math.random(), .6) * 90, ang = brazo * Math.PI / 2 + r * .06 + rnd(-.35, .35);
      base[i * 3] = Math.cos(ang) * r; base[i * 3 + 1] = rnd(-2, 2) * (1 - r / 100) * 3; base[i * 3 + 2] = Math.sin(ang) * r;
      const k = k3.clone().lerp(r < 30 ? k1 : k2, Math.min(1, r / 60)); cl[i * 3] = k.r; cl[i * 3 + 1] = k.g; cl[i * 3 + 2] = k.b;
    }
    pos.set(base);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(cl, 3));
    const mat = new THREE.PointsMaterial({ size: 1.4, map: brillo, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const pts = new THREE.Points(geo, mat); scene.add(pts);
    const nucleo = sprite(col(c[2] || '#fff'), 40); scene.add(nucleo);
    cam.position.set(0, 70, 110); cam.lookAt(0, 0, 0);
    let giro = 0, empuje = 0;
    return {
      scene, cam,
      update(dt, au, t) {
        giro += (.05 + au.level * .7) * dt;
        pts.rotation.y = giro;
        empuje = Math.max(empuje * .9, au.pulse);
        const e = 1 + empuje * .12;
        for (let i = 0; i < N; i++) { pos[i * 3] = base[i * 3] * e; pos[i * 3 + 1] = base[i * 3 + 1] * (1 + au.bass * 2); pos[i * 3 + 2] = base[i * 3 + 2] * e; }
        geo.attributes.position.needsUpdate = true;
        mat.size = 1.2 + au.bass * 1.6;
        nucleo.scale.setScalar(30 + au.pulse * 50);
        cam.position.set(Math.sin(t * .08) * 120, 60 + Math.sin(t * .2) * 15, Math.cos(t * .08) * 120); cam.lookAt(0, 0, 0);
      }
    };
  },


  /* ---------- Pista de tubos: motor propio en pista.js ---------- */
  tubo(c) {
    return crearPista({ c, Q: CALIDAD[calidad], sprite, renderer, brillo, portada: () => portadaSq, letra: () => ({ v: letraVer, l: letraAct }), titulo: () => tituloAct, video: () => window.Videos && window.Videos.pantalla ? window.Videos.pantalla() : null, pref: () => pista });
  },

  /* ---------- Ecualizador 3D: cuadrícula de barras con la historia del sonido ---------- */
  barras3d(c) {
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(50, 16 / 9, .1, 500);
    scene.background = new THREE.Color(0x05060a);
    scene.add(new THREE.AmbientLight(0xffffff, .5));
    const dl = new THREE.DirectionalLight(0xffffff, 1.2); dl.position.set(20, 40, 30); scene.add(dl);
    const COLS = 32, FILAS = 22, N = COLS * FILAS;
    const caja = new THREE.InstancedMesh(new THREE.BoxGeometry(.85, 1, .85), new THREE.MeshStandardMaterial({ roughness: .35, metalness: .4 }), N);
    scene.add(caja);
    const hist = []; for (let f = 0; f < FILAS; f++) hist.push(new Float32Array(COLS));
    const k1 = col(c[0]), k2 = col(c[1]), k3 = col(c[2] || '#fff'), tmp = new THREE.Color();
    for (let i = 0; i < N; i++) caja.setColorAt(i, k1);
    let acum = 0;
    return {
      scene, cam,
      update(dt, au, t) {
        acum += dt;
        if (acum > .06) { acum = 0; hist.pop(); hist.unshift(Float32Array.from(au.bands)); }
        for (let f = 0; f < FILAS; f++) for (let k = 0; k < COLS; k++) {
          const i = f * COLS + k, v = hist[f][k] || 0, h = .2 + v * 14 * (1 - f / FILAS * .4);
          dummy.position.set(k - COLS / 2, h / 2, -f * 1.05); dummy.scale.set(1, h, 1); dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); caja.setMatrixAt(i, dummy.matrix);
          tmp.copy(k1).lerp(k2, Math.min(1, v * 1.4)); if (v > .75) tmp.lerp(k3, (v - .75) * 3); tmp.multiplyScalar(1 - f / FILAS * .7);
          caja.setColorAt(i, tmp);
        }
        caja.instanceMatrix.needsUpdate = true; caja.instanceColor.needsUpdate = true;
        cam.position.set(Math.sin(t * .15) * 26, 16 + au.pulse, 22 + Math.cos(t * .15) * 6); cam.lookAt(0, 2, -10);
      }
    };
  }
};

/* ======================= Motor ======================= */
function asegurarRenderer() {
  if (renderer) return renderer;
  const cv = document.createElement('canvas');
  try { renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' }); }
  catch (e) { renderer = null; return null; }
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = !!CALIDAD[calidad].sombras; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  armarComposer();
  return renderer;
}
function armarComposer() {
  if (composer) { composer.renderTarget1.dispose(); composer.renderTarget2.dispose(); composer = null; }
  const Q = CALIDAD[calidad];
  if (!Q.bloom || !renderer) return;
  const rt = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, samples: Q.msaa });
  composer = new EffectComposer(renderer, rt);
  pasoRender = new RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera());
  pasoBloom = new UnrealBloomPass(new THREE.Vector2(16, 16), .5, .5, .85);
  composer.addPass(pasoRender); composer.addPass(pasoBloom);
  pasoLente = Q.lente ? new ShaderPass(LenteShader) : null; if (pasoLente) composer.addPass(pasoLente);
  composer.addPass(new OutputPass());
}
function liberar(obj) {
  obj.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { for (const k of ['map', 'emissiveMap', 'normalMap', 'roughnessMap']) if (m[k] && m[k] !== brillo && m[k] !== portadaTex && m[k] !== portadaSq && !m[k].userData.cache) m[k].dispose(); m.dispose(); });
  });
}
function cambiar(nombre) {
  if (!ESCENAS[nombre]) return;
  if (actual) { liberar(actual.scene); if (actual.dispose) actual.dispose(); }
  actual = ESCENAS[nombre](colores); nombreActual = nombre; reloj = new THREE.Clock();
  if (vitPend && 'vitrina' in actual) actual.vitrina = vitPend;
}
let vitPend = null, pendiente = null, tituloAct = '', proximoMundo = null, arranque = null, proximoHasta = Infinity;
/* arranque de una carrera nueva en el circuito elegido (desde la pantalla de espera) */
function aplicarArranque() {
  if (!arranque || !actual || !actual.irMundo) return;
  const m = arranque; arranque = null;
  // si justo después llega el cambio de canción, que también use este circuito (sólo unos segundos)
  proximoMundo = MUNDOS[m] ? m : null; proximoHasta = performance.now() + 4000;
  if (MUNDOS[m] && actual.mundoClave !== m) actual.irMundo(m, pista.clima);
  if (actual.reiniciar) actual.reiniciar(Math.random());
}
function aplicarPendiente() {
  const p = pendiente; pendiente = null;
  if (!p || !actual || !actual.irMundo) return;
  if (p === 'nave') { cambiar(nombreActual); return; }
  actual.irMundo(pista.mundo !== 'auto' ? pista.mundo : '', pista.clima !== 'auto' ? pista.clima : '');
}

window.Scenes = {
  NOMBRES, ORDEN,
  get disponible() { return !!asegurarRenderer(); },
  /* Dibuja un cuadro de la escena y devuelve el lienzo */
  render(nombre, audio, w, h, cols) {
    const r = asegurarRenderer(); if (!r) return null;
    if (cols && cols.join() !== colores.join()) { colores = cols.slice(); if (actual && actual.setColores) actual.setColores(colores); else if (actual) cambiar(nombreActual); }
    if (nombre !== nombreActual || !actual) cambiar(nombre);
    // resolución interna: calidad elegida x ajuste automático según la fluidez
    const Q = CALIDAD[calidad], ahora = performance.now(), paso = ahora - ultimoT; ultimoT = ahora;
    if (paso < 1000) mediaMs = mediaMs * .9 + paso * .1;
    // en "máximo" se toma como meta la frecuencia real del monitor (lo más rápido visto)
    if (modoMax && paso > 2 && paso < 1000) { minPaso = Math.min(minPaso, paso); if (cuadros % 300 === 299) { objetivoMs = Math.max(6, minPaso); minPaso = 99; } }
    if (!resDin) escalaDin = 1;
    else if (++cuadros % 45 === 0) {
      // baja la resolución sólo si no se alcanza el límite de cuadros elegido
      if (mediaMs > objetivoMs * 1.55 && escalaDin > .5) escalaDin = Math.max(.5, escalaDin - .1);
      else if (mediaMs < objetivoMs * 1.15 && escalaDin < 1) escalaDin = Math.min(1, escalaDin + .05);
    }
    const k = Math.min(Q.escala * escalaDin, Q.max / w, (Q.max * .6) / h);
    w = Math.max(64, Math.round(w * k)); h = Math.max(48, Math.round(h * k));
    if (r.domElement.width !== w || r.domElement.height !== h) { r.setSize(w, h, false); if (composer) composer.setSize(w, h); }
    actual.cam.aspect = w / h; actual.cam.updateProjectionMatrix();
    aplicarArranque();
    const dt = Math.min(.05, reloj.getDelta());
    actual.update(dt, audio, reloj.elapsedTime);
    r.toneMapping = actual.tono ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping; r.toneMappingExposure = actual.expo || 1;
    r.info.autoReset = false; r.info.reset();
    if (composer) {
      const b = actual.bloom || { fuerza: .35, radio: .4, umbral: .88 };
      pasoBloom.strength = b.fuerza; pasoBloom.radius = b.radio; pasoBloom.threshold = b.umbral;
      pasoRender.scene = actual.scene; pasoRender.camera = actual.cam;
      if (pasoLente) {
        const L = actual.lente || { vel: 0, gotas: 0, destello: 0, aberr: 0, vineta: 0 }, U = pasoLente.uniforms;
        U.t.value = reloj.elapsedTime; U.vel.value = L.vel; U.gotas.value = L.gotas; U.destello.value = L.destello; U.aberr.value = L.aberr; U.vineta.value = L.vineta; U.grano.value = actual.lente ? .03 : 0; U.aspecto.value = w / h;
      }
      composer.render(dt);
    } else r.render(actual.scene, actual.cam);
    return r.domElement;
  },
  _pick(fx, fy) { const rc = new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2(fx * 2 - 1, 1 - fy * 2), actual.cam); return rc.intersectObjects(actual.scene.children, true).slice(0, 5).map(h => { const o = h.object; const pt = []; let q = o; while (q && q !== actual.scene) { pt.push(q.type + (q.isInstancedMesh ? '[I' + q.count + ']' : '')); q = q.parent; } return pt.join('<') + ':' + (o.geometry && o.geometry.type) + ':' + (o.material && (o.material.type + (o.material.map ? '+map' : ''))) + ':' + h.distance.toFixed(1); }).join(' | '); },
  _turbo() { if (actual && actual.turbo) actual.turbo(); },
  _vitrina(v) { vitPend = v; if (actual) actual.vitrina = v; },
  _toma(i) { if (actual && i != null) actual.toma = i; return actual && actual.toma; },
  _carrera() { return actual && actual._carrera; },
  _lockPrueba(f, d) { return actual && actual._lockPrueba(f, d); },
  _simular(seg, sem) { return actual && actual._simular(seg, sem); },
  _escena() { return actual && actual._escena && actual._escena(); },
  _perfil() { return actual && actual._perfil && actual._perfil(); },
  _prueba() { return actual && actual._prueba && actual._prueba(); },
  _agua(n) { if (actual) actual._nivelAgua = n; },
  _sem(i, d) { if (actual && actual._saltarSem) actual._saltarSem(i, d); },
  _info() { const i = renderer.info.render; return { despejados: actual && actual._despejados, medidas: actual && actual._medidas, agua: actual && actual._agua, llamadas: i.calls, triangulos: i.triangles, w: renderer.domElement.width, h: renderer.domElement.height, escala: escalaDin, ms: +mediaMs.toFixed(1) }; },
  _mundo(n, cl) { if (actual && actual.irMundo) actual.irMundo(n, cl); },
  get clima() { return actual && actual.clima; },
  get carrera() { return actual && actual.carrera ? actual.carrera : null; },
  /* mundo, clima o nave nuevos: no se aplican al instante, se cargan detrás del velo con la ruedita */
  setPista(p, inmediato) {
    const antes = pista.nave; pista = Object.assign({}, pista, p);
    if (!actual || !actual.irMundo) return;
    if (pista.nave !== antes) pendiente = 'nave';
    else if (p.mundo || p.clima) pendiente = pendiente || 'mundo';
    if (inmediato) aplicarPendiente();
  },
  /* Calidad gráfica: baja, media o alta */
  get calidad() { return calidad; },
  get escala() { return escalaDin; },
  get mundo() { return actual && actual.mundo; },
  MUNDOS_INFO: Object.fromEntries(Object.entries(MUNDOS).map(([k, v]) => [k, { nombre: v.nombre, arriba: v.arriba, horizonte: v.horizonte, suelo: v.baseSuelo, noche: !!v.noche, lampara: v.lampara }])),
  get mundoClave() { return actual && actual.mundoClave; },
  setResDin(on) { resDin = !!on; if (!resDin) escalaDin = 1; },
  setObjetivo(f) { modoMax = f === 'max'; objetivoMs = modoMax ? 16.7 : 1000 / (+f || 60); mediaMs = objetivoMs; minPaso = 99; },
  setCalidad(q) { if (!CALIDAD[q] || q === calidad) return; calidad = q; escalaDin = 1; if (renderer) { renderer.shadowMap.enabled = !!CALIDAD[q].sombras; armarComposer(); if (actual) { liberar(actual.scene); if (actual.dispose) actual.dispose(); actual = null; } } },
  /* ¿dibujar esta escena obliga a construirla? (para mostrar la ruedita antes) */
  necesita(nombre, cols) {
    if (!renderer || !actual || nombre !== nombreActual) return true;
    if (pendiente && nombre === 'tubo') return true;
    return !!(cols && cols.join() !== colores.join() && !actual.setColores);
  },
  /* construye la escena y compila sus materiales de una vez (se llama detrás del velo de carga) */
  preparar(nombre, cols) {
    const r = asegurarRenderer(); if (!r) return;
    if (cols) colores = cols.slice();
    if (nombre !== nombreActual || !actual) cambiar(nombre); else if (cols && actual.setColores) actual.setColores(colores);
    if (nombre === 'tubo') aplicarPendiente();
    try { r.compile(actual.scene, actual.cam); } catch (e) {}
  },
  /* Cada canción nueva puede cambiar el ambiente de la escena */
  setTrack(clave) { if (actual && actual.onTrack && clave !== setTrackUlt) { setTrackUlt = clave; const m = performance.now() < proximoHasta ? proximoMundo : null; proximoMundo = null; proximoHasta = Infinity; actual.onTrack(m || clave); } },
  /* La portada de la canción se pinta en el sol de la ciudad */
  setTitulo(t) { tituloAct = t || ''; },
  elegirProximo(n) { proximoMundo = n; proximoHasta = Infinity; },
  arrancar(m) { arranque = m || '-'; aplicarArranque(); },
  setLetra(l) { const t = l ? l.txt + '|' + l.sig + '|' + (l.sig2 || '') : ''; if (t === (letraAct ? letraAct.txt + '|' + letraAct.sig + '|' + (letraAct.sig2 || '') : '')) return; letraAct = l; letraVer++; },
  setCover(url) {
    if (url === portadaUrl) return;
    portadaUrl = url;
    if (!url) { portadaTex = null; portadaSq = null; return; }
    const im = new Image(); im.crossOrigin = 'anonymous';
    im.onload = () => { if (portadaUrl === url) { portadaTex = texturaCircular(im); portadaSq = new THREE.Texture(im); portadaSq.colorSpace = THREE.SRGBColorSpace; portadaSq.needsUpdate = true; } };
    im.src = url;
  }
};
try { const g = window.setting && window.setting('gfx'); if (CALIDAD[g]) calidad = g; window.Scenes.setObjetivo(window.setting('fps')); window.Scenes.setResDin(window.setting('resDin') !== false); pista = { mundo: window.setting('pMundo') || 'auto', clima: window.setting('pClima') || 'auto', nave: window.setting('pNave') || 'aurora' }; } catch (e) { /* sin ajustes */ }
window.dispatchEvent(new Event('scenes-ready'));
