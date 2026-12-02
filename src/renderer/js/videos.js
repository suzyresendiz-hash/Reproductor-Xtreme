'use strict';
/* =============================================================================
   Pestaña Videos: tus videos (MP4, WebM, MKV, MOV).

   El reproductor vive en una capa fija que se acomoda encima del hueco de la
   pestaña. Así, aunque cambies de tema, cierres la pestaña o pases a mini, el
   video NO se recarga y puede seguir sonando. Al empezar un video se pausa la
   música, y al revés.
============================================================================= */
const Videos = window.Videos = (() => {
  let host, vid, raf = 0;

  function crearHost() {
    host = document.createElement('div'); host.id = 'vHost';
    vid = document.createElement('video'); vid.id = 'vLocal'; vid.controls = true; vid.setAttribute('playsinline', '');
    host.append(vid); document.body.append(host);
    vid.addEventListener('play', () => { if (Player.now().playing) Player.pause(); });
    document.addEventListener('fullscreenchange', () => host.classList.toggle('pleno', document.fullscreenElement === vid));
  }
  function pausarVideos() { if (vid && !vid.paused) vid.pause(); }

  /* La capa sigue al hueco de la pestaña (o se esconde fuera de la pantalla sin detenerse) */
  function seguir() {
    raf = requestAnimationFrame(seguir);
    if (host.classList.contains('pleno')) return;
    const z = $('vZona'), panel = $('pn-video');
    const ok = vid.src && z && panel && !panel.hidden && z.offsetParent && !$('vault').contains(z) && root.dataset.mode === 'normal';
    const r = ok ? z.getBoundingClientRect() : null;
    if (r && r.width > 30 && r.height > 30) {
      const s = host.style, l = Math.round(r.left) + 'px', t = Math.round(r.top) + 'px', w = Math.round(r.width) + 'px', h = Math.round(r.height) + 'px';
      if (s.left !== l || s.top !== t || s.width !== w || s.height !== h) Object.assign(s, { left: l, top: t, width: w, height: h });
      host.classList.add('on');
    } else host.classList.remove('on');
  }

  /* ---------- Tus videos ---------- */
  const recientes = () => setting('videosRecientes') || [];
  function abrirLocal(p) {
    openPanel('video');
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
  function partes(t) {
    const base = t.replace(/\s*[\(\[][^\)\]]*(official|oficial|video|v[ií]deo|lyric|letra|audio|hd|4k|mv|visualizer)[^\)\]]*[\)\]]/ig, '').replace(/\s*\|.*$/, '').trim();
    const m = /^(.+?)\s+[-–—]\s+(.+)$/.exec(base);
    return m ? { artista: m[1].trim(), cancion: m[2].trim() } : { artista: '', cancion: base };
  }
  function sondear() {
    if (!vid || !vid.src) { est = { playing: false }; return; }
    const t = $('vTitulo').textContent.replace(/\.[^.]+$/, '');
    est = { playing: !vid.paused && !vid.ended, title: t, ...partes(t), pos: vid.currentTime, dur: vid.duration || 0, thumb: null, local: true };
  }
  setInterval(sondear, 600);
  /* cuadro del video para los anuncios de la pista */
  const pant = document.createElement('canvas'); pant.width = 320; pant.height = 180;
  let pantVer = 0;
  setInterval(() => {
    if (!est.playing || setting('scene') !== 'tubo' || vid.readyState < 2) return;
    pant.getContext('2d').drawImage(vid, 0, 0, 320, 180); pantVer++;
  }, 140);

  function init() {
    crearHost();
    $('vAbrir').onclick = elegir; $('vAbrir2').onclick = elegir;
    $('vGrande').onclick = () => { if (vid.src) vid.requestFullscreen().catch(() => {}); };
    $('vRec').addEventListener('click', e => { const li = e.target.closest('[data-r]'); if (li) abrirLocal(recientes()[+li.dataset.r]); });
    Engine.el.addEventListener('play', pausarVideos);
    $('vVacio').hidden = false; pintarRecientes();
    seguir();
  }
  return { init, abrirLocal, pausar: pausarVideos, estado: () => est, pantalla: () => ({ cv: pant, ver: pantVer, activo: est.playing && pantVer > 0 }) };
})();
