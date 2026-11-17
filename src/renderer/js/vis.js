'use strict';
/* =============================================================================
   Visualizador: barras, espectro, onda y círculo.
   Con tu música usa el sonido real. Con Spotify usa el sonido del equipo
   (si se permitió capturarlo) o, si no, una animación al ritmo de la canción.
============================================================================= */
const Vis = (() => {
  const FIXED = { verde: ['#22ee44', '#aaff66', '#ffffff'], azul: ['#2266ff', '#55ccff', '#ffffff'], naranja: ['#ff5500', '#ffcc33', '#ffffff'] };
  let freq = new Uint8Array(1024), wave = new Uint8Array(2048), smooth = new Float32Array(1024);
  let peaks = [], themeCols = ['#3f3', '#ff3', '#fff'], coverCols = null, level = 0;

  function readTheme() {
    const cs = getComputedStyle(document.documentElement);
    themeCols = ['--v1', '--v2', '--v3'].map(v => cs.getPropertyValue(v).trim() || '#fff');
  }
  function colors() {
    const m = setting('vc');
    if (m === 'tema') return themeCols;
    if (m === 'portada') return coverCols || themeCols;
    return FIXED[m] || themeCols;
  }

  function fit(cv) {
    const r = cv.getBoundingClientRect(), d = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.round(r.width * d)), h = Math.max(1, Math.round(r.height * d));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    return [w, h, d];
  }

  /* ---------- Datos ---------- */
  function synth(now, posMs, playing) {
    // Animación al ritmo: pulso de ~120 BPM anclado a la posición de la canción en Spotify
    const bpm = 118, beat = (posMs / 1000) * bpm / 60, ph = beat % 1;
    const kick = playing ? Math.pow(1 - ph, 3) : 0, snare = playing ? Math.pow(1 - ((beat + .5) % 1), 6) * .6 : 0;
    const t = now / 1000;
    for (let i = 0; i < freq.length; i++) {
      const x = i / freq.length;
      const tilt = Math.pow(1 - x, 1.6);
      const n = .55 + .45 * Math.sin(i * .37 + t * 3.1) * Math.sin(i * .11 - t * 1.7) + .25 * Math.sin(i * 1.3 + t * 9);
      let v = (tilt * (.45 + .55 * n) + (x < .08 ? kick * .7 : 0) + (x > .2 && x < .5 ? snare * .4 : 0)) * (playing ? 1 : 0);
      freq[i] = clamp(v * 230, 0, 255);
    }
    for (let i = 0; i < wave.length; i++) {
      const a = playing ? .35 + kick * .5 : 0;
      wave[i] = 128 + 127 * a * (Math.sin(i / 18 + t * 8) * .6 + Math.sin(i / 5.3 - t * 13) * .3 + Math.sin(i / 2.1 + t * 21) * .1);
    }
  }
  function sample(now) {
    const st = Player.visState();   // { mode: 'local'|'spotify'|'idle', playing, posMs }
    if (st.mode === 'spotify' && !Engine.loopActive) { synth(now, st.posMs, st.playing); return true; }
    if (st.mode === 'idle') { freq.fill(0); wave.fill(128); return false; }
    const an = Engine.analyser(st.mode === 'spotify');
    if (freq.length !== an.frequencyBinCount) { freq = new Uint8Array(an.frequencyBinCount); smooth = new Float32Array(an.frequencyBinCount); }
    if (wave.length !== an.fftSize) wave = new Uint8Array(an.fftSize);
    an.getByteFrequencyData(freq); an.getByteTimeDomainData(wave);
    return true;
  }

  /* Promedio de un rango de frecuencias en escala logarítmica */
  function bands(n) {
    const sr = (Engine.ctx && Engine.ctx.sampleRate) || 48000, nyq = sr / 2, out = new Array(n);
    const lo = Math.log(32), hi = Math.log(15000);
    for (let i = 0; i < n; i++) {
      const f0 = Math.exp(lo + (hi - lo) * i / n), f1 = Math.exp(lo + (hi - lo) * (i + 1) / n);
      let a = Math.floor(f0 / nyq * freq.length), b = Math.max(a + 1, Math.floor(f1 / nyq * freq.length));
      let s = 0, m = 0; for (let k = a; k < b && k < freq.length; k++) { s += freq[k]; m = Math.max(m, freq[k]); }
      out[i] = (s / Math.max(1, b - a) * .5 + m * .5) / 255;
    }
    return out;
  }

  /* ---------- Dibujo ---------- */
  function grad(x, y0, y1, c) {
    const g = x.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, c[2]); g.addColorStop(.25, c[1]); g.addColorStop(1, c[0]);
    return g;
  }
  const rainbow = (i, n, l) => `hsl(${Math.round(i / n * 300)},95%,${l || 58}%)`;

  function barras(x, w, h, d, c, big, live) {
    const n = clamp(Math.floor(w / ((big ? 18 : 11) * d)), 12, 96), gap = Math.max(1, Math.round(w / n * .22)), bw = w / n - gap;
    const v = bands(n);
    if (peaks.length !== n) peaks = new Array(n).fill(0);
    const rb = setting('vc') === 'arcoiris';
    x.globalAlpha = .9;
    for (let i = 0; i < n; i++) {
      const bh = Math.max(live ? 2 * d : 0, v[i] * h * .92), bx = i * (bw + gap) + gap / 2;
      x.fillStyle = rb ? rainbow(i, n) : grad(x, h - h * .92, h, c);
      x.fillRect(bx, h - bh, bw, bh);
      peaks[i] = Math.max(peaks[i] - h * .008, bh);
      if (peaks[i] < 1) continue;
      x.fillStyle = rb ? rainbow(i, n, 80) : c[2];
      x.fillRect(bx, h - peaks[i] - 3 * d, bw, 2 * d);
    }
    x.globalAlpha = 1;
  }
  function espectro(x, w, h, d, c) {
    const n = 120, v = bands(n);
    for (let i = 0; i < n; i++) smooth[i] = smooth[i] * .55 + v[i] * .45;
    const pts = []; for (let i = 0; i < n; i++) pts.push([i / (n - 1) * w, h - smooth[i] * h * .9]);
    x.beginPath(); x.moveTo(0, h);
    pts.forEach((p, i) => { if (!i) x.lineTo(p[0], p[1]); else { const q = pts[i - 1]; x.quadraticCurveTo(q[0], q[1], (q[0] + p[0]) / 2, (q[1] + p[1]) / 2); } });
    x.lineTo(w, h); x.closePath();
    if (setting('vc') === 'arcoiris') {
      const g = x.createLinearGradient(0, 0, w, 0); for (let k = 0; k <= 6; k++) g.addColorStop(k / 6, rainbow(k, 6));
      x.fillStyle = g;
    } else x.fillStyle = grad(x, 0, h, c);
    x.globalAlpha = .55; x.fill(); x.globalAlpha = 1;
    x.lineWidth = 2 * d; x.strokeStyle = c[2]; x.stroke();
  }
  function onda(x, w, h, d, c) {
    x.lineWidth = 2.5 * d; x.lineJoin = 'round';
    x.shadowColor = c[0]; x.shadowBlur = 10 * d;
    const step = Math.max(1, Math.floor(wave.length / w * 2));
    const rb = setting('vc') === 'arcoiris';
    if (rb) { const g = x.createLinearGradient(0, 0, w, 0); for (let k = 0; k <= 6; k++) g.addColorStop(k / 6, rainbow(k, 6)); x.strokeStyle = g; }
    else x.strokeStyle = c[0];
    x.beginPath();
    for (let i = 0, px = 0; i < wave.length; i += step, px++) {
      const X = i / wave.length * w, Y = h / 2 + (wave[i] - 128) / 128 * h * .42;
      i ? x.lineTo(X, Y) : x.moveTo(X, Y);
    }
    x.stroke(); x.shadowBlur = 0;
  }
  function circulo(x, w, h, d, c) {
    const n = 72, v = bands(n), cx = w / 2, cy = h / 2, r = Math.min(w, h) * .2;
    const rb = setting('vc') === 'arcoiris';
    level = level * .85 + (v.slice(0, 6).reduce((a, b) => a + b, 0) / 6) * .15;
    x.lineWidth = Math.max(2 * d, (2 * Math.PI * r / n) * .55); x.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2 - Math.PI / 2, len = 4 * d + v[i] * Math.min(w, h) * .26;
      x.strokeStyle = rb ? rainbow(i, n) : (i % 2 ? c[0] : c[1]);
      x.beginPath(); x.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); x.lineTo(cx + Math.cos(a) * (r + len), cy + Math.sin(a) * (r + len)); x.stroke();
    }
    x.beginPath(); x.arc(cx, cy, r * (.86 + level * .2), 0, Math.PI * 2);
    x.strokeStyle = c[2]; x.lineWidth = 2 * d; x.globalAlpha = .7; x.stroke(); x.globalAlpha = 1;
  }

  let last = 0, running = false;
  function frame(now) {
    requestAnimationFrame(frame);
    const mode = document.documentElement.dataset.mode;
    const cv = mode === 'mini' ? $('mvis') : mode === 'full' ? $('fvis') : $('vis');
    if (!cv || !cv.offsetParent && mode !== 'full') return;
    if (document.hidden) return;
    // ~40 fps para no gastar de más
    if (now - last < 24) return; last = now;
    const [w, h, d] = fit(cv), x = cv.getContext('2d');
    x.clearRect(0, 0, w, h);
    const tipo = setting('vt');
    if (tipo === 'ninguno') return;
    const live = sample(now);
    if (!live && !peaks.some(p => p >= 1)) return;
    const c = colors();
    if (tipo === 'onda') onda(x, w, h, d, c);
    else if (tipo === 'circulo') circulo(x, w, h, d, c);
    else if (tipo === 'espectro') espectro(x, w, h, d, c);
    else barras(x, w, h, d, c, mode === 'full', live);
  }

  return {
    start() { if (running) return; running = true; readTheme(); requestAnimationFrame(frame); },
    readTheme,
    setCover(img) { coverCols = img ? dominantColor(img) : null; }
  };
})();
