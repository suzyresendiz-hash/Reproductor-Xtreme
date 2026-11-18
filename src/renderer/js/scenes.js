/* =============================================================================
   Escenas 3D que bailan con la música: ciudad neón, autopista nocturna,
   cielo con aviones, túnel, galaxia y ecualizador 3D.
   Todo está hecho con figuras simples (cajas, cilindros, partículas).
   Se dibuja en un lienzo propio y visualizador (vis.js) lo copia a las pantallas.
============================================================================= */
import * as THREE from '../vendor/three.module.min.js';

const NOMBRES = {
  ciudad: 'Ciudad neón', autopista: 'Autopista nocturna', cielo: 'Cielo con aviones',
  tunel: 'Túnel de luz', galaxia: 'Galaxia', barras3d: 'Ecualizador 3D', tubo: 'Pista de tubos'
};
const ORDEN = Object.keys(NOMBRES);

let renderer = null, actual = null, nombreActual = '', reloj = new THREE.Clock(), colores = ['#3f3', '#ff3', '#fff'];
let portadaUrl = null, portadaTex = null, portadaSq = null;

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


  /* ---------- Pista de tubos: carrera futurista dentro de un tubo de malla ---------- */
  tubo(c) {
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(72, 16 / 9, .1, 900);
    const R = 7, SEG = 1400;
    // Circuito cerrado con subidas, bajadas y curvas
    const ctrl = [];
    for (let i = 0; i < 14; i++) {
      const a = i / 14 * Math.PI * 2, rr = 260 + Math.sin(i * 2.3) * 90;
      ctrl.push(new THREE.Vector3(Math.cos(a) * rr, Math.sin(i * 1.7) * 38 + Math.cos(i * .9) * 18, Math.sin(a) * rr * .75));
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
    // punto sobre la pared: ángulo 0 = el piso de la pista
    const enPared = (u, ang, rad, out) => { marco(u); return out.copy(P).addScaledVector(Nn, Math.cos(ang) * rad).addScaledVector(Bn, Math.sin(ang) * rad); };

    /* textura del tubo: piso de placas con franjas de peligro y flechas, el resto malla */
    function texTubo(malla, placa) {
      const cv = document.createElement('canvas'); cv.width = 256; cv.height = 512;
      const x = cv.getContext('2d');
      x.strokeStyle = malla; x.lineWidth = 1.7; x.globalAlpha = .95;
      for (let i = -512; i < 512; i += 18) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 512, 512); x.stroke(); x.beginPath(); x.moveTo(i + 512, 0); x.lineTo(i, 512); x.stroke(); }
      x.globalAlpha = 1; x.fillStyle = malla;
      for (let y = 0; y < 512; y += 64) x.fillRect(0, y, 256, 4);          // costillas a lo largo
      x.fillRect(0, 0, 10, 512); x.fillRect(128, 0, 6, 512);               // anillos
      // placa del piso (centro de la textura = ángulo 0)
      const y0 = 512 * .38, y1 = 512 * .62;
      x.fillStyle = placa; x.fillRect(0, y0, 256, y1 - y0);
      x.fillStyle = 'rgba(255,255,255,.07)'; for (let i = 0; i < 256; i += 32) x.fillRect(i, y0, 2, y1 - y0);
      for (const yy of [y0 - 12, y1]) for (let i = 0; i < 256; i += 32) { x.fillStyle = '#f2c018'; x.beginPath(); x.moveTo(i, yy); x.lineTo(i + 16, yy); x.lineTo(i + 28, yy + 12); x.lineTo(i + 12, yy + 12); x.fill(); x.fillStyle = '#111'; x.beginPath(); x.moveTo(i + 16, yy); x.lineTo(i + 32, yy); x.lineTo(i + 44, yy + 12); x.lineTo(i + 28, yy + 12); x.fill(); }
      x.fillStyle = '#ffd21a';
      for (const cx of [40, 168]) { x.beginPath(); x.moveTo(cx + 34, 256); x.lineTo(cx, 256 - 26); x.lineTo(cx + 12, 256 - 26); x.lineTo(cx + 46, 256); x.lineTo(cx + 12, 256 + 26); x.lineTo(cx, 256 + 26); x.fill(); }
      const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
      t.repeat.set(L / 16, 1); t.anisotropy = 4; return t;
    }
    const tubeGeo = new THREE.TubeGeometry(curva, SEG, R, 28, true);
    // girar las UV para que v = .5 caiga en el ángulo 0 de enPared
    const tubeMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, alphaTest: .35, fog: true });
    const tubo = new THREE.Mesh(tubeGeo, tubeMat); scene.add(tubo);

    /* anillos de la pista: chicos de luz y grandes estructurales */
    const NR = Math.floor(L / 40), NG = Math.floor(L / 200);
    const anillos = new THREE.InstancedMesh(new THREE.TorusGeometry(R + .25, .32, 6, 32), new THREE.MeshBasicMaterial({ color: 0xffffff }), NR);
    const grandes = new THREE.InstancedMesh(new THREE.TorusGeometry(R + 2.6, 1.2, 4, 24), new THREE.MeshStandardMaterial({ color: 0x8a8f99, metalness: .7, roughness: .45 }), NG);
    const mat4 = new THREE.Matrix4(), q = new THREE.Quaternion(), eje = new THREE.Vector3(0, 0, 1);
    for (let i = 0; i < NR; i++) { marco(i / NR); q.setFromUnitVectors(eje, Tg); mat4.compose(P, q, new THREE.Vector3(1, 1, 1)); anillos.setMatrixAt(i, mat4); }
    for (let i = 0; i < NG; i++) { marco((i + .5) / NG); q.setFromUnitVectors(eje, Tg); mat4.compose(P, q, new THREE.Vector3(1, 1, 1)); grandes.setMatrixAt(i, mat4); }
    scene.add(anillos, grandes);

    /* pilares hasta el suelo */
    const SUELO = -110, pilares = new THREE.InstancedMesh(new THREE.BoxGeometry(2.4, 1, 2.4), new THREE.MeshStandardMaterial({ color: 0x6a6e78, metalness: .5, roughness: .6 }), NG * 2);
    for (let i = 0; i < NG * 2; i++) { marco(i / (NG * 2)); const h = P.y - R - SUELO; dummy.position.set(P.x, SUELO + h / 2, P.z); dummy.scale.set(1, h, 1); dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); pilares.setMatrixAt(i, dummy.matrix); }
    scene.add(pilares);
    const suelo = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), new THREE.MeshStandardMaterial({ color: 0x444444, roughness: 1 }));
    suelo.rotation.x = -Math.PI / 2; suelo.position.y = SUELO; scene.add(suelo);

    /* posiciones libres alrededor (lejos del tubo) */
    const muestras = []; for (let i = 0; i < 160; i++) muestras.push(curva.getPointAt(i / 160));
    function lugarLibre(min) {
      for (let n = 0; n < 60; n++) {
        const v = new THREE.Vector3(rnd(-650, 650), 0, rnd(-560, 560));
        if (muestras.every(m => Math.hypot(m.x - v.x, m.z - v.z) > min)) return v;
      }
      return new THREE.Vector3(rnd(700, 900), 0, rnd(-500, 500));
    }

    /* tres ambientes: fábrica, megaciudad y bosque gigante */
    const AMB = [
      { nombre: 'fabrica', cieloA: '#5a3a3a', cieloB: '#d08a5a', niebla: 0xb0785a, malla: '#9a7a62', placa: '#4a3a34', suelo: 0x3a2a24, anillo: 0xd0c0b0 },
      { nombre: 'ciudad', cieloA: '#7aa8d8', cieloB: '#eaf4ff', niebla: 0xcfe2f2, malla: '#c8d0dc', placa: '#5a6270', suelo: 0x8a96a8, anillo: 0xffffff },
      { nombre: 'bosque', cieloA: '#3a6a8a', cieloB: '#b8dcc8', niebla: 0x8fb8a0, malla: '#6ad04a', placa: '#3a4a3a', suelo: 0x2a3a22, anillo: 0xcfe8c0 }
    ];
    const grupos = [];
    { // fábrica: bloques enormes y chimeneas
      const g = new THREE.Group(), n = 70;
      const bl = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x7a6258, roughness: .9 }), n);
      const datos = [];
      for (let i = 0; i < n; i++) { const v = lugarLibre(40); datos.push({ v, w: rnd(30, 80), d: rnd(30, 80), h: rnd(60, 220), b: i % 32 }); }
      g.add(bl); g.userData.tick = au => {
        datos.forEach((o, i) => { const h = o.h * (.75 + au.bands[o.b] * .5); dummy.position.set(o.v.x, SUELO + h / 2, o.v.z); dummy.scale.set(o.w, h, o.d); dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); bl.setMatrixAt(i, dummy.matrix); });
        bl.instanceMatrix.needsUpdate = true;
      };
      grupos.push(g);
    }
    { // megaciudad: torres blancas con ventanas
      const g = new THREE.Group(), n = 110, tex = texturaVentanas(); tex.repeat.set(2, 6);
      const tor = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xdfe8f2, map: tex, emissive: 0x334455, emissiveMap: tex, roughness: .5, metalness: .3 }), n);
      const datos = [];
      for (let i = 0; i < n; i++) { const v = lugarLibre(34); datos.push({ v, w: rnd(18, 40), h: rnd(120, 340), b: i % 32 }); }
      g.add(tor); g.userData.tick = au => {
        datos.forEach((o, i) => { const h = o.h * (.7 + au.bands[o.b] * .6); dummy.position.set(o.v.x, SUELO + h / 2, o.v.z); dummy.scale.set(o.w, h, o.w); dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); tor.setMatrixAt(i, dummy.matrix); });
        tor.instanceMatrix.needsUpdate = true;
      };
      grupos.push(g);
    }
    { // bosque: troncos gigantes y copas
      const g = new THREE.Group(), n = 60;
      const tr = new THREE.InstancedMesh(new THREE.CylinderGeometry(.7, 1, 1, 10), new THREE.MeshStandardMaterial({ color: 0x5a4030, roughness: 1 }), n);
      const co = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0x2f6a2a, roughness: 1, flatShading: true }), n);
      const datos = [];
      for (let i = 0; i < n; i++) { const v = lugarLibre(36); datos.push({ v, r: rnd(6, 14), h: rnd(160, 300), b: i % 32 }); }
      g.add(tr, co); g.userData.tick = au => {
        datos.forEach((o, i) => {
          dummy.rotation.set(0, 0, 0);
          dummy.position.set(o.v.x, SUELO + o.h / 2, o.v.z); dummy.scale.set(o.r, o.h, o.r); dummy.updateMatrix(); tr.setMatrixAt(i, dummy.matrix);
          const s = o.r * (4 + au.bands[o.b] * 2.2); dummy.position.set(o.v.x, SUELO + o.h, o.v.z); dummy.scale.set(s, s * .7, s); dummy.updateMatrix(); co.setMatrixAt(i, dummy.matrix);
        });
        tr.instanceMatrix.needsUpdate = true; co.instanceMatrix.needsUpdate = true;
      };
      grupos.push(g);
    }
    grupos.forEach(g => { g.visible = false; scene.add(g); });

    /* anuncios a los lados de la pista (muestran la portada si la hay) */
    function texAnuncio() {
      const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128; const x = cv.getContext('2d');
      x.fillStyle = '#c81e28'; x.fillRect(0, 0, 256, 128); x.fillStyle = '#fff';
      for (let i = -128; i < 256; i += 40) { x.beginPath(); x.moveTo(i, 128); x.lineTo(i + 20, 128); x.lineTo(i + 80, 0); x.lineTo(i + 60, 0); x.fill(); }
      x.fillStyle = '#111'; x.fillRect(16, 34, 224, 60); x.fillStyle = '#ffd21a'; x.font = 'italic 900 38px Arial'; x.textAlign = 'center'; x.fillText('TUBO GP', 128, 78);
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
    }
    const anuncioTex = texAnuncio(), anuncioMat = new THREE.MeshBasicMaterial({ map: anuncioTex, side: THREE.DoubleSide, fog: true });
    for (let i = 0; i < 10; i++) {
      const u = (i + .25) / 10, ang = (i % 2 ? 1 : -1) * 1.2;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(14, 7), anuncioMat);
      enPared(u, ang, R + 6, m.position); marco(u);
      m.up.copy(Nn).negate(); m.lookAt(tmp.copy(P)); scene.add(m);
    }
    let anuncioCon = null;

    /* naves: diseño propio de fórmula futura */
    function nave(c1, c2) {
      const g = new THREE.Group(), m1 = new THREE.MeshStandardMaterial({ color: c1, metalness: .55, roughness: .3 }), m2 = new THREE.MeshStandardMaterial({ color: c2, metalness: .5, roughness: .35 }), mg = new THREE.MeshStandardMaterial({ color: 0x3a3f48, metalness: .8, roughness: .3 });
      const cuerpo = new THREE.Mesh(new THREE.CylinderGeometry(.28, .62, 3.2, 8), m1); cuerpo.rotation.x = -Math.PI / 2; g.add(cuerpo);
      const nariz = new THREE.Mesh(new THREE.ConeGeometry(.28, 1.4, 8), m2); nariz.rotation.x = -Math.PI / 2; nariz.position.z = -2.3; g.add(nariz);
      const cab = new THREE.Mesh(new THREE.SphereGeometry(.38, 10, 8), new THREE.MeshStandardMaterial({ color: 0x0a1830, metalness: .9, roughness: .1 })); cab.scale.set(1, .6, 1.8); cab.position.set(0, .35, -.6); g.add(cab);
      for (const sx of [-1, 1]) {
        const pod = new THREE.Mesh(new THREE.BoxGeometry(.55, .5, 2.4), m2); pod.position.set(sx * .95, -.05, .3); g.add(pod);
        const ala = new THREE.Mesh(new THREE.BoxGeometry(.9, .08, 1.1), m1); ala.position.set(sx * .55, .05, .4); ala.rotation.z = sx * -.15; g.add(ala);
        for (const sy of [-.18, .2]) {
          const tob = new THREE.Mesh(new THREE.CylinderGeometry(.2, .24, .6, 10), mg); tob.rotation.x = Math.PI / 2; tob.position.set(sx * .95, sy, 1.75); g.add(tob);
          const fu = sprite(0xffa040, 1.1); fu.position.set(sx * .95, sy, 2.1); g.add(fu); (g.userData.fuegos ||= []).push(fu);
        }
      }
      const al = new THREE.Mesh(new THREE.BoxGeometry(1.6, .06, .4), m1); al.position.set(0, .55, 1.3); g.add(al);
      return g;
    }
    // estela morada de propulsión
    function texEstela() {
      const cv = document.createElement('canvas'); cv.width = 32; cv.height = 256; const x = cv.getContext('2d');
      const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, 'rgba(255,240,255,1)'); g.addColorStop(.15, 'rgba(190,110,255,.9)'); g.addColorStop(1, 'rgba(90,30,200,0)');
      x.fillStyle = g; for (let i = 0; i < 32; i += 3) x.fillRect(i, 0, 2, 256 - Math.random() * 90);
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
    }
    const estelaTex = texEstela();
    function estela(g) {
      const e = new THREE.Group();
      for (const r of [0, Math.PI / 2]) { const pl = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1), new THREE.MeshBasicMaterial({ map: estelaTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); pl.rotation.set(-Math.PI / 2, 0, r); e.add(pl); }
      e.position.z = 2; g.add(e); g.userData.estela = e; return e;
    }
    const jugador = nave(0xd8222c, 0xf2f2f2); estela(jugador); scene.add(jugador);
    const rivales = [[0x7a3ad8, 0x1a1a22], [0x2ab8e8, 0xf0f0f0], [0xe8c020, 0x2a2a2a]].map(([a, b], i) => { const n = nave(a, b); estela(n); n.userData.i = i; scene.add(n); return n; });

    /* rayas de velocidad */
    const NL = 140, rayas = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xd8b0ff, transparent: true, opacity: .7, blending: THREE.AdditiveBlending, depthWrite: false }));
    rayas.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NL * 6), 3));
    const rd = []; for (let i = 0; i < NL; i++) rd.push({ d: rnd(0, 160), a: rnd(0, Math.PI * 2), r: rnd(1.5, R - .4) });
    rayas.frustumCulled = false; scene.add(rayas);
    const chis = chispas(300); chis.frustumCulled = false; scene.add(chis);

    scene.add(new THREE.HemisphereLight(0xffffff, 0x404040, 1.6));
    const sol = new THREE.DirectionalLight(0xffffff, 1.4); sol.position.set(200, 400, 100); scene.add(sol);
    let cieloMesh = null;

    let amb = Math.floor(Math.random() * 3);
    function ponerAmbiente(k) {
      amb = k % 3; const a = AMB[amb];
      grupos.forEach((g, i) => { g.visible = i === amb; });
      if (cieloMesh) { scene.remove(cieloMesh); cieloMesh.geometry.dispose(); cieloMesh.material.dispose(); }
      cieloMesh = cielo(scene, a.cieloA, a.cieloB); cieloMesh.material.fog = false;
      scene.fog = new THREE.Fog(a.niebla, 60, 520);
      if (tubeMat.map) tubeMat.map.dispose(); tubeMat.map = texTubo(a.malla, a.placa); tubeMat.needsUpdate = true;
      suelo.material.color.set(a.suelo); anillos.material.color.set(a.anillo); baseAnillo.set(a.anillo);
    }
    const baseAnillo = new THREE.Color(), k1 = col(c[0]);
    ponerAmbiente(amb);

    // los anillos se encienden del color del tema en cada golpe
    let u = 0, vel = 70, angulo = 0, sacudida = 0;
    const pos = new THREE.Vector3(), up = new THREE.Vector3(), mira = new THREE.Vector3(), dir = new THREE.Vector3();
    function colocar(obj, uu, ang, alto) {
      enPared(uu, ang, R - alto, pos); obj.position.copy(pos);
      up.set(0, 0, 0).addScaledVector(Nn, -Math.cos(ang)).addScaledVector(Bn, -Math.sin(ang));
      obj.up.copy(up); obj.lookAt(tmp.copy(pos).sub(Tg));
    }
    return {
      scene, cam,
      onTrack() { ponerAmbiente(amb + 1); },
      update(dt, au, t) {
        const objetivo = 70 + au.level * 110 + au.pulse * 70;
        vel += (objetivo - vel) * Math.min(1, dt * 2.5);
        u = (u + vel * dt / L) % 1;
        angulo = Math.sin(t * .45) * .55 + Math.sin(t * 1.3) * au.mid * .4;
        colocar(jugador, u, angulo, .8);
        jugador.rotateZ(Math.sin(t * 1.3) * -.25);
        const est = 1.4 + au.bass * 4 + au.pulse * 3;
        jugador.userData.estela.scale.set(1, est * 2, 1); jugador.userData.estela.position.z = 2 + est;
        jugador.userData.fuegos.forEach(f => f.scale.setScalar(.9 + au.bass * 1.2 + au.pulse));
        rivales.forEach((n, i) => {
          const d = 22 + i * 14 + Math.sin(t * (.25 + i * .07) + i * 2) * 10;
          const a = Math.sin(t * (.6 + i * .2) + i) * 1.1 + (i - 1) * .5;
          colocar(n, u + d / L, a, .8);
          n.userData.estela.scale.set(1, (1.4 + au.bass * 3) * 2, 1); n.userData.estela.position.z = 2 + 1.4 + au.bass * 3;
        });
        if (au.beat) { sacudida = .35; enPared(u, angulo, R - .8, tmp); estallido(chis, tmp, c[0], 26, 10); }
        sacudida *= .9;
        // cámara detrás y un poco arriba de la nave
        enPared(u - 10 / L, angulo * .85, R - 3.4, pos);
        up.set(0, 0, 0).addScaledVector(Nn, -Math.cos(angulo)).addScaledVector(Bn, -Math.sin(angulo));
        cam.position.copy(pos).addScaledVector(up, (Math.random() - .5) * sacudida).addScaledVector(Bn, (Math.random() - .5) * sacudida);
        cam.up.copy(up);
        enPared(u + 10 / L, angulo, R - 2, mira); cam.lookAt(mira);
        const fov = 70 + (vel - 70) * .1; if (Math.abs(cam.fov - fov) > .3) { cam.fov = fov; }
        // rayas de velocidad
        const arr = rayas.geometry.attributes.position.array, largo = .6 + vel * .03;
        rd.forEach((r, i) => {
          r.d -= vel * dt; if (r.d < -4) { r.d = rnd(120, 160); r.a = rnd(0, Math.PI * 2); r.r = rnd(1.5, R - .4); }
          enPared(u + r.d / L, r.a, r.r, tmp); arr.set([tmp.x, tmp.y, tmp.z], i * 6); tmp.addScaledVector(Tg, largo); arr.set([tmp.x, tmp.y, tmp.z], i * 6 + 3);
        });
        rayas.geometry.attributes.position.needsUpdate = true; rayas.material.opacity = .25 + au.level * .6 + au.pulse * .3;
        moverChispas(chis, dt, 0);
        anillos.material.color.copy(baseAnillo).lerp(k1, Math.min(1, au.pulse * 1.2 + au.treble * .5));
        grupos[amb].userData.tick(au); cieloMesh.position.copy(cam.position);
        if (portadaSq !== anuncioCon) { anuncioCon = portadaSq; anuncioMat.map = portadaSq || anuncioTex; anuncioMat.needsUpdate = true; }
      }
    };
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
  return renderer;
}
function liberar(obj) {
  obj.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { for (const k of ['map', 'emissiveMap']) if (m[k] && m[k] !== brillo && m[k] !== portadaTex && m[k] !== portadaSq) m[k].dispose(); m.dispose(); });
  });
}
function cambiar(nombre) {
  if (!ESCENAS[nombre]) return;
  if (actual) liberar(actual.scene);
  actual = ESCENAS[nombre](colores); nombreActual = nombre; reloj = new THREE.Clock();
}

window.Scenes = {
  NOMBRES, ORDEN,
  get disponible() { return !!asegurarRenderer(); },
  /* Dibuja un cuadro de la escena y devuelve el lienzo */
  render(nombre, audio, w, h, cols) {
    const r = asegurarRenderer(); if (!r) return null;
    if (cols && cols.join() !== colores.join()) { colores = cols.slice(); if (actual) cambiar(nombreActual); }
    if (nombre !== nombreActual || !actual) cambiar(nombre);
    w = Math.max(64, Math.round(w)); h = Math.max(48, Math.round(h));
    if (r.domElement.width !== w || r.domElement.height !== h) { r.setSize(w, h, false); }
    actual.cam.aspect = w / h; actual.cam.updateProjectionMatrix();
    const dt = Math.min(.05, reloj.getDelta());
    actual.update(dt, audio, reloj.elapsedTime);
    r.render(actual.scene, actual.cam);
    return r.domElement;
  },
  /* Cada canción nueva puede cambiar el ambiente de la escena */
  setTrack(clave) { if (actual && actual.onTrack && clave !== setTrackUlt) { setTrackUlt = clave; actual.onTrack(); } },
  /* La portada de la canción se pinta en el sol de la ciudad */
  setCover(url) {
    if (url === portadaUrl) return;
    portadaUrl = url;
    if (!url) { portadaTex = null; portadaSq = null; return; }
    const im = new Image(); im.crossOrigin = 'anonymous';
    im.onload = () => { if (portadaUrl === url) { portadaTex = texturaCircular(im); portadaSq = new THREE.Texture(im); portadaSq.colorSpace = THREE.SRGBColorSpace; portadaSq.needsUpdate = true; } };
    im.src = url;
  }
};
window.dispatchEvent(new Event('scenes-ready'));
