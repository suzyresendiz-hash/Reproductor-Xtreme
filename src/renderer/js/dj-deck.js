'use strict';
/* =============================================================================
   Plato del DJ (AudioWorklet). Reproduce una canción a cualquier velocidad y
   separa sus stems en vivo: cada 512 muestras toma un trozo (STFT de 2048),
   le aplica las máscaras que calculó el analizador (voz, batería, bajo y el
   resto) con el volumen de cada stem, y lo vuelve a armar. Con todos los
   stems al 100 % la canción sale idéntica.
   Para no gastar el doble, el canal izquierdo y el derecho van juntos en una
   sola FFT compleja (L + iR): la máscara es real y simétrica, así que no se
   mezclan.
============================================================================= */
const N = 2048, HOP = 512, LOG = 11;

/* interpolación sinc con ventana de Kaiser (32 puntos, 1024 fases): al cambiar la velocidad para igualar el tempo
   el sonido no pierde agudos ni mete ruido (la lineal de antes daba ~26 dB de limpieza; ésta pasa de 90 dB) */
const SUAVE = .35;   /* memoria de la máscara entre trozos */
const TAPS = 32, MEDIO = TAPS / 2, FASES = 1024;
const SINC = (() => {
  const bessel = x => { let s = 1, t = 1; for (let k = 1; k < 30; k++) { t *= (x / (2 * k)) ** 2; s += t; } return s; };
  const BETA = 9.5, I0b = bessel(BETA), T = new Float32Array((FASES + 1) * TAPS);
  for (let f = 0; f <= FASES; f++) {
    const fr = f / FASES; let suma = 0;
    for (let k = 0; k < TAPS; k++) {
      const d = k - (MEDIO - 1) - fr, x = d / MEDIO;
      const w = Math.abs(x) >= 1 ? 0 : bessel(BETA * Math.sqrt(1 - x * x)) / I0b;
      const v = d === 0 ? 1 : Math.sin(Math.PI * d) / (Math.PI * d) * w; T[f * TAPS + k] = v; suma += v;
    }
    for (let k = 0; k < TAPS; k++) T[f * TAPS + k] /= suma;   // ganancia exacta de 1 en graves
  }
  return T;
})();
class Plato extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'rate', defaultValue: 1, minValue: -4, maxValue: 4, automationRate: 'k-rate' },
      { name: 'gV', defaultValue: 1, minValue: 0, maxValue: 1.5, automationRate: 'k-rate' },
      { name: 'gD', defaultValue: 1, minValue: 0, maxValue: 1.5, automationRate: 'k-rate' },
      { name: 'gB', defaultValue: 1, minValue: 0, maxValue: 1.5, automationRate: 'k-rate' },
      { name: 'gO', defaultValue: 1, minValue: 0, maxValue: 1.5, automationRate: 'k-rate' }
    ];
  }
  constructor() {
    super();
    this.L = null; this.R = null; this.len = 0;
    this.pos = 0; this.playing = false; this.startAt = -1; this.loop = null;
    this.mask = null; this.bandOf = null; this.nb = 0; this.mHop = HOP; this.mFrames = 0;
    // STFT
    this.inL = new Float32Array(N); this.inR = new Float32Array(N); this.inN = 0;
    this.outL = new Float32Array(N); this.outR = new Float32Array(N); this.outRd = 0;
    this.re = new Float64Array(N); this.im = new Float64Array(N);
    this.win = new Float32Array(N); for (let i = 0; i < N; i++) this.win[i] = Math.sqrt(.5 - .5 * Math.cos(2 * Math.PI * i / N));
    this.rev = new Uint32Array(N); for (let i = 0; i < N; i++) { let r = 0; for (let b = 0; b < LOG; b++) r |= ((i >> b) & 1) << (LOG - 1 - b); this.rev[i] = r; }
    this.cs = new Float64Array(N / 2); this.sn = new Float64Array(N / 2); for (let i = 0; i < N / 2; i++) { this.cs[i] = Math.cos(2 * Math.PI * i / N); this.sn[i] = -Math.sin(2 * Math.PI * i / N); }
    this.G = new Float32Array(N / 2 + 1);
    this.qL = new Float32Array(HOP); this.qR = new Float32Array(HOP); this.qN = 0;   // salida lista (un salto)
    this.posSalto = 0;   // posición de la canción del trozo que se está armando (para buscar su máscara)
    this.aviso = 0; this.cola = [];
    this.port.onmessage = e => this.msg(e.data);
  }
  msg(m) {
    if (m.at != null && m.cmd !== 'play' && m.at > currentFrame) { this.cola.push(m); return; }   /* órdenes a tiempo exacto (seek, loop) */
    switch (m.cmd) {
      case 'load': this.L = m.L; this.R = m.R; this.len = m.L.length; this.pos = 0; this.playing = false; this.startAt = -1; this.loop = null; this.mask = null; this.limpiar(); break;
      case 'masks': this.mask = m.mask; this.bandOf = m.bandOf; this.nb = m.nb; this.mHop = m.hop; this.mFrames = m.frames; this.prepBandas(); break;
      case 'unload': this.cola = []; this.L = this.R = null; this.len = 0; this.playing = false; this.mask = null; break;
      case 'play': if (m.pos != null) this.pos = m.pos; if (m.at != null && m.at > currentFrame) { this.startAt = m.at; this.playing = false; } else { this.playing = true; this.startAt = -1; } break;
      case 'pause': this.playing = false; this.startAt = -1; break;
      case 'seek': this.pos = Math.max(0, Math.min(this.len - 1, m.pos)); break;
      case 'loop': this.loop = m.a != null ? { a: m.a, b: m.b } : null; break;
    }
    this.avisar(true);
  }
  /* cada frecuencia se reparte entre las dos bandas vecinas (sin escalones entre bandas) */
  prepBandas() {
    const bo = this.bandOf, nb = this.nb, K = N / 2 + 1, cen = new Float32Array(nb), cnt = new Float32Array(nb);
    for (let k = 0; k < K; k++) { cen[bo[k]] += k; cnt[bo[k]]++; }
    for (let b = 0; b < nb; b++) cen[b] = cnt[b] ? cen[b] / cnt[b] : (b ? cen[b - 1] + 1 : 0);
    this.bA = new Uint16Array(K); this.bW = new Float32Array(K);
    let b = 0;
    for (let k = 0; k < K; k++) {
      while (b < nb - 2 && cen[b + 1] <= k) b++;
      const a = cen[b], c = cen[b + 1] ?? a + 1;
      this.bA[k] = b; this.bW[k] = k <= a ? 0 : k >= c ? 1 : (k - a) / (c - a);
      if (b === nb - 1) { this.bA[k] = nb - 2; this.bW[k] = 1; }
    }
    if (!this.Gp) this.Gp = new Float32Array(K).fill(1);
  }
  limpiar() { this.inL.fill(0); this.inR.fill(0); this.outL.fill(0); this.outR.fill(0); this.inN = 0; this.qN = 0; }
  avisar(ya) {
    if (!ya && currentFrame - this.aviso < 1024) return;
    this.aviso = currentFrame;
    this.port.postMessage({ pos: this.pos, frame: currentFrame, playing: this.playing || this.startAt >= 0, len: this.len });
  }
  fft(inv) {
    const re = this.re, im = this.im, rev = this.rev;
    for (let i = 0; i < N; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let size = 2; size <= N; size <<= 1) {
      const half = size >> 1, step = N / size;
      for (let i = 0; i < N; i += size) for (let j = 0, k = 0; j < half; j++, k += step) {
        const c = this.cs[k], s = inv ? -this.sn[k] : this.sn[k], a = i + j, b = a + half;
        const tr = re[b] * c - im[b] * s, ti = re[b] * s + im[b] * c;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
      }
    }
  }
  /* arma un trozo: ventana → FFT → máscara → FFT inversa → se suma a la salida */
  trozo(gV, gD, gB, gO) {
    const re = this.re, im = this.im, w = this.win, G = this.G;
    for (let i = 0; i < N; i++) { re[i] = this.inL[i] * w[i]; im[i] = this.inR[i] * w[i]; }
    const plano = Math.abs(gV - 1) < 1e-3 && Math.abs(gD - 1) < 1e-3 && Math.abs(gB - 1) < 1e-3 && Math.abs(gO - 1) < 1e-3;
    if (!plano && this.mask) {
      this.fft(false);
      /* máscara interpolada en el tiempo (entre dos cuadros) y en frecuencia (entre dos bandas): sin saltos ni escalones */
      let ff = (this.posSalto - (N / 2 - HOP)) / this.mHop; if (ff < 0) ff = 0; if (ff > this.mFrames - 1) ff = this.mFrames - 1;
      const f0 = Math.floor(ff), f1 = Math.min(this.mFrames - 1, f0 + 1), wt = ff - f0;
      const M = this.mask, nb3 = this.nb * 3, b0 = f0 * nb3, b1 = f1 * nb3, bA = this.bA, bW = this.bW, Gp = this.Gp;
      const sv = gV / 255, sd = gD / 255, sb = gB / 255, so = gO / 255;
      for (let k = 0; k <= N / 2; k++) {
        const o = bA[k] * 3, w = bW[k], w00 = (1 - wt) * (1 - w), w01 = (1 - wt) * w, w10 = wt * (1 - w), w11 = wt * w;
        const p00 = b0 + o, p01 = p00 + 3, p10 = b1 + o, p11 = p10 + 3;
        const v = M[p00] * w00 + M[p01] * w01 + M[p10] * w10 + M[p11] * w11;
        const d = M[p00 + 1] * w00 + M[p01 + 1] * w01 + M[p10 + 1] * w10 + M[p11 + 1] * w11;
        const bb = M[p00 + 2] * w00 + M[p01 + 2] * w01 + M[p10 + 2] * w10 + M[p11 + 2] * w11;
        const oo = Math.max(0, 255 - v - d - bb);
        let g = sv * v + sd * d + sb * bb + so * oo;
        g = Gp[k] * SUAVE + g * (1 - SUAVE); Gp[k] = g;   /* un poco de memoria: evita el "agua" (ruido musical) */
        G[k] = g;
      }
      re[0] *= G[0]; im[0] *= G[0]; re[N / 2] *= G[N / 2]; im[N / 2] *= G[N / 2];
      for (let k = 1; k < N / 2; k++) { const g = G[k]; re[k] *= g; im[k] *= g; re[N - k] *= g; im[N - k] *= g; }
      this.fft(true);
      for (let i = 0; i < N; i++) { re[i] /= N; im[i] /= N; }
    } else if (!plano) {   // sin máscaras todavía: los stems mueven todo parejo (promedio)
      const g = (gV + gD + gB + gO) / 4; for (let i = 0; i < N; i++) { re[i] *= g; im[i] *= g; }
    }
    if (plano && this.Gp) this.Gp.fill(1);
    // la ventana √hann en los dos lados con 75 % de traslape suma 2 → ×.5
    for (let i = 0; i < N; i++) { this.outL[i] += re[i] * w[i] * .5; this.outR[i] += im[i] * w[i] * .5; }
    for (let i = 0; i < HOP; i++) { this.qL[i] = this.outL[i]; this.qR[i] = this.outR[i]; }
    this.outL.copyWithin(0, HOP); this.outR.copyWithin(0, HOP); this.outL.fill(0, N - HOP); this.outR.fill(0, N - HOP);
    this.inL.copyWithin(0, HOP); this.inR.copyWithin(0, HOP); this.inN = N - HOP;
    this.qN = HOP; this.outRd = 0;
  }
  process(inputs, outputs, P) {
    const out = outputs[0], oL = out[0], oR = out[1] || out[0], n = oL.length;
    if (!this.L) { this.avisar(false); return true; }
    if (this.startAt >= 0 && currentFrame + n > this.startAt) { this.playing = true; this.startAt = -1; }
    if (this.cola.length) { const ya = this.cola.filter(c => c.at <= currentFrame + n); if (ya.length) { this.cola = this.cola.filter(c => c.at > currentFrame + n); for (const c of ya) { delete c.at; this.msg(c); } } }
    const rate = P.rate[0], gV = P.gV[0], gD = P.gD[0], gB = P.gB[0], gO = P.gO[0];
    const L = this.L, R = this.R, len = this.len;
    for (let i = 0; i < n; i++) {
      // 1) muestra nueva de la canción (interpolada) a la entrada del STFT
      let sl = 0, sr = 0;
      if (this.playing) {
        const p = this.pos, i0 = Math.floor(p), fr = p - i0;
        if (fr < 1e-9 || (rate > .9999 && rate < 1.0001 && fr < 1e-6)) { if (i0 >= 0 && i0 < len) { sl = L[i0]; sr = R[i0]; } }   // velocidad normal: la muestra tal cual
        else if (Math.abs(rate) > 1.6) { if (i0 >= 0 && i0 + 1 < len) { sl = L[i0] + (L[i0 + 1] - L[i0]) * fr; sr = R[i0] + (R[i0 + 1] - R[i0]) * fr; } }   // scratch muy rápido: basta la lineal
        else {
          const fp = fr * FASES, f0 = fp | 0, a = fp - f0, t0 = f0 * TAPS, t1 = t0 + TAPS, b0 = i0 - (MEDIO - 1);
          if (b0 >= 0 && b0 + TAPS <= len) { for (let k = 0; k < TAPS; k++) { const c = SINC[t0 + k] + (SINC[t1 + k] - SINC[t0 + k]) * a; sl += L[b0 + k] * c; sr += R[b0 + k] * c; } }
          else for (let k = 0; k < TAPS; k++) { const j = b0 + k; if (j < 0 || j >= len) continue; const c = SINC[t0 + k] + (SINC[t1 + k] - SINC[t0 + k]) * a; sl += L[j] * c; sr += R[j] * c; }
        }
        this.pos += rate;
        if (this.loop && this.pos >= this.loop.b) this.pos = this.loop.a + (this.pos - this.loop.b);
        if (this.pos < 0) this.pos = 0;   /* backspin / scratch hacia atrás */
        if (this.pos >= len - 1) { this.playing = false; this.pos = len - 1; this.port.postMessage({ fin: true }); }
      }
      if (this.inN === N - HOP) this.posSalto = this.pos;   // el centro aproximado del trozo
      this.inL[this.inN] = sl; this.inR[this.inN] = sr; this.inN++;
      if (this.inN >= N) this.trozo(gV, gD, gB, gO);
      // 2) salida (va un trozo atrás: ~46 ms de retraso, igual en los dos platos)
      if (this.outRd < this.qN) { oL[i] = this.qL[this.outRd]; oR[i] = this.qR[this.outRd]; this.outRd++; } else { oL[i] = 0; oR[i] = 0; }
    }
    this.avisar(false);
    return true;
  }
}
registerProcessor('dj-plato', Plato);

/* =============================================================================
   Limitador de la salida (reemplaza al compresor genérico): mira 11 ms hacia
   adelante, baja el volumen JUSTO antes de cada pico y con una rampa suave, así
   nunca recorta ni distorsiona aunque suenen dos canciones con el AMPLI alto.
   Soltura adaptable: rápida para golpes sueltos, lenta cuando el volumen sigue alto
   (sin "bombeo").
============================================================================= */
class Limitador extends AudioWorkletProcessor {
  static get parameterDescriptors() { return [{ name: 'techo', defaultValue: .89, minValue: .1, maxValue: 1, automationRate: 'k-rate' }]; }
  constructor() {
    super();
    const W = this.W = 512;   // 11.6 ms de anticipación
    this.bL = new Float32Array(W); this.bR = new Float32Array(W); this.bi = 0;        // audio retrasado W muestras
    this.qv = new Float32Array(W + 1); this.qt = new Int32Array(W + 1); this.qh = 0; this.qn = 0;   // mínimo deslizante (deque)
    this.box = new Float32Array(W); this.boxS = W; this.boxI = 0; this.box.fill(1);   // promedio deslizante de la ganancia
    this.s = 1; this.lento = 1; this.n = 0; this.red = 0;
    this.relR = 1 - Math.exp(-1 / (sampleRate * .5)); this.relL = 1 - Math.exp(-1 / (sampleRate * 2.5));
    this.port.onmessage = () => this.port.postMessage({ red: this.red });
  }
  process(inputs, outputs, P) {
    const ent = inputs[0], sal = outputs[0];
    const iL = ent[0], iR = ent[1] || ent[0], oL = sal[0], oR = sal[1] || sal[0];
    const n = oL.length, techo = P.techo[0], W = this.W;
    let peor = 1;
    for (let i = 0; i < n; i++) {
      const xl = iL ? iL[i] : 0, xr = iR ? iR[i] : 0;
      const pk = Math.max(Math.abs(xl), Math.abs(xr)), gr = pk > techo ? techo / pk : 1;
      // mínimo de las últimas W ganancias necesarias
      const t = this.n++;
      while (this.qn && this.qv[(this.qh + this.qn - 1) % (W + 1)] >= gr) this.qn--;
      this.qv[(this.qh + this.qn) % (W + 1)] = gr; this.qt[(this.qh + this.qn) % (W + 1)] = t; this.qn++;
      while (this.qt[this.qh] <= t - W) { this.qh = (this.qh + 1) % (W + 1); this.qn--; }
      const m = this.qv[this.qh];
      // soltura: rápida si el pico fue suelto, lenta si el volumen se mantiene alto
      this.lento += (Math.min(1, m) - this.lento) * this.relL;
      if (m < this.s) this.s = m; else { const obj = Math.min(m, Math.max(this.lento, this.s)); this.s += (obj - this.s) * this.relR + (m - this.s) * this.relL * .2; }
      // rampa suave: promedio de W muestras (la bajada termina justo cuando llega el pico)
      this.boxS += this.s - this.box[this.boxI]; this.box[this.boxI] = this.s; this.boxI = (this.boxI + 1) % W;
      const g = Math.min(1, this.boxS / W);
      const dl = this.bL[this.bi], dr = this.bR[this.bi]; this.bL[this.bi] = xl; this.bR[this.bi] = xr; this.bi = (this.bi + 1) % W;
      let yl = dl * g, yr = dr * g;
      // red de seguridad (no debería actuar)
      if (yl > techo) yl = techo; else if (yl < -techo) yl = -techo;
      if (yr > techo) yr = techo; else if (yr < -techo) yr = -techo;
      oL[i] = yl; if (oR !== oL) oR[i] = yr;
      if (g < peor) peor = g;
    }
    this.red = -20 * Math.log10(peor);
    return true;
  }
}
registerProcessor('dj-limitador', Limitador);
