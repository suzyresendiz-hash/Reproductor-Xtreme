/* =============================================================================
   Fuji Drift · el trazado de la carretera de montaña (estilo Initial D)
   Un circuito cerrado largo: rectas cortas, curvas abiertas, curvas cerradas, eses y horquillas,
   todas unidas con transiciones suaves (la curvatura sube y baja poco a poco, como las clotoides
   de las carreteras reales). Sube y baja la montaña y vuelve a empezar sin que se note la unión.
   Sin Babylon: sólo números, para que la física y las pruebas en node lo usen igual.
   Ejes como en Babylon: x a la derecha, z al frente, y arriba. Rumbo (yaw) θ: 0 = hacia +z,
   crece girando a la derecha. Curvatura κ > 0 = curva a la izquierda.
============================================================================= */
export const SEMILLA_FUJI = 1227;   // elegida entre 1500: cierra casi sola, no se cruza y tiene 8 horquillas

function azar(semilla) {   // mulberry32: el mismo trazado siempre
  let a = semilla >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/* tramos: [largo de la parte constante, curvatura, largo de la transición de entrada] */
function tramos(r) {
  const T = [], R = (a, b) => a + r() * (b - a);
  let giro = 0;   // giro acumulado (rad, + izquierda)
  const curva = (radio, ang, lado, trans) => {
    const k = lado / radio, lc = Math.max(4, radio * ang - trans);   // la transición también gira
    T.push({ tipo: radio < 18 ? 'horquilla' : radio < 40 ? 'cerrada' : 'abierta', k, largo: lc, trans });
    giro += k * (lc + trans);
  };
  const recta = l => T.push({ tipo: 'recta', k: 0, largo: l, trans: 14 });
  // la vuelta completa: se elige el lado de cada curva para ir girando, en total, una vuelta a la izquierda
  let s = 0;
  const OBJ = Math.PI * 2, TOTAL = 5200;
  while (s < TOTAL) {
    const meta = OBJ * Math.min(1, (s + 300) / TOTAL);
    const lado = () => (giro < meta - .4 ? 1 : giro > meta + .4 ? -1 : (r() < .55 ? 1 : -1));
    const q = r(); const antes = T.length;
    if (q < .16) recta(R(35, 110));
    else if (q < .42) curva(R(55, 130), R(.5, 1.3), lado(), R(18, 30));
    else if (q < .7) curva(R(24, 38), R(1, 1.9), lado(), R(12, 20));
    else if (q < .82) { const l = lado(); curva(R(26, 36), R(.9, 1.4), l, 14); recta(R(8, 20)); curva(R(26, 36), R(.9, 1.4), -l, 14); }   // ese
    else curva(R(12, 16), R(2.5, 2.95), lado(), R(10, 14));   // horquilla
    for (let i = antes; i < T.length; i++) s += T[i].largo + T[i].trans;
    if (r() < .45) recta(R(15, 60)), s += T[T.length - 1].largo + 14;
  }
  // corrige el giro total a una vuelta exacta repartiendo la diferencia en las curvas abiertas
  const abiertas = T.filter(t => t.tipo === 'abierta');
  const sumaAb = abiertas.reduce((a, t) => a + t.k * (t.largo + t.trans), 0);
  const falta = OBJ - giro;
  if (abiertas.length && Math.abs(sumaAb) > .5) for (const t of abiertas) t.k *= 1 + falta / sumaAb;
  return T;
}

/* curvatura a cada metro (con transiciones lineales entre tramos) */
function perfil(T) {
  const ks = [];
  let kPrev = T[T.length - 1].k;
  for (const t of T) {
    for (let i = 0; i < t.trans; i++) ks.push(kPrev + (t.k - kPrev) * (i + .5) / t.trans);
    for (let i = 0; i < t.largo; i++) ks.push(t.k);
    kPrev = t.k;
  }
  return ks;
}

/* integra el rumbo y la posición; cierra la vuelta corrigiendo poco a poco el hueco final */
export function crearPista(semilla = SEMILLA_FUJI) {
  const r = azar(semilla), T = tramos(r);
  let ks = perfil(T);
  const N = ks.length;
  // giro total exacto: un pequeño ajuste uniforme
  const tot = ks.reduce((a, b) => a + b, 0), adj = (Math.PI * 2 - tot) / N; ks = ks.map(k => k + adj);
  const x = new Float64Array(N + 1), z = new Float64Array(N + 1), th = new Float64Array(N + 1);
  for (let i = 0; i < N; i++) {
    const tm = th[i] - ks[i] * .5;   // rumbo a la mitad del metro
    x[i + 1] = x[i] + Math.sin(tm); z[i + 1] = z[i] + Math.cos(tm); th[i + 1] = th[i] - ks[i];
  }
  const gx = x[N] - x[0], gz = z[N] - z[0];
  for (let i = 0; i <= N; i++) { x[i] -= gx * i / N; z[i] -= gz * i / N; }
  const P = muestrear(x, z, N, r);
  P.tramos = T; P.semilla = semilla; P.hueco = Math.hypot(gx, gz);
  return P;
}

function muestrear(x0, z0, N, r) {
  const L = N;   // un punto por metro
  const P = {
    N, L, x: new Float32Array(N), y: new Float32Array(N), z: new Float32Array(N),
    tx: new Float32Array(N), tz: new Float32Array(N), k: new Float32Array(N), ancho: new Float32Array(N),
    peralte: new Float32Array(N), lado: new Int8Array(N), vmax: new Float32Array(N), linea: new Float32Array(N)
  };
  for (let i = 0; i < N; i++) { P.x[i] = x0[i]; P.z[i] = z0[i]; }
  const idx = i => ((i % N) + N) % N;
  // tangente y curvatura medidas sobre la posición ya cerrada (suavizada en 5 m)
  for (let i = 0; i < N; i++) {
    const a = idx(i - 2), b = idx(i + 2), dx = P.x[b] - P.x[a], dz = P.z[b] - P.z[a], l = Math.hypot(dx, dz) || 1;
    P.tx[i] = dx / l; P.tz[i] = dz / l;
  }
  for (let i = 0; i < N; i++) {
    const a = idx(i - 3), b = idx(i + 3);
    const ta = Math.atan2(P.tx[a], P.tz[a]), tb = Math.atan2(P.tx[b], P.tz[b]);
    let d = tb - ta; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    P.k[i] = -d / 6;   // rumbo crece a la derecha; κ > 0 izquierda
  }
  // altura: sube y baja la montaña (suma de ondas cerradas en la vuelta), pendientes de carretera real
  const fases = [r() * 6.28, r() * 6.28, r() * 6.28, r() * 6.28];
  for (let i = 0; i < N; i++) {
    const u = i / N * Math.PI * 2;
    P.y[i] = 30 * Math.sin(u + fases[0]) + 9 * Math.sin(3 * u + fases[1]) + 3.2 * Math.sin(7 * u + fases[2]) + .8 * Math.sin(19 * u + fases[3]);
  }
  // ancho (medio ancho): angosta, se abre en las horquillas; peralte hacia adentro de la curva
  for (let i = 0; i < N; i++) {
    let km = 0; for (let j = -12; j <= 12; j += 3) km = Math.max(km, Math.abs(P.k[idx(i + j)]));
    P.ancho[i] = 3.4 + Math.min(1.3, Math.max(0, km - .025) * 30);
    P.peralte[i] = Math.max(-.07, Math.min(.07, P.k[i] * 2.2));
  }
  // lado de la montaña (muro de piedra) y del barranco (guardarriel): por tramos de 150 a 450 m
  let lado = 1, resta = 0;
  for (let i = 0; i < N; i++) { if (--resta <= 0) { lado = r() < .5 ? -1 : 1; resta = 150 + Math.floor(r() * 300); } P.lado[i] = lado; }
  // línea de carrera: por fuera al entrar, al vértice en el centro de la curva y por fuera al salir
  const fut = new Float32Array(N);
  for (let i = 0; i < N; i++) { let s = 0; for (let j = 0; j < 30; j++) s += P.k[idx(i + j)]; fut[i] = s / 30; }
  for (let i = 0; i < N; i++) {
    let s = 0; for (let j = -20; j <= 20; j++) s += P.k[idx(i + j)];
    const kc = s / 41, kf = fut[i];
    // κ>0 (izquierda): el vértice es a la izquierda (offset negativo = izquierda)
    const apex = -Math.sign(kc) * Math.min(1, Math.abs(kc) * 35), fuera = Math.sign(kf) * Math.min(1, Math.abs(kf) * 25) * .6;
    P.linea[i] = Math.max(-1, Math.min(1, apex * .75 + (Math.abs(kc) < Math.abs(kf) * .7 ? fuera : 0))) * (P.ancho[i] - 1.3);
  }
  { const t = Float32Array.from(P.linea); for (let i = 0; i < N; i++) { let s = 0; for (let j = -15; j <= 15; j++) s += t[idx(i + j)]; P.linea[i] = s / 31; } }
  // velocidad máxima por curvatura (derrapando se sostiene ~0.9 g), con frenado hacia atrás
  const g = 9.81;
  // velocidad de touge de anime: llantas deportivas y mucho valor (hasta ~190 km/h en las rectas)
  for (let i = 0; i < N; i++) { const k = Math.abs(P.k[i]) + 1e-4; P.vmax[i] = Math.min(80, Math.sqrt(3.2 * g / k)); }   // touge de anime: mucho más rápido que en la vida real
  const fr = 14;
  for (let vuelta = 0; vuelta < 2; vuelta++) for (let i = N - 1; i >= 0; i--) { const sig = P.vmax[idx(i + 1)]; P.vmax[i] = Math.min(P.vmax[i], Math.sqrt(sig * sig + 2 * fr)); }
  P.idx = idx;
  return P;
}

/* el punto de la carretera más cercano a (x, z), buscando cerca del anterior */
export function cercano(P, x, z, i0) {
  let mejor = i0, md = 1e18;
  for (let j = -40; j <= 40; j++) {
    const i = P.idx(i0 + j), d = (P.x[i] - x) ** 2 + (P.z[i] - z) ** 2;
    if (d < md) { md = d; mejor = i; }
  }
  // posición exacta sobre el segmento: avance fraccionario y desplazamiento lateral (+ derecha)
  const i = mejor, dx = x - P.x[i], dz = z - P.z[i];
  const a = dx * P.tx[i] + dz * P.tz[i], lat = dx * P.tz[i] - dz * P.tx[i];
  return { i, a, lat };
}

/* altura del camino en un punto, con su peralte */
export function alturaEn(P, x, z, c) {
  const i = c.i, j = P.idx(i + (c.a >= 0 ? 1 : -1)), f = Math.min(1, Math.abs(c.a));
  const y = P.y[i] + (P.y[j] - P.y[i]) * f;
  const per = P.peralte[i];
  return y + c.lat * Math.sin(per);   // κ>0 (curva a la izquierda): la orilla de afuera (derecha) queda más alta
}
