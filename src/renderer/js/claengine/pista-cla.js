/* =============================================================================
   ClaEngineMobile · Tubo GrandPrix Alter
   Motor gráfico propio, estilo PlayStation 2, pensado para teléfonos.

   Qué reutiliza de Tubo GP (Claudengine 2.0), copiado tal cual:
   - Los trazados de los circuitos (curvas, subidas, tirabuzones).
   - La carrera: física, rivales, rebases, booster, Lock On, posiciones y cámaras.
   Qué es propio de ClaEngineMobile (nada de esto pasa por Claudengine):
   - La pista: piso, bordillos y costillas, en 24 trozos de UNA pieza cada uno.
   - El escenario: figuras simples juntas por sector (8 dibujos para todo).
   - Luz pintada en los colores de cada vértice; sin sombras, reflejos ni efectos.
   - Cielo de degradado, neblina y un solo atlas de texturas de 256 px.
   - Naves en una sola pieza con sombra pintada.
   Tubo GP original sigue en pista.js sin cambios.
============================================================================= */
import * as THREE from '../../vendor/three.module.min.js';
import { MUNDOS, ORDEN_MUNDOS } from '../mundos.js';
import { TRAZADOS } from '../pista.js';
import { crearNave, animarNave, DISENOS, toberasMundo, INFO, VARIANTES, navesSinModelos } from '../naves.js';
import { crearCielo, crearEstrellas, crearTubo, crearEscenario, crearPilares } from './mundo-cla.js';
import { navePS2, manchaNave } from './naves-cla.js';
import { crearSonidoNaves } from '../sonido-naves.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = s => { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const azar = sem => () => { sem = (sem * 1664525 + 1013904223) >>> 0; return sem / 4294967296; };
const valido = m => ORDEN_MUNDOS.includes(m);
// tipo de escenario de cada mundo (los del remake usan el de su mundo base)
const TIPO = { neo: 'nocturna', factory: 'fabrica', underwater: 'marino', space: 'espacio', mega: 'futurista' };
const tipoDe = n => { const M = MUNDOS[n]; return TIPO[n] || M.base || n; };
// colores de la pista para los mundos que no traen estilo (los Clásicos)
const estiloDe = M => M.estilo || { neon: M.lampara || '#2ad8ff', chev: '#ffc81a', chev2: '#ff2a3a', vidrio: '#8ac8ff', piso: M.noche ? '#20242c' : '#3a3e46' };

export function crearPistaCla(ctx) {
  const { c, Q } = ctx;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(72, 16 / 9, .2, 1500);
  const D = Q.densidad, SEG = Q.seg, R = 7;
  const BANDA = (.66 - .5) * Math.PI * 2;                       // medio ancho del piso (en radianes)


  /* ---------- El circuito (igual que Tubo GP) ---------- */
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

  /* rejilla con puntos del centro del tubo (la usan las cámaras para no salirse del tubo) */
  const CELDA = 40, rejilla = new Map();
  {
    const n = Math.ceil(L / 3);
    for (let i = 0; i < n; i++) {
      const p = curva.getPointAt(i / n), k = Math.floor(p.x / CELDA) + ',' + Math.floor(p.y / CELDA) + ',' + Math.floor(p.z / CELDA);
      let c = rejilla.get(k); if (!c) rejilla.set(k, c = []); c.push(p);
    }
  }

  /* ======================= ClaEngineMobile: luces, cielo y pista ======================= */
  // sólo dos luces (para las naves); la pista y el escenario traen su luz pintada
  const sol = new THREE.DirectionalLight(0xffffff, 1.6); sol.position.set(.4, 1, .3); scene.add(sol);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1.1); scene.add(hemi);
  scene.fog = new THREE.FogExp2(0x000000, .004);
  const cielo = crearCielo(); scene.add(cielo);
  const estrellas = crearEstrellas(); estrellas.visible = false; scene.add(estrellas);
  const pistaInfo = { SEG, R, BANDA, L, marco: u => { marco(u); return { P: P.clone(), Nn: Nn.clone(), Bn: Bn.clone(), Tg: Tg.clone() }; } };
  const bbox = new THREE.Box3(); for (let i = 0; i < 64; i++) bbox.expandByPoint(curva.getPointAt(i / 64));
  const sueloY = bbox.min.y - R - 60;
  let tubo = null, pilares = null;


  /* ---------- Las naves (misma lógica que Tubo GP; dibujo de ClaEngineMobile) ---------- */
  const TOTAL = Q.naves;
  const navesK = { sprite: ctx.sprite, brillo: ctx.brillo };
  const miNave = (ctx.pref && DISENOS.includes(ctx.pref().nave)) ? ctx.pref().nave : DISENOS[0];
  const NUMS = [3, 12, 21, 5, 44, 9, 18, 31, 27, 63, 77, 88];
  const flota = [{ d: miNave, alt: null }];
  DISENOS.filter(d => d !== miNave).forEach(d => flota.push({ d, alt: null }));
  for (const d of DISENOS.slice().sort(() => Math.random() - .5)) { if (flota.length >= TOTAL) break; flota.push({ d, alt: VARIANTES[d] }); }
  flota.length = Math.min(flota.length, TOTAL);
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
    d.angMax = BANDA - (d.hw + .45) / R;
  }
  const alturaNave = (n, giro = 0) => { const d = n.userData; return d.hb + .22 + d.hw * d.hw / (2 * R) + d.hw * Math.abs(Math.sin(giro)) + .06; };
  // las naves hechas por código (sin modelos .glb) mientras llegan los modelos nuevos
  navesSinModelos(true);
  const naves = flota.map((f, i) => {
    const n = crearNave(f.d, i, NUMS[i % NUMS.length], navesK, f.alt ? f.alt.colores : null, false);
    if (i !== 0) n.userData.cuerpo.scale.setScalar(.85);
    scene.add(n); medir(n); navePS2(n, i === 0); manchaNave(n);
    const inf = INFO[f.d];
    return {
      nave: n, yo: i === 0, i, nombre: f.alt ? f.alt.nombre : inf.nombre, num: f.alt ? f.alt.num : inf.num, color: n.userData.color,
      s: 0, v: 70, a: 0, va: 0, aObj: 0, giro: 0, deriva: 0, alcance: 0,
      ritmo: 1, base: 1, fase: Math.random() * 6, carril: 0,
      energia: Math.random() * .6, cargas: 0, turbo: 0, enfr: rnd(2, 6), lento: 0, rebase: 0, ladoRebase: 0,
      choqueT: 0, cinta: null, lock: null
    };
  });
  navesSinModelos(false);
  const yo = naves[0], jugador = yo.nave, rivales = naves.slice(1);
  const sonido = crearSonidoNaves(), sonNaves = naves.map((n, i) => ({ id: i, yo: n === yo, diseno: '', vel: 0, turbo: 0, pos: new THREE.Vector3() }));

  /* sin efectos: explosiones, chispas y estelas no se dibujan (la carrera sigue igual) */
  const nada = () => {};
  const explotar = nada, chocar = nada, chispazo = nada, boostEn = nada, flash = nada;
  const chispas = { emitir: nada, update: nada };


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

  /* ---------- Lock On: la misma regla; el haz es una línea sencilla ---------- */
  const COL_LOCK = { busca: new THREE.Color('#ffd21a'), fija: new THREE.Color('#2aff6a'), roba: new THREE.Color('#ff2a2a'), reves: new THREE.Color('#2ad8ff') };
  function crearLock() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    const linea = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xffffff, fog: false })); linea.frustumCulled = false; linea.visible = false; scene.add(linea);
    const a0 = new THREE.Vector3(), a1 = new THREE.Vector3();
    const L0 = {
      activo: false, de: null, a: null, t: 0, fase: 'busca', fuerza: 0,
      empezar(de, a) { L0.activo = true; L0.de = de; L0.a = a; L0.t = 0; L0.fase = 'busca'; L0.fuerza = 0; de.lock = L0; },
      fin() { L0._congelar = false; if (L0.de && L0.de.lock === L0) L0.de.lock = null; L0.activo = false; L0.de = L0.a = null; linea.visible = false; },
      dibujar() {
        const A = L0.fase === 'reves' ? L0.a : L0.de, B = L0.fase === 'reves' ? L0.de : L0.a;
        a0.copy(A.nave.position); a1.copy(B.nave.position);
        g.attributes.position.setXYZ(0, a0.x, a0.y, a0.z); g.attributes.position.setXYZ(1, a1.x, a1.y, a1.z); g.attributes.position.needsUpdate = true;
        linea.material.color.copy(COL_LOCK[L0.fase] || COL_LOCK.busca); linea.visible = true;
      }
    };
    return L0;
  }
  const locks = Array.from({ length: 4 }, crearLock);
  nuevaCarrera('inicio');

  /* ======================= Mundo ======================= */
  let mundo = '', M = null, climaAct = 'despejado', escenario = null, rearmar = null;
  const colTema = new THREE.Color(c[0]);
  function ponerMundo(nombre, climaPref) {
    if (mundo && MUNDOS[nombre].trazado !== M.trazado) { rearmar = { mundo: nombre, clima: climaPref }; return; }
    mundo = nombre; M = MUNDOS[nombre]; climaAct = 'despejado';
    const est = estiloDe(M);
    // cielo, neblina y luces (para las naves)
    cielo.userData.pintar(M.arriba, M.horizonte, M.abajo);
    const espacio = tipoDe(nombre) === 'espacio';
    estrellas.visible = !!(M.estrellas || espacio || M.noche);
    scene.fog.color.set(M.submarino ? '#0a3a5a' : M.niebla);
    scene.fog.density = Math.max(espacio ? .0018 : .0032, (M.densidad || .001) * (M.submarino ? 1.4 : 3));
    scene.background = M.submarino ? new THREE.Color('#0a3a5a') : null; cielo.visible = !M.submarino;
    sol.color.set(M.solCol || '#ffffff'); sol.intensity = Math.min(2.2, (M.luz || 1.5) * .8);
    hemi.color.set(M.hemiA || '#ffffff'); hemi.groundColor.set(M.hemiB || '#444444'); hemi.intensity = Math.max(.6, (M.hemi || 1) * 1.2);
    // pista y escenario propios de ClaEngineMobile (se rehacen al cambiar de mundo)
    for (const o of [tubo, pilares, escenario]) if (o) { scene.remove(o); o.traverse(x => { if (x.geometry) x.geometry.dispose(); if (x.material) x.material.dispose(); }); }
    tubo = crearTubo(pistaInfo, Object.assign({ metal: M.noche ? '#4a5060' : '#8a909a' }, est)); scene.add(tubo);
    const tipo = tipoDe(nombre);
    escenario = crearEscenario(tipo, M, { lejos: lejosDePista, bbox, sueloY, densidad: D }); scene.add(escenario);
    pilares = tipo !== 'espacio' ? crearPilares(pistaInfo, sueloY, M.noche ? '#3a3e48' : '#6a707a') : null; if (pilares) scene.add(pilares);
  }
  function siguienteMundo() {
    const p = ctx.pref ? ctx.pref() : {};
    const nombre = valido(p.mundo) ? p.mundo : ORDEN_MUNDOS[(ORDEN_MUNDOS.indexOf(mundo) + 1) % ORDEN_MUNDOS.length];
    ponerMundo(nombre, p.clima);
  }
  ponerMundo(mundo0, ctx.climaInicial || pref0.clima);


  /* ======================= Cámara y física (igual que Tubo GP) ======================= */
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


  /* ======================= Lo que ve el reproductor ======================= */
  return {
    scene, cam, tono: true, bloom: null, lente, carrera, sinEfectos: true, maxAncho: 854, claEngine: true,
    setColores(cs) { colTema.set(cs[0]); },
    get expo() { return M.expo || 1; }, get mundoClave() { return mundo; }, get mundo() { return M.nombre; }, get clima() { return climaAct; },
    turbo() { turboYa = true; },
    set vitrina(v) { vitrina = v; }, get vitrina() { return vitrina; },
    set toma(i) { ponerToma(typeof i === 'string' ? i : ORDEN_TOMAS[i % ORDEN_TOMAS.length]); },
    get toma() { return toma + ':' + enToma.toFixed(1); },
    get tomas() { return ORDEN_TOMAS.slice(); },
    onTrack(n) { if (valido(n)) ponerMundo(n, ctx.pref ? ctx.pref().clima : 'auto'); else siguienteMundo(); nuevaCarrera(n || Math.random()); },
    irMundo(n, cl) { ponerMundo(valido(n) ? n : mundo, cl || 'auto'); },
    plano: (() => {
      const N = 160, pt = []; for (let i = 0; i < N; i++) { const q = curva.getPointAt(i / N); pt.push([q.x, q.z]); }
      const xs = pt.map(p => p[0]), zs = pt.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
      const rot = x1 - x0 > z1 - z0, w = rot ? z1 - z0 : x1 - x0, h = rot ? x1 - x0 : z1 - z0, k = Math.min(84 / w, 124 / h);
      return 'M' + pt.map(([x, z]) => { const a = rot ? z - z0 : x - x0, b = rot ? x - x0 : z - z0; return (8 + (84 - w * k) / 2 + a * k).toFixed(1) + ' ' + (8 + (124 - h * k) / 2 + b * k).toFixed(1); }).join(' L') + ' Z';
    })(),
    get rearmar() { return rearmar; }, get trazado() { return M.trazado; }, trazadoDe(n) { return MUNDOS[n] ? MUNDOS[n].trazado : M.trazado; },
    reiniciar(cl) { nuevaCarrera(cl || Math.random()); },
    _irA(uu) { const ds = uu * L - (((yo.s % L) + L) % L); naves.forEach(n => { n.s += ds; }); },
    _boost() { yo.cargas = Math.max(1, yo.cargas); disparar(yo, jugador.up.clone().negate()); },
    get _carrera() { return naves.slice().sort((a, b) => b.s - a.s).map(n => [n.nombre, Math.round(n.s - yo.s), +n.a.toFixed(2), Math.round(n.v), n.cargas].join(' ')); },
    dispose() { sonido.detener(); },
    update(dt, au, t) {
      const f = au.prog || 0;
      if (f < fUlt - .2) nuevaCarrera(au.clave || Math.random());
      fUlt = f;
      const pasos = Math.min(4, Math.ceil(dt / (1 / 60)));
      for (let k = 0; k < pasos; k++) fisica(dt / pasos, k === 0 ? au : Object.assign({}, au, { beat: false }), t, f);
      naves.forEach((n, i) => { const o = sonNaves[i]; o.diseno = n.nave.userData.diseno; o.vel = n.v; o.turbo = n.turbo; n.nave.getWorldPosition(o.pos); });
      sonido.actualizar(sonNaves, cam, dt, true);
      enfriar -= dt;
      if (turboYa || (enfriar <= 0 && au.beat && au.bass > .42)) {
        if (turboYa && yo.cargas <= 0) yo.cargas = 1;
        turboYa = false;
        marco(uDe(yo.s)); upJ.set(0, 0, 0).addScaledVector(Nn, -Math.cos(yo.a)).addScaledVector(Bn, -Math.sin(yo.a));
        if (disparar(yo, upJ.clone().negate())) enfriar = 2.4 + Math.random() * 1.8;
      }
      // colocar las naves (las lejanas no se dibujan)
      const empuje = Math.min(1.4, au.bass * .9 + au.pulse * .7);
      for (const n of naves) {
        const nv = n.nave, uu = uDe(n.s);
        if (!n.yo) { const d2 = nv.position.distanceToSquared(cam.position); nv.visible = d2 < 320 * 320; }
        const desac = n.vPrev != null ? (n.vPrev - n.v) / Math.max(dt, 1e-3) : 0; n.vPrev = n.v;
        nv.userData.freno += (Math.min(1, Math.max(0, desac / 35)) - nv.userData.freno) * Math.min(1, dt * 8);
        colocar(nv, uu, n.a, alturaNave(nv, n.giro));
        nv.rotateY(n.deriva); nv.rotateZ(n.giro);
        if (nv.visible) animarNave(nv, dt, n.yo ? Math.min(1.4, empuje + n.turbo * .5) : .4 + au.bass * .6 + n.turbo * .6, t + n.i, n.turbo);
      }
      u = uDe(yo.s); vel = yo.v; angulo = yo.a; turbo = yo.turbo;
      J.copy(jugador.position); marco(u);
      upJ.set(0, 0, 0).addScaledVector(Nn, -Math.cos(angulo)).addScaledVector(Bn, -Math.sin(angulo));
      for (const l of locks) if (l.activo) l.dibujar(dt, t);
      carrera.pos = yo.rango || carrera.pos; carrera.rebases = Math.max(0, carrera.inicio - carrera.pos);
      carrera.vel = vel * 3.6; carrera.velMax = Math.max(carrera.velMax, vel * 3.6);
      carrera.energia = yo.energia; carrera.cargas = yo.cargas;
      carrera.mapa = rivales.map(n => (n.s - yo.s) / (L * 3));
      carrera.lock = yo.lock ? yo.lock.fase : (locks.find(l => l.activo && l.a === yo) ? 'victima' : '');
      if (au.beat) sacudida = Math.max(sacudida, .3);
      sacudida *= .9; destello *= .85;
      camara(dt, t, au, f);
      // el cielo, las estrellas y los planetas siguen a la cámara
      cielo.position.copy(cam.position); estrellas.position.copy(cam.position);
      if (escenario) escenario.children.forEach(o => { if (o.userData.sigueCamara) { if (!o.userData.dir) o.userData.dir = o.position.clone(); o.position.copy(cam.position).add(o.userData.dir); } });
    }
  };
}
