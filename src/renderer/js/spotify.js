'use strict';
/* =============================================================================
   Pestaña Spotify
   - Abrir la app de Spotify y controlarla (cualquier cuenta).
   - Opcional: conectar la cuenta para ver playlists y buscar (Premium para elegir canciones).
============================================================================= */
const Spot = (() => {
  let conectado = false, launchT = 0, esperando = 0;
  let lib = { pl: [], tr: [], src: null, next: null, busy: false, gen: 0, sel: null };

  const msg = (id, t, err) => { const m = $(id); m.textContent = t || ''; m.classList.toggle('err', !!err); };

  /* ---------------- Abrir la app ---------------- */
  async function launch(play) {
    if (!XP) return;
    msg('spMsg', 'Abriendo Spotify…');
    toast('Abriendo Spotify…');
    const r = await XP.spotify.launch({ play: !!play });
    onLaunch(r, play);
  }
  function onLaunch(r, play) {
    if (!r || !r.ok) {
      msg('spMsg', 'No encontré la app de Spotify en este equipo. Instálala (es gratis) y vuelve a pulsar «Abrir Spotify».', true);
      $('spWeb').hidden = false;
      toast('No encontré la app de Spotify', true);
      return;
    }
    $('spWeb').hidden = true;
    esperando = Date.now();
    clearTimeout(launchT);
    launchT = setTimeout(() => {
      if (!Player.sp.found) msg('spMsg', 'Spotify está abierto. Pon una canción y aparecerá aquí' + (play ? '.' : ' (o pulsa «Abrir y reproducir»).'));
    }, 9000);
  }

  /* ---------------- Estado que llega de Windows ---------------- */
  function onNow(s) {
    Player.onSpotify(s);
    const found = !!(s && s.found);
    $('spOff').hidden = found; $('spNow').hidden = !found;
    if (s && s.ok === false) {
      msg('spMsg', 'Windows no dejó leer lo que suena en Spotify (' + (s.error || 'error') + '). Aun así puedes abrirlo desde aquí.', true);
    } else if (!found && esperando && Date.now() - esperando < 9000) {
      msg('spMsg', 'Abriendo Spotify…');
    }
    if (!found) return;
    esperando = 0; msg('spMsg', '');
    $('spT').textContent = s.title || 'Spotify';
    $('spA').textContent = s.artist || '';
    $('spAl').textContent = s.album || '';
    const playing = s.status === 'Playing';
    $('spS').innerHTML = playing ? '<svg><use href="#i-play"/></svg>Sonando en Spotify' : 'En pausa';
    $('spPlay').querySelector('use').setAttribute('href', playing ? '#i-pause' : '#i-play');
    const img = $('spCov');
    if (s.cover) { if (img.src !== s.cover) img.src = s.cover; img.hidden = false; } else img.hidden = true;
    $('spPrev').disabled = s.canPrev === false; $('spNext').disabled = s.canNext === false;
  }
  function tick() {
    const s = Player.sp; if (!s.found) return;
    let p = s.pos || 0; if (s.status === 'Playing' && s.upd) p += Date.now() - s.upd;
    p = clamp(p, 0, s.dur || p);
    $('spCur').textContent = fmt(p / 1000); $('spDur').textContent = fmt((s.dur || 0) / 1000);
    const r = $('spSeek');
    r.disabled = !(s.canSeek || conectado) || !s.dur;
    if (!r.matches(':active')) { r.value = s.dur ? Math.round(p / s.dur * 1000) : 0; paintRange(r); }
  }

  /* ---------------- Cuenta (Web API) ---------------- */
  async function api(m, p, b) {
    if (!XP) return { status: 0, error: 'Sin conexión' };
    const r = await XP.spotify.api(m, p, b);
    if (r.auth) { conectado = false; showAccount(); }
    return r;
  }
  function errorTexto(r) {
    const reason = r.data && r.data.error && r.data.error.reason;
    if (r.status === 403 || reason === 'PREMIUM_REQUIRED') return 'Spotify solo deja elegir canciones desde otros programas con una cuenta Premium. Los botones de arriba sí funcionan con tu cuenta.';
    if (r.status === 404 || reason === 'NO_ACTIVE_DEVICE') return 'Spotify no está abierto en ningún dispositivo. Pulsa «Abrir Spotify» e inténtalo de nuevo.';
    if (r.status === 429) return 'Spotify pidió esperar un momento (demasiadas solicitudes). Inténtalo en ' + (r.retry || 30) + ' segundos.';
    if (r.status === 0) return r.error || 'Sin conexión con Spotify.';
    return (r.data && r.data.error && r.data.error.message) || 'Spotify respondió con un error (' + r.status + ').';
  }
  function showAccount() {
    $('spSetup').hidden = conectado; $('spLib').hidden = !conectado;
    $('spVolBox').hidden = !conectado;
  }
  async function init() {
    if (!XP) { onNow({ ok: false, error: 'abre el programa .exe' }); return; }
    const st = await XP.spotify.state();
    conectado = !!st.conectado;
    $('spRedir').value = st.redirect;
    $('spCid').value = st.clientId || '';
    if (st.fijo) $('spCfg').hidden = true;
    showAccount();
    if (st.now) onNow(st.now);
    XP.spotify.onNow(onNow);
    XP.spotify.onLaunch(r => onLaunch(r));
    if (conectado) loadPlaylists();

    $('spOpen').onclick = () => launch(false);
    $('spOpenPlay').onclick = () => launch(true);
    $('spShow').onclick = () => launch(false);
    $('spWeb').onclick = () => XP.openUrl('https://www.spotify.com/download/windows/');
    $('spPlay').onclick = () => XP.spotify.send('toggle');
    $('spPrev').onclick = () => XP.spotify.send('prev');
    $('spNext').onclick = () => XP.spotify.send('next');
    $('spSeek').addEventListener('change', e => {
      const s = Player.sp, ms = Math.round(e.target.value / 1000 * (s.dur || 0));
      if (s.canSeek) XP.spotify.send('seek ' + ms); else if (conectado) api('PUT', '/me/player/seek?position_ms=' + ms);
    });
    let volT = 0;
    $('spVol').addEventListener('input', e => { clearTimeout(volT); volT = setTimeout(() => api('PUT', '/me/player/volume?volume_percent=' + e.target.value), 250); });

    $('spDash').onclick = () => XP.spotify.dashboard();
    $('spCopy').onclick = () => { navigator.clipboard.writeText($('spRedir').value).then(() => toast('Copiado'), () => { $('spRedir').select(); }); };
    $('spRedir').onclick = e => e.target.select();
    $('spCid').addEventListener('change', e => XP.spotify.setClient(e.target.value));
    $('spLogin').onclick = async () => {
      const cid = $('spCid').value.trim();
      if (!st.fijo) {
        if (!/^[0-9a-f]{32}$/i.test(cid)) { $('spCfg').open = true; msg('spSetMsg', 'Primero haz la configuración inicial (abajo) y pega tu Client ID: son 32 letras y números.', true); return; }
        await XP.spotify.setClient(cid);
      }
      msg('spSetMsg', 'Se abrió tu navegador: acepta el permiso y vuelve aquí…');
      const r = await XP.spotify.login();
      if (!r.ok) return msg('spSetMsg', r.error, true);
      msg('spSetMsg', ''); conectado = true; showAccount(); toast('Cuenta de Spotify conectada'); loadPlaylists();
    };
    $('spOut').onclick = async () => { await XP.spotify.logout(); conectado = false; showAccount(); toast('Cuenta desconectada'); };
    $('spGo').onclick = search;
    $('spQ').addEventListener('keydown', e => { if (e.key === 'Enter') search(); });

    // Listas de la biblioteca
    $('spPl').addEventListener('click', e => { const li = e.target.closest('li[data-i]'); if (li) openPlaylist(+li.dataset.i); });
    $('spPl').addEventListener('dblclick', e => { const li = e.target.closest('li[data-i]'); if (li) playPlaylist(lib.pl[+li.dataset.i]); });
    $('spTr').addEventListener('dblclick', e => { const li = e.target.closest('li[data-i]'); if (li) playTrack(+li.dataset.i); });
    $('spTr').addEventListener('click', e => {
      const li = e.target.closest('li[data-i]');
      if (li) { $('spTr').querySelectorAll('.sel').forEach(x => x.classList.remove('sel')); li.classList.add('sel'); }
      if (e.target.closest('.more')) page();
    });
    $('spPlayPl').onclick = () => { if (lib.sel) playPlaylist(lib.sel); };
  }

  /* ---------------- Biblioteca ---------------- */
  const img = (imgs, s) => { const a = (imgs || []).filter(Boolean); if (!a.length) return ''; const best = a.reduce((p, c) => (Math.abs((c.width || 300) - s) < Math.abs((p.width || 300) - s) ? c : p)); return best.url || ''; };
  const norm = t => t && t.uri && t.type !== 'episode' ? { uri: t.uri, name: t.name, artist: (t.artists || []).map(a => a.name).join(', '), dur: (t.duration_ms || 0) / 1000, img: img(t.album && t.album.images, 64) } : null;
  async function loadPlaylists() {
    $('spPl').innerHTML = '<li class="empty">Cargando…</li>';
    const pl = [{ liked: true, name: 'Canciones que te gustan', id: 'liked', uri: null }];
    let off = 0;
    for (let k = 0; k < 6; k++) {
      const r = await api('GET', '/me/playlists?limit=50&offset=' + off);
      if (r.status !== 200) { msg('spInfo', errorTexto(r), true); break; }
      (r.data.items || []).filter(Boolean).forEach(p => pl.push({ id: p.id, name: p.name, uri: p.uri, img: img(p.images, 64), total: p.items && typeof p.items.total === 'number' ? p.items.total : p.tracks && p.tracks.total }));
      if (!r.data.next) break; off += 50;
    }
    lib.pl = pl;
    $('spPl').innerHTML = pl.map((p, i) => `<li data-i="${i}" title="Doble clic para reproducirla completa">${p.liked ? '<span class="lk">♥</span>' : p.img ? `<img src="${esc(p.img)}" alt="">` : '<span class="lk">♪</span>'}<span class="tt">${esc(p.name)}</span>${p.total != null ? `<span class="d">${p.total}</span>` : ''}</li>`).join('');
  }
  function openPlaylist(i) {
    const p = lib.pl[i]; if (!p) return;
    $('spPl').querySelectorAll('li').forEach(li => li.classList.toggle('sel', +li.dataset.i === i));
    lib.sel = p;
    $('spTh').textContent = p.name; $('spPlayPl').hidden = !p.uri && !p.liked;
    lib.src = p.liked ? { path: '/me/tracks?limit=50', map: x => norm(x && (x.track || x.item)) }
      : { path: '/playlists/' + encodeURIComponent(p.id) + '/items?limit=100', map: x => norm(x && (x.item || x.track)) };
    page(true);
  }
  function search() {
    const q = $('spQ').value.trim(); if (!q) return;
    lib.sel = null; $('spPlayPl').hidden = true;
    $('spPl').querySelectorAll('.sel').forEach(x => x.classList.remove('sel'));
    $('spTh').textContent = 'Resultados: ' + q;
    lib.src = { path: '/search?type=track&limit=10&q=' + encodeURIComponent(q), pick: d => d.tracks, map: norm };
    page(true);
  }
  async function page(reset) {
    const s = lib.src; if (!s || (!reset && lib.busy)) return;
    const g = reset ? ++lib.gen : lib.gen;
    lib.busy = true;
    if (reset) { lib.tr = []; lib.next = s.path; $('spTr').innerHTML = '<li class="empty">Cargando…</li>'; }
    const path = lib.next && lib.next.startsWith('http') ? lib.next.replace(/^https:\/\/api\.spotify\.com\/v1/, '') : lib.next;
    const r = await api('GET', path);
    lib.busy = false;
    if (g !== lib.gen) return;
    if (r.status !== 200) {
      const blocked = r.status === 403 && lib.sel && !lib.sel.liked;
      $('spTr').innerHTML = `<li class="empty">${esc(blocked ? 'Spotify no deja ver las canciones de playlists de otras personas desde apps nuevas. Usa «Todo» para reproducirla completa.' : errorTexto(r))}</li>`;
      return;
    }
    const d = s.pick ? s.pick(r.data) : r.data;
    lib.tr = lib.tr.concat((d.items || []).map(s.map).filter(Boolean));
    lib.next = d.next || null;
    $('spTr').innerHTML = lib.tr.length
      ? lib.tr.map((t, i) => `<li data-i="${i}" title="Doble clic para reproducir">${t.img ? `<img src="${esc(t.img)}" alt="">` : ''}<span class="tt">${esc(t.name)}<small>— ${esc(t.artist)}</small></span><span class="d">${fmt(t.dur)}</span></li>`).join('') + (lib.next ? '<li class="more"><span class="tt">Cargar más…</span></li>' : '')
      : '<li class="empty">No hay canciones aquí.</li>';
  }
  async function device() {
    for (let k = 0; k < 16; k++) {
      const r = await api('GET', '/me/player/devices');
      if (r.status !== 200) return { error: errorTexto(r) };
      const ds = (r.data.devices || []).filter(d => !d.is_restricted);
      const d = ds.find(d => d.is_active) || ds.find(d => d.type === 'Computer') || ds[0];
      if (d) return { id: d.id };
      if (k === 0) { msg('spInfo', 'Abriendo Spotify en tu PC…'); await XP.spotify.launch({}); }
      await new Promise(r => setTimeout(r, 1500));
    }
    return { error: 'Spotify no apareció como dispositivo. Ábrelo, pon cualquier canción y vuelve a intentarlo.' };
  }
  async function playBody(body) {
    msg('spInfo', '');
    const d = await device();
    if (d.error) return msg('spInfo', d.error, true);
    const r = await api('PUT', '/me/player/play?device_id=' + encodeURIComponent(d.id), body);
    if (r.status >= 200 && r.status < 300) { Player.useSpotify(true); msg('spInfo', ''); }
    else msg('spInfo', errorTexto(r), true);
  }
  function playTrack(i) {
    const t = lib.tr[i]; if (!t) return;
    if (lib.sel && lib.sel.uri) playBody({ context_uri: lib.sel.uri, offset: { uri: t.uri } });
    else playBody({ uris: lib.tr.slice(i, i + 50).map(x => x.uri) });
  }
  function playPlaylist(p) {
    if (!p) return;
    if (p.uri) playBody({ context_uri: p.uri });
    else if (p.liked) { openPlaylist(0); setTimeout(() => lib.tr.length && playTrack(0), 1200); }
  }

  return { init, tick, launch, api, connected: () => conectado };
})();
