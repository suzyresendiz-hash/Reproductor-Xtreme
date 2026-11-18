'use strict';
/* =============================================================================
   Pestaña Videos: YouTube integrado y tus videos.

   El reproductor de YouTube (un <webview> con su propia sesión, así guarda tu
   inicio de sesión) y el reproductor de videos locales viven en una capa fija
   que se acomoda encima del hueco de la pestaña. Así, aunque cambies de tema,
   cierres la pestaña o pases a mini, el video NO se recarga y puede seguir
   sonando. Al empezar un video se pausa la música, y al revés.
============================================================================= */
const Videos = window.Videos = (() => {
  const INICIO = 'https://www.youtube.com/';
  let host, yt = null, vid, modo = 'yt', raf = 0;

  function crearHost() {
    host = document.createElement('div'); host.id = 'vHost';
    vid = document.createElement('video'); vid.crossOrigin = 'anonymous'; vid.id = 'vLocal'; vid.controls = true; vid.hidden = true; vid.setAttribute('playsinline', '');
    host.append(vid); document.body.append(host);
    vid.addEventListener('play', () => { if (Player.now().playing) Player.pause(); });
  }
  function crearYT() {
    if (yt) return;
    yt = document.createElement('webview');
    yt.setAttribute('partition', 'persist:youtube');
    yt.setAttribute('allowpopups', '');
    yt.setAttribute('src', INICIO);
    yt.id = 'vYT'; host.append(yt);
    yt.addEventListener('media-started-playing', () => { if (Player.now().playing) Player.pause(); });
    yt.addEventListener('did-navigate', marcarNav); yt.addEventListener('did-navigate-in-page', marcarNav);
    yt.addEventListener('did-start-loading', () => $('vCarga').hidden = false);
    yt.addEventListener('did-stop-loading', () => { $('vCarga').hidden = true; tema(); });
    yt.addEventListener('enter-html-full-screen', () => host.classList.add('pleno'));
    yt.addEventListener('leave-html-full-screen', () => host.classList.remove('pleno'));
  }
  function marcarNav() { try { $('vAtras').disabled = !yt.canGoBack(); $('vAdel').disabled = !yt.canGoForward(); } catch (e) {} }
  /* YouTube en oscuro o claro según el tema del reproductor */
  function tema() {
    if (!yt) return;
    const fondo = getComputedStyle($('pn-video')).getPropertyValue('--p-bg') || '';
    const oscuro = /#0|#1|#2|rgba?\(\s*[0-4]?\d\s*,/.test(fondo.trim());
    try { yt.executeJavaScript(`try{document.documentElement.toggleAttribute('dark', ${oscuro})}catch(e){}`); } catch (e) {}
  }
  function pausarVideos() {
    if (!vid.paused) vid.pause();
    if (yt) try { yt.executeJavaScript("document.querySelectorAll('video').forEach(v=>v.pause())"); } catch (e) {}
  }

  /* La capa sigue al hueco de la pestaña (o se esconde fuera de la pantalla sin detenerse) */
  function seguir() {
    raf = requestAnimationFrame(seguir);
    if (host.classList.contains('pleno')) return;
    const z = $('vZona'), panel = $('pn-video');
    const ok = z && panel && !panel.hidden && z.offsetParent && !$('vault').contains(z) && root.dataset.mode === 'normal';
    const r = ok ? z.getBoundingClientRect() : null;
    if (r && r.width > 30 && r.height > 30) {
      if (modo === 'yt' && !yt) crearYT();
      const s = host.style, l = Math.round(r.left) + 'px', t = Math.round(r.top) + 'px', w = Math.round(r.width) + 'px', h = Math.round(r.height) + 'px';
      if (s.left !== l || s.top !== t || s.width !== w || s.height !== h) Object.assign(s, { left: l, top: t, width: w, height: h });
      host.classList.add('on');
    } else host.classList.remove('on');
  }

  function verModo(m, crear = true) {
    modo = m; setting('vidTab', m);
    document.querySelectorAll('#pn-video [data-vid]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.vid === m)));
    $('vBarYt').hidden = m !== 'yt'; $('vBarLoc').hidden = m !== 'loc'; $('vRec').hidden = m !== 'loc';
    if (m === 'yt') { if (crear) crearYT(); if (yt) yt.hidden = false; vid.hidden = true; if (!vid.paused) vid.pause(); }
    else { if (yt) yt.hidden = true; vid.hidden = false; pintarRecientes(); }
    $('vVacio').hidden = !(m === 'loc' && !vid.src);
  }
  function buscar() {
    const q = $('vBuscar').value.trim(); if (!q) return;
    verModo('yt');
    const esUrl = /^https?:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//i.test(q);
    yt.loadURL(esUrl ? q : 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q));
  }

  /* ---------- Tus videos ---------- */
  const recientes = () => setting('videosRecientes') || [];
  function abrirLocal(p) {
    openPanel('video'); verModo('loc');
    vid.src = Player.urlDe(p); vid.play().catch(() => {});
    $('vTitulo').textContent = p.split(/[\\/]/).pop();
    setting('videosRecientes', [p, ...recientes().filter(x => x !== p)].slice(0, 30));
    $('vVacio').hidden = true; pintarRecientes();
  }
  async function elegir() { if (!XP) return; const r = await XP.files.pickVideo(); if (r && r.length) abrirLocal(r[0]); }
  function pintarRecientes() {
    const ul = $('vRec'), rs = recientes();
    ul.innerHTML = rs.length ? rs.map((p, i) => `<li data-r="${i}" title="${esc(p)}"><svg><use href="#i-video"/></svg><span class="tt">${esc(p.split(/[\\/]/).pop())}</span></li>`).join('') : '';
  }

  /* ---------- Qué video suena (para el visualizador, la portada y las letras) ---------- */
  let est = { playing: false };
  const limpiarTitulo = t => String(t || '').replace(/\s*-\s*YouTube\s*$/i, '').replace(/^\(\d+\)\s*/, '').trim();
  function partes(t) {
    const base = t.replace(/\s*[\(\[][^\)\]]*(official|oficial|video|v[ií]deo|lyric|letra|audio|hd|4k|mv|visualizer)[^\)\]]*[\)\]]/ig, '').replace(/\s*\|.*$/, '').trim();
    const m = /^(.+?)\s+[-–—]\s+(.+)$/.exec(base);
    return m ? { artista: m[1].trim(), cancion: m[2].trim() } : { artista: '', cancion: base };
  }
  async function sondear() {
    try {
      if (modo === 'loc' && vid.src && !vid.hidden) {
        const t = $('vTitulo').textContent.replace(/\.[^.]+$/, '');
        est = { playing: !vid.paused && !vid.ended, title: t, ...partes(t), pos: vid.currentTime, dur: vid.duration || 0, thumb: null, local: true };
        return;
      }
      if (!yt || yt.hidden && !est.playing) { est = { playing: false }; return; }
      const r = await yt.executeJavaScript("(()=>{const v=document.querySelector('video.html5-main-video')||document.querySelector('video');return {t:document.title,u:location.href,p:v?v.currentTime:0,d:v?v.duration:0,on:!!(v&&!v.paused&&!v.ended&&v.readyState>2)}})()");
      const id = (/[?&]v=([\w-]{6,})/.exec(r.u) || /youtu\.be\/([\w-]{6,})/.exec(r.u) || /\/shorts\/([\w-]{6,})/.exec(r.u) || [])[1];
      const t = limpiarTitulo(r.t);
      est = { playing: !!(r.on && id), title: t, ...partes(t), pos: r.p || 0, dur: isFinite(r.d) ? r.d : 0, thumb: id ? 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg' : null };
    } catch (e) { est = { playing: false }; }
  }
  setInterval(sondear, 600);
  /* cuadro del video para los anuncios de la pista (tu video, o capturas del de YouTube) */
  const pant = document.createElement('canvas'); pant.width = 320; pant.height = 180;
  let pantVer = 0, capturando = false;
  setInterval(async () => {
    if (!est.playing || !window.Scenes || setting('scene') !== 'tubo') return;
    const x = pant.getContext('2d');
    if (est.local && vid.readyState >= 2) { x.drawImage(vid, 0, 0, 320, 180); pantVer++; return; }
    if (yt && !capturando && yt.capturePage) {
      capturando = true;
      try { const im = await yt.capturePage(); const url = im && im.resize ? im.resize({ width: 320 }).toDataURL() : null; if (url) { const i = new Image(); i.onload = () => { x.drawImage(i, 0, 0, 320, 180); pantVer++; }; i.src = url; } } catch (e) {}
      capturando = false;
    } else if (est.thumb && pantVer === 0) { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => { x.drawImage(i, 0, 0, 320, 180); pantVer++; }; i.src = est.thumb; }
  }, 140);

  function init() {
    crearHost();
    document.querySelectorAll('#pn-video [data-vid]').forEach(b => b.onclick = () => verModo(b.dataset.vid));
    $('vAtras').onclick = () => yt && yt.canGoBack() && yt.goBack();
    $('vAdel').onclick = () => yt && yt.canGoForward() && yt.goForward();
    $('vCasa').onclick = () => { verModo('yt'); yt.loadURL(INICIO); };
    $('vRecargar').onclick = () => yt && yt.reload();
    $('vIr').onclick = buscar;
    $('vBuscar').addEventListener('keydown', e => { if (e.key === 'Enter') { buscar(); e.preventDefault(); } e.stopPropagation(); });
    $('vAbrir').onclick = elegir; $('vAbrir2').onclick = elegir;
    $('vGrande').onclick = () => { if (!vid.hidden && vid.src) vid.requestFullscreen().catch(() => {}); };
    $('vRec').addEventListener('click', e => { const li = e.target.closest('[data-r]'); if (li) abrirLocal(recientes()[+li.dataset.r]); });
    Engine.el.addEventListener('play', pausarVideos);
    verModo(setting('vidTab') === 'loc' ? 'loc' : 'yt', false);   // YouTube se carga hasta abrir la pestaña
    seguir();
  }
  return { init, abrirLocal, pausar: pausarVideos, estado: () => est, pantalla: () => ({ cv: pant, ver: pantVer, activo: est.playing && pantVer > 0 }) };
})();
