/* =============================================================================
   Los mundos alrededor de la pista.
   Cada mundo tiene su cielo, luz, niebla, climas posibles y un constructor
   que levanta el paisaje con instancias (miles de piezas, pocas llamadas).
   Más allá de lo que se ve de frente hay un "cinturón" lejano de detalle
   para que el horizonte nunca quede vacío, aunque mires de reojo.
============================================================================= */
import * as THREE from '../vendor/three.module.min.js';
import { MUNDOS2, CONSTRUIR2, marino } from './mundos2.js';
import {
  fachadaFabrica, fachadaCiudad, fachadaNoche, fachadaFutura, letrero, holograma, corteza, follaje, rayoLuz,
  planetaTex, anillosTex, roca, util
} from './texturas.js';

export const MUNDOS = {
  fabrica: {
    nombre: 'Fábrica al atardecer', alambre: '#a07a5a', suelo: 'fabrica', baseSuelo: '#9a6a4a',
    arriba: '#3a2c48', horizonte: '#f4a868', abajo: '#6a4a3a', sol: [.62, .1, -.78], solCol: '#ffb070', nubeCol: '#d8a088', nubes: .45,
    niebla: '#d09070', densidad: .0007, hemiA: '#ffc89a', hemiB: '#4a3428', luz: 2.4, hemi: 1.0, expo: 1.0,
    terreno: { base: -150, rugo: 50, borde: 460 }, roca: '#7a5a48', cima: '#c8a088', lampara: '#ffb050',
    climas: ['despejado', 'nublado', 'lluvia', 'tormenta']
  },
  ciudad: {
    nombre: 'Megaciudad', alambre: '#c8d2de', suelo: 'ciudad', baseSuelo: '#9aa2ae',
    arriba: '#3a78c0', horizonte: '#e2eefc', abajo: '#9aaabb', sol: [.35, .62, .5], solCol: '#fff4e0', nubeCol: '#ffffff', nubes: .55,
    niebla: '#d4e4f4', densidad: .00055, hemiA: '#dfeeff', hemiB: '#6a707a', luz: 2.2, hemi: .9, expo: .8,
    terreno: { base: -160, rugo: 20, borde: 520 }, roca: '#8a94a4', cima: '#f2f6fa', lampara: '#9fe0ff',
    climas: ['despejado', 'nublado', 'lluvia', 'niebla']
  },
  nocturna: {
    nombre: 'Ciudad nocturna', alambre: '#6a5a8a', suelo: 'noche', baseSuelo: '#2a2a34', noche: true,
    arriba: '#03040c', horizonte: '#40204e', abajo: '#0a0810', sol: [-.35, .5, -.6], solCol: '#a8c0ff', solTam: 2600, nubeCol: '#3a2a50', nubes: .3, estrellas: .7,
    niebla: '#24163a', densidad: .00062, hemiA: '#6070ff', hemiB: '#220a24', luz: .7, hemi: .45, expo: 1.15,
    terreno: { base: -150, rugo: 14, borde: 420 }, roca: '#2a2a38', cima: '#4a4a5a', lampara: '#ff4ad0',
    climas: ['despejado', 'lluvia', 'tormenta', 'niebla']
  },
  futurista: {
    nombre: 'Ciudad futurista', alambre: '#d8f0f4', suelo: 'futura', baseSuelo: '#d8e2e6',
    arriba: '#2a5a8a', horizonte: '#ffd8a8', abajo: '#b0c8d0', sol: [.2, .16, -.9], solCol: '#ffd0a0', nubeCol: '#ffe8d8', nubes: .35,
    niebla: '#ead8c8', densidad: .0005, hemiA: '#fff0e0', hemiB: '#7a8a90', luz: 2.4, hemi: 1.0, expo: .9,
    terreno: { base: -160, rugo: 16, borde: 500 }, roca: '#b8c4cc', cima: '#ffffff', lampara: '#2affe0',
    climas: ['despejado', 'niebla', 'lluvia']
  },
  bosque: {
    nombre: 'Bosque gigante', alambre: '#5ab83a', suelo: 'bosque', baseSuelo: '#4a6a32',
    arriba: '#4a8ac0', horizonte: '#cfe8d8', abajo: '#2a4028', sol: [-.42, .55, .6], solCol: '#fff0c8', nubeCol: '#f4fff8', nubes: .4,
    niebla: '#a8c8b0', densidad: .0008, hemiA: '#d8f0d0', hemiB: '#2a3a20', luz: 2.6, hemi: 1.2, expo: 1.0,
    terreno: { base: -165, rugo: 55, borde: 380 }, roca: '#6a7060', cima: '#ffffff', lampara: '#c8ff9a',
    climas: ['despejado', 'niebla', 'lluvia', 'nieve']
  },
  espacio: {
    nombre: 'Espacio', alambre: '#8aa0c8', suelo: null, baseSuelo: '#000', noche: true,
    arriba: '#000003', horizonte: '#03020a', abajo: '#000000', sol: [.55, .25, -.8], solCol: '#fff4e4', solTam: 1400, nubeCol: '#000', nubes: 0, estrellas: 1, nebulosa: 1,
    niebla: '#000000', densidad: .00002, hemiA: '#5a6aff', hemiB: '#100818', luz: 3.2, hemi: .3, expo: 1.05,
    terreno: null, lampara: '#7ab8ff',
    climas: ['despejado', 'meteoros']
  }
};
Object.assign(MUNDOS, MUNDOS2);

/* ======================= Remake: los 5 circuitos de Tubo GP =======================
   Cada uno tiene su propio trazado (pista.js · TRAZADOS), su estilo de tubo (vidrio, costillas,
   piso de rejilla con neón y chevrones iluminados) y usa como base el escenario de un mundo
   anterior. Los mundos viejos siguen definidos pero ya no se eligen. */
const basado = (base, extra) => Object.assign({}, MUNDOS[base], { base }, extra);
Object.assign(MUNDOS, {
  neo: basado('nocturna', {
    nombre: 'Neo City', trazado: 'neo', fondo: 'fondo-nocturna', lampara: '#2ad8ff',
    arriba: '#03050f', horizonte: '#3a1650', hemiA: '#5a78ff', hemiB: '#2a0a30', hemi: .55, luz: .8,
    estilo: { neon: '#2ad8ff', chev: '#ffc81a', chev2: '#ff2a3a', vidrio: '#4ab8ff', piso: '#1a1e26' }
  }),
  factory: basado('fabrica', {
    nombre: 'Factory Zone', trazado: 'factory', fondo: 'fondo-fabrica', noche: true, lampara: '#ff9a3a',
    arriba: '#06060c', horizonte: '#5a2414', abajo: '#140a08', solCol: '#ff8040', nubeCol: '#2a2230', nubes: .85, estrellas: 0,
    niebla: '#2a1610', densidad: .0007, hemiA: '#ff9a5a', hemiB: '#1a0c06', luz: 1.0, hemi: .5, expo: 1.1,
    climas: ['nublado', 'tormenta', 'lluvia'],
    estilo: { neon: '#ff8a2a', chev: '#ffc81a', chev2: '#ffc81a', vidrio: '#ffb070', piso: '#1e1a18' }
  }),
  underwater: basado('marino', {
    nombre: 'Underwater', trazado: 'underwater', lampara: '#4af0ff', submarino: true,
    agua: { nivel: 260, color: '#04305a', densidad: .0048 }, hemiA: '#5ac0f0', hemiB: '#06223c', luz: 1.2, hemi: .8, expo: 1.0,
    climas: ['despejado'],
    estilo: { neon: '#3af0ff', chev: '#ffd81a', chev2: '#e8faff', vidrio: '#6ad8ff', piso: '#18222c' }
  }),
  space: basado('espacio', {
    nombre: 'Space', trazado: 'space', lampara: '#7ab8ff',
    estilo: { neon: '#4ab8ff', chev: '#ff2a3a', chev2: '#ff4a2a', vidrio: '#8ac8ff', piso: '#161a24' }
  }),
  mega: basado('futurista', {
    nombre: 'Megastructure', trazado: 'mega', fondo: 'fondo-megaciudad', lampara: '#3affd8',
    arriba: '#16326e', horizonte: '#9ac4ec', abajo: '#2a3a5a', sol: [.3, .25, -.9], solCol: '#ffe8c8', nubeCol: '#e8f0ff', nubes: .6,
    niebla: '#8aa8d0', hemiA: '#cfe4ff', hemiB: '#3a4a60', luz: 2.0, hemi: .9, expo: .95,
    climas: ['despejado', 'nublado', 'niebla'],
    estilo: { neon: '#2affd0', chev: '#2affd0', chev2: '#7aff3a', vidrio: '#7ae8ff', piso: '#1a2028' }
  })
});
/* los circuitos de la 7.3 se conservan como «Clásicos» (con su trazado original) */
export const CLASICOS = ['fabrica', 'ciudad', 'nocturna', 'futurista', 'bosque', 'espacio', 'aero', 'aeronoche', 'evil', 'marino', 'montana'];
for (const k of CLASICOS) MUNDOS[k] = Object.assign({}, MUNDOS[k], { nombre: 'Clásico · ' + MUNDOS[k].nombre, clasico: true });
export const ORDEN_MUNDOS = ['neo', 'factory', 'underwater', 'space', 'mega', ...CLASICOS];

/* ======================= Constructores ======================= */
export const CONSTRUIR = {
  fabrica(K) {
    const { D, rnd } = K, g = new THREE.Group(), fac = fachadaFabrica();
    fac.map.repeat.set(2, 1); fac.emissiveMap.repeat.set(2, 1); fac.normalMap.repeat.set(2, 1);
    const matFab = new THREE.MeshStandardMaterial({ map: fac.map, normalMap: fac.normalMap, emissiveMap: fac.emissiveMap, emissive: 0xffa040, emissiveIntensity: 1.2, roughness: .8, metalness: .35 });
    const naves = K.lugares(Math.round(80 * D), 46, 1300, 70);
    const naveM = K.instancia(new THREE.BoxGeometry(1, 1, 1), matFab, naves, (d, o) => { d.w = rnd(60, 150); d.h = rnd(90, 210); d.p = rnd(50, 110); d.a = rnd(0, 3.14); o.position.set(d.x, d.y + d.h / 2 - 4, d.z); o.rotation.y = d.a; o.scale.set(d.w, d.h, d.p); });
    g.add(naveM);
    const techo = new THREE.CylinderGeometry(.5, .5, 1, 3, 1); techo.rotateZ(Math.PI / 2);
    g.add(K.instancia(techo, new THREE.MeshStandardMaterial({ color: 0x6a4a3a, roughness: .7, metalness: .5 }), naves, (d, o) => { o.position.set(d.x, d.y + d.h + 2, d.z); o.rotation.y = d.a; o.scale.set(d.w, 14, d.p * 1.1); }));
    // detalle de techos: ductos y extractores
    const ductos = []; naves.forEach(d => { for (let k = 0; k < 4; k++) ductos.push({ x: d.x + rnd(-d.w, d.w) * .35, z: d.z + rnd(-d.p, d.p) * .35, y: d.y + d.h + 6, a: d.a }); });
    g.add(K.instancia(new THREE.CylinderGeometry(1, 1, 1, 10), K.matMetal, ductos, (d, o) => { o.position.set(d.x, d.y + 6, d.z); o.scale.set(rnd(2, 4), rnd(8, 18), rnd(2, 4)); }));
    // chimeneas a rayas con humo
    const cv = util.lienzo(64, 256), x = cv.getContext('2d');
    for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#e8e2da' : '#b8322a'; x.fillRect(0, i * 32, 64, 32); }
    x.fillStyle = 'rgba(30,20,15,.6)'; x.fillRect(0, 0, 64, 18);
    const chim = K.lugares(Math.round(18 * D) + 4, 60, 1200, 120), matChim = new THREE.MeshStandardMaterial({ map: util.tex(cv), roughness: .7 });
    g.add(K.instancia(new THREE.CylinderGeometry(.7, 1, 1, 20), matChim, chim, (d, o) => { const h = rnd(300, 460), r = rnd(8, 13); d.top = new THREE.Vector3(d.x, d.y + h, d.z); o.position.set(d.x, d.y + h / 2, d.z); o.scale.set(r, h, r); }));
    const avisos = K.puntosLuz(chim.length, 12); chim.forEach((d, i) => avisos.pon(i, d.top.x, d.top.y + 4, d.top.z)); g.add(avisos.pts);
    const perfil = []; for (let i = 0; i <= 16; i++) { const t = i / 16; perfil.push(new THREE.Vector2(1 - Math.sin(t * Math.PI) * .32 + t * .05, t)); }
    const torres = K.lugares(Math.round(7 * D) + 2, 90, 1100, 200);
    g.add(K.instancia(new THREE.LatheGeometry(perfil, 36), new THREE.MeshStandardMaterial({ color: 0xc8beb4, roughness: .95, side: THREE.DoubleSide }), torres, (d, o) => { const r = rnd(45, 65), h = rnd(190, 260); d.top = new THREE.Vector3(d.x, d.y + h, d.z); o.position.set(d.x, d.y - 4, d.z); o.scale.set(r, h, r); }));
    const tanques = K.lugares(Math.round(26 * D), 40, 1200, 40);
    g.add(K.instancia(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshStandardMaterial({ color: 0xe0dcd4, roughness: .35, metalness: .6 }), tanques, (d, o) => { const r = rnd(10, 18); o.position.set(d.x, d.y + r * .9, d.z); o.scale.setScalar(r); }));
    // tuberías largas entre naves
    const tubos = K.lugares(Math.round(30 * D), 40, 1100, 30);
    g.add(K.instancia(new THREE.CylinderGeometry(1, 1, 1, 12).rotateZ(Math.PI / 2), K.matMetal, tubos, (d, o) => { o.position.set(d.x, d.y + rnd(10, 40), d.z); o.rotation.y = rnd(0, 3.14); o.scale.set(rnd(80, 200), 3, 3); }));
    const gruas = K.lugares(Math.round(9 * D) + 2, 70, 1000, 120), matG = new THREE.MeshStandardMaterial({ color: 0xe8b020, roughness: .6, metalness: .5 });
    const pat = [], vig = [];
    gruas.forEach(d => { const a = rnd(0, 3.14), h = rnd(160, 220), ca = Math.cos(a), sa = Math.sin(a); for (const s of [-1, 1]) pat.push({ x: d.x + ca * 30 * s, z: d.z + sa * 30 * s, y: d.y, h, a }); vig.push({ ...d, h, a }); });
    g.add(K.instancia(new THREE.BoxGeometry(1, 1, 1), matG, pat, (d, o) => { o.position.set(d.x, d.y + d.h / 2, d.z); o.rotation.y = d.a; o.scale.set(3, d.h, 3); }));
    g.add(K.instancia(new THREE.BoxGeometry(1, 1, 1), matG, vig, (d, o) => { o.position.set(d.x, d.y + d.h, d.z); o.rotation.y = -d.a; o.scale.set(4, 5, 90); }));
    // cinturón lejano de naves industriales
    const lejos = K.lugares(Math.round(140 * D), 0, 2300, 60, 1500);
    g.add(K.instancia(new THREE.BoxGeometry(1, 1, 1), matFab, lejos, (d, o) => { const h = rnd(60, 180); o.position.set(d.x, d.y + h / 2, d.z); o.scale.set(rnd(60, 140), h, rnd(60, 140)); }));
    const focos = [...chim, ...torres].map(d => d.top), humo = K.nubeHumo(Math.round(60 * D), 0xb8a8a0, .55);
    humo.forEach((s, i) => { s.userData = { f: focos[i % focos.length], v: rnd(0, 1) }; g.add(s); });
    g.userData.tick = (dt, au, t) => {
      matFab.emissiveIntensity = .8 + au.bass * 1.6 + au.pulse * 1.2;
      const on = (t % 1.4) < .7; chim.forEach((d, i) => avisos.color(i, '#ff3020', on ? 2 : 0)); avisos.listo();
      humo.forEach(s => {
        const u = s.userData; u.v += dt * (.05 + au.level * .06); if (u.v > 1) u.v -= 1;
        s.position.set(u.f.x + u.v * 90, u.f.y + u.v * 140, u.f.z + u.v * 30); s.scale.setScalar(20 + u.v * 110); s.material.opacity = .6 * (1 - u.v) * Math.min(1, u.v * 8);
      });
    };
    return g;
  },

  ciudad(K) { return ciudadGenerica(K, { estilos: [fachadaCiudad(0), fachadaCiudad(1)], emisivo: .5, rep: 3, n: 190, alturaExtra: 260 }); },

  nocturna(K) {
    const g = ciudadGenerica(K, { estilos: [fachadaNoche(0), fachadaNoche(1)], emisivo: 1.4, rep: 3, n: 210, alturaExtra: 300, noche: true });
    const { D, rnd } = K;
    // letreros de neón colgados de las torres
    const textos = ['RADIO', 'XP', 'NEON', 'HOTEL', 'BAR', 'MÚSICA', 'CAFÉ', 'TUBO'], colores = ['#ff3aa0', '#2affe0', '#ffd23a', '#7a5aff', '#ff6a2a'];
    const letreros = [];
    g.userData.torres.slice(0, Math.round(60 * D)).forEach((d, i) => {
      const tx = letrero(textos[i % textos.length], colores[i % colores.length]);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tx, toneMapped: false, color: new THREE.Color(2.2, 2.2, 2.2), side: THREE.DoubleSide }));
      const a = rnd(0, 6.28), h = rnd(.3, .7) * d.h;
      m.position.set(d.x + Math.cos(a) * (d.w * .62 + 1), d.y + h, d.z + Math.sin(a) * (d.w * .62 + 1)); m.rotation.y = -a + Math.PI / 2;
      m.scale.set(d.w * .25, d.w * 1.0, 1); m.userData.b = 1.6 + Math.random(); letreros.push(m); g.add(m);
    });
    // reflectores que barren el cielo
    const conoTex = rayoLuz(), reflectores = [];
    K.lugares(Math.round(10 * D) + 3, 80, 1200, 200).forEach((d, i) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(18, 2, 900, 16, 1, true).translate(0, 450, 0), new THREE.MeshBasicMaterial({ map: conoTex, color: i % 2 ? 0x9fd8ff : 0xffd0f0, transparent: true, opacity: .16, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
      m.position.set(d.x, d.y, d.z); m.userData.f = rnd(0, 6); reflectores.push(m); g.add(m);
    });
    const base = g.userData.tick;
    g.userData.tick = (dt, au, t, cl) => {
      base(dt, au, t, cl);
      letreros.forEach((m, i) => { const parp = (Math.sin(t * 7 + i * 3) > .96 && i % 5 === 0) ? .2 : 1; m.material.color.setScalar(m.userData.b * parp * (.8 + au.pulse * .9 + au.mid * .4)); });
      reflectores.forEach((m, i) => { m.rotation.z = Math.sin(t * .3 + m.userData.f) * .5; m.rotation.x = Math.cos(t * .25 + m.userData.f) * .4; m.material.opacity = .1 + au.bass * .12 + au.pulse * .08; });
    };
    return g;
  },

  futurista(K) {
    const { D, rnd } = K, g = new THREE.Group(), f = fachadaFutura();
    f.map.repeat.set(3, 4); f.emissiveMap.repeat.set(3, 4);
    const matT = new THREE.MeshPhysicalMaterial({ map: f.map, emissiveMap: f.emissiveMap, emissive: 0xffffff, emissiveIntensity: 1, metalness: .3, roughness: .2, clearcoat: .6, envMapIntensity: 1.2 });
    // agujas de perfiles curvos (3 variantes torneadas)
    const perfiles = [
      [[1, 0], [.8, .3], [.55, .55], [.6, .7], [.35, .85], [.05, 1]],
      [[1, 0], [1, .5], [.7, .6], [.7, .9], [.4, .95], [.02, 1]],
      [[.6, 0], [1, .25], [.5, .5], [.9, .7], [.3, .9], [.02, 1]]
    ];
    const sitios = K.lugares(Math.round(150 * D), 40, 1500, 44), torres = [];
    perfiles.forEach((pf, k) => {
      const geo = new THREE.LatheGeometry(pf.map(([r, y]) => new THREE.Vector2(r, y)), 32);
      const datos = sitios.filter((_, i) => i % 3 === k);
      g.add(K.instancia(geo, matT, datos, (d, o) => { d.h = rnd(180, 420) + K.sm(1300, 300, Math.hypot(d.x, d.z)) * 200; d.w = rnd(18, 34); o.position.set(d.x, d.y - 2, d.z); o.scale.set(d.w, d.h, d.w); }));
      torres.push(...datos);
    });
    // anillos flotantes alrededor de algunas agujas
    const anillos = torres.filter((_, i) => i % 4 === 0);
    const matA = new THREE.MeshStandardMaterial({ color: 0xf4f8fa, metalness: .6, roughness: .2, emissive: 0x2affe0, emissiveIntensity: .25 });
    const anillosM = K.instancia(new THREE.TorusGeometry(1, .08, 12, 64), matA, anillos, (d, o) => { o.position.set(d.x, d.y + d.h * rnd(.35, .7), d.z); o.rotation.x = Math.PI / 2 + rnd(-.2, .2); o.scale.setScalar(d.w * 1.8); });
    g.add(anillosM);
    // hologramas gigantes
    const holos = [];
    K.lugares(Math.round(12 * D) + 3, 70, 1100, 200).forEach((d, i) => {
      const col = i % 2 ? '#2affe0' : '#ff7ad8';
      const m = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshBasicMaterial({ map: holograma(col), transparent: true, opacity: .8, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false }));
      m.position.set(d.x, d.y + rnd(120, 220), d.z); m.userData.f = rnd(0, 6);
      const fig = new THREE.Mesh(new THREE.IcosahedronGeometry(22, 1), new THREE.MeshBasicMaterial({ color: col, wireframe: true, transparent: true, opacity: .7, blending: THREE.AdditiveBlending, toneMapped: false }));
      fig.position.copy(m.position).y += 70; holos.push({ m, fig }); g.add(m, fig);
    });
    // arcos de tren magnético
    const arcos = K.lugares(Math.round(10 * D) + 2, 60, 1200, 150);
    g.add(K.instancia(new THREE.TorusGeometry(1, .05, 10, 48, Math.PI), matA, arcos, (d, o) => { o.position.set(d.x, d.y, d.z); o.rotation.y = rnd(0, 3); o.scale.setScalar(rnd(60, 110)); }));
    // vehículos voladores (cápsulas) que circulan
    const NV = Math.round(70 * D), vehM = new THREE.InstancedMesh(new THREE.CapsuleGeometry(1.2, 4, 4, 10).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: .7, roughness: .2, emissive: 0x2affe0, emissiveIntensity: .4 }), NV);
    // tráfico aéreo: cada vehículo en una órbita que nunca cruza el tubo
    const veh = []; for (let i = 0, t = 0; veh.length < NV && t < NV * 30; t++, i++) { const v = { r: rnd(450, 1300), a: rnd(0, 6.28), y: rnd(-60, 140), v: rnd(.03, .07) * (i % 2 ? 1 : -1) }; if (K.orbitaLibre(v.r, v.y, 6, .85)) veh.push(v); }
    vehM.count = veh.length; vehM.userData.libre = true;
    vehM.frustumCulled = false; g.add(vehM);
    const luces = K.puntosLuz(NV, 7); veh.forEach((v, i) => luces.color(i, i % 2 ? '#2affe0' : '#ff7ad8', 1.6)); g.add(luces.pts);
    // cinturón lejano
    const lejos = K.lugares(Math.round(120 * D), 0, 2300, 60, 1500);
    g.add(K.instancia(new THREE.LatheGeometry(perfiles[0].map(([r, y]) => new THREE.Vector2(r, y)), 12), matT, lejos, (d, o) => { const h = rnd(150, 380); o.position.set(d.x, d.y, d.z); o.scale.set(rnd(20, 40), h, rnd(20, 40)); }));
    const dm = new THREE.Object3D();
    g.userData.tick = (dt, au, t) => {
      matT.emissiveIntensity = .6 + au.bass * 1.2 + au.pulse * .8; matA.emissiveIntensity = .2 + au.pulse * 1.5;
      holos.forEach((h, i) => { h.m.rotation.y = t * .3 + h.m.userData.f; h.fig.rotation.set(t * .4, t * .6, 0); h.fig.scale.setScalar(1 + au.bass * .6); h.m.material.opacity = .45 + au.treble * .6; });
      veh.forEach((v, i) => {
        v.a += v.v * dt * (1 + au.level); const x = Math.cos(v.a) * v.r, z = Math.sin(v.a) * v.r * .85;
        dm.position.set(x, v.y, z); dm.lookAt(Math.cos(v.a + v.v) * v.r, v.y, Math.sin(v.a + v.v) * v.r * .85); dm.updateMatrix(); vehM.setMatrixAt(i, dm.matrix); luces.pon(i, x, v.y, z);
      });
      vehM.instanceMatrix.needsUpdate = true; luces.listo();
    };
    return g;
  },

  bosque(K) {
    const { D, rnd } = K, g = new THREE.Group(), co = corteza();
    co.map.repeat.set(4, 6); co.normalMap.repeat.set(4, 6);
    const matT = new THREE.MeshStandardMaterial({ map: co.map, normalMap: co.normalMap, normalScale: new THREE.Vector2(1.6, 1.6), roughness: .95 });
    const tronco = new THREE.CylinderGeometry(.6, 1, 1, 24, 12);
    { const p = tronco.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), y = p.getY(i), k = 1 + Math.sin(a * 5 + y * 3) * .06 + Math.sin(a * 2 - y * 5) * .05 + Math.sin(a * 11) * .02; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } tronco.computeVertexNormals(); }
    const arboles = K.lugares(Math.round(70 * D) + 10, 34, 1500, 60);
    g.add(K.instancia(tronco, matT, arboles, (d, o) => { d.h = rnd(380, 520); d.r = rnd(11, 22); o.position.set(d.x, d.y + d.h / 2 - 10, d.z); o.rotation.y = rnd(0, 6); o.scale.set(d.r, d.h, d.r); }));
    const raices = []; arboles.forEach(d => { for (let k = 0; k < 6; k++) raices.push({ ...d, a: k / 6 * 6.28 + rnd(0, .8) }); });
    g.add(K.instancia(new THREE.ConeGeometry(1, 1, 8), matT, raices, (d, o) => { o.position.set(d.x + Math.cos(d.a) * d.r * 1.1, d.y + d.r * .6, d.z + Math.sin(d.a) * d.r * 1.1); o.rotation.set(0, -d.a, 0); o.rotateZ(Math.PI / 2 + .9); o.scale.set(d.r * .5, d.r * 2.6, d.r * .5); }));
    const ramas = []; arboles.forEach(d => { for (let k = 0; k < 5; k++) ramas.push({ ...d, a: rnd(0, 6.28), hh: d.h * rnd(.5, .88) }); });
    g.add(K.instancia(new THREE.CylinderGeometry(.5, 1, 1, 10), matT, ramas, (d, o) => { o.position.set(d.x + Math.cos(d.a) * d.r * 2.2, d.y + d.hh, d.z + Math.sin(d.a) * d.r * 2.2); o.rotation.set(0, -d.a, 0); o.rotateZ(-1.1); o.scale.set(d.r * .3, d.r * 5, d.r * .3); }));
    const hoja = follaje(); hoja.repeat.set(3, 2);
    const copaGeo = new THREE.IcosahedronGeometry(1, 2);
    { const p = copaGeo.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 1 + (K.r2(v.x * 3 + 9, v.z * 3 + v.y * 2) - .5) * .55; p.setXYZ(i, v.x * k, v.y * k * .7, v.z * k); } copaGeo.computeVertexNormals(); }
    const matC = new THREE.MeshStandardMaterial({ map: hoja, roughness: .9, flatShading: true });
    const copas = []; arboles.forEach(d => { for (let k = 0; k < 8; k++) { const a = rnd(0, 6.28), rr = rnd(0, d.r * 4); copas.push({ x: d.x + Math.cos(a) * rr, z: d.z + Math.sin(a) * rr, y: d.y + d.h * rnd(.72, 1.0), s: d.r * rnd(3.5, 6) }); } });
    const copasM = K.instancia(copaGeo, matC, copas, (d, o) => { o.position.set(d.x, d.y, d.z); o.rotation.y = rnd(0, 6); o.scale.setScalar(d.s); });
    const kc = new THREE.Color(); copas.forEach((d, i) => { kc.setHSL(.24 + rnd(-.04, .05), rnd(.35, .6), rnd(.32, .5)); copasM.setColorAt(i, kc); });
    copasM.castShadow = true; g.add(K.partir(copasM));
    // helechos y arbustos al pie de los árboles
    const arbustos = K.lugares(Math.round(260 * D), 20, 1400, 0);
    const arbM = K.instancia(new THREE.IcosahedronGeometry(1, 1), matC, arbustos, (d, o) => { o.position.set(d.x, d.y + 4, d.z); o.scale.set(rnd(8, 18), rnd(5, 10), rnd(8, 18)); });
    arbustos.forEach((d, i) => { kc.setHSL(.26 + rnd(-.05, .05), .5, rnd(.25, .4)); arbM.setColorAt(i, kc); }); g.add(arbM);
    // bosque lejano (copas bajas en el horizonte)
    const lejos = K.lugares(Math.round(220 * D), 0, 2300, 40, 1500);
    const lejM = K.instancia(new THREE.IcosahedronGeometry(1, 1), matC, lejos, (d, o) => { const s = rnd(40, 90); o.position.set(d.x, d.y + s * .6, d.z); o.scale.set(s, s * .9, s); });
    lejos.forEach((d, i) => { kc.setHSL(.27, .4, rnd(.25, .38)); lejM.setColorAt(i, kc); }); g.add(lejM);
    const ray = rayoLuz(), rayos = [];
    for (let i = 0; i < Math.round(30 * D); i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: ray, color: 0xfff4d0, transparent: true, opacity: .35, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
      const d = arboles[i % arboles.length], a = rnd(0, 6.28);
      m.position.set(d.x + Math.cos(a) * rnd(40, 120), d.y + 160, d.z + Math.sin(a) * rnd(40, 120)); m.scale.set(rnd(20, 45), 420, 1);
      m.rotation.set(0, rnd(0, 6), -.25); m.userData.b = rnd(.2, .4); rayos.push(m); g.add(m);
    }
    const bruma = K.nubeHumo(Math.round(30 * D), 0xe8f4ec, .35);
    bruma.forEach(s => { const a = rnd(0, 6.28), r = rnd(100, 1300); s.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); s.position.y = K.alturaSuelo(s.position.x, s.position.z) + rnd(10, 50); s.scale.set(rnd(200, 360), rnd(60, 110), 1); g.add(s); });
    const NS = Math.round(600 * D), esp = new THREE.BufferGeometry(), ep = new Float32Array(NS * 3);
    for (let i = 0; i < NS; i++) { ep[i * 3] = rnd(-300, 300); ep[i * 3 + 1] = rnd(-80, 80); ep[i * 3 + 2] = rnd(-300, 300); }
    esp.setAttribute('position', new THREE.BufferAttribute(ep, 3));
    const esporas = new THREE.Points(esp, new THREE.PointsMaterial({ size: 1.6, map: K.brillo, color: 0xfff0a0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    esporas.frustumCulled = false; g.add(esporas);
    g.userData.tick = (dt, au, t, cl) => {
      const sol = cl === 'despejado' ? 1 : .35;
      rayos.forEach((m, i) => { m.material.opacity = sol * m.userData.b * (.6 + au.treble * 1.2 + au.pulse * .6) * (.8 + Math.sin(t * .5 + i) * .2); });
      esporas.rotation.y += dt * (.01 + au.level * .03); esporas.position.copy(K.cam.position);
      matC.emissive.setRGB(.05, .12, .02).multiplyScalar(au.pulse * 2);
    };
    return g;
  },

  espacio(K) {
    const { D, rnd } = K, g = new THREE.Group();
    // planeta gigante con atmósfera y anillos
    const planeta = new THREE.Mesh(new THREE.SphereGeometry(700, 96, 64), new THREE.MeshStandardMaterial({ map: planetaTex(), roughness: .9 }));
    planeta.position.set(-1500, 300, -2000); planeta.rotation.z = .3; g.add(planeta);
    const atm = new THREE.Mesh(new THREE.SphereGeometry(745, 64, 48), new THREE.ShaderMaterial({
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.BackSide,
      uniforms: { col: { value: new THREE.Color(0xffb880) } },
      vertexShader: `varying vec3 vN, vV; void main(){ vec4 w = modelMatrix * vec4(position,1.); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform vec3 col; varying vec3 vN, vV; void main(){ float f = pow(1. - abs(dot(vN, vV)), 3.); gl_FragColor = vec4(col * f * 1.6, f); }`
    }));
    atm.position.copy(planeta.position); g.add(atm);
    const ani = new THREE.Mesh(new THREE.RingGeometry(900, 1500, 160, 1), new THREE.MeshStandardMaterial({ map: anillosTex(), transparent: true, side: THREE.DoubleSide, roughness: 1, depthWrite: false }));
    { const p = ani.geometry.attributes.position, uv = ani.geometry.attributes.uv; for (let i = 0; i < p.count; i++) { const r = Math.hypot(p.getX(i), p.getY(i)); uv.setXY(i, (r - 900) / 600, .5); } }
    ani.position.copy(planeta.position); ani.rotation.set(-1.25, .2, .3); g.add(ani);
    // luna pequeña
    const luna = new THREE.Mesh(new THREE.SphereGeometry(120, 48, 32), new THREE.MeshStandardMaterial({ map: roca().map, normalMap: roca().normalMap, roughness: 1 }));
    luna.position.set(1800, 600, -1200); g.add(luna);
    // cinturón de asteroides
    const r = roca(); r.map.repeat.set(2, 2); r.normalMap.repeat.set(2, 2);
    const matR = new THREE.MeshStandardMaterial({ map: r.map, normalMap: r.normalMap, normalScale: new THREE.Vector2(2, 2), roughness: .95, flatShading: false });
    const geos = [1, 2].map(det => { const gg = new THREE.IcosahedronGeometry(1, det + 1), p = gg.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = .7 + K.r2(v.x * 2 + det * 9, v.y * 2 + v.z * 3) * .6; p.setXYZ(i, v.x * k, v.y * k * .8, v.z * k); } gg.computeVertexNormals(); return gg; });
    const asteroides = new THREE.Group(), datos = [];
    for (let i = 0; i < Math.round(420 * D); i++) { const a = rnd(0, 6.28), rr = rnd(250, 1600); const d = { x: Math.cos(a) * rr, z: Math.sin(a) * rr * .8, y: rnd(-260, 200), s: Math.pow(Math.random(), 3) * 40 + 3 }; if (K.orbitaLibre(Math.hypot(d.x, d.z), d.y, d.s * 1.3 + 2)) datos.push(d); }   // el cinturón gira: toda su órbita debe quedar libre
    geos.forEach((gg, k) => { asteroides.add(K.instancia(gg, matR, datos.filter((_, i) => i % 2 === k), (d, o) => { o.position.set(d.x, d.y, d.z); o.rotation.set(rnd(0, 6), rnd(0, 6), rnd(0, 6)); o.scale.setScalar(d.s); })); });
    g.add(asteroides);
    // estación espacial que gira
    const est = new THREE.Group(), mm = K.matMetal;
    est.add(new THREE.Mesh(new THREE.TorusGeometry(160, 14, 24, 96), new THREE.MeshStandardMaterial({ color: 0xd8dce4, metalness: .7, roughness: .3, emissive: 0x7ab8ff, emissiveIntensity: .15 })));
    for (let i = 0; i < 6; i++) { const r2 = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 320, 12), mm); r2.rotation.z = i / 6 * Math.PI; est.add(r2); }
    est.add(new THREE.Mesh(new THREE.CylinderGeometry(30, 30, 120, 32), mm));
    const ventanas = K.puntosLuz(48, 9); for (let i = 0; i < 48; i++) { const a = i / 48 * 6.28; ventanas.pon(i, Math.cos(a) * 160, Math.sin(a) * 160, 14); } est.add(ventanas.pts);
    est.position.set(900, 250, 900); est.rotation.x = 1.1; g.add(est);
    g.userData.tick = (dt, au, t) => {
      asteroides.rotation.y += dt * .004; est.rotation.z += dt * .06; planeta.rotation.y += dt * .004;
      for (let i = 0; i < 48; i++) ventanas.color(i, '#bfe4ff', (((i + Math.floor(t * 6)) % 8) !== 0 || au.pulse > .5) ? 1.8 : 0); ventanas.listo();
    };
    g.userData.sinSuelo = true;
    return g;
  }
};

/* ciudad de día o de noche: torres con fachadas, remates, antenas, tráfico aéreo y skyline lejano */
function ciudadGenerica(K, o) {
  const { D, rnd } = K, g = new THREE.Group();
  const mats = o.estilos.map(e => {
    e.map.repeat.set(1, o.rep); e.emissiveMap.repeat.set(1, o.rep); if (e.ormMap) e.ormMap.repeat.set(1, o.rep);
    return new THREE.MeshStandardMaterial({ map: e.map, emissiveMap: e.emissiveMap, emissive: 0xffffff, emissiveIntensity: o.emisivo, roughnessMap: e.ormMap || null, metalnessMap: e.ormMap || null, roughness: 1, metalness: e.ormMap ? 1 : .2, envMapIntensity: 1.3 });
  });
  const sitios = K.lugares(Math.round(o.n * D), 38, 1500, 34);
  const A = sitios.filter((_, i) => i % 2 === 0), B = sitios.filter((_, i) => i % 2 === 1);
  const alto = d => rnd(120, 300) + K.sm(1300, 300, Math.hypot(d.x, d.z)) * rnd(60, o.alturaExtra);
  g.add(K.instancia(new THREE.BoxGeometry(1, 1, 1), mats[0], A, (d, ob) => { d.h = alto(d); d.w = rnd(26, 48); ob.position.set(d.x, d.y + d.h / 2, d.z); ob.rotation.y = rnd(0, 1.5); ob.scale.set(d.w, d.h, d.w * rnd(.7, 1.3)); }));
  g.add(K.instancia(new THREE.CylinderGeometry(1, 1, 1, 32), mats[1], B, (d, ob) => { d.h = alto(d); d.w = rnd(16, 26); ob.position.set(d.x, d.y + d.h / 2, d.z); ob.scale.set(d.w, d.h, d.w); }));
  const remates = A.filter((_, i) => i % 3 === 0);
  g.add(K.instancia(new THREE.BoxGeometry(1, 1, 1), mats[1], remates, (d, ob) => { const h = d.h * .25; ob.position.set(d.x, d.y + d.h + h / 2, d.z); ob.scale.set(d.w * .55, h, d.w * .55); d.h2 = d.h + h; }));
  // equipos en las azoteas (lo que se ve desde la pasada aérea)
  const azoteas = []; A.forEach(d => { for (let k = 0; k < 3; k++) azoteas.push({ x: d.x + rnd(-.3, .3) * d.w, z: d.z + rnd(-.3, .3) * d.w, y: d.y + (d.h2 || d.h) }); });
  g.add(K.instancia(new THREE.BoxGeometry(1, 1, 1), K.matMetal, azoteas, (d, ob) => { ob.position.set(d.x, d.y + 2, d.z); ob.scale.set(rnd(3, 7), rnd(2, 5), rnd(3, 7)); }));
  const antenas = sitios.filter(d => d.h > 250);
  g.add(K.instancia(new THREE.CylinderGeometry(.5, 1, 1, 8), new THREE.MeshStandardMaterial({ color: 0xd0d6de, metalness: .8, roughness: .3 }), antenas, (d, ob) => { const top = d.h2 || d.h; ob.position.set(d.x, d.y + top + 30, d.z); ob.scale.set(1.2, 60, 1.2); d.punta = new THREE.Vector3(d.x, d.y + top + 62, d.z); }));
  const balizas = K.puntosLuz(antenas.length, 14); antenas.forEach((d, i) => balizas.pon(i, d.punta.x, d.punta.y, d.punta.z)); g.add(balizas.pts);
  const NA = Math.round((o.noche ? 160 : 90) * D), autos = K.puntosLuz(NA, o.noche ? 7 : 5), au0 = [];
  for (let i = 0; i < NA; i++) { au0.push({ r: rnd(500, 1300), a: rnd(0, 6.28), y: rnd(-40, 160), v: rnd(.02, .06) * (i % 2 ? 1 : -1) }); autos.color(i, i % 3 ? '#fff0c0' : '#ff6040', 1.5); }
  g.add(autos.pts);
  // skyline lejano: más torres después de la niebla, para que el horizonte nunca quede vacío
  const lejos = K.lugares(Math.round(260 * D), 0, 2400, 40, 1500);
  g.add(K.instancia(new THREE.BoxGeometry(1, 1, 1), mats[0], lejos, (d, ob) => { const h = rnd(140, 420); ob.position.set(d.x, d.y + h / 2, d.z); ob.scale.set(rnd(30, 60), h, rnd(30, 60)); }));
  g.userData.torres = sitios;
  g.userData.tick = (dt, au, t) => {
    mats.forEach(m => { m.emissiveIntensity = o.emisivo * (.7 + au.bass * .9 + au.pulse * .6); });
    const on = (t * 1.2 % 1) < .5 || au.pulse > .5; antenas.forEach((d, i) => balizas.color(i, '#ff3040', on ? 2 : 0)); balizas.listo();
    au0.forEach((u, i) => { u.a += u.v * dt * (1 + au.level); autos.pon(i, Math.cos(u.a) * u.r, u.y, Math.sin(u.a) * u.r * .85); }); autos.listo();
  };
  return g;
}
Object.assign(CONSTRUIR, CONSTRUIR2);
/* escenarios de los 5 circuitos nuevos */
Object.assign(CONSTRUIR, {
  neo: K => CONSTRUIR.nocturna(K),
  factory: K => CONSTRUIR.fabrica(K),
  space: K => CONSTRUIR.espacio(K),
  mega: K => CONSTRUIR.futurista(K),
  // el fondo marino completo: sin la superficie ni las islas (toda la pista va bajo el agua)
  underwater: K => {
    const g = marino(K, MUNDOS.underwater), N = MUNDOS.underwater.agua.nivel;
    for (const c of g.children.slice()) {
      if (!c.geometry) continue;
      if (c.isInstancedMesh) c.computeBoundingSphere(); else if (!c.geometry.boundingSphere) c.geometry.computeBoundingSphere();
      const bs = c.isInstancedMesh ? c.boundingSphere : c.geometry.boundingSphere, y = (bs ? bs.center.y : 0) + c.position.y;
      if (y > N - 60) g.remove(c);
    }
    return g;
  }
});
