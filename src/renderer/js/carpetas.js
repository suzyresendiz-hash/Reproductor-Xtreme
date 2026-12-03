'use strict';
/* =============================================================================
   Biblioteca › Carpetas: varias carpetas de música separadas, con sus
   subcarpetas. Tocas una carpeta para entrar, una canción para escucharla,
   y "Reproducir carpeta" pone todo lo de esa carpeta (y lo de adentro).
   Los videos que haya en las carpetas se abren en la pestaña Videos.
============================================================================= */
const Carpetas = window.Carpetas = (() => {
  let ruta = [];            // pila de carpetas abiertas: [{name, path}]
  let actual = null;        // contenido de la carpeta abierta
  const raices = () => setting('carpetas') || [];
  const nombreDe = p => p.split(/[\\/]/).filter(Boolean).pop() || p;

  async function agregar() {
    if (!XP) return;
    const nuevas = await XP.files.pick('carpetas');
    if (!nuevas || !nuevas.length) return;
    const ya = new Set(raices()), lista = raices().slice();
    nuevas.forEach(p => { if (!ya.has(p)) lista.push(p); });
    setting('carpetas', lista);
    toast(nuevas.length === 1 ? 'Carpeta agregada a la Biblioteca' : `${nuevas.length} carpetas agregadas`);
    ruta = []; pintar();
  }
  function quitar(p) { setting('carpetas', raices().filter(x => x !== p)); pintar(); toast('Carpeta quitada (tus archivos no se borran)'); }

  async function abrir(entrada) { ruta.push(entrada); await cargar(); }
  async function subir() { ruta.pop(); await cargar(); }
  async function cargar() {
    const ul = $('dList');
    if (!ruta.length) { actual = null; return pintar(); }
    ul.innerHTML = '<li class="empty">Abriendo…</li>';
    const r = XP ? await XP.files.list(ruta[ruta.length - 1].path) : { ok: false };
    if (!r.ok) { actual = null; ul.innerHTML = '<li class="empty">No se pudo abrir esta carpeta. ¿Se movió o es una memoria desconectada?</li>'; return pintarRuta(); }
    actual = r; pintar();
  }

  function pintarRuta() {
    $('dRuta').textContent = ruta.length ? ruta.map(r => r.name).join(' › ') : 'Tus carpetas';
    $('dUp').disabled = !ruta.length;
    $('dPlay').disabled = $('dQueue').disabled = !ruta.length;
  }
  function pintar() {
    pintarRuta();
    const ul = $('dList');
    if (!ruta.length) {
      const rs = raices();
      ul.innerHTML = rs.length ? rs.map((p, i) => `<li class="dfolder" data-root="${i}" title="${esc(p)}"><svg><use href="#i-folder"/></svg><span class="tt">${esc(nombreDe(p))}<small>${esc(p)}</small></span><button class="pbtn icon dquitar" data-quitar="${i}" title="Quitar de la Biblioteca"><svg><use href="#i-x"/></svg></button></li>`).join('')
        : '<li class="empty">Agrega las carpetas donde guardas tu música (puedes agregar varias, por ejemplo «Música», «Descargas» o una memoria USB).<br>Aquí verás sus subcarpetas, canciones y videos.</li>';
      $('dInfo').textContent = rs.length ? `${rs.length} ${rs.length === 1 ? 'carpeta' : 'carpetas'}` : '';
      return;
    }
    const a = actual || { dirs: [], audio: [], video: [] };
    const filas = [
      ...a.dirs.map((d, i) => `<li class="dfolder" data-dir="${i}" title="${esc(d.path)}"><svg><use href="#i-folder"/></svg><span class="tt">${esc(d.name)}</span><span class="d">›</span></li>`),
      ...a.audio.map((f, i) => `<li class="dsong" data-song="${i}" title="${esc(f.path)}"><svg><use href="#i-note"/></svg><span class="tt">${esc(f.name.replace(/\.[^.]+$/, ''))}</span></li>`),
      ...a.video.map((f, i) => `<li class="dvideo" data-video="${i}" title="${esc(f.path)}"><svg><use href="#i-video"/></svg><span class="tt">${esc(f.name.replace(/\.[^.]+$/, ''))}<small>video</small></span></li>`)
    ];
    ul.innerHTML = filas.join('') || '<li class="empty">Esta carpeta está vacía.</li>';
    const partes = [a.dirs.length && `${a.dirs.length} carpetas`, a.audio.length && `${a.audio.length} canciones`, a.video.length && `${a.video.length} videos`].filter(Boolean);
    $('dInfo').textContent = partes.join(' · ');
  }

  async function reproducirCarpeta(ponerYa) {
    if (!ruta.length || !XP) return;
    const todo = await XP.files.expand([ruta[ruta.length - 1].path]);
    if (!todo.length) return toast('No encontré canciones en esta carpeta');
    if (ponerYa) Player.setAmbito(ruta[ruta.length - 1].path, ruta[ruta.length - 1].name);
    const k = ponerYa ? Math.floor(Math.random() * todo.length) : 0;   /* ▶ carpeta: empieza por una canción al azar */
    Player.add([...todo.slice(k), ...todo.slice(0, k)], ponerYa);
  }

  /* ⟳ Actualizar: busca canciones nuevas en tus carpetas (las de la Biblioteca, las que agregaste
     con «Carpeta» y las carpetas donde ya están tus canciones) y agrega a la lista las que falten */
  let buscando = false;
  async function actualizar() {
    if (!XP || buscando) return; buscando = true;
    const btns = document.querySelectorAll('[data-act=refrescar], #lRef, #dRef'); btns.forEach(b => b.classList.add('girando'));
    toast('Buscando canciones nuevas…');
    try {
      const AUD = /\.(mp3|m4a|aac|flac|wav|ogg|oga|opus|wma|aif|aiff|webm)$/i;
      const recursivas = [...new Set([...(setting('carpetas') || []), ...(setting('fuentes') || [])])];
      const sueltas = [...new Set(Player.lista.map(t => t.path.replace(/[\\/][^\\/]+$/, '')))].filter(d => !recursivas.some(r => d.startsWith(r)));
      const encontradas = new Set();
      if (recursivas.length) (await XP.files.expand(recursivas)).forEach(p => { if (AUD.test(p)) encontradas.add(p); });
      for (const d of sueltas.slice(0, 200)) { const r = await XP.files.list(d); if (r && r.ok) r.audio.forEach(f => { if (AUD.test(f.path)) encontradas.add(f.path); }); }
      const ya = new Set(Player.lista.map(t => t.path)), nuevas = [...encontradas].filter(p => !ya.has(p));
      if (nuevas.length) await Player.add(nuevas, false);
      else toast(`No hay canciones nuevas (revisé ${recursivas.length + sueltas.length} ${recursivas.length + sueltas.length === 1 ? 'carpeta' : 'carpetas'})`);
      if (ruta.length) await cargar(); else pintar();
    } catch (e) { toast('No se pudo actualizar la Biblioteca', true); }
    finally { buscando = false; btns.forEach(b => b.classList.remove('girando')); }
  }
  /* recuerda las carpetas que agregas con «Carpeta» o arrastrando, para volver a revisarlas */
  function recordar(rutas) {
    const AUD = /\.[a-z0-9]{2,5}$/i, dirs = (rutas || []).filter(p => !AUD.test(p.split(/[\\/]/).pop()));
    if (!dirs.length) return;
    const f = new Set(setting('fuentes') || []); dirs.forEach(d => f.add(d)); setting('fuentes', [...f].slice(-60));
  }

  function init() {
    const lr = $('lRef'), dr = $('dRef'); if (lr) lr.onclick = actualizar; if (dr) dr.onclick = actualizar;
    $('dAdd').onclick = agregar;
    $('dUp').onclick = subir;
    $('dPlay').onclick = () => reproducirCarpeta(true);
    $('dQueue').onclick = () => reproducirCarpeta(false);
    $('dList').addEventListener('click', e => {
      const q = e.target.closest('[data-quitar]'); if (q) { e.stopPropagation(); return quitar(raices()[+q.dataset.quitar]); }
      const li = e.target.closest('li'); if (!li) return;
      if (li.dataset.root != null) { const p = raices()[+li.dataset.root]; return abrir({ name: nombreDe(p), path: p }); }
      if (li.dataset.dir != null) return abrir(actual.dirs[+li.dataset.dir]);
      if (li.dataset.song != null) {
        // la canción tocada suena ya, y el resto de la carpeta queda en la lista después de ella
        const i = +li.dataset.song, s = actual.audio;
        if (ruta.length) Player.setAmbito(ruta[ruta.length - 1].path, ruta[ruta.length - 1].name);   /* tocar una canción de la carpeta: sigue sólo con esa carpeta */
        Player.add([s[i].path, ...s.slice(i + 1).map(f => f.path), ...s.slice(0, i).map(f => f.path)], true);
        $('dList').querySelectorAll('.cur').forEach(x => x.classList.remove('cur')); li.classList.add('cur');
        return;
      }
      if (li.dataset.video != null) return Videos.abrirLocal(actual.video[+li.dataset.video].path);
    });
    pintar();
  }
  return { init, agregar, pintar , actualizar, recordar };
})();
