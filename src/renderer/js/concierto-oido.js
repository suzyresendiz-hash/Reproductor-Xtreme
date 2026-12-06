/* =============================================================================
   Concierto (Héroes de Guitarra) · el "oído" de la banda
   Para cada canción local pide su análisis (concierto-worker.js: voz, batería, bajo y
   guitarras por separado) y, cuadro por cuadro, le dice a cada músico qué suena y qué
   golpe viene (los golpes se conocen por adelantado: así Yayo levanta la baqueta antes
   de pegar y pega justo a tiempo).
   Sin análisis (Spotify, el AutoMix o mientras se calcula) usa lo que suena en vivo.
   También trae la letra traducida al español para los subtítulos.
============================================================================= */
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

export function crearOido() {
  let worker = null, idN = 0, trabajo = null, actual = null, claveAct = null;
  const cache = new Map();   // ruta → análisis (las 4 últimas)
  let posBase = 0, posT = 0, posPlaying = false, ultPos = -1;
  const vivo = { voz: 0, bombo: 0, tarola: 0, plat: 0, bajo: 0, gtr: 0, total: 0 };
  let golpeVivo = 0;

  function analizador() {
    if (worker) return worker;
    worker = new Worker('js/concierto-worker.js');
    worker.onmessage = e => {
      const m = e.data; if (!trabajo || m.id !== trabajo.id) return;
      if (m.tipo === 'progreso') trabajo.prog = m.p;
      else if (m.tipo === 'listo') { cache.set(trabajo.clave, m); if (cache.size > 4) cache.delete(cache.keys().next().value); if (claveAct === trabajo.clave) actual = m; trabajo = null; }
      else if (m.tipo === 'error') { console.warn('Concierto análisis:', m.msg); cache.set(trabajo.clave, null); trabajo = null; }
    };
    worker.onerror = e => { console.warn('Concierto análisis:', e.message); trabajo = null; };
    return worker;
  }
  async function pedir(pista, clave) {
    const id = ++idN; trabajo = { id, clave, prog: 0 };
    try {
      const r = await fetch(pista.url); if (!r.ok) throw new Error('no se pudo leer');
      const buf = await r.arrayBuffer(); if (trabajo) trabajo.etapa = 'decodifica';
      const oc = new OfflineAudioContext(2, 1, 44100), ab = await oc.decodeAudioData(buf);
      if (!trabajo || trabajo.id !== id) return;
      const L = ab.getChannelData(0), R = ab.getChannelData(ab.numberOfChannels > 1 ? 1 : 0);
      analizador().postMessage({ id, L, R, sr: ab.sampleRate }); if (trabajo) trabajo.etapa = 'analiza';
    } catch (e) { console.warn('Concierto:', e.message); cache.set(clave, null); if (trabajo && trabajo.id === id) trabajo = null; }
  }

  /* ---------- letra en español ---------- */
  let letraClave = null, trad = null, tradPend = false;
  async function revisarLetra() {
    const L = window.Letras; if (!L || L.estado !== 'ok') { if (L && L.estado !== 'buscando') { letraClave = null; trad = null; } return; }
    const txt = L.texto(); if (!txt || txt === letraClave || tradPend) return;
    letraClave = txt; trad = null;
    const lineas = txt.split('\n');
    if (!window.XP || !XP.files || !XP.files.traducir) return;
    tradPend = true;
    try { const r = await XP.files.traducir(lineas); if (letraClave === txt && r && r.lineas) { trad = new Map(); lineas.forEach((l, i) => trad.set(l, r.lineas[i])); trad.idioma = r.idioma; } }
    catch (e) {}
    tradPend = false;
  }
  function subtitulo() {
    const L = window.Letras && Letras.ahora(); if (!L || !L.txt) return null;
    const es = trad && trad.get(L.txt);
    return { txt: es || L.txt, original: L.txt, k: L.k, traducida: !!es && es !== L.txt, sig: L.sig ? (trad && trad.get(L.sig)) || L.sig : '' };
  }

  /* ---------- posición en la canción (suavizada entre lecturas) ---------- */
  function tiempo() {
    if (!posPlaying) return posBase;
    return posBase + (performance.now() - posT) / 1000;
  }

  let reloj = 0;
  const api = {
    get listo() { return !!actual; },
    get progreso() { return trabajo ? trabajo.prog : actual ? 1 : 0; },
    get analisis() { return actual; },
    get _dbg() { return { trabajo, claveAct, cache: [...cache.entries()].map(([k, v]) => [k, !!v]) }; },
    t: 0, sonando: false,
    /* una vez por cuadro */
    tick(dt, au) {
      reloj += dt;
      // Player y DJ son globales de los scripts clásicos (no cuelgan de window)
      const P = typeof Player !== 'undefined' ? Player : null; if (!P) return;
      const n = P.now(), dj = typeof DJ !== 'undefined' && DJ.activo;
      api.sonando = !!(n && n.playing);
      // posición: se corrige con la del reproductor si se aleja (saltos, pausas)
      const p = n ? n.pos || 0 : 0;
      if (p !== ultPos || !api.sonando) { const est = tiempo(); if (!api.sonando || Math.abs(est - p) > .12 || p < ultPos) { posBase = p; posT = performance.now(); } else { posBase = est; posT = performance.now(); } ultPos = p; }
      posPlaying = api.sonando;
      api.t = tiempo();
      // ¿cuál canción?
      let pista = null;
      if (!dj && n && n.source !== 'spotify' && P.actual >= 0) pista = P.lista[P.actual];
      const clave = pista ? pista.path || pista.url : null;
      if (clave !== claveAct) { claveAct = clave; actual = clave ? cache.get(clave) || null : null; }
      // cambió la canción mientras se analizaba otra: se suelta ese análisis y se empieza el de la nueva
      if (trabajo && clave && trabajo.clave !== clave) { if (worker) worker.terminate(); worker = null; trabajo = null; }
      if (clave && !cache.has(clave) && !trabajo) pedir(pista, clave);
      // en vivo (respaldo y para reaccionar al instante)
      if (au) {
        const b = au.bands || [], m = (a, z) => { let s = 0; for (let i = a; i < z && i < b.length; i++) s += b[i]; return s / Math.max(1, z - a); };
        const k = Math.min(1, dt * 12);
        vivo.bombo += ((au.beat ? 1 : 0) * .9 + au.bass * .3 - vivo.bombo) * k;
        vivo.bajo += (au.bass - vivo.bajo) * k; vivo.voz += (m(8, 18) * 1.2 - vivo.voz) * k; vivo.gtr += (m(10, 22) - vivo.gtr) * k;
        vivo.plat += (au.treble - vivo.plat) * k; vivo.tarola += (m(6, 14) - vivo.tarola) * k; vivo.total += (au.level - vivo.total) * k;
        if (au.beat) golpeVivo++;
      }
      if (reloj > .5) { reloj = 0; revisarLetra(); }
    },
    /* cuánto suena cada parte (0..1) en el instante t (o ahora) */
    env(k, t = api.t) {
      if (!actual) return clamp(vivo[k] || 0, 0, 1);
      const E = actual.env[k]; if (!E) return 0;
      const f = t * actual.fps, i = Math.floor(f); if (i < 0 || i >= E.length - 1) return 0;
      const a = E[i], b = E[i + 1]; return (a + (b - a) * (f - i)) / 255;
    },
    /* el próximo golpe de un tipo después de t: { t, f } o null */
    proximo(k, t = api.t) {
      if (!actual) return null;
      const G = actual.golpes[k]; if (!G || !G.length) return null;
      let lo = 0, hi = G.length / 2 - 1; if (G[hi * 2] < t) return null;
      while (lo < hi) { const m = (lo + hi) >> 1; if (G[m * 2] < t) lo = m + 1; else hi = m; }
      return { t: G[lo * 2], f: G[lo * 2 + 1], i: lo };
    },
    /* golpes en el intervalo (a, b] */
    entre(k, a, b, fn) {
      if (!actual) return 0;
      const G = actual.golpes[k]; if (!G) return 0;
      const p = api.proximo(k, a + 1e-4); if (!p) return 0;
      let n = 0; for (let i = p.i; i < G.length / 2 && G[i * 2] <= b; i++) { n++; if (fn) fn(G[i * 2], G[i * 2 + 1]); }
      return n;
    },
    /* golpes por segundo de un tipo alrededor de t (para saber si hay redobles, solos...) */
    densidad(k, t = api.t, ventana = 1) { return api.entre(k, t - ventana / 2, t + ventana / 2) / ventana; },
    /* ritmo: fase del tiempo (0..1), número de tiempo y de compás */
    get bpm() { return actual ? actual.ritmo.bpm : 120; },
    pulso(t = api.t) {
      if (!actual) return { beat: golpeVivo, fase: 0, compas: 0, enCompas: 0 };
      const R = actual.ritmo, b = (t - R.b0) / R.per;
      return { beat: Math.floor(b), fase: b - Math.floor(b), compas: Math.floor(b / 4), enCompas: ((Math.floor(b) % 4) + 4) % 4 };
    },
    /* 0 intro · 1 normal · 2 subida · 3 drop/coro fuerte · 4 pausa · 5 final */
    seccion(t = api.t) {
      if (!actual || !actual.ritmo.secc) return 1;
      const R = actual.ritmo, k = Math.floor((t - R.b0) / R.barra);
      return k < 0 ? 0 : k >= R.secc.length ? 5 : R.secc[k];
    },
    energia(t = api.t) {
      if (!actual || !actual.ritmo.eBar) return clamp(vivo.total * 1.4, 0, 1);
      const R = actual.ritmo, k = clamp(Math.floor((t - R.b0) / R.barra), 0, R.eBar.length - 1); return R.eBar[k] || 0;
    },
    subtitulo,
    get golpeVivo() { return golpeVivo; },
    dispose() { if (worker) worker.terminate(); worker = null; }
  };
  return api;
}
