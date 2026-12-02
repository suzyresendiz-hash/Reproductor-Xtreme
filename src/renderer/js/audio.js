'use strict';
/* =============================================================================
   Motor de sonido: archivo -> preamplificación -> ecualizador de 10 bandas
   -> analizador (visualizador) -> volumen -> altavoces.
   También: melodía generada (lista vacía) y captura del sonido del sistema
   para que el visualizador reaccione a Spotify.
============================================================================= */
const Engine = (() => {
  const BANDS = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
  const el = document.createElement('audio');
  el.preload = 'auto';
  el.crossOrigin = 'anonymous';
  let ctx, pre, filters = [], analyser, master, melBus, src;
  let eqOn = true, gains = new Array(10).fill(0), preDb = 0, vol = .7, muted = false;

  function init() {
    if (ctx) return;
    ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'playback' });
    src = ctx.createMediaElementSource(el);
    pre = ctx.createGain();
    melBus = ctx.createGain(); melBus.gain.value = .9;
    filters = BANDS.map((f, i) => {
      const b = ctx.createBiquadFilter();
      b.type = i === 0 ? 'lowshelf' : i === BANDS.length - 1 ? 'highshelf' : 'peaking';
      b.frequency.value = f; b.Q.value = 1.1; b.gain.value = 0;
      return b;
    });
    analyser = ctx.createAnalyser(); analyser.fftSize = 2048; analyser.smoothingTimeConstant = .78;
    master = ctx.createGain();
    src.connect(pre); melBus.connect(pre);
    let n = pre; filters.forEach(f => { n.connect(f); n = f; });
    n.connect(analyser); analyser.connect(master); master.connect(ctx.destination);
    applyEq(); applyVol();
  }
  const resume = () => { init(); if (ctx.state === 'suspended') ctx.resume(); };

  function applyEq() {
    if (!ctx) return;
    const t = ctx.currentTime;
    filters.forEach((f, i) => f.gain.setTargetAtTime(eqOn ? gains[i] : 0, t, .02));
    pre.gain.setTargetAtTime(eqOn ? Math.pow(10, preDb / 20) : 1, t, .02);
  }
  function applyVol() {
    if (!ctx) return;
    // curva cuadrática: el deslizador se siente natural al oído
    master.gain.setTargetAtTime(muted ? 0 : vol * vol, ctx.currentTime, .02);
  }

  /* ---------- Melodía generada (cuando la lista está vacía) ---------- */
  let melT = null, melStep = 0, melOn = false;
  const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];
  const PROG = [[0, 4, 7], [-3, 0, 4], [-7, -3, 0], [-5, -1, 2]];
  function nota(freq, t, dur, type, g) {
    const o = ctx.createOscillator(), a = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + .02); a.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(a); a.connect(melBus); o.start(t); o.stop(t + dur + .05);
  }
  const hz = semi => 261.63 * Math.pow(2, semi / 12);
  function melTick() {
    const beat = .26, t0 = ctx.currentTime + .05;
    for (let k = 0; k < 4; k++) {
      const t = t0 + k * beat, step = melStep++, chord = PROG[Math.floor(step / 16) % PROG.length];
      if (step % 16 === 0) chord.forEach(c => nota(hz(c - 12), t, beat * 15, 'sine', .07));
      if (step % 4 === 0) nota(hz(chord[0] - 24), t, beat * 3.5, 'triangle', .22);
      if (Math.random() < .78) {
        const s = SCALE[(Math.floor(Math.random() * 7) + (step % 8 < 4 ? 0 : 3)) % SCALE.length] + chord[0];
        nota(hz(s), t, beat * (Math.random() < .3 ? 3 : 1.6), 'triangle', .12);
      }
      if (step % 2 === 1) nota(8000, t, .03, 'square', .012);
    }
  }
  function melody(on) {
    resume();
    if (on === melOn) return;
    melOn = on; clearInterval(melT);
    if (on) { melStep = 0; melTick(); melT = setInterval(melTick, 4 * 260); }
  }

  /* ---------- Sonido del sistema (para Spotify) ---------- */
  let loopStream = null, loopAn = null, loopTried = false, loopPromise = null;
  let reintento = 0, loopError = '';
  // si Windows no contesta en 8 s, se toma como falla (y se reintenta) en vez de quedarse esperando para siempre
  const conLimite = p => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('sin respuesta')), 8000))]).then(st => st, e => { p.then(x => x && x.getTracks().forEach(t => t.stop()), () => {}); throw e; });
  async function startLoop() {
    if (loopAn) return true;
    if (loopPromise) return loopPromise;
    loopPromise = (async () => {
      resume();
      try {
        // 1) captura de escritorio de Electron: el sonido de Windows sin pedir un clic y con video mínimo (1x1, 1 cuadro/s)
        // 2) si no se puede, getDisplayMedia (Chromium sólo lo deja justo después de un clic)
        let s = null;
        try {
          s = await conLimite(navigator.mediaDevices.getUserMedia({
            audio: { mandatory: { chromeMediaSource: 'desktop' } },
            video: { mandatory: { chromeMediaSource: 'desktop', maxWidth: 1, maxHeight: 1, maxFrameRate: 1 } }
          }));
        } catch (e1) { s = await conLimite(navigator.mediaDevices.getDisplayMedia({ video: true, audio: true })); }
        s.getVideoTracks().forEach(t => t.stop());
        if (!s.getAudioTracks().length) throw new Error('sin audio');
        loopStream = s;
        const node = ctx.createMediaStreamSource(new MediaStream(s.getAudioTracks()));
        loopAn = ctx.createAnalyser(); loopAn.fftSize = 2048; loopAn.smoothingTimeConstant = .78;
        node.connect(loopAn);   // solo se analiza; no se vuelve a reproducir
        s.getAudioTracks()[0].addEventListener('ended', stopLoop);
        return true;
      } catch (e) { loopTried = true; loopError = (e && (e.name + ': ' + e.message)) || 'desconocido'; console.warn('Captura de sonido:', loopError); clearTimeout(reintento); reintento = setTimeout(() => { if (window.Player && Player.source === 'spotify' && window.setting && setting('loop') !== false) { loopTried = false; startLoop(); } }, 15000); return false; }
      finally { loopPromise = null; }
    })();
    return loopPromise;
  }
  function stopLoop() {
    if (loopStream) loopStream.getTracks().forEach(t => t.stop());
    loopStream = null; loopAn = null;
  }

  return {
    BANDS, el, init, resume,
    load(url) { resume(); el.src = url; el.load(); },
    play() { resume(); return el.play(); },
    pause() { el.pause(); },
    stop() { el.pause(); try { el.currentTime = 0; } catch (e) {} },
    seek(t) { if (isFinite(el.duration)) el.currentTime = clamp(t, 0, el.duration - .05); },
    get time() { return el.currentTime || 0; },
    get duration() { return isFinite(el.duration) ? el.duration : 0; },
    get paused() { return el.paused; },
    get hasSrc() { return !!el.getAttribute('src'); },
    unload() { el.pause(); el.removeAttribute('src'); el.load(); },
    setVolume(v) { vol = clamp(v, 0, 1); applyVol(); },
    setMuted(m) { muted = !!m; applyVol(); },
    setBand(i, db) { gains[i] = db; applyEq(); },
    setBands(arr) { gains = arr.slice(); applyEq(); },
    setPre(db) { preDb = db; applyEq(); },
    setEqOn(on) { eqOn = !!on; applyEq(); },
    melody, get melodyOn() { return melOn; },
    startLoop, stopLoop, get loopActive() { return !!loopAn; }, get loopError() { return loopAn ? '' : loopError; }, get loopFailed() { return loopTried && !loopAn; },
    analyser(useLoop) { init(); return useLoop && loopAn ? loopAn : analyser; },
    get ctx() { return ctx; },
    /* entrada del ecualizador (el DJ conecta aquí su mezcla: pasa por el ecualizador, el visualizador y el volumen) */
    entrada() { init(); return pre; },
    /* bus de efectos (motores de las naves…): pasa por el volumen general pero no por el ecualizador ni el visualizador */
    sfx() { init(); if (!this._sfx) { this._sfx = ctx.createGain(); this._sfx.connect(master); } return this._sfx; }
  };
})();
