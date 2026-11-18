'use strict';
/* =============================================================================
   Letras de la canción que suena (tu música, Spotify o un video de YouTube).
   Busca primero en tus archivos (.lrc o la letra guardada en la canción) y,
   si lo permites, en LRCLIB. Las letras sincronizadas siguen la canción línea
   por línea; las que no traen tiempos se reparten a lo largo de la canción.
============================================================================= */
const Letras = window.Letras = (() => {
  let lineas = [], sinc = false, fuente = null, clave = null, estado = 'nada', pedido = 0;
  let actual = -1, pos = 0, dur = 0;

  function parse(texto, durS) {
    const out = []; let offset = 0;
    const re = /\[(\d{1,3}):(\d{1,2}(?:[.,]\d{1,3})?)\]/g;
    for (const crudo of String(texto).split(/\r?\n/)) {
      const off = /^\[offset:\s*([+-]?\d+)\]/i.exec(crudo); if (off) { offset = +off[1] / 1000; continue; }
      if (/^\[(ar|ti|al|by|length|re|ve|au):/i.test(crudo)) continue;
      const tiempos = []; let m; re.lastIndex = 0;
      while ((m = re.exec(crudo))) tiempos.push(+m[1] * 60 + parseFloat(m[2].replace(',', '.')));
      const txt = crudo.replace(re, '').replace(/<\d+:\d+(?:\.\d+)?>/g, '').trim();
      if (tiempos.length) tiempos.forEach(t => out.push({ t: Math.max(0, t - offset), txt }));
      else if (txt) out.push({ t: null, txt });
    }
    const conTiempo = out.filter(l => l.t !== null);
    if (conTiempo.length >= 2) { sinc = true; return conTiempo.sort((a, b) => a.t - b.t); }
    // sin tiempos: se reparten entre el 6% y el 94% de la canción
    sinc = false;
    const ls = out.filter(l => l.txt), n = ls.length, D = durS || 200;
    return ls.map((l, i) => ({ t: D * (.06 + .88 * i / Math.max(1, n)), txt: l.txt }));
  }

  /* qué suena ahora (un video tiene prioridad si está corriendo) */
  function fuenteActual() {
    const v = window.Videos && Videos.estado();
    if (v && v.playing) return { k: 'v|' + v.title, title: v.cancion || v.title, artist: v.artista || '', dur: v.dur, pos: v.pos };
    const n = Player.now();
    if (!n || !n.title || n.title === 'Sin canción' || n.title === 'Melodía generada' || (n.source === 'spotify' && n.title === 'Spotify')) return null;
    return { k: n.source + '|' + (n.path || '') + '|' + n.artist + '|' + n.title, path: n.path, title: n.title, artist: n.artist, album: n.album, dur: n.dur, pos: n.pos };
  }
  async function cargar(f) {
    const g = ++pedido; lineas = []; actual = -1; estado = 'buscando'; fuente = null; avisar();
    if (!XP || !XP.files.lyrics) { estado = 'nada'; return; }
    const r = await XP.files.lyrics({ path: f.path || '', artist: f.artist || '', title: f.title || '', album: f.album || '', dur: f.dur || 0, online: setting('letrasWeb') !== false });
    if (g !== pedido) return;
    if (r && r.texto) { lineas = parse(r.texto, f.dur); fuente = r.fuente; estado = lineas.length ? 'ok' : 'nada'; }
    else estado = r && r.error === 'sin-red' ? 'sinred' : 'nada';
    avisar();
  }
  function avisar() { App.emit('letra'); }

  function tick() {
    if (setting('letras') === false) { if (lineas.length || clave) { clave = null; lineas = []; actual = -1; avisar(); } return; }
    const f = fuenteActual();
    if (!f) { if (clave !== null) { clave = null; lineas = []; actual = -1; estado = 'nada'; avisar(); } return; }
    if (f.k !== clave) { clave = f.k; cargar(f); }
    pos = f.pos || 0; dur = f.dur || 0;
    if (!lineas.length) return;
    let i = -1; for (let k = 0; k < lineas.length; k++) { if (lineas[k].t <= pos + .15) i = k; else break; }
    if (i !== actual) { actual = i; avisar(); }
  }
  setInterval(tick, 120);

  return {
    /* línea actual, la siguiente y cuánto va de la actual (0..1) */
    ahora() {
      if (!lineas.length || actual < 0) return lineas.length ? { txt: '', sig: lineas[0].txt, k: 0, sinc } : null;
      const l = lineas[actual], s = lineas[actual + 1], fin = s ? s.t : Math.min(l.t + 6, dur || l.t + 6);
      const s2 = lineas[actual + 2];
      return { txt: l.txt, sig: s ? s.txt : '', sig2: s2 ? s2.txt : '', k: Math.max(0, Math.min(1, (pos - l.t) / Math.max(.4, fin - l.t))), sinc, i: actual };
    },
    get estado() { return estado; }, get fuente() { return fuente; }, get sincronizada() { return sinc; },
    texto() { return lineas.map(l => l.txt).join('\n'); }
  };
})();
