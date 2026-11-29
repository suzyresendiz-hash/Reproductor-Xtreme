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
      case 'masks': this.mask = m.mask; this.bandOf = m.bandOf; this.nb = m.nb; this.mHop = m.hop; this.mFrames = m.frames; break;
      case 'unload': this.cola = []; this.L = this.R = null; this.len = 0; this.playing = false; this.mask = null; break;
      case 'play': if (m.pos != null) this.pos = m.pos; if (m.at != null && m.at > currentFrame) { this.startAt = m.at; this.playing = false; } else { this.playing = true; this.startAt = -1; } break;
      case 'pause': this.playing = false; this.startAt = -1; break;
      case 'seek': this.pos = Math.max(0, Math.min(this.len - 1, m.pos)); break;
      case 'loop': this.loop = m.a != null ? { a: m.a, b: m.b } : null; break;
    }
    this.avisar(true);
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
      let f = Math.round((this.posSalto - (N / 2 - HOP)) / this.mHop);   /* el trozo está centrado medio cuadro atrás */ if (f < 0) f = 0; if (f >= this.mFrames) f = this.mFrames - 1;
      const M = this.mask, base = f * this.nb * 3, bo = this.bandOf;
      for (let k = 0; k <= N / 2; k++) {
        const o = base + bo[k] * 3, mv = M[o] / 255, md = M[o + 1] / 255, mb = M[o + 2] / 255, mo = Math.max(0, 1 - mv - md - mb);
        G[k] = gV * mv + gD * md + gB * mb + gO * mo;
      }
      re[0] *= G[0]; im[0] *= G[0]; re[N / 2] *= G[N / 2]; im[N / 2] *= G[N / 2];
      for (let k = 1; k < N / 2; k++) { const g = G[k]; re[k] *= g; im[k] *= g; re[N - k] *= g; im[N - k] *= g; }
      this.fft(true);
      for (let i = 0; i < N; i++) { re[i] /= N; im[i] /= N; }
    } else if (!plano) {   // sin máscaras todavía: los stems mueven todo parejo (promedio)
      const g = (gV + gD + gB + gO) / 4; for (let i = 0; i < N; i++) { re[i] *= g; im[i] *= g; }
    }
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
        const p = this.pos, i0 = p | 0, fr = p - i0;
        if (i0 >= 0 && i0 + 1 < len) { sl = L[i0] + (L[i0 + 1] - L[i0]) * fr; sr = R[i0] + (R[i0 + 1] - R[i0]) * fr; }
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
