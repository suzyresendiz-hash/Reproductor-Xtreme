/* =============================================================================
   PhysicsEnginebyClaude · física de manejo y derrape (Fuji Drift)
   ---------------------------------------------------------------------------------
   "Dinámica guiada", como las repeticiones de los juegos de drift: el auto recorre la línea de carrera
   de la montaña y todo lo demás sale de la física, paso a paso (1/240 s):
   · Avance: torque del motor (curva real) × marcha × diferencial, contra aire, rodamiento y pendiente.
     5 velocidades con corte de embrague al cambiar; frena lo justo para la curva que viene.
     Nunca pide más de lo que dan las llantas: círculo de fricción (lo que se usa de lado no está para frenar).
   · Derrape: el ángulo de la carrocería es un resorte amortiguado (entra, se pasa un poco, el piloto lo
     atrapa). En horquillas entra con freno de mano; en las eses hace el péndulo de un lado al otro.
     Al derrapar el auto se abre hacia afuera de la curva.
   · Volante: las llantas de adelante apuntan a donde de verdad va el frente del auto (contravolanteo
     natural) más el ángulo que necesitan para hacer su fuerza.
   · Ruedas: cada una gira con su velocidad; las de atrás patinan con el gas y el ángulo (humo y marcas);
     con el freno de mano se bloquean.
   · Peso y suspensión: las aceleraciones reales cargan cada llanta; la carrocería se inclina, cabecea y
     rebota (resorte y amortiguador ~1.6 Hz), con los baches y el peralte del camino.
   Ejes como Babylon: x derecha, z frente, y arriba; rumbo (yaw) crece girando a la derecha.
============================================================================= */
import { alturaEn } from './fuji-pista.js';

const G = 9.81, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const envolver = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

export const AUTOS_FISICA = {
  mazda2: { m: 1120, a: 1.08, b: 1.42, tw: 1.48, h: .5, R: .317, Tmax: 680, rpmPico: 5600, mu: 1.32 },
  matiz: { m: 900, a: 1.0, b: 1.34, tw: 1.32, h: .55, R: .256, Tmax: 540, rpmPico: 5800, mu: 1.3 },
  gunther: { m: 1050, a: 1.1, b: 1.4, tw: 1.45, h: .5, R: .328, Tmax: 660, rpmPico: 5500, mu: 1.32 }   // preparados para touge: turbo y llantas deportivas
};

export class PhysicsEnginebyClaude {
  constructor(pista, auto = 'mazda2') {
    this.P = pista; this.nombre = 'PhysicsEnginebyClaude';
    this.ritmo = 1; this.estilo = 1; this.calma = 0;   // calma 0..1: sin música maneja tranquilo, por su carril, sin derrapar   // ritmo: multiplica la velocidad buscada (el rival la usa para no despegarse); estilo: qué tan cruzado derrapa
    this.ponerAuto(auto, false);
    this.reiniciar(0);
  }
  ponerAuto(nombre, seguir = true) {
    const c = Object.assign({}, AUTOS_FISICA[nombre] || AUTOS_FISICA.mazda2);
    c.L = c.a + c.b; c.Iz = c.m * c.a * c.b * 1.05;
    c.relaciones = [3.0, 2.0, 1.48, 1.17, .96]; c.final = 3.1 * (c.R / .317);   // marchas largas: llega a ~190 km/h c.rpmMax = 7800; c.rpmRalenti = 950;
    c.volMax = .62; c.Cd = .34; c.A = 2.0; c.rod = .014; c.ap = .14;
    c.rx = [c.a, c.a, -c.b, -c.b]; c.ry = [c.tw / 2, -c.tw / 2, c.tw / 2, -c.tw / 2];   // DI, DD, TI, TD (ISO: y izquierda)
    this.c = c;
  }
  reiniciar(s0 = 0) {
    const P = this.P;
    this.s = s0; this.e = P.linea[P.idx(Math.floor(s0))]; this.eV = 0;
    this.v = 18; this.beta = 0; this.betaV = 0; this.betaObj = 0;
    this.marcha = 2; this.rpm = 4000; this.corte = 0; this.cambio = null;
    this.delta = 0; this.acel = 0; this.freno = 0; this.mano = 0;
    this.axF = 0; this.ayF = 0; this.wz = 0;
    this.bal = 0; this.balV = 0; this.cab = 0; this.cabV = 0; this.alt = 0; this.altV = 0;
    this.comp = [0, 0, 0, 0]; this.desl = [0, 0, 0, 0]; this.giroRueda = [0, 0, 0, 0]; this.wR = [0, 0, 0, 0];
    this.Fz = [0, 0, 0, 0]; this.t = 0; this.golpe = 0; this.modo = 'agarre'; this.ladoD = 0; this.inicio = 0;
    this.patina = 0;
    this.ubicar(); this.yawPrev = this.yaw; this.velPrev = [this.vx, this.vz];
    this.estad = { derrape: 0, tiempo: 0, betaMax: 0, vueltas: 0 };
  }

  /* punto de la carretera en s (interpolado) */
  muestra(s) {
    const P = this.P, i = Math.floor(s), f = s - i, a = P.idx(i), b = P.idx(i + 1);
    const L = (A) => A[a] + (A[b] - A[a]) * f;
    let tx = L(P.tx), tz = L(P.tz); const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    return { i: a, x: L(P.x), z: L(P.z), tx, tz, k: L(P.k), ancho: L(P.ancho), linea: L(P.linea), vmax: L(P.vmax) };
  }
  ubicar() {
    const m = this.muestra(this.s);
    this.ci = m.i; this.lat = this.e;
    this.x = m.x + m.tz * this.e; this.z = m.z - m.tx * this.e;   // derecha del camino = (tz, -tx)
    const rumboCamino = Math.atan2(m.tx, m.tz);
    this.curso = envolver(rumboCamino + Math.atan2(this.eV, Math.max(1, this.v)));   // e crece a la derecha → el curso gira a la derecha
    this.yaw = envolver(this.curso + this.beta);   // β < 0: la trompa más a la izquierda que hacia donde va
    this.vx = Math.sin(this.curso) * this.v; this.vz = Math.cos(this.curso) * this.v;
    this.y = alturaEn(this.P, this.x, this.z, { i: m.i, a: this.s - Math.floor(this.s), lat: this.e });
    this.m = m;
  }
  torqueMotor(rpm) {
    const c = this.c, k = rpm / c.rpmPico;
    return c.Tmax * clamp(.55 + .9 * k - .45 * k * k, .3, 1) * (rpm > c.rpmMax ? 0 : 1);
  }
  get vel() { return this.v; }
  get volante() { return this.delta * 9; }

  paso(dt) {
    if (!(dt > 1e-4)) return;   // un cuadro sin tiempo no mueve nada (y no divide entre cero)
    dt = Math.min(dt, .1);
    const n = Math.max(1, Math.ceil(dt * 240)), h = dt / n;
    for (let k = 0; k < n; k++) this.sub(h);
    this.t += dt;
    if (this.cambio) { this.cambio.t += dt; if (this.cambio.t > .6) this.cambio = null; }
  }

  sub(h) {
    const c = this.c, P = this.P, V = Math.max(.5, this.v);
    /* ---- lo que viene ---- */
    let kMax = 0, sMax = 0;
    const ver = Math.max(16, V * 1.3);
    for (let d = 0; d < ver; d += 2) { const k = P.k[P.idx(Math.floor(this.s + d))]; if (Math.abs(k) > Math.abs(kMax)) { kMax = k; sMax = d; } }
    let vObj = 99;
    for (let d = 0; d < Math.max(30, V * 2.6); d += 2) vObj = Math.min(vObj, P.vmax[P.idx(Math.floor(this.s + d))] + d * .08);
    // en calma: paseo a ~45 km/h (o menos si la curva lo pide); el ritmo sigue sirviendo al rival para guardar distancia
    const ca = this.calma, vCalma = Math.min(vObj, 12.5);
    vObj = (vObj * (1 - ca) + vCalma * ca) * this.ritmo;
    const kAqui = this.m.k;

    /* ---- piloto: modo de derrape ---- */
    const fuerte = ca < .5 && Math.abs(kMax) > 1 / 50 && V > 8.5;   // en calma no entra a derrapar
    const horq = Math.abs(kMax) > 1 / 19;
    const sgn = Math.sign(kMax);
    if (this.modo === 'agarre' && fuerte) { this.modo = 'entra'; this.ladoD = sgn; this.inicio = 0; this.conMano = horq; }
    else if (this.modo !== 'agarre') {
      this.inicio += h;
      if (fuerte && sgn !== this.ladoD && Math.abs(kMax) > 1 / 40 && this.inicio > .4) {   // ese: péndulo al otro lado
        this.ladoD = sgn; this.inicio = 0; this.modo = 'entra'; this.conMano = horq;
      }
      if (this.modo === 'entra' && this.inicio > .45) this.modo = 'derrapa';
      if (!fuerte && Math.abs(kAqui) < 1 / 65 && this.inicio > .7) this.modo = 'sale';
      if (this.modo === 'sale' && Math.abs(this.beta) < .03) this.modo = 'agarre';
      if (V < 7) this.modo = 'agarre';
    }
    // ángulo buscado: más cruzado en curvas más cerradas; entra un poco antes del vértice
    const vf = clamp((V - 6) / 5, 0, 1);
    const mag = clamp(.22 + (Math.abs(kMax) - .02) * 6.5, .22, .6) * vf * this.estilo * (1 - ca);
    const objetivo = (this.modo === 'entra' || this.modo === 'derrapa') ? -this.ladoD * mag : 0;
    this.betaObj += (objetivo - this.betaObj) * Math.min(1, h * (this.modo === 'sale' ? 2 : 5));
    // entrada: freno de mano en horquillas (la cola se suelta de golpe), contramaniobra en las demás
    let mano = 0;
    if (this.modo === 'entra') {
      if (this.conMano && this.inicio < .35) { mano = 1; this.betaV += -this.ladoD * 1.5 * h; }
      else if (this.inicio < .3) this.betaV += -this.ladoD * 2.4 * h;   // contramaniobra / péndulo: el peso empuja la cola
    }
    // el ángulo: resorte amortiguado (~1.1 Hz) — entra, se pasa un poco y el piloto lo atrapa
    const wn = 2 * Math.PI * 1.1, zeta = .55;
    this.betaV += (wn * wn * (this.betaObj - this.beta) - 2 * zeta * wn * this.betaV) * h;
    this.beta = clamp(this.beta + this.betaV * h, -.8, .8);

    /* ---- línea: sigue la de carrera; derrapando se abre hacia afuera ---- */
    const m = this.m;
    const afuera = this.ladoD ? this.ladoD : Math.sign(kAqui);   // curva a la izquierda (κ>0) → afuera = derecha (e+)
    // carrera: la línea de carrera; en calma: el centro del carril izquierdo (en Japón se circula por la izquierda)
    const eCarrera = m.linea + afuera * Math.abs(this.beta) * 1.1, eCarril = -m.ancho * .5;
    const eObj = clamp(eCarrera * (1 - ca) + eCarril * ca, -(m.ancho - 1.05), m.ancho - 1.05);
    const we = 2 * Math.PI * .55;
    this.eV += (we * we * (eObj - this.e) - 2 * .8 * we * this.eV) * h;
    this.e = clamp(this.e + this.eV * h, -(m.ancho - .95), m.ancho - .95);

    /* ---- avance: motor, frenos y límites de las llantas ---- */
    const rel = c.relaciones[this.marcha - 1] * c.final;
    if (this.corte > 0) this.corte -= h;
    const rpmRueda = V / c.R * rel * 60 / (2 * Math.PI) * (1 + this.patina);
    this.rpm += (clamp(rpmRueda, c.rpmRalenti, c.rpmMax + 200) - this.rpm) * Math.min(1, h * (this.corte > 0 ? 8 : 25));
    const ayNec = V * V * Math.abs(kAqui);   // lo que la curva pide de lado
    const muG = c.mu * G * 2.4, sobra = Math.sqrt(Math.max(0, muG * muG - Math.min(ayNec, muG) ** 2));   // lo que queda para acelerar/frenar
    const grado = P.y[P.idx(this.ci + 1)] - P.y[this.ci];
    const resist = (.5 * 1.2 * c.Cd * c.A * V * V + c.rod * c.m * G) / c.m + G * grado;
    let acel = 0, freno = 0, aLon;
    const eV = vObj - V;
    // freno: el que haga falta para llegar a la velocidad de la curva (dentro de lo que dan las llantas)
    if (eV < 0) freno = clamp(-eV * .25, 0, 1);
    else acel = clamp(eV * .35 + .25, 0, 1);
    if (this.modo === 'derrapa' || this.modo === 'entra') acel = Math.max(acel, eV > -2 ? .55 + Math.abs(this.beta) * .6 : 0);   // en derrape va con gas para sostener la cola
    if (mano) { acel = Math.min(acel, .2); }
    const traccion = this.corte > 0 ? 0 : acel * this.torqueMotor(this.rpm) * rel * .88 / c.R / c.m;
    const empuje = Math.min(traccion, sobra * (this.modo === 'agarre' ? .75 : .9) + (this.modo !== 'agarre' ? 3.2 : 1.6));   // patinando, parte del torque se va en humo
    const frenado = freno * Math.min(sobra, 9) + mano * 2.5;
    // el derrape cuesta velocidad: la llanta de lado frena
    const arrastre = Math.abs(Math.sin(this.beta)) * 1.8;
    aLon = empuje - frenado - resist - arrastre;
    this.v = Math.max(3, this.v + aLon * h);
    this.acel += (acel - this.acel) * Math.min(1, h * 12); this.freno += (freno - this.freno) * Math.min(1, h * 12); this.mano += (mano - this.mano) * Math.min(1, h * 25);
    // patinado de las de atrás (para humo, marcas y el sonido): con el ángulo y el gas
    const patObj = this.mano > .5 ? -1 : (Math.abs(this.beta) > .08 ? .12 + Math.abs(this.beta) * .7 * (.4 + this.acel * .6) : Math.max(0, traccion - empuje) * .02);
    this.patina += (patObj - this.patina) * Math.min(1, h * 10);
    // cambios: sube cerca del corte; baja al frenar (punta-tacón)
    if (this.corte <= 0) {
      if (this.rpm > 7200 && this.marcha < 5 && this.acel > .4) this.cambiar(1);
      else if (this.marcha > 2 && (this.rpm < 3300 || (this.freno > .25 && this.rpm < 4700))) this.cambiar(-1);
    }

    /* ---- avanza sobre el camino ---- */
    this.s += V * Math.cos(Math.atan2(this.eV, V)) * h;
    if (this.s >= P.N) { this.s -= P.N; this.estad.vueltas++; }
    this.ubicar();

    /* ---- aceleraciones reales (del movimiento) → peso y suspensión ---- */
    const dvx = (this.vx - this.velPrev[0]) / h, dvz = (this.vz - this.velPrev[1]) / h; this.velPrev = [this.vx, this.vz];
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), lx = -Math.cos(this.yaw), lz = Math.sin(this.yaw);
    const ax = dvx * fx + dvz * fz, ay = dvx * lx + dvz * lz;   // al frente / a la izquierda
    const kf = Math.min(1, h * 8); this.axF += (clamp(ax, -15, 15) - this.axF) * kf; this.ayF += (clamp(ay, -15, 15) - this.ayF) * kf;
    this.wz = -envolver(this.yaw - this.yawPrev) / h; this.yawPrev = this.yaw;
    const W = c.m * G, dLon = c.m * this.axF * c.h / c.L, dLat = c.m * this.ayF * c.h / c.tw;
    const Fz = this.Fz;
    Fz[0] = W * c.b / c.L / 2 - dLon / 2 - dLat * .55; Fz[1] = W * c.b / c.L / 2 - dLon / 2 + dLat * .55;
    Fz[2] = W * c.a / c.L / 2 + dLon / 2 - dLat * .45; Fz[3] = W * c.a / c.L / 2 + dLon / 2 + dLat * .45;
    for (let q = 0; q < 4; q++) Fz[q] = Math.max(60, Fz[q]);
    const ws = 2 * Math.PI * 1.6, zs = .5;
    const balObj = clamp(-this.ayF * .0075, -.07, .07), cabObj = clamp(this.axF * .007, -.05, .05);   // suspensión firme de auto de touge
    this.balV += (ws * ws * (balObj - this.bal) - 2 * zs * ws * this.balV) * h; this.bal += this.balV * h;
    this.cabV += (ws * ws * (cabObj - this.cab) - 2 * zs * ws * this.cabV) * h; this.cab += this.cabV * h;
    const i = this.ci, bache = (P.y[P.idx(i + 2)] - 2 * P.y[i] + P.y[P.idx(i - 2)]) * 1.5 + Math.sin(this.t * 31 + i * .7) * .003 * Math.min(1, V / 20);
    this.altV += (ws * ws * (-bache - this.alt) - 2 * zs * ws * this.altV) * h; this.alt += this.altV * h;
    for (let q = 0; q < 4; q++) this.comp[q] = this.alt - this.bal * c.ry[q] - this.cab * c.rx[q];

    /* ---- llantas: dirección, giro de cada rueda, patinado ---- */
    const u = V * Math.cos(this.beta);
    // β = yaw − curso (Babylon): β<0 → la trompa a la izquierda → la velocidad cae a la DERECHA de la trompa → v (izq) < 0
    const vIzq = V * Math.sin(this.beta);
    const betaF = Math.atan2(vIzq + c.a * this.wz, Math.max(1, u));
    const FyfNec = c.m * this.ayF * c.b / c.L, FzF = Fz[0] + Fz[1];
    const alfa = clamp(FyfNec / (c.mu * FzF) * c.ap * .8, -c.ap, c.ap);
    const dObj = clamp(betaF + alfa, -c.volMax, c.volMax);
    this.delta += clamp(dObj - this.delta, -3.6 * h, 3.6 * h);   // las manos tienen su velocidad
    const vTras = vIzq - c.b * this.wz;   // velocidad de lado en el eje trasero
    const wFr = u / c.R, wTr = this.mano > .5 ? wFr * (1 - this.mano) : u * (1 + Math.max(0, this.patina)) / c.R;
    this.wR = [wFr, wFr, wTr, wTr];
    for (let q = 0; q < 4; q++) this.giroRueda[q] += this.wR[q] * h;
    const dF = Math.abs(V * Math.sin(betaF - this.delta)) * .3;
    this.desl[0] = this.desl[1] = dF;
    this.desl[2] = this.desl[3] = Math.hypot(wTr * c.R - u, vTras);

    /* ---- estadísticas ---- */
    this.estad.tiempo += h; if (Math.abs(this.beta) > .15) this.estad.derrape += h;
    this.estad.betaMax = Math.max(this.estad.betaMax, Math.abs(this.beta));
  }
  cambiar(d) { this.marcha += d; this.corte = d > 0 ? .16 : .12; this.cambio = { t: 0, dir: d, marcha: this.marcha }; }
}
