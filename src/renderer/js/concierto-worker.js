'use strict';
/* =============================================================================
   Concierto (Héroes de Guitarra) · analizador de la banda (Web Worker)
   Reutiliza tal cual el analizador del DJ Mosca (dj-worker.js: ritmo, compases,
   secciones y máscaras de stems por armónico/percusivo + centro del estéreo) y
   con esas máscaras saca, cuadro por cuadro (512 muestras), cuánto suena cada
   músico y cuándo pega cada golpe:
     voz      → la boca de Basas (y si está cantando o no)
     bombo, tarola, platillos (y toms) → los golpes de Yayo
     bajo     → los punteos de Pancho
     guitarra → los rasgueos de Teto (lo que no es voz, batería ni bajo)
   No modifica el analizador del DJ: lo carga y escucha sus mensajes.
============================================================================= */
importScripts('dj-worker.js');   // fft, WIN, N, HOP, bandas(), clamp, smooth, analizar()

const correo = self.postMessage.bind(self);
const djOnMessage = self.onmessage;   // (no se usa: este trabajador tiene su propio mensaje)

self.onmessage = e => {
  const { id, L, R, sr } = e.data;
  const dj = { ritmo: null, mask: null };
  // el analizador del DJ "publica" sus resultados: aquí se atrapan en vez de mandarlos
  self.postMessage = (m) => {
    if (!m) return;
    if (m.tipo === 'ritmo') dj.ritmo = m;
    else if (m.tipo === 'mascaras') dj.mask = m;
    else if (m.tipo === 'progreso') correo({ id, tipo: 'progreso', p: m.p * .75 });
    else if (m.tipo === 'error') dj.error = m.msg;
  };
  try { analizar(id, L, R, sr, false); } catch (err) { dj.error = String(err && err.message || err); }
  self.postMessage = correo;
  if (dj.error || !dj.mask) { correo({ id, tipo: 'error', msg: dj.error || 'sin máscaras' }); return; }
  try { banda(id, L, R, sr, dj); } catch (err) { correo({ id, tipo: 'error', msg: String(err && err.message || err) }); }
};

function banda(id, L, R, sr, dj) {
  const { mask, nb, frames } = dj.mask, { bandOf } = bandas();
  const len = L.length;
  // frecuencia central y ancho de cada banda
  const fb = new Float32Array(nb), cnt = new Float32Array(nb);
  for (let k = 0; k <= N / 2; k++) { fb[bandOf[k]] += k * sr / N; cnt[bandOf[k]]++; }
  for (let b = 0; b < nb; b++) fb[b] /= cnt[b] || 1;
  const enF = (b, a, z) => fb[b] >= a && fb[b] < z;

  const voz = new Float32Array(frames), bombo = new Float32Array(frames), tarola = new Float32Array(frames), plat = new Float32Array(frames),
    toms = new Float32Array(frames), bajo = new Float32Array(frames), gtr = new Float32Array(frames), gtrAg = new Float32Array(frames), total = new Float32Array(frames);
  const re = new Float64Array(N), im = new Float64Array(N), E = new Float32Array(nb);
  for (let f = 0; f < frames; f++) {
    const i0 = f * HOP;
    for (let i = 0; i < N; i++) { const j = i0 + i; re[i] = j < len ? (L[j] + R[j]) * .5 * WIN[i] : 0; im[i] = 0; }
    fft(re, im);
    E.fill(0);
    for (let k = 0; k <= N / 2; k++) E[bandOf[k]] += re[k] * re[k] + im[k] * im[k];
    let v = 0, bo = 0, ta = 0, pl = 0, to = 0, ba = 0, g = 0, ga = 0, t = 0;
    const o = f * nb * 3;
    for (let b = 0; b < nb; b++) {
      const e = E[b]; if (e <= 0) continue;
      const mv = mask[o + b * 3] / 255, md = mask[o + b * 3 + 1] / 255, mb = mask[o + b * 3 + 2] / 255, mo = Math.max(0, 1 - mv - md - mb);
      t += e;
      v += e * mv;
      if (enF(b, 30, 120)) bo += e * md;
      else if (enF(b, 180, 2600)) ta += e * md * (enF(b, 180, 450) ? .6 : 1);
      if (enF(b, 80, 260)) to += e * md;
      if (enF(b, 5500, 16000)) pl += e * md;
      ba += e * mb;
      if (enF(b, 140, 5200)) { g += e * mo; if (enF(b, 1200, 5200)) ga += e * mo; }
    }
    voz[f] = v; bombo[f] = bo; tarola[f] = ta; plat[f] = pl; toms[f] = to; bajo[f] = ba; gtr[f] = g; gtrAg[f] = ga; total[f] = t;
    if (f % 2000 === 0) correo({ id, tipo: 'progreso', p: .75 + .2 * f / frames });
  }
  const fps = sr / HOP;
  // envolventes en 0..1 (escala logarítmica: de "nada" al percentil 97)
  const env = (A, piso = 45) => {
    const db = new Float32Array(A.length); for (let i = 0; i < A.length; i++) db[i] = 10 * Math.log10(A[i] + 1e-12);
    const s = Float32Array.from(db).sort(), alto = s[Math.floor(s.length * .97)] || 0, bajoDb = Math.max(s[Math.floor(s.length * .1)] || -120, alto - piso);
    const o = new Uint8Array(A.length); for (let i = 0; i < A.length; i++) o[i] = Math.round(clamp((db[i] - bajoDb) / (alto - bajoDb), 0, 1) * 255);
    return o;
  };
  // golpes: subidas bruscas de la envolvente (en dB), con umbral que se adapta y separación mínima
  const golpes = (A, minSep, sens = 1, banda = null) => {
    const n = A.length, d = new Float32Array(n), lg = new Float32Array(n);
    for (let i = 0; i < n; i++) lg[i] = Math.log(A[i] + 1e-10);
    for (let i = 2; i < n; i++) d[i] = Math.max(0, lg[i] - Math.max(lg[i - 1], lg[i - 2] * .5 + lg[i - 1] * .5));
    const s = Float32Array.from(d).sort(), base = s[Math.floor(n * .9)] || .5;
    const out = []; let ult = -1e9; const sep = Math.round(minSep * fps), w = Math.round(.4 * fps);
    // nivel para la fuerza del golpe
    const ref = Float32Array.from(A).sort()[Math.floor(n * .95)] || 1;
    for (let i = 2; i < n - 1; i++) {
      if (d[i] < d[i - 1] || d[i] < d[i + 1]) continue;
      let m = 0, c = 0; for (let j = Math.max(0, i - w); j < Math.min(n, i + w); j++) { m += d[j]; c++; }
      const thr = Math.max(base * .55, m / c * 1.6) / sens;
      if (d[i] > thr && i - ult >= sep && A[i] > ref * .02) { out.push(+(i / fps).toFixed(3), Math.min(1, A[i] / ref)); ult = i; }
    }
    return Float32Array.from(out);   // pares [tiempo, fuerza]
  };
  const r = dj.ritmo || {};
  const res = {
    id, tipo: 'listo', fps, frames, dur: len / sr,
    env: { voz: env(voz, 38), bombo: env(bombo), tarola: env(tarola), plat: env(plat), bajo: env(bajo, 40), gtr: env(gtr, 40), total: env(total, 40) },
    golpes: { bombo: golpes(bombo, .1, 1), tarola: golpes(tarola, .1, .9), plat: golpes(plat, .09, .8), toms: golpes(toms, .12, .7), bajo: golpes(bajo, .09, .9), gtr: golpes(gtr, .07, 1.1), gtrAg: golpes(gtrAg, .07, 1), voz: golpes(voz, .12, .8) },
    ritmo: { bpm: r.bpm || 120, per: r.per || .5, b0: r.b0 || 0, barra: r.barra || 2, nBar: r.nBar || 0, secc: r.secc || null, eBar: r.eBar || null, drops: r.drops || [] }
  };
  const tr = []; for (const k in res.env) tr.push(res.env[k].buffer); for (const k in res.golpes) tr.push(res.golpes[k].buffer);
  correo(res, tr);
}
