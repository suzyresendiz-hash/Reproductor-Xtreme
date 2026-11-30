'use strict';
/* =============================================================================
   Analizador del DJ (Web Worker): recibe una canción ya decodificada y saca
   1) la onda en tres colores (graves, medios, agudos)
   2) el BPM y la rejilla de tiempos y compases
   3) la energía por compás, los drops y los puntos de mezcla (entrada/salida)
   4) la tonalidad (rueda Camelot)
   5) las máscaras de los stems (voz, batería, bajo; el resto es "otros"):
      separación por procesamiento de señal — armónico/percusivo (filtro de
      medianas) + lo que está al centro del estéreo para la voz.
============================================================================= */
const N = 2048, HOP = 512, LOG = 11;
const rev = new Uint32Array(N); for (let i = 0; i < N; i++) { let r = 0; for (let b = 0; b < LOG; b++) r |= ((i >> b) & 1) << (LOG - 1 - b); rev[i] = r; }
const CS = new Float64Array(N / 2), SN = new Float64Array(N / 2); for (let i = 0; i < N / 2; i++) { CS[i] = Math.cos(2 * Math.PI * i / N); SN[i] = -Math.sin(2 * Math.PI * i / N); }
const WIN = new Float32Array(N); for (let i = 0; i < N; i++) WIN[i] = Math.sqrt(.5 - .5 * Math.cos(2 * Math.PI * i / N));
function fft(re, im) {
  for (let i = 0; i < N; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let size = 2; size <= N; size <<= 1) {
    const half = size >> 1, step = N / size;
    for (let i = 0; i < N; i += size) for (let j = 0, k = 0; j < half; j++, k += step) {
      const c = CS[k], s = SN[k], a = i + j, b = a + half;
      const tr = re[b] * c - im[b] * s, ti = re[b] * s + im[b] * c;
      re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
    }
  }
}
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const smooth = (x, a, b) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/* bandas de las máscaras: las primeras 32 casillas una por una (graves finos), luego en escala logarítmica */
function bandas() {
  const nb = 256, bandOf = new Uint8Array(N / 2 + 1);
  const lin = 64, resto = nb - lin, k0 = lin, k1 = N / 2;
  for (let k = 0; k <= N / 2; k++) {
    if (k < lin) bandOf[k] = k;
    else bandOf[k] = Math.min(nb - 1, lin + Math.floor(Math.log(k / k0) / Math.log((k1 + 1) / k0) * resto));
  }
  return { nb, bandOf };
}

self.onmessage = e => {
  const { id, L, R, sr, ligero } = e.data;
  try { analizar(id, L, R, sr, !!ligero); } catch (err) { self.postMessage({ id, tipo: 'error', msg: String(err && err.message || err) }); }
};

function analizar(id, L, R, sr, ligero) {
  const len = L.length, dur = len / sr;
  const prog = p => self.postMessage({ id, tipo: 'progreso', p });

  /* ---------- 1) onda de tres colores (100 por segundo) y envolvente de golpes ---------- */
  const FPS = 100, hopW = sr / FPS, nW = Math.ceil(len / hopW);
  const wl = new Float32Array(nW), wm = new Float32Array(nW), wh = new Float32Array(nW);
  const eLo = new Float32Array(nW), eMi = new Float32Array(nW), eHi = new Float32Array(nW);
  const aLo = 1 - Math.exp(-2 * Math.PI * 180 / sr), aHi = 1 - Math.exp(-2 * Math.PI * 2500 / sr);
  let l1 = 0, l2 = 0, h1 = 0, sumaC = 0;
  for (let b = 0; b < nW; b++) {
    const i0 = Math.floor(b * hopW), i1 = Math.min(len, Math.floor((b + 1) * hopW));
    let pl = 0, pm = 0, ph = 0, sl = 0, sm = 0, sh = 0;
    for (let i = i0; i < i1; i++) {
      const x = (L[i] + R[i]) * .5; sumaC += x * x;
      l1 += aLo * (x - l1); l2 += aLo * (l1 - l2); h1 += aHi * (x - h1);
      const lo = l2, hi = x - h1, mi = x - lo - hi;
      const al = Math.abs(lo), am = Math.abs(mi), ah = Math.abs(hi);
      if (al > pl) pl = al; if (am > pm) pm = am; if (ah > ph) ph = ah;
      sl += lo * lo; sm += mi * mi; sh += hi * hi;
    }
    const n = Math.max(1, i1 - i0);
    wl[b] = pl; wm[b] = pm; wh[b] = ph; eLo[b] = sl / n; eMi[b] = sm / n; eHi[b] = sh / n;
  }
  const q8 = a => { let m = 1e-9; for (const v of a) if (v > m) m = v; const o = new Uint8Array(a.length); for (let i = 0; i < a.length; i++) o[i] = Math.min(255, Math.round(Math.sqrt(a[i] / m) * 255)); return o; };
  const onda = { lo: q8(wl), mi: q8(wm), hi: q8(wh), fps: FPS };
  self.postMessage({ id, tipo: 'onda', onda, dur }, [onda.lo.buffer, onda.mi.buffer, onda.hi.buffer]);
  prog(.08);

  /* ---------- 2) BPM y rejilla ---------- */
  const on = new Float32Array(nW);
  for (let b = 1; b < nW; b++) {
    const d = k => Math.max(0, Math.log(1e-7 + k[b]) - Math.log(1e-7 + k[b - 1]));
    on[b] = d(eLo) * 1.4 + d(eMi) * .8 + d(eHi) * .6;
  }
  // se quita la tendencia lenta (promedio móvil de 1 s)
  { const t = Float32Array.from(on), W = 50; let s = 0; for (let b = 0; b < nW; b++) { s += t[b]; if (b >= W) s -= t[b - W]; on[b] = Math.max(0, t[b] - s / Math.min(b + 1, W)); } }
  let mean = 0; for (const v of on) mean += v; mean /= nW;
  const lagMin = Math.floor(60 * FPS / 190), lagMax = Math.ceil(60 * FPS / 65);
  const ac = new Float32Array(lagMax + 2);
  for (let lag = lagMin; lag <= lagMax + 1; lag++) { let s = 0; for (let b = lag; b < nW; b++) s += (on[b] - mean) * (on[b - lag] - mean); ac[lag] = s / (nW - lag); }
  let best = -1e9, bl = 0;
  for (let lag = lagMin; lag <= lagMax; lag++) {
    const bpm = 60 * FPS / lag, peso = Math.exp(-.5 * Math.pow(Math.log2(bpm / 122) / .55, 2));
    const sc = (ac[lag] + .5 * (2 * lag <= lagMax + 1 ? ac[2 * lag] || 0 : 0)) * (.6 + .4 * peso);
    if (sc > best) { best = sc; bl = lag; }
  }
  // fino: prueba BPMs cercanos con un "peine" a lo largo de toda la canción (fase incluida)
  const interp = t => { const i = Math.floor(t), f = t - i; return i + 1 < nW && i >= 0 ? on[i] * (1 - f) + on[i + 1] * f : 0; };
  const peine = (per, fase) => { let s = 0, n = 0; for (let t = fase; t < nW - 1; t += per) { s += interp(t) + .5 * interp(t + per / 2) * 0; n++; } return n ? s / n : 0; };
  let bpm0 = 60 * FPS / bl, mejor = { sc: -1, bpm: bpm0, fase: 0 };
  for (let bpm = bpm0 * .97; bpm <= bpm0 * 1.03; bpm += .02) {
    const per = 60 * FPS / bpm;
    for (let f = 0; f < per; f += .5) { const sc = peine(per, f); if (sc > mejor.sc) mejor = { sc, bpm, fase: f }; }
  }
  /* afinar el tempo con la "deriva": en tramos de ~15 s se mide cuánto se adelanta o se atrasa la
     rejilla; si se va corriendo, el tempo real es otro (p. ej. 127.94 y no 128). Así no se desfasa
     a media canción. Lo que no se puede explicar con una recta dice si el tempo es estable. */
  // golpes graves (bombo): la referencia más firme para la rejilla
  const onL = new Float32Array(nW); { let mx = 1e-12; for (let b = 1; b < nW; b++) { onL[b] = Math.max(0, Math.sqrt(eLo[b]) - Math.sqrt(eLo[b - 1])); if (onL[b] > mx) mx = onL[b]; } for (let b = 0; b < nW; b++) onL[b] /= mx; }   /* sin logaritmo: un break sin bombo pesa poco */
  const iL = t => { const i = Math.floor(t), f = t - i; return i + 1 < nW && i >= 0 ? onL[i] * (1 - f) + onL[i + 1] * f : 0; };
  const ajustar = (perF, faseF) => {
    const seg = Math.max(perF * 16, FPS * 15), pts = [];
    for (let a = 0; a + seg <= nW; a += seg / 2) {
      let bs = -1, bd = 0, suma = 0, nn = 0;
      for (let d = -perF / 2; d < perF / 2; d += .25) { let sm = 0; const k0 = Math.ceil((a - faseF - d) / perF); for (let t = faseF + d + k0 * perF; t < a + seg; t += perF) sm += iL(t); suma += sm; nn++; if (sm > bs) { bs = sm; bd = d; } }
      const prom = suma / Math.max(1, nn);
      pts.push({ t: a + seg / 2, d: bd, w: Math.max(0, bs - prom * 1.3) });   /* tramo sin golpes claros (p. ej. un break) → casi no cuenta */
    }
    if (pts.length < 3) return { A: pts.length ? pts[0].d : 0, B: 0, res: 0 };
    // se toma como base el tramo más claro y se "desenvuelve" desde ahí
    let ref = 0; pts.forEach((q, i) => { if (q.w > pts[ref].w) ref = i; });
    const wMed = pts.map(q => q.w).sort((x, y) => x - y)[Math.floor(pts.length / 2)];
    const acercar = (q, meta) => { while (q.d - meta > perF / 2) q.d -= perF; while (q.d - meta < -perF / 2) q.d += perF; };
    { let meta = pts[ref].d; for (let i = ref + 1; i < pts.length; i++) { acercar(pts[i], meta); if (pts[i].w >= wMed * .6) meta = pts[i].d; } }
    { let meta = pts[ref].d; for (let i = ref - 1; i >= 0; i--) { acercar(pts[i], meta); if (pts[i].w >= wMed * .6) meta = pts[i].d; } }
    for (const q of pts) if (q.w < wMed * .6) q.w *= .1;   /* tramos dudosos (un break sólo con hi-hats) casi no cuentan */
    let A = pts[ref].d, B = 0, res = 0;
    for (let pass = 0; pass < 3; pass++) {
      let W = 0, St = 0, Sd = 0; for (const q of pts) { W += q.w; St += q.w * q.t; Sd += q.w * q.d; }
      if (W <= 0) break;
      const mt = St / W, md = Sd / W; let num = 0, den = 0; for (const q of pts) { num += q.w * (q.t - mt) * (q.d - md); den += q.w * (q.t - mt) ** 2; }
      B = den > 0 ? num / den : 0; A = md - B * mt; res = 0; for (const q of pts) res += q.w * (q.d - (A + B * q.t)) ** 2; res = Math.sqrt(res / W);
      for (const q of pts) if (Math.abs(q.d - (A + B * q.t)) > perF * .12) q.w = 0;   /* fuera los tramos que no cuadran */
    }
    return { A, B, res };
  };
  let perF = 60 * FPS / mejor.bpm, faseF = mejor.fase, residuo = 0;
  for (let it = 0; it < 3; it++) { const r = ajustar(perF, faseF); faseF += r.A; perF *= 1 + r.B; residuo = r.res; }
  let bpm = 60 * FPS / perF;
  // un BPM entero sólo si de verdad lo es (casi nada de diferencia): si no, se respeta el exacto
  { const ent = Math.round(bpm); if (Math.abs(ent - bpm) < .03) { const pe = 60 * FPS / ent, r = ajustar(pe, faseF); if (r.res <= residuo * 1.1 + .3) { bpm = ent; perF = pe; faseF += r.A; residuo = r.res; } } }
  while (faseF < 0) faseF += perF; while (faseF >= perF) faseF -= perF;
  // confianza: qué tanto pegan los golpes en la rejilla comparado con entre golpes
  const enRej = peine(perF, faseF), entre = peine(perF, faseF + perF / 2);
  const confianza = clamp((enRej - entre) / (enRej + 1e-9), 0, 1), estable = residuo / FPS * 1000 < 24;
  const per = 60 / bpm, t0 = faseF / FPS;   // segundos
  let primer = t0; while (primer - per > -.03) primer -= per; primer = Math.max(0, primer);
  const nBeats = Math.floor((dur - primer) / per) + 1;
  // compás: el tiempo del compás donde pegan más los graves
  const enBeat = k => { const b = Math.round((primer + k * per) * FPS); let s = 0; for (let j = b - 2; j <= b + 3; j++) if (j > 0 && j < nW) s += eLo[j] + on[j] * .02; return s; };
  // y la caja (medios/agudos) suele caer en el 2 y el 4
  const enCaja = k => { const b = Math.round((primer + k * per) * FPS); let s = 0; for (let j = b - 2; j <= b + 3; j++) if (j > 0 && j < nW) s += eMi[j] + eHi[j] * 3; return s; };
  const sumas = [0, 0, 0, 0], cajas = [0, 0, 0, 0]; for (let k = 0; k < nBeats; k++) { sumas[k % 4] += enBeat(k); cajas[k % 4] += enCaja(k); }
  const mS = Math.max(...sumas) || 1, mC = Math.max(...cajas) || 1;
  const pts = [0, 1, 2, 3].map(o => sumas[o] / mS + (cajas[(o + 1) % 4] + cajas[(o + 3) % 4] - cajas[o] - cajas[(o + 2) % 4]) / mC);
  let off = pts.indexOf(Math.max(...pts));
  prog(.14);

  /* ---------- 3) energía por compás, drops y puntos de mezcla ---------- */
  let sL = 0, sM = 0, sH = 0, nOn = 0; for (let b = 0; b < nW; b++) { sL += eLo[b]; sM += eMi[b]; sH += eHi[b]; }
  { const sorted = Float32Array.from(on).sort(), thr = sorted[Math.floor(nW * .9)] || 0; for (let b = 0; b < nW; b++) if (on[b] > thr * .6 && on[b] > 0) nOn++; }
  const tot = sL + sM + sH + 1e-12;
  const derivar = off => {
    const barra = 4 * per, b0 = primer + off * per;   // primer tiempo fuerte
    const nBar = Math.max(1, Math.floor((dur - b0) / barra));
    const eBar = new Float32Array(nBar);
    for (let k = 0; k < nBar; k++) { const a = Math.floor((b0 + k * barra) * FPS), b = Math.min(nW, Math.floor((b0 + (k + 1) * barra) * FPS)); let s = 0; for (let j = a; j < b; j++) s += eLo[j] + eMi[j] + eHi[j] * 2; eBar[k] = Math.sqrt(s / Math.max(1, b - a)); }
    let mx = 1e-9; for (const v of eBar) if (v > mx) mx = v; for (let k = 0; k < nBar; k++) eBar[k] /= mx;
    const drops = [];
    for (let k = 4; k < nBar; k++) { const prev = (eBar[k - 1] + eBar[k - 2] + eBar[k - 3] + eBar[k - 4]) / 4; if (eBar[k] - prev > .22 && eBar[k] > .6 && k % 4 === 0) drops.push(k); }
    /* ---------- escaneo de la canción: intro, subidas, drops, pausas y final ----------
       0 intro · 1 normal · 2 subida · 3 drop · 4 pausa · 5 final */
    const kBar = new Float32Array(nBar), hBar = new Float32Array(nBar);
    for (let k = 0; k < nBar; k++) {
      let sk = 0, sh = 0, n = 0;
      for (let q = 0; q < 4; q++) { const bb = Math.round((b0 + k * barra + q * per) * FPS); for (let j = bb - 1; j <= bb + 2; j++) if (j > 0 && j < nW) { sk += eLo[j]; n++; } }
      const a = Math.floor((b0 + k * barra) * FPS), b = Math.min(nW, Math.floor((b0 + (k + 1) * barra) * FPS)); for (let j = a; j < b; j++) sh += eHi[j];
      kBar[k] = sk / Math.max(1, n); hBar[k] = sh / Math.max(1, b - a);
    }
    { let mk = 1e-9, mh = 1e-9; for (let k = 0; k < nBar; k++) { mk = Math.max(mk, kBar[k]); mh = Math.max(mh, hBar[k]); } for (let k = 0; k < nBar; k++) { kBar[k] /= mk; hBar[k] /= mh; } }
    const es = k => (eBar[Math.max(0, k - 1)] + eBar[k] * 2 + eBar[Math.min(nBar - 1, k + 1)]) / 4;
    const kk = k => Math.max(kBar[k], kBar[Math.min(nBar - 1, k + 1)]);   /* bombo en este compás o el siguiente */
    const secc = new Uint8Array(nBar).fill(1);
    let ini = 0; while (ini < Math.min(32, nBar - 1) && !(kk(ini) > .6 && es(ini) > .55)) ini++;
    let fin = nBar - 1; while (fin > ini && (es(fin) < .5 || kk(fin) < .3)) fin--;
    for (let k = 0; k < ini; k++) secc[k] = 0;
    for (let k = fin + 1; k < nBar; k++) secc[k] = 5;
    for (let k = ini; k <= fin; k++) { if (kk(k) < .3 || (es(k) < .45 && kk(k) < .45)) secc[k] = 4; else if (es(k) > .74 && kk(k) > .45) secc[k] = 3; }
    for (const d of drops) { for (let k = d; k <= fin && es(k) > .58 && secc[k] !== 4; k++) secc[k] = 3; for (let k = d - 1; k >= Math.max(ini, d - 8); k--) { if (secc[k] === 3) break; const sube = hBar[k] >= hBar[Math.max(0, k - 1)] - .05 || kBar[k] < .35; if (!sube && k < d - 4) break; secc[k] = 2; } }
    /* limpia islitas de 1 compás */
    for (let k = 1; k < nBar - 1; k++) if (secc[k - 1] === secc[k + 1] && secc[k] !== secc[k - 1]) secc[k] = secc[k - 1];
    const partes = []; for (let k = 0; k < nBar; k++) { const t = secc[k]; if (!partes.length || partes[partes.length - 1].t !== t) partes.push({ t, a: k, b: k + 1 }); else partes[partes.length - 1].b = k + 1; }
    let salida = Math.max(0, nBar - 16), sBest = -1e9;
    for (let k = 8; k < nBar - 8; k += 8) {
      if (b0 + k * barra < dur * .55) continue;
      const resta = (nBar - k);
      const antes = eBar.slice(Math.max(0, k - 8), k).reduce((a, b) => a + b, 0) / 8, despues = eBar.slice(k, Math.min(nBar, k + 8)).reduce((a, b) => a + b, 0) / Math.max(1, Math.min(8, nBar - k));
      const sc = (antes - despues) * 2 - Math.abs(resta - 20) * .03;
      if (resta >= 12 && sc > sBest) { sBest = sc; salida = k; }
    }
    const rasgos = { rms: Math.sqrt(sumaC / Math.max(1, len)), bajo: clamp(sL / tot * 1.3, 0, 1), brillo: clamp(sH / tot * 6, 0, 1), bateria: clamp(nOn / nW * 6, 0, 1), energia: eBar.reduce((a, b) => a + b, 0) / nBar };
    return { id, tipo: 'ritmo', bpm, primer, per, off, b0, barra, nBar, eBar, kBar, secc, partes, drops, salida, entrada: 0, dur, rasgos, confianza, estable, residuoMs: residuo / FPS * 1000 };
  };
  let RR = derivar(off); self.postMessage(RR);
  prog(.2);

  /* ---------- 4 y 5) STFT: tonalidad y máscaras de stems ---------- */
  const { nb, bandOf } = bandas();
  const frames = Math.ceil(len / HOP);
  const M = new Float32Array(frames * nb), C = new Float32Array(frames * nb);
  const bandW = new Float32Array(nb); for (let k = 0; k <= N / 2; k++) bandW[bandOf[k]]++;
  const re = new Float64Array(N), im = new Float64Array(N);
  const chroma = new Float64Array(12);
  const pc = new Int8Array(N / 2 + 1); for (let k = 0; k <= N / 2; k++) { const f = k * sr / N; pc[k] = f < 190 || f > 5000 ? -1 : ((Math.round(12 * Math.log2(f / 440)) % 12) + 12 + 9) % 12; }
  const sxx = new Float64Array(nb), sxy = new Float64Array(nb);
  const pasoF = ligero ? 6 : 1, chF = ligero ? null : new Float32Array(frames * 12);
  for (let f = 0; f < frames; f += pasoF) {
    const c = f * HOP - N / 2;
    for (let i = 0; i < N; i++) { const j = c + i; const w = WIN[i]; re[i] = j >= 0 && j < len ? L[j] * w : 0; im[i] = j >= 0 && j < len ? R[j] * w : 0; }
    fft(re, im);
    sxx.fill(0); sxy.fill(0);
    const o = f * nb;
    for (let k = 0; k <= N / 2; k++) {
      const k2 = (N - k) % N;
      // separar L y R de la FFT compleja
      const lr = (re[k] + re[k2]) * .5, li = (im[k] - im[k2]) * .5, rr = (im[k] + im[k2]) * .5, ri = (re[k2] - re[k]) * .5;
      const pl = lr * lr + li * li, pr = rr * rr + ri * ri, mag = Math.sqrt(pl) + Math.sqrt(pr);
      const bi = bandOf[k];
      M[o + bi] += mag * .5; sxx[bi] += (pl + pr) * .5; sxy[bi] += lr * rr + li * ri;
      if (pc[k] >= 0) { chroma[pc[k]] += mag; if (chF) chF[f * 12 + pc[k]] += mag; }
    }
    for (let b = 0; b < nb; b++) { M[o + b] /= bandW[b] || 1; C[o + b] = sxx[b] > 1e-12 ? clamp(sxy[b] / sxx[b], 0, 1) : 0; }
    if (f % 2000 === 0) prog(.2 + .5 * f / frames);
  }
  // tonalidad (perfiles de Krumhansl)
  const MAY = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88], MEN = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
  const corr = (a, b) => { const ma = a.reduce((s, v) => s + v, 0) / 12, mb = b.reduce((s, v) => s + v, 0) / 12; let n = 0, da = 0, db = 0; for (let i = 0; i < 12; i++) { n += (a[i] - ma) * (b[i] - mb); da += (a[i] - ma) ** 2; db += (b[i] - mb) ** 2; } return n / Math.sqrt(da * db + 1e-12); };
  let tono = { raiz: 0, menor: false, r: -2 };
  for (let r = 0; r < 12; r++) for (const menor of [false, true]) {
    const p = (menor ? MEN : MAY), rot = p.map((v, i) => p[(i - r + 12) % 12]);
    const cr = corr(Array.from(chroma), rot); if (cr > tono.r) tono = { raiz: r, menor, r: cr };
  }
  const NOM = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  const CAM_MAY = { 0: 8, 7: 9, 2: 10, 9: 11, 4: 12, 11: 1, 6: 2, 1: 3, 8: 4, 3: 5, 10: 6, 5: 7 };
  const cam = tono.menor ? ((CAM_MAY[(tono.raiz + 3) % 12]) + 'A') : (CAM_MAY[tono.raiz] + 'B');
  self.postMessage({ id, tipo: 'tono', nombre: NOM[tono.raiz] + (tono.menor ? 'm' : ''), camelot: cam, num: parseInt(cam), letra: cam.slice(-1) });
  if (ligero) { self.postMessage({ id, tipo: 'fin' }); return; }
  /* el tiempo fuerte (1 del compás) se confirma con los cambios de acorde: casi siempre cambian en el 1 */
  {
    const cambio = [0, 0, 0, 0], ant = new Float32Array(12), cur = new Float32Array(12);
    for (let k = 0; k < nBeats; k++) {
      const a = Math.floor((primer + k * per) * sr / HOP), b = Math.min(frames, Math.floor((primer + (k + 1) * per) * sr / HOP)); cur.fill(0);
      for (let j = Math.max(0, a); j < b; j++) for (let q = 0; q < 12; q++) cur[q] += chF[j * 12 + q];
      let n1 = 0, n2 = 0, dot = 0; for (let q = 0; q < 12; q++) { n1 += cur[q] * cur[q]; n2 += ant[q] * ant[q]; dot += cur[q] * ant[q]; }
      if (k > 0 && n1 > 0 && n2 > 0) cambio[k % 4] += 1 - dot / Math.sqrt(n1 * n2);
      ant.set(cur);
    }
    const mCh = Math.max(...cambio) || 1, mn = Math.min(...cambio);
    const total = [0, 1, 2, 3].map(o => pts[o] + 1.4 * (cambio[o] - mn) / (mCh - mn + 1e-9));
    const off2 = total.indexOf(Math.max(...total));
    if (off2 !== off) { off = off2; RR = derivar(off); self.postMessage(RR); }
  }
  const { nBar, b0, barra } = RR;

  // HPSS por bandas: mediana en el tiempo (armónico) y en frecuencia (percusivo).
  // Además una mediana corta y una larga en el tiempo: lo que se mueve (voz, melodía) aparece en la corta
  // pero no en la larga; lo que se queda quieto (pads, acordes largos) aparece en las dos.
  const H = new Float32Array(frames * nb), Hs = new Float32Array(frames * nb), Hl = new Float32Array(frames * nb), Pm = new Float32Array(frames * nb), tmp = new Float32Array(33);
  const med = (n) => { for (let i = 1; i < n; i++) { const v = tmp[i]; let j = i - 1; while (j >= 0 && tmp[j] > v) { tmp[j + 1] = tmp[j]; j--; } tmp[j + 1] = v; } return tmp[n >> 1]; };
  for (let b = 0; b < nb; b++) for (let f = 0; f < frames; f++) {
    let n = 0; for (let j = f - 8; j <= f + 8; j++) if (j >= 0 && j < frames) tmp[n++] = M[j * nb + b]; H[f * nb + b] = med(n);
    n = 0; for (let j = f - 2; j <= f + 2; j++) if (j >= 0 && j < frames) tmp[n++] = M[j * nb + b]; Hs[f * nb + b] = med(n);
    n = 0; for (let j = f - 32; j <= f + 32; j += 4) if (j >= 0 && j < frames) tmp[n++] = M[j * nb + b]; Hl[f * nb + b] = med(n);
    if (f % 4000 === 0 && b % 64 === 0) prog(.72 + .12 * b / nb);
  }
  prog(.84);
  for (let f = 0; f < frames; f++) for (let b = 0; b < nb; b++) { let n = 0; for (let j = b - 4; j <= b + 4; j++) if (j >= 0 && j < nb) tmp[n++] = M[f * nb + j]; Pm[f * nb + b] = med(n); }
  prog(.9);
  const fb = new Float32Array(nb); { const cnt = new Float32Array(nb); for (let k = 0; k <= N / 2; k++) { fb[bandOf[k]] += k * sr / N; cnt[bandOf[k]]++; } for (let b = 0; b < nb; b++) fb[b] /= cnt[b] || 1; }
  const grave = fb.map(f => 1 - smooth(f, 110, 230)), vozF = fb.map(f => smooth(f, 140, 320) * (1 - smooth(f, 6000, 11000)));
  const mv0 = new Float32Array(frames * nb), md0 = new Float32Array(frames * nb), mb0 = new Float32Array(frames * nb);
  for (let f = 0; f < frames; f++) for (let b = 0; b < nb; b++) {
    const i = f * nb + b, h = Math.pow(H[i], 2.6), p = Math.pow(Pm[i], 2.6), mh = h / (h + p + 1e-12), mp = 1 - mh;
    const c = C[i], cen = c * c * c;
    const mov = clamp((Hs[i] - Hl[i] * .9) / (Hs[i] + 1e-9), 0, 1);       /* qué tanto se mueve (voz/melodía) */
    const mb = mh * grave[b], mv = mh * (1 - grave[b]) * vozF[b] * cen * (.25 + .75 * mov), md = mp;
    mv0[i] = mv; md0[i] = md; mb0[i] = mb;
  }
  // suavizado (vecinos en tiempo y frecuencia) para que no "burbujee"
  const mask = new Uint8Array(frames * nb * 3);
  const vozFrame = new Float32Array(frames);
  const sm3 = (A, f, b) => { let s = 0, w = 0; for (let df = -1; df <= 1; df++) for (let db = -1; db <= 1; db++) { const ff = f + df, bb = b + db; if (ff < 0 || ff >= frames || bb < 0 || bb >= nb) continue; const ww = (df === 0 ? 2 : 1) * (db === 0 ? 2 : 1); s += A[ff * nb + bb] * ww; w += ww; } return s / w; };
  for (let f = 0; f < frames; f++) {
    let ev = 0, et = 0;
    for (let b = 0; b < nb; b++) {
      const i = f * nb + b; let mv = sm3(mv0, f, b), md = sm3(md0, f, b), mb = sm3(mb0, f, b);
      const s = mv + md + mb, k = s > 1 ? 1 / s : 1;
      mask[i * 3] = Math.round(mv * k * 255); mask[i * 3 + 1] = Math.round(md * k * 255); mask[i * 3 + 2] = Math.round(mb * k * 255);
      const e = M[i] * M[i] * (bandW[b] || 1); et += e; ev += e * mv * vozF[b];
    }
    vozFrame[f] = et > 1e-12 ? ev / et : 0;
  }
  // presencia de voz por compás (para que el DJ sepa dónde hay canto)
  const vozBar = new Float32Array(nBar);
  for (let k = 0; k < nBar; k++) { const a = Math.floor((b0 + k * barra) * sr / HOP), b = Math.min(frames, Math.floor((b0 + (k + 1) * barra) * sr / HOP)); let s = 0; for (let j = a; j < b; j++) s += vozFrame[j]; vozBar[k] = s / Math.max(1, b - a); }
  { let m = 1e-9; for (const v of vozBar) if (v > m) m = v; for (let k = 0; k < nBar; k++) vozBar[k] = vozBar[k] / m; }
  self.postMessage({ id, tipo: 'mascaras', mask, bandOf, nb, frames, hop: HOP, vozBar }, [mask.buffer]);
  prog(1);
  self.postMessage({ id, tipo: 'fin' });
}
