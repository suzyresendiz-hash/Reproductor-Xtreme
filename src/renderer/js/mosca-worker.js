'use strict';
/* =============================================================================
   Cerebro de mosca (Web Worker). Red de neuronas que disparan (integrar y
   disparar con fuga, paso de 1 ms), armada con la forma de los circuitos de
   Drosophila:
   · Órgano de Johnston (el "oído" de la antena): graves, golpes y el pulso
   · Ojos (fotorreceptores) → lámina → LPLC2 (detectores de "algo que se
     acerca") → Fibra Gigante (el escape)
   · Lóbulo antenal: neuronas olfativas (12 glomérulos) → proyección, con
     inhibición lateral → cuerpos fungiformes: 2000 células de Kenyon con
     una inhibición global (APL) que deja encendidas pocas → neuronas de
     salida (acercarse / alejarse) con sinapsis que aprenden con dopamina
   · Complejo central: anillo de 32 neuronas EPG con un "bulto" de actividad
     (la brújula de la mosca) que gira con el estéreo y la novedad
   · Neuronas descendentes: P9 (caminar), MDN (reversa), Fibra Gigante
     (escape), acicalarse y giro izquierda/derecha
   · Memoria de trabajo: 27 grupitos que se quedan encendidos unos segundos
     después de cada truco (sabe qué acaba de hacer y no se repite tanto)
   · Dopamina de "sorpresa": aprende de la diferencia entre lo que esperaba y
     lo que pasó (error de predicción), como las neuronas dopaminérgicas reales
   · Sueño: cuando no hay música, repasa en silencio sus mejores momentos y
     los consolida, y lo que no usa se va desvaneciendo poquito (homeostasis)
   No es el conectoma real neurona por neurona (no se puede descargar aquí):
   es un modelo reducido con su misma arquitectura.
============================================================================= */
let semilla = 20261128, semilla2 = 777;
const NKC = 9000, NKC0 = 3000, NG = 24, NTR = 27, NTR0 = 25;   /* 27 trucos (2 nuevos de loop); los primeros 25 guardan lo aprendido */   /* las primeras 3000 son las de siempre (guardan lo aprendido) */
const ESC = NKC0 / NKC;   /* más células, cada una pesa menos: el olor sigue igual de "ralo" */
const rnd = () => { semilla |= 0; semilla = semilla + 0x6D2B79F5 | 0; let t = Math.imul(semilla ^ semilla >>> 15, 1 | semilla); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const rnd2 = () => { semilla2 = (semilla2 * 16807) % 2147483647; return semilla2 / 2147483647; };
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

/* ---------- regiones ---------- */
const GRUPOS = [
  ['jo', 64, 10], ['retI', 48, 8], ['retD', 48, 8], ['lam', 96, 6], ['lplc2', 16, 12], ['gf', 2, 6],
  ['orn', 240, 12], ['ln', 24, 10], ['pn', 72, 12], ['tiempo', 32, 12], ['herr', 24, 12], ['kc', NKC, 10], ['mbonA', 8, 25], ['mbonE', 8, 25],
  ['pam', 4, 15], ['ppl1', 4, 15], ['epg', 32, 20], ['penI', 16, 15], ['penD', 16, 15],
  ['trucos', NTR * 4, 15], ['p9', 2, 20], ['mdn', 2, 20], ['acic', 2, 20], ['giroI', 1, 20], ['giroD', 1, 20],
  ['mem', NTR * 4, 30]
];
const G = {}; let NT = 0;
for (const [n, c, tau] of GRUPOS) { G[n] = { a: NT, n: c, tau }; NT += c; }
const v = new Float32Array(NT), I = new Float32Array(NT), ext = new Float32Array(NT), bias = new Float32Array(NT), gan = new Float32Array(NT);
const dtTau = new Float32Array(NT), ref = new Uint8Array(NT), disp = new Uint8Array(NT), cuenta = new Uint16Array(NT);
for (const [n] of GRUPOS) { const g = G[n]; for (let i = g.a; i < g.a + g.n; i++) { dtTau[i] = 1 / g.tau; const nueva = n === 'mem' || (n === 'kc' && i - g.a >= NKC0) || (n === 'trucos' && i - g.a >= NTR0 * 4); gan[i] = .7 + (nueva ? rnd2() : rnd()) * .6; } }
const rango = n => { const g = G[n]; return [g.a, g.a + g.n]; };

/* ---------- conexiones (lista de salida por neurona) ---------- */
const sal = Array.from({ length: NT }, () => []);
const con = (pre, post, w) => sal[pre].push(post, w);
const todos = (A, B, w, p = 1, jit = .3) => { const [a0, a1] = rango(A), [b0, b1] = rango(B); for (let i = a0; i < a1; i++) for (let j = b0; j < b1; j++) if (rnd() < p) con(i, j, w * (1 - jit + 2 * jit * rnd())); };
// ojo → lámina (uno a uno); lámina → LPLC2 (convergen); LPLC2 → Fibra Gigante
for (let i = 0; i < 48; i++) { con(G.retI.a + i, G.lam.a + i, .9); con(G.retD.a + i, G.lam.a + 48 + i, .9); }
for (let k = 0; k < 16; k++) for (let j = 0; j < 24; j++) con(G.lam.a + Math.floor(rnd() * 96), G.lplc2.a + k, .11);
todos('lplc2', 'gf', .2);
// olfato: ORN → PN de su glomérulo; ORN → LN; LN ⊣ PN
for (let g = 0; g < NG; g++) for (let k = 0; k < 10; k++) for (let p = 0; p < 3; p++) con(G.orn.a + g * 10 + k, G.pn.a + g * 3 + p, 1.1);
todos('orn', 'ln', .22, .5); todos('ln', 'pn', -.1, 1);
// PN → células de Kenyon (cada una oye a 6 PN al azar)
for (let k = 0; k < NKC; k++) { const r = k < NKC0 ? rnd : rnd2; for (let j = 0; j < 6; j++) con(G.pn.a + Math.floor(r() * 72), G.kc.a + k, 1.15); }
/* sentidos nuevos hacia los cuerpos fungiformes: el reloj de la frase (en qué compás de las 8 va) y
   el tacto de sus herramientas (crossfader, volúmenes, graves, efectos prendidos) */
for (let k = 0; k < NKC; k++) { const r = k < NKC0 ? rnd : rnd2; if (r() < .5) con(G.tiempo.a + Math.floor(r() * 32), G.kc.a + k, .55); if (r() < .4) con(G.herr.a + Math.floor(r() * 24), G.kc.a + k, .5); }
/* memoria de trabajo: cada truco tiene un grupito de 4 que, al usarlo, se queda prendido (se excitan entre sí) unos segundos */
for (let a = 0; a < NTR * 4; a++) for (let b = 0; b < NTR * 4; b++) { if (a === b) continue; con(G.mem.a + a, G.mem.a + b, (a >> 2) === (b >> 2) ? .34 : -.012); }
for (let k = 0; k < NKC; k++) if (rnd2() < .35) con(G.mem.a + Math.floor(rnd2() * NTR * 4), G.kc.a + k, .5);   /* "lo que acabo de hacer" es parte del contexto */
for (let q = 0; q < NTR; q++) for (let j = 0; j < 4; j++) for (let jj = 0; jj < 4; jj++) con(G.mem.a + q * 4 + j, G.trucos.a + q * 4 + jj, -.035);   /* no repetir el mismo truco en seguida */
// el reloj también le avisa directo a los trucos (el final de la frase es buen momento)
for (let q = 0; q < NTR; q++) for (let j = 0; j < 4; j++) con(G.tiempo.a + 28 + j, G.trucos.a + q * 4 + j, .05);
// KC → MBON: sinapsis que aprenden (aparte, en una matriz)
const KM = 3.2 * ESC, NM = 16, W = new Float32Array(NKC * NM); for (let i = 0; i < W.length; i++) W[i] = .03 + rnd() * .04;
/* KC → trucos: lo que la mosca aprende de "en este momento de la música, este truco salió bien" */
const KT = 2.2 * ESC, WT = new Float32Array(NKC * NTR); for (let i = 0; i < WT.length; i++) WT[i] = .01 + rnd() * .02;
// trucos: cada uno es un grupo de 4 neuronas que se excitan entre sí y apagan a los demás (gana uno)
for (let a = 0; a < NTR * 4; a++) for (let b = 0; b < NTR * 4; b++) { if (a === b) continue; con(G.trucos.a + a, G.trucos.a + b, (a >> 2) === (b >> 2) ? .2 : -.09); }
// MBON → descendentes; dopamina con un poco de retroalimentación de las MBON
todos('mbonA', 'p9', .45); todos('mbonE', 'mdn', .32); todos('mbonA', 'pam', .08); todos('mbonE', 'ppl1', .08);
todos('mbonA', 'mdn', -.3); todos('mbonE', 'p9', -.3);
for (let j = 16; j < 32; j++) con(G.jo.a + j, G.p9.a + (j & 1), .035);   // los graves empujan a caminar
// anillo EPG: se excitan los vecinos, todos se inhiben (Δ7) → un solo bulto; PEN lo hacen girar
for (let i = 0; i < 32; i++) {
  for (const d of [-2, -1, 1, 2]) con(G.epg.a + i, G.epg.a + (i + d + 32) % 32, d * d === 1 ? 1.5 : .7);
  for (let j = 0; j < 32; j++) { const dd = Math.min(Math.abs(i - j), 32 - Math.abs(i - j)); if (dd > 3) con(G.epg.a + i, G.epg.a + j, -.13); }
  con(G.epg.a + i, G.penI.a + (i >> 1), .9); con(G.epg.a + i, G.penD.a + (i >> 1), .9);
}
for (let k = 0; k < 16; k++) { con(G.penI.a + k, G.epg.a + ((2 * k - 2 + 32) % 32), 2.1); con(G.penI.a + k, G.epg.a + ((2 * k - 1 + 32) % 32), 2.1); con(G.penD.a + k, G.epg.a + ((2 * k + 2) % 32), 2.1); con(G.penD.a + k, G.epg.a + ((2 * k + 3) % 32), 2.1); }
todos('penI', 'giroI', .25); todos('penD', 'giroD', .25);
// CSR
const ini = new Uint32Array(NT + 1); let tot = 0; for (let i = 0; i < NT; i++) { ini[i] = tot; tot += sal[i].length / 2; } ini[NT] = tot;
const dst = new Uint32Array(tot), pes = new Float32Array(tot);
for (let i = 0, e = 0; i < NT; i++) for (let k = 0; k < sal[i].length; k += 2, e++) { dst[e] = sal[i][k]; pes[e] = sal[i][k + 1]; }
sal.length = 0;
const SINAPSIS = tot + NKC * (NM + NTR);

// umbrales y "ganas" de base
for (let i = G.lplc2.a; i < G.lplc2.a + 16; i++) bias[i] = -.6;
for (let i = G.kc.a; i < G.kc.a + NKC; i++) bias[i] = -.35;
for (let i = G.trucos.a; i < G.trucos.a + NTR * 4; i++) bias[i] = -.15;
for (let i = G.mem.a; i < G.mem.a + NTR * 4; i++) bias[i] = -.25;
for (let i = G.gf.a; i < G.gf.a + 2; i++) bias[i] = -2.3;
for (let i = G.retI.a; i < G.retD.a + 48; i++) bias[i] = .25;
for (let i = G.epg.a; i < G.epg.a + 32; i++) bias[i] = .45;
for (let i = G.orn.a; i < G.orn.a + NG * 10; i++) bias[i] = .25;

/* ---------- entrada: rasgos de la música ---------- */
let centro = 0; const epgVivo = new Float32Array(32);
let F = {}, olorVivo = new Float32Array(NG), premioT = 0, premioV = 0, arranque = 60;
function entradas() {
  const f = F, fase = f.fase || 0;
  const jo = [(f.kick || 0) * 3.2, (f.bajo || 0) * 1.7, Math.exp(-fase * 9) * 1.6 * (f.sonando ? 1 : 0), (f.energia || 0) * 1.3];
  for (let i = 0; i < 64; i++) ext[G.jo.a + i] = jo[i >> 4] * gan[G.jo.a + i];
  for (let i = 0; i < 48; i++) { ext[G.retI.a + i] = (f.agI || 0) * 4 * gan[G.retI.a + i]; ext[G.retD.a + i] = (f.agD || 0) * 4 * gan[G.retD.a + i]; }
  const tr = Math.max(0, f.dAgudo || 0) * 9; for (let i = 0; i < 96; i++) ext[G.lam.a + i] = tr * gan[G.lam.a + i];
  for (let i = 0; i < 16; i++) ext[G.lplc2.a + i] = (f.riser || 0) * 1.3 * gan[G.lplc2.a + i];
  olorVivo.set([f.energia || 0, f.voz || 0, f.bateria || 0, f.bajo || 0, f.brillo || 0, f.novedad || 0, Math.max(0, f.cambio || 0) * 3, Math.max(0, -(f.cambio || 0)) * 3, f.progreso || 0, f.tempo || 0, f.parteM || 0, f.parteO || 0, f.dropCerca || 0, f.finFrase || 0, f.otroListo || 0, f.sinTruco || 0,
    f.otroEnergia || 0, f.otroVoz || 0, f.choqueVoz || 0, f.compat || 0, f.tempoCerca || 0, f.aMezcla || 0, f.usuario || 0, f.herramientas || 0]);
  // reloj de la frase: cada grupo de 4 neuronas responde a un compás de los 8
  { const ff = (f.faseFrase || 0) * 8; for (let i = 0; i < 32; i++) { const c = (i >> 2) + .5, dd = Math.min(Math.abs(ff - c), 8 - Math.abs(ff - c)); ext[G.tiempo.a + i] = (f.sonando ? 1.6 : 0) * Math.exp(-dd * dd * 2) * gan[G.tiempo.a + i]; } }
  // tacto de las herramientas
  { const h = f.tacto || []; for (let i = 0; i < 24; i++) ext[G.herr.a + i] = (h[i % h.length] || 0) * 1.5 * gan[G.herr.a + i]; }
  for (let g = 0; g < NG; g++) for (let k = 0; k < 10; k++) { const i = G.orn.a + g * 10 + k; ext[i] = olorVivo[g] * 1.8 * gan[i]; }
  const av = clamp(((f.agD || 0) - (f.agI || 0)) * 6 + (f.novedad || 0) * 1.2, -1.2, 1.2);
  for (let k = 0; k < 16; k++) { ext[G.penI.a + k] = Math.max(0, -av) * .8 - .3; ext[G.penD.a + k] = Math.max(0, av) * .8 - .3; }
  /* si el bulto del anillo se apaga, la mosca "se reorienta": se vuelve a encender donde estaba */
  let epgS = 0; for (let k = 0; k < 32; k++) epgS += epgVivo[k];
  if (epgS < .5 && arranque <= 0) { arranque = 40; centro = Math.round(bulto * 32) % 32; }
  for (let k = 0; k < 32; k++) ext[G.epg.a + k] = 0;
  if (arranque > 0) { arranque--; for (let d = -1; d <= 1; d++) ext[G.epg.a + (centro + d + 32) % 32] = 2; }
  for (let i = 0; i < 2; i++) { ext[G.p9.a + i] = (f.energia || 0) * .45 + (f.sonando ? .2 : -.4); ext[G.mdn.a + i] = Math.max(0, -(f.cambio || 0)) * 2.2; ext[G.acic.a + i] = (f.aburrido || 0) * 1.25 - .15; }
  const dr = f.drives || []; for (let q = 0; q < NTR; q++) for (let j = 0; j < 4; j++) { const i = G.trucos.a + q * 4 + j; ext[i] = (dr[q] || 0) * 1.25 * gan[i]; }
  for (let i = 0; i < NTR * 4; i++) ext[G.mem.a + i] = memT > 0 && (i >> 2) === memPulso ? 2.2 : (f.sonando ? 0 : -.6);   /* sin música, la memoria se apaga */
  const pr = premioT > 0 ? premioV : 0;
  const emocion = Math.max(0, (f.novedad || 0) - .35) * 2.6 * (f.energia || 0);   /* subidón: la dopamina también se dispara con los drops */
  for (let i = 0; i < 4; i++) { ext[G.pam.a + i] = Math.max(0, pr) * 2.5 + emocion; ext[G.ppl1.a + i] = Math.max(0, -pr) * 2.5; }
}

/* ---------- un paso de 1 ms ---------- */
let apl = 0, kcUlt = 0, pasoN = 0;
const traza = new Float32Array(NKC);
const decae = Math.exp(-1 / 5);
const RUIDO = new Float32Array(65536); for (let i = 0; i < RUIDO.length; i++) RUIDO[i] = (Math.random() - .5) * .35; let rp = 0;
let memPulso = -1, memT = 0;   /* qué truco acaba de hacer (para encender su grupito de memoria) */
function paso() {
  const kc0 = G.kc.a, kc1 = kc0 + NKC, m0 = G.mbonA.a, t0 = G.trucos.a;
  for (let i = 0; i < NT; i++) {
    if (ref[i]) { ref[i]--; v[i] = 0; disp[i] = 0; continue; }
    let ent = I[i] + ext[i] + bias[i] + RUIDO[rp = (rp + 7919) & 65535];
    if (i >= kc0 && i < kc1) ent -= apl;
    v[i] += dtTau[i] * (ent - v[i]);
    if (v[i] >= 1) { v[i] = 0; ref[i] = 2; disp[i] = 1; cuenta[i]++; } else disp[i] = 0;
  }
  for (let i = 0; i < NT; i++) I[i] *= decae;
  let nkc = 0;
  for (let i = 0; i < NT; i++) {
    if (!disp[i]) continue;
    for (let e = ini[i]; e < ini[i + 1]; e++) I[dst[e]] += pes[e];
    if (i >= kc0 && i < kc1) { nkc++; const kk = i - kc0, o = kk * NM; for (let m = 0; m < NM; m++) I[m0 + m] += W[o + m] * KM; const ot = kk * NTR; for (let q = 0; q < NTR; q++) { const w = WT[ot + q] * KT; I[t0 + q * 4] += w; I[t0 + q * 4 + 1] += w; I[t0 + q * 4 + 2] += w; I[t0 + q * 4 + 3] += w; } traza[kk] += 1; }
  }
  apl = apl * .93 + nkc * .03 * ESC; kcUlt = nkc;
  if (memT > 0) memT--;
  if ((pasoN++ & 15) === 0) for (let k = 0; k < NKC; k++) traza[k] *= .9;   /* rastro de qué KC estuvieron activas (~150 ms) */
  for (let k = 0; k < 32; k++) epgVivo[k] = epgVivo[k] * .995 + disp[G.epg.a + k];
  if (premioT > 0) premioT--;
}

/* ---------- oler canciones candidatas (sólo la vía olfativa, aparte del cerebro vivo) ---------- */
const esperado = new Float32Array(NTR), recuerdos = []; let dopa = 0, suenos = 0, ultSueno = 0;
function reforzar(q, ks, vs, lr) { for (let i = 0; i < ks.length; i++) { const o = ks[i] * NTR + q; WT[o] = clamp(WT[o] + lr * vs[i], .002, .25); } }
/* sueño: sin música, cada ~3 s repasa un buen (o mal) momento y lo consolida; lo que no usa regresa poquito a la calma */
function sonar() {
  if (F.sonando || !recuerdos.length || performance.now() - ultSueno < 3000) return;
  ultSueno = performance.now();
  const r = recuerdos[Math.floor(Math.random() * recuerdos.length)];
  reforzar(r.k, r.ks, r.vs, .006 * r.valor / Math.sqrt(ESC)); r.veces++; suenos++;
  if (r.veces >= 4) recuerdos.splice(recuerdos.indexOf(r), 1);
  for (let i = 0; i < WT.length; i += 1 + (i & 3)) WT[i] += (.015 - WT[i]) * .0005;
  memPulso = r.k; memT = 120;   /* se ve en su memoria qué está soñando */
}
const ultimos = new Map(), elig = []; let premios = 0, felicidad = 0; const trEma = new Float32Array(NTR);
function oler(olor) {
  const [o0] = rango('orn'), [p0, p1] = rango('pn'), [l0, l1] = rango('ln'), kc0 = G.kc.a;
  const vv = new Float32Array(NT), II = new Float32Array(NT), rf = new Uint8Array(NT), kcN = new Uint16Array(NKC), mb = new Float32Array(NM);
  let ap = 0;
  const activos = i => (i >= o0 && i < p1) || (i >= l0 && i < l1) || (i >= kc0 && i < kc0 + NKC);
  for (let t = 0; t < 160; t++) {
    const sp = [];
    for (let i = o0; i < kc0 + NKC; i++) {
      if (!activos(i)) continue;
      if (rf[i]) { rf[i]--; vv[i] = 0; continue; }
      let e = II[i] + bias[i];
      if (i < o0 + NG * 10) { const g = ((i - o0) / 10) | 0; e += (olor[g] || 0) * 1.8 * gan[i]; }
      if (i >= kc0) e -= ap;
      vv[i] += dtTau[i] * (e - vv[i]);
      if (vv[i] >= 1) { vv[i] = 0; rf[i] = 2; sp.push(i); }
    }
    for (let i = o0; i < kc0 + NKC; i++) II[i] *= decae;
    let nk = 0;
    for (const i of sp) {
      for (let e = ini[i]; e < ini[i + 1]; e++) { const d = dst[e]; if (activos(d)) II[d] += pes[e]; }
      if (i >= kc0) { nk++; kcN[i - kc0]++; const o = (i - kc0) * NM; for (let m = 0; m < NM; m++) mb[m] += W[o + m] * KM; }
    }
    ap = ap * .93 + nk * .03 * ESC;
  }
  let a = 0, e = 0; for (let m = 0; m < 8; m++) { a += mb[m]; e += mb[m + 8]; }
  const kcs = []; for (let k = 0; k < NKC; k++) if (kcN[k] > 0) kcs.push(k);
  return { valor: (a - e) / Math.max(1e-6, a + e), kcs };
}
function aprender(kcs, r) {
  const lr = .004 * r;
  for (const k of kcs) { const o = k * NM; for (let m = 0; m < 8; m++) { W[o + m] = clamp(W[o + m] + lr, .005, .2); W[o + 8 + m] = clamp(W[o + 8 + m] - lr, .005, .2); } }
}

/* ---------- reloj: corre en tiempo real ---------- */
let t0 = performance.now(), simMs = 0, rep = 0, pasosS = 0, cargaMs = 0;
const ema = {}; for (const [n] of GRUPOS) ema[n] = 0;
let bulto = 0, bultoK = 0, epgR = new Float32Array(32);
function reloj() {
  const ahora = performance.now(), atraso = Math.min(60, ahora - t0 - simMs);
  const c0 = performance.now();
  entradas(); sonar();
  for (let k = 0; k < atraso; k++) { paso(); simMs++; pasosS++; }
  if (ahora - t0 - simMs > 200) simMs = ahora - t0;   // si se atrasa mucho (pestaña dormida) no intenta alcanzar
  cargaMs += performance.now() - c0;
  if (ahora - rep >= 33) {
    const dt = Math.max(1, ahora - rep) / 1000; rep = ahora;
    const tasas = {};
    for (const [n] of GRUPOS) { const g = G[n]; let s = 0; for (let i = g.a; i < g.a + g.n; i++) s += cuenta[i]; const hz = s / g.n / dt; ema[n] = ema[n] * .8 + hz * .2; tasas[n] = +ema[n].toFixed(1); }
    let x = 0, y = 0; for (let i = 0; i < 32; i++) { epgR[i] = epgR[i] * .8 + cuenta[G.epg.a + i] * .2; x += Math.cos(i / 32 * 2 * Math.PI) * epgR[i]; y += Math.sin(i / 32 * 2 * Math.PI) * epgR[i]; }
    bulto = (Math.atan2(y, x) / (2 * Math.PI) + 1) % 1; bultoK = Math.hypot(x, y);
    const spk = new Uint8Array(cuenta.length); for (let i = 0; i < cuenta.length; i++) spk[i] = Math.min(255, cuenta[i]);
    cuenta.fill(0);
    const tr = new Float32Array(NTR); for (let q = 0; q < NTR; q++) { let sm = 0; for (let j = 0; j < 4; j++) sm += spk[G.trucos.a + q * 4 + j]; trEma[q] = trEma[q] * .6 + sm / 4 / dt * .4; tr[q] = trEma[q]; }
    self.postMessage({ tipo: 'estado', trucos: tr, premios, felicidad, spk, tasas, bulto, bultoK, kcActivas: kcUlt, suenos, dopa: +dopa.toFixed(2), soñando: !F.sonando && recuerdos.length > 0, carga: cargaMs / (dt * 1000), pasosS: Math.round(pasosS / dt) }, [spk.buffer]);
    cargaMs = 0; pasosS = 0;
  }
}

self.onmessage = e => {
  const m = e.data;
  if (m.cmd === 'rasgos') F = m.f;
  else if (m.cmd === 'oler') { const r = m.candidatos.map(c => { const o = oler(Float32Array.from(c.olor)); ultimos.set(c.id, o.kcs); return { id: c.id, valor: o.valor, nkc: o.kcs.length }; }); self.postMessage({ tipo: 'olores', pedido: m.pedido, r }); }
  else if (m.cmd === 'actuo') { elig[m.k] = Float32Array.from(traza); memPulso = m.k; memT = 220; }
  else if (m.cmd === 'premioTruco') {
    const e = elig[m.k];
    /* dopamina de sorpresa: aprende de lo que NO esperaba (si siempre le sale bien, ya no hay tanto que aprender) */
    const sorpresa = m.valor - esperado[m.k]; esperado[m.k] += .15 * sorpresa;
    if (e) {
      let mx = 1e-6; for (const v of e) if (v > mx) mx = v;
      const ks = [], vs = []; for (let k = 0; k < NKC; k++) if (e[k] > .05 * mx) { ks.push(k); vs.push(e[k] / mx); }
      reforzar(m.k, ks, vs, .03 * (.5 * m.valor + .5 * sorpresa) / Math.sqrt(ESC));
      if (Math.abs(m.valor) > .3) { recuerdos.push({ k: m.k, ks: Uint16Array.from(ks), vs: Float32Array.from(vs), valor: m.valor, veces: 0 }); if (recuerdos.length > 40) recuerdos.shift(); }
    }
    premioT = 450; premioV = m.valor; dopa = sorpresa; if (m.valor > 0) premios++; felicidad = felicidad * .85 + m.valor * .15;
  }
  else if (m.cmd === 'premio') { const kcs = ultimos.get(m.id); if (kcs) aprender(kcs, m.valor); premioT = 400; premioV = m.valor; }
  else if (m.cmd === 'pesos') { const q = new Uint8Array(W.length + WT.length); for (let i = 0; i < W.length; i++) q[i] = Math.round(W[i] / .2 * 255); for (let i = 0; i < WT.length; i++) q[W.length + i] = Math.round(WT[i] / .25 * 255); self.postMessage({ tipo: 'pesos', q, premios, felicidad }); }
  else if (m.cmd === 'cargarPesos' && m.q) {
    /* lo aprendido en versiones con menos neuronas o menos trucos pasa a las primeras filas */
    const q = m.q;
    for (const [nk, nt] of [[NKC, NTR], [NKC, 25], [3000, 25], [3000, 24], [2000, 24], [2000, 16], [1200, 0]]) {
      if (q.length !== nk * NM + nk * nt) continue;
      for (let k = 0; k < Math.min(nk, NKC); k++) { for (let j = 0; j < NM; j++) W[k * NM + j] = Math.max(.005, q[k * NM + j] / 255 * .2); for (let t = 0; t < Math.min(nt, NTR); t++) WT[k * NTR + t] = Math.max(.002, q[nk * NM + k * nt + t] / 255 * .25); }
      /* las células nuevas nacen sabiendo lo general de las viejas (el promedio de lo que aprendieron) */
      if (nk < NKC) { for (let j = 0; j < NM; j++) { let sm = 0; for (let k = 0; k < nk; k++) sm += W[k * NM + j]; for (let k = nk; k < NKC; k++) W[k * NM + j] = sm / nk; } for (let t = 0; t < Math.min(nt, NTR); t++) { let sm = 0; for (let k = 0; k < nk; k++) sm += WT[k * NTR + t]; for (let k = nk; k < NKC; k++) WT[k * NTR + t] = sm / nk; } }
      break;
    }
    if (m.premios != null) premios = m.premios; if (m.felicidad != null) felicidad = m.felicidad;
  }
};
const mapa = {}; for (const [n] of GRUPOS) mapa[n] = [G[n].a, G[n].n];
self.postMessage({ tipo: 'listo', neuronas: NT, sinapsis: SINAPSIS, mapa });
setInterval(reloj, 10);
