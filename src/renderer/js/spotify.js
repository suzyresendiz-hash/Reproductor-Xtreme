'use strict';
/* =============================================================================
   Spotify dentro de Biblioteca
   - Detecta si Spotify suena en la APP o en el NAVEGADOR y lo controla.
   - Con la cuenta conectada: playlists, "Me gusta", álbumes, recientes y búsqueda.
   - Al elegir una canción suena en la app o en el navegador (lo que elijas).
============================================================================= */
const Spot = (() => {
  let st = {}, conectado = false, usuario = null, appInstalada = false;
  let appState = { found: false };      // lo que dice Windows sobre la app de Spotify
  let apiState = null;                  // lo que dice tu cuenta (sirve para app y navegador)
  let premium = true;                   // se corrige si Spotify responde que hace falta Premium
  let view = null, stack = [], sel = -1, gen = 0;

  const msg = (id, t, err) => { const m = $(id); if (!m) return; m.textContent = t || ''; m.classList.toggle('err', !!err); };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const where = () => setting('spWhere') || (appInstalada ? 'app' : 'web');

  /* ======================= Estado: ¿dónde está sonando? ======================= */
  function publish() {
    const s = apiState && apiState.found ? apiState : appState;
    Player.onSpotify(s && s.found ? s : { found: false });
    paintDev();
  }
  function paintDev() {
    const s = apiState && apiState.found ? apiState : appState;
    const d = $('spDev'), t = d.querySelector('span');
    let txt = 'No detecto Spotify abierto', cls = '';
    if (s && s.found) {
      cls = s.status === 'Playing' ? 'on' : 'idle';
      txt = (s.via === 'web' ? 'Navegador' : 'App de Spotify') + (s.status === 'Playing' ? ' · sonando' : ' · en pausa');
    } else if (apiState && apiState.device) { cls = 'idle'; txt = (apiState.via === 'web' ? 'Navegador' : 'App de Spotify') + ' · abierto'; }
    d.className = 'spdev ' + cls; t.textContent = txt;
    $('spDot').className = 'libdot ' + cls;
  }
  function onApp(s) {
    appState = Object.assign({ via: 'app' }, s || { found: false });
    publish();
  }
  async function poll() {
    if (!conectado) return;
    const r = await api('GET', '/me/player?additional_types=episode');
    if (r.status === 200 && r.data && r.data.item) {
      const it = r.data.item, dev = r.data.device || {};
      const imgs = (it.album && it.album.images) || it.images || [];
      const big = imgs.slice().sort((a, b) => (b.width || 0) - (a.width || 0))[0];
      apiState = {
        ok: true, found: true, via: /web player|navegador|browser/i.test(dev.name || '') ? 'web' : 'app', device: dev.name || '',
        key: it.uri, title: it.name, artist: (it.artists || []).map(a => a.name).join(', ') || (it.show && it.show.name) || '', album: it.album ? it.album.name : '',
        status: r.data.is_playing ? 'Playing' : 'Paused', pos: r.data.progress_ms || 0, dur: it.duration_ms || 0, upd: Date.now(),
        cover: big ? big.url : (appState.found && appState.cover) || null, canSeek: premium, canNext: true, canPrev: true, volume: dev.volume_percent
      };
    } else if (r.status === 204 || r.status === 200) apiState = null;
    publish();
  }
  let pollT = 0;
  function schedulePoll() {
    clearTimeout(pollT);
    const rapido = Player.source === 'spotify' || ($('libSp').offsetParent !== null);
    pollT = setTimeout(async () => { try { await poll(); } catch (e) {} schedulePoll(); }, rapido ? 2500 : 7000);
  }

  /* ======================= Controles ======================= */
  async function cmd(c, arg) {
    const s = apiState && apiState.found ? apiState : null;
    if (conectado && s && premium) {
      let r;
      if (c === 'toggle') r = await api('PUT', s.status === 'Playing' ? '/me/player/pause' : '/me/player/play');
      else if (c === 'play') r = await api('PUT', '/me/player/play');
      else if (c === 'pause') r = await api('PUT', '/me/player/pause');
      else if (c === 'next') r = await api('POST', '/me/player/next');
      else if (c === 'prev') r = await api('POST', '/me/player/previous');
      else if (c === 'seek') r = await api('PUT', '/me/player/seek?position_ms=' + Math.round(arg));
      if (r && r.status >= 200 && r.status < 300) { setTimeout(poll, 450); return; }
      if (r && r.status === 403) premium = false; else if (r) { toast(errorTexto(r), true); return; }
    }
    // Sin Premium o sin cuenta: se usan los controles de Windows (funcionan con la app de Spotify)
    if (appState.found && XP) {
      if (c === 'seek') { if (appState.canSeek) XP.spotify.send('seek ' + Math.round(arg)); return; }
      XP.spotify.send(c); return;
    }
    if (s && s.via === 'web') toast('Spotify en el navegador solo se puede controlar desde aquí con Premium. Usa los botones de la página de Spotify.', true);
  }
  const canSeek = () => (conectado && premium && apiState && apiState.found) || !!appState.canSeek;
  let volT = 0;
  function volume(v) {
    if (!conectado || !premium || !apiState || Player.source !== 'spotify') return;
    clearTimeout(volT);
    volT = setTimeout(() => api('PUT', '/me/player/volume?volume_percent=' + clamp(Math.round(v), 0, 100)), 300);
  }

  /* ======================= Abrir la app o el navegador ======================= */
  async function launch(play) {
    if (!XP) return;
    const w = where();
    toast(w === 'web' ? 'Abriendo Spotify en tu navegador…' : 'Abriendo Spotify…');
    const r = w === 'web' ? await XP.spotify.open('web', null, 'https://open.spotify.com/') : await XP.spotify.launch({ play: !!play });
    if (!r || !r.ok) {
      if (w === 'app') { setting('spWhere', 'web'); $('spWhere').value = 'web'; toast('No encontré la app de Spotify: se abrirá en tu navegador.'); return XP.spotify.open('web', null, 'https://open.spotify.com/'); }
      toast('No se pudo abrir Spotify', true);
    }
  }
  const webUrl = uri => { const m = /^spotify:(track|album|playlist|artist|episode|show):(\w+)/.exec(uri || ''); return m ? `https://open.spotify.com/${m[1]}/${m[2]}` : 'https://open.spotify.com/'; };
  async function abrirEn(uri) {
    const w = where();
    return w === 'web' ? XP.spotify.open('web', null, webUrl(uri)) : XP.spotify.open('app', uri);
  }

  /* ======================= Cuenta y biblioteca ======================= */
  async function api(m, p, b) {
    if (!XP) return { status: 0, error: 'Sin conexión' };
    const r = await XP.spotify.api(m, p, b);
    if (r.auth) { conectado = false; showWizard(); }
    return r;
  }
  function errorTexto(r) {
    const reason = r.data && r.data.error && r.data.error.reason;
    if (r.status === 403 || reason === 'PREMIUM_REQUIRED') return 'Con cuenta gratis, Spotify no deja iniciar canciones desde otros programas. Se abrió en Spotify: pulsa ▶ allí.';
    if (r.status === 404 || reason === 'NO_ACTIVE_DEVICE') return 'Spotify no está abierto. Pulsa «Abrir» y vuelve a intentarlo.';
    if (r.status === 429) return 'Spotify pidió esperar un momento. Inténtalo en ' + (r.retry || 30) + ' segundos.';
    if (r.status === 0) return r.error || 'Sin conexión con Spotify.';
    return (r.data && r.data.error && r.data.error.message) || 'Spotify respondió con un error (' + r.status + ').';
  }
  const img = (imgs, s) => { const a = (imgs || []).filter(Boolean); if (!a.length) return ''; return a.reduce((p, c) => (Math.abs((c.width || 300) - s) < Math.abs((p.width || 300) - s) ? c : p)).url || ''; };
  const trk = t => t && t.uri && t.type !== 'episode' ? { kind: 'track', uri: t.uri, name: t.name, sub: (t.artists || []).map(a => a.name).join(', '), dur: (t.duration_ms || 0) / 1000, img: img(t.album && t.album.images, 64) } : null;
  const col = (kind, p) => p && p.uri ? { kind, id: p.id, uri: p.uri, name: p.name, sub: kind === 'album' ? (p.artists || []).map(a => a.name).join(', ') : (p.owner && p.owner.display_name) || '', img: img(p.images, 64) } : null;

  const VIEWS = {
    playlists: { title: 'Playlists', path: '/me/playlists?limit=50', map: p => col('playlist', p) },
    liked: { title: 'Canciones que te gustan', path: '/me/tracks?limit=50', map: x => trk(x && (x.track || x.item)), all: { liked: true } },
    albums: { title: 'Tus álbumes', path: '/me/albums?limit=50', map: x => col('album', x && x.album) },
    recent: { title: 'Escuchadas recientemente', path: '/me/player/recently-played?limit=50', map: x => trk(x && x.track), noNext: true }
  };
  function chip(v) {
    document.querySelectorAll('.spchips button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.v === v)));
    stack = [];
    const d = VIEWS[v];
    load({ title: d.title, path: d.path, map: d.map, all: d.all || null, noNext: d.noNext });
  }
  function search() {
    const q = $('spQ').value.trim(); if (!q) return;
    document.querySelectorAll('.spchips button').forEach(b => b.setAttribute('aria-selected', 'false'));
    stack = [];
    load({
      title: 'Resultados: ' + q, path: '/search?type=track,playlist,album&limit=10&q=' + encodeURIComponent(q),
      pick: d => ({ items: [].concat((d.tracks && d.tracks.items || []).map(trk), (d.playlists && d.playlists.items || []).map(p => col('playlist', p)), (d.albums && d.albums.items || []).map(a => col('album', a))), next: null })
    });
  }
  function openCol(it) {
    stack.push(view);
    if (it.kind === 'album') load({ title: it.name, path: '/albums/' + encodeURIComponent(it.id) + '/tracks?limit=50', map: t => trk(Object.assign({}, t, { album: { images: it.img ? [{ url: it.img, width: 64 }] : [] } })), all: { context: it.uri }, ctx: it.uri, img: it.img });
    else load({ title: it.name, path: '/playlists/' + encodeURIComponent(it.id) + '/items?limit=100', map: x => trk(x && (x.item || x.track)), all: { context: it.uri }, ctx: it.uri, own: it });
  }
  async function load(v) {
    const g = ++gen;
    view = Object.assign({ items: [], next: v.path, busy: false }, v); sel = -1;
    $('spTitle').textContent = v.title; $('spBack').hidden = !stack.length; $('spPlayAll').hidden = !v.all;
    $('spList').innerHTML = '<li class="empty">Cargando…</li>';
    await more(g);
  }
  async function more(g) {
    const v = view; if (!v || v.busy || !v.next) return;
    v.busy = true;
    const p = v.next.startsWith('http') ? v.next.replace(/^https:\/\/api\.spotify\.com\/v1/, '') : v.next;
    const r = await api('GET', p);
    v.busy = false;
    if (g !== gen) return;
    if (r.status !== 200) {
      const ajena = r.status === 403 && v.ctx;
      $('spList').innerHTML = `<li class="empty">${esc(ajena ? 'Spotify no deja ver las canciones de playlists de otras personas desde programas nuevos. Pulsa «▶ Reproducir todo» para escucharla.' : errorTexto(r))}</li>`;
      return;
    }
    const d = v.pick ? v.pick(r.data) : r.data;
    v.items = v.items.concat((d.items || []).map(v.map || (x => x)).filter(Boolean));
    v.next = v.noNext ? null : d.next || null;
    render();
  }
  function render() {
    const v = view;
    if (!v.items.length) { $('spList').innerHTML = '<li class="empty">No hay nada aquí todavía.</li>'; return; }
    $('spList').innerHTML = v.items.map((t, i) => {
      const pic = t.img ? `<img src="${esc(t.img)}" alt="">` : `<span class="lk">${t.kind === 'track' ? '♪' : t.kind === 'album' ? '◉' : '≡'}</span>`;
      const tag = t.kind === 'track' ? `<span class="d">${fmt(t.dur)}</span>` : `<span class="d">${t.kind === 'album' ? 'álbum' : 'playlist'} ›</span>`;
      return `<li data-i="${i}" class="${i === sel ? 'sel' : ''}" title="${t.kind === 'track' ? 'Doble clic para reproducir' : 'Clic para abrir · doble clic para reproducir'}">${pic}<span class="tt">${esc(t.name)}${t.sub ? `<small>— ${esc(t.sub)}</small>` : ''}</span>${tag}</li>`;
    }).join('') + (v.next ? '<li class="more">Cargar más…</li>' : '');
  }

  /* Reproducir: en la app o en el navegador; si la cuenta es gratis, se abre ahí para que pulses ▶ */
  async function deviceFor(w, ensure) {
    for (let k = 0; k < (ensure ? 14 : 1); k++) {
      const r = await api('GET', '/me/player/devices');
      if (r.status !== 200) return null;
      const ds = (r.data.devices || []).filter(d => !d.is_restricted);
      const web = d => /web player/i.test(d.name || '');
      const d = w === 'web' ? (ds.find(d => web(d) && d.is_active) || ds.find(web)) : (ds.find(d => !web(d) && d.is_active && d.type === 'Computer') || ds.find(d => !web(d) && d.type === 'Computer'));
      if (d) return d;
      if (!ensure) return null;
      if (k === 0) { msg('spInfo', w === 'web' ? 'Abriendo Spotify en tu navegador… (si te lo pide, inicia sesión allí)' : 'Abriendo la app de Spotify…'); await launch(false); }
      await sleep(1500);
    }
    return null;
  }
  async function playItems(body, uriAbrir) {
    msg('spInfo', '');
    const w = where();
    if (premium) {
      const d = await deviceFor(w, true);
      if (d) {
        const r = await api('PUT', '/me/player/play?device_id=' + encodeURIComponent(d.id), body);
        if (r.status >= 200 && r.status < 300) { Player.useSpotify(true); msg('spInfo', ''); setTimeout(poll, 600); return; }
        if (r.status !== 403) return msg('spInfo', errorTexto(r), true);
        premium = false;
      } else msg('spInfo', w === 'web' ? 'No vi el reproductor del navegador. Si es la primera vez, inicia sesión en open.spotify.com y pulsa ▶ una vez allí.' : 'No vi la app de Spotify abierta. Ábrela y vuelve a intentarlo.', true);
    }
    // Cuenta gratis: se abre la canción o la lista en Spotify para pulsar ▶ allí
    if (!premium) {
      await abrirEn(uriAbrir);
      msg('spInfo', 'Se abrió en ' + (w === 'web' ? 'tu navegador' : 'la app de Spotify') + ': pulsa ▶ allí. (Con cuenta gratis Spotify no deja iniciar canciones desde otros programas; los botones de aquí sí la controlan.)');
      Player.useSpotify(true);
    }
  }
  function playIndex(i) {
    const t = view.items[i]; if (!t) return;
    if (t.kind !== 'track') return playItems({ context_uri: t.uri }, t.uri);
    if (view.ctx) return playItems({ context_uri: view.ctx, offset: { uri: t.uri } }, t.uri);
    const uris = view.items.slice(i).filter(x => x.kind === 'track').slice(0, 50).map(x => x.uri);
    return playItems({ uris }, t.uri);
  }
  function playAll() {
    if (!view || !view.all) return;
    if (view.all.context) return playItems({ context_uri: view.all.context }, view.all.context);
    const uris = view.items.filter(x => x.kind === 'track').slice(0, 50).map(x => x.uri);
    if (uris.length) playItems({ uris }, uris[0]);
  }

  /* ======================= Asistente ======================= */
  function showWizard() {
    const cid = $('spCid').value.trim() || st.clientId || '';
    $('spWiz').hidden = conectado; $('spMain').hidden = !conectado;
    $('st1').classList.toggle('done', !!cid); $('st2').classList.toggle('done', !!cid);
    $('st3').classList.toggle('cur', !!cid && !conectado); $('st2').classList.toggle('cur', !cid);
    if (st.fijo) { $('st1').hidden = true; $('st2').hidden = true; }
    $('spUser').textContent = usuario ? `Cuenta: ${usuario.nombre} (${usuario.premium ? 'Premium' : 'Gratis'})` : '';
  }
  function showLib(on) {
    const tab = typeof on === 'string' ? on : on === false ? 'local' : 'sp', sp = tab === 'sp';
    setting('libTab', tab);
    $('libLocal').hidden = tab !== 'local'; $('libSp').hidden = !sp; $('libDir').hidden = tab !== 'dir';
    if (tab === 'dir' && window.Carpetas) Carpetas.pintar();
    document.querySelectorAll('.libtabs [data-lib]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.lib === tab)));
    if (sp && conectado && !view) chip('playlists');
    schedulePoll();
  }

  /* ======================= Arranque ======================= */
  async function init() {
    document.querySelectorAll('.libtabs [data-lib]').forEach(b => b.onclick = () => showLib(b.dataset.lib));
    if (!XP) { showWizard(); return; }
    st = await XP.spotify.state();
    conectado = !!st.conectado; usuario = st.usuario; if (usuario) premium = usuario.premium !== false;
    $('spRedir').value = st.redirect; $('spCid').value = st.clientId || '';
    try { appInstalada = (await XP.spotify.detect()).appInstalada; } catch (e) {}
    $('spWhere').value = where();
    showWizard();
    if (st.now) onApp(st.now);
    XP.spotify.onNow(onApp);
    showLib(['sp', 'dir', 'local'].includes(setting('libTab')) ? setting('libTab') : 'local');

    $('spDash').onclick = () => XP.spotify.dashboard();
    $('spCopy').onclick = () => navigator.clipboard.writeText($('spRedir').value).then(() => toast('Copiado: pégalo en Redirect URIs'), () => $('spRedir').select());
    $('spRedir').onclick = e => e.target.select();
    const guardarCid = async () => {
      const cid = $('spCid').value.trim().replace(/\s+/g, '');
      if (!/^[0-9a-f]{32}$/i.test(cid)) { msg('spSetMsg', 'Ese no parece un Client ID: deben ser 32 letras y números (cópialo de Settings de tu app).', true); return false; }
      $('spCid').value = cid; await XP.spotify.setClient(cid); st.clientId = cid;
      msg('spSetMsg', 'Client ID guardado. Ahora conecta tu cuenta (paso 3).'); showWizard(); return true;
    };
    $('spCidOk').onclick = guardarCid;
    $('spCid').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') guardarCid(); });
    $('spLogin').onclick = async () => {
      if (!st.fijo && !(await guardarCid())) return;
      msg('spSetMsg', 'Se abrió tu navegador: acepta el permiso y vuelve aquí…');
      const r = await XP.spotify.login();
      if (!r.ok) return msg('spSetMsg', r.error, true);
      conectado = true; usuario = r.usuario; premium = !usuario || usuario.premium !== false;
      msg('spSetMsg', ''); showWizard(); toast('¡Spotify conectado!'); view = null; chip('playlists'); poll();
    };
    $('spWhere').onchange = e => { setting('spWhere', e.target.value); toast(e.target.value === 'web' ? 'Las canciones sonarán en tu navegador' : 'Las canciones sonarán en la app de Spotify'); };
    $('spOpen').onclick = () => launch(false);
    $('spAcctBtn').onclick = () => { $('spAcct').hidden = !$('spAcct').hidden; };
    $('spOut').onclick = async () => { await XP.spotify.logout(); conectado = false; usuario = null; apiState = null; view = null; showWizard(); publish(); toast('Cuenta desconectada'); };
    let arm = 0;
    $('spReset').onclick = async () => {
      if (Date.now() - arm > 3000) { arm = Date.now(); return toast('Pulsa otra vez para borrar la configuración de Spotify y empezar de cero'); }
      await XP.spotify.reset(); st.clientId = ''; $('spCid').value = ''; conectado = false; usuario = null; apiState = null; view = null; premium = true;
      $('spAcct').hidden = true; showWizard(); publish(); toast('Listo: configura Spotify desde el paso 1');
    };
    $('spGo').onclick = search;
    $('spQ').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') search(); });
    document.querySelectorAll('.spchips button').forEach(b => b.onclick = () => chip(b.dataset.v));
    $('spBack').onclick = () => { const v = stack.pop(); if (v) { view = v; gen++; $('spTitle').textContent = v.title; $('spBack').hidden = !stack.length; $('spPlayAll').hidden = !v.all; render(); } };
    $('spPlayAll').onclick = playAll;
    const li = e => { const x = e.target.closest('li[data-i]'); return x ? +x.dataset.i : -1; };
    $('spList').addEventListener('click', e => {
      if (e.target.closest('.more')) return more(gen);
      const i = li(e); if (i < 0) return;
      sel = i; $('spList').querySelectorAll('li').forEach(x => x.classList.toggle('sel', +x.dataset.i === i));
      const it = view.items[i];
      if (it && it.kind !== 'track') openCol(it);
    });
    $('spList').addEventListener('dblclick', e => { const i = li(e); if (i >= 0 && view.items[i] && view.items[i].kind === 'track') playIndex(i); });
    $('spList').addEventListener('keydown', e => { if (e.key === 'Enter' && sel >= 0) { playIndex(sel); e.stopPropagation(); } });
    $('spList').addEventListener('scroll', () => { const l = $('spList'); if (l.scrollTop + l.clientHeight > l.scrollHeight - 40) more(gen); });
    if (conectado) { poll(); if (!usuario) { const me = await api('GET', '/me'); if (me.status === 200) { usuario = { nombre: me.data.display_name || me.data.id, premium: me.data.product === 'premium' }; premium = usuario.premium; showWizard(); } } }
    schedulePoll();
  }

  return { init, cmd, volume, canSeek, launch, showLib, connected: () => conectado };
})();
