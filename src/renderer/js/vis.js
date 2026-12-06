'use strict';
/* =============================================================================
   Visualizador. Dibuja en todos los <canvas data-vis> del tema visible.
   Atributos opcionales: data-vis-type (barras|espectro|onda|circulo|puntos|matriz),
   data-vis-n (número de barras), data-vis-colors="#a|#b|#c", data-vis-mono (un color).
   Con tu música usa el sonido real; con Spotify, el sonido del equipo o una animación.
============================================================================= */
const Vis = (() => {
  const FIXED = { verde: ['#22ee44', '#aaff66', '#ffffff'], azul: ['#2266ff', '#55ccff', '#ffffff'], naranja: ['#ff5500', '#ffcc33', '#ffffff'] };
  let freq = new Uint8Array(1024), wave = new Uint8Array(2048);
  let themeCols = ['#3f3', '#ff3', '#fff'], coverCols = null, live = false;
  const memo = new WeakMap();

  function readTheme() {
    const cs = getComputedStyle(document.documentElement);
    themeCols = ['--v1', '--v2', '--v3'].map(v => cs.getPropertyValue(v).trim() || '#fff');
  }
  function colors(cv) {
    if (cv.dataset.visColors) return cv.dataset.visColors.split('|');
    const m = setting('vc');
    if (m === 'tema') return themeCols;
    if (m === 'portada') return coverCols || themeCols;
    return FIXED[m] || themeCols;
  }
  /* Medidas de cada lienzo: las avisa un ResizeObserver cuando cambian. Antes se preguntaban en cada cuadro
     (getBoundingClientRect, offsetParent, clientWidth, getComputedStyle) y cada pregunta obligaba al navegador
     a recalcular el diseño de TODA la ventana si algo había cambiado; con Spotify sonando la interfaz cambia
     varias veces por segundo y ese recálculo, con listas grandes, costaba cientos de milisegundos por cuadro. */
  const tamCv = new WeakMap(); let medidasVer = 0;
  const ro = new ResizeObserver(es => { for (const e of es) { const b = e.contentBoxSize && e.contentBoxSize[0]; const w = b ? b.inlineSize : e.contentRect.width, h = b ? b.blockSize : e.contentRect.height; tamCv.set(e.target, { w, h, ver: w > 0 && h > 0 }); } medidasVer++; });
  const vistos = new WeakSet();
  function medidas(cv) {
    if (!vistos.has(cv)) { vistos.add(cv); ro.observe(cv); const r = cv.getBoundingClientRect(); tamCv.set(cv, { w: r.width, h: r.height, ver: r.width > 0 && r.height > 0 }); }
    return tamCv.get(cv);
  }
  function fit(cv) {
    const r = medidas(cv), d = Math.min(2, (window.devicePixelRatio || 1));
    const w = Math.max(1, Math.round(r.w * d)), h = Math.max(1, Math.round(r.h * d));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    return [w, h, d];
  }

  /* ---------- Datos ---------- */
  function synth(now, posMs, playing) {
    const bpm = 118, beat = (posMs / 1000) * bpm / 60, ph = beat % 1;
    const kick = playing ? Math.pow(1 - ph, 3) : 0, snare = playing ? Math.pow(1 - ((beat + .5) % 1), 6) * .6 : 0, t = now / 1000;
    for (let i = 0; i < freq.length; i++) {
      const x = i / freq.length, tilt = Math.pow(1 - x, 1.6);
      const n = .55 + .45 * Math.sin(i * .37 + t * 3.1) * Math.sin(i * .11 - t * 1.7) + .25 * Math.sin(i * 1.3 + t * 9);
      freq[i] = clamp(((tilt * (.45 + .55 * n) + (x < .08 ? kick * .7 : 0) + (x > .2 && x < .5 ? snare * .4 : 0)) * (playing ? 1 : 0)) * 230, 0, 255);
    }
    for (let i = 0; i < wave.length; i++) {
      const a = playing ? .35 + kick * .5 : 0;
      wave[i] = 128 + 127 * a * (Math.sin(i / 18 + t * 8) * .6 + Math.sin(i / 5.3 - t * 13) * .3 + Math.sin(i / 2.1 + t * 21) * .1);
    }
  }
  function sample(now) {
    const st = Player.visState();
    if (st.mode === 'spotify' && !Engine.loopActive) { synth(now, st.posMs, st.playing); return st.playing; }
    if (st.mode === 'idle') { freq.fill(0); wave.fill(128); return false; }
    const an = Engine.analyser(st.mode === 'spotify');
    if (freq.length !== an.frequencyBinCount) freq = new Uint8Array(an.frequencyBinCount);
    if (wave.length !== an.fftSize) wave = new Uint8Array(an.fftSize);
    an.getByteFrequencyData(freq); an.getByteTimeDomainData(wave);
    return true;
  }
  function bands(n) {
    const sr = (Engine.ctx && Engine.ctx.sampleRate) || 48000, nyq = sr / 2, out = new Array(n);
    const lo = Math.log(32), hi = Math.log(15000);
    for (let i = 0; i < n; i++) {
      const f0 = Math.exp(lo + (hi - lo) * i / n), f1 = Math.exp(lo + (hi - lo) * (i + 1) / n);
      const a = Math.floor(f0 / nyq * freq.length), b = Math.max(a + 1, Math.floor(f1 / nyq * freq.length));
      let s = 0, m = 0; for (let k = a; k < b && k < freq.length; k++) { s += freq[k]; m = Math.max(m, freq[k]); }
      out[i] = (s / Math.max(1, b - a) * .5 + m * .5) / 255;
    }
    return out;
  }

  /* ---------- Estilos ---------- */
  const rainbow = (i, n, l) => `hsl(${Math.round(i / n * 300)},95%,${l || 58}%)`;
  function grad(x, y0, y1, c) { const g = x.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, c[2]); g.addColorStop(.3, c[1]); g.addColorStop(1, c[0]); return g; }
  function barras(cv, x, w, h, d, c) {
    const m = memo.get(cv) || {}; memo.set(cv, m);
    const n = +cv.dataset.visN || clamp(Math.floor(w / (11 * d)), 8, 96);
    const gap = Math.max(1, Math.round(w / n * .22)), bw = w / n - gap, v = bands(n);
    if (!m.peaks || m.peaks.length !== n) m.peaks = new Array(n).fill(0);
    const rb = !cv.dataset.visColors && setting('vc') === 'arcoiris', mono = cv.dataset.visMono != null;
    let any = false;
    for (let i = 0; i < n; i++) {
      const bh = Math.max(live ? 1.5 * d : 0, v[i] * h * .94), bx = i * (bw + gap) + gap / 2;
      x.fillStyle = rb ? rainbow(i, n) : mono ? c[0] : grad(x, h * .06, h, c);
      if (bh > 0) x.fillRect(bx, h - bh, bw, bh);
      m.peaks[i] = Math.max(m.peaks[i] - h * .01, bh);
      if (m.peaks[i] >= 1) { any = true; x.fillStyle = rb ? rainbow(i, n, 80) : mono ? c[0] : c[2]; x.fillRect(bx, h - m.peaks[i] - 2.5 * d, bw, 1.5 * d); }
    }
    return any;
  }
  function matriz(cv, x, w, h, d, c) {          // barras hechas de cuadritos (LCD)
    const n = +cv.dataset.visN || clamp(Math.floor(w / (9 * d)), 8, 40), rows = clamp(Math.floor(h / (5 * d)), 4, 24);
    const cw = w / n, ch = h / rows, v = bands(n);
    for (let i = 0; i < n; i++) {
      const lit = Math.round(v[i] * rows);
      for (let r = 0; r < rows; r++) {
        const on = r < lit;
        x.fillStyle = on ? (r > rows * .8 ? c[2] : r > rows * .55 ? c[1] : c[0]) : 'rgba(127,127,127,.12)';
        x.fillRect(i * cw + 1, h - (r + 1) * ch + 1, cw - 2, ch - 2);
      }
    }
    return true;
  }
  function espectro(cv, x, w, h, d, c) {
    const m = memo.get(cv) || {}; memo.set(cv, m);
    const n = 96, v = bands(n);
    if (!m.s) m.s = new Float32Array(n);
    for (let i = 0; i < n; i++) m.s[i] = m.s[i] * .55 + v[i] * .45;
    x.beginPath(); x.moveTo(0, h);
    for (let i = 0; i < n; i++) {
      const X = i / (n - 1) * w, Y = h - m.s[i] * h * .9;
      if (!i) x.lineTo(X, Y); else { const pX = (i - 1) / (n - 1) * w, pY = h - m.s[i - 1] * h * .9; x.quadraticCurveTo(pX, pY, (pX + X) / 2, (pY + Y) / 2); }
    }
    x.lineTo(w, h); x.closePath();
    if (!cv.dataset.visColors && setting('vc') === 'arcoiris') { const g = x.createLinearGradient(0, 0, w, 0); for (let k = 0; k <= 6; k++) g.addColorStop(k / 6, rainbow(k, 6)); x.fillStyle = g; }
    else x.fillStyle = grad(x, 0, h, c);
    x.globalAlpha = .55; x.fill(); x.globalAlpha = 1; x.lineWidth = 2 * d; x.strokeStyle = c[2]; x.stroke();
    return true;
  }
  function onda(cv, x, w, h, d, c) {
    x.lineWidth = Math.max(1.5, 2 * d); x.lineJoin = 'round';
    if (cv.dataset.visMono == null) { x.shadowColor = c[0]; x.shadowBlur = 8 * d; }
    x.strokeStyle = !cv.dataset.visColors && setting('vc') === 'arcoiris' ? (() => { const g = x.createLinearGradient(0, 0, w, 0); for (let k = 0; k <= 6; k++) g.addColorStop(k / 6, rainbow(k, 6)); return g; })() : c[0];
    const step = Math.max(1, Math.floor(wave.length / w * 2));
    x.beginPath();
    for (let i = 0; i < wave.length; i += step) { const X = i / wave.length * w, Y = h / 2 + (wave[i] - 128) / 128 * h * .44; i ? x.lineTo(X, Y) : x.moveTo(X, Y); }
    x.stroke(); x.shadowBlur = 0;
    return true;
  }
  function circulo(cv, x, w, h, d, c) {
    const m = memo.get(cv) || {}; memo.set(cv, m);
    const n = +cv.dataset.visN || 72, v = bands(n), cx = w / 2, cy = h / 2;
    const r = Math.min(w, h) * (+cv.dataset.visR || .22), rb = !cv.dataset.visColors && setting('vc') === 'arcoiris';
    m.level = (m.level || 0) * .85 + (v.slice(0, 6).reduce((a, b) => a + b, 0) / 6) * .15;
    x.lineWidth = Math.max(1.5 * d, (2 * Math.PI * r / n) * .55); x.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2 - Math.PI / 2, len = 2 * d + v[i] * Math.min(w, h) * (+cv.dataset.visL || .26);
      x.strokeStyle = rb ? rainbow(i, n) : (i % 2 ? c[0] : c[1]);
      x.beginPath(); x.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); x.lineTo(cx + Math.cos(a) * (r + len), cy + Math.sin(a) * (r + len)); x.stroke();
    }
    x.beginPath(); x.arc(cx, cy, r * (.86 + m.level * .2), 0, Math.PI * 2);
    x.strokeStyle = c[2]; x.lineWidth = 2 * d; x.globalAlpha = .7; x.stroke(); x.globalAlpha = 1;
    return true;
  }
  function puntos(cv, x, w, h, d, c) {          // osciloscopio de puntos (tipo Game Boy / terminal)
    const n = +cv.dataset.visN || 48, v = bands(n), s = Math.max(2, Math.floor(w / n * .7));
    x.fillStyle = c[0];
    for (let i = 0; i < n; i++) { const y = h - v[i] * h * .9 - s; x.fillRect(Math.floor(i * w / n), Math.floor(y), s, s); }
    return true;
  }
  // sólo queda el espectro: los temas que pedían otro tipo (barras, onda, círculo...) usan el espectro
  const STYLES = { espectro };

  /* ---------- Rasgos del sonido para las escenas 3D y los destellos ---------- */
  const audio = { bands: new Array(32).fill(0), bass: 0, mid: 0, treble: 0, level: 0, beat: false, pulse: 0 };
  let media = 0, ultimoGolpe = 0, ultimoBeatCss = -1, en3DActivo = false;
  const prom = (a, i, j) => { let s = 0; for (let k = i; k <= j; k++) s += a[k]; return s / (j - i + 1); };
  function rasgos(now) {
    const b = bands(32);
    for (let i = 0; i < 32; i++) audio.bands[i] = audio.bands[i] * .5 + b[i] * .5;
    const pn = Player.now(); audio.prog = pn.dur ? Math.min(1, pn.pos / pn.dur) : 0; audio.playing = pn.playing; audio.clave = pn.index + '|' + pn.title;
    audio.bass = prom(audio.bands, 0, 4); audio.mid = prom(audio.bands, 8, 18); audio.treble = prom(audio.bands, 20, 31); audio.level = prom(audio.bands, 0, 31);
    const golpe = b[0] * .5 + b[1] * .3 + b[2] * .2;
    media = media * .94 + golpe * .06;
    audio.beat = golpe > media * 1.3 + .04 && golpe > .28 && now - ultimoGolpe > 240;
    if (audio.beat) { ultimoGolpe = now; audio.pulse = 1; } else audio.pulse *= .9;
    const css = Math.round(audio.pulse * 20) / 20;
    if (en3DActivo) { if (ultimoBeatCss !== 0) { ultimoBeatCss = 0; document.documentElement.style.setProperty('--beat', 0); } return; }
    if (css !== ultimoBeatCss) { ultimoBeatCss = css; document.documentElement.style.setProperty('--beat', css); }
  }

  /* ---------- Escenas 3D en la pantalla del tema y a pantalla completa ---------- */
  /* Héroes de Guitarra: su concierto es exclusivo y siempre está prendido (también en pantalla completa) */
  const conConcierto = () => document.documentElement.dataset.theme === 'heroes';
  const escenaDe = (cv, mode) => conConcierto() ? 'concierto' : (mode !== 'full' && cv.dataset.scene) || setting('scene');
  function usa3D(cv, mode) {
    if (conConcierto() && (mode === 'full' || cv.dataset.scene === 'concierto')) { if (!window.Scenes || (!window.Scenes.stub && !window.Scenes.disponible)) return false; if (mode === 'full') return true; const m = medidas(cv); return m.w >= 80 && m.h >= 18; }
    const esc = setting('scene');
    if (cv.dataset.solo2d != null) return false;   /* p. ej. el visualizador chico del tema DJ */
    if (!esc || esc === 'ninguna' || !window.Scenes) return false;
    if (!window.Scenes.stub && !window.Scenes.disponible) return false;
    if (mode === 'full') return true;
    if (!setting('scene3dScreen')) return false;
    // Claudengine corre en cualquier pantalla del tema que tenga espacio, aunque sea una franja
    const m = medidas(cv); return m.w >= 80 && m.h >= 18;
  }
  let tituloVisto = null;
  function rotarEscena() {
    if (!setting('sceneAuto') || !window.Scenes) return;
    const t = Player.now().title;
    if (tituloVisto !== null && t !== tituloVisto && setting('scene') !== 'ninguna') {
      const o = window.Scenes.ORDEN, i = o.indexOf(setting('scene'));
      setting('scene', o[(i + 1) % o.length]);
      const sel = document.getElementById('scene'); if (sel) sel.value = setting('scene');
    }
    tituloVisto = t;
  }
  setInterval(rotarEscena, 1000);

  let last = 0, medioCuadro = false, ult3D = 0, escAntes = null;
  const medida = { js: 0, dosD: 0, upd: 0, dib: 0, muestra: 0, fit: 0, render: 0, montar: 0, sub: 0 };
  // límite de cuadros elegido en Opciones (30, 60 o el máximo del monitor)
  const intervalo = () => { const f = window.ClaEngine && ClaEngine.activo && ClaEngine.fps ? ClaEngine.fps : setting('fps'); return f === 'max' ? 0 : 1000 / (+f || 60) - 3; };
  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden || now - last < (en3DActivo ? intervalo() : Math.max(intervalo(), 30))) return;
    if (window.CarreraFx && CarreraFx.libre) return;          // la selección de Tubo GP trabaja sola: sin visualizador ni 3D detrás
    last = now; const tIni = performance.now(); let t2D = 0;
    const mode = document.documentElement.dataset.mode;
    const host = mode === 'mini' ? $('mini') : mode === 'full' ? $('full') : $('stage');
    const cvs = host.querySelectorAll('canvas[data-vis]');
    if (!cvs.length) return;
    const tM = performance.now(); live = sample(now);
    rasgos(now); medida.muestra = performance.now() - tM;
    const en3D = [];
    const t2Di = performance.now();
    for (const cv of cvs) {
      if (!medidas(cv).ver && mode !== 'full') continue;
      if (usa3D(cv, mode)) { en3D.push(cv); continue; }
      const [w, h, d] = fit(cv), x = cv.getContext('2d');
      const m = memo.get(cv) || {}; memo.set(cv, m);
      const tipo = cv.dataset.visType || setting('vt');
      if (!live && m.idle && tipo !== 'espectro') continue;
      x.clearRect(0, 0, w, h);
      fondoPortada(x, w, h);
      if (tipo !== 'ninguno') {
      const drew = (STYLES[tipo] || espectro)(cv, x, w, h, d, colors(cv));
      m.idle = !live && !drew && !portadaBlur && !Letras.ahora();
      }
      subtitulo(x, w, h, colors(cv), mode, cv);
    }
    t2D = performance.now() - t2Di;
    if (en3D.length) { ultimos3D = en3D; ult3D = now; } else if (vivoCv) soltarVivo();
    const escAhora = setting('scene') || 'ninguna';
    if (escAhora !== escAntes) { if (escAhora === 'ninguna' && !pausa3D) cerrar3D(); escAntes = escAhora; }
    // si el 3D deja de verse por otra razón (un tema sin pantalla, la miniatura…), se descarga a los 12 s
    if (!en3D.length && !pausa3D && window.Scenes && !window.Scenes.stub && window.Scenes.cargada && now - ult3D > 12000) {
      try { window.Scenes.descargar(); } catch (e) { console.warn(e); }
      if (vivoGl) { vivoGl.remove(); vivoGl = null; vivoCv = null; }
      ultimos3D.forEach(cv => { delete cv.dataset.d3; });
    }
    if (vivoCv && !en3D.includes(vivoCv)) soltarVivo();
    const hay3D = en3D.length > 0;
    if (hay3D !== en3DActivo) { en3DActivo = hay3D; if (hay3D) document.documentElement.dataset.en3d = '1'; else delete document.documentElement.dataset.en3d; }
    // mientras suena un video, el motor 3D va a la mitad de cuadros para dejarle la tarjeta de video al reproductor
    const conVideo = window.Videos && Videos.estado().playing; medioCuadro = !medioCuadro;
    if (en3D.length && !pausa3D) {
      const nom = escenaDe(en3D[0], mode), cs = colors({ dataset: {} });
      if (window.Scenes.necesita(nom, cs)) { cargarEscena(nom, cs); return; }
    }
    let d3 = false;
    if (en3D.length && !pausa3D && !(conVideo && medioCuadro)) { dibujar3D(en3D, mode); d3 = true; if (entradaCuadros > 0 && --entradaCuadros === 0) quitarNegro(); }
    const ms3 = d3 && window.Scenes && Scenes._ms || null;
    medida.js = performance.now() - tIni; medida.dosD = t2D; if (!d3) medida.render = medida.montar = medida.sub = medida.fit = 0; medida.upd = ms3 ? ms3.upd : 0; medida.dib = ms3 ? ms3.dib : 0;
  }

  /* ---------- Cambio de canción: el motor 3D se toma un respiro ----------
     1) se congela el último cuadro, difuminado, con una ruedita de carga
     2) primero arranca la canción (el motor no compite con ella)
     3) se prepara la escena nueva (mundo, carrera) detrás del velo
     4) vuelve el motor con una entrada desde negro */
  let pausa3D = null, genP = 0, ultClave = null, ultimos3D = [], entradaCuadros = 0, tNegro = 0;
  function capas(on, negro) {
    const conts = new Set(ultimos3D.map(cv => cv.parentElement).filter(Boolean));
    conts.forEach(c => {
      let v = c.querySelector(':scope > .c3d');
      if (!v) { v = document.createElement('div'); v.className = 'c3d'; v.innerHTML = '<i class="c3d-rueda"></i><span class="c3d-negro"></span><div class="c3d-carga"><b class="c3d-tit"></b><div class="c3d-barra"><i></i></div><small class="c3d-txt"></small></div>'; c.append(v); }
      v.classList.toggle('on', !!on); if (negro !== undefined) v.classList.toggle('negro', !!negro);
    });
    ultimos3D.forEach(cv => cv.classList.toggle('c3d-blur', !!on));
    if (vivoGl) vivoGl.classList.toggle('c3d-blur', !!on);
  }
  function quitarNegro() { clearTimeout(tNegro); document.querySelectorAll('.c3d.negro').forEach(v => v.classList.add('sale')); tNegro = setTimeout(() => document.querySelectorAll('.c3d').forEach(v => v.classList.remove('negro', 'sale')), 950); }
  /* cargar una escena (abrir Tubo GP, cambiar de escena o de calidad) sin trabar la interfaz:
     ruedita sobre la última imagen, se construye detrás de un velo negro y entra con un fundido */
  /* barra de carga sobre la pantalla del visualizador */
  function barra(p, txt, tit) {
    document.querySelectorAll('.c3d').forEach(v => {
      v.classList.toggle('cargando', p != null);
      if (p == null) return;
      const i = v.querySelector('.c3d-barra i'); if (i) i.style.width = Math.max(2, Math.min(100, p)) + '%';
      const t = v.querySelector('.c3d-txt'); if (t && txt) t.textContent = txt + ' · ' + Math.round(p) + '%';
      const h = v.querySelector('.c3d-tit'); if (h && tit) h.textContent = tit;
    });
  }
  /* el motor 3D (Three.js, Babylon.js y las escenas) ya no se carga al abrir: llega la primera vez que se elige
     un visualizador 3D (o un tema que lo usa) */
  let promesa3D = null;
  function cargar3D() {
    if (window.Scenes && !window.Scenes.stub) return Promise.resolve(true);
    if (!promesa3D) promesa3D = import('./scenes.js').then(() => { App.emit('scenes-listo'); return true; }, e => { console.error('No se pudo cargar el motor 3D', e); promesa3D = null; return false; });
    return promesa3D;
  }
  const NOMBRE_ESC = { tubo: 'Tubo GP', paseo: 'Paseo Frutiger Aero', rally: 'Rally 64', ruta: 'Ruta Xtreme', fuji: 'Fuji Drift', cocina: 'Cocina al aire libre', casino: 'Casino' };
  function cerrar3D() {
    if (!window.Scenes || window.Scenes.stub || !window.Scenes.cargada) return;
    try { window.Scenes.descargar(); } catch (e) { console.warn(e); }
    if (vivoGl) { vivoGl.remove(); vivoGl = null; vivoCv = null; }
    ultimos3D.forEach(cv => { delete cv.dataset.d3; const x = cv.getContext('2d'); x.clearRect(0, 0, cv.width, cv.height); });
  }
  function cargarEscena(nom, cs) {
    const g = ++genP; pausa3D = { carga: true }; entradaCuadros = 0;
    // al cambiar de visualizador, el anterior se cierra de golpe (suelta memoria y tarjeta) y luego carga el nuevo
    if (window.Scenes && !window.Scenes.stub && window.Scenes.nombre && window.Scenes.nombre !== nom) cerrar3D();
    capas(true, true);
    const tit = 'Cargando ' + (NOMBRE_ESC[nom] || 'la escena');
    const primeraVez = !window.Scenes || window.Scenes.stub;
    barra(3, primeraVez ? 'Encendiendo el motor 3D' : 'Preparando', tit);
    (async () => {
      let tope = null; const sube = () => { if (tope && tope.p < tope.max) { tope.p += (tope.max - tope.p) * .06; barra(tope.p, tope.t, tit); } };
      const reloj = setInterval(sube, 120);
      try {
        if (primeraVez) { tope = { p: 3, max: 28, t: 'Encendiendo el motor 3D' }; const ok = await cargar3D(); if (g !== genP) return; if (!ok) throw new Error('motor'); }
        tope = null; barra(30, 'Motor listo', tit);
        await new Promise(r => setTimeout(r, 30));
        if (window.Scenes.precargar) await window.Scenes.precargar(nom, null, (p, t) => { if (g !== genP) return; const v = 30 + Math.max(0, Math.min(100, p)) * .64; barra(v, t || 'Cargando', tit); tope = { p: v, max: Math.min(94, v + 16), t: t || 'Cargando' }; });
        if (g !== genP) return;
        tope = null; barra(96, 'Armando la escena', tit); await new Promise(r => setTimeout(r, 30));
        window.Scenes.preparar(nom, cs);
        ultimos3D.forEach(cv => { cv.dataset.d3 = '1'; });
        barra(100, 'Listo', tit);
        await new Promise(r => setTimeout(r, 160));
        if (g !== genP) return;
        barra(null); capas(false, true); pausa3D = null; entradaCuadros = 4;
        if (trackPend) { try { window.Scenes.setTrack(trackPend); } catch (e) {} trackPend = null; }
        setTimeout(() => { if (g === genP && entradaCuadros > 0) { entradaCuadros = 0; quitarNegro(); } }, 3000);
      } catch (e) {
        console.error(e); barra(null); capas(false, false); pausa3D = null;
        if (window.toast) toast('No se pudo cargar el visualizador 3D');
      } finally { clearInterval(reloj); }
    })();
  }

  let trackPend = null;
  function cambioCancion(clave) {
    if (clave === ultClave) return;
    // si se está cargando un visualizador, la canción nueva se le avisa al terminar (no interrumpe la carga)
    if (pausa3D && pausa3D.carga) { ultClave = clave; trackPend = clave; return; }
    const primera = ultClave === null; ultClave = clave;
    if (!window.Scenes) return;
    const visibles = ultimos3D.filter(cv => cv.isConnected && (cv.offsetParent || root.dataset.mode === 'full'));
    if (primera || !visibles.length || setting('pausa3d') === false) { window.Scenes.setTrack(clave); return; }
    const g = ++genP; pausa3D = { clave }; entradaCuadros = 0; capas(true, false);
    const seguir = () => {
      if (g !== genP) return;
      setTimeout(() => {
        if (g !== genP) return;
        capas(true, true);                                    // velo negro mientras se arma el mundo nuevo
        setTimeout(() => {
          if (g !== genP) return;
          window.Scenes.setTrack(clave);
          capas(false, true); pausa3D = null; entradaCuadros = 4;   // tras unos cuadros ya dibujados, el negro se desvanece
          setTimeout(() => { if (g === genP && entradaCuadros > 0) { entradaCuadros = 0; quitarNegro(); } }, 3000);   // por si no se dibuja nada (pestaña oculta, mini…)
        }, 60);
      }, 380);
    };
    const n = Player.now(), el = Engine.el;
    if (n.source !== 'local') return setTimeout(seguir, 700);
    if (!el.paused && el.readyState >= 3 && el.currentTime > .05) return seguir();
    let hecho = false; const una = () => { if (hecho) return; hecho = true; el.removeEventListener('playing', una); seguir(); };
    el.addEventListener('playing', una); setTimeout(una, 2200);
  }
  /* ---------- Portada difuminada detrás del visualizador ---------- */
  let portadaBlur = null;
  function prepararPortada(img) {
    portadaBlur = null; if (!img) return;
    try {
      const c = document.createElement('canvas'); c.width = 160; c.height = 160;
      const x = c.getContext('2d'); x.filter = 'blur(5px) saturate(1.2)';
      x.drawImage(img, -8, -8, 176, 176); portadaBlur = c;
    } catch (e) { portadaBlur = null; }
  }
  function fondoPortada(x, w, h) {
    if (!portadaBlur || setting('visCover') === false || w < 100 || h < 60) return;
    const s = Math.max(w, h); x.globalAlpha = .3; x.drawImage(portadaBlur, (w - s) / 2, (h - s) / 2, s, s); x.globalAlpha = 1;
  }
  /* ---------- Letra de la canción como subtítulo (estilo karaoke) ---------- */
  let fuenteTema = 'Segoe UI, Arial, sans-serif';
  function ajustar(x, txt, px, maxW, fam) { let f = px; x.font = `700 ${f}px ${fam}`; const m = x.measureText(txt).width; if (m > maxW) { f = Math.max(9, f * maxW / m); x.font = `700 ${f}px ${fam}`; } return f; }
  const formaCache = new WeakMap();
  function forma(cv) {          // 'redonda' si la pantalla del tema es un círculo
    let f = formaCache.get(cv);
    if (f === undefined) {
      const el = cv.closest('[class]') && cv.parentElement, r1 = parseFloat(getComputedStyle(cv).borderRadius) || 0, r2 = el ? parseFloat(getComputedStyle(el).borderRadius) || 0 : 0;
      const pct = /%/.test(getComputedStyle(cv).borderRadius + (el ? getComputedStyle(el).borderRadius : ''));
      f = (pct && (r1 || r2) >= 40) || Math.max(r1, r2) >= Math.min(cv.clientWidth, cv.clientHeight) * .4 ? 'redonda' : 'normal';
      formaCache.set(cv, f);
    }
    return f;
  }
  function partir(x, txt, maxW) {   // en dos líneas si no cabe
    if (x.measureText(txt).width <= maxW) return [txt];
    const p = txt.split(' '); if (p.length < 2) return [txt];
    let mejor = 1, dif = 1e9;
    for (let i = 1; i < p.length; i++) { const a = x.measureText(p.slice(0, i).join(' ')).width, b = x.measureText(p.slice(i).join(' ')).width, d = Math.max(a, b); if (d < dif) { dif = d; mejor = i; } }
    return [p.slice(0, mejor).join(' '), p.slice(mejor).join(' ')];
  }
  function caja(x, l, t, w, h, r) { x.beginPath(); x.moveTo(l + r, t); x.arcTo(l + w, t, l + w, t + h, r); x.arcTo(l + w, t + h, l, t + h, r); x.arcTo(l, t + h, l, t, r); x.arcTo(l, t, l + w, t, r); x.closePath(); }
  /* letra en un recuadro con la letra y los colores del tema; en pantallas redondas se ajusta al círculo */
  /* el acomodo de la letra (renglones, tamaño, medidas) se calcula una vez por verso y se reutiliza cada cuadro */
  let subMemo = new Map(), letraRaiz = null, letraPropia = false;
  function subtitulo(x, w, h, cols, mode, cv) {
    if (setting('letras') === false || w < 110 || h < 34 || conConcierto()) return;   // el concierto trae sus subtítulos en español
    if ((cv && cv.dataset.letras === 'no') || (mode === 'mini' && h < 80)) return;   // en pantallitas de la miniatura no cabe la letra
    const raiz = $('skin').firstElementChild; if (raiz !== letraRaiz) { letraRaiz = raiz; letraPropia = !!$('skin').querySelector('[data-letra]'); }
    if (mode !== 'full' && letraPropia) return;      // el tema tiene su propia pantallita de letras
    const L = Letras.ahora(); if (!L || (!L.txt && !L.sig)) return;
    const fam = fuenteTema, redonda = cv && forma(cv) === 'redonda', chica = h < 110;
    const base = Math.max(10, Math.min(mode === 'full' ? 38 : 24, h * (chica ? .34 : redonda ? .06 : .07)));
    const cy = chica ? h * .5 : h * (redonda ? .72 : mode === 'full' ? .83 : .8);
    // ancho disponible: en un círculo, la cuerda a esa altura
    const maxW = redonda ? 2 * Math.sqrt(Math.max(0, (w / 2) ** 2 - (cy - h / 2) ** 2)) * .78 : w * .86;
    x.save(); x.textAlign = 'center'; x.textBaseline = 'middle';
    const mk = [L.txt, L.sig, w, h, mode, fam, redonda].join('|');
    let m = subMemo.get(mk);
    if (!m) {
      x.font = `700 ${base}px ${fam}`;
      const lineas = L.txt ? partir(x, L.txt, maxW) : [];
      let f = base; const ancho = () => Math.max(...lineas.map(t => x.measureText(t).width), 1);
      if (lineas.length && ancho() > maxW) { f = Math.max(9, base * maxW / ancho()); x.font = `700 ${f}px ${fam}`; }
      const sig = (!chica && !redonda && L.sig) ? L.sig : '', fs = f * .7, an = ancho(), tws = lineas.map(t => x.measureText(t).width);
      const anchoCaja = Math.min(maxW / .78 * .96, Math.max(an, sig ? (x.font = `600 ${fs}px ${fam}`, x.measureText(sig).width) : 0) + f * .7 * 2);
      m = { lineas, f, sig, fs, anchoCaja, tws };
      if (subMemo.size > 40) subMemo.clear();
      subMemo.set(mk, m);
    }
    const { lineas, f, sig, fs, anchoCaja, tws } = m;
    const altoTxt = lineas.length * f * 1.18 + (sig ? fs * 1.3 : 0), padY = f * .4;
    x.font = `700 ${f}px ${fam}`;
    const top = cy - altoTxt / 2 - padY, left = w / 2 - anchoCaja / 2;
    // recuadro: vidrio oscuro con el color del tema
    caja(x, left, top, anchoCaja, altoTxt + padY * 2, Math.min(f * .6, 12));
    x.fillStyle = 'rgba(0,0,0,.52)'; x.fill(); x.lineWidth = Math.max(1, f * .07); x.strokeStyle = cols[0]; x.globalAlpha = .7; x.stroke(); x.globalAlpha = 1;
    let y = top + padY + f * .6;
    lineas.forEach((t, n) => {
      const tw = tws[n];
      x.fillStyle = 'rgba(255,255,255,.6)'; x.fillText(t, w / 2, y);
      // karaoke: se colorea lo que ya se cantó (por línea si son dos)
      const k = L.sinc ? Math.max(0, Math.min(1, L.k * lineas.length - n)) : 1;
      if (k > 0) { x.save(); x.beginPath(); x.rect(w / 2 - tw / 2, y - f, tw * k, f * 2); x.clip(); x.fillStyle = L.sinc ? (cols[2] && cols[2].toLowerCase() !== '#ffffff' ? cols[2] : cols[1] || '#fff') : '#fff'; x.fillText(t, w / 2, y); x.restore(); }
      y += f * 1.18;
    });
    if (sig) { x.font = `600 ${fs}px ${fam}`; x.globalAlpha = .62; x.fillStyle = '#fff'; x.fillText(sig.length > 70 ? sig.slice(0, 68) + '…' : sig, w / 2, y + fs * .15); }
    x.restore();
  }
  /* El lienzo 3D se pone en la ventana, justo debajo del lienzo del tema (que queda transparente y sólo lleva
     la letra). Antes cada cuadro se copiaba de un lienzo oculto al visible: esa copia hace que el programa
     espere a la tarjeta de video, y si otra app la está usando (Spotify animando su portada o su Canvas),
     cada espera se alarga y todo se congela a ratos. */
  let vivoGl = null, vivoCv = null;
  let vivoClave = '';
  function montarVivo(gl, cv) {
    const p = cv.parentElement; if (!p) return false;
    if (vivoGl && vivoGl !== gl) vivoGl.style.display = 'none';
    const clave = medidasVer + '|' + (cv.classList.contains('c3d-blur') ? 1 : 0);
    if (gl === vivoGl && cv === vivoCv && gl.parentElement === p && gl.nextSibling === cv && clave === vivoClave && gl.style.display !== 'none') return true;
    vivoClave = clave;
    if (gl.parentElement !== p || gl.nextSibling !== cv) p.insertBefore(gl, cv);
    if (getComputedStyle(p).position === 'static') p.style.position = 'relative';
    if (getComputedStyle(cv).position === 'static') cv.style.position = 'relative';
    const cs = getComputedStyle(cv), st = gl.style;
    st.position = 'absolute'; st.pointerEvents = 'none'; st.objectFit = 'cover'; st.display = 'block'; st.margin = '0';
    st.left = cv.offsetLeft + 'px'; st.top = cv.offsetTop + 'px'; st.width = cv.offsetWidth + 'px'; st.height = cv.offsetHeight + 'px';
    st.borderRadius = cs.borderRadius; st.clipPath = cs.clipPath; st.opacity = cs.opacity;
    gl.classList.toggle('c3d-blur', cv.classList.contains('c3d-blur'));
    gl.dataset.vivo = '1';
    vivoGl = gl; vivoCv = cv;
    return true;
  }
  function soltarVivo() { if (vivoGl) vivoGl.style.display = 'none'; vivoCv = null; vivoClave = ''; }
  function dibujar3D(lista, mode) {
    if (window.CarreraFx && CarreraFx.tapa) return;        // la pantalla de resultados/mapas tapa todo: no gastar GPU
    let W = 0, H = 0; const tF = performance.now();
    const tam = lista.map(cv => { const r = fit(cv); W = Math.max(W, r[0]); H = Math.max(H, r[1]); return r; });
    medida.fit = performance.now() - tF; const tR = performance.now();
    const tope = 1920, k = Math.min(1, tope / W, (tope * .6) / H);
    /* pixelado nativo: la escena se dibuja a menos resolución y se agranda sin suavizar (cada pixel, un cuadrito nítido) */
    const nomEsc = escenaDe(lista[0], mode);
    const P = /^buck/.test(nomEsc) ? 1.6 : 1;   /* sólo las escenas de Buck: un pixelado suave (no exagerado) */
    const gl = window.Scenes.render(nomEsc, audio, Math.max(64, Math.round(W * k / P)), Math.max(36, Math.round(H * k / P)), colors({ dataset: {} }));
    if (gl && gl.style) gl.style.imageRendering = P > 1 ? 'pixelated' : 'auto';
    medida.render = performance.now() - tR;
    if (!gl) return;
    lista.forEach((cv, i) => {
      const [w, h, d] = tam[i], x = cv.getContext('2d');
      if (i === 0) { const tV = performance.now(); const ok = montarVivo(gl, cv); medida.montar = performance.now() - tV;
        if (ok) { const tS = performance.now(); x.clearRect(0, 0, w, h); cv.dataset.d3 = '1'; subtitulo(x, w, h, colors(cv), mode, cv); medida.sub = performance.now() - tS; return; } }
      const s = Math.max(w / gl.width, h / gl.height), dw = gl.width * s, dh = gl.height * s;
      x.globalAlpha = 1; x.imageSmoothingEnabled = P <= 1; x.drawImage(gl, (w - dw) / 2, (h - dh) / 2, dw, dh); x.imageSmoothingEnabled = true; cv.dataset.d3 = '1';
      // sobre las escenas 3D ya no se dibuja el espectro: sólo la escena y la letra
      subtitulo(x, w, h, colors(cv), mode, cv);
    });
  }
  return {
    audio, cambioCancion, cargar3D, _medida: medida,
    start() { readTheme(); requestAnimationFrame(frame); },
    readTheme,
    setCover(img) { coverCols = img ? dominantColor(img) : null; prepararPortada(img); },
    setFuente(f) { if (f) fuenteTema = f; }
  };
})();
