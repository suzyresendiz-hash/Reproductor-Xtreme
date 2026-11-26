/* =============================================================================
   PhysicsEnginebyClaude · física de manejo y derrape (Fuji Drift)
   ---------------------------------------------------------------------------------
   Un auto de 4 llantas, casi como en la realidad:
   · Llantas con la "fórmula mágica" de Pacejka y deslizamiento combinado (frenar, acelerar y
     doblar comparten la misma adherencia: si las de atrás patinan, pierden agarre de lado → derrape).
   · Transferencia de peso: al frenar se carga el frente, al acelerar la cola, en curva la llanta de afuera.
   · Ruedas que giran solas: cada una con su inercia; las traseras con diferencial bloqueado (auto de drift);
     motor con curva de torque, 5 velocidades, embrague que corta al cambiar, freno y freno de mano.
   · Suspensión: la carrocería se inclina (balanceo), cabecea (frenar/acelerar) y rebota con los baches.
   · Pendientes y peralte de la carretera, resistencia del aire y de rodamiento.
   · Piloto automático estilo Initial D: frena antes de la curva, mete la trompa (freno de mano en las
     horquillas, "contramaniobra" en las demás), contravolantea, dosifica el acelerador para sostener
     el ángulo del derrape y sale enderezando. Cambia de marcha solo (con su punta-tacón al bajar).
   Pasos internos de 1/240 s (las ruedas se integran de forma semi-implícita: nunca vibran).
   Ejes: x derecha, z frente, y arriba (como Babylon). Dentro del auto se usa el sistema de vehículos
   ISO: u al frente, v a la izquierda, r (wz) girando a la izquierda.
============================================================================= */
import { cercano, alturaEn } from './fuji-pista.js';

const G = 9.81, clamp = (v, a, b) => v < a ? a : v > b ? b : v, envolver = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const C_MF = 1.3, B_MF = Math.tan(Math.PI / (2 * C_MF));   // pico de la curva en s = 1; patinando queda ~89 % (llantas de drift)
const mf = s => Math.sin(C_MF * Math.atan(B_MF * s));

/* autos: lo esencial de cada uno (todos preparados para drift: tracción trasera y diferencial bloqueado) */
export const AUTOS_FISICA = {
  mazda2: { m: 1120, a: 1.08, b: 1.42, tw: 1.48, h: .5, R: .317, Tmax: 260, rpmPico: 5600, mu: 1.05 },
  matiz: { m: 900, a: 1.0, b: 1.34, tw: 1.32, h: .55, R: .305, Tmax: 200, rpmPico: 5800, mu: 1.03 },
  gunther: { m: 1050, a: 1.1, b: 1.4, tw: 1.45, h: .5, R: .32, Tmax: 245, rpmPico: 5500, mu: 1.05 }
};

export class PhysicsEnginebyClaude {
  constructor(pista, auto = 'mazda2') {
    this.P = pista;
    this.nombre = 'PhysicsEnginebyClaude';
    this.ponerAuto(auto);
    this.reiniciar(0);
  }
  ponerAuto(nombre) {
    const c = Object.assign({}, AUTOS_FISICA[nombre] || AUTOS_FISICA.mazda2);
    c.L = c.a + c.b; c.Iz = c.m * (c.a * c.b) * 1.05; c.Iw = 1.2; c.Iwr = 2.2;   // la trasera arrastra la transmisión
    c.relaciones = [3.3, 2.1, 1.5, 1.15, .93]; c.final = 4.3; c.rpmMax = 7800; c.rpmRalenti = 950;
    c.volMax = .62;   // el auto de drift tiene más giro de dirección
    c.freno = 6200; c.frenoMano = 2600; c.Cd = .34; c.A = 2.0; c.rod = .014;
    c.sp = .11; c.ap = .14;   // deslizamiento pico: longitudinal y de lado (rad)
    // posiciones de las llantas (ISO: x al frente, y a la izquierda): DI, DD, TI, TD
    c.rx = [c.a, c.a, -c.b, -c.b]; c.ry = [c.tw / 2, -c.tw / 2, c.tw / 2, -c.tw / 2];
    this.c = c;
    if (this.u !== undefined) this.reiniciar(this.ci);
  }
  reiniciar(i0) {
    const P = this.P, i = P.idx(i0);
    this.ci = i; this.x = P.x[i] + P.tz[i] * P.linea[i]; this.z = P.z[i] - P.tx[i] * P.linea[i];
    this.yaw = Math.atan2(P.tx[i], P.tz[i]);
    this.u = 16; this.v = 0; this.wz = 0;
    this.w = [16 / this.c.R, 16 / this.c.R, 16 / this.c.R];   // delanteras (2) y eje trasero
    this.giroRueda = [0, 0, 0, 0];
    this.marcha = 2; this.rpm = 3000; this.embrague = 1; this.corte = 0;
    this.delta = 0; this.acel = 0; this.freno = 0; this.mano = 0;
    this.axF = 0; this.ayF = 0;   // aceleraciones filtradas (transferencia de peso)
    this.bal = 0; this.balV = 0; this.cab = 0; this.cabV = 0; this.alt = 0; this.altV = 0;   // suspensión
    this.comp = [0, 0, 0, 0];
    this.desl = [0, 0, 0, 0];     // velocidad de patinado de cada llanta (m/s): humo y marcas
    { const c = this.c, W = c.m * G; this.Fz = [W * c.b / c.L / 2, W * c.b / c.L / 2, W * c.a / c.L / 2, W * c.a / c.L / 2]; }
    this.lat = P.linea[i]; this.FxTot = 0; this.FyR = 0; this.gas = .5;
    this.t = 0; this.cambio = null; this.golpe = 0;
    this.modo = 'agarre'; this.betaObj = 0; this.inicio = 0; this.kAvance = 0;
    this.y = alturaEn(P, this.x, this.z, { i, a: 0, lat: 0 });
    this.estad = { derrape: 0, tiempo: 0, maxLat: 0, trompos: 0, golpes: 0, betaMax: 0 };
  }

  /* llanta: fuerzas longitudinal y lateral (en su propio eje) */
  llanta(Fz, vl, vt, wR, mu = this.c.mu) {
    const c = this.c, den = Math.max(Math.abs(vl), 3);
    const sx = (wR - vl) / den / c.sp, sy = Math.atan2(vt, Math.max(Math.abs(vl), 1.5)) / c.ap;
    const s = Math.hypot(sx, sy);
    if (s < 1e-6) return [0, 0, 0];
    const F = mu * Fz * mf(s);
    return [F * sx / s, -F * sy / s, s];
  }
  torqueMotor(rpm) {   // curva de un 4 cilindros con turbo suave
    const c = this.c, k = rpm / c.rpmPico;
    return c.Tmax * clamp(.55 + .9 * k - .45 * k * k, .3, 1) * (rpm > c.rpmMax ? 0 : 1);
  }

  /* un cuadro: avanza dt segundos en pasos de 1/240 s */
  paso(dt) {
    dt = Math.min(dt, .1);
    const n = Math.max(1, Math.ceil(dt * 240)), h = dt / n;
    for (let k = 0; k < n; k++) { this.piloto(h); this.dinamica(h); }
    this.t += dt;
    if (this.cambio) { this.cambio.t += dt; if (this.cambio.t > .6) this.cambio = null; }
    this.golpe = Math.max(0, this.golpe - dt * 2);
  }

  dinamica(h) {
    const c = this.c, P = this.P;
    // cargas en cada llanta: estática + transferencia por frenar/acelerar y por la curva
    const W = c.m * G, dLon = c.m * this.axF * c.h / c.L, dLat = c.m * this.ayF * c.h / c.tw;
    const Fz = this.Fz;
    Fz[0] = W * c.b / c.L / 2 - dLon / 2 - dLat * .55; Fz[1] = W * c.b / c.L / 2 - dLon / 2 + dLat * .55;
    Fz[2] = W * c.a / c.L / 2 + dLon / 2 - dLat * .45; Fz[3] = W * c.a / c.L / 2 + dLon / 2 + dLat * .45;
    for (let i = 0; i < 4; i++) Fz[i] = Math.max(80, Fz[i] * (1 + this.comp[i] * 1.5));
    // motor y embrague
    const rel = c.relaciones[this.marcha - 1] * c.final;
    let rpm = Math.abs(this.w[2]) * rel * 60 / (2 * Math.PI);
    if (this.corte > 0) { this.corte -= h; }
    const conectado = this.corte <= 0;
    let Tm = 0;
    if (conectado) {
      const rpmM = Math.max(c.rpmRalenti, rpm);
      Tm = this.acel * this.torqueMotor(rpmM) - (1 - this.acel) * 28 * (rpmM / c.rpmMax);   // freno de motor al soltar
      if (rpm > c.rpmMax) Tm = Math.min(Tm, 0);   // limitador
    }
    this.rpm += (Math.max(c.rpmRalenti, conectado ? rpm : this.rpm * .96 + 4200 * .04 * this.acel) - this.rpm) * Math.min(1, h * 30);
    const Teje = Tm * rel * .88;
    const cd = Math.cos(this.delta), sd = Math.sin(this.delta);
    let Fx = 0, Fy = 0, Mz = 0;
    const u = this.u, v = this.v, wz = this.wz, R = c.R;
    // delanteras: ruedan libres (sólo freno)
    for (let i = 0; i < 2; i++) {
      const vx = u - wz * c.ry[i], vy = v + wz * c.rx[i];
      const vl = vx * cd + vy * sd, vt = -vx * sd + vy * cd;
      let w = this.w[i];
      const muF = c.mu * 1.08, f0 = this.llanta(Fz[i], vl, vt, w * R, muF), f1 = this.llanta(Fz[i], vl, vt, (w + .5) * R, muF);
      const kk = Math.max(0, (f1[0] - f0[0]) / .5);
      const den = c.Iw + h * R * kk;
      w += h * (-f0[0] * R) / den;
      const Tb = this.freno * c.freno * .32, d = h * Tb / den;
      w = Math.abs(w) <= d ? 0 : w - Math.sign(w) * d;
      this.w[i] = w;
      const [fl, ft] = this.llanta(Fz[i], vl, vt, w * R, muF);
      const bx = fl * cd - ft * sd, by = fl * sd + ft * cd;
      Fx += bx; Fy += by; Mz += c.rx[i] * by - c.ry[i] * bx;
      this.desl[i] = Math.hypot(w * R - vl, vt);
    }
    // eje trasero (diferencial bloqueado): una sola velocidad de giro para las dos
    {
      const vls = [], vts = [];
      for (let i = 2; i < 4; i++) { vls.push(u - wz * c.ry[i]); vts.push(v + wz * c.rx[i]); }
      let w = this.w[2];
      const fz = (w2) => this.llanta(Fz[2], vls[0], vts[0], w2 * R)[0] + this.llanta(Fz[3], vls[1], vts[1], w2 * R)[0];
      const f0 = fz(w), kk = Math.max(0, (fz(w + .5) - f0) / .5), den = c.Iwr + h * R * kk;
      w += h * (Teje - f0 * R) / den;
      const Tb = this.freno * c.freno * .18 + this.mano * c.frenoMano, d = h * Tb / den;
      w = Math.abs(w) <= d ? 0 : w - Math.sign(w) * d;
      this.w[2] = w;
      for (let j = 0; j < 2; j++) {
        const i = 2 + j, [fl, ft] = this.llanta(Fz[i], vls[j], vts[j], w * R);
        Fx += fl; Fy += ft; Mz += c.rx[i] * ft - c.ry[i] * fl;
        this.desl[i] = Math.hypot(w * R - vls[j], vts[j]);
        this.FyRact2 = (j ? this.FyRact2 : 0) + ft;
      }
    }
    // camino: pendiente, aire, rodamiento
    const P2 = P, i = this.ci, j = P2.idx(i + 1), grado = P2.y[j] - P2.y[i];
    const fwdx = Math.sin(this.yaw), fwdz = Math.cos(this.yaw);
    const aTan = fwdx * P2.tx[i] + fwdz * P2.tz[i];   // cuánto va el auto a lo largo del camino
    Fx += -c.m * G * grado * aTan - Math.sign(u) * (.5 * 1.2 * c.Cd * c.A * u * u + c.rod * c.m * G);
    // movimiento (semi-implícito)
    this.FxTot = Fx; this.FyR = this.FyRact2;
    // la ayuda del piloto (sólo cuando hace falta): lateral hacia la línea y torque de estabilidad
    Fy += (this.ayudaFy || 0) * Math.cos(this.beta); Mz += this.ayudaMz || 0;
    const ax = Fx / c.m, ay = Fy / c.m;
    this.u += (ax + wz * v) * h; this.v += (ay - wz * u) * h; this.wz += Mz / c.Iz * h;
    if (Math.abs(this.u) < 3) { this.v *= 1 - h * 4; this.wz *= 1 - h * 4; }
    // filtros de la transferencia de peso (la suspensión tarda en cargar)
    const kf = Math.min(1, h * 9); this.axF += (ax - this.axF) * kf; this.ayF += (ay - this.ayF) * kf;
    // mundo: rumbo y posición
    this.yaw = envolver(this.yaw - this.wz * h);
    const lx = -Math.cos(this.yaw), lz = Math.sin(this.yaw), fx = Math.sin(this.yaw), fz2 = Math.cos(this.yaw);
    this.x += (this.u * fx + this.v * lx) * h; this.z += (this.u * fz2 + this.v * lz) * h;
    // dónde va sobre la carretera
    const cc = cercano(P, this.x, this.z, this.ci); this.ci = cc.i; this.lat = cc.lat;
    const lim = P.ancho[cc.i] + .75;   // orilla: muro o guardarriel
    if (Math.abs(cc.lat) > lim) {
      // choca con la orilla: se le regresa al camino y pierde la velocidad que iba hacia afuera
      const s = Math.sign(cc.lat), ex = Math.abs(cc.lat) - lim;
      const nx = P.tz[cc.i] * s, nz = -P.tx[cc.i] * s;   // normal hacia afuera
      this.x -= nx * ex; this.z -= nz * ex;
      const vwx = this.u * fx + this.v * lx, vwz = this.u * fz2 + this.v * lz, vn = vwx * nx + vwz * nz;
      if (vn > 0) {
        const nvx = vwx - nx * vn * 1.25, nvz = vwz - nz * vn * 1.25;
        this.u = (nvx * fx + nvz * fz2) * .97; this.v = nvx * lx + nvz * lz; this.wz *= .6;
        this.golpe = Math.min(1, this.golpe + vn * .15); this.estad.golpes++;
      }
    }
    this.y = alturaEn(P, this.x, this.z, cc);
    // suspensión: la carrocería sigue a las fuerzas con un resorte y su amortiguador (~1.8 Hz)
    const wn = 11.3, z0 = .55;
    const balObj = -this.ayF * .011, cabObj = this.axF * .0085;   // rad: hacia afuera en curva; trompa abajo al frenar
    this.balV += (wn * wn * (balObj - this.bal) - 2 * z0 * wn * this.balV) * h; this.bal += this.balV * h;
    this.cabV += (wn * wn * (cabObj - this.cab) - 2 * z0 * wn * this.cabV) * h; this.cab += this.cabV * h;
    const bache = (P.y[P.idx(i + 2)] - 2 * P.y[i] + P.y[P.idx(i - 2)]) * 2 + Math.sin(this.t * 37 + i) * .002 * Math.min(1, Math.abs(u) / 20);
    this.altV += (wn * wn * (-bache - this.alt) - 2 * z0 * wn * this.altV) * h; this.alt += this.altV * h;
    for (let q = 0; q < 4; q++) this.comp[q] = this.alt + this.bal * c.ry[q] * -1 + this.cab * c.rx[q] * -1;   // + = comprimida
    // ruedas: ángulo de giro (para dibujarlas)
    this.giroRueda[0] += this.w[0] * h; this.giroRueda[1] += this.w[1] * h; this.giroRueda[2] += this.w[2] * h; this.giroRueda[3] += this.w[2] * h;
    // estadísticas
    const beta = this.beta;
    this.estad.tiempo += h; if (Math.abs(beta) > .15) this.estad.derrape += h;
    this.estad.maxLat = Math.max(this.estad.maxLat, Math.abs(cc.lat) - P.ancho[cc.i]); this.estad.betaMax = Math.max(this.estad.betaMax, Math.abs(beta));
  }

  get beta() { return Math.atan2(this.v, Math.max(1, Math.abs(this.u))); }
  get vel() { return Math.hypot(this.u, this.v); }

  /* ---------- el piloto ----------
     Piensa en fuerzas, como un piloto de verdad "siente" el auto:
     1) ¿cuánto tengo que doblar para seguir la línea?  → aceleración lateral deseada
     2) ¿qué tan cruzado quiero ir?                      → rapidez de giro de la carrocería
     3) de ahí, la fuerza que debe hacer cada eje: la de adelante sale del volante (se invierte la
        curva de la llanta) y la de atrás del acelerador (más gas = más patina = menos agarre de lado). */
  piloto(h) {
    const c = this.c, P = this.P, V = Math.max(1, this.vel), beta = this.beta;
    const ver = Math.max(14, V * 1.5);
    let kMax = 0, vObj = 99;
    for (let d = 2; d < ver; d += 2) { const k = P.k[P.idx(this.ci + d)]; if (Math.abs(k) > Math.abs(kMax)) kMax = k; }
    for (let d = 0; d < Math.max(24, V * 2.4); d += 2) vObj = Math.min(vObj, P.vmax[P.idx(this.ci + d)] + d * .1);
    // 1) seguir la línea de carrera
    const ia = P.idx(this.ci + Math.round(clamp(V * .12, 1, 5)));
    const kL = P.k[ia];
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), lx = -Math.cos(this.yaw), lz = Math.sin(this.yaw);
    const vwx = this.u * fx + this.v * lx, vwz = this.u * fz + this.v * lz;
    const ci = this.ci, eLat = this.lat - P.linea[ci];               // + = a la derecha de la línea
    const vN = vwx * P.tz[ci] - vwz * P.tx[ci];                        // + = se va hacia la derecha
    const ayMax = c.mu * G * .85, ayObj = clamp(V * V * kL + .8 * eLat + 1.5 * vN, -ayMax, ayMax);   // ISO: + izquierda
    const chiP = ayObj / V;
    // modo: derrape en curvas cerradas
    const fuerte = Math.abs(kMax) > 1 / 50 && V > 11, horq = Math.abs(kMax) > 1 / 19;
    const sgn = Math.sign(kMax);
    if (this.modo === 'agarre' && fuerte) { this.modo = 'entra'; this.inicio = 0; this.ladoD = sgn; this.gas = .5; }
    if (this.modo !== 'agarre') {
      this.inicio += h;
      if (Math.abs(kMax) < 1 / 75 && Math.abs(kL) < 1 / 65 && this.inicio > .8 && this.modo !== 'sale') this.modo = 'sale';
      if (this.modo === 'sale' && Math.abs(beta) < .05) this.modo = 'agarre';
      if (V < 8) this.modo = 'agarre';   // muy lento: nada de derrape
      if (this.modo === 'sale' && fuerte) { this.modo = 'derrapa'; this.ladoD = sgn; }
      if (this.modo === 'derrapa' && sgn && sgn !== this.ladoD && Math.abs(kMax) > 1 / 40) { this.ladoD = sgn; this.inicio = 0; this.modo = 'entra'; }   // ese: péndulo al otro lado
    }
    const mag = clamp(.24 + (Math.abs(kMax) - .02) * 6.5, .24, .6);
    const bObj = this.modo === 'agarre' || this.modo === 'sale' ? 0 : -this.ladoD * mag;
    this.betaObj += (bObj - this.betaObj) * Math.min(1, h * (this.modo === 'sale' ? 2.2 : 3.5));
    // 2) giro de la carrocería: el del camino menos lo que cambia el ángulo del derrape
    const eB = beta - this.betaObj, pasado = clamp((Math.abs(eB) - .15) * 4, 0, 1);
    const psiP = chiP * (1 - pasado * .7) - 3.2 * (this.betaObj - beta);
    const Mz = c.Iz * 7 * (psiP - this.wz);
    // ayuda de estabilidad (como la asistencia de derrape de los juegos): sólo actúa si el auto se pasa
    const lim = Math.abs(this.betaObj) + .18;
    this.ayudaMz = Math.abs(beta) > lim ? -Math.sign(beta) * (Math.abs(beta) - lim) * c.Iz * 9 - this.wz * c.Iz * .0 : 0;
    this.ayudaMz += -clamp(this.wz - psiP, -3, 3) * c.Iz * (Math.abs(beta) > lim ? 1.2 : .25);
    const fuera = Math.abs(eLat) - 1.1;
    this.ayudaFy = fuera > 0 ? clamp(-(Math.sign(eLat) * fuera * 2.2 + vN * .8) * c.m * .5, -c.m * 3, c.m * 3) : 0;   // ISO: + izquierda
    // 3) fuerzas por eje (en el marco del auto)
    const Fy = (c.m * ayObj + (this.FxTot || 0) * Math.sin(beta)) / Math.cos(beta);
    const Fyf = (Mz + c.b * Fy) / c.L, Fyr = (c.a * Fy - Mz) / c.L;
    // volante: invierte la llanta delantera
    const FzF = this.Fz[0] + this.Fz[1], r = clamp(Fyf / Math.max(1, c.mu * 1.08 * FzF * Math.cos(this.delta)), -.97, .97);
    const sy = Math.tan(Math.asin(Math.abs(r)) / C_MF) / B_MF, alfa = -Math.sign(r) * sy * c.ap;
    const betaF = Math.atan2(this.v + c.a * this.wz, Math.max(1, Math.abs(this.u)));
    const dObj = clamp(betaF - alfa, -c.volMax, c.volMax);
    const vRate = this.modo === 'agarre' ? 3 : 7;
    this.delta += clamp(dObj - this.delta, -vRate * h, vRate * h);
    // acelerador / freno
    let acel = 0, freno = 0, mano = 0;
    const eV = vObj - V;
    if (this.modo === 'agarre' || this.modo === 'sale') {
      if (eV > 0) acel = clamp(eV * .3 + .3, 0, 1); else freno = clamp(-eV * .22, 0, 1);
      if (this.modo === 'sale') acel = Math.min(acel, .45 + .5 * clamp(1 - Math.abs(beta) * 5, 0, 1));
      this.gas = acel;
    } else {
      // atrás: patinando, la llanta da una fuerza total fija; lo que no va de lado va hacia adelante.
      // Se pide al motor justo la fuerza hacia adelante que deja de lado lo que hace falta (Fyr).
      const FzR = Math.max(500, this.Fz[2] + this.Fz[3]), Ftot = c.mu * FzR * .92;
      const FxrObj = Math.sqrt(Math.max(0, Ftot * Ftot - Fyr * Fyr)) + (Math.abs(beta) < Math.abs(this.betaObj) * .5 ? Ftot * .25 : 0);
      const rel = c.relaciones[this.marcha - 1] * c.final * .88, Tdisp = this.torqueMotor(Math.max(2500, this.rpm)) * rel / c.R;
      const ff = FxrObj / Math.max(1, Tdisp);
      this.gas = clamp(ff + 1.8 * (Math.abs(this.betaObj) - Math.abs(beta)) + (eV > 0 ? .02 * eV : .04 * eV), 0, 1);
      acel = this.gas;
      if (this.modo === 'entra') {
        if (horq && this.inicio < .45 && Math.abs(beta) < Math.abs(this.betaObj) * .6) { mano = 1; acel = .2; }   // horquilla: freno de mano
        else if (!horq && this.inicio < .25 && V > vObj - 1) { freno = .35; acel = .1; }                          // frenada que suelta la cola
        if (Math.abs(beta) > Math.abs(this.betaObj) * .6 || this.inicio > .7) this.modo = 'derrapa';
      }
      if (V > vObj + 2.5) { freno = Math.max(freno, clamp((V - vObj - 2.5) * .1, 0, .45)); acel *= .6; }
    }
    if (Math.abs(beta) > .9) { acel = 0; mano = 0; this.estad.trompos += h; }
    const kk = Math.min(1, h * 14);
    this.acel += (acel - this.acel) * kk; this.freno += (freno - this.freno) * kk; this.mano += (mano - this.mano) * Math.min(1, h * 20);
    if (this.corte <= 0) {
      if (this.rpm > 7300 && this.marcha < 5 && this.acel > .4) this.cambiar(1);
      else if (this.rpm < 3200 && this.marcha > 2) this.cambiar(-1);
      else if (this.freno > .3 && this.rpm < 4700 && this.marcha > 2) this.cambiar(-1);
    }
  }
  cambiar(d) { this.marcha += d; this.corte = d > 0 ? .16 : .12; this.cambio = { t: 0, dir: d, marcha: this.marcha }; }

  /* lo que necesita el dibujo */
  get volante() { return this.delta * 9; }   // vueltas del volante: dirección x relación (rad)
}
