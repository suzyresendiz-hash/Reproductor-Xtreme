'use strict';
/* =============================================================================
   Reproductor: lista, controles y "fuente activa" (tu música o Spotify).
   No toca los botones de los temas: expone su estado con Player.now() y la
   interfaz (ui.js) lo pinta en el tema que esté puesto.
============================================================================= */
const Player = (() => {
  let list = [], cur = -1, sel = new Set(), anchor = -1, history = [];
  let source = 'local';                 // 'local' | 'spotify'
  let sp = { found: false };            // último estado de Spotify (app o reproductor integrado)
  let spPrevStatus = '';
  let trackCover = null, coverReq = 0, trackInfo = {};
  let filtro = '';
  const changed = () => App.emit('change');

  const xpmUrl = p => 'xpm://f/' + btoa(String.fromCharCode(...new TextEncoder().encode(p))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const curTrack = () => list[cur] || null;

  /* ---------------- Lista ---------------- */
  function save() { if (XP) XP.store.set('playlist', list.map(t => ({ path: t.path, title: t.title, artist: t.artist, album: t.album, dur: t.dur }))); }
  function restore(saved, resume) {
    list = (saved || []).filter(t => t && t.path).map(t => ({ ...t, url: xpmUrl(t.path), exists: true }));
    if (resume && list[resume.i]) { cur = resume.i; prepare(cur, resume.t || 0, false); }
    render();
  }
  async function add(paths, playFirst) {
    paths = [...new Set((paths || []).filter(Boolean))];
    if (!paths.length) return;
    const start = list.length, conocidos = new Set(list.map(t => t.path));
    const nuevos = paths.filter(p => !conocidos.has(p)), repetidos = paths.length - nuevos.length;
    nuevos.forEach(p => list.push({ path: p, url: xpmUrl(p), title: p.split(/[\\/]/).pop().replace(/\.[^.]+$/, ''), artist: '', album: '', dur: 0, exists: true, pending: true }));
    render(); save();
    toast(nuevos.length ? `${nuevos.length} ${nuevos.length === 1 ? 'canción agregada' : 'canciones agregadas'}${repetidos ? ` (${repetidos} ya estaban)` : ''}` : 'Esas canciones ya estaban en la lista');
    if (playFirst) playIndex(list.findIndex(t => t.path === paths[0]));
    const pend = list.filter(t => t.pending);
    let i = 0;
    const worker = async () => {
      while (i < pend.length) {
        const t = pend[i++];
        try { const m = await XP.files.meta(t.path, false); Object.assign(t, { title: m.title, artist: m.artist, album: m.album, dur: m.dur || t.dur, exists: m.exists }); } catch (e) {}
        t.pending = false;
        if (i % 25 === 0) render();
      }
    };
    if (XP) await Promise.all([worker(), worker(), worker()]);
    render(); save(); changed();
  }
  function remove(indices) {
    const quitar = new Set(indices);
    if (!quitar.size) return;
    const playing = curTrack();
    list = list.filter((t, i) => !quitar.has(i));
    sel.clear();
    if (playing && quitar.has(cur)) { Engine.unload(); cur = -1; trackCover = null; trackInfo = {}; }
    else if (playing) cur = list.indexOf(playing);
    history = [];
    render(); save(); changed();
  }
  function clearAll() { list = []; cur = -1; sel.clear(); history = []; Engine.unload(); trackCover = null; trackInfo = {}; render(); save(); changed(); }
  function move(from, to) {
    if (from === to || from < 0 || to < 0) return;
    const playing = curTrack(), [t] = list.splice(from, 1);
    list.splice(to > from ? to - 1 : to, 0, t);
    cur = playing ? list.indexOf(playing) : -1;
    sel = new Set([list.indexOf(t)]);
    render(); save();
  }
  function render() {
    const ol = $('list');
    if (!list.length) ol.innerHTML = '<li class="empty">La lista está vacía.<br>Arrastra canciones o carpetas aquí, o usa «Archivos» / «Carpeta».</li>';
    else {
      const f = filtro.toLowerCase();
      ol.innerHTML = list.map((t, i) => {
        if (f && !(t.title + ' ' + t.artist + ' ' + t.album).toLowerCase().includes(f)) return '';
        const cls = [i === cur ? 'cur' : '', sel.has(i) ? 'sel' : '', t.exists === false ? 'miss' : ''].join(' ');
        return `<li class="${cls}" data-i="${i}" draggable="true" title="${esc(t.path)}"><span class="n">${i + 1}.</span><span class="tt">${esc(t.title)}${t.artist ? `<small>— ${esc(t.artist)}</small>` : ''}</span><span class="d">${t.dur ? fmt(t.dur) : ''}</span></li>`;
      }).join('');
    }
    const total = list.reduce((s, t) => s + (t.dur || 0), 0);
    $('lInfo').textContent = list.length ? `${list.length} ${list.length === 1 ? 'canción' : 'canciones'}${total ? ' · ' + fmt(total) : ''}` : '';
  }

  /* ---------------- Reproducción local ---------------- */
  function prepare(i, at, autoplay) {
    const t = list[i]; if (!t) return;
    cur = i;
    Engine.melody(false);
    Engine.load(t.url);
    if (at) Engine.el.addEventListener('loadedmetadata', () => Engine.seek(at), { once: true });
    if (autoplay) Engine.play().catch(() => {});
    loadCover(t);
    render(); changed();
    const li = $('list').querySelector(`li[data-i="${i}"]`); if (li) li.scrollIntoView({ block: 'nearest' });
  }
  async function loadCover(t) {
    const req = ++coverReq; trackCover = null; trackInfo = {}; changed();
    if (!XP) return;
    try {
      const m = await XP.files.meta(t.path, true);
      if (req !== coverReq) return;
      trackCover = m.cover || null;
      trackInfo = { kbps: m.kbps, khz: m.khz, stereo: m.stereo };
      changed();
    } catch (e) {}
  }
  function playIndex(i) {
    if (ambito && i >= 0 && !dentro(i)) { ambito = null; toast('Volviste a toda la lista'); }   /* elegiste una canción de fuera: se acaba el ámbito */
    if (!list[i]) return;
    if (typeof DJ !== 'undefined' && DJ.activo) return DJ.cargarIndice(i);
    goLocal();
    if (i !== cur) history.push(cur);
    prepare(i, 0, true);
  }
  function goLocal() {
    if (source !== 'local') { source = 'local'; Engine.stopLoop(); changed(); }
    if (setting('noMix') && sp.found && sp.status === 'Playing') Spot.cmd('pause');
  }
  /* ámbito: al reproducir una carpeta, sólo suena (y sólo se mezcla) la música de esa carpeta */
  let ambito = null;
  const normRuta = p => String(p || '').replace(/\\/g, '/').toLowerCase();
  const dentro = i => { if (!ambito) return true; const t = list[i]; return !!t && normRuta(t.path).startsWith(ambito.ruta); };
  function setAmbito(ruta, nombre) {
    ambito = ruta ? { ruta: normRuta(ruta).replace(/\/?$/, '/'), nombre: nombre || ruta.split(/[\\/]/).filter(Boolean).pop(), oidas: new Set() } : null;   /* la carpeta siempre suena en aleatorio */
    if (ambito) toast(`🔀 Carpeta «${ambito.nombre}» en aleatorio`);
    changed();
  }
  function pick(dir, auto) {
    if (!list.length) return -1;
    if (auto && setting('repeat') === 'one') return cur;
    const validos = ambito ? list.map((_, i) => i).filter(dentro) : null;
    if (validos && !validos.length) ambito = null;
    if ((setting('shuffle') || ambito) && list.length > 1) {
      if (dir < 0 && history.length) { const h = history.pop(); return h >= 0 && h < list.length ? h : 0; }
      if (ambito) {   /* aleatorio de la carpeta: no repite hasta que hayan sonado todas */
        if (cur >= 0 && list[cur]) ambito.oidas.add(list[cur].path);
        let pool = validos.filter(i => i !== cur && !ambito.oidas.has(list[i].path));
        if (!pool.length) { ambito.oidas.clear(); if (cur >= 0 && list[cur]) ambito.oidas.add(list[cur].path); pool = validos.filter(i => i !== cur); }
        return pool.length ? pool[Math.floor(Math.random() * pool.length)] : cur;
      }
      let r; do { r = Math.floor(Math.random() * list.length); } while (r === cur);
      return r;
    }
    if (ambito) {   // en orden, pero saltándose lo que no es de la carpeta
      for (let k = 1; k <= list.length; k++) {
        let n = cur + dir * k;
        if (n >= list.length || n < 0) { if (setting('repeat') === 'off' && auto && dir > 0) return -1; n = (n + list.length * 2) % list.length; }
        if (dentro(n)) return n;
      }
      return -1;
    }
    let n = cur + dir;
    if (n >= list.length) n = setting('repeat') === 'off' && auto ? -1 : 0;
    if (n < 0) n = dir < 0 ? list.length - 1 : -1;
    return n;
  }

  /* ---------------- Controles (según la fuente activa) ---------------- */
  function toggle() {
    if (typeof DJ !== 'undefined' && DJ.activo) return DJ.toggle();
    if (source === 'spotify') return Spot.cmd('toggle');
    if (!list.length) { Engine.melodyOn ? Engine.melody(false) : (goLocal(), Engine.melody(true)); changed(); return; }
    if (cur < 0 || !Engine.hasSrc) { playIndex(cur < 0 ? (setting('shuffle') ? pick(1) : 0) : cur); return; }
    if (Engine.paused) { goLocal(); Engine.play().catch(e => toast('No se pudo reproducir: ' + e.message, true)); }
    else Engine.pause();
  }
  function play() { if (typeof DJ !== 'undefined' && DJ.activo) return DJ.play(); if (source === 'spotify') return Spot.cmd('play'); if (!now().playing) toggle(); }
  function pause() { if (typeof DJ !== 'undefined' && DJ.activo) return DJ.pause(); if (source === 'spotify') return Spot.cmd('pause'); if (Engine.melodyOn) Engine.melody(false); else Engine.pause(); changed(); }
  function next(auto) {
    if (typeof DJ !== 'undefined' && DJ.activo) return DJ.siguiente(auto);
    if (source === 'spotify' && !auto) return Spot.cmd('next');
    const n = pick(1, auto);
    if (n < 0) { Engine.stop(); changed(); return; }
    if (n === cur && auto) { Engine.seek(0); Engine.play(); return; }
    if (!auto) history.push(cur);
    prepare(n, 0, true);
  }
  function prev() {
    if (typeof DJ !== 'undefined' && DJ.activo) return DJ.anterior();
    if (source === 'spotify') return Spot.cmd('prev');
    if (Engine.time > 4) { Engine.seek(0); return; }
    const n = pick(-1, false);
    if (n >= 0) prepare(n, 0, true);
  }
  /* ⏏ expulsar: quita la canción del reproductor (como sacar el disco); la lista se queda igual */
  function eject() {
    if (typeof DJ !== 'undefined' && DJ.activo) { DJ.detener(); toast('⏏ Canción detenida'); return; }
    if (source === 'spotify') { Spot.cmd('pause'); return; }
    Engine.melody(false); Engine.unload(); cur = -1; trackCover = null; trackInfo = {};
    render(); save(); changed(); toast('⏏ Canción expulsada');
  }
  function stop() {
    if (typeof DJ !== 'undefined' && DJ.activo) return DJ.detener();
    if (source === 'spotify') return Spot.cmd('pause');
    Engine.melody(false); Engine.stop(); changed();
  }
  function seekFrac(f) {
    f = clamp(f, 0, 1);
    if (typeof DJ !== 'undefined' && DJ.activo) return DJ.irA(f);
    if (source === 'spotify') return Spot.cmd('seek', Math.round(f * (sp.dur || 0)));
    if (Engine.duration) Engine.seek(f * Engine.duration);
  }
  function seekBy(s) {
    if (typeof DJ !== 'undefined' && DJ.activo) return DJ.saltar(s);
    if (source === 'spotify') { if (sp.dur) Spot.cmd('seek', clamp(spPos() + s * 1000, 0, sp.dur)); return; }
    if (Engine.duration) Engine.seek(Engine.time + s);
  }
  function setVolume(v) {
    v = clamp(Math.round(v), 0, 100);
    setting('vol', v);
    Engine.setVolume(v / 100);
    Spot.volume(v);
    if (setting('muted') && v > 0) setMuted(false);
    changed();
  }
  function setMuted(m) { setting('muted', !!m); Engine.setMuted(!!m); Spot.volume(m ? 0 : setting('vol')); changed(); }

  /* ---------------- Spotify como fuente ---------------- */
  // Spotify avisa su posición a cada rato: sólo se repinta si cambió algo que se ve (la barra de tiempo
  // ya avanza sola). La portada se queda fija por canción aunque llegue de dos lados (cuenta y app).
  let spFirma = '', spArtK = '', spArt = null;
  function onSpotify(s) {
    const antes = sp;
    sp = s ? Object.assign({}, s) : { found: false };
    if (sp.found) {
      const k = (sp.title || '') + '|' + (sp.artist || '');
      if (k === spArtK && spArt) sp.cover = spArt; else if (sp.cover) { spArtK = k; spArt = sp.cover; }
    }
    const pred = antes.found && antes.status === 'Playing' && antes.upd ? (antes.pos || 0) + (Date.now() - antes.upd) : antes.pos || 0;
    const firma = [sp.found, sp.status, sp.title, sp.artist, sp.album, sp.dur, sp.via, sp.cover ? sp.cover.length : 0, sp.volume].join('|');
    const salto = sp.found && Math.abs((sp.pos || 0) - pred) > 2500;
    const repinta = firma !== spFirma || salto; spFirma = firma;
    const status = sp.found ? sp.status : '';
    const empezo = status === 'Playing' && spPrevStatus !== 'Playing';
    spPrevStatus = status;
    if (empezo && setting('spAuto') && source !== 'spotify') useSpotify(true);
    if (empezo && setting('noMix') && (!Engine.paused || Engine.melodyOn)) { Engine.pause(); Engine.melody(false); }
    if (!sp.found && source === 'spotify' && antes.found) { source = 'local'; Engine.stopLoop(); }
    if (repinta || empezo) changed();
  }
  function useSpotify(on) {
    source = on ? 'spotify' : 'local';
    if (on && setting('loop')) Engine.startLoop();
    if (!on) Engine.stopLoop();
    changed();
  }
  const spPos = () => {
    if (!sp.found) return 0;
    let p = sp.pos || 0;
    if (sp.status === 'Playing' && sp.upd) p += Date.now() - sp.upd;
    return clamp(p, 0, sp.dur || p);
  };

  /* ---------------- Estado para pintar los temas ---------------- */
  function now() {
    const vol = setting('vol'), muted = setting('muted');
    if (typeof DJ !== 'undefined' && DJ.activo) return Object.assign({ source: 'local', canSeek: true, art: localArt(), kbps: 0, khz: 44, stereo: true, count: list.length, vol, muted }, DJ.ahora());
    if (source === 'spotify') {
      const found = !!sp.found, playing = found && sp.status === 'Playing';
      return {
        source, via: sp.via || 'app', title: found ? sp.title || 'Spotify' : 'Spotify', artist: found ? sp.artist || '' : '', album: sp.album || '',
        playing, status: !found ? 'Esperando a Spotify' : playing ? 'Reproduciendo' : sp.status === 'Paused' ? 'En pausa' : 'Detenido',
        pos: spPos() / 1000, dur: (sp.dur || 0) / 1000, canSeek: found && sp.dur > 0 && Spot.canSeek(),
        art: sp.cover || null, kbps: 0, khz: 44, stereo: true, index: -1, count: list.length, vol, muted
      };
    }
    const t = curTrack();
    if (Engine.melodyOn) return { source, title: 'Melodía generada', artist: 'Reproductor Xtreme', album: '', playing: true, status: 'Melodía', pos: 0, dur: 0, canSeek: false, art: localArt(), kbps: 0, khz: 44, stereo: true, index: -1, count: list.length, vol, muted };
    const playing = !!t && !Engine.paused;
    return {
      source, path: t ? t.path : '', title: t ? t.title : 'Sin canción', artist: t ? t.artist : '', album: t ? t.album : '',
      playing, status: !t ? 'Detenido' : playing ? 'Reproduciendo' : Engine.time > 0 ? 'En pausa' : 'Detenido',
      pos: Engine.time, dur: Engine.duration || (t && t.dur) || 0, canSeek: Engine.duration > 0,
      art: localArt(), kbps: trackInfo.kbps || 0, khz: trackInfo.khz || 0, stereo: trackInfo.stereo !== false,
      index: cur, count: list.length, vol, muted
    };
  }
  function localArt() { return (setting('useCover') && trackCover) || (setting('image') && setting('image').url) || null; }

  /* ---------------- Eventos del motor ---------------- */
  const el = Engine.el;
  ['play', 'pause'].forEach(ev => el.addEventListener(ev, changed));
  // al terminar una canción, la cinemática de Tubo GP puede pedir un momento antes de pasar a la siguiente
  let alTerminar = null;
  el.addEventListener('ended', () => { if (alTerminar && alTerminar()) return; next(true); });
  el.addEventListener('loadedmetadata', () => {
    const t = curTrack();
    if (t && Engine.duration && Math.abs((t.dur || 0) - Engine.duration) > 1) { t.dur = Engine.duration; render(); save(); }
    changed();
  });
  let errSeguidos = 0;
  el.addEventListener('error', () => {
    const t = curTrack(); if (!t || !el.getAttribute('src')) return;
    t.exists = false; render();
    toast(`No se pudo abrir «${t.title}». Puede que el archivo se haya movido o que Windows no tenga el códec.`, true);
    if (++errSeguidos < Math.min(5, list.length)) setTimeout(() => next(true), 600); else errSeguidos = 0;
  });
  el.addEventListener('playing', () => { errSeguidos = 0; const t = curTrack(); if (t && t.exists === false) { t.exists = true; render(); } });
  setInterval(() => { if (source === 'local' && curTrack() && XP) XP.store.set('resume', { i: cur, t: Math.floor(Engine.time) }); }, 5000);

  /* Teclas multimedia y controles de Windows */
  if ('mediaSession' in navigator) {
    const ms = navigator.mediaSession, h = (a, f) => { try { ms.setActionHandler(a, f); } catch (e) {} };
    h('play', play); h('pause', pause); h('previoustrack', prev); h('nexttrack', () => next(false)); h('stop', stop);
    h('seekto', d => { if (d.seekTime != null && source === 'local') Engine.seek(d.seekTime); });
  }
  let lastMeta = '';
  App.on('change', () => {
    if (!('mediaSession' in navigator)) return;
    const n = now(), ms = navigator.mediaSession;
    if (source === 'spotify' || (!curTrack() && !Engine.melodyOn)) { if (lastMeta) { ms.metadata = null; lastMeta = ''; } return; }
    const k = n.title + '|' + n.artist + '|' + (trackCover ? 1 : 0);
    if (k !== lastMeta) { lastMeta = k; try { ms.metadata = new MediaMetadata({ title: n.title, artist: n.artist, album: n.album, artwork: trackCover ? [{ src: trackCover, sizes: '512x512' }] : [] }); } catch (e) {} }
    ms.playbackState = n.playing ? 'playing' : 'paused';
  });

  /* ---------------- Interacción con la lista ---------------- */
  function wireList() {
    const ol = $('list');
    const idx = e => { const li = e.target.closest('li[data-i]'); return li ? +li.dataset.i : -1; };
    // un clic reproduce la canción; Ctrl o Mayús + clic sólo seleccionan (para quitar o mover varias)
    const marcar = () => ol.querySelectorAll('li[data-i]').forEach(li => li.classList.toggle('sel', sel.has(+li.dataset.i)));
    ol.addEventListener('click', e => {
      const i = idx(e); if (i < 0) return;
      if (e.ctrlKey) { sel.has(i) ? sel.delete(i) : sel.add(i); anchor = i; marcar(); return; }
      if (e.shiftKey && anchor >= 0) { sel = new Set(); for (let k = Math.min(anchor, i); k <= Math.max(anchor, i); k++) sel.add(k); marcar(); return; }
      sel = new Set([i]); anchor = i; marcar();
      if (i !== cur || Engine.paused || source !== 'local') playIndex(i);
    });
    ol.addEventListener('keydown', e => {
      if (e.key === 'Delete') { remove([...sel]); e.preventDefault(); e.stopPropagation(); }
      else if (e.key === 'Enter' && sel.size) { playIndex([...sel][0]); e.preventDefault(); e.stopPropagation(); }
      else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && list.length) {
        const base = sel.size ? [...sel][sel.size - 1] : -1, n = clamp(base + (e.key === 'ArrowDown' ? 1 : -1), 0, list.length - 1);
        sel = new Set([n]); anchor = n; render();
        const li = ol.querySelector(`li[data-i="${n}"]`); if (li) li.scrollIntoView({ block: 'nearest' });
        e.preventDefault(); e.stopPropagation();
      } else if (e.key === 'a' && e.ctrlKey) { sel = new Set(list.map((t, i) => i)); render(); e.preventDefault(); e.stopPropagation(); }
    });
    let from = -1;
    ol.addEventListener('dragstart', e => { from = idx(e); e.dataTransfer.setData('text/x-xp-item', String(from)); e.dataTransfer.effectAllowed = 'move'; });
    ol.addEventListener('dragover', e => {
      if (!e.dataTransfer.types.includes('text/x-xp-item')) return;
      e.preventDefault(); e.stopPropagation();
      ol.querySelectorAll('.drag-over').forEach(x => x.classList.remove('drag-over'));
      const li = e.target.closest('li[data-i]'); if (li) li.classList.add('drag-over');
    });
    ol.addEventListener('drop', e => {
      if (!e.dataTransfer.types.includes('text/x-xp-item')) return;
      e.preventDefault(); e.stopPropagation();
      ol.querySelectorAll('.drag-over').forEach(x => x.classList.remove('drag-over'));
      const to = idx(e); move(from, to < 0 ? list.length : to); from = -1;
    });
    ol.addEventListener('dragend', () => ol.querySelectorAll('.drag-over').forEach(x => x.classList.remove('drag-over')));
    $('lRm').onclick = () => { if (!sel.size) return toast('Elige primero las canciones que quieres quitar'); remove([...sel]); };
    let arm = 0;
    $('lClr').onclick = () => { if (!list.length) return; if (Date.now() - arm < 3000) clearAll(); else { arm = Date.now(); toast('Pulsa «Vaciar» otra vez para confirmar'); } };
    $('lFind').addEventListener('input', e => { filtro = e.target.value; render(); });
  }

  return {
    restore, add, render, wireList, toggle, setAmbito, dentro, get ambito() { return ambito; }, play, pause, next: () => next(false), prev, stop, eject, seekFrac, seekBy, playIndex,
    setVolume, setMuted, onSpotify, useSpotify, goLocal, now, urlDe: xpmUrl,
    set alTerminar(fn) { alTerminar = fn; }, siguienteAuto: () => next(true),
    get source() { return source; }, get lista() { return list; }, get actual() { return cur; }, get seleccion() { return [...sel]; }, get sp() { return sp; }, get count() { return list.length; },
    visState() {
      if (typeof DJ !== 'undefined' && DJ.activo) return { mode: DJ.sonando ? 'local' : 'idle', playing: DJ.sonando, posMs: 0 };
      if (source === 'spotify') return { mode: sp.found ? 'spotify' : 'idle', playing: sp.status === 'Playing', posMs: spPos() };
      if (Engine.melodyOn || (curTrack() && !Engine.paused)) return { mode: 'local', playing: true, posMs: 0 };
      return { mode: 'idle', playing: false, posMs: 0 };
    }
  };
})();
