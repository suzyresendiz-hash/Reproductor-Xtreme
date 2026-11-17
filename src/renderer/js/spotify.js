'use strict';
/* =============================================================================
   Spotify
   1) Aquí dentro: reproductor oficial de Spotify (Web Playback SDK). Premium.
   2) La app de Spotify: se abre y se controla desde aquí (cualquier cuenta).
   3) Biblioteca: playlists, "Canciones que te gustan" y búsqueda.
============================================================================= */
const Spot = (() => {
  let conectado = false, streaming = false, st0 = {}, wv = { widevine: false, firma: false };
  let lastApp = { found: false };            // último estado de la app de Spotify (vía Windows)
  const web = { p: null, id: '', ready: false, active: false, loading: false, fail: '', last: null, eme: null };
  let lib = { pl: [], tr: [], src: null, next: null, busy: false, gen: 0, sel: null };
  let launchT = 0, esperando = 0;

  const msg = (id, t, err) => { const m = $(id); if (!m) return; m.textContent = t || ''; m.classList.toggle('err', !!err); };
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  /* ======================= Órdenes (según dónde suene) ======================= */
  function cmd(c, arg) {
    if (web.active && web.p) {
      try { web.p.activateElement && web.p.activateElement(); } catch (e) {}
      const p = web.p;
      if (c === 'toggle') p.togglePlay(); else if (c === 'play') p.resume(); else if (c === 'pause') p.pause();
      else if (c === 'next') p.nextTrack(); else if (c === 'prev') p.previousTrack(); else if (c === 'seek') p.seek(Math.round(arg));
      setTimeout(syncWeb, 350);
      return;
    }
    if (!XP) return;
    if (c === 'seek') {
      if (lastApp.canSeek) XP.spotify.send('seek ' + Math.round(arg));
      else if (conectado) api('PUT', '/me/player/seek?position_ms=' + Math.round(arg));
      return;
    }
    XP.spotify.send(c);
  }
  const canSeek = () => web.active || !!lastApp.canSeek || conectado;
  let volT = 0;
  function volume(v) {
    if (!web.p) return;
    clearTimeout(volT);
    volT = setTimeout(() => { try { web.p.setVolume(Math.pow(clamp(v, 0, 100) / 100, 2)); } catch (e) {} }, 60);
  }

  /* ======================= La app de Spotify ======================= */
  async function launch(play) {
    if (!XP) return;
    msg('spMsg', 'Abriendo Spotify…'); toast('Abriendo Spotify…');
    onLaunch(await XP.spotify.launch({ play: !!play }), play);
  }
  function onLaunch(r, play) {
    if (!r || !r.ok) {
      msg('spMsg', 'No encontré la app de Spotify en este equipo. Puedes instalarla (es gratis) o escuchar aquí dentro con Premium.', true);
      $('spWeb').hidden = false; return;
    }
    $('spWeb').hidden = true; esperando = Date.now(); clearTimeout(launchT);
    launchT = setTimeout(() => { if (!Player.sp.found) msg('spMsg', 'Spotify está abierto. Pon una canción y aparecerá aquí' + (play ? '.' : ' (o usa «Abrir y reproducir»).')); }, 9000);
  }
  function onApp(s) {
    lastApp = Object.assign({ via: 'app' }, s || { found: false });
    if (s && s.ok === false && !web.ready) msg('spMsg', 'Windows no dejó leer lo que suena en la app de Spotify (' + (s.error || 'error') + ').', true);
    if (lastApp.found) { esperando = 0; if (!$('spMsg').classList.contains('err')) msg('spMsg', ''); }
    if (!web.active) { Player.onSpotify(lastApp); paintNow(lastApp); }
  }

  /* ======================= Aquí dentro (Web Playback SDK) ======================= */
  async function checkEme() {
    if (web.eme) return true;
    try {
      await navigator.requestMediaKeySystemAccess('com.widevine.alpha', [{ initDataTypes: ['cenc'], audioCapabilities: [{ contentType: 'audio/mp4; codecs="mp4a.40.2"' }] }]);
      web.eme = true;
    } catch (e) { web.eme = false; }
    return web.eme;
  }
  async function refreshChecks() {
    if (!XP) return;
    wv = await XP.spotify.widevine();
    const eme = await checkEme();
    const set = (id, cls, txt) => { const li = $(id); li.className = cls; if (txt) li.querySelector('span').textContent = txt; };
    set('ckAcc', conectado && streaming ? 'ok' : 'bad', conectado && !streaming ? 'Cuenta conectada: vuelve a conectarla para poder reproducir aquí' : 'Cuenta de Spotify conectada');
    $('spLogin').querySelector('span').textContent = conectado ? 'Volver a conectar' : 'Conectar';
    set('ckWv', eme ? 'ok' : 'wait', eme ? 'Componente de audio protegido listo' : web.wvDescargado ? 'Componente descargado: reinicia el programa para usarlo' : 'Componente de audio protegido: se descarga solo la primera vez (necesita internet)');
    set('ckSig', wv.firma ? 'ok' : 'bad', wv.firma ? 'Programa activado para Spotify' : 'Falta activar el programa (una sola vez)');
    const listo = web.ready;
    set('ckRdy', listo ? 'ok' : web.fail ? 'bad' : web.loading ? 'wait' : '', listo ? 'Listo: aparece en Spotify como «Reproductor XP»' : web.fail ? 'No se pudo iniciar: ' + web.fail : web.loading ? 'Iniciando el reproductor…' : 'Reproductor aquí dentro');
    $('spTransfer').hidden = !listo;
    if (conectado && streaming && eme && wv.firma) webInit();
  }
  function webFail(m) { web.fail = m; web.loading = false; refreshChecks(); }
  function webInit() {
    if (web.p || web.loading) return;
    web.loading = true; web.fail = '';
    const timer = setTimeout(() => { if (!web.ready) webFail('tardó demasiado en iniciar (¿hay internet?)'); }, 25000);
    window.onSpotifyWebPlaybackSDKReady = () => {
      const p = new Spotify.Player({
        name: 'Reproductor XP', volume: Math.pow((setting('muted') ? 0 : setting('vol')) / 100, 2),
        getOAuthToken: cb => XP.spotify.token().then(t => (t ? cb(t) : webFail('la sesión caducó: vuelve a conectar la cuenta')))
      });
      p.addListener('ready', e => { clearTimeout(timer); web.id = e.device_id; web.ready = true; web.loading = false; web.fail = ''; refreshChecks(); toast('Spotify listo para sonar aquí'); });
      p.addListener('not_ready', () => { web.ready = false; refreshChecks(); });
      p.addListener('initialization_error', e => webFail(/EME|keysystem|DRM|widevine/i.test(e.message) ? 'este equipo no tiene el componente de audio protegido' : e.message));
      p.addListener('authentication_error', () => webFail('permiso insuficiente: vuelve a conectar la cuenta'));
      p.addListener('account_error', () => webFail('hace falta Spotify Premium para escuchar aquí dentro'));
      p.addListener('playback_error', e => {
        msg('spInfo', 'Spotify no dejó reproducir aquí (' + (e && e.message || 'error') + '). ' + (wv.firma ? 'Prueba de nuevo o usa la app.' : 'Falta activar el programa.'), true);
      });
      p.addListener('player_state_changed', onWebState);
      web.p = p;
      p.connect().then(ok => { if (!ok) webFail('no se pudo conectar'); }).catch(e => webFail(e && e.message || 'error'));
    };
    if (window.Spotify) return window.onSpotifyWebPlaybackSDKReady();
    const sc = document.createElement('script');
    sc.src = 'https://sdk.scdn.co/spotify-player.js'; sc.async = true;
    sc.onerror = () => { clearTimeout(timer); webFail('sin conexión con Spotify'); };
    document.head.append(sc);
  }
  function onWebState(s) {
    const t = s && s.track_window && s.track_window.current_track;
    if (!t) {
      if (web.active) { web.active = false; Player.onSpotify(lastApp); paintNow(lastApp); }
      return;
    }
    web.active = true;
    const imgs = (t.album && t.album.images) || [];
    const big = imgs.slice().sort((a, b) => (b.width || 0) - (a.width || 0))[0];
    const st = {
      ok: true, found: true, via: 'aqui', key: t.uri, title: t.name, artist: (t.artists || []).map(a => a.name).join(', '), album: t.album ? t.album.name : '',
      status: s.paused ? 'Paused' : 'Playing', pos: s.position, dur: s.duration, upd: Date.now(), cover: big ? big.url : null,
      canSeek: true, canNext: !(s.disallows && s.disallows.skipping_next), canPrev: true
    };
    web.last = st;
    Player.onSpotify(st); paintNow(st);
  }
  async function syncWeb() { if (web.p && web.active) { try { onWebState(await web.p.getCurrentState()); } catch (e) {} } }
  setInterval(syncWeb, 5000);

  function paintNow(s) {
    const found = !!(s && s.found);
    $('spNow').hidden = !found; $('spOff').hidden = found;
    if (!found) return;
    $('spT').textContent = s.title || 'Spotify'; $('spA').textContent = s.artist || '';
    $('spWhere').textContent = (s.status === 'Playing' ? '▶ ' : '❚❚ ') + (s.via === 'aqui' ? 'Sonando aquí dentro' : 'Sonando en la app de Spotify');
    const img = $('spCov'); if (s.cover) { if (img.src !== s.cover) img.src = s.cover; } else img.removeAttribute('src');
  }

  /* ======================= Cuenta y biblioteca (Web API) ======================= */
  async function api(m, p, b) {
    if (!XP) return { status: 0, error: 'Sin conexión' };
    const r = await XP.spotify.api(m, p, b);
    if (r.auth) { conectado = false; showAccount(); refreshChecks(); }
    return r;
  }
  function errorTexto(r) {
    const reason = r.data && r.data.error && r.data.error.reason;
    if (r.status === 403 || reason === 'PREMIUM_REQUIRED') return 'Spotify solo deja elegir canciones con una cuenta Premium. Con tu cuenta puedes usar la app de Spotify y controlarla desde aquí.';
    if (r.status === 404 || reason === 'NO_ACTIVE_DEVICE') return 'No hay dónde reproducir: activa «Escuchar aquí dentro» o abre la app de Spotify.';
    if (r.status === 429) return 'Spotify pidió esperar un momento. Inténtalo en ' + (r.retry || 30) + ' segundos.';
    if (r.status === 0) return r.error || 'Sin conexión con Spotify.';
    return (r.data && r.data.error && r.data.error.message) || 'Spotify respondió con un error (' + r.status + ').';
  }
  function showAccount() { $('spLib').hidden = !conectado; }

  const img = (imgs, s) => { const a = (imgs || []).filter(Boolean); if (!a.length) return ''; return a.reduce((p, c) => (Math.abs((c.width || 300) - s) < Math.abs((p.width || 300) - s) ? c : p)).url || ''; };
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
    $('spPl').innerHTML = pl.map((p, i) => `<li data-i="${i}" title="Doble clic para reproducirla">${p.liked ? '<span class="lk">♥</span>' : p.img ? `<img src="${esc(p.img)}" alt="">` : '<span class="lk">♪</span>'}<span class="tt">${esc(p.name)}</span></li>`).join('');
  }
  function openPlaylist(i) {
    const p = lib.pl[i]; if (!p) return;
    $('spPl').querySelectorAll('li').forEach(li => li.classList.toggle('sel', +li.dataset.i === i));
    lib.sel = p; $('spTh').textContent = p.name; $('spPlayPl').hidden = !p.uri && !p.liked;
    lib.src = p.liked ? { path: '/me/tracks?limit=50', map: x => norm(x && (x.track || x.item)) } : { path: '/playlists/' + encodeURIComponent(p.id) + '/items?limit=100', map: x => norm(x && (x.item || x.track)) };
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
      $('spTr').innerHTML = `<li class="empty">${esc(blocked ? 'Spotify no deja ver las canciones de playlists de otras personas desde apps nuevas. Usa «▶ Todo» para reproducirla completa.' : errorTexto(r))}</li>`;
      return;
    }
    const d = s.pick ? s.pick(r.data) : r.data;
    lib.tr = lib.tr.concat((d.items || []).map(s.map).filter(Boolean));
    lib.next = d.next || null;
    $('spTr').innerHTML = lib.tr.length
      ? lib.tr.map((t, i) => `<li data-i="${i}" title="Doble clic para reproducir">${t.img ? `<img src="${esc(t.img)}" alt="">` : ''}<span class="tt">${esc(t.name)}<small>— ${esc(t.artist)}</small></span><span class="d">${fmt(t.dur)}</span></li>`).join('') + (lib.next ? '<li class="more"><span class="tt">Cargar más…</span></li>' : '')
      : '<li class="empty">No hay canciones aquí.</li>';
  }
  async function deviceFor(where) {
    if (where === 'aqui') {
      if (web.ready && web.id) return { id: web.id };
      return { error: 'Escuchar aquí dentro todavía no está listo (mira la lista de arriba). Mientras, cambia a «Suena en la app».' };
    }
    for (let k = 0; k < 16; k++) {
      const r = await api('GET', '/me/player/devices');
      if (r.status !== 200) return { error: errorTexto(r) };
      const ds = (r.data.devices || []).filter(d => !d.is_restricted && d.id !== web.id);
      const d = ds.find(d => d.is_active) || ds.find(d => d.type === 'Computer') || ds[0];
      if (d) return { id: d.id };
      if (k === 0) { msg('spInfo', 'Abriendo Spotify en tu PC…'); await XP.spotify.launch({}); }
      await sleep(1500);
    }
    return { error: 'Spotify no apareció. Ábrelo, pon cualquier canción y vuelve a intentarlo.' };
  }
  async function playBody(body) {
    msg('spInfo', '');
    const where = $('spWhereSel').value;
    const d = await deviceFor(where);
    if (d.error) return msg('spInfo', d.error, true);
    if (where === 'aqui' && web.p) { try { web.p.activateElement(); } catch (e) {} }
    const r = await api('PUT', '/me/player/play?device_id=' + encodeURIComponent(d.id), body);
    if (r.status >= 200 && r.status < 300) Player.useSpotify(true);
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

  /* ======================= Arranque ======================= */
  async function init() {
    if (!XP) { refreshChecks(); return; }
    st0 = await XP.spotify.state();
    conectado = !!st0.conectado; streaming = !!st0.streaming;
    $('spRedir').value = st0.redirect; $('spCid').value = st0.clientId || '';
    if (st0.fijo) $('spCfg').hidden = true;
    if (!st0.clientId && !st0.fijo) $('spCfg').open = true;
    showAccount();
    if (st0.now) onApp(st0.now);
    XP.spotify.onNow(onApp);
    XP.spotify.onLaunch(r => onLaunch(r));
    XP.spotify.onWidevine(() => { web.wvDescargado = true; refreshChecks(); });
    if (conectado) loadPlaylists();
    refreshChecks();
    setInterval(() => { if (!web.ready) refreshChecks(); }, 15000);

    $('spOpen').onclick = () => launch(false);
    $('spOpenPlay').onclick = () => launch(true);
    $('spWeb').onclick = () => XP.openUrl('https://www.spotify.com/download/windows/');
    $('spDash').onclick = () => XP.spotify.dashboard();
    $('spCopy').onclick = () => navigator.clipboard.writeText($('spRedir').value).then(() => toast('Copiado'), () => $('spRedir').select());
    $('spRedir').onclick = e => e.target.select();
    $('spCid').addEventListener('change', e => XP.spotify.setClient(e.target.value));
    $('spLogin').onclick = async () => {
      const cid = $('spCid').value.trim();
      if (!st0.fijo) {
        if (!/^[0-9a-f]{32}$/i.test(cid)) { $('spCfg').open = true; msg('spSetMsg', 'Primero haz la configuración inicial (abajo) y pega tu Client ID: 32 letras y números.', true); return; }
        await XP.spotify.setClient(cid);
      }
      msg('spSetMsg', 'Se abrió tu navegador: acepta el permiso y vuelve aquí…');
      const r = await XP.spotify.login();
      if (!r.ok) return msg('spSetMsg', r.error, true);
      msg('spSetMsg', ''); conectado = true; streaming = true; showAccount(); toast('Cuenta de Spotify conectada'); loadPlaylists(); refreshChecks();
    };
    let reiniciar = false;
    $('spActivate').onclick = async () => {
      if (reiniciar) return XP.spotify.relaunch();
      const r = await XP.spotify.activate();
      if (!r.ok) return msg('spSetMsg', r.error, true);
      msg('spSetMsg', 'Se abrió una ventana con los pasos (correo y un código). Cuando diga «Listo», pulsa «Reiniciar».');
      reiniciar = true; $('spActivate').querySelector('span').textContent = 'Reiniciar';
    };
    $('spTransfer').onclick = async () => {
      if (!web.ready) return;
      try { web.p.activateElement(); } catch (e) {}
      const r = await api('PUT', '/me/player', { device_ids: [web.id], play: true });
      if (r.status >= 200 && r.status < 300) { Player.useSpotify(true); toast('Ahora Spotify suena aquí'); }
      else msg('spInfo', errorTexto(r), true);
    };
    $('spOut').onclick = async () => { await XP.spotify.logout(); conectado = false; streaming = false; showAccount(); refreshChecks(); toast('Cuenta desconectada'); };
    $('spGo').onclick = search;
    $('spQ').addEventListener('keydown', e => { if (e.key === 'Enter') search(); e.stopPropagation(); });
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

  return { init, cmd, volume, canSeek, launch, api, connected: () => conectado, get webReady() { return web.ready; }, get webActive() { return web.active; } };
})();
