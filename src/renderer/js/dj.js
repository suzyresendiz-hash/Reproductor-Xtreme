'use strict';
/* =============================================================================
   DJ Xtreme: dos platos, mezcla automática y Modo Mosca. Sólo música local.
   Cada plato es un AudioWorklet (js/dj-deck.js) que toca la canción a la
   velocidad que haga falta y separa sus stems en vivo con las máscaras que
   calcula el analizador (js/dj-worker.js).
   Cadena de cada plato: plato → EQ (graves/medios/agudos) → filtro (pasa
   altos y pasa bajos) → volumen → crossfader → bus del DJ → ecualizador
   general, visualizador y volumen del reproductor. Con envío a un eco.
   El DJ automático elige la siguiente canción, la cuadra de tempo y la mete
   justo en el inicio de un compás con uno de 8 estilos de transición.
   Con el Modo Mosca, el cerebro de mosca decide cuándo, cómo y con qué.
============================================================================= */
const DJ = (() => {
  const ESTILOS = [
    { id: 'clasica', nom: 'Clásica (cambio de graves)', largo: 16 },
    { id: 'voz', nom: 'Voz sobre instrumental', largo: 16 },
    { id: 'corte', nom: 'Corte de batería', largo: 4 },
    { id: 'filtro', nom: 'Barrido de filtro', largo: 16 },
    { id: 'eco', nom: 'Salida con eco', largo: 2 },
    { id: 'loop', nom: 'Loop que se acorta', largo: 8 },
    { id: 'larga', nom: 'Larga y suave', largo: 32 },
    { id: 'stems', nom: 'Stems cruzados', largo: 16 },
    { id: 'golpe', nom: 'Corte seco: entra de golpe', largo: 1 },
    { id: 'chop', nom: 'Crossfader picado entre las dos', largo: 2 }
  ];
  const EST_FIN = { id: 'fin', nom: 'Al terminar, entra suave', largo: 2 };
  let solapeG = null, solapeDb = 0, nivelG = null, nivelDb = 0, Lbus = null, Lref = null;
  let amp = null, lim = null, rev = null, revRet = null, sfx = null, ruido = null, arrastre = null, destino = 'auto';
  const lat = () => 2048 / ctx.sampleRate;   /* retraso del plato: lo que sale ahora es la canción de hace ~46 ms */
  let activo = false, ctx = null, modulo = null, bus = null, anM = null, anI = null, anD = null, worker = null;
  let solo = false;   /* AutoMix: la mosca mezcla desde los otros temas, sin la pantalla del DJ */
  let decks = [], master = 0, auto = true, plan = null, reloj = 0, raf = 0, el = null;
  let ultimoInicio = 0, historial = [], aviso = '', avisoT = 0, fxPlan = null, fxCool = 0;
  const cache = new Map();   // ruta → análisis (las máscaras sólo de las últimas canciones)
  const ligeros = new Map(); // ruta → rasgos de las canciones que vienen (BPM, tono, energía)
  let colaLigera = [], ligeroOcupado = false;

  /* ---------------- audio ---------------- */
  async function preparar() {
    cargarFxp();
    if (modulo) return modulo;
    Engine.init(); Engine.resume(); ctx = Engine.ctx;
    modulo = ctx.audioWorklet.addModule('js/dj-deck.js').then(() => {
      bus = ctx.createGain(); bus.gain.value = 1;
      /* amplificador (hasta 300 %) con limitador para que no truene */
      amp = ctx.createGain(); amp.gain.value = (setting('djAmp') || 100) / 100;
      lim = new AudioWorkletNode(ctx, 'dj-limitador', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: 'explicit' });   /* limitador con anticipación (dj-deck.js) */
      lim.reduction = 0; lim.port.onmessage = e => { lim.reduction = -(e.data.red || 0); }; setInterval(() => lim.port.postMessage(1), 250);
      solapeG = ctx.createGain();
      nivelG = ctx.createGain(); bus.connect(nivelG); nivelG.connect(solapeG); solapeG.connect(amp); amp.connect(lim); lim.connect(Engine.entrada());   /* nivelG: la mosca cuida que el volumen no brinque */
      /* reverb compartida (impulso generado) y bus de sonidos */
      rev = ctx.createConvolver(); rev.buffer = impulso(2.6); revRet = ctx.createGain(); revRet.gain.value = .8; rev.connect(revRet); revRet.connect(bus);
      sfx = ctx.createGain(); sfx.gain.value = .55; sfx.connect(bus); const sfxRev = ctx.createGain(); sfxRev.gain.value = .35; sfx.connect(sfxRev); sfxRev.connect(rev);
      ruido = ctx.createBuffer(2, ctx.sampleRate * 2, ctx.sampleRate); for (let c = 0; c < 2; c++) { const q = ruido.getChannelData(c); for (let i = 0; i < q.length; i++) q[i] = Math.random() * 2 - 1; }
      anM = ctx.createAnalyser(); anM.fftSize = 2048; anM.smoothingTimeConstant = .5; bus.connect(anM);
      const sp = ctx.createChannelSplitter(2); bus.connect(sp);
      anI = ctx.createAnalyser(); anI.fftSize = 512; anD = ctx.createAnalyser(); anD.fftSize = 512; sp.connect(anI, 0); sp.connect(anD, 1);
      decks = [crearDeck(0), crearDeck(1)];
    });
    return modulo;
  }
  function impulso(seg) {
    const n = Math.round(ctx.sampleRate * seg), b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const q = b.getChannelData(c); for (let i = 0; i < n; i++) q[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.2) * (i < 200 ? i / 200 : 1); }
    return b;
  }
  function crearDeck(i) {
    const nodo = new AudioWorkletNode(ctx, 'dj-plato', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2] });
    const bq = (type, f, g = 0, q = .7) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.gain.value = g; b.Q.value = q; return b; };
    const eqB = bq('lowshelf', 220), eqM = bq('peaking', 1100, 0, .8), eqA = bq('highshelf', 3600);
    const hp = bq('highpass', 10, 0, .9), lp = bq('lowpass', 22000, 0, .9);
    const fader = ctx.createGain(), xf = ctx.createGain(), an = ctx.createAnalyser(); an.fftSize = 256;
    const envio = ctx.createGain(); envio.gain.value = 0; const eco = ctx.createDelay(2); eco.delayTime.value = .36; const fb = ctx.createGain(); fb.gain.value = .5; const ecoF = bq('bandpass', 1400, 0, .6);
    /* efectos: compuerta (gate) → seco + flanger + phaser + lo-fi → mezcla */
    const trim = ctx.createGain(), gate = ctx.createGain(), seco = ctx.createGain(), mezcla = ctx.createGain(), revEnv = ctx.createGain(); revEnv.gain.value = 0;
    const fl = ctx.createDelay(.05); fl.delayTime.value = .004; const flFb = ctx.createGain(); flFb.gain.value = .6; const flW = ctx.createGain(); flW.gain.value = 0;
    const lfo1 = ctx.createOscillator(); lfo1.frequency.value = .2; const lfo1G = ctx.createGain(); lfo1G.gain.value = .0032; lfo1.connect(lfo1G); lfo1G.connect(fl.delayTime); lfo1.start();
    const aps = [0, 1, 2, 3].map(() => bq('allpass', 900, 0, .7)), phW = ctx.createGain(); phW.gain.value = 0;
    const lfo2 = ctx.createOscillator(); lfo2.frequency.value = .35; const lfo2G = ctx.createGain(); lfo2G.gain.value = 700; lfo2.connect(lfo2G); aps.forEach(a => lfo2G.connect(a.frequency)); lfo2.start();
    const ws = ctx.createWaveShaper(); { const n = 4096, c = new Float32Array(n); for (let k = 0; k < n; k++) { const x = k / (n - 1) * 2 - 1; c[k] = Math.round(x * 6) / 6; } ws.curve = c; } const lfLp = bq('lowpass', 3000, 0, .8), lfW = ctx.createGain(); lfW.gain.value = 0;
    nodo.connect(trim); trim.connect(eqB); eqB.connect(eqM); eqM.connect(eqA); eqA.connect(hp); hp.connect(lp); lp.connect(gate);
    gate.connect(seco); seco.connect(mezcla);
    gate.connect(fl); fl.connect(flFb); flFb.connect(fl); fl.connect(flW); flW.connect(mezcla);
    gate.connect(aps[0]); aps[0].connect(aps[1]); aps[1].connect(aps[2]); aps[2].connect(aps[3]); aps[3].connect(phW); phW.connect(mezcla);
    gate.connect(ws); ws.connect(lfLp); lfLp.connect(lfW); lfW.connect(mezcla);
    const anPre = ctx.createAnalyser(); anPre.fftSize = 2048; trim.connect(anPre);   /* oído de la mosca: oye el plato aunque esté callado */
    const callar = ctx.createGain(); mezcla.connect(callar); callar.connect(fader); fader.connect(xf);   /* callar: los audífonos de la mosca */ xf.connect(bus); fader.connect(an);
    fader.connect(envio); envio.connect(eco); eco.connect(ecoF); ecoF.connect(fb); fb.connect(eco); ecoF.connect(bus);
    fader.connect(revEnv); revEnv.connect(rev);
    const d = { i, ecoFb: fb, ecoF, ws, lfLp, lfo1G, lfo2G, aps, nodo, anPre, loud: null, ajuste: 0, trimDb: 0, callar, trim, gate, seco, flW, phW, lfW, lfo1, lfo2, revEnv, fx: {}, gateOsc: null, eqB, eqM, eqA, hp, lp, fader, xf, envio, eco, an, P: nodo.parameters, pista: null, ana: null, pos: 0, frame: 0, playing: false, len: 0, sr: ctx.sampleRate, cargando: false, prog: 0, stems: { V: 1, D: 1, B: 1, O: 1 }, ovw: null, fin: false, carga: 0 };
    nodo.port.onmessage = e => { const m = e.data; if (m.fin) { d.playing = false; d.fin = true; return; } d.pos = m.pos; d.frame = m.frame; d.playing = m.playing; };
    return d;
  }
  const rateDe = d => d.P.get('rate').value;
  const enFxRate = d => !!(d.fxRateHasta && ctx.currentTime < d.fxRateHasta);
  // posición (muestras de la canción) que se está oyendo ahora (el plato va ~46 ms atrás)
  const posAhora = d => { if (!d.len) return 0; let p = d.pos; if (d.playing) p += Math.max(0, ctx.currentTime * ctx.sampleRate - d.frame) * rateDe(d); return Math.max(0, Math.min(d.len, p - 2048 * rateDe(d))); };
  const posProg = d => { let p = d.pos; if (d.playing) p += Math.max(0, ctx.currentTime * ctx.sampleRate - d.frame) * rateDe(d); return p; };   // la que lleva el plato
  const seg = d => posAhora(d) / d.sr;
  const otro = () => decks[1 - master];

  function analizador() {
    if (worker) return worker;
    worker = new Worker('js/dj-worker.js');
    worker.onmessage = e => recibir(e.data);
    worker.onerror = e => console.warn('DJ análisis:', e.message);
    return worker;
  }
  let idN = 0; const trabajos = new Map();
  function recibir(m) {
    const t = trabajos.get(m.id); if (!t) return;
    const a = t.ana;
    if (m.tipo === 'progreso') a.prog = m.p;
    else if (m.tipo === 'onda') { a.onda = m.onda; a.dur = m.dur; }
    else if (m.tipo === 'ritmo') a.ritmo = m;
    else if (m.tipo === 'tono') a.tono = m;
    else if (m.tipo === 'mascaras') { a.mascaras = m; a.prog = 1; }
    else if (m.tipo === 'error') { console.warn('DJ análisis:', m.msg); a.error = m.msg; }
    if (m.tipo === 'fin' || m.tipo === 'error') { trabajos.delete(m.id); if (t.fin) t.fin(); }
    if (t.cada) t.cada(m.tipo);
  }
  async function decodificar(pista) {
    const r = await fetch(pista.url); if (!r.ok) throw new Error('no se pudo leer el archivo');
    const buf = await r.arrayBuffer();
    return await ctx.decodeAudioData(buf);
  }

  /* ---------------- cargar una canción en un plato ---------------- */
  async function cargar(d, idx, { tocar = false, olio = null } = {}) {
    await preparar();
    d.olio = olio; d.escucha = null; d.cueU = null; d.faseU = null;
    const pista = Player.lista[idx]; if (!pista) return false;
    const n = ++d.carga;
    d.cargando = true; d.pista = { idx, path: pista.path, url: pista.url, title: pista.title, artist: pista.artist }; d.ana = null; d.ovw = null; d.len = 0; d.fin = false; d.playing = false;
    d.nodo.port.postMessage({ cmd: 'unload' });
    resetDeck(d);
    let ab;
    try { ab = await decodificar(pista); } catch (e) { if (n === d.carga) { d.cargando = false; d.pista.error = 'No se pudo abrir'; toast('DJ: no se pudo abrir «' + pista.title + '»', true); } return false; }
    if (n !== d.carga) return false;
    const L = ab.getChannelData(0), R = ab.numberOfChannels > 1 ? ab.getChannelData(1) : L;
    d.len = L.length; d.sr = ab.sampleRate; d.pos = 0;
    d.nodo.port.postMessage({ cmd: 'load', L: L.slice(), R: R.slice() });
    // análisis: de la memoria o nuevo
    let a = cache.get(pista.path);
    if (a && a.mascaras) { d.ana = a; d.nodo.port.postMessage({ cmd: 'masks', mask: a.mascaras.mask, bandOf: a.mascaras.bandOf, nb: a.mascaras.nb, hop: a.mascaras.hop, frames: a.mascaras.frames }); }
    else {
      a = { prog: 0, path: pista.path }; d.ana = a; cache.set(pista.path, a);
      const id = ++idN;
      trabajos.set(id, { ana: a, cada: tipo => { if (tipo === 'mascaras' && d.ana === a) d.nodo.port.postMessage({ cmd: 'masks', mask: a.mascaras.mask, bandOf: a.mascaras.bandOf, nb: a.mascaras.nb, hop: a.mascaras.hop, frames: a.mascaras.frames }); } });
      analizador().postMessage({ id, L: L.slice(), R: R.slice(), sr: d.sr }, []);
      podarCache();
    }
    d.cargando = false;
    if (tocar) { await esperar(() => a.ritmo || a.error, 15000); if (n === d.carga) tocarDeck(d); }
    App.emit('change');
    return true;
  }
  function podarCache() {
    const conM = [...cache.entries()].filter(([, a]) => a.mascaras);
    const enUso = new Set(decks.map(d => d.pista && d.pista.path));
    while (conM.length > 4) { const [p, a] = conM.shift(); if (!enUso.has(p)) a.mascaras = null; }
    if (cache.size > 30) for (const [p] of cache) { if (!enUso.has(p)) { cache.delete(p); if (cache.size <= 30) break; } }
  }
  const esperar = (cond, ms) => new Promise(res => { const t0 = performance.now(); const f = () => { if (cond() || performance.now() - t0 > ms) return res(); setTimeout(f, 60); }; f(); });

  function resetDeck(d) {
    if (!ctx) return;
    const t = ctx.currentTime;
    if (d.fx) { for (const k in d.fx) if (d.fx[k]) fxPon(d, k, false); }
    for (const p of [d.fader.gain, d.xf.gain, d.eqB.gain, d.eqM.gain, d.eqA.gain, d.hp.frequency, d.lp.frequency, d.envio.gain, d.P.get('gV'), d.P.get('gD'), d.P.get('gB'), d.P.get('gO'), d.P.get('rate')]) p.cancelScheduledValues(t);
    d.fader.gain.setValueAtTime(1, t); d.xf.gain.setValueAtTime(1, t);
    if (d.callar) { d.callar.gain.cancelScheduledValues(t); d.callar.gain.setValueAtTime(1, t); }
    d.eqB.gain.setValueAtTime(0, t); d.eqM.gain.setValueAtTime(0, t); d.eqA.gain.setValueAtTime(0, t);
    d.hp.frequency.setValueAtTime(10, t); d.lp.frequency.setValueAtTime(22000, t); d.envio.gain.setValueAtTime(0, t);
    for (const k of ['V', 'D', 'B', 'O']) d.P.get('g' + k).setValueAtTime(d.stems[k], t);
    d.P.get('rate').setValueAtTime(1, t);
    d.nodo.port.postMessage({ cmd: 'loop', a: null }); d.loopB = 0; d.loopA = null;
    aplicarCrossfader();
  }

  /* ---------------- tocar, pausar, buscar ---------------- */
  function tocarDeck(d, at = null, pos = null) {
    if (!d.len) return;
    if (d.fin && pos == null) pos = primerTiempo(d);
    d.fin = false;
    d.nodo.port.postMessage({ cmd: 'play', at, pos });
    if (at == null) { d.playing = true; d.frame = ctx.currentTime * ctx.sampleRate; if (pos != null) d.pos = pos; }
    App.emit('change');
  }
  function pausarDeck(d) { d.nodo.port.postMessage({ cmd: 'pause' }); d.pos = posProg(d); d.playing = false; App.emit('change'); }
  /* pausa sin golpe: baja en un cuarto de segundo y luego se detiene */
  function pausarSuave(d) {
    if (!d.playing) return; const g = d.callar.gain, t = ctx.currentTime;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + .25);
    setTimeout(() => { pausarDeck(d); const t2 = ctx.currentTime; g.cancelScheduledValues(t2); g.setValueAtTime(1, t2 + .02); }, 280);
  }
  function entrarSuave(d) { const g = d.callar.gain, t = ctx.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(0, t); g.linearRampToValueAtTime(1, t + lat() + .12); }
  function buscarDeck(d, muestras, suave = true) {
    if (suave && d.playing && d.callar && !d.escucha && !arrastre) {   /* un "parpadeo" de 30 ms para que el salto no truene */
      const g = d.callar.gain, t = ctx.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + .012); g.setValueAtTime(0, t + lat() + .02); g.linearRampToValueAtTime(1, t + lat() + .04);
      d.nodo.port.postMessage({ cmd: 'seek', pos: muestras, at: Math.round((t + .013) * ctx.sampleRate) });
    } else d.nodo.port.postMessage({ cmd: 'seek', pos: muestras });
    d.pos = muestras; d.frame = ctx.currentTime * ctx.sampleRate;
  }
  /* tocar la vista general: si el plato está en dúo, salta a ese compás sin perder el paso con el otro */
  function buscarFrase(d, sC) {
    const o = decks[1 - d.i], r = d.ana && d.ana.ritmo;
    if (duo && duo.o === d.i && suena(d) && r && o.ana && o.ana.ritmo) { const cM = compasDe(o), k = Math.max(0, Math.floor((sC - r.b0) / r.barra)); buscarDeck(d, Math.round((r.b0 + (k + cM.frac) * r.barra) * d.sr + 2048 * rateDe(d))); return; }
    buscarDeck(d, Math.round(alTiempo(d, sC) * d.sr));
  }
  /* escaneo: qué parte de la canción es cada compás (0 intro · 1 normal · 2 subida · 3 drop · 4 pausa · 5 final) */
  const SECC = ['INTRO', 'NORMAL', 'SUBIDA', 'DROP', 'PAUSA', 'FINAL'];
  const seccDe = (r, b) => r && r.secc ? r.secc[Math.max(0, Math.min(r.nBar - 1, b))] : 1;
  /* dónde cae un punto respecto a la rejilla de su canción (en tiempos, de -0.5 a +0.5) */
  function faseDe(d, muestras) { const r = d.ana && d.ana.ritmo; if (!r) return 0; const b = (muestras / d.sr - r.primer) / r.per; return b - Math.round(b); }
  /* tú (o la mosca) pusiste la canción en un punto exacto: se respeta tal cual, sin «imán» al compás */
  function ponerCue(d, muestras) { d.cueU = Math.max(0, Math.min(d.len - 1, Math.round(muestras))); buscarDeck(d, d.cueU); }
  /* si mueves la que va amarrada a la otra, el amarre se queda con TU desfase, no la regresa */
  function respetarFase(d) { const o = decks[1 - d.i]; if (!o || !suena(o) || !d.playing) return; const cD = compasDe(d), cO = compasDe(o); if (!cD || !cO) return; d.faseU = (((cD.fase - cO.fase) % 1) + 1.5) % 1 - .5; d.offGrid = 0; }
  const primerTiempo = d => d.ana && d.ana.ritmo ? Math.round(d.ana.ritmo.b0 * d.sr) : 0;
  // al tiempo (beat) más cercano
  function alTiempo(d, s) { const r = d.ana && d.ana.ritmo; if (!r) return s; const k = Math.round((s - r.primer) / r.per); return Math.max(0, r.primer + k * r.per); }

  /* ---------------- dónde va cada plato (compás, tiempo) ---------------- */
  function compasDe(d) {
    const r = d.ana && d.ana.ritmo; if (!r) return null;
    const s = seg(d), bf = (s - r.b0) / r.barra;
    return { bar: Math.floor(bf), frac: bf - Math.floor(bf), beat: Math.floor((s - r.primer) / r.per), fase: (((s - r.primer) / r.per) % 1 + 1) % 1 };
  }
  // segundo de contexto en que el plato llega a un segundo de su canción (a la velocidad de ahora)
  function cuandoLlega(d, sCancion) {
    const p = posProg(d), meta = sCancion * d.sr;
    return ctx.currentTime + (meta - p) / (d.sr * rateDe(d)) + 2048 / ctx.sampleRate * 0;
  }

  /* ---------------- crossfader ---------------- */
  let xfVal = 0;   // -1 = sólo A, 1 = sólo B
  function aplicarCrossfader(tc = .015) {
    if (!decks.length) return;
    const t = ctx.currentTime, a = Math.cos((xfVal + 1) / 4 * Math.PI), b = Math.sin((xfVal + 1) / 4 * Math.PI);
    decks[0].xf.gain.setTargetAtTime(Math.min(1, a * 1.414), t, tc); decks[1].xf.gain.setTargetAtTime(Math.min(1, b * 1.414), t, tc);
  }

  /* ---------------- compatibilidad (tono Camelot y tempo) ---------------- */
  function compatTono(a, b) {
    if (!a || !b) return .5;
    if (a.camelot === b.camelot) return 1;
    const dn = Math.min(Math.abs(a.num - b.num), 12 - Math.abs(a.num - b.num));
    if (a.letra === b.letra && dn === 1) return .9;
    if (a.letra !== b.letra && dn === 0) return .85;
    if (dn === 2 && a.letra === b.letra) return .5;
    return .15;
  }
  function relacionTempo(bpmA, bpmB) {
    const r = bpmA / bpmB; let best = r;
    for (const c of [r, r * 2, r / 2]) if (Math.abs(c - 1) < Math.abs(best - 1)) best = c;
    return best;
  }

  /* ---------------- la siguiente canción ---------------- */
  function candidatos() {
    const L = Player.lista, M = decks[master], cur = M.pista ? M.pista.idx : -1, out = [];
    if (!L.length) return out;
    const usados = new Set(historial.slice(-6));
    const ok = i => !Player.dentro || Player.dentro(i);   /* si reproduces una carpeta, la mosca sólo mezcla canciones de esa carpeta */
    for (let k = 1; k < L.length && out.length < 8; k++) { const i = (cur + k) % L.length; if (i !== cur && ok(i) && !usados.has(L[i].path) && L[i].exists !== false) out.push(i); }
    if (!out.length) for (let k = 1; k < L.length; k++) { const i = (cur + k) % L.length; if (i !== cur && ok(i)) { out.push(i); break; } }
    return out;
  }
  function analisisLigero() {
    if (ligeroOcupado || !activo) return;
    const i = colaLigera.shift(); if (i == null) return;
    const t = Player.lista[i]; if (!t || ligeros.has(t.path) || cache.has(t.path)) return analisisLigero();
    ligeroOcupado = true;
    decodificar(t).then(ab => {
      const L = ab.getChannelData(0), R = ab.numberOfChannels > 1 ? ab.getChannelData(1) : L, id = ++idN, a = { prog: 0, ligero: true };
      trabajos.set(id, { ana: a, fin: () => { ligeros.set(t.path, a); ligeroOcupado = false; setTimeout(analisisLigero, 1500); } });
      analizador().postMessage({ id, L: L.slice(), R: R.slice(), sr: ab.sampleRate, ligero: true });
    }).catch(() => { ligeros.set(t.path, { error: true }); ligeroOcupado = false; setTimeout(analisisLigero, 500); });
  }
  const datosDe = path => { const a = cache.get(path) || ligeros.get(path); return a && a.ritmo ? a : null; };
  function olorDe(a, M) {
    const r = a.ritmo, ra = r.rasgos || {}, Mr = M.ana && M.ana.ritmo;
    const rel = Mr ? relacionTempo(Mr.bpm * rateDe(M), r.bpm) : 1;
    return [ra.energia || .5, .5, ra.bateria || .5, ra.bajo || .5, ra.brillo || .5, Math.random() * .3, 0, 0, 0, Math.min(1, Math.max(0, (r.bpm - 60) / 120)), compatTono(M.ana && M.ana.tono, a.tono), Math.max(0, 1 - Math.abs(rel - 1) * 8)];
  }
  let siguienteOlio = null;
  async function elegirSiguiente() {
    siguienteOlio = null;
    const M = decks[master], cs = candidatos();
    if (!cs.length) return -1;
    colaLigera = cs.filter(i => !datosDe(Player.lista[i].path)); analisisLigero();
    const conDatos = cs.filter(i => datosDe(Player.lista[i].path));
    // sin aleatorio ni mosca: el orden de tu lista
    if (!setting('shuffle') && !moscaOn()) return cs[0];
    if (!conDatos.length) return setting('shuffle') ? cs[Math.floor(Math.random() * cs.length)] : cs[0];
    const Mr = M.ana && M.ana.ritmo;
    const regla = i => { const a = datosDe(Player.lista[i].path), rel = Mr ? relacionTempo(Mr.bpm * rateDe(M), a.ritmo.bpm) : 1; return Math.max(0, 1 - Math.abs(rel - 1) * 6) * .55 + compatTono(M.ana && M.ana.tono, a.tono) * .45; };
    let valores = {};
    if (moscaOn()) {
      const r = await Mosca.oler(conDatos.map(i => ({ id: Player.lista[i].path, olor: olorDe(datosDe(Player.lista[i].path), M) })));
      r.forEach(x => valores[x.id] = x.valor);
    }
    let best = conDatos[0], bs = -1e9;
    for (const i of conDatos) { const p = Player.lista[i].path, s = regla(i) * (moscaOn() ? .5 : 1) + (valores[p] || 0) * .5 + Math.random() * .05; if (s > bs) { bs = s; best = i; } }
    if (moscaOn()) siguienteOlio = { path: Player.lista[best].path, valor: valores[Player.lista[best].path] || 0 };
    return best;
  }

  /* ---------------- planear la transición ---------------- */
  const moscaOn = () => (solo || !!setting('djMosca')) && Mosca.activa;
  function elegirEstilo(M, O, sinSync) {
    if (sinSync) return ESTILOS[moscaOn() && Mosca.decision() && Mosca.decision().rumbo > .5 ? 2 : 4];
    if (moscaOn()) { const dd = Mosca.decision(); if (dd) return ESTILOS[Math.floor(dd.rumbo * 8) % 8]; }
    const vozM = M.ana.mascaras && M.ana.mascaras.vozBar, comp = compatTono(M.ana.tono, O.ana.tono);
    const c = compasDe(M), vozAhora = vozM && c ? vozM[Math.max(0, Math.min(vozM.length - 1, c.bar + 1))] : 0;
    if (comp < .4) return ESTILOS[(historial.length % 2) ? 3 : 2];
    if (vozAhora > .45 && comp >= .85) return ESTILOS[1];
    return ESTILOS[[0, 7, 0, 6, 5][historial.length % 5]];
  }
  function largoDe(est) {
    if (!moscaOn()) return est.largo;
    const dd = Mosca.decision(); if (!dd) return est.largo;
    if (est.id === 'eco' || est.id === 'corte') return est.largo;
    if (dd.valencia > .12) return Math.min(32, est.largo * 2);
    if (dd.valencia < -.12) return Math.max(4, est.largo / 2);
    return est.largo;
  }

  /* ---------------- ensayo: mientras suena una, la mosca repasa en silencio la siguiente ----------------
     Prueba cientos de mezclas "en su cabeza" (en qué compás salir, desde qué compás entrar
     con la nueva, qué estilo y cuántos compases) usando lo que sabe de las dos canciones:
     dónde hay voz, la energía de cada compás, los drops y los tonos. Se queda con la mejor:
     sin voces encimadas, con el drop de la nueva cayendo justo al terminar, energía pareja… */
  /* remates: el efecto o corte con el que la mosca adorna la mezcla */
  const REMATES = [
    { id: 'nada', nom: '', pts: () => 0 },
    { id: 'riser', nom: 'riser antes de entrar', pts: x => (x.dropFin ? .35 : 0) + (x.eO > .7 ? .15 : 0) },
    { id: 'eco', nom: 'eco al salir', pts: x => x.vMfin * .45 + (['clasica', 'larga', 'filtro'].includes(x.est) ? .1 : 0) },
    { id: 'backspin', nom: 'backspin al salir', pts: x => (['eco', 'corte'].includes(x.est) ? .35 : .05) + x.eMfin * .15 },
    { id: 'freno', nom: 'freno al salir', pts: x => (['eco', 'corte'].includes(x.est) ? .3 : 0) + (x.eMfin < .5 ? .1 : 0) },
    { id: 'roll', nom: 'roll al final', pts: x => (['eco', 'corte', 'stems'].includes(x.est) ? .28 : .08) },
    { id: 'gate', nom: 'gate en el último compás', pts: x => (x.est === 'corte' ? .3 : .06) + (x.dropFin ? .1 : 0) },
    { id: 'impacto', nom: 'impacto en el drop', pts: x => x.dropFin ? .45 : 0 },
    { id: 'bocina', nom: 'bocina en el drop', pts: x => x.dropFin && x.eO > .75 ? .4 : 0 }
  ];
  let inspiracion = new Map(), ultimoEstilo = '', ultimoRemate = '', ultimaEntrada = '';
  /* ---------------- ¿por dónde entra la nueva? ----------------
     No sólo desde el principio: la mosca busca en TODA la canción las partes que le parecen
     interesantes (una subida, unos compases antes de un drop, una pausa, una sección nueva)
     y, según su ánimo y lo que ha aprendido que te gusta, a veces entra por ahí. Siempre al
     inicio de una frase y dejando suficiente canción por delante. */
  const ENTRADA_N = { inicio: 'desde el inicio', subida: 'en la subida', predrop: 'antes del drop', pausa: 'en la pausa', seccion: 'en otra parte', drop: 'directo al drop' };
  const entradasUsadas = new Map();   // canción → compases por donde ya entró (para no repetir)
  function puntosEntrada(O) {
    const Or = O.ana.ritmo, nB = Or.nBar, lim = Math.min(nB - 40, Math.floor(nB * .7));
    const pts = [{ en: 0, tipo: 'inicio', interes: .5 }];
    for (const pt of Or.partes || []) {
      const a = pt.a - pt.a % 4, largo = pt.b - pt.a; if (a < 8 || a > lim) continue;
      if (pt.t === 2) pts.push({ en: a, tipo: 'subida', interes: .9 });
      else if (pt.t === 4 && largo >= 4) pts.push({ en: a, tipo: 'pausa', interes: .65 });
      else if (pt.t === 3 && largo >= 8) pts.push({ en: a, tipo: 'drop', interes: .6 });
      else if (pt.t === 1 && largo >= 8) pts.push({ en: a, tipo: 'seccion', interes: .4 });
    }
    for (const d of Or.drops || []) for (const k of [8, 16]) { const en = d - k; if (en >= 8 && en <= lim && en % 4 === 0) pts.push({ en, tipo: 'predrop', interes: k === 8 ? .95 : .8 }); }
    const m = new Map(); for (const q of pts) { const o = m.get(q.en); if (!o || q.interes > o.interes) m.set(q.en, q); }
    const usadas = entradasUsadas.get(O.pista && O.pista.path) || [], gustos = moscaOn() ? Mosca.gustosEstilo : {};
    return [...m.values()].map(q => Object.assign(q, { gusto: gustos['entra:' + q.tipo] || 0, usada: usadas.includes(q.en) }));
  }
  function recordarEntrada(O, en) { if (!O.pista) return; const k = O.pista.path, l = entradasUsadas.get(k) || []; l.push(en); entradasUsadas.set(k, l.slice(-4)); }
  const STEM_N = { V: 'la voz', D: 'la batería', B: 'el bajo', O: 'lo demás' };
  /* una coreografía de stems: cuándo entra cada parte de la nueva y cuándo se va cada parte de la vieja */
  function nombreCoreo(co) {
    const ev = [];
    for (const k of ['D', 'B', 'O', 'V']) { ev.push({ f: co[k][0], t: `${STEM_N[k]} de la nueva`, k: 'e' }); if (k !== 'B') ev.push({ f: co[k][1], t: `${STEM_N[k]} de la vieja`, k: 's' }); }
    const orden = ev.filter(e => e.k === 'e').sort((a, b) => a.f - b.f).map(e => e.t.replace(' de la nueva', ''));
    let extra = co.V[1] > Math.max(co.D[0], co.B[0]) + .2 ? ', con la voz de la vieja encima del ritmo nuevo' : '';
    return 'Stems: entra ' + orden.join(' → ') + extra;
  }
  function ensayar(M, O) {
    inspiracion = new Map(); if (moscaOn()) { for (const E of ESTILOS) for (const R of REMATES) inspiracion.set(E.id + R.id, (Math.random() - .5) * [.06, .14, .25][ganas()]); for (const R of REMATES) inspiracion.set('coreo' + R.id, (Math.random() - .5) * [.06, .14, .25][ganas()]); }
    const Mr = M.ana.ritmo, Or = O.ana.ritmo, c = compasDe(M); if (!c) return null;
    const vM = M.ana.mascaras ? M.ana.mascaras.vozBar : null, vO = O.ana.mascaras ? O.ana.mascaras.vozBar : null;
    const v = (a, b) => a ? (a[Math.max(0, Math.min(a.length - 1, b))] || 0) : .3;
    const e = (r, b) => r.eBar[Math.max(0, Math.min(r.nBar - 1, b))] || 0;
    const inestable = Mr.estable === false || Or.estable === false || (Mr.confianza ?? 1) < .1 || (Or.confianza ?? 1) < .1;   /* tempo que cambia (en vivo, rubato…): no se encima mucho */
    const rel = relacionTempo(Mr.bpm * rateDe(M), Or.bpm), sinSync = Math.abs(rel - 1) > .1 || inestable, comp = compatTono(M.ana.tono, O.ana.tono);
    const obj = puntoDe(M) ?? Mr.salida; if (M.punto === 'fin') return null;
    const flex = moscaOn() ? 8 : 4, salidas = [];
    for (let s = Math.max(c.bar + 2, obj - flex); s <= Math.min(Mr.nBar - 2, obj + flex); s++) if (s % 4 === 0 || s === obj) salidas.push(s);
    if (moscaOn() && Mr.partes) for (const pt of Mr.partes) for (const s2 of [pt.a, pt.b]) if ([2, 3, 4].includes(pt.t) && s2 >= c.bar + 2 && s2 <= Mr.nBar - 2 && Math.abs(s2 - obj) <= 16 && !salidas.includes(s2)) salidas.push(s2);
    if (!salidas.length) salidas.push(Math.max(c.bar + 2, Math.min(Mr.nBar - 2, obj)));
    if (moscaOn()) for (const s2 of [Mr.nBar - 8, Mr.nBar - 4]) if (s2 >= c.bar + 2 && !salidas.includes(s2) && Math.abs(s2 - obj) <= 16) salidas.push(s2);
    /* la nueva entra desde su inicio (o casi): que no se pierda la canción */
    const maxEn = Math.min(16, Math.floor(Or.nBar * .2));
    const entradas = new Set([0]); for (let k = 4; k <= maxEn; k += 4) entradas.add(k);
    for (const d of Or.drops) for (const L of [2, 4, 8, 16, 32]) if (d - L >= 0 && d - L <= maxEn) entradas.add(d - L);
    if (Or.partes) for (const pt of Or.partes) if (pt.t === 2 && pt.a <= maxEn) entradas.add(pt.a);
    const dd = moscaOn() && Mosca.decision(), gustos = moscaOn() ? Mosca.gustosEstilo : {}, g = ganas(), extra = [-.35, 0, .15][g];
    const ptsEn = moscaOn() ? puntosEntrada(O) : [], infoEn = new Map(ptsEn.map(q => [q.en, q]));
    for (const q of ptsEn) entradas.add(q.en);
    const ents = [...entradas];
    const aventura = moscaOn() ? [.15, .32, .55][g] : 0, chispa = new Map(ents.map(en => [en, (Math.random() - .5) * .16]));   /* cada repaso le da otra idea */
    const castigoEn = en => {
      const q = infoEn.get(en);
      if (!q || en <= maxEn) return en * .045 + (q && q.usada && en ? .3 : 0) - (q ? (q.gusto * .2) : 0);
      /* entrar a media canción: se pierde un pedazo, pero si la parte es buena y anda con ganas, vale la pena */
      return en / Or.nBar * 1.1 - q.interes * aventura * 1.6 - q.gusto * .35 + (q.usada ? .45 : 0) + (q.tipo === ultimaEntrada ? .15 : 0) - (chispa.get(en) || 0);
    };
    const tempranas = new Set();
    if (moscaOn() && g === 2 && Mr.nBar > 96 && Mr.partes) for (const pt of Mr.partes) for (const s2 of pt.t === 4 ? [pt.a] : pt.t === 3 ? [pt.b] : []) {
      const s3 = s2 - s2 % 4; if (s3 >= Math.max(c.bar + 2, Math.floor(Mr.nBar * .5)) && s3 < obj - 16 && !salidas.includes(s3)) { salidas.push(s3); tempranas.add(s3); }
    }
    let best = null, n = 0;
    /* califica una idea: vozF(f) → [cuánta voz de la vieja, cuánta de la nueva] en ese momento de la mezcla */
    /* extender la canción que suena: repetir una frase de 8 compases (la de menos voz cerca del final)
       para tener más canción mientras entra la otra */
    let loopP = null;
    { let mejorV = 1e9; for (let P = Math.max(0, Mr.nBar - 32); P + 8 <= Mr.nBar - 1; P += 4) { let sv = 0; for (let b = 0; b < 8; b++) sv += v(vM, P + b) + Math.max(0, .35 - e(Mr, P + b)); if (sv < mejorV) { mejorV = sv; loopP = P; } } }
    const barM = (s, k, ext) => {   /* qué compás de la vieja suena k compases después de s */
      if (!ext) return s + k; let b = s + k; const fin = ext.P + 8;
      if (b < fin) return b; return ext.P + ((b - fin) % 8);
    };
    /* califica una idea: vozF(f) → [cuánta voz de la vieja, cuánta de la nueva] en ese momento de la mezcla */
    const evaluar = (s, en, L, est, vozF, plus = 0) => {
      if (en + L >= Or.nBar - 4) return;
      let ext = null;
      if (s + L > Mr.nBar) {
        if (inestable) return;
        if (loopP == null || s >= loopP + 8 || s < loopP - 8) return;
        const veces = Math.ceil((s + L - (loopP + 8)) / 8); if (veces > 3) return;
        ext = { P: loopP, veces };
      }
      n++;
      let sc = plus - castigoEn(en) + (ext ? (gustos.extender || 0) * .3 - .08 * ext.veces + (moscaOn() ? .06 : -.3) : 0), choque = 0;
      for (let b = 0; b < L; b++) { const [fm, fo] = vozF((b + .5) / L); choque += Math.min(v(vM, barM(s, b, ext)) * fm, v(vO, en + b) * fo); }
      sc -= choque / L * 2.2;
      const dropFin = Or.drops.some(d => d >= en + L - 1 && d <= en + L + 1); if (dropFin) sc += 1;
      const fM = barM(s, L - 1, ext);
      sc -= Math.abs(e(Mr, fM) - e(Or, en + L)) * .6;
      { /* escaneo: cómo queda la energía al cruzar */
        const sMfin = seccDe(Mr, fM), sOfin = seccDe(Or, en + L), sMini = seccDe(Mr, s), sOdur = seccDe(Or, en + Math.floor(L / 2));
        if ((sMfin === 4 || sMfin === 2) && (sOfin === 3 || dropFin)) sc += .55;          /* relevo: la vieja se queda en pausa/subida y la nueva explota en su drop */
        if (sMini === 3 && sOfin === 4 && !(ext)) sc -= .45;                                 /* de un drop a una pausa: bajón */
        if (sMini === 3 && sOdur === 3 && L > 4) sc += ganas() === 2 ? .2 : -.25;            /* doble drop: sólo si anda fiestera */
        if (sMini === 4 && L >= 8) sc += .15;                                                /* entrar en la pausa de la vieja: hay espacio */
        if (sOfin === 0 && L <= 4) sc -= .2;                                                 /* corte corto que deja sonando la intro sola */
      }
      sc += (e(Mr, s - 1) - e(Mr, fM)) * .5 + (1 - e(Or, en)) * (L >= 16 ? .4 : .1);
      sc -= (1 - comp) * (['eco', 'corte'].includes(est.id) ? .1 : est.id === 'filtro' ? .3 : L / 16 * .6);
      if (['golpe', 'eco', 'corte', 'chop'].includes(est.id) && !dropFin) sc -= .35;   /* los cortes bruscos, sólo si caen en un drop */
      sc -= Math.abs(s - obj) / 8 * (tempranas.has(s) ? .08 : moscaOn() ? .25 : .6);
      if (dd) { if (ESTILOS[Math.floor(dd.rumbo * 8) % 8] === est) sc += .25; sc += (gustos[est.id] || 0) * .3; }
      const xr = { est: est.id, dropFin, sMfin: seccDe(Mr, fM), sOfin: seccDe(Or, en + L), eO: e(Or, en + L), eMfin: e(Mr, fM), vMfin: v(vM, fM) };
      let rm = REMATES[0], rp = 0;
      for (const R of REMATES) { if (R.id === 'nada') continue; const pt = R.pts(xr) + extra + (dd ? (gustos['r:' + R.id] || 0) * .25 : 0); if (pt > rp) { rp = pt; rm = R; } }
      sc += rp + (est.id === ultimoEstilo ? -.3 : 0) + (rm.id !== 'nada' && rm.id === ultimoRemate ? -.15 : 0);   /* que no repita siempre lo mismo */
      if (!best || sc > best.sc) {
        const sMf = seccDe(Mr, fM), sOf = seccDe(Or, en + L), sMi = seccDe(Mr, s);
        const enTipo = en === 0 ? 'inicio' : infoEn.has(en) && en > maxEn ? infoEn.get(en).tipo : 'inicio';
        const motivo = enTipo !== 'inicio' ? 'escaneo: la nueva entra ' + ENTRADA_N[enTipo] + ' (compás ' + (en + 1) + ')' : (sMf === 4 || sMf === 2) && (sOf === 3 || dropFin) ? 'escaneo: relevo de energía (pausa → drop)' : sMi === 3 && seccDe(Or, en + Math.floor(L / 2)) === 3 ? 'escaneo: doble drop' : sMi === 4 ? 'escaneo: entra en la pausa' : sOf === 3 ? 'escaneo: llega a su drop' : '';
        best = { s, en, est, L, sc, dropFin, choque: choque / L, remate: rm, ext, motivo, enTipo, temprana: tempranas.has(s) };
      }
    };
    // 1) los 8 estilos
    for (const s of salidas) for (const en of ents) for (const est of ESTILOS) {
      if (sinSync && !['eco', 'corte', 'golpe'].includes(est.id)) continue;
      const largos = est.id === 'eco' ? [2] : est.id === 'corte' ? [4] : est.id === 'golpe' ? [1] : est.id === 'chop' ? [2, 4] : [8, 16, 32].filter(x => x >= est.largo / 2 && x <= est.largo * 2);
      const vozF = f => { let fm = 1 - f, fo = f; if (est.id === 'voz') fo = f < .95 ? 0 : fo; if (est.id === 'stems') fo = f < .75 ? 0 : fo; if (['corte', 'eco', 'golpe', 'chop'].includes(est.id)) fo *= .2; return [fm, fo]; };
      for (const L of largos) evaluar(s, en, L, est, vozF);
    }
    // 2) ideas propias: coreografías de stems al azar (voces, baterías, bajos…), lo que le llame la atención
    if (!sinSync && !inestable) {
      const fr = [0, .25, .5, .75, 1], pick = a => a[Math.floor(Math.random() * a.length)];
      for (let t = 0; t < 160; t++) {
        const co = {}; for (const k of ['V', 'D', 'O']) co[k] = [pick(fr), pick(fr.slice(1))];
        const sw = pick([.25, .5, .75]); co.B = [sw, sw];   // el bajo se cambia de golpe: nunca dos bajos juntos
        const momentos = new Set([co.V[0], co.V[1], co.D[0], co.D[1], co.O[0], co.O[1], sw]).size;
        let plus = momentos * .04;
        if (co.D[0] < Math.min(co.V[0], co.O[0])) plus += .12;                 // la batería nueva entra primero
        if (co.V[1] > Math.max(co.D[0], co.B[0]) + .2) plus += .2;            // la voz vieja encima del ritmo nuevo
        if (co.V[0] < co.V[1] - .3) plus -= .25;                               // dos voces mucho rato
        const est = { id: 'coreo', largo: 16, coreo: co };
        evaluar(pick(salidas), pick(ents), pick([8, 16, 16, 32]), est, f => [f < co.V[1] ? 1 : 0, f >= co.V[0] ? 1 : 0], plus);
      }
    }
    if (best) { best.n = n; if (best.est.id === 'coreo') best.est = Object.assign({}, best.est, { nom: nombreCoreo(best.est.coreo) }); }
    return best;
  }

  /* ---------------- audífonos de la mosca ----------------
     Unos compases antes de mezclar, la mosca pone a sonar la siguiente con el volumen en
     cero (tú no la oyes), cuadrada con la que suena y justo en el punto donde va a entrar.
     La escucha, le mantiene la fase y mide qué tan precisa va. Cuando llega el compás que
     ella eligió en sus ensayos, la sube con el estilo que decidió. */
  function cuidarEscucha(M, O, c) {
    if (O.escucha) {
      if (!O.ensayo || plan || duo || !suena(M) || !O.playing) { pararEscucha(O); return; }
      if (!arrastre && !enFxRate(M) && ctx.currentTime > O.escucha.t0 + .2) {
        bloquearFase(M, O, O.escucha.rel);
        const cM = compasDe(M), cO = compasDe(O);
        if (cM && cO) { const err = Math.abs((((cO.fase - cM.fase) % 1) + 1.5) % 1 - .5) * tbDe(M) * 1000; O.escucha.err = O.escucha.err == null ? err : O.escucha.err * .9 + err * .1; }
      }
      return;
    }
    if (O.cueU != null || setting('djPreescucha') === false || !O.ensayo || plan || duo || mashup || O.playing || !O.len || enFxRate(M)) return;
    const e = O.ensayo, Mr = M.ana.ritmo, Or = O.ana.ritmo, falta = e.s - (c.bar + 1);
    if (falta > 8 || falta < 2 || c.frac < .5) return;
    const rel = relacionTempo(Mr.bpm * rateDe(M), Or.bpm); if (Math.abs(rel - 1) > .1) return;
    const k = Math.min(falta, 8);   /* compases de "audífonos" antes de entrar */
    const desde = e.s - k; if (desde < c.bar + 1) return;
    /* si entra desde el principio, escucha esos primeros compases y al entrar vuelve a empezar desde ahí */
    const desdeO = e.en - k >= 0 ? e.en - k : e.en;
    const t0 = cuandoLlega(M, Mr.b0 + desde * Mr.barra); if (t0 < ctx.currentTime + .15) return;
    resetDeck(O);
    O.callar.gain.cancelScheduledValues(ctx.currentTime); O.callar.gain.setValueAtTime(0, ctx.currentTime);
    O.P.get('rate').setValueAtTime(rel, ctx.currentTime);
    const pos = Math.round((Or.b0 + desdeO * Or.barra) * O.sr);
    O.nodo.port.postMessage({ cmd: 'play', at: Math.round(t0 * ctx.sampleRate), pos }); O.pos = pos; O.frame = t0 * ctx.sampleRate; O.playing = true; O.fin = false;
    O.escucha = { t0, rel: rel / rateDe(M), err: null };
  }
  function pararEscucha(O) { O.escucha = null; pausarDeck(O); resetDeck(O); if (O.ana && O.ana.ritmo) buscarDeck(O, primerTiempo(O)); }
  function cuidarEnsayo(M, O) {
    if (!M.ana || !M.ana.ritmo || !O.ana || !O.ana.ritmo || plan) return;
    const c = compasDe(M); if (!c) return;
    const clave = [M.pista.path, O.pista.path, !!O.ana.mascaras, !!M.ana.mascaras, setting('djPunto'), moscaOn(), M.puntoBar].join('|');
    const viejo = O.ensayo && O.ensayo.s <= c.bar;
    if (O.ensayoClave !== clave || viejo) { O.ensayoClave = clave; O.ensayo = null; O.ensayoN = 0; O.ensayoT = 0; }
    /* repasa una y otra vez (cada segundo): se queda con la mejor que haya encontrado; ya no cambia en los 2 compases antes de mezclar */
    if (O.ensayo && (O.ensayo.s - c.bar <= 2 || O.escucha)) return;
    if (performance.now() - (O.ensayoT || 0) < 1000) return;
    O.ensayoT = performance.now();
    const nuevo = ensayar(M, O); if (!nuevo) return;
    O.ensayoN = (O.ensayoN || 0) + nuevo.n; O.ensayoPasadas = (O.ensayoPasadas || 0) + 1;
    if (!O.ensayo || nuevo.sc > O.ensayo.sc + .02 || O.ensayo.s < c.bar + 2) { if (O.ensayo) nuevo.mejoro = true; O.ensayo = nuevo; }
  }
  function planear(empezarEn, forzar) {
    const M = decks[master], O = otro(), Mr = M.ana && M.ana.ritmo, Or = O.ana && O.ana.ritmo;
    if (!Mr || !Or || !O.len) return false;
    if (enFxRate(M)) return false;   /* freno, backspin o caída en curso: espera a que regrese a su tempo */
    { const rm = M.P.get('rate'), v = rm.value; rm.cancelScheduledValues(ctx.currentTime); rm.setValueAtTime(v, ctx.currentTime); }
    const bpmM = Mr.bpm * rateDe(M);
    let rel = relacionTempo(bpmM, Or.bpm), sinSync = Math.abs(rel - 1) > .1;
    const rateO = sinSync ? 1 : rel;
    const ens = !forzar && O.ensayo && O.ensayo.s === empezarEn ? O.ensayo : null;
    const est = forzar || (ens ? ens.est : elegirEstilo(M, O, sinSync));
    let L = forzar ? forzar.largo : ens ? ens.L : largoDe(est);
    const barSeg = Mr.barra / rateDe(M);   // segundos reales por compás del maestro
    const tCancion = Mr.b0 + empezarEn * Mr.barra;
    const t0 = cuandoLlega(M, tCancion);
    if (t0 < ctx.currentTime + .25) return false;
    // que no se acabe la canción a media mezcla
    const quedan = (M.len / M.sr - tCancion) / Mr.barra; if (quedan < L && !(ens && ens.ext)) L = Math.max(1, Math.floor(quedan));
    const cue = O.cueU != null ? O.cueU : null;
    const enBar = ens ? ens.en : forzar && forzar.en != null ? forzar.en : Or.entrada;
    const posO = cue != null ? cue : Math.round((Or.b0 + enBar * Or.barra) * O.sr);
    const enTipo = cue != null ? 'tuyo' : ens ? (ens.enTipo || 'inicio') : forzar && forzar.enTipo ? forzar.enTipo : 'inicio';
    plan = { enBar, enTipo, cue: cue != null, bloqueo: sinSync ? 0 : rel / rateDe(M), ens, est, L, t0, barSeg, tFin: t0 + L * barSeg, rateO, sinSync, de: M.i, a: O.i, empezarEn, rel, posO, elegidoPor: moscaOn() ? 'mosca' : 'reglas' };
    programar(plan, M, O);
    return true;
  }
  /* las curvas de cada estilo, en tiempos exactos del contexto de audio */
  function programar(p, M, O) {
    const { t0, barSeg: b, L } = p, T = k => t0 + k * b, tf = T(L);
    const escuchaba = !!O.escucha; O.escucha = null;
    resetDeck(O);
    if (escuchaba) { const cg = O.callar.gain; cg.cancelScheduledValues(ctx.currentTime); cg.setValueAtTime(0, ctx.currentTime); cg.setValueAtTime(1, t0 + lat()); }   /* sigue callada hasta su compás, ni un instante antes */
    const P = (d, n) => d.P.get(n);
    /* los controles después del plato (volumen, EQ, filtros…) actúan sobre lo que ya se oye: van ~46 ms después que los del plato (stems, velocidad) */
    const delPlato = new Set([...M.P.values(), ...O.P.values()]), La = lat(), tt = (par, t) => delPlato.has(par) ? t : t + La;
    const set = (par, v, t) => par.setValueAtTime(v, tt(par, t)), ramp = (par, v, t) => par.linearRampToValueAtTime(v, tt(par, t)), expo = (par, v, t) => par.exponentialRampToValueAtTime(v, tt(par, t));
    { const rm = P(M, 'rate'), v = rm.value; rm.cancelScheduledValues(ctx.currentTime); rm.setValueAtTime(v, ctx.currentTime); }   /* el maestro se queda quieto en su tempo durante la mezcla */
    set(P(O, 'rate'), p.rateO, ctx.currentTime);
    { /* comprobación con el oído: ¿los bombos de las dos van a caer juntos? (con la onda real, no sólo la rejilla) */
      let corr = escuchaba ? (O.offGrid || 0) : 0;
      if (!escuchaba && !p.cue) { const cl = desfaseContenido(M, O, M.ana.ritmo.b0 + p.empezarEn * M.ana.ritmo.barra, p.posO / O.sr, rateDe(M), p.rateO); if (cl && cl.calidad > 1.6 && Math.abs(cl.seg) > .006) corr = cl.seg; }
      if (corr) { p.posO = Math.max(0, Math.round(p.posO + corr * p.rateO * O.sr)); p.corregido = corr; }
    }
    O.offGrid = 0; O.faseU = p.cue && !p.sinSync ? faseDe(O, p.posO) : null; O.cueU = null;
    if (O.faseU != null) setTimeout(() => { if (O.faseU != null && O.playing) respetarFase(O); }, Math.max(0, (t0 - ctx.currentTime + .35) * 1000));
    O.nodo.port.postMessage({ cmd: 'play', at: Math.round(t0 * ctx.sampleRate), pos: p.posO });
    O.pos = p.posO; O.fin = false;
    const now = ctx.currentTime;
    const desde = (par, v) => { par.cancelScheduledValues(now); par.setValueAtTime(par.value, now); par.setValueAtTime(v, tt(par, t0)); };
    /* curvas de potencia constante: la que sale se apaga como coseno y la que entra sube como seno (no hay "hueco" ni golpe) */
    const sale = (par, tA, tB, v0 = 1) => { for (let i = 1; i <= 12; i++) { const x = i / 12; par.linearRampToValueAtTime(v0 * Math.cos(x * Math.PI / 2), tt(par, tA + x * (tB - tA))); } };
    const entra = (par, tA, tB, v1 = 1) => { for (let i = 1; i <= 12; i++) { const x = i / 12; par.linearRampToValueAtTime(v1 * Math.sin(x * Math.PI / 2), tt(par, tA + x * (tB - tA))); } };
    switch (p.est.id) {
      case 'clasica': case 'larga': {
        const h = Math.round(L / 2);
        desde(O.fader.gain, 0); entra(O.fader.gain, t0, T(h));
        desde(O.eqB.gain, -30); set(O.eqB.gain, -30, T(h) - .01); set(O.eqB.gain, 0, T(h));
        desde(M.eqB.gain, 0); set(M.eqB.gain, 0, T(h) - .01); set(M.eqB.gain, -30, T(h));
        if (p.est.id === 'larga') { desde(O.eqA.gain, -12); ramp(O.eqA.gain, 0, T(h)); desde(M.eqA.gain, 0); ramp(M.eqA.gain, -12, tf); }
        desde(M.fader.gain, 1); set(M.fader.gain, 1, T(h)); sale(M.fader.gain, T(h), tf);
        break;
      }
      case 'voz': {
        desde(P(O, 'gV'), 0); desde(O.fader.gain, 0); ramp(O.fader.gain, 1, T(Math.max(1, L / 8)));
        desde(P(M, 'gD'), 1); ramp(P(M, 'gD'), 0, T(L / 2)); desde(P(M, 'gB'), 1); set(P(M, 'gB'), 1, T(L / 2) - .01); set(P(M, 'gB'), 0, T(L / 2));
        desde(O.eqB.gain, -30); set(O.eqB.gain, -30, T(L / 2) - .01); set(O.eqB.gain, 0, T(L / 2));
        desde(P(M, 'gO'), 1); ramp(P(M, 'gO'), 0, T(L * .75));
        desde(M.fader.gain, 1); set(M.fader.gain, 1, T(L - 2)); sale(M.fader.gain, T(L - 2), tf);
        set(P(O, 'gV'), 0, T(L) - .01); ramp(P(O, 'gV'), O.stems.V, T(L) + b);
        break;
      }
      case 'corte': {
        // el maestro se queda sin batería mientras entra sólo la batería de la nueva; en el compás final, cambio en seco
        desde(P(M, 'gD'), 1); ramp(P(M, 'gD'), 0, T(1));
        desde(O.fader.gain, 0); ramp(O.fader.gain, .9, T(1));
        for (const k of ['gV', 'gB', 'gO']) { desde(P(O, k), 0); set(P(O, k), 0, tf - .01); set(P(O, k), O.stems[k[1]], tf); }
        desde(O.hp.frequency, 180); expo(O.hp.frequency, 10, tf);
        desde(M.fader.gain, 1); set(M.fader.gain, 1, tf - b / 2); sale(M.fader.gain, tf - b / 2, tf);
        set(O.fader.gain, 1, tf);
        break;
      }
      case 'filtro': {
        desde(M.hp.frequency, 10); expo(M.hp.frequency, 1800, tf);
        desde(M.fader.gain, 1); set(M.fader.gain, 1, T(L * .6)); sale(M.fader.gain, T(L * .6), tf);
        desde(O.lp.frequency, 260); expo(O.lp.frequency, 22000, tf);
        desde(O.fader.gain, 0); ramp(O.fader.gain, 1, T(L * .4));
        break;
      }
      case 'eco': {
        // el maestro lanza un eco en el último tiempo y se corta; la nueva entra de golpe
        const tb = 60 / (M.ana.ritmo.bpm * rateDe(M));
        M.eco.delayTime.setValueAtTime(Math.min(1.9, tb * .75), now);
        desde(M.envio.gain, 0); set(M.envio.gain, 0, t0 - tb); ramp(M.envio.gain, .9, t0 - .02); set(M.envio.gain, 0, t0 + .02);
        desde(M.fader.gain, 1); set(M.fader.gain, 1, t0 - .02); sale(M.fader.gain, t0 - .02, t0 + .2);
        desde(O.fader.gain, 1);
        break;
      }
      case 'loop': {
        // loop de un compás que se va acortando (1 → ½ → ¼) mientras sube la nueva
        p.loop = true;
        desde(O.fader.gain, 0); ramp(O.fader.gain, 1, T(L / 2));
        desde(O.eqB.gain, -30); set(O.eqB.gain, -30, T(L / 2) - .01); set(O.eqB.gain, 0, T(L / 2));
        desde(M.eqB.gain, 0); set(M.eqB.gain, -30, T(L / 2));
        desde(M.fader.gain, 1); set(M.fader.gain, 1, T(L * .75)); sale(M.fader.gain, T(L * .75), tf);
        break;
      }
      case 'fin': {
        // al terminar: la nueva sube suave mientras la vieja termina su final natural
        desde(O.fader.gain, 0); entra(O.fader.gain, t0, tf);
        desde(M.fader.gain, 1); sale(M.fader.gain, t0, tf + b);
        break;
      }
      case 'golpe': {
        // la vieja suena hasta el último tiempo, un silencio de un tiempo… y la nueva entra completa de golpe
        const tb = 60 / (M.ana.ritmo.bpm * rateDe(M));
        desde(M.fader.gain, 1); set(M.fader.gain, 1, t0 - tb); set(M.fader.gain, 0, t0 - tb + .004);
        desde(O.fader.gain, 1);
        luego(t0 + lat() - .06, () => sonido('impacto', O));
        break;
      }
      case 'chop': {
        // el crossfader salta entre las dos en octavos, cada vez más a la nueva
        const tb = 60 / (M.ana.ritmo.bpm * rateDe(M)), n = Math.round(L * 8);
        desde(O.fader.gain, 0); desde(M.fader.gain, 1); desde(O.eqB.gain, -30); set(O.eqB.gain, 0, tf);
        for (let k = 0; k < n; k++) { const t = t0 + k * tb / 2, a = k / n, haciaO = (k % 2 === 0) ? Math.random() < .35 + a * .6 : Math.random() < a; set(O.fader.gain, haciaO ? 1 : 0, t); set(M.fader.gain, haciaO ? (a > .7 ? 0 : .15) : 1, t); }
        set(O.fader.gain, 1, tf); set(M.fader.gain, 0, tf);
        break;
      }
      case 'coreo': {
        const co = p.est.coreo, bar = f => T(Math.round(f * L));
        desde(O.fader.gain, 1); desde(M.fader.gain, 1); set(M.fader.gain, 1, tf - b); sale(M.fader.gain, tf - b, tf);
        for (const k of ['V', 'D', 'B', 'O']) {
          const po = P(O, 'g' + k), pm = P(M, 'g' + k), [a, sal] = co[k];
          desde(po, 0); if (a > 0) set(po, 0, bar(a) - .01); if (k === 'V' || k === 'O') ramp(po, O.stems[k], bar(a) + (a < 1 ? b : .05)); else set(po, O.stems[k], bar(a));
          desde(pm, M.stems[k]); set(pm, M.stems[k], bar(sal) - (k === 'V' ? b : .01)); if (k === 'V') ramp(pm, 0, bar(sal)); else set(pm, 0, bar(sal));
        }
        break;
      }
      case 'stems': {
        const q = L / 4;
        for (const k of ['gV', 'gB', 'gO']) desde(P(O, k), 0);
        desde(O.fader.gain, 1);
        set(P(O, 'gB'), 0, T(q * 2) - .01); set(P(O, 'gB'), O.stems.B, T(q * 2));
        desde(P(M, 'gB'), 1); set(P(M, 'gB'), 1, T(q * 2) - .01); set(P(M, 'gB'), 0, T(q * 2));
        desde(P(M, 'gD'), 1); ramp(P(M, 'gD'), 0, T(q));
        ramp(P(O, 'gO'), O.stems.O, T(q * 3));
        desde(P(M, 'gO'), 1); ramp(P(M, 'gO'), 0, T(q * 3));
        desde(P(M, 'gV'), 1); set(P(M, 'gV'), 1, T(q * 3)); ramp(P(M, 'gV'), 0, tf);
        set(P(O, 'gV'), 0, T(q * 3)); ramp(P(O, 'gV'), O.stems.V, tf);
        desde(M.fader.gain, 1); set(M.fader.gain, 1, tf - b); sale(M.fader.gain, tf - b, tf);
        break;
      }
    }
    if (p.ens && p.ens.ext) {   /* extender: cada vez que la vieja llega al final de la frase, regresa al inicio de la frase */
      const r = M.ana.ritmo, P = p.ens.ext.P, F = t => Math.round(t * ctx.sampleRate);
      for (let off = P + 8 - p.empezarEn; off < p.L + 1; off += 8) M.nodo.port.postMessage({ cmd: 'seek', pos: Math.round((r.b0 + P * r.barra) * M.sr), at: F(T(off)) });
      p.extendida = true;
    }
    if (p.ens && p.ens.remate) aplicarRemate(p.ens.remate.id, p, M, O);
    ultimoEstilo = p.est.id; ultimoRemate = p.ens && p.ens.remate ? p.ens.remate.id : '';
    if (p.enTipo && p.enTipo !== 'tuyo') { ultimaEntrada = p.enTipo; recordarEntrada(O, p.enBar || 0); }
    // la nueva regresa poco a poco a su tempo original después de la mezcla
    if (Math.abs(p.rateO - 1) > .003) { const r = P(O, 'rate'); r.setValueAtTime(p.rateO, tf + b * 2); r.linearRampToValueAtTime(1, tf + b * 18); }
    aviso = `Mezclando con «${p.est.nom}» (${L} compases)${p.enTipo && p.enTipo !== 'inicio' && p.enTipo !== 'tuyo' ? ' · la nueva entra ' + ENTRADA_N[p.enTipo] + ' (compás ' + (p.enBar + 1) + ')' : ''}${p.ens && p.ens.ext ? ' · extendiendo la canción' : ''}${p.elegidoPor === 'mosca' ? ' · elegido por la mosca' : ''}`; avisoT = performance.now();
  }
  function aplicarRemate(id, p, M, O) {
    const b = p.barSeg, La = lat(), tf = p.t0 + p.L * b, tb = tbDe(M), now = ctx.currentTime;
    switch (id) {
      case 'riser': { const t1 = p.t0 + La - Math.min(4, p.L) * b; if (t1 > now + .05) { soplo(t1, p.t0 + La - t1, .22, 300, 9000, 3); tono('sawtooth', 110, t1, p.t0 + La - t1, .03, { f1: 880, filtro: ['lowpass', 2500, 2] }); } break; }
      case 'eco': { M.eco.delayTime.setValueAtTime(Math.min(1.9, tb * .75), now); const g = M.envio.gain; g.setValueAtTime(0, tf + La - tb); g.linearRampToValueAtTime(.75, tf + La - .02); g.linearRampToValueAtTime(0, tf + La + tb * 3); break; }
      case 'backspin': case 'freno': case 'roll': luego(tf + La - tb - .12, () => { if (suena(M)) fxGolpe(M, id); }); break;
      case 'gate': { const g = M.gate.gain; let t = tf + La - b; const paso = tb / 4; while (t < tf + La - .01) { g.setValueAtTime(1, t); g.setValueAtTime(.05, t + paso * .5); t += paso; } g.setValueAtTime(1, tf + La); break; }
      case 'impacto': case 'bocina': luego(tf + La - .07, () => sonido(id, O)); break;
    }
  }
  function terminarTransicion() {
    const p = plan; if (!p) return;
    const M = decks[p.de], O = decks[p.a];
    pausarDeck(M); resetDeck(M);
    if (M.pista) historial.push(M.pista.path);
    // la mosca recibe su premio: ¿quedó bien la mezcla?
    if (moscaOn() && O.olio) {
      const Mr = M.ana && M.ana.ritmo, Or = O.ana && O.ana.ritmo;
      const eM = Mr ? Mr.eBar[Math.max(0, Math.min(Mr.nBar - 1, p.empezarEn))] : .5, eO = Or ? Or.eBar[Math.min(Or.nBar - 1, p.L)] || .5 : .5;
      const v = Math.max(-1, Math.min(1, compatTono(M.ana.tono, O.ana.tono) * .8 + (p.sinSync ? -.4 : .3) - Math.abs(eM - eO) * .8 - .2));
      Mosca.premio(O.olio.path, v);
    }
    if (M.puntoMosca && p.est.id !== 'duo') Mosca.premioPunto(M.punto, .3);
    if (moscaOn() && p.est.id !== 'duo') { const toco = toques.some(t => t.t >= p.t0 && t.t <= p.tFin + .2); const v = toco ? -.4 : Math.max(-.5, Math.min(1, .5 + (p.ens ? (p.ens.dropFin ? .3 : 0) - p.ens.choque : 0))); Mosca.premioEstilo(p.est.id, v); if (p.enTipo && p.enTipo !== 'tuyo') Mosca.premioEstilo('entra:' + p.enTipo, v * .8); if (p.ens && p.ens.remate && p.ens.remate.id !== 'nada') Mosca.premioEstilo('r:' + p.ens.remate.id, v); if (p.ens && p.ens.ext) { Mosca.premioEstilo('extender', v); if (v > 0) { aviso = '🪰 ✨ ¡Premio! Extender la canción le salió bien'; avisoT = performance.now(); } } if (v > 0) { aviso = `🪰 ✨ ¡Premio! La mezcla «${p.est.nom}» le salió bien`; avisoT = performance.now(); } }
    O.escucha = null; master = p.a; plan = null; ultimoInicio = performance.now();
    if (O.pista) setting('djUltima', O.pista.path);
    M.pista = null; M.len = 0; M.ana = null; M.ovw = null;
    M.nodo.port.postMessage({ cmd: 'unload' });
    App.emit('change');
  }

  /* ---------------- el cerebro del DJ (cada 50 ms) ---------------- */
  let pidiendo = false;
  async function ciclo() {
    if (!activo || !decks.length) return;
    const M = decks[master], O = otro();
    // efectos del loop que se acorta
    if (plan && plan.loop && M.ana && M.ana.ritmo) {
      const r = M.ana.ritmo, k = (ctx.currentTime - plan.t0) / plan.barSeg;
      if (k >= 0 && k < plan.L) {
        const lg = k < plan.L / 2 ? 1 : k < plan.L * .75 ? .5 : .25, a0 = Math.round((r.b0 + plan.empezarEn * r.barra) * M.sr), b0 = a0 + Math.round(r.barra * lg * M.sr);
        if (plan.lg !== lg) { plan.lg = lg; M.nodo.port.postMessage({ cmd: 'loop', a: a0, b: b0 }); }
      }
    }
    if (plan && ctx.currentTime > plan.tFin + .15) terminarTransicion();
    if (duo) { cuidarDuo(); return; }
    if (plan && plan.bloqueo && !arrastre && suena(decks[plan.de]) && suena(decks[plan.a]) && ctx.currentTime > plan.t0 + .4 && !enFxRate(decks[plan.de])) bloquearFase(decks[plan.de], decks[plan.a], plan.bloqueo);
    nivelar(); calificar();
    if (mashup) cuidarMashup();
    if (!M.pista || !M.playing) { if (M.fin && auto && !plan) { if (M.puntoMosca) Mosca.premioPunto(M.punto, .25); await mezclarYa(); } return; }
    if (arrastre || M.loopB) return;   /* si está en loop, la canción no avanza: la mosca espera */
    // efectos de la mosca a media canción (también en modo manual)
    const c0 = compasDe(M);
    if (moscaOn() && !plan && c0 && M.ana && M.ana.ritmo) efectosMosca(M, c0);
    if (!auto) { if (O.escucha) pararEscucha(O); return; }
    // 1) tener lista la siguiente
    if (!O.pista && !O.cargando && !pidiendo && !plan) {
      pidiendo = true;
      try { const i = await elegirSiguiente(); if (i >= 0 && !O.pista) await cargar(O, i, { olio: siguienteOlio }); } finally { pidiendo = false; }
      return;
    }
    if (mashup) return;
    if (plan || !O.ana || !O.ana.ritmo || !M.ana || !M.ana.ritmo) { if (M.ana && M.ana.ritmo && O.ana && O.ana.error && !plan) { O.pista = null; } return; }
    // 2) ¿cuándo mezclar? al inicio de una frase cerca del punto elegido (inicio, mitad, casi al final, al terminar)
    const c = compasDe(M), r = M.ana.ritmo; if (!c) return;
    const obj = puntoDe(M), prox = c.bar + 1;
    if (M.punto === 'fin') {   // al terminar: 2 compases antes de que se acabe la música (sin contar el silencio del final), entra suave
      let ult = r.nBar - 1; while (ult > 0 && r.eBar[ult] < .08) ult--;
      const ini = Math.max(c.bar + 1, ult + 1 - 2);
      if (c.frac > .55 && prox === ini) planear(prox, EST_FIN);
      return;
    }
    cuidarEnsayo(M, O);
    cuidarEscucha(M, O, c);
    if (O.ensayo && c.frac > .55 && prox === O.ensayo.s) { if (planear(prox)) return; }
    if (O.ensayo && prox < O.ensayo.s) return;   /* ya sabe cuándo: espera su compás */
    const flex = !moscaOn() ? 0 : M.puntoMosca ? 4 : 8;
    const ventana0 = Math.max(4, obj - flex), ventana1 = Math.min(r.nBar - 4, obj + flex);
    if (c.frac > .55 && prox % 4 === 0) {
      let ir = false;
      if (prox >= ventana0 && prox <= ventana1 && (prox % 8 === 0 || flex === 4)) {
        if (!moscaOn()) ir = prox >= obj;
        else { const dd = Mosca.decision(); ir = (dd && dd.avanzar > .7) || prox >= ventana1 - 3; }
      }
      if (prox > ventana1 && prox % 8 === 0) ir = true;   // ya se pasó (p. ej. adelantaste la canción): en la próxima frase
      if (prox >= r.nBar - 3) ir = true;
      if (ir && planear(prox)) return;
    }
  }
  async function mezclarYa(estiloForzado) {
    const M = decks[master], O = otro();
    if (plan) return;
    if (!O.pista && !O.cargando) { const i = await elegirSiguiente(); if (i < 0) return; await cargar(O, i, { olio: siguienteOlio }); }
    await esperar(() => O.ana && (O.ana.ritmo || O.ana.error), 15000);
    if (!O.ana || !O.ana.ritmo) return;
    if (!M.playing || !M.ana || !M.ana.ritmo) {   // nada sonando: entra directo
      if (M.pista) { pausarDeck(M); resetDeck(M); historial.push(M.pista.path); M.pista = null; M.len = 0; }
      master = O.i; resetDeck(O); tocarDeck(O, null, primerTiempo(O)); return;
    }
    const c = compasDe(M); if (!c) return;
    const dd = moscaOn() && Mosca.decision(), est = estiloForzado || (dd ? ESTILOS[Math.floor(dd.rumbo * 8) % 8] : ESTILOS[4]);
    const L = Math.min(est.largo, 8);
    if (enFxRate(M)) { setTimeout(() => mezclarYa(estiloForzado), 400); return; }
    const ent = elegirEntradaYa(M, O, c, L), extra = { en: ent.en, enTipo: ent.tipo };
    if (!planear(c.bar + (c.frac > .7 ? 2 : 1), Object.assign({}, est, { largo: est.id === 'eco' ? 1 : L }, extra))) planear(c.bar + 2, Object.assign({}, est, { largo: 4 }, extra));
  }
  /* «MEZCLAR YA»: la mosca escoge por dónde entra la nueva entre las partes que le laten
     (cada vez puede ser otra), según qué tan interesante es, lo que le ha gustado, si
     encaja con la energía de lo que suena y si no la usó hace poco */
  function elegirEntradaYa(M, O, c, L) {
    const Or = O.ana.ritmo; if (!moscaOn() || !Or) return { en: Or ? Or.entrada : 0, tipo: 'inicio' };
    const Mr = M.ana.ritmo, eM = Mr.eBar[Math.max(0, Math.min(Mr.nBar - 1, c.bar))] || .5;
    const ops = puntosEntrada(O).filter(q => q.en + L < Or.nBar - 8);
    if (!ops.length) return { en: 0, tipo: 'inicio' };
    const temp = [.45, .35, .28][ganas()];
    const pesos = ops.map(q => {
      const eO = Or.eBar[Math.min(Or.nBar - 1, q.en + L)] || .5;
      const v = q.interes * 1.3 + q.gusto * .6 + (1 - Math.abs(eM - eO)) * .35 - (q.usada ? 1.2 : 0) - (q.tipo === ultimaEntrada ? .45 : 0) - q.en / Or.nBar * .5;
      return Math.exp(v / temp);
    });
    let r = Math.random() * pesos.reduce((a, b) => a + b, 0), k = 0;
    while (k < pesos.length - 1 && (r -= pesos[k]) > 0) k++;
    return ops[k];
  }


  /* ---------------- dúo: tú y la mosca mezclan juntos ----------------
     Si pones a sonar el otro plato (desde cualquier parte de la canción)
     mientras uno ya suena, no se corta nada: la mosca la cuadra de tempo y
     compás, la mete en el siguiente compás con una entrada a su estilo y le
     mantiene la fase. Tú mueves lo que quieras; lo que toques manda sobre
     lo que ella programó. «MEZCLAR YA» le deja a ella terminar la mezcla. */
  let duo = null;
  const suena = d => !!(d && d.playing && d.len);
  function nivelDe(d) { const x = d.i === 0 ? Math.cos((xfVal + 1) / 4 * Math.PI) : Math.sin((xfVal + 1) / 4 * Math.PI); return Math.min(1, x * 1.414) * d.fader.gain.value; }
  function uiPon(k, v) { if (el) el.querySelectorAll(`[data-djr="${k}"]`).forEach(r => r.value = v); }
  function fijar(par) { const t = ctx.currentTime, v = par.value; par.cancelScheduledValues(t); par.setValueAtTime(v, t); return t; }
  async function entrarDuo(O, desdeSeg) {
    const M = decks[1 - O.i];
    await esperar(() => !enFxRate(M), 4000);
    await esperar(() => O.ana && (O.ana.ritmo || O.ana.error), 15000);
    if (!O.len) return;
    if (!O.ana || !O.ana.ritmo) { tocarDeck(O); return; }
    if (!suena(M) || !M.ana || !M.ana.ritmo) { master = O.i; O.cueU = null; tocarDeck(O, null, Math.round(desdeSeg * O.sr)); return; }
    if (plan) { toast('Espera a que termine la mezcla'); return; }
    master = M.i;
    const Mr = M.ana.ritmo, Or = O.ana.ritmo;
    fijar(M.P.get('rate'));
    const rel = relacionTempo(Mr.bpm * rateDe(M), Or.bpm), sinSync = Math.abs(rel - 1) > .1, rateO = sinSync ? 1 : rateDe(M) * rel / rateDe(M);
    const c = compasDe(M), prox = c.bar + (c.frac > .75 ? 2 : 1);
    const t0 = cuandoLlega(M, Mr.b0 + prox * Mr.barra), barSeg = Mr.barra / rateDe(M);
    const posO = Math.max(0, Math.min(O.len - 1, Math.round(desdeSeg * O.sr)));
    resetDeck(O); O.cueU = null; O.offGrid = 0; O.faseU = sinSync ? null : faseDe(O, posO);
    if (!sinSync) setTimeout(() => { if (O.faseU != null && O.playing) respetarFase(O); }, Math.max(0, (t0 - ctx.currentTime + .35) * 1000));   /* toma el desfase tal como suena de verdad */
    O.P.get('rate').setValueAtTime(rateO, ctx.currentTime);
    O.nodo.port.postMessage({ cmd: 'play', at: Math.round(t0 * ctx.sampleRate), pos: posO });
    O.pos = posO; O.fin = false; O.playing = true; O.frame = t0 * ctx.sampleRate;
    const dd = moscaOn() && Mosca.decision(), est = sinSync ? ESTILOS[4] : dd ? ESTILOS[Math.floor(dd.rumbo * 8) % 8] : ESTILOS[0];
    configurarEntrada(O, est, t0, barSeg, sinSync);
    duo = { o: O.i, m: M.i, rel: rel / rateDe(M), sinSync, est, t0, barSeg, bloqueo: !sinSync, mudoM: 0, mudoO: 0, tocado: new Set() };
    aviso = `${moscaOn() ? '🪰 ' : ''}«${O.pista.title}» entra cuadrada en el compás ${prox + 1} · ${entradaNom(est)}`; avisoT = performance.now();
    syncBotones(); App.emit('change');
  }
  const entradaNom = est => ({ voz: 'entra sin voz, debajo de la que suena', corte: 'entra sólo la batería', stems: 'entra sólo la batería', filtro: 'entra filtrada y se va abriendo', eco: 'entra rápido', loop: 'entra rápido', larga: 'entra muy suave' })[est.id] || 'entra sin graves para no chocar';
  function configurarEntrada(O, est, t0, b, sinSync) {
    const now = ctx.currentTime, T = k => t0 + k * b;
    const stems = { V: 1, D: 1, B: 1, O: 1 };
    let vol = sinSync ? .7 : .9, graves = -30, intro = 4, filt = 0;
    switch (est.id) {
      case 'voz': stems.V = 0; break;
      case 'corte': case 'stems': stems.V = 0; stems.B = 0; stems.O = 0; graves = 0; break;
      case 'filtro': O.lp.frequency.setValueAtTime(260, now); O.lp.frequency.setValueAtTime(260, t0); O.lp.frequency.exponentialRampToValueAtTime(22000, T(8)); intro = 8; break;
      case 'eco': case 'loop': intro = 2; break;
      case 'larga': intro = 16; vol = .8; break;
    }
    O.fader.gain.setValueAtTime(0, now); O.fader.gain.setValueAtTime(0, t0 + lat()); O.fader.gain.linearRampToValueAtTime(vol, T(intro) + lat());
    O.eqB.gain.setValueAtTime(graves, now);
    for (const k of ['V', 'D', 'B', 'O']) { O.stems[k] = stems[k]; O.P.get('g' + k).setValueAtTime(stems[k], now); }
    uiPon(`vol:${O.i}`, Math.round(vol * 100)); uiPon(`b:${O.i}`, graves < 0 ? -100 : 0); uiPon(`filt:${O.i}`, filt); uiPon(`m:${O.i}`, 0); uiPon(`a:${O.i}`, 0);
  }
  function cuidarDuo() {
    const M = decks[duo.m], O = decks[duo.o], now = ctx.currentTime;
    if (now < duo.t0 + .2) return;
    const sM = suena(M), sO = suena(O);
    if (!sM && !sO) { duo = null; return; }
    if (!sO) { duo = null; master = M.i; return; }
    if (!sM) { duo = null; master = O.i; return; }
    if (now > duo.t0 + duo.barSeg * 2) {
      const nM = nivelDe(M), nO = nivelDe(O);
      duo.mudoM = nM < .03 ? duo.mudoM + .04 : 0;
      duo.mudoO = nO < .03 && now > duo.t0 + duo.barSeg * 16 ? duo.mudoO + .04 : 0;
      if (duo.mudoM > 3) {   // ya sólo se oye la nueva: la vieja se retira sola
        const p = M.pista; pausarDeck(M); resetDeck(M); if (p) historial.push(p.path);
        M.pista = null; M.len = 0; M.ana = null; M.ovw = null; M.nodo.port.postMessage({ cmd: 'unload' });
        acabarEntrada(O, duo.tocado, duo.barSeg);
        master = O.i; duo = null; aviso = `«${O.pista.title}» quedó al aire`; avisoT = performance.now(); App.emit('change'); return;
      }
      if (duo.mudoO > 8) { pausarDeck(O); resetDeck(O); duo = null; return; }
    }
    if (duo.bloqueo && !arrastre) bloquearFase(M, O, duo.rel);
  }
  /* compara los golpes graves reales (la onda de 3 colores, 100 por segundo) de las dos canciones a
     partir de dos instantes que deberían sonar juntos. Devuelve cuánto llega tarde la nueva (s). */
  function desfaseContenido(M, O, sM, sO, rM, rO, ventana = 6) {
    const oM = M.ana && M.ana.onda, oO = O.ana && O.ana.onda; if (!oM || !oO) return null;
    const N = Math.round(ventana * 100), LAG = 7;
    const env = (o, s0, r) => { const a = new Float32Array(N + 1); for (let i = 0; i <= N; i++) { const k = (s0 + i / 100 * r) * o.fps, j = Math.floor(k), f = k - j; a[i] = j >= 0 && j + 1 < o.lo.length ? o.lo[j] * (1 - f) + o.lo[j + 1] * f : 0; } const d = new Float32Array(N); for (let i = 0; i < N; i++) d[i] = Math.max(0, a[i + 1] - a[i]); return d; };
    const eM = env(oM, sM, rM), eO = env(oO, sO, rO);
    const c = []; let best = -1, bl = 0, sum = 0;
    for (let l = -LAG; l <= LAG; l++) { let s = 0; for (let i = LAG; i < N - LAG; i++) s += eM[i] * eO[i + l]; c.push(s); sum += s; if (s > best) { best = s; bl = l; } }
    if (best <= 0) return null;
    const i = bl + LAG, y0 = c[i - 1] ?? best, y2 = c[i + 1] ?? best, den = y0 - 2 * best + y2, fino = den < 0 ? .5 * (y0 - y2) / den : 0;
    return { seg: (bl + fino) / 100, calidad: best / (sum / c.length + 1e-9) };
  }
  /* mantiene los tiempos juntos: empujoncitos de velocidad (o un salto si se fue lejos) */
  function bloquearFase(M, O, rel) {
    const cM = compasDe(M), cO = compasDe(O); if (!cM || !cO) return;
    const base = rateDe(M) * rel, tb = M.ana.ritmo.per / rateDe(M);
    /* cada segundo y algo, la mosca compara los bombos reales de las dos: si la rejilla miente, manda el oído */
    if (O.faseU == null && (!O.ultCont || ctx.currentTime - O.ultCont > 1.2)) {
      O.ultCont = ctx.currentTime;
      const cl = desfaseContenido(M, O, seg(M), seg(O), rateDe(M), rateDe(O));
      if (cl && cl.calidad > 2 && Math.abs(cl.seg) > .005) O.offGrid = Math.max(-tb * .3, Math.min(tb * .3, (O.offGrid || 0) + cl.seg * .5));
      O.calidadOido = cl ? cl.calidad : 0;
    }
    const err = ((((cO.fase - cM.fase - (O.faseU || 0)) % 1) + 1.5) % 1 - .5) * tb - (O.faseU == null ? (O.offGrid || 0) : 0);   // segundos; + = la nueva va adelantada
    const r = O.P.get('rate');
    if (Math.abs(err) > .05) { buscarDeck(O, Math.round(posProg(O) - err * O.sr * rateDe(O))); r.setValueAtTime(base, ctx.currentTime); }
    else r.setValueAtTime(base * (1 - Math.max(-.02, Math.min(.02, err * .9))), ctx.currentTime);
    const pt = el && el.querySelector(`[data-djr="pitch:${O.i}"]`); if (pt && document.activeElement !== pt) pt.value = Math.round((base - 1) * 1000);
  }
  /* cuando la nueva se queda sola: la mosca deja a punto lo que tú no tocaste (graves, volumen, stems, filtro) */
  function acabarEntrada(O, tocado, b) {
    const t = ctx.currentTime, suave = (par, v, dur) => { fijar(par); par.linearRampToValueAtTime(v, t + dur); };
    if (!tocado.has('b')) { suave(O.eqB.gain, 0, b); uiPon(`b:${O.i}`, 0); }
    if (!tocado.has('vol')) { suave(O.fader.gain, 1, b); uiPon(`vol:${O.i}`, 100); }
    if (!tocado.has('filt')) { fijar(O.lp.frequency); O.lp.frequency.exponentialRampToValueAtTime(22000, t + b); fijar(O.hp.frequency); O.hp.frequency.exponentialRampToValueAtTime(10, t + b); uiPon(`filt:${O.i}`, 0); }
    if (!tocado.has('stems')) for (const k of ['V', 'D', 'B', 'O']) { O.stems[k] = 1; suave(O.P.get('g' + k), 1, b * 2); }
    syncBotones();
  }
  /* «MEZCLAR YA» en dúo: la mosca termina la mezcla en 8 compases */
  function terminarDuo() {
    if (enFxRate(decks[duo.m])) { setTimeout(() => duo && terminarDuo(), 300); return; }
    const M = decks[duo.m], O = decks[duo.o], Mr = M.ana.ritmo, c = compasDe(M); if (!c) return;
    const prox = c.bar + (c.frac > .7 ? 2 : 1), t0 = cuandoLlega(M, Mr.b0 + prox * Mr.barra) + lat(), b = duo.barSeg, L = 8, T = k => t0 + k * b;
    const hold = par => { fijar(par); par.setValueAtTime(par.value, t0); return par; };
    hold(O.fader.gain).linearRampToValueAtTime(1, T(4));
    const gb = hold(O.eqB.gain); gb.setValueAtTime(O.eqB.gain.value, T(4) - .01); gb.setValueAtTime(0, T(4));
    const mb = hold(M.eqB.gain); mb.setValueAtTime(M.eqB.gain.value, T(4) - .01); mb.setValueAtTime(-30, T(4));
    hold(O.lp.frequency).exponentialRampToValueAtTime(22000, T(4)); hold(O.hp.frequency).exponentialRampToValueAtTime(10, T(4));
    for (const k of ['V', 'D', 'B', 'O']) { hold(O.P.get('g' + k)).linearRampToValueAtTime(1, T(6)); O.stems[k] = 1; }
    const mf = hold(M.fader.gain); mf.setValueAtTime(M.fader.gain.value, T(4)); mf.linearRampToValueAtTime(0, T(L));
    if (Math.abs(xfVal) > .05) { xfVal = 0; aplicarCrossfader(.6); uiPon('xf', 0); }
    uiPon(`vol:${O.i}`, 100); uiPon(`b:${O.i}`, 0); uiPon(`filt:${O.i}`, 0);
    plan = { est: { id: 'duo', nom: 'La mosca termina la mezcla' }, L, t0, barSeg: b, tFin: T(L), de: M.i, a: O.i, empezarEn: prox, rateO: rateDe(O), sinSync: duo.sinSync, elegidoPor: moscaOn() ? 'mosca' : 'reglas', bloqueo: duo.bloqueo ? duo.rel : 0 };
    duo = null; syncBotones();
  }


  /* ============================ EFECTOS ============================ */
  const FX_T = { eco: 'ECO', reverb: 'REVERB', flanger: 'FLANGER', phaser: 'PHASER', lofi: 'LO-FI', gate: 'GATE' };   // se prenden y se apagan
  const FX_G = { roll: 'ROLL', freno: 'FRENO', backspin: 'BACKSPIN' };                                                 // de un golpe, al tiempo
  const SFX_N = { bocina: 'BOCINA', sirena: 'SIRENA', laser: 'LÁSER', impacto: 'IMPACTO', riser: 'RISER', rebobinar: 'REBOBINAR' };
  const deckFx = () => destino === 'auto' ? decks[master] : decks[+destino];
  const luego = (t, fn) => setTimeout(fn, Math.max(0, (t - ctx.currentTime) * 1000));
  const tbDe = d => d.ana && d.ana.ritmo ? d.ana.ritmo.per / Math.max(.25, Math.abs(rateDe(d))) : 60 / 124;
  /* el próximo tiempo (beat) de un plato, en segundos del contexto, ya como se oye */
  function proxTiempo(d, enBeats = 1) {
    const r = d.ana && d.ana.ritmo, c = compasDe(d);
    if (!r || !c || !d.playing) return { t: ctx.currentTime + .03, s: seg(d) };
    let k = c.beat + enBeats; const s = r.primer + k * r.per; let t = cuandoLlega(d, s) + lat();
    if (t < ctx.currentTime + .02) { k++; return { t: cuandoLlega(d, r.primer + k * r.per) + lat(), s: r.primer + k * r.per }; }
    return { t, s };
  }
  function proxCompas(d, minBeats = 2) {
    const r = d.ana && d.ana.ritmo, c = compasDe(d); if (!r || !c) return null;
    let b = c.bar + 1; if ((1 - c.frac) * 4 < minBeats) b++;
    const s = r.b0 + b * r.barra; return { t: cuandoLlega(d, s) + lat(), s, bar: b };
  }
  /* parámetros de los efectos (se ajustan en el panel ⚙ y se guardan) */
  const FXP_DEF = { eco: { tiempo: .75, fb: .5, mezcla: .5, tono: 1400 }, reverb: { tam: 2.6, mezcla: .9 }, flanger: { vel: 16, prof: 3.2, mezcla: .85 }, phaser: { vel: 8, prof: 700, res: .7, mezcla: 1 }, lofi: { bits: 6, tono: 3000, mezcla: 1 }, gate: { div: 4, prof: .95 }, filtro: { q: .9 } };
  const FXP = JSON.parse(JSON.stringify(FXP_DEF)); let fxpCargado = false;
  function cargarFxp() { if (fxpCargado) return; fxpCargado = true; const g = setting('djFx'); if (g) for (const k in g) if (FXP[k]) Object.assign(FXP[k], g[k]); }
  let tamActual = 2.6;
  function tamReverb(seg) { if (!rev || Math.abs(seg - tamActual) < .05) return; tamActual = seg; rev.buffer = impulso(seg); }
  function curvaLofi(d, bits) { if (d.lofiBits === bits) return; d.lofiBits = bits; const n = 4096, c = new Float32Array(n), lv = Math.pow(2, bits - 1); for (let k = 0; k < n; k++) { const x = k / (n - 1) * 2 - 1; c[k] = Math.round(x * lv) / lv; } d.ws.curve = c; }
  function fxParam(clave, v) {
    const [fx, p] = clave.split('.'); if (!FXP[fx]) return; FXP[fx][p] = v; setting('djFx', FXP);
    if (fx === 'filtro') { decks.forEach(d => { d.hp.Q.setTargetAtTime(v, ctx.currentTime, .02); d.lp.Q.setTargetAtTime(v, ctx.currentTime, .02); }); return; }
    decks.forEach(d => { if (d.fx && d.fx[fx]) fxPon(d, fx, true); });
  }
  const PANEL = [
    ['eco', 'ECO', [['tiempo', 'Tiempo', { opc: [.25, .5, .75, 1, 1.5, 2] }, v => v + ' t'], ['fb', 'Repeticiones', { r: [0, .92, .01] }, v => Math.round(v * 100) + '%'], ['tono', 'Tono', { r: [300, 6000, 50] }, v => v + ' Hz'], ['mezcla', 'Mezcla', { r: [0, 1, .01] }, v => Math.round(v * 100) + '%']]],
    ['reverb', 'REVERB', [['tam', 'Sala', { opc: [1.2, 2.6, 4.5, 7] }, v => ({ 1.2: 'chica', 2.6: 'mediana', 4.5: 'grande', 7: 'catedral' })[v]], ['mezcla', 'Mezcla', { r: [0, 1.5, .01] }, v => Math.round(v * 100) + '%']]],
    ['flanger', 'FLANGER', [['vel', 'Vuelta', { opc: [2, 4, 8, 16, 32] }, v => v + ' t'], ['prof', 'Profundidad', { r: [.5, 7, .1] }, v => v.toFixed(1) + ' ms'], ['mezcla', 'Mezcla', { r: [0, 1, .01] }, v => Math.round(v * 100) + '%']]],
    ['phaser', 'PHASER', [['vel', 'Vuelta', { opc: [1, 2, 4, 8, 16] }, v => v + ' t'], ['prof', 'Barrido', { r: [100, 1800, 10] }, v => v + ' Hz'], ['res', 'Resonancia', { r: [.3, 8, .1] }, v => v.toFixed(1)], ['mezcla', 'Mezcla', { r: [0, 1.5, .01] }, v => Math.round(v * 100) + '%']]],
    ['lofi', 'LO-FI', [['bits', 'Bits', { r: [2, 8, 1] }, v => v + ' bits'], ['tono', 'Tono', { r: [500, 8000, 50] }, v => v + ' Hz'], ['mezcla', 'Mezcla', { r: [0, 1, .01] }, v => Math.round(v * 100) + '%']]],
    ['gate', 'GATE', [['div', 'Corte', { opc: [1, 2, 4, 8] }, v => '1/' + v * 4], ['prof', 'Profundidad', { r: [0, 1, .01] }, v => Math.round(v * 100) + '%']]],
    ['filtro', 'FILTRO', [['q', 'Resonancia', { r: [.5, 12, .1] }, v => v.toFixed(1)]]]
  ];
  /* selector de escena 3D dentro del tema DJ (antes sólo se elegía en Ajustes → Visualizadores) */
  function armarEscenas(raiz) {
    const sel = raiz.querySelector('.dj-escena'), global = document.getElementById('scene'); if (!sel) return;
    const fav = ['buck', 'buckplaya'];
    const ops = global ? [...global.options].map(o => [o.value, o.textContent]) : [['ninguna', 'Sin escena'], ['buck', 'Buck la mosca (DJ Club)'], ['buckplaya', 'Buck la mosca (Playa)']];
    ops.sort((a, b) => (fav.includes(b[0]) - fav.includes(a[0])));   // Buck primero
    sel.innerHTML = ops.map(([v, t]) => `<option value="${v}">${v === 'ninguna' ? '🎵 Sin escena (2D)' : fav.includes(v) ? '🪰 ' + t : t}</option>`).join('');
    sel.value = setting('scene') || 'ninguna';
    sel.onchange = () => { setting('scene', sel.value); if (global) { global.value = sel.value; global.dispatchEvent(new Event('change')); } toast('Escena: ' + sel.options[sel.selectedIndex].textContent); };
  }
  function armarPanel(raiz) {
    cargarFxp();
    const box = raiz.querySelector('.dj-fxpanel'); if (!box) return;
    box.innerHTML = PANEL.map(([fx, nom, ps]) => `<div class="dj-fxcol"><b>${nom}</b>${ps.map(([k, lab, def]) => { const v = FXP[fx][k]; const [mn, mx, st, val] = def.opc ? [0, def.opc.length - 1, 1, Math.max(0, def.opc.indexOf(v))] : [def.r[0], def.r[1], def.r[2], v]; return `<label><small>${lab}</small><input type="range" class="rng" min="${mn}" max="${mx}" step="${st}" value="${val}" data-djx="${fx}.${k}"><i data-djxv="${fx}.${k}"></i></label>`; }).join('')}</div>`).join('') + '<button class="dj-fxreset" data-dj="fxreset">Valores de fábrica</button>';
    const fmt = () => PANEL.forEach(([fx, , ps]) => ps.forEach(([k, , , f]) => { const e = box.querySelector(`[data-djxv="${fx}.${k}"]`); if (e) e.textContent = f(FXP[fx][k]); }));
    box.querySelectorAll('[data-djx]').forEach(r => r.addEventListener('input', () => { const [fx, k] = r.dataset.djx.split('.'), def = PANEL.find(x => x[0] === fx)[2].find(x => x[0] === k)[2]; fxParam(r.dataset.djx, def.opc ? def.opc[+r.value] : +r.value); fmt(); }));
    const rb = box.querySelector('[data-dj=fxreset]'); if (rb) rb.onclick = () => { for (const k in FXP_DEF) Object.assign(FXP[k], FXP_DEF[k]); setting('djFx', FXP); decks.forEach(d => { for (const k in d.fx) if (d.fx[k]) fxPon(d, k, true); d.hp.Q.value = d.lp.Q.value = FXP.filtro.q; }); armarPanel(raiz); };
    fmt();
  }
  function fxPon(d, id, on) {
    if (!d) return;
    const t = ctx.currentTime, tc = .05, tb = tbDe(d); d.fx[id] = on;
    switch (id) {
      case 'eco': { const q = FXP.eco; d.eco.delayTime.setTargetAtTime(Math.min(1.9, tb * q.tiempo), t, .02); d.ecoFb.gain.setTargetAtTime(q.fb, t, .02); d.ecoF.frequency.setTargetAtTime(q.tono, t, .02); fijar(d.envio.gain); d.envio.gain.setTargetAtTime(on ? q.mezcla : 0, t, tc); break; }
      case 'reverb': { const q = FXP.reverb; tamReverb(q.tam); fijar(d.revEnv.gain); d.revEnv.gain.setTargetAtTime(on ? q.mezcla : 0, t, tc); break; }
      case 'flanger': { const q = FXP.flanger; d.lfo1.frequency.setValueAtTime(1 / (tb * q.vel), t); d.lfo1G.gain.setTargetAtTime(q.prof / 1000, t, .02); d.flW.gain.setTargetAtTime(on ? q.mezcla : 0, t, tc); break; }
      case 'phaser': { const q = FXP.phaser; d.lfo2.frequency.setValueAtTime(1 / (tb * q.vel), t); d.lfo2G.gain.setTargetAtTime(q.prof, t, .02); d.aps.forEach(a => a.Q.setTargetAtTime(q.res, t, .02)); d.phW.gain.setTargetAtTime(on ? q.mezcla : 0, t, tc); d.seco.gain.setTargetAtTime(d.fx.lofi ? 1 - FXP.lofi.mezcla : 1, t, tc); break; }
      case 'lofi': { const q = FXP.lofi; curvaLofi(d, q.bits); d.lfLp.frequency.setTargetAtTime(q.tono, t, .02); d.lfW.gain.setTargetAtTime(on ? 1 : 0, t, tc); d.seco.gain.setTargetAtTime(on ? 1 - q.mezcla : 1, t, tc); break; }
      case 'gate': {
        if (d.gateOsc) { try { d.gateOsc.stop(); } catch (e) {} d.gateOsc.disconnect(); d.gateOsc = null; }
        d.gate.gain.cancelScheduledValues(t);
        if (!on) { d.gate.gain.setValueAtTime(1, t); break; }
        const { t: t0 } = proxTiempo(d), o = ctx.createOscillator(), sh = ctx.createWaveShaper();
        o.type = 'square'; o.frequency.value = FXP.gate.div / tb; sh.curve = new Float32Array([1 - FXP.gate.prof, 1]);   // corta al tiempo (dieciseisavos, octavos…)
        o.connect(sh); sh.connect(d.gate.gain); d.gate.gain.setValueAtTime(1, t); d.gate.gain.setValueAtTime(0, t0); o.start(t0); d.gateOsc = o;
        break;
      }
    }
    syncBotones();
  }
  /* LOOP: repite ½, 1, 2, 4 u 8 tiempos desde el siguiente tiempo (al compás). Otra vez el mismo o SALIR para soltarlo */
  function loopPon(d, beats) {
    if (!d || !d.len) return;
    if (!beats || d.loopB === beats) { d.nodo.port.postMessage({ cmd: 'loop', a: null }); d.loopB = 0; d.loopA = null; syncBotones(); return; }
    const r = d.ana && d.ana.ritmo; if (!r || !d.playing) { toast('El plato tiene que estar sonando para hacer loop'); return; }
    if (d.loopB && d.loopA != null) {   /* cambiar el tamaño sin soltarlo: se queda el mismo inicio */
      d.loopB = beats; d.nodo.port.postMessage({ cmd: 'loop', a: d.loopA, b: d.loopA + Math.round(beats * r.per * d.sr) }); syncBotones(); return;
    }
    const { t, s: sIni } = proxTiempo(d), a = Math.round(sIni * d.sr);
    d.loopA = a; d.loopB = beats;
    d.nodo.port.postMessage({ cmd: 'loop', a, b: a + Math.round(beats * r.per * d.sr), at: Math.round((t - lat()) * ctx.sampleRate) });
    syncBotones();
  }
  /* golpes: roll, freno y backspin. Al terminar, el plato regresa justo donde iría (no se pierde el compás) */
  function fxGolpe(d, id) {
    if (!d || !d.playing || !d.ana || !d.ana.ritmo) return false;
    const r = d.ana.ritmo, rate = rateDe(d), sr = d.sr, F = t => Math.round(t * ctx.sampleRate), now = ctx.currentTime;
    const ini = proxTiempo(d), fin = proxCompas(d, id === 'roll' ? 1 : 2); if (!fin) return false;
    const tIni = ini.t - lat(), tFin = fin.t - lat();   /* tiempos del plato */
    if (id !== 'roll') { d.fxRateBase = rate; d.fxRateHasta = tFin + .08; }
    const rp = d.P.get('rate');
    if (id === 'roll') {
      const a = Math.round(ini.s * sr), b = a + Math.round(r.per / 4 * sr);
      d.nodo.port.postMessage({ cmd: 'loop', a, b, at: F(tIni) });
      d.nodo.port.postMessage({ cmd: 'loop', a: null, at: F(tFin) });
      d.nodo.port.postMessage({ cmd: 'seek', pos: Math.round(fin.s * sr), at: F(tFin) });
    } else {
      fijar(rp); rp.setValueAtTime(rate, tIni);
      if (id === 'freno') rp.linearRampToValueAtTime(0, tIni + Math.min(tFin - tIni - .01, tbDe(d) * 1.5));
      else if (id === 'caida') rp.linearRampToValueAtTime(rate * .68, tFin - .01);
      else if (id === 'scratch') { const tb = tbDe(d); let t = tIni; const pat = [1.8, -1.6, 1.8, -1.6, 2.2, -2.4, 1.2, 0]; for (const v of pat) { rp.linearRampToValueAtTime(v * rate, t + tb / 8); rp.setValueAtTime(v * rate, t + tb / 4 - .01); t += tb / 4; if (t > tFin - .05) break; } }
      else { rp.linearRampToValueAtTime(-3.2, tIni + .03); rp.linearRampToValueAtTime(-.6, tIni + Math.min(tFin - tIni - .02, tbDe(d) * 1.2)); rp.setValueAtTime(0, tIni + Math.min(tFin - tIni - .01, tbDe(d) * 1.25)); }
      rp.setValueAtTime(rate, tFin);
      d.nodo.port.postMessage({ cmd: 'seek', pos: Math.round(fin.s * sr), at: F(tFin) });
    }
    return true;
  }
  /* ---------- sonidos de DJ (sintetizados, al tiempo de la música) ---------- */
  function tono(tipo, f0, t, dur, vol, { f1 = null, filtro = null, destino = sfx, ataque = .008 } = {}) {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = tipo; o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + ataque); g.gain.setValueAtTime(vol, t + dur * .7); g.gain.exponentialRampToValueAtTime(.0005, t + dur);
    let n = o; if (filtro) { const b = ctx.createBiquadFilter(); b.type = filtro[0]; b.frequency.value = filtro[1]; b.Q.value = filtro[2] || .7; o.connect(b); n = b; }
    n.connect(g); g.connect(destino); o.start(t); o.stop(t + dur + .05);
    return o;
  }
  function soplo(t, dur, vol, f0, f1, q = 1.2) {
    const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = ruido; s.loop = true; b.type = 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + dur * .92); g.gain.linearRampToValueAtTime(0, t + dur);
    s.connect(b); b.connect(g); g.connect(sfx); s.start(t); s.stop(t + dur + .05);
  }
  function sonido(id, d0) {
    if (!ctx) return;
    const d = d0 || decks[master], tb = tbDe(d), { t } = d && d.playing ? proxTiempo(d) : { t: ctx.currentTime + .02 };
    switch (id) {
      case 'bocina': {   // «tu-tu-tuuuu»
        [[0, .16], [.5, .16], [1, .9]].forEach(([k, dur]) => [466, 587, 698, 233].forEach((f, j) => tono('sawtooth', f * (1 + (j - 1.5) * .004), t + k * tb, Math.max(dur, tb * dur * 2), j === 3 ? .07 : .09, { f1: f * .97, filtro: ['lowpass', 2600, 1.2] })));
        break;
      }
      case 'sirena': { const o = tono('square', 620, t, tb * 4, .07, { filtro: ['bandpass', 1300, 1.5] }); const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 1 / (tb / 2); lg.gain.value = 260; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + tb * 4); o.frequency.linearRampToValueAtTime(900, t + tb * 4); break; }
      case 'laser': for (let k = 0; k < 3; k++) tono('sawtooth', 3200, t + k * tb / 2, .22, .08, { f1: 140, filtro: ['lowpass', 5000, 3] }); break;
      case 'impacto': tono('sine', 140, t, 1.1, .5, { f1: 32, ataque: .003 }); soplo(t, .35, .25, 4000, 200, .6); tono('triangle', 70, t, .5, .2, { f1: 40 }); break;
      case 'riser': { const fc = d && proxCompas(d, 1), r = d && d.ana && d.ana.ritmo; let dur = tb * 8; if (fc && r) { const c = compasDe(d); let b = c.bar + 1; while (b % 4) b++; const tf = cuandoLlega(d, r.b0 + b * r.barra) + lat(); dur = Math.max(tb * 2, tf - t); } soplo(t, dur, .22, 300, 9000, 3); tono('sawtooth', 110, t, dur, .03, { f1: 880, filtro: ['lowpass', 2500, 2] }); break; }
      case 'rebobinar': soplo(t, .45, .3, 6000, 300, 2); tono('sawtooth', 900, t, .45, .06, { f1: 60, filtro: ['lowpass', 3000] }); break;
    }
  }
  /* ---------- en qué parte mezclar ---------- */
  const PUNTO_N = { inicio: 'al inicio', mitad: 'a la mitad', final: 'casi al final', fin: 'al terminar', mosca: 'cuando la mosca quiera' };
  function puntoDe(M) {
    const r = M.ana && M.ana.ritmo; if (!r) return null;
    const pedido = setting('djPunto') || 'final', clave = M.pista.path + '|' + pedido + '|' + moscaOn();
    if (M.puntoClave !== clave) {
      M.puntoClave = clave;
      M.punto = pedido === 'mosca' ? (moscaOn() ? Mosca.elegirPunto() : 'final') : pedido;
      M.puntoMosca = pedido === 'mosca' && moscaOn();
      const fr = n => Math.max(8, Math.min(r.nBar - 6, Math.round(r.nBar * n / 8) * 8));
      M.puntoBar = M.punto === 'inicio' ? fr(.25) : M.punto === 'mitad' ? fr(.5) : M.punto === 'fin' ? r.nBar : r.salida;
      if (M.puntoMosca) { aviso = `🪰 La mosca decidió mezclar ${PUNTO_N[M.punto]} (compás ${M.puntoBar + 1})`; avisoT = performance.now(); }
    }
    return M.puntoBar;
  }
  /* ---------- auto-nivelar el volumen de cada canción ---------- */
  function nivelar() {
    const on = setting('djNivelar') !== false;
    decks.forEach(d => {
      const ra = d.ana && d.ana.ritmo && d.ana.ritmo.rasgos; if (!ra || !d.pista) return;
      const k = d.pista.path + on; if (d.trimPara === k) return; d.trimPara = k;
      /* referencia: el volumen de un master actual (~ -9.6 dBFS RMS). Antes era -16.5 y el DJ sonaba mucho más bajo que los demás temas */
      const db = on && ra.rms ? Math.max(-6, Math.min(6, 20 * Math.log10(.33 / ra.rms))) : 0;
      d.trimDb = db; aplicarTrim(d, .4);
    });
  }
  function aplicarTrim(d, tc = 1.2) { d.trim.gain.setTargetAtTime(Math.pow(10, ((d.trimDb || 0) + (d.ajuste || 0)) / 20), ctx.currentTime, tc); }
  /* ---------- volumen parejo ----------
     1) cada plato se escucha (aunque esté callado en los audífonos) y se mide su volumen real;
     2) la que va a entrar se iguala a la que suena antes de que se oiga, y después regresa
        a su nivel normal tan despacio que no se nota;
     3) en la salida general, un control lento evita saltos (mezclas que suman, intros bajitas…) */
  const bufV = new Float32Array(2048);
  const rmsDb = an => { an.getFloatTimeDomainData(bufV); let s = 0; for (let i = 0; i < bufV.length; i++) s += bufV[i] * bufV[i]; return 10 * Math.log10(s / bufV.length + 1e-12); };
  function volumenParejo() {
    const on = setting('djNivelar') !== false, now = ctx.currentTime;
    decks.forEach(d => { if (!d.playing || !d.len) { d.loud = null; return; } const v = rmsDb(d.anPre); if (v > -60) d.loud = d.loud == null ? v : d.loud + (v - d.loud) * .03; });
    const M = decks[master], O = otro();
    // 2) igualar la que entra (mientras la escucha en silencio, o durante la mezcla)
    const entrando = (plan && decks[plan.a] === O) || O.escucha || (duo && decks[duo.o] === O);
    decks.forEach(d => {
      if (!on) { if (d.ajuste) { d.ajuste = 0; aplicarTrim(d); } return; }
      if (d === O && entrando && M.loud != null && O.loud != null) { const dif = Math.max(-6, Math.min(6, M.loud - O.loud)); d.ajuste = Math.max(-4, Math.min(4, d.ajuste + dif * .02)); aplicarTrim(d, .8); }
      else if (d.ajuste && Math.abs(d.ajuste) > .05) { d.ajuste *= .997; aplicarTrim(d, 2); }   /* regresa muy despacio (~1 min) */
    });
    // 3) la salida general
    const vb = rmsDb(anM);
    if (vb > -55 && !(plan || duo || mashup)) { Lbus = Lbus == null ? vb : Lbus + (vb - Lbus) * .025; if (Lbus != null && vb > -30) Lref = Lref == null ? Lbus : Lref + (Lbus - Lref) * .0015; }   /* la referencia no aprende de silencios ni intros bajitas */
    let objetivo = 0;
    const cruzando = !!(plan || duo || mashup);
    if (on && Lbus != null && Lref != null && vb > -45) objetivo = Math.max(-2, Math.min(2.5, Lref - Lbus));
    if (cruzando) objetivo = nivelDb;   /* durante la mezcla se queda quieto: el solape ya compensa (antes los dos bajaban a la vez y la mezcla perdía fuerza) */
    nivelDb += (objetivo - nivelDb) * .02;
    nivelG.gain.setTargetAtTime(Math.pow(10, nivelDb / 20), now, .6);
    /* solape: mientras suenan las dos, la suma sube hasta ~3 dB (más si van en fase): se compensa al momento,
       para que el limitador no tenga que apretar y la mezcla suene igual de limpia que una canción sola */
    const audible = d => d.playing ? d.callar.gain.value * d.fader.gain.value * d.xf.gain.value * Math.pow(10, ((d.trimDb || 0) + (d.ajuste || 0)) / 20) : 0;
    const a0 = audible(decks[0]), a1 = audible(decks[1]), mx = Math.max(a0, a1, 1e-6), mn = Math.min(a0, a1);
    const suma = mx > 1e-4 ? Math.max(0, 20 * Math.log10((a0 + a1) / mx)) : 0;   // cuánto sube por sumar (0 a 6 dB)
    const obj = -Math.min(3, suma * .5);   /* la mitad: el cruce suena un poquito más lleno, como en una mezcla real, sin saturar */
    solapeDb += (obj - solapeDb) * (obj < solapeDb ? .25 : .08); if (!isFinite(solapeDb)) solapeDb = 0;
    solapeG.gain.setTargetAtTime(Math.pow(10, solapeDb / 20), now, .05);
  }
  /* ---------- la mosca DJ: 16 trucos que aprende a usar ----------
     Cada truco es un grupo de neuronas en su cerebro. La música del
     momento les da "ganas" (si viene un drop, el riser; si hay voz al final
     de la frase, el eco…) y lo que ha aprendido les suma o les resta. Gana
     el grupo más activo, con un poco de azar y curiosidad por lo que no ha
     probado. Si el truco sale bien (y tú no lo deshaces), recibe un premio
     de dopamina y la próxima vez lo hará con más ganas en un momento así. */
  const historialMosca = [];
  const ganas = () => Math.max(0, Math.min(2, setting('djGanas') ?? 1));
  function registrar(txt) { historialMosca.unshift(txt); historialMosca.length = Math.min(historialMosca.length, 3); aviso = '🪰 ' + txt; avisoT = performance.now(); }
  let usos = new Array(48).fill(0), ultBarDecision = -1, ultTruco = 0, evaluaciones = [], toques = [], mashup = null;
  const tocoUsuario = (deck, que) => toques.push({ t: ctx.currentTime, deck, que });
  function contexto(M) {
    const r = M.ana && M.ana.ritmo, c = compasDe(M); if (!r || !c) return null;
    const prox = c.bar + 1, barSeg = r.barra / rateDe(M), tb = tbDe(M);
    const tP = cuandoLlega(M, r.b0 + prox * r.barra), tBar = tP + lat();
    const dropIn = r.drops.map(b => b - prox).filter(v => v >= 0).sort((a, b) => a - b)[0] ?? 99;
    const vz = M.ana.mascaras && M.ana.mascaras.vozBar, vozDe = b => vz ? (vz[Math.max(0, Math.min(vz.length - 1, b))] || 0) : .3;
    const O = decks[1 - M.i], Or = O.ana && O.ana.ritmo, rel = Or ? relacionTempo(r.bpm * rateDe(M), Or.bpm) : 9;
    const okMash = !!(Or && O.ana.mascaras && !O.playing && !plan && !duo && !mashup && Math.abs(rel - 1) < .08 && ((M.puntoBar ?? r.salida) - prox > 12) && Math.max(...O.ana.mascaras.vozBar) > .6);
    return { r, c, prox, barSeg, tb, tP, tBar, dropIn, frase: prox % 8 === 0, media: prox % 4 === 0, energia: r.eBar[Math.min(r.nBar - 1, prox)] || 0, voz: vozDe(prox - 1), vozSig: vozDe(prox), mashup: okMash, rel };
  }
  /* las curvas de cada truco */
  const sinStems = (M, ks, tA, tB) => { for (const k of ks) { const p = M.P.get('g' + k); fijar(p); p.setValueAtTime(M.stems[k], tA - .005); p.setValueAtTime(0, tA); p.setValueAtTime(M.stems[k], tB); } };
  const TRUCOS = [
    { id: 'riser', nom: 'Riser rumbo al drop', drive: x => x.dropIn === 4 ? 1 : x.media && x.energia < .7 ? .3 : 0, hacer: (M, x) => { sonido('riser', M); return 4; } },
    { id: 'bocina', nom: 'Bocina en el drop', drive: x => x.dropIn === 0 ? .9 : x.frase && x.energia > .75 ? .35 : 0, hacer: (M, x) => { luego(x.tBar - .06, () => sonido('bocina', M)); return 1; } },
    { id: 'impacto', nom: 'Corte + impacto', drive: x => x.dropIn === 0 ? .8 : x.frase ? .3 : 0, hacer: (M, x) => { sinStems(M, ['D', 'B'], x.tP - x.tb, x.tP); luego(x.tBar - .06, () => sonido('impacto', M)); return 1; } },
    { id: 'freno', nom: 'Freno de tornamesa', drive: x => x.frase ? .4 : x.dropIn === 0 ? .3 : 0, hacer: (M, x) => { luego(x.tBar - x.tb - .1, () => fxGolpe(M, 'freno')); return 1; } },
    { id: 'backspin', nom: 'Backspin', drive: x => x.frase ? .4 : 0, hacer: (M, x) => { luego(x.tBar - x.tb - .1, () => fxGolpe(M, 'backspin')); return 1; } },
    { id: 'eco', nom: 'Eco al final de la frase', drive: x => x.frase ? (x.voz > .4 ? .75 : .35) : 0, hacer: (M, x) => { M.eco.delayTime.setValueAtTime(Math.min(1.9, x.tb * .75), ctx.currentTime); const g = M.envio.gain; fijar(g); g.setValueAtTime(0, x.tP - x.tb); g.linearRampToValueAtTime(.7, x.tP - .02); g.linearRampToValueAtTime(0, x.tP + x.tb * 2); return 1; } },
    { id: 'phaser', nom: 'Phaser 4 compases', drive: x => x.media ? (x.energia < .55 ? .6 : .3) : 0, hacer: (M, x) => { luego(x.tBar - .02, () => fxPon(M, 'phaser', true)); luego(x.tBar + x.barSeg * 4, () => fxPon(M, 'phaser', false)); return 4; } },
    { id: 'filtro', nom: 'Barrido de filtro', drive: x => x.media && x.dropIn >= 4 && x.dropIn <= 8 ? .7 : x.media ? .25 : 0, hacer: (M, x) => { const f = M.hp.frequency, tf = x.tP + x.barSeg * 4; fijar(f); f.setValueAtTime(10, x.tP); f.exponentialRampToValueAtTime(900, tf - .02); f.setValueAtTime(10, tf); return 4; } },
    { id: 'flanger', nom: 'Flanger 4 compases', drive: x => x.media ? .35 : 0, hacer: (M, x) => { luego(x.tBar - .02, () => fxPon(M, 'flanger', true)); luego(x.tBar + x.barSeg * 4, () => fxPon(M, 'flanger', false)); return 4; } },
    { id: 'roll', nom: 'Roll en el último tiempo', drive: x => x.dropIn === 0 ? .6 : x.frase ? .4 : 0, hacer: (M, x) => { luego(x.tBar - x.tb - .1, () => fxGolpe(M, 'roll')); return 1; } },
    { id: 'gate', nom: 'Gate que acelera hacia el drop', drive: x => x.dropIn === 4 ? .8 : 0, hacer: (M, x) => {
      const g = M.gate.gain; fijar(g); let t = x.tBar;
      for (let b = 0; b < 4; b++) { const div = b < 2 ? 1 : b === 2 ? 2 : 4, paso = x.tb / div; for (let k = 0; k < 4 * div; k++) { g.setValueAtTime(1, t); g.setValueAtTime(.05, t + paso * .55); t += paso; } }
      g.setValueAtTime(1, t); return 4; } },
    { id: 'acapella', nom: 'Acapella sorpresa antes del drop', drive: x => x.dropIn === 1 && x.vozSig > .45 ? .95 : x.frase && x.vozSig > .6 ? .3 : 0, hacer: (M, x) => { sinStems(M, ['D', 'B', 'O'], x.tP, x.tP + x.barSeg); return 1; } },
    { id: 'bateria', nom: 'Solo batería 2 compases', drive: x => x.frase ? .4 : 0, hacer: (M, x) => { sinStems(M, ['V', 'B', 'O'], x.tP, x.tP + x.barSeg * 2); return 2; } },
    { id: 'caida', nom: 'Caída de cinta', drive: x => x.dropIn === 1 ? .5 : x.frase ? .3 : 0, hacer: (M, x) => { luego(x.tBar - .08, () => fxGolpe(M, 'caida')); return 1; } },
    { id: 'wobble', nom: 'Wobble 2 compases', drive: x => x.media && x.energia > .6 ? .45 : 0, hacer: (M, x) => {
      const f = M.lp.frequency, o = ctx.createOscillator(), og = ctx.createGain(); o.frequency.value = 2 / x.tb; og.gain.value = 1400;
      fijar(f); f.setValueAtTime(1700, x.tBar); o.connect(og); og.connect(f); o.start(x.tBar); o.stop(x.tBar + x.barSeg * 2); f.setValueAtTime(22000, x.tBar + x.barSeg * 2); return 2; } },
    { id: 'mashup', nom: 'Mashup: la voz de la otra canción', drive: x => x.mashup && x.frase && ganas() === 2 ? .65 : 0, hacer: (M, x) => hacerMashup(M, x) },
    { id: 'rollback', nom: 'Rollback: regresa un compás y vuelve al tiempo', drive: x => x.frase ? .45 : x.dropIn === 0 ? .4 : 0, hacer: (M, x) => {
      const r = x.r, sr = M.sr, F = t => Math.round(t * ctx.sampleRate), tA = x.tP - 2 * x.tb;
      if (tA < ctx.currentTime + .05) return 0;
      const sA = r.b0 + (x.prox - 1) * r.barra + 2 * r.per;   /* a la mitad del último compás… */
      M.nodo.port.postMessage({ cmd: 'seek', pos: Math.round((sA - r.barra) * sr), at: F(tA) });   /* …brinca un compás atrás */
      M.nodo.port.postMessage({ cmd: 'seek', pos: Math.round((r.b0 + x.prox * r.barra) * sr), at: F(x.tP) });   /* y cae justo en el compás */
      luego(tA + lat() - .02, () => sonido('rebobinar', M)); return 1; } },
    { id: 'golpe', nom: 'Corte seco y entra de golpe', drive: x => x.dropIn === 0 ? .75 : x.frase ? .3 : 0, hacer: (M, x) => {
      const g = M.gate.gain; fijar(g); g.setValueAtTime(1, x.tBar - x.tb); g.setValueAtTime(0, x.tBar - x.tb + .004); g.setValueAtTime(1, x.tBar);
      luego(x.tBar - .06, () => sonido('impacto', M)); return 1; } },
    { id: 'slider', nom: 'Juega con el crossfader', drive: x => x.media && x.energia > .5 ? .4 : 0, hacer: (M, x) => {
      const xg = M.xf.gain, base = xg.value; fijar(xg); let t = x.tBar; const pat = [1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1, 0];
      for (let b = 0; b < 2; b++) for (let k = 0; k < 8; k++) { xg.setValueAtTime(pat[(b * 8 + k) % pat.length] ? base : .03, t); t += x.tb / 2; }
      xg.setValueAtTime(base, t); animXf = { d: M.i, t0: x.tBar, tf: t }; luego(t + .05, () => { animXf = null; aplicarCrossfader(); }); return 2; } },
    { id: 'eqkill', nom: 'Quita los graves al ritmo', drive: x => x.media && x.energia > .55 ? .45 : 0, hacer: (M, x) => {
      const p = M.eqB.gain, v0 = p.value; fijar(p); let t = x.tBar;
      for (let k = 0; k < 8; k++) { p.setValueAtTime(k % 2 ? -30 : v0, t); t += x.tb; }
      p.setValueAtTime(v0, t); return 2; } },
    { id: 'eqbaile', nom: 'Baila con graves, medios y agudos', drive: x => x.media ? .35 : 0, hacer: (M, x) => {
      const B = M.eqB.gain, Md = M.eqM.gain, A = M.eqA.gain, tf = x.tBar + x.barSeg * 4; [B, Md, A].forEach(fijar);
      B.setValueAtTime(0, x.tBar); B.linearRampToValueAtTime(-24, x.tBar + x.barSeg); B.linearRampToValueAtTime(0, x.tBar + x.barSeg * 2);
      Md.setValueAtTime(0, x.tBar + x.barSeg); Md.linearRampToValueAtTime(-18, x.tBar + x.barSeg * 2); Md.linearRampToValueAtTime(4, x.tBar + x.barSeg * 3); Md.linearRampToValueAtTime(0, tf);
      A.setValueAtTime(0, x.tBar + x.barSeg * 2); A.linearRampToValueAtTime(8, x.tBar + x.barSeg * 3); A.linearRampToValueAtTime(-20, x.tBar + x.barSeg * 3.5); A.linearRampToValueAtTime(0, tf); return 4; } },
    { id: 'vozchop', nom: 'Corta la voz en pedacitos', drive: x => x.voz > .45 && x.media ? .55 : 0, hacer: (M, x) => {
      const p = M.P.get('gV'), v0 = M.stems.V; fijar(p); let t = x.tP;
      for (let k = 0; k < 8; k++) { p.setValueAtTime(v0, t); p.setValueAtTime(k % 3 === 2 ? v0 : 0, t + x.tb * .25); t += x.tb / 2; }
      p.setValueAtTime(v0, t); return 1; } },
    { id: 'redoble', nom: 'Redoble de batería hacia la frase', drive: x => x.frase ? .45 : x.dropIn === 0 ? .55 : 0, hacer: (M, x) => {
      const D = M.P.get('gD'), O = M.P.get('gO'), V = M.P.get('gV'), t0 = x.tP - x.barSeg; if (t0 < ctx.currentTime + .05) return 0;
      [D, O, V].forEach(fijar); O.setValueAtTime(M.stems.O, t0); O.linearRampToValueAtTime(0, t0 + x.barSeg * .5); V.setValueAtTime(M.stems.V, t0); V.linearRampToValueAtTime(.2, t0 + x.barSeg * .5);
      let t = t0; for (const div of [2, 2, 4, 4]) { for (let k = 0; k < div; k++) { D.setValueAtTime(M.stems.D, t); D.setValueAtTime(.05, t + x.tb / div * .5); t += x.tb / div; } }
      D.setValueAtTime(M.stems.D, x.tP); O.setValueAtTime(M.stems.O, x.tP); V.setValueAtTime(M.stems.V, x.tP); return 1; } },
    { id: 'improvisa', nom: 'Improvisa', drive: x => x.media ? .3 + (ganas() === 2 ? .2 : 0) : 0, hacer: (M, x) => {
      const ops = ['eqkill', 'vozchop', 'slider', 'eco', 'roll', 'filtro', 'bateria', 'golpe'].map(id => TRUCOS.find(t => t.id === id)).filter(T => T && T.drive(x) > 0 || ['eco', 'filtro'].includes(T.id));
      const elegidos = []; while (elegidos.length < 2 && ops.length) elegidos.push(ops.splice(Math.floor(Math.random() * ops.length), 1)[0]);
      let dur = 1; elegidos.forEach((T, j) => { const xx = j ? Object.assign({}, x, { tP: x.tP + x.barSeg * 2, tBar: x.tBar + x.barSeg * 2, prox: x.prox + 2 }) : x; dur = Math.max(dur, (j ? 2 : 0) + (T.hacer(M, xx) || 1)); });
      improvisado = elegidos.map(T => T.nom.toLowerCase()).join(' + '); return dur; } }
    ,{ id: 'scratch', nom: 'Scratch en el plato (y regresa al tiempo)', drive: x => x.frase ? .4 : x.dropIn === 0 ? .45 : 0, hacer: (M, x) => { luego(x.tBar - x.tb * 2 - .1, () => fxGolpe(M, 'scratch')); return 1; } }
    ,{ id: 'rollbuild', nom: 'Loop roll que acelera hacia la frase', drive: x => x.dropIn === 1 ? .85 : (x.prox + 1) % 8 === 0 ? .5 : (x.prox + 1) % 4 === 0 && x.energia > .55 ? .2 : 0, hacer: (M, x) => {
      /* el compás que viene (el último antes de la frase): repite su 3er tiempo con loops de 1 → ½ → ¼ → ⅛ de tiempo,
         sube el filtro y suelta exacto en el 1 de la frase, donde la canción habría llegado sola (no se recorre) */
      const r = x.r, sr = M.sr, F = t => Math.round(t * ctx.sampleRate), tB = x.tP; if (tB < ctx.currentTime + .05) return 0;
      const sB = r.b0 + x.prox * r.barra, a = Math.round((sB + 2 * r.per) * sr), per = r.per * sr, tFin = tB + x.barSeg;
      for (const [bt, len] of [[2, 1], [3, .5], [3.5, .25], [3.75, .125]]) { const t = tB + bt * x.tb; M.nodo.port.postMessage({ cmd: 'loop', a: null, at: F(t) }); M.nodo.port.postMessage({ cmd: 'seek', pos: a, at: F(t) }); M.nodo.port.postMessage({ cmd: 'loop', a, b: a + Math.round(len * per), at: F(t) }); }
      M.nodo.port.postMessage({ cmd: 'loop', a: null, at: F(tFin) }); M.nodo.port.postMessage({ cmd: 'seek', pos: Math.round((r.b0 + (x.prox + 1) * r.barra) * sr), at: F(tFin) });
      const f = M.hp.frequency; fijar(f); f.setValueAtTime(10, tB + 2 * x.tb + lat()); f.exponentialRampToValueAtTime(900, tFin + lat() - .01); f.setValueAtTime(10, tFin + lat());
      M.loopVis = { a, hasta: tFin + lat() }; return 2; } }
    ,{ id: 'loopcompas', nom: 'Loop de 1 compás que sube y suelta en la frase', drive: x => x.dropIn === 2 ? .7 : (x.prox + 2) % 8 === 0 ? .55 : (x.prox + 2) % 4 === 0 && x.energia > .5 ? .2 : 0, hacer: (M, x) => {
      /* repite el compás que viene dos veces (la segunda con el filtro subiendo) y cae exacto en la frase */
      const r = x.r, sr = M.sr, F = t => Math.round(t * ctx.sampleRate), t0 = x.tP; if (t0 < ctx.currentTime + .05) return 0;
      const a = Math.round((r.b0 + x.prox * r.barra) * sr), b = a + Math.round(r.barra * sr), tFin = t0 + 2 * x.barSeg;
      M.nodo.port.postMessage({ cmd: 'loop', a, b, at: F(t0) });
      M.nodo.port.postMessage({ cmd: 'loop', a: null, at: F(tFin) }); M.nodo.port.postMessage({ cmd: 'seek', pos: Math.round((r.b0 + (x.prox + 2) * r.barra) * sr), at: F(tFin) });
      const f = M.hp.frequency, tL = t0 + x.barSeg + lat(); fijar(f); f.setValueAtTime(10, tL); f.exponentialRampToValueAtTime(600, tFin + lat() - .01); f.setValueAtTime(10, tFin + lat());
      M.loopVis = { a, b, hasta: tFin + lat() }; return 3; } }
  ];
  let animXf = null, improvisado = '';
  function hacerMashup(M, x) {
    const O = decks[1 - M.i], Or = O.ana.ritmo, vz = O.ana.mascaras.vozBar;
    let kv = 0; for (let k = 0; k < vz.length; k++) if (vz[k] > vz[kv]) kv = k; kv = Math.max(0, kv - (kv % 4));
    resetDeck(O); const rateO = x.rel * 1; O.P.get('rate').setValueAtTime(rateO, ctx.currentTime);
    for (const k of ['D', 'B', 'O']) O.P.get('g' + k).setValueAtTime(0, ctx.currentTime);
    O.fader.gain.setValueAtTime(0, ctx.currentTime); O.fader.gain.setValueAtTime(0, x.tP); O.fader.gain.linearRampToValueAtTime(.95, x.tP + x.barSeg);
    O.fader.gain.setValueAtTime(.95, x.tP + x.barSeg * 7); O.fader.gain.linearRampToValueAtTime(0, x.tP + x.barSeg * 8);
    const gv = M.P.get('gV'); fijar(gv); gv.setValueAtTime(M.stems.V, x.tP); gv.linearRampToValueAtTime(.2, x.tP + x.barSeg); gv.setValueAtTime(.2, x.tP + x.barSeg * 7); gv.linearRampToValueAtTime(M.stems.V, x.tP + x.barSeg * 8);
    const pos = Math.round((Or.b0 + kv * Or.barra) * O.sr);
    O.nodo.port.postMessage({ cmd: 'play', at: Math.round(x.tP * ctx.sampleRate), pos }); O.pos = pos; O.playing = true; O.frame = x.tP * ctx.sampleRate; O.fin = false;
    mashup = { o: O.i, m: M.i, rel: x.rel / rateDe(M), tFin: x.tP + x.barSeg * 8 + .1 };
    return 8;
  }
  function cuidarMashup() {
    const M = decks[mashup.m], O = decks[mashup.o];
    if (ctx.currentTime > mashup.tFin || !suena(M)) { pausarDeck(O); resetDeck(O); buscarDeck(O, primerTiempo(O)); O.playing = false; mashup = null; return; }
    if (!arrastre && suena(O) && ctx.currentTime > O.frame / ctx.sampleRate + .2) bloquearFase(M, O, mashup.rel);
  }
  function efectosMosca(M) {
    const dd = Mosca.decision(); if (!dd || arrastre || !dd.trucos || !dd.trucos.length) return;
    const x = contexto(M); if (!x) return;
    if (x.c.frac < .55 || x.c.frac > .92 || ultBarDecision === x.prox) return;
    ultBarDecision = x.prox;
    const g = ganas();
    if (x.prox < fxCool || x.tBar < ctx.currentTime + .15) return;
    const soloLibres = x.r.estable === false || (x.r.confianza ?? 1) < .1;   /* sin rejilla firme, sólo trucos que no dependen del compás exacto */
    const LIBRES = new Set(['filtro', 'phaser', 'flanger', 'eqbaile', 'bocina', 'riser']);
    { const O = decks[1 - M.i]; if (O.ensayo && O.ensayo.s - x.prox < 4 && O.ensayo.s >= x.prox) return; }
    const ruido = [.05, .15, .3][g], umbral = [.62, .45, .32][g];
    let best = -1, bs = -1e9;
    TRUCOS.forEach((T, k) => { if (soloLibres && !LIBRES.has(T.id)) return; const dv = T.drive(x); if (dv <= 0) return; const sc = dd.trucos[k] * .7 + dv * .35 + .22 / (1 + usos[k]) + (Math.random() - .5) * ruido * 2; if (sc > bs) { bs = sc; best = k; } });
    if (best < 0 || bs < umbral) return;
    const T = TRUCOS[best], dur = T.hacer(M, x);
    if (!dur) return;
    usos = usos.map((u, k) => u * .8 + (k === best ? 1 : 0)); ultTruco = performance.now();
    Mosca.actuo(best);
    evaluaciones.push({ k: best, deck: M.i, tIni: ctx.currentTime, tFin: x.tBar + dur * x.barSeg + .4, dv: T.drive(x) });
    fxCool = x.prox + Math.max(dur, [16, 8, 4][g]);
    registrar(T.id === 'improvisa' && improvisado ? 'Improvisa: ' + improvisado : T.nom);
  }
  /* ¿le salió? premio (o no) cuando termina el truco */
  function calificar() {
    const now = ctx.currentTime;
    evaluaciones = evaluaciones.filter(e => {
      if (now < e.tFin) return true;
      const d = decks[e.deck], deshizo = toques.some(t => t.t >= e.tIni && t.t <= e.tFin && (t.deck === e.deck || t.deck == null));
      const valor = !d.playing ? -.6 : deshizo ? -.5 : Math.min(1, .55 + .45 * e.dv);
      Mosca.premioTruco(e.k, valor);
      if (valor > 0) { aviso = `🪰 ✨ ¡Premio! «${TRUCOS[e.k].nom}» le salió bien`; avisoT = performance.now(); }
      return false;
    });
    toques = toques.filter(t => now - t.t < 60);
  }
  /* ---------------- rasgos para la mosca (50 por segundo) ---------------- */
  const fq = new Uint8Array(1024), fqI = new Uint8Array(256), fqD = new Uint8Array(256);
  let prevB = 0, prevA = 0, histA = [], ultCambio = 0;
  function sentir() {
    if (!moscaOn() || !anM) return;
    const M = decks[master], sonando = M.playing;
    anM.getByteFrequencyData(fq); anI.getByteFrequencyData(fqI); anD.getByteFrequencyData(fqD);
    const hz = ctx.sampleRate / 2 / fq.length, prom = (a, f0, f1, h) => { let s = 0, n = 0; for (let k = Math.floor(f0 / h); k <= Math.min(a.length - 1, Math.floor(f1 / h)); k++) { s += a[k]; n++; } return n ? s / n / 255 : 0; };
    const bajo = prom(fq, 30, 150, hz), medio = prom(fq, 300, 2500, hz), agudo = prom(fq, 4000, 12000, hz);
    const h2 = ctx.sampleRate / 2 / fqI.length, agI = prom(fqI, 4000, 12000, h2), agD = prom(fqD, 4000, 12000, h2);
    const kick = Math.max(0, bajo - prevB) * 6, dA = agudo - prevA; prevB = bajo; prevA = agudo;
    histA.push(agudo); if (histA.length > 100) histA.shift();
    const riser = histA.length > 50 ? Math.max(0, (histA.slice(-25).reduce((a, b) => a + b, 0) - histA.slice(0, 25).reduce((a, b) => a + b, 0)) / 25 * 6) : 0;
    const r = M.ana && M.ana.ritmo, c = compasDe(M);
    let energia = (bajo + medio + agudo) / 2, voz = .3, cambio = 0, novedad = 0, aburrido = 0, fase = 0;
    if (r && c) {
      const b = Math.max(0, Math.min(r.nBar - 1, c.bar));
      energia = r.eBar[b]; cambio = (r.eBar[Math.min(r.nBar - 1, b + 1)] - r.eBar[b]);
      const ant = r.eBar.slice(Math.max(0, b - 8), b); const m = ant.length ? ant.reduce((x, y) => x + y, 0) / ant.length : energia;
      novedad = Math.min(1, Math.abs(energia - m) * 3 + (r.drops.includes(b + 1) ? .6 : 0));
      if (Math.abs(cambio) > .12) ultCambio = b; aburrido = Math.min(1, Math.max(0, (b - ultCambio - 8) / 16));
      fase = c.fase;
      const vz = M.ana.mascaras && M.ana.mascaras.vozBar; if (vz) voz = vz[Math.min(vz.length - 1, b)] || 0;
    }
    const x = r && c ? contexto(M) : null, drives = x ? TRUCOS.map(T => T.drive(x)) : [];
    /* sentidos nuevos: la otra canción, sus herramientas (tacto) y en qué parte de la frase va */
    const O = decks[1 - M.i], Or = O.ana && O.ana.ritmo, vzO = O.ana && O.ana.mascaras && O.ana.mascaras.vozBar;
    const relO = r && Or ? relacionTempo(r.bpm * rateDe(M), Or.bpm) : 2, ens = O.ensayo;
    const xg = v => Math.max(0, Math.min(1, v)), fxM = M.fx || {};
    const tacto = [xg(-xfVal), xg(xfVal), xg(M.fader.gain.value), xg(O.fader.gain.value), xg(-M.eqB.gain.value / 30), xg(-O.eqB.gain.value / 30), xg(Math.abs(M.eqM.gain.value) / 15), xg(Math.abs(M.eqA.gain.value) / 15),
      xg(Math.log(M.hp.frequency.value / 10) / 5.5), xg(-Math.log(M.lp.frequency.value / 22000) / 4.7), fxM.eco ? 1 : 0, fxM.reverb ? 1 : 0, fxM.flanger ? 1 : 0, fxM.phaser ? 1 : 0, fxM.lofi ? 1 : 0, fxM.gate ? 1 : 0,
      M.loopB ? 1 : 0, (4 - ['V', 'D', 'B', 'O'].filter(k => M.stems[k]).length) / 4, O.playing ? 1 : 0, O.escucha ? 1 : 0, duo ? 1 : 0, plan ? 1 : 0, xg(M.envio.gain.value), xg(M.revEnv.gain.value)];
    const extras = {
      faseFrase: c ? ((c.bar % 8) + c.frac) / 8 : 0,
      otroEnergia: Or ? Or.rasgos && Or.rasgos.energia || .5 : 0, otroVoz: vzO ? vzO.slice(0, 16).reduce((a, b) => a + b, 0) / 16 : 0,
      choqueVoz: ens ? Math.min(1, ens.choque * 2) : 0, compat: Or ? compatTono(M.ana && M.ana.tono, O.ana.tono) : 0, tempoCerca: Math.max(0, 1 - Math.abs(relO - 1) * 8),
      parteM: c && M.ana && M.ana.ritmo ? [.1, .3, .7, 1, .05, .15][seccDe(M.ana.ritmo, c.bar)] : 0, parteO: O && O.ana && O.ana.ritmo && O.ensayo ? [.1, .3, .7, 1, .05, .15][seccDe(O.ana.ritmo, O.ensayo.en + O.ensayo.L)] : 0,
      aMezcla: ens && c ? Math.max(0, 1 - (ens.s - c.bar) / 32) : 0, usuario: Math.min(1, toques.filter(t => ctx.currentTime - t.t < 10).length / 4), herramientas: Math.min(1, Object.values(fxM).filter(Boolean).length / 3 + (M.loopB ? .3 : 0)), tacto
    };
    Mosca.rasgos({ ...extras, drives, dropCerca: x ? Math.max(0, 1 - x.dropIn / 8) : 0, finFrase: c ? ((c.bar % 8) + c.frac) / 8 : 0, otroListo: x && x.mashup ? 1 : 0, sinTruco: Math.min(1, (performance.now() - ultTruco) / 60000), sonando: sonando ? 1 : 0, kick, bajo, medio, agudo, agI, agD, dAgudo: dA, riser, energia, voz, bateria: Math.min(1, kick * 2 + medio * .5), brillo: agudo * 2, novedad, cambio, fase, tempo: r ? (r.bpm * rateDe(M) - 60) / 120 : .5, progreso: M.len ? posAhora(M) / M.len : 0, aburrido });
  }

  /* ---------------- interfaz ---------------- */
  /* los elementos se buscan una vez y se recuerdan (pintar corre 60 veces por segundo) */
  let cacheQ = new Map(), cacheEl = null;
  const $q = s => { if (!el) return null; if (cacheEl !== el) { cacheQ = new Map(); cacheEl = el; } let e = cacheQ.get(s); if (e === undefined || (e && !e.isConnected)) { e = el.querySelector(s); cacheQ.set(s, e); } return e; };
  const $qa = s => { if (!el) return []; if (cacheEl !== el) { cacheQ = new Map(); cacheEl = el; } const k = '*' + s; let e = cacheQ.get(k); if (!e || (e[0] && !e[0].isConnected)) { e = [...el.querySelectorAll(s)]; cacheQ.set(k, e); } return e; };
  const fmtT = s => { s = Math.max(0, s); return Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0'); };
  function montar(raiz) {
    if (!raiz) { el = null; cancelAnimationFrame(raf); return; }   /* AutoMix: sin pantalla */
    el = raiz;
    raiz.querySelectorAll('[data-dj]').forEach(b => b.addEventListener('click', e => accion(b.dataset.dj, b, e)));
    raiz.querySelectorAll('[data-djr]').forEach(r => r.addEventListener('input', () => rango(r.dataset.djr, +r.value, r)));
    raiz.querySelectorAll('[data-djr]').forEach(r => r.addEventListener('dblclick', () => { r.value = r.dataset.def || 0; rango(r.dataset.djr, +r.value, r); }));
    raiz.querySelectorAll('canvas.dj-ovw').forEach(cv => cv.addEventListener('click', e => { const d = decks[+cv.dataset.d]; if (!d || !d.len) return; const b = cv.getBoundingClientRect(), sC = (e.clientX - b.left) / b.width * d.len / d.sr; tocoUsuario(d.i, 'arrastre'); if (e.shiftKey) { buscarFrase(d, sC); return; } if (d.escucha) { d.escucha = null; pausarDeck(d); resetDeck(d); } if (!d.playing) ponerCue(d, sC * d.sr); else { buscarDeck(d, Math.round(sC * d.sr)); setTimeout(() => respetarFase(d), 120); } }));
    { const a = raiz.querySelector('[data-djr=amp]'); if (a) a.value = setting('djAmp') || 100; }
    aplicarLayout(); armarPanel(raiz);
    armarEscenas(raiz);
    /* arrastrar la onda de arriba: elige dónde empieza (plato quieto) o scratch (plato sonando) */
    raiz.querySelectorAll('canvas.dj-zoom').forEach(cv => {
      cv.addEventListener('pointerdown', e => {
        const d = decks[+cv.dataset.d]; if (!d || !d.len || e.button > 0) return;
        try { cv.setPointerCapture(e.pointerId); } catch (er) {} cv.classList.add('agarrado');
        arrastre = { d, cv, x0: e.clientX, p0: posProg(d), meta: posProg(d), sonaba: d.playing, rate0: rateDe(d) || 1 };
        if (d.playing) fijar(d.P.get('rate'));
      });
      cv.addEventListener('pointermove', e => {
        const a = arrastre; if (!a || a.cv !== cv) return;
        const pxs = cv.clientWidth / 7;   /* la ventana muestra 7 segundos */
        a.meta = Math.max(0, Math.min(a.d.len - 1, a.p0 - (e.clientX - a.x0) / pxs * Math.abs(a.rate0) * a.d.sr));
        if (!a.sonaba) buscarDeck(a.d, Math.round(a.meta));
      });
      const soltar = e => {
        const a = arrastre; if (!a || a.cv !== cv) return; arrastre = null; cv.classList.remove('agarrado');
        const d = a.d, iman = e && e.shiftKey, meta = iman ? alTiempo(d, a.meta / d.sr) * d.sr : a.meta;
        tocoUsuario(d.i, 'arrastre');
        if (d.escucha) { d.escucha = null; pausarDeck(d); resetDeck(d); ponerCue(d, meta); return; }   /* la estaba pre-escuchando la mosca: ahora manda tu punto */
        if (a.sonaba) { const rp = d.P.get('rate'); rp.cancelScheduledValues(ctx.currentTime); rp.setValueAtTime(a.rate0, ctx.currentTime); buscarDeck(d, Math.round(meta)); setTimeout(() => respetarFase(d), 120); }
        else ponerCue(d, meta);   /* exacto donde lo soltaste (con Shift: al tiempo más cercano) */
      };
      cv.addEventListener('pointerup', soltar); cv.addEventListener('pointercancel', soltar);
    });
    raiz.querySelectorAll('canvas.dj-plat').forEach(cv => {
      const angulo = e => { const b = cv.getBoundingClientRect(); return Math.atan2(e.clientY - (b.top + b.height / 2), e.clientX - (b.left + b.width / 2)); };
      cv.addEventListener('pointerdown', e => {
        const d = decks[+cv.dataset.d]; if (!d || !d.len || e.button > 0) return;
        const b = cv.getBoundingClientRect(), dist = Math.hypot(e.clientX - (b.left + b.width / 2), e.clientY - (b.top + b.height / 2)) / (b.width / 2);
        try { cv.setPointerCapture(e.pointerId); } catch (er) {} cv.classList.add('agarrado');
        const p0 = posProg(d);
        arrastre = { d, cv, modo: dist > .8 && d.playing ? 'empuje' : 'plato', ang: angulo(e), meta: p0, p0, t0: ctx.currentTime, sonaba: d.playing, rate0: rateDe(d) || 1, ult: performance.now() };
        if (d.playing) fijar(d.P.get('rate'));
        tocoUsuario(d.i, 'plato');
      });
      cv.addEventListener('pointermove', e => {
        const a = arrastre; if (!a || a.cv !== cv) return;
        let da = angulo(e) - a.ang; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI; a.ang += da;
        if (a.modo === 'empuje') { a.ult = performance.now(); a.d.P.get('rate').setTargetAtTime(a.rate0 * (1 + Math.max(-.12, Math.min(.12, da * 1.5))), ctx.currentTime, .03); return; }
        a.meta = Math.max(0, Math.min(a.d.len - 1, a.meta + da / (Math.PI * 2) * 1.8 * a.d.sr));
        if (!a.sonaba) buscarDeck(a.d, Math.round(a.meta), false);
      });
      const soltarPlato = e => {
        const a = arrastre; if (!a || a.cv !== cv) return; arrastre = null; cv.classList.remove('agarrado');
        const d = a.d, rp = d.P.get('rate'), t = ctx.currentTime;
        if (a.modo === 'empuje') { rp.cancelScheduledValues(t); rp.setTargetAtTime(a.rate0, t, .05); return; }
        if (!a.sonaba) { ponerCue(d, e && e.shiftKey ? alTiempo(d, a.meta / d.sr) * d.sr : a.meta); return; }
        rp.cancelScheduledValues(t); rp.setValueAtTime(a.rate0, t);
        /* SLIP (rollback): la canción regresa justo a donde iría si nunca la hubieras tocado: no se pierde el compás */
        if (d.slip === true) buscarDeck(d, Math.round(a.p0 + (t - a.t0) * a.rate0 * d.sr));
        else { buscarDeck(d, Math.round(a.meta)); setTimeout(() => respetarFase(d), 120); }   /* sin SLIP: se queda donde la dejaste */
      };
      cv.addEventListener('pointerup', soltarPlato); cv.addEventListener('pointercancel', soltarPlato);
    });
    syncBotones();
    cancelAnimationFrame(raf);
    const tick = () => { if (!activo || root.dataset.theme !== 'dj') return; raf = requestAnimationFrame(tick); pintar(); };
    raf = requestAnimationFrame(tick);
  }
  function accion(a, b) {
    if (!decks.length) return;
    const [qq, n] = a.split(':'), d = n != null ? decks[+n] : null;
    if (['fx', 'golpe', 'stem', 'ya', 'play', 'cue'].includes(qq)) tocoUsuario(qq === 'fx' || qq === 'golpe' ? (deckFx() || {}).i : d ? d.i : null, qq);
    switch (qq) {
      case 'auto': auto = !auto; setting('djAuto', auto); toast(auto ? 'DJ automático encendido' : 'DJ automático apagado: tú mandas'); break;
      case 'mosca': { const on = !setting('djMosca'); setting('djMosca', on); Mosca.activar(on); toast(on ? '🪰 Modo Mosca: el cerebro de mosca decide la mezcla' : 'Modo Mosca apagado'); break; }
      case 'play': if (d.escucha) { d.escucha = null; pausarDeck(d); resetDeck(d); }
        if (suena(decks[1 - d.i]) && !d.playing) { const o = decks[1 - d.i]; master = o.i; if (!d.len) { const i = Player.seleccion[0] ?? -1; if (i < 0) { toast('Elige una canción en la lista para el plato ' + 'AB'[d.i]); break; } cargar(d, i).then(ok => ok && entrarDuo(d, 0)); } else entrarDuo(d, d.fin ? 0 : seg(d)); break; }
        if (!d.len) { const i = Player.seleccion[0] ?? Player.actual; if (i >= 0) { if (!decks[master].playing) master = d.i; cargar(d, i, { tocar: true }); } break; } if (d.playing) pausarSuave(d); else { entrarSuave(d); tocarDeck(d); } if (d.playing && !decks[master].playing) master = d.i; break;
      case 'cue': if (d.len) { pausarDeck(d); buscarDeck(d, primerTiempo(d)); } break;
      case 'sync': sincronizar(d); break;
      case 'cargar': { const sel = Player.seleccion; const i = sel.length ? sel[0] : -1; if (i < 0) { toast('Elige una canción en la lista y luego «Cargar»'); if (window.go) go('list'); break; } if (d === decks[master] && d.playing) { toast('Ese plato está sonando: cárgala en el otro'); break; } cargar(d, i); break; }
      case 'stem': { const [, , k] = a.split(':'); d.stems[k] = d.stems[k] ? 0 : 1; const t = fijar(d.P.get('g' + k)); d.P.get('g' + k).setTargetAtTime(d.stems[k], t, .03); if (duo && duo.o === d.i) duo.tocado.add('stems'); break; }
      case 'ya': if (duo) terminarDuo(); else mezclarYa(); break;
      case 'fx': { const t = deckFx(); if (t) fxPon(t, n, !t.fx[n]); break; }
      case 'golpe': { const t = deckFx(); if (!fxGolpe(t, n)) toast('Ese plato tiene que estar sonando'); break; }
      case 'sfx': sonido(n, deckFx() && deckFx().playing ? deckFx() : decks[master]); break;
      case 'dest': destino = n; break;
      case 'slip': if (d) { d.slip = d.slip !== true; toast(d.slip ? 'SLIP: al soltar el plato regresa al tiempo' : 'SLIP apagado: el scratch mueve la canción'); } break;
      case 'fxpanel': { const pnl = el.querySelector('.dj-fxpanel'); if (pnl) pnl.classList.toggle('abierto'); break; }
      case 'loop': loopPon(deckFx(), +n); break;
      case 'lay': setting('djLayout', +n); aplicarLayout(); break;
      case 'punto': setting('djPunto', n); toast('La mezcla será ' + PUNTO_N[n] + (n === 'mosca' && !moscaOn() ? ' (prende el Modo Mosca)' : '')); break;
      case 'ganas': setting('djGanas', +n); break;
      case 'preescucha': { const on = setting('djPreescucha') === false; setting('djPreescucha', on); if (!on) decks.forEach(x => x.escucha && pararEscucha(x)); toast(on ? '🎧 La mosca escuchará la siguiente en silencio antes de meterla' : 'Pre-escucha apagada'); break; }
      case 'nivelar': setting('djNivelar', setting('djNivelar') === false); toast(setting('djNivelar') !== false ? 'Nivelado de volumen encendido' : 'Nivelado de volumen apagado'); break;
    }
    syncBotones(); App.emit('change');
  }
  function rango(k, v, r) {
    if (!decks.length) return;
    const [q, n] = k.split(':'), d = n != null ? decks[+n] : null, t = ctx.currentTime;
    if (q !== 'amp') tocoUsuario(d ? d.i : null, q);
    /* lo que tocas manda: se borra lo que la mosca había programado en ese control */
    if (d) { const par = { vol: [d.fader.gain], b: [d.eqB.gain], m: [d.eqM.gain], a: [d.eqA.gain], filt: [d.lp.frequency, d.hp.frequency], pitch: [d.P.get('rate')] }[q]; if (par) par.forEach(fijar); if (q === 'pitch' && duo && duo.o === d.i) duo.bloqueo = false; if (duo && duo.o === d.i) duo.tocado.add(q); }
    if (q === 'xf') { xfVal = v / 100; aplicarCrossfader(); uiPon('xf', v); }
    else if (q === 'amp') { setting('djAmp', v); amp.gain.setTargetAtTime(v / 100, t, .05); }
    else if (q === 'vol') d.fader.gain.setTargetAtTime(v / 100, t, .02);
    else if (q === 'b' || q === 'm' || q === 'a') (q === 'b' ? d.eqB : q === 'm' ? d.eqM : d.eqA).gain.setTargetAtTime(v < 0 ? v * .3 : v * .12, t, .02);
    else if (q === 'filt') { if (v < 0) { d.lp.frequency.setTargetAtTime(22000 * Math.pow(200 / 22000, -v / 100), t, .03); d.hp.frequency.setTargetAtTime(10, t, .03); } else { d.hp.frequency.setTargetAtTime(10 * Math.pow(250, v / 100), t, .03); d.lp.frequency.setTargetAtTime(22000, t, .03); } }
    else if (q === 'pitch') d.P.get('rate').setTargetAtTime(1 + v / 1000, t, .05);
  }
  function sincronizar(d) {
    if (duo && duo.o === d.i) { duo.bloqueo = true; return toast('Plato ' + 'AB'[d.i] + ' cuadrado otra vez con el otro'); }
    const o = decks[1 - d.i]; if (!d.ana || !d.ana.ritmo || !o.ana || !o.ana.ritmo) return toast('Falta analizar el ritmo de los dos platos');
    const rel = relacionTempo(o.ana.ritmo.bpm * rateDe(o), d.ana.ritmo.bpm);
    if (Math.abs(rel - 1) > .16) return toast('Los tempos están muy lejos para cuadrarlos');
    d.P.get('rate').setValueAtTime(rel, ctx.currentTime);
    // fase: el mismo punto del compás que el otro plato
    if (o.playing) {
      const co = compasDe(o), cd = compasDe(d); if (co && cd) { const r = d.ana.ritmo, s = r.b0 + (cd.bar + co.frac) * r.barra; buscarDeck(d, Math.round(s * d.sr + (o.playing ? 0 : 0))); }
    }
    const p = el && el.querySelector(`[data-djr="pitch:${d.i}"]`); if (p) p.value = Math.round((rel - 1) * 1000);
    toast('Plato ' + 'AB'[d.i] + ' cuadrado a ' + (o.ana.ritmo.bpm * rateDe(o)).toFixed(1) + ' BPM');
  }
  /* los sliders se mueven solos cuando la mosca (o una mezcla) los usa */
  function moverSliders() {
    const act = document.activeElement, pon = (k, v) => el.querySelectorAll(`[data-djr="${k}"]`).forEach(r => { if (r !== act && Math.abs(+r.value - v) > 1.5) r.value = Math.round(v); });
    decks.forEach(d => {
      const eq = g => g < 0 ? g / .3 : g / .12;
      pon(`b:${d.i}`, eq(d.eqB.gain.value)); pon(`m:${d.i}`, eq(d.eqM.gain.value)); pon(`a:${d.i}`, eq(d.eqA.gain.value));
      pon(`vol:${d.i}`, d.fader.gain.value * 100);
      const hp = d.hp.frequency.value, lp = d.lp.frequency.value;
      pon(`filt:${d.i}`, hp > 12 ? Math.log(hp / 10) / Math.log(250) * 100 : lp < 21000 ? -Math.log(lp / 22000) / Math.log(200 / 22000) * 100 : 0);
    });
    if (animXf) { const d = decks[animXf.d], v = d.xf.gain.value > .5 ? (d.i ? 100 : -100) : 0; pon('xf', v); } else pon('xf', xfVal * 100);
  }
  function aplicarLayout() { if (!el) return; const dj = el.matches && el.matches('.dj') ? el : el.querySelector('.dj'); if (dj) dj.dataset.lay = String(setting('djLayout') || 1); syncBotones(); }
  function syncBotones() {
    if (!el) return;
    el.querySelectorAll('[data-dj=auto]').forEach(b => b.setAttribute('aria-pressed', String(auto)));
    el.querySelectorAll('[data-dj=mosca]').forEach(b => b.setAttribute('aria-pressed', String(!!setting('djMosca'))));
    const fd = decks.length ? deckFx() : null;
    el.querySelectorAll('[data-dj^="fx:"]').forEach(b => b.setAttribute('aria-pressed', String(!!(fd && fd.fx[b.dataset.dj.slice(3)]))));
    { const fd2 = decks.length ? deckFx() : null; el.querySelectorAll('[data-dj^="loop:"]').forEach(b => b.setAttribute('aria-pressed', String(!!(fd2 && fd2.loopB && +b.dataset.dj.slice(5) === fd2.loopB)))); }
    el.querySelectorAll('[data-dj^="dest:"]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.dj.slice(5) === destino)));
    el.querySelectorAll('[data-dj^="punto:"]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.dj.slice(6) === (setting('djPunto') || 'final'))));
    el.querySelectorAll('[data-dj^="ganas:"]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.dj.slice(6) === ganas())));
    el.querySelectorAll('[data-dj^="lay:"]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.dj.slice(4) === (setting('djLayout') || 1))));
    decks.forEach(d => el.querySelectorAll(`[data-dj="slip:${d.i}"]`).forEach(b => b.setAttribute('aria-pressed', String(d.slip === true))));
    el.querySelectorAll('[data-dj=nivelar]').forEach(b => b.setAttribute('aria-pressed', String(setting('djNivelar') !== false)));
    el.querySelectorAll('[data-dj=preescucha]').forEach(b => b.setAttribute('aria-pressed', String(setting('djPreescucha') !== false)));
    decks.forEach(d => { for (const k of ['V', 'D', 'B', 'O']) { const b = el.querySelector(`[data-dj="stem:${d.i}:${k}"]`); if (b) b.setAttribute('aria-pressed', String(!!d.stems[k])); } });
  }

  /* ondas */
  const COLB = [42, 110, 255], COLM = [255, 150, 40], COLA = [240, 240, 255];
  function ondaZoom(cv, d) {
    const D = devicePixelRatio || 1, W = Math.round(cv.clientWidth * D), H = Math.round(cv.clientHeight * D);
    if (W < 4 || H < 4) return;
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; cv._k = ''; }
    const a = d.ana, o = a && a.onda;
    /* si no se movió nada (pausa, plato vacío), no se vuelve a dibujar */
    const clave = [W, H, d.len, !!o, d.cargando, d.pista && d.pista.path, d.len && o ? seg(d).toFixed(3) : 0, rateDe(d), a && a.ritmo ? 1 : 0, d.puntoBar, d.punto, d.ensayo && d.ensayo.en, d.loopB, d.loopA, !!d.loopVis, !!plan, master].join('|');
    if (cv._k === clave) return; cv._k = clave;
    const x = cv.getContext('2d'); x.clearRect(0, 0, W, H);
    if (!d.len || !o) { x.fillStyle = 'rgba(255,255,255,.35)'; x.font = `${11 * D}px sans-serif`; x.textAlign = 'center'; x.fillText(d.cargando ? 'Cargando…' : d.pista ? 'Analizando…' : 'Plato ' + 'AB'[d.i] + ' vacío', W / 2, H / 2 + 4 * D); return; }
    const rate = rateDe(d), ventana = 7, pxs = W / ventana, t = seg(d), cx = W / 2, mid = H / 2;
    // cada columna = un trozo de la canción (más rápido = más canción por pixel)
    /* agrupado por color: 6 rellenos por cuadro en vez de 3 cambios de color por columna */
    const capas = [[COLB, .95], [COLM, .7], [COLA, .4]], arr = [o.lo, o.mi, o.hi];
    for (let ci = 0; ci < 3; ci++) for (let lado = 0; lado < 2; lado++) {
      const p = new Path2D(), f = capas[ci][1], v = arr[ci], a0 = lado ? Math.ceil(cx) : 0, a1 = lado ? W : Math.ceil(cx);
      for (let px = a0; px < a1; px++) {
        const s = t + (px - cx) / pxs * rate; if (s < 0) continue; const k = Math.floor(s * o.fps); if (k >= v.length) break;
        const h = v[k] / 255 * mid * f; if (h > .3) p.rect(px, mid - h, 1, h * 2);
      }
      x.fillStyle = `rgba(${capas[ci][0]},${lado ? 1 : .45})`; x.fill(p);
    }
    const r = a.ritmo;
    if (r) {
      const s0 = t - cx / pxs * rate, s1 = t + cx / pxs * rate;
      for (let k = Math.ceil((s0 - r.primer) / r.per); r.primer + k * r.per < s1; k++) {
        const s = r.primer + k * r.per, px = cx + (s - t) / rate * pxs, fuerte = ((k - r.off) % 4 + 4) % 4 === 0;
        const barN = Math.round((s - r.b0) / r.barra), frase = fuerte && barN % 8 === 0;
        x.fillStyle = frase ? 'rgba(255,60,60,.9)' : fuerte ? 'rgba(255,255,255,.75)' : 'rgba(255,255,255,.22)';
        x.fillRect(Math.round(px), 0, frase ? 2 * D : D, H);
        if (fuerte && H > 40 * D) { x.fillStyle = 'rgba(255,255,255,.55)'; x.font = `${8 * D}px sans-serif`; x.textAlign = 'left'; x.fillText(String(barN + 1), px + 2 * D, 9 * D); }
      }
      const marca = (bar, col, txt, arriba) => { const s = r.b0 + bar * r.barra, px = cx + (s - t) / rate * pxs; if (px < 0 || px > W) return; x.fillStyle = col; x.fillRect(px - D, 0, 3 * D, H); x.font = `bold ${8 * D}px sans-serif`; x.fillText(txt, px + 4 * D, arriba ? 20 * D : H - 4 * D); };
      if (r.secc && H > 30 * D) { const CS = ['90,140,255', '120,120,140', '255,170,60', '255,60,90', '80,220,200', '150,110,255']; for (let b = Math.max(0, Math.floor((s0 - r.b0) / r.barra)); b < r.nBar; b++) { const sa = r.b0 + b * r.barra; if (sa > s1) break; const xa = cx + (sa - t) / rate * pxs, xb = cx + (sa + r.barra - t) / rate * pxs, sc2 = r.secc[b]; x.fillStyle = `rgba(${CS[sc2]},.85)`; x.fillRect(xa, H - 3 * D, xb - xa - D, 3 * D); if (b === 0 || r.secc[b - 1] !== sc2) { x.fillStyle = `rgba(${CS[sc2]},1)`; x.font = `bold ${7 * D}px sans-serif`; x.textAlign = 'left'; x.fillText(SECC[sc2], Math.max(2 * D, xa + 2 * D), H - 5 * D); } } }
      const sal = d.puntoBar != null && d.puntoClave && d.puntoClave.startsWith(d.pista.path) ? Math.min(d.puntoBar, r.nBar) : r.salida; marca(sal, '#ff3a6a', d.punto === 'fin' ? 'FIN' : 'MEZCLA', true); if (d.ensayo && d !== decks[master] && !d.playing) marca(d.ensayo.en, '#4affb4', 'ENTRA', true); r.drops.forEach(b => marca(b, '#ffd23a', 'DROP'));
    }
    if (d.loopVis && r) { if (ctx.currentTime > d.loopVis.hasta) d.loopVis = null; else { const sa = d.loopVis.a / d.sr, sb = d.loopVis.b ? d.loopVis.b / d.sr : sa + r.per, xa = cx + (sa - t) / rate * pxs, xb = cx + (sb - t) / rate * pxs; x.fillStyle = 'rgba(255,79,216,.2)'; x.fillRect(xa, 0, xb - xa, H); x.fillStyle = '#ff4fd8'; x.fillRect(xa, 0, 2 * D, H); x.fillRect(xb - 2 * D, 0, 2 * D, H); x.font = `bold ${8 * D}px sans-serif`; x.textAlign = 'left'; x.fillText('🪰 LOOP', xa + 3 * D, 10 * D); } }
    if (d.loopB && d.loopA != null && r) { const sa = d.loopA / d.sr, sb = sa + d.loopB * r.per, xa = cx + (sa - t) / rate * pxs, xb = cx + (sb - t) / rate * pxs; x.fillStyle = 'rgba(255,210,58,.18)'; x.fillRect(xa, 0, xb - xa, H); x.fillStyle = '#ffd23a'; x.fillRect(xa, 0, 2 * D, H); x.fillRect(xb - 2 * D, 0, 2 * D, H); x.font = `bold ${8 * D}px sans-serif`; x.fillText('LOOP ' + (d.loopB < 1 ? '½' : d.loopB), xa + 4 * D, H - 4 * D); }
    if (plan && (plan.a === d.i || plan.de === d.i)) { x.fillStyle = 'rgba(80,255,180,.12)'; x.fillRect(0, 0, W, H); }
    x.fillStyle = '#fff'; x.fillRect(cx - D, 0, 2 * D, H);
    x.fillStyle = 'rgba(0,0,0,.5)'; x.fillRect(cx - 4 * D, 0, 8 * D, 3 * D);
  }
  function vista(cv, d) {
    const D = devicePixelRatio || 1, W = Math.round(cv.clientWidth * D), H = Math.round(cv.clientHeight * D);
    if (W < 4 || H < 4) return;
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; d.ovw = null; cv._k = ''; }
    const x = cv.getContext('2d'), a = d.ana, o = a && a.onda;
    const clave = [W, H, d.len, !!o, d.ovw && d.ovw.w, d.len ? Math.round(posAhora(d) / d.len * W) : 0, a && a.prog, d.puntoBar, d.ensayo && d.ensayo.en, d.playing, master].join('|');
    if (cv._k === clave) return; cv._k = clave;
    x.clearRect(0, 0, W, H);
    if (!d.len || !o) return;
    if (!d.ovw || d.ovw.w !== W) {
      const c = document.createElement('canvas'); c.width = W; c.height = H; const y = c.getContext('2d'), n = o.lo.length;
      for (let px = 0; px < W; px++) { const a0 = Math.floor(px / W * n), a1 = Math.max(a0 + 1, Math.floor((px + 1) / W * n)); let l = 0, m = 0, h = 0; for (let k = a0; k < a1; k++) { if (o.lo[k] > l) l = o.lo[k]; if (o.mi[k] > m) m = o.mi[k]; if (o.hi[k] > h) h = o.hi[k]; } l /= 255; m /= 255; h /= 255; y.fillStyle = `rgb(${COLB})`; y.fillRect(px, H * (1 - l), 1, H * l); y.fillStyle = `rgb(${COLM})`; y.fillRect(px, H * (1 - m * .75), 1, H * m * .75); y.fillStyle = `rgb(${COLA})`; y.fillRect(px, H * (1 - h * .45), 1, H * h * .45); }
      d.ovw = { w: W, img: c };
    }
    x.drawImage(d.ovw.img, 0, 0);
    const f = posAhora(d) / d.len; x.fillStyle = 'rgba(0,0,0,.45)'; x.fillRect(0, 0, f * W, H);
    const r = a.ritmo, dur = d.len / d.sr;
    if (r) { const sal = d.puntoBar != null && d.puntoClave && d.puntoClave.startsWith(d.pista.path) ? Math.min(d.puntoBar, r.nBar) : r.salida; const px = (r.b0 + sal * r.barra) / dur * W; x.fillStyle = '#ff3a6a'; x.fillRect(px, 0, 2 * D, H); }
    if (r && d.ensayo && d !== decks[master] && !d.playing) { const px = (r.b0 + d.ensayo.en * r.barra) / dur * W; x.fillStyle = '#4affb4'; x.fillRect(px, 0, 2 * D, H); }
    x.fillStyle = '#fff'; x.fillRect(f * W - D, 0, 2 * D, H);
    if (a.prog < 1 && !a.error) { x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(0, H - 4 * D, W, 4 * D); x.fillStyle = '#4affb4'; x.fillRect(0, H - 4 * D, W * a.prog, 4 * D); }
  }
  /* platos (jog wheels): un vinilo que gira con la canción (1 vuelta = 1.8 s, como 33⅓) */
  function dibujarPlato(cv, d) {
    if (!cv) return; const D = devicePixelRatio || 1, W = Math.round(cv.clientWidth * D); if (W < 10) return;
    if (cv.width !== W || cv.height !== W) { cv.width = W; cv.height = W; cv._k = ''; }
    const col = d.i ? '255,150,40' : '42,108,255', ang = d.len ? (seg(d) / 1.8) * Math.PI * 2 : 0, toc = arrastre && arrastre.d === d;
    const clave = W + '|' + ang.toFixed(3) + '|' + toc + '|' + d.playing + '|' + d.loopB; if (cv._k === clave) return; cv._k = clave;
    const x = cv.getContext('2d'), R = W / 2, c = R; x.clearRect(0, 0, W, W);
    x.beginPath(); x.arc(c, c, R - D, 0, Math.PI * 2); x.fillStyle = '#0a0a0e'; x.fill();
    x.lineWidth = 2 * D; x.strokeStyle = toc ? `rgba(${col},1)` : d.playing ? `rgba(${col},.55)` : '#2a3150'; x.stroke();
    x.strokeStyle = 'rgba(255,255,255,.05)'; x.lineWidth = D; for (let r = R * .42; r < R * .9; r += 3 * D) { x.beginPath(); x.arc(c, c, r, 0, Math.PI * 2); x.stroke(); }
    // marcas de la orilla (estroboscopio) que giran
    for (let k = 0; k < 36; k++) { const a = ang + k / 36 * Math.PI * 2; x.strokeStyle = k % 9 === 0 ? `rgba(${col},.9)` : 'rgba(255,255,255,.18)'; x.lineWidth = (k % 9 === 0 ? 2 : 1) * D; x.beginPath(); x.moveTo(c + Math.cos(a) * R * .86, c + Math.sin(a) * R * .86); x.lineTo(c + Math.cos(a) * R * .95, c + Math.sin(a) * R * .95); x.stroke(); }
    // etiqueta
    const g = x.createRadialGradient(c, c, 0, c, c, R * .36); g.addColorStop(0, `rgba(${col},1)`); g.addColorStop(1, `rgba(${col},.55)`);
    x.beginPath(); x.arc(c, c, R * .36, 0, Math.PI * 2); x.fillStyle = g; x.fill();
    x.save(); x.translate(c, c); x.rotate(ang); x.fillStyle = 'rgba(0,0,0,.65)'; x.font = `900 ${Math.round(R * .3)}px "Arial Black",Arial`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('AB'[d.i], 0, 0);
    x.fillStyle = '#fff'; x.fillRect(-D, -R * .95, 2 * D, R * .5); x.restore();
    x.beginPath(); x.arc(c, c, R * .04, 0, Math.PI * 2); x.fillStyle = '#ddd'; x.fill();
    if (d.loopB) { x.strokeStyle = 'rgba(255,210,58,.9)'; x.lineWidth = 3 * D; x.beginPath(); x.arc(c, c, R * .97, 0, Math.PI * 2); x.stroke(); }
  }
  let cuadros = 0;
  const txt = (s, v) => { const e = $q(s); if (e && e.textContent !== v) e.textContent = v; };
  function pintar() {
    if (!el || !decks.length) return;
    if (arrastre && arrastre.modo === 'empuje' && performance.now() - arrastre.ult > 90) { arrastre.d.P.get('rate').setTargetAtTime(arrastre.rate0, ctx.currentTime, .05); }
    if (arrastre && arrastre.sonaba && arrastre.modo !== 'empuje') { const d = arrastre.d, err = arrastre.meta - posProg(d); d.P.get('rate').setTargetAtTime(Math.max(-4, Math.min(4, err / (d.sr * .07))), ctx.currentTime, .012); }
    decks.forEach(d => {
      const L = 'AB'[d.i], a = d.ana, r = a && a.ritmo, rate = rateDe(d);
      ondaZoom($q(`.dj-zoom[data-d="${d.i}"]`), d); vista($q(`.dj-ovw[data-d="${d.i}"]`), d);
      txt(`[data-djt="mt:${d.i}"]`, d.pista ? d.pista.title : '—'); txt(`[data-djt="mb:${d.i}"]`, r ? (r.bpm * rate).toFixed(1) + ' · ' + (a.tono ? a.tono.camelot : '') : '');
      txt(`[data-djt="tit:${d.i}"]`, d.pista ? d.pista.title : 'Plato ' + L + ' — carga una canción');
      txt(`[data-djt="art:${d.i}"]`, d.pista ? d.pista.artist || '' : '');
      txt(`[data-djt="bpm:${d.i}"]`, r ? (r.bpm * rate).toFixed(1) : '—');
      txt(`[data-djt="pit:${d.i}"]`, (rate >= 1 ? '+' : '') + ((rate - 1) * 100).toFixed(1) + '%');
      txt(`[data-djt="key:${d.i}"]`, a && a.tono ? a.tono.camelot + ' · ' + a.tono.nombre : '—');
      const s = d.len ? seg(d) : 0, dur = d.len / d.sr || 0;
      txt(`[data-djt="t:${d.i}"]`, fmtT(s)); txt(`[data-djt="r:${d.i}"]`, '-' + fmtT(dur - s));
      const est = !d.pista ? '' : d.cargando ? 'Cargando…' : a && a.error ? 'Error al analizar' : !a ? '' : a.prog < .2 ? 'Midiendo el ritmo…' : a.prog < 1 ? 'Separando stems ' + Math.round(a.prog * 100) + '%' : d === decks[master] ? (d.playing ? 'AL AIRE' : 'En pausa') : duo && duo.o === d.i ? 'EN DÚO' : (plan ? 'Entrando…' : d.escucha ? '🎧 Escuchando en silencio' : d.playing ? 'Sonando' : d.ensayo ? 'Ensayada ✓' : 'Lista para entrar');
      txt(`[data-djt="est:${d.i}"]`, est);
      const deck = $q(`.dj-deck[data-d="${d.i}"]`); if (deck) { deck.classList.toggle('aire', d === decks[master] && d.playing); deck.classList.toggle('sonando', d.playing); }
      $qa(`[data-dj="play:${d.i}"]`).forEach(pb => { if (pb.classList.contains('on') !== d.playing) { pb.classList.toggle('on', d.playing); const u = pb.querySelector('use'); if (u) u.setAttribute('href', d.playing ? '#i-pause' : '#i-play'); } });
      // fase: 4 focos, se enciende el tiempo del compás
      const c = compasDe(d), focos = $qa(`.dj-fase[data-d="${d.i}"] i`);
      focos.forEach((f, k) => f.classList.toggle('on', !!(c && d.playing && ((c.beat - (r ? r.off : 0)) % 4 + 4) % 4 === k)));
      // nivel
      const vu = $q(`.dj-vu[data-d="${d.i}"] b`); if (vu) { const buf = d._vuBuf && d._vuBuf.length === d.an.fftSize ? d._vuBuf : (d._vuBuf = new Uint8Array(d.an.fftSize)); d.an.getByteTimeDomainData(buf); let m = 0; for (let k = 0; k < buf.length; k++) { const v = Math.abs(buf[k] - 128); if (v > m) m = v; } const nv = Math.round(Math.min(100, m / 128 * 140)); if (vu._v !== nv) { vu._v = nv; vu.style.clipPath = `inset(${100 - nv}% 0 0 0)`; } }
      syncStems(d);
      dibujarPlato($q(`.dj-plat[data-d="${d.i}"]`), d);
      txt(`[data-djt="jog:${d.i}"]`, arrastre && arrastre.d === d ? (arrastre.modo === 'empuje' ? 'empujando…' : 'scratch…') : d.playing ? (rate * 100).toFixed(1) + '%' : '');
    });
    // centro: estado de la mezcla (los textos que cambian sin parar se actualizan 6 veces por segundo: se leen igual y cuestan mucho menos)
    const M = decks[master], O = otro(), lento = (cuadros % 10) === 0;
    if (lento) {
    let info = '';
    if (plan) { const k = Math.max(0, (ctx.currentTime - plan.t0) / plan.barSeg); info = plan.t0 > ctx.currentTime ? `Mezcla en ${Math.ceil((plan.t0 - ctx.currentTime) / plan.barSeg)} compás · ${plan.est.nom}` : `${plan.est.nom} · compás ${Math.min(plan.L, Math.floor(k) + 1)}/${plan.L}`; }
    else if (performance.now() - avisoT < 5000 && aviso) info = aviso;
    else if (duo) info = `${moscaOn() ? '🪰 Dúo con la mosca' : 'Dúo'}${duo.bloqueo ? ' · fase fija' : ''}. Mezcla tú · MEZCLAR YA: ${moscaOn() ? 'ella' : 'el DJ'} termina`;
    else if (O.escucha && O.pista && O.ensayo) { const c = compasDe(M), fal = Math.max(0, O.ensayo.s - (c ? c.bar : 0)); info = `${moscaOn() ? '🪰' : ''}🎧 Escucho «${O.pista.title}» en silencio${O.escucha.err != null ? ` · cuadrada ±${Math.round(O.escucha.err)} ms` : ''} · entra en ${fal} compases con ${O.ensayo.est.nom.toLowerCase()}`; }
    else if (auto && M.playing && O.ensayo && O.pista) { const e = O.ensayo, c = compasDe(M), fal = Math.max(0, e.s - (c ? c.bar : 0)); info = `${moscaOn() ? '🪰 ' : ''}Llevo ${(O.ensayoN || e.n).toLocaleString('es-MX')} mezclas ensayadas en silencio: en ${fal} compases entra «${O.pista.title}» desde su compás ${e.en + 1} · ${e.est.nom}, ${e.L} compases${e.remate && e.remate.id !== 'nada' ? ' + ' + e.remate.nom : ''}${e.ext ? ` · extiende la canción repitiendo los compases ${e.ext.P + 1}–${e.ext.P + 8}` : ''}${e.dropFin ? ' · su drop cae justo al terminar' : ''}${e.motivo ? ' · ' + e.motivo : ''}`; }
    else if (auto && M.playing && M.ana && M.ana.ritmo && O.ana && O.ana.ritmo) { const c = compasDe(M); const pb = puntoDe(M), fal = Math.max(0, (pb ?? M.ana.ritmo.salida) - (c ? c.bar : 0)); info = M.punto === 'fin' ? `Siguiente: «${O.pista.title}» al terminar esta` : `Siguiente: «${O.pista.title}» en ~${fal} compases (${PUNTO_N[M.punto] || ''})`; }
    else if (auto && M.playing && O.pista) info = `Preparando «${O.pista.title}»…`;
    else if (!M.pista) info = 'Pulsa ▶ para empezar con tu música';
    else info = auto ? 'DJ automático' : 'Modo manual';
    txt('[data-djt=info]', info); txt('[data-djt=infoG]', info);
    txt('[data-djt=moscaG]', moscaOn() && historialMosca.length ? '🪰 Hizo: ' + historialMosca.join(' · ') : '');
    { const v = setting('djAmp') || 100, red = lim ? -lim.reduction : 0; txt('[data-djt=amp]', v + '%'); txt('[data-djt=nivel]', setting('djNivelar') !== false && Math.abs(nivelDb) > .3 ? `${moscaOn() ? '🪰' : ''}${nivelDb > 0 ? '+' : ''}${nivelDb.toFixed(1)} dB` : ''); const li = $q('[data-djt=lim]'); if (li) li.classList.toggle('on', red > 1); }
    txt('[data-djt=mosca4]', moscaOn() && historialMosca.length ? 'Hizo: ' + historialMosca.join(' · ') : '');
    txt('[data-djt=master]', M.ana && M.ana.ritmo ? (M.ana.ritmo.bpm * rateDe(M)).toFixed(1) + ' BPM' : '— BPM');
    }
    if ((++cuadros % 12) === 0) syncBotones();
    if ((cuadros % 3) === 0) moverSliders();
    // mosca
    { const grande = (setting('djLayout') || 1) === 4, mc = grande ? $q('.dj-gmosca') : $q('.dj-mosca canvas'); if (mc && (!grande || moscaOn())) Mosca.dibujar(mc); }   /* en pantalla grande la mosca acompaña, transparente */
    if (!lento) return;
    const dd = Mosca.decision(), es = Mosca.estado, inf = Mosca.info;
    txt('[data-djt=mosca1]', !moscaOn() ? 'Préndela con el botón 🪰 MODO MOSCA' : !inf ? 'Despertando…' : `${inf.neuronas.toLocaleString('es-MX')} neuronas · ${inf.sinapsis.toLocaleString('es-MX')} sinapsis · ${es ? Math.round(es.pasosS) : 0} pasos/s`);
    { let top = -1, tv = 0; if (dd && dd.trucos) dd.trucos.forEach((v, k) => { if (v > tv) { tv = v; top = k; } }); txt('[data-djt=mosca2]', moscaOn() && dd ? `${dd.sonando ? '💤 Soñando y repasando · ' : ''}🏆 ${dd.premios} premios · Felicidad ${Math.round(Math.max(0, dd.felicidad) * 100)}% · Avanzar ${Math.round(dd.avanzar * 100)}%${top >= 0 && tv > .2 ? ' · Quiere: ' + TRUCOS[top].nom.toLowerCase() : ''}` : ''); }
    txt('[data-djt=mosca3]', moscaOn() && dd ? `Brújula → ${ESTILOS[Math.floor(dd.rumbo * 8) % 8].nom} · Gusto ${dd.valencia >= 0 ? '+' : ''}${dd.valencia.toFixed(2)}` : '');
  }
  function syncStems(d) { for (const k of ['V', 'D', 'B', 'O']) { const b = el.querySelector(`[data-dj="stem:${d.i}:${k}"]`); if (b) { b.classList.toggle('dis', !(d.ana && d.ana.mascaras)); } } }

  /* ---------------- encender y apagar el tema ---------------- */
  async function activar(raiz) {
    if (activo && solo) { solo = false; auto = setting('djAuto') !== false; }   /* venía del AutoMix: ahora manda el tema DJ */
    if (activo) { if (!!setting('djMosca') !== Mosca.activa) Mosca.activar(!!setting('djMosca')); montar(raiz); return; }
    auto = setting('djAuto') !== false;
    const venia = Player.source === 'local' && !Engine.paused && Player.actual >= 0 ? { i: Player.actual, t: Engine.time } : null;
    activo = true;
    Engine.pause(); Engine.melody(false);
    await preparar();
    if (setting('djMosca')) Mosca.activar(true);
    montar(raiz);
    clearInterval(reloj); reloj = setInterval(() => { ciclo().catch(e => console.warn('DJ:', e)); sentir(); try { nivelar(); volumenParejo(); } catch (e) {} }, 40);
    if (venia && !decks[master].pista) {   // la canción que sonaba sigue en el plato A, en el mismo punto
      master = 0; await cargar(decks[0], venia.i); await esperar(() => decks[0].ana && decks[0].ana.ritmo, 8000);
      if (activo) tocarDeck(decks[0], null, Math.round(venia.t * decks[0].sr));
    }
    App.emit('change');
  }
  function desactivar() {
    if (!activo) return;
    const M = decks[master], seguir = M && M.playing && M.pista ? { i: M.pista.idx, t: seg(M) } : null;
    activo = false; solo = false; clearInterval(reloj); cancelAnimationFrame(raf); el = null;
    plan = null;
    decks.forEach(d => { d.nodo.port.postMessage({ cmd: 'unload' }); d.playing = false; d.pista = null; d.len = 0; d.ana = null; resetDeck(d); });
    Mosca.activar(false);
    if (seguir) { Player.playIndex(seguir.i); Engine.el.addEventListener('loadedmetadata', () => Engine.seek(seguir.t), { once: true }); }
    App.emit('change');
  }

  /* ---------------- lo que ve el resto del reproductor ---------------- */
  function ahora() {
    const M = decks[master] || {}, p = M.pista;
    return { title: p ? p.title : 'DJ Xtreme', artist: p ? p.artist || '' : 'Carga tu música', album: '', playing: !!M.playing, status: M.playing ? 'DJ · al aire' : p ? 'En pausa' : 'Detenido', pos: M.len ? seg(M) : 0, dur: M.len ? M.len / M.sr : 0, index: p ? p.idx : -1, path: p ? p.path : '' };
  }
  /* ---------------- AutoMix: el DJ Mosca desde cualquier otro tema ---------------- */
  async function automix(on) {
    if (!on) { if (activo && solo) desactivar(); return; }
    if (activo) { solo = true; el = null; cancelAnimationFrame(raf); auto = true; Mosca.activar(true); return; }
    solo = true; const p = activar(null); auto = true; Mosca.activar(true); await p;
    if (activo && solo) { auto = true; Mosca.activar(true); }
  }
  function mezclarAhora() {
    if (!activo || !decks.length) return;
    const M = decks[master];
    if (!M.playing) { toggle(); return; }
    if (plan) return toast('🪰 Ya está mezclando…');
    tocoUsuario(null, 'ya');
    if (duo) terminarDuo(); else mezclarYa();
    App.emit('change');
  }
  async function toggle() {
    await preparar();
    const M = decks[master];
    if (!M.pista) { const L = Player.lista; if (!L.length) return toast('Agrega canciones a la lista para mezclar'); const i = Player.actual >= 0 ? Player.actual : (Player.seleccion[0] ?? 0); await cargar(M, i, { tocar: true }); return; }
    if (M.playing) { pausarSuave(M); const O = otro(); if (O.playing) pausarSuave(O); plan = null; setTimeout(() => resetDeck(O), 320); }
    else { entrarSuave(M); tocarDeck(M); }
  }
  return {
    ESTILOS, activar, desactivar, ahora, toggle, automix, mezclarAhora,
    get solo() { return solo; }, get mezclando() { return !!(plan || duo); }, get aviso() { return { txt: aviso, t: avisoT }; },
    play: () => { if (!decks.length || !decks[master].playing) toggle(); },
    pause: () => { if (decks.length && decks[master].playing) toggle(); },
    siguiente: auto2 => { if (!decks.length) return; if (!auto2) tocoUsuario(null, 'saltar'); if (!auto2 && moscaOn() && ultimaEntrada && performance.now() - ultimoInicio < 25000) Mosca.premioEstilo('entra:' + ultimaEntrada, -.6); { const M = decks[master], c = compasDe(M); if (!auto2 && M.puntoMosca && c && c.bar < (M.puntoBar || 0)) { Mosca.premioPunto(M.punto, -.5); const antes = { mitad: 'inicio', final: 'mitad', fin: 'final' }[M.punto]; if (antes) Mosca.premioPunto(antes, .35); } } if (!auto2 && moscaOn() && decks[master].olio && performance.now() - ultimoInicio < 40000) Mosca.premio(decks[master].olio.path, -1); mezclarYa(); },
    anterior: () => { const M = decks[master]; if (M && M.len) buscarDeck(M, primerTiempo(M)); },
    detener: () => { decks.forEach(d => { if (d.len) { pausarDeck(d); buscarDeck(d, primerTiempo(d)); } }); plan = null; },
    irA: f => { const M = decks[master]; if (M && M.len) buscarDeck(M, Math.round(alTiempo(M, f * M.len / M.sr) * M.sr)); },
    saltar: s => { const M = decks[master]; if (M && M.len) buscarDeck(M, Math.round(alTiempo(M, seg(M) + s) * M.sr)); },
    cargarIndice: async i => {
      await preparar(); const M = decks[master], O = otro();
      if (!M.pista || !M.playing) { if (M.playing) pausarDeck(M); await cargar(M, i, { tocar: true }); return; }
      if (plan) return toast('Espera a que termine la mezcla');
      if (duo) { const vieja = decks[duo.o]; duo = null; pausarDeck(vieja); resetDeck(vieja); }
      if (await cargar(O, i)) entrarDuo(O, 0);
    },
    get activo() { return activo; }, get sonando() { return !!(decks.length && decks.some(d => d.playing)); },
    _debug: () => ({ master, duo: duo && { o: duo.o, est: duo.est.id, bloqueo: duo.bloqueo, rel: duo.rel }, plan: plan && { est: plan.est.id, L: plan.L, t0: plan.t0, now: ctx.currentTime, rateO: plan.rateO }, decks: decks.map(d => ({ pista: d.pista && d.pista.title, playing: d.playing, pos: d.len ? seg(d).toFixed(2) : 0, rate: rateDe(d), bpm: d.ana && d.ana.ritmo && d.ana.ritmo.bpm, key: d.ana && d.ana.tono && d.ana.tono.camelot, prog: d.ana && d.ana.prog, masks: !!(d.ana && d.ana.mascaras), compas: compasDe(d) })), mosca: Mosca.decision(), aviso }),
    _vol: () => ({ solapeDb: +solapeDb.toFixed(2), red: lim ? +(-lim.reduction).toFixed(2) : null, nivelDb: +nivelDb.toFixed(2), Lbus: Lbus && +Lbus.toFixed(1), Lref: Lref && +Lref.toFixed(1), d: decks.map(d => ({ loud: d.loud && +d.loud.toFixed(1), ajuste: +d.ajuste.toFixed(2), trim: +d.trimDb.toFixed(1) })) }),
    _ensayo: () => { const O = otro(); return O.ensayo ? { s: O.ensayo.s, en: O.ensayo.en, est: O.ensayo.est.id, L: O.ensayo.L, ext: O.ensayo.ext, n: O.ensayoN } : null; },
    _probarExt: () => { const M = decks[master], O = otro(), r = M.ana.ritmo, c = compasDe(M), P = Math.floor((r.nBar - 9) / 4) * 4, s2 = c.bar + 2; O.ensayo = { s: s2, en: 0, est: ESTILOS[0], L: 16, ext: { P, veces: 2 }, remate: REMATES[0], dropFin: false, choque: 0, sc: 9, n: 1 }; O.ensayoClave = 'x'; return planear(s2) ? { s2, P, nBar: r.nBar } : 'no'; },
    _oido: () => { const M = decks[master], O = otro(); if (!M.len || !O.len) return null; const cl = desfaseContenido(M, O, seg(M), seg(O), rateDe(M), rateDe(O)); return { lagMs: cl && +(cl.seg * 1000).toFixed(1), cal: cl && +cl.calidad.toFixed(2), offGrid: +((O.offGrid || 0) * 1000).toFixed(1), esc: !!O.escucha }; },
    _correrRejilla: ms => { const O = otro(); if (!O.ana || !O.ana.ritmo) return 'no'; O.ana.ritmo.primer += ms / 1000; O.ana.ritmo.b0 += ms / 1000; return 'ok'; },
    _forzar: id => mezclarYa(ESTILOS.find(e => e.id === id)),
    _cargarOtro: async i => { const O = otro(); if (O.playing) return 'sonando'; await cargar(O, i); return O.pista && O.pista.title; },
    _entradas: () => { const O = otro(); return O && O.ana && O.ana.ritmo ? { nBar: O.ana.ritmo.nBar, partes: (O.ana.ritmo.partes || []).map(p => p.t + ':' + p.a + '-' + p.b).join(' '), drops: O.ana.ritmo.drops, puntos: puntosEntrada(O).map(q => q.tipo + '@' + q.en) } : null; },
    _sorteoYa: n => { const M = decks[master], O = otro(), c = compasDe(M), r = {}; for (let k = 0; k < n; k++) { const q = elegirEntradaYa(M, O, c, 8); r[q.tipo + '@' + q.en] = (r[q.tipo + '@' + q.en] || 0) + 1; } return r; },
    _plan: () => plan ? { enBar: plan.enBar, enTipo: plan.enTipo, est: plan.est.id, empezarEn: plan.empezarEn } : null,
    _ensayo: () => { const O = otro(); return O && O.ensayo ? { s: O.ensayo.s, en: O.ensayo.en, enTipo: O.ensayo.enTipo, est: O.ensayo.est.id, motivo: O.ensayo.motivo } : null; },
    _truco: id => { const M = decks[master], x = contexto(M), T = TRUCOS.find(t => t.id === id); if (!x || !T) return 'no'; const r = T.hacer(M, x); registrar(T.id === 'improvisa' ? 'Improvisa: ' + improvisado : T.nom); return r; },
    _coreo: () => { const co = { V: [.75, 1], D: [0, .5], O: [.5, .75], B: [.5, .5] }; return mezclarYa({ id: 'coreo', largo: 8, coreo: co, nom: nombreCoreo(co) }); },
    _nivel: () => { if (!anM) return 0; const b = new Float32Array(anM.fftSize); anM.getFloatTimeDomainData(b); let s = 0; for (const v of b) s += v * v; return Math.sqrt(s / b.length); },
    _decks: () => decks, _ctx: () => ctx
  };
})();
