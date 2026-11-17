'use strict';
/* =============================================================================
   Reproductor: lista de canciones, controles y "fuente activa".
   La fuente activa es tu música (local) o Spotify; los botones principales,
   la miniatura, la bandeja y las teclas multimedia controlan la que esté activa.
============================================================================= */
const Player = (() => {
  let list = [], cur = -1, sel = new Set(), anchor = -1, history = [];
  let source = 'local';                 // 'local' | 'spotify'
  let sp = { found: false };            // último estado de Spotify (puente de Windows)
  let spPrevStatus = '';
  let trackCover = null, coverReq = 0, lastSent = '';
  let seeking = false, filtro = '';

  const xpmUrl = p => 'xpm://f/' + btoa(String.fromCharCode(...new TextEncoder().encode(p))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const curTrack = () => list[cur] || null;

  /* ---------------- Lista ---------------- */
  function save() {
    if (!XP) return;
    XP.store.set('playlist', list.map(t => ({ path: t.path, title: t.title, artist: t.artist, album: t.album, dur: t.dur })));
  }
  function restore(saved, resume) {
    list = (saved || []).filter(t => t && t.path).map(t => ({ ...t, url: xpmUrl(t.path), exists: true }));
    if (resume && list[resume.i]) { cur = resume.i; prepare(cur, resume.t || 0, false); }
    render();
  }
  async function add(paths, playFirst) {
    paths = [...new Set((paths || []).filter(Boolean))];
    if (!paths.length) return;
    const start = list.length, conocidos = new Set(list.map(t => t.path));
    const nuevos = paths.filter(p => !conocidos.has(p));
    const repetidos = paths.length - nuevos.length;
    nuevos.forEach(p => list.push({ path: p, url: xpmUrl(p), title: p.split(/[\\/]/).pop().replace(/\.[^.]+$/, ''), artist: '', album: '', dur: 0, exists: true, pending: true }));
    render(); save();
    toast(nuevos.length ? `${nuevos.length} ${nuevos.length === 1 ? 'canción agregada' : 'canciones agregadas'}${repetidos ? ` (${repetidos} ya estaban)` : ''}` : 'Esas canciones ya estaban en la lista');
    if (playFirst && nuevos.length) playIndex(start);
    else if (playFirst && repetidos) playIndex(list.findIndex(t => t.path === paths[0]));
    // Etiquetas (título, artista, duración) poco a poco, sin congelar la ventana
    const pend = list.filter(t => t.pending);
    let i = 0;
    const worker = async () => {
      while (i < pend.length) {
        const t = pend[i++];
        try { const m = await XP.files.meta(t.path, false); Object.assign(t, { title: m.title, artist: m.artist, album: m.album, dur: m.dur || t.dur, exists: m.exists }); } catch (e) {}
        t.pending = false;
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    render(); save(); updateNow();
  }
  function remove(indices) {
    const quitar = new Set(indices);
    if (!quitar.size) return;
    const playing = curTrack();
    list = list.filter((t, i) => !quitar.has(i));
    sel.clear();
    if (playing && quitar.has(cur)) { Engine.unload(); cur = -1; trackCover = null; }
    else if (playing) cur = list.indexOf(playing);
    history = [];
    render(); save(); updateNow();
  }
  function clearAll() { list = []; cur = -1; sel.clear(); history = []; Engine.unload(); trackCover = null; render(); save(); updateNow(); }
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
    if (!list.length) {
      ol.innerHTML = '<li class="empty">La lista está vacía.<br>Arrastra canciones o carpetas aquí, o usa «Archivos…» / «Carpeta…».</li>';
    } else {
      const f = filtro.toLowerCase();
      ol.innerHTML = list.map((t, i) => {
        if (f && !(t.title + ' ' + t.artist + ' ' + t.album).toLowerCase().includes(f)) return '';
        const cls = [i === cur ? 'cur' : '', sel.has(i) ? 'sel' : '', t.exists === false ? 'miss' : ''].join(' ');
        return `<li class="${cls}" data-i="${i}" draggable="true" title="${esc(t.path)}"><span class="n">${i + 1}</span><span class="tt">${esc(t.title)}${t.artist ? `<small>— ${esc(t.artist)}</small>` : ''}</span><span class="d">${t.dur ? fmt(t.dur) : ''}</span></li>`;
      }).join('');
    }
    const total = list.reduce((s, t) => s + (t.dur || 0), 0);
    $('lInfo').textContent = list.length ? `${list.length} ${list.length === 1 ? 'canción' : 'canciones'}${total ? ' · ' + fmt(total) : ''}` : '';
    $('hint').hidden = !!list.length || source === 'spotify' || Engine.melodyOn;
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
    render(); updateNow();
    const li = $('list').querySelector(`li[data-i="${i}"]`); if (li) li.scrollIntoView({ block: 'nearest' });
  }
  async function loadCover(t) {
    const req = ++coverReq; trackCover = null; updateArt();
    if (!XP) return;
    try {
      const m = await XP.files.meta(t.path, true);
      if (req !== coverReq) return;
      if (m.title && t.pending !== false) Object.assign(t, { title: m.title, artist: m.artist, album: m.album });
      trackCover = m.cover || null;
      updateArt(); updateNow();
    } catch (e) {}
  }
  function playIndex(i) {
    if (!list[i]) return;
    goLocal();
    if (i !== cur) history.push(cur);
    prepare(i, 0, true);
  }
  function goLocal() {
    if (source !== 'local') { source = 'local'; Engine.stopLoop(); applySource(); }
    if (setting('noMix') && sp.found && sp.status === 'Playing' && XP) XP.spotify.send('pause');
  }
  function pick(dir, auto) {
    if (!list.length) return -1;
    if (auto && setting('repeat') === 'one') return cur;
    if (setting('shuffle') && list.length > 1) {
      if (dir < 0 && history.length) { const h = history.pop(); return h >= 0 && h < list.length ? h : 0; }
      let r; do { r = Math.floor(Math.random() * list.length); } while (r === cur);
      return r;
    }
    let n = cur + dir;
    if (n >= list.length) n = setting('repeat') === 'off' && auto ? -1 : 0;
    if (n < 0) n = dir < 0 ? list.length - 1 : -1;
    return n;
  }

  /* ---------------- Controles (según la fuente activa) ---------------- */
  function toggle() {
    if (source === 'spotify') { if (XP) XP.spotify.send('toggle'); return; }
    if (!list.length) { Engine.melodyOn ? Engine.melody(false) : (goLocal(), Engine.melody(true)); render(); updateNow(); return; }
    if (cur < 0 || !Engine.hasSrc) { playIndex(cur < 0 ? (setting('shuffle') ? pick(1) : 0) : cur); return; }
    if (Engine.paused) { goLocal(); Engine.play().catch(e => toast('No se pudo reproducir: ' + e.message, true)); }
    else Engine.pause();
  }
  function next(auto) {
    if (source === 'spotify' && !auto) { if (XP) XP.spotify.send('next'); return; }
    const n = pick(1, auto);
    if (n < 0) { Engine.stop(); updateNow(); return; }
    if (n === cur && auto) { Engine.seek(0); Engine.play(); return; }
    if (!auto) history.push(cur);
    prepare(n, 0, true);
  }
  function prev() {
    if (source === 'spotify') { if (XP) XP.spotify.send('prev'); return; }
    if (Engine.time > 4) { Engine.seek(0); return; }
    const n = pick(-1, false);
    if (n >= 0) prepare(n, 0, true);
  }
  function stop() {
    if (source === 'spotify') { if (XP) XP.spotify.send('pause'); return; }
    Engine.melody(false); Engine.stop(); render(); updateNow();
  }
  function seekFrac(f) {
    if (source === 'spotify') {
      const ms = Math.round(f * (sp.dur || 0));
      if (sp.canSeek && XP) XP.spotify.send('seek ' + ms);
      else if (Spot.connected()) Spot.api('PUT', '/me/player/seek?position_ms=' + ms);
      return;
    }
    if (Engine.duration) Engine.seek(f * Engine.duration);
  }
  function seekBy(s) { if (source === 'local' && Engine.duration) Engine.seek(Engine.time + s); }

  /* ---------------- Spotify como fuente ---------------- */
  function onSpotify(s) {
    const antes = sp;
    sp = s || { found: false };
    const status = sp.found ? sp.status : '';
    const empezo = status === 'Playing' && spPrevStatus !== 'Playing';
    spPrevStatus = status;
    if (empezo && setting('spAuto') && source !== 'spotify') useSpotify(true);
    if (empezo && setting('noMix') && (!Engine.paused || Engine.melodyOn)) { Engine.pause(); Engine.melody(false); }
    if (!sp.found && source === 'spotify' && antes.found) { /* Spotify se cerró: se vuelve a tu música */ source = 'local'; Engine.stopLoop(); applySource(); }
    if (source === 'spotify') { updateArt(); updateNow(); }
  }
  function useSpotify(on) {
    source = on ? 'spotify' : 'local';
    if (on && setting('loop')) Engine.startLoop();
    if (!on) Engine.stopLoop();
    applySource();
  }
  function applySource() {
    document.documentElement.dataset.src = source;
    $('src').textContent = source === 'spotify' ? 'SPOTIFY' : 'MI MÚSICA';
    $('scr-badge').innerHTML = $('mbadge').innerHTML = source === 'spotify' ? '<svg><use href="#i-spotify"/></svg>Spotify' : '';
    $('stop').disabled = false;
    render(); updateArt(); updateNow();
  }
  const spPos = () => {
    if (!sp.found) return 0;
    let p = sp.pos || 0;
    if (sp.status === 'Playing' && sp.upd) p += Date.now() - sp.upd;
    return clamp(p, 0, sp.dur || p);
  };

  /* ---------------- Pantalla, textos y estado ---------------- */
  let artShown = '';
  function updateArt() {
    let url = null;
    if (source === 'spotify') url = sp.cover || null;
    else url = (setting('useCover') && trackCover) || (setting('image') && setting('image').url) || null;
    if (url === artShown) return;
    artShown = url;
    for (const [scr, img] of [['screen', 'art'], ['mscreen', 'mart']]) {
      const s = $(scr), im = $(img);
      if (url) { im.src = url; s.style.setProperty('--cover-bg', `url("${url}")`); } else { im.removeAttribute('src'); s.style.removeProperty('--cover-bg'); }
      s.classList.toggle('has-art', !!url);
    }
    const f = $('fart'); if (url) f.src = url; else f.removeAttribute('src');
    $('full').classList.toggle('has-art', !!url);
    if (url) { const im = new Image(); im.onload = () => Vis.setCover(im); im.src = url; } else Vis.setCover(null);
  }
  function info() {
    if (source === 'spotify') {
      if (!sp.found) return { title: 'Spotify', artist: '', playing: false, status: 'Esperando a Spotify…' };
      const playing = sp.status === 'Playing';
      return { title: sp.title || 'Spotify', artist: sp.artist || '', playing, status: playing ? 'Reproduciendo' : sp.status === 'Paused' ? 'En pausa' : 'Detenido' };
    }
    if (Engine.melodyOn) return { title: 'Melodía generada', artist: 'Reproductor XP', playing: true, status: 'Melodía' };
    const t = curTrack();
    const playing = !!t && !Engine.paused;
    return { title: t ? t.title : 'Sin canción', artist: t ? t.artist : '', playing, status: !t ? 'Detenido' : playing ? 'Reproduciendo' : Engine.time > 0 ? 'En pausa' : 'Detenido' };
  }
  function updateNow() {
    const i = info();
    const line = i.artist ? `${i.title} — ${i.artist}` : i.title;
    setMarquee($('nowt'), line); setMarquee($('mnow'), line);
    $('status').textContent = i.status;
    $('ft').textContent = i.title; $('fa').textContent = i.artist;
    for (const id of ['play', 'mPlay']) {
      const b = $(id);
      b.querySelector('use').setAttribute('href', i.playing ? '#i-pause' : '#i-play');
      b.setAttribute('aria-label', i.playing ? 'Pausa' : 'Reproducir');
    }
    $('taskt').textContent = i.title;
    const key = i.playing + '|' + line;
    if (key !== lastSent && XP) { lastSent = key; XP.state({ playing: i.playing, title: line }); }
    mediaSession(i);
    $('hint').hidden = !!list.length || source === 'spotify' || Engine.melodyOn;
  }
  function mediaSession(i) {
    if (!('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    if (source === 'spotify' || (!curTrack() && !Engine.melodyOn)) { ms.metadata = null; return; }
    const art = trackCover ? [{ src: trackCover, sizes: '512x512' }] : [];
    if (!ms.metadata || ms.metadata.title !== i.title || ms.metadata.artist !== i.artist) {
      try { ms.metadata = new MediaMetadata({ title: i.title, artist: i.artist, album: (curTrack() || {}).album || '', artwork: art }); } catch (e) {}
    }
    ms.playbackState = i.playing ? 'playing' : 'paused';
  }
  function tick() {
    let pos = 0, dur = 0, can = false;
    if (source === 'spotify') { pos = spPos() / 1000; dur = (sp.dur || 0) / 1000; can = sp.found && (sp.canSeek || Spot.connected()) && dur > 0; }
    else if (Engine.melodyOn) { pos = 0; dur = 0; }
    else { pos = Engine.time; dur = Engine.duration; can = dur > 0; }
    $('cur').textContent = fmt(pos); $('dur').textContent = fmt(dur);
    for (const id of ['seek', 'mseek']) {
      const r = $(id); r.disabled = !can;
      if (!seeking) { r.value = dur ? Math.round(pos / dur * 1000) : 0; paintRange(r); }
    }
    $('prev').disabled = $('next').disabled = source === 'spotify' ? !sp.found : false;
  }

  /* ---------------- Eventos del motor ---------------- */
  const el = Engine.el;
  el.addEventListener('play', () => { updateNow(); });
  el.addEventListener('pause', () => { updateNow(); });
  el.addEventListener('ended', () => next(true));
  el.addEventListener('loadedmetadata', () => {
    const t = curTrack();
    if (t && Engine.duration && Math.abs((t.dur || 0) - Engine.duration) > 1) { t.dur = Engine.duration; render(); save(); }
    updateNow();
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

  if ('mediaSession' in navigator) {
    const ms = navigator.mediaSession;
    const h = (a, f) => { try { ms.setActionHandler(a, f); } catch (e) {} };
    h('play', () => { if (Engine.paused) toggle(); }); h('pause', () => { if (!Engine.paused) toggle(); });
    h('previoustrack', prev); h('nexttrack', () => next(false)); h('stop', stop);
    h('seekto', d => { if (d.seekTime != null) Engine.seek(d.seekTime); });
  }

  /* ---------------- Interacción con la lista ---------------- */
  function wireList() {
    const ol = $('list');
    const idx = e => { const li = e.target.closest('li[data-i]'); return li ? +li.dataset.i : -1; };
    ol.addEventListener('click', e => {
      const i = idx(e); if (i < 0) return;
      if (e.ctrlKey) { sel.has(i) ? sel.delete(i) : sel.add(i); anchor = i; }
      else if (e.shiftKey && anchor >= 0) { sel = new Set(); for (let k = Math.min(anchor, i); k <= Math.max(anchor, i); k++) sel.add(k); }
      else { sel = new Set([i]); anchor = i; }
      render();
    });
    ol.addEventListener('dblclick', e => { const i = idx(e); if (i >= 0) playIndex(i); });
    ol.addEventListener('keydown', e => {
      if (e.key === 'Delete') { remove([...sel]); e.preventDefault(); }
      else if (e.key === 'Enter' && sel.size) { playIndex([...sel][0]); e.preventDefault(); }
      else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && list.length) {
        const base = sel.size ? [...sel][sel.size - 1] : -1, n = clamp(base + (e.key === 'ArrowDown' ? 1 : -1), 0, list.length - 1);
        sel = new Set([n]); anchor = n; render();
        const li = ol.querySelector(`li[data-i="${n}"]`); if (li) li.scrollIntoView({ block: 'nearest' });
        e.preventDefault(); e.stopPropagation();
      } else if (e.key === 'a' && e.ctrlKey) { sel = new Set(list.map((t, i) => i)); render(); e.preventDefault(); }
    });
    // Reordenar arrastrando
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
    $('lClr').onclick = () => { if (list.length && confirmClear()) clearAll(); };
    $('lFind').addEventListener('input', e => { filtro = e.target.value; render(); });
  }
  let clrArm = 0;
  function confirmClear() {
    if (Date.now() - clrArm < 3000) return true;
    clrArm = Date.now(); toast('Pulsa «Vaciar» otra vez para confirmar'); return false;
  }

  /* Barras de progreso */
  function wireSeek(id) {
    const r = $(id);
    r.addEventListener('input', () => { seeking = true; });
    r.addEventListener('change', () => { seekFrac(r.value / 1000); seeking = false; });
    r.addEventListener('pointerup', () => setTimeout(() => { seeking = false; }, 50));
  }

  return {
    restore, add, render, wireList, wireSeek, toggle, next: () => next(false), prev, stop, seekBy, playIndex, updateNow, updateArt, tick,
    onSpotify, useSpotify, goLocal,
    get source() { return source; }, get sp() { return sp; }, get count() { return list.length; },
    visState() {
      if (source === 'spotify') return { mode: sp.found ? 'spotify' : 'idle', playing: sp.status === 'Playing', posMs: spPos() };
      if (Engine.melodyOn || (curTrack() && !Engine.paused)) return { mode: 'local', playing: true, posMs: 0 };
      return { mode: 'idle', playing: false, posMs: 0 };
    }
  };
})();
