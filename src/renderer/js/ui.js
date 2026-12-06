'use strict';
const ESCENAS_OK = ['tubo', 'paseo', 'rally', 'cocina', 'casino'];
/* =============================================================================
   Motor de temas.
   Cada tema (skins.js) es una plantilla HTML con su propia forma. Los botones
   se reconocen por atributos, así cada tema los pone donde quiera:
     data-act="play|stop|prev|next|shuffle|repeat|mute|open|folder|go:list|go:eq|go:sp|go:opt|go:all|go:now|
               min|close|mini|normal|full|menu|src|launch-sp|vol+|vol-|seek+|seek-|seekclick|theme:ID"
     data-show="title|artist|album|line|status|src|via|time|time2|remain|dur|kbps|khz|stereo|vol|track|clock|asciibar|pct"
     data-ctl="seek|vol"  (deslizadores)   data-knob="vol|seek|bass|treble|pre"  (perillas)
     data-bar="seek|vol"  (barras dibujadas)  data-art (portada)  canvas data-vis (visualizador)
     data-slot="list|eq|sp|opt|pages"  (dónde van los paneles)   data-toggle="eq|list|..." (secciones que se abren y cierran)
     data-page="now" (página propia dentro de data-slot="pages")   data-grab (zona para arrastrar)
============================================================================= */
const root = document.documentElement;
const PANELS = ['list', 'video', 'visu', 'eq', 'opt'];
const PANEL_NAMES = { list: 'Biblioteca', video: 'Videos', visu: 'Visualizadores', eq: 'Ecualizador', opt: 'Opciones' };
const BGS = {
  tema: ['Según el tema', null],
  bliss: ['Colina verde', 'radial-gradient(130% 70% at 30% 108%,#6ab53d 0 42%,#4f9c2d 52%,transparent 53%),radial-gradient(120% 60% at 90% 115%,#3d8c22 0 45%,transparent 46%),linear-gradient(#2f6ee0,#5d9cf2 45%,#b6d6f7 72%,#e3f0fc)'],
  luna: ['Azul Luna', 'linear-gradient(#3a6fd8,#245edb)'],
  atardecer: ['Atardecer', 'linear-gradient(#ffb36b,#e0607e 50%,#3a2a7a)'],
  teal: ['Clásico verde azulado', '#008080'],
  estrellas: ['Espacio', 'radial-gradient(1px 1px at 20% 30%,#fff,transparent),radial-gradient(1px 1px at 70% 20%,#fff,transparent),radial-gradient(1.5px 1.5px at 40% 70%,#fff,transparent),radial-gradient(1px 1px at 85% 60%,#fff,transparent),radial-gradient(1px 1px at 10% 85%,#fff,transparent),linear-gradient(#020214,#0b0b30)'],
  negro: ['Negro', '#000'],
  color: ['Color sólido', 'color'],
  imagen: ['Mi imagen', 'image']
};
const PRESETS = {
  Plano: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], Rock: [5, 4, 3, 1, -1, -1, 1, 3, 4, 5], Pop: [-1, 2, 4, 5, 3, 0, -1, -1, -2, -2],
  Bajos: [7, 6, 4, 2, 0, 0, 0, 0, 0, 0], Agudos: [0, 0, 0, 0, 0, 1, 3, 5, 6, 7], Voz: [-3, -2, -1, 2, 4, 4, 3, 1, 0, -1],
  'Clásica': [0, 0, 0, 0, 0, 0, -3, -3, -3, -5], 'Electrónica': [5, 4, 1, 0, -2, 2, 1, 1, 4, 5],
  'Hip hop': [5, 4, 2, 3, -1, -1, 1, -1, 2, 3], Jazz: [3, 2, 1, 2, -1, -1, 0, 1, 2, 3], 'Acústica': [4, 3, 2, 1, 2, 2, 3, 3, 2, 1],
  'Reggaetón': [6, 5, 2, 0, -1, 1, 2, 1, 3, 3], Fiesta: [6, 5, 1, 0, 0, 0, 1, 2, 5, 6]
};

let skinId = 'xp', page = 'now', drawerOn = null, where = {}, seeking = false, zoom = 1, lastArt;

/* ======================= Pintar un tema ======================= */
/* Cada tema recibe un botón «Videos» junto a su botón de Opciones, con su mismo estilo */
function botonVideos(cont) {
  if (cont.querySelector('[data-act="go:video"]')) return;
  cont.querySelectorAll('[data-act="go:opt"]').forEach(b => {
    const c = b.cloneNode(true); c.dataset.act = 'go:video'; c.removeAttribute('id');
    c.querySelectorAll('use').forEach(u => { if (/i-gear/.test(u.getAttribute('href') || '')) u.setAttribute('href', '#i-video'); });
    const tw = document.createTreeWalker(c, NodeFilter.SHOW_TEXT); let n;
    while ((n = tw.nextNode())) n.nodeValue = n.nodeValue.replace(/⚙/g, '▶').replace(/Configuración|CONFIGURACIÓN|configuración|Opciones|OPCIONES|opciones|Ajustes|AJUSTES|Options|OPTIONS/g, m => m === m.toUpperCase() ? 'VIDEOS' : m[0] === m[0].toLowerCase() ? 'videos' : 'Videos');
    c.innerHTML = c.innerHTML.replace(/<u>O<\/u>pciones/i, '<u>V</u>ideos').replace(/<u>A<\/u>justes/i, '<u>V</u>ideos');
    for (const a of ['title', 'aria-label']) if (c.hasAttribute(a)) c.setAttribute(a, 'Videos');
    b.after(c);
  });
}
/* …y un botón «Visualizadores» junto al de Videos, también con el estilo del tema */
function botonVisu(cont) {
  if (cont.querySelector('[data-act="go:visu"]')) return;
  cont.querySelectorAll('[data-act="go:opt"]').forEach(b => {
    const c = b.cloneNode(true); c.dataset.act = 'go:visu'; c.removeAttribute('id');
    c.querySelectorAll('use').forEach(u => { if (/i-gear/.test(u.getAttribute('href') || '')) u.setAttribute('href', '#i-visu'); });
    const tw = document.createTreeWalker(c, NodeFilter.SHOW_TEXT); let n;
    while ((n = tw.nextNode())) n.nodeValue = n.nodeValue.replace(/⚙/g, '◈').replace(/Configuración|CONFIGURACIÓN|configuración|Preferencias|Opciones|OPCIONES|opciones|Ajustes|AJUSTES|Options|OPTIONS/g, m => m === m.toUpperCase() ? 'VISUALIZADORES' : 'Visualizadores');
    c.innerHTML = c.innerHTML.replace(/<u>O<\/u>pciones/i, 'V<u>i</u>sualizadores').replace(/<u>A<\/u>justes/i, 'V<u>i</u>sualizadores').replace(/<b>F5<\/b>/, '<b>F9</b>').replace(/2 · VISUALIZADORES/, '3 · VISUALIZADORES');
    for (const a of ['title', 'aria-label']) if (c.hasAttribute(a)) c.setAttribute(a, 'Visualizadores');
    const v = b.parentNode.querySelector('[data-act="go:video"]'); (v && v.parentNode === b.parentNode ? v : b).after(c);
  });
}
/* Galería de visualizadores: una miniatura por escena; al elegir una sólo se ven sus opciones */
const VISU_INFO = {
  ninguna: ['Espectro', 'Sólo las barras, sin escena 3D'], tubo: ['Tubo GP', 'Carreras de naves en tubos'], paseo: ['Paseo Frutiger Aero', 'Tu personaje camina con la música'],
  rally: ['Rally 64', 'Circuito de montaña'], ruta: ['Ruta Xtreme', 'Carretera en cel shading'], fuji: ['Fuji Drift', 'Touge y derrapes en el monte Fuji'],
  cocina: ['Cocina al aire libre', 'Pancho hace hamburguesas'], casino: ['Casino', 'Pancho juega ruleta']
};
function armarGaleria() {
  const g = $('vgrid'), sel = $('scene'); if (!g || !sel) return;
  g.innerHTML = [...sel.options].map(o => { const [nom, sub] = VISU_INFO[o.value] || [o.textContent, '']; return `<button class="vcard" data-escena="${o.value}" aria-pressed="false" title="${o.textContent}"><span class="vimg"><img src="miniaturas/${o.value}.webp" alt="" loading="lazy" draggable="false"></span><b>${nom}</b><small>${sub}</small></button>`; }).join('');
  g.addEventListener('click', e => {
    const c = e.target.closest('.vcard'); if (!c) return;
    if (sel.value !== c.dataset.escena) { sel.value = c.dataset.escena; sel.dispatchEvent(new Event('change')); }
    const op = document.querySelector('#pn-visu .vopts'); if (op) op.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
}
function marcarGaleria() {
  const sc = setting('scene') || 'ninguna';
  document.querySelectorAll('#vgrid .vcard').forEach(c => c.setAttribute('aria-pressed', String(c.dataset.escena === sc)));
  const n = $('visuNom'); if (n) n.textContent = 'Opciones de ' + (VISU_INFO[sc] || [sc])[0];
}
function renderSkin(id) {
  if (!SKINS[id]) id = 'xp';
  /* al salir del tema DJ se apaga, salvo que el AutoMix estuviera prendido: entonces la mosca sigue mezclando sin su pantalla */
  if (id !== 'dj' && typeof DJ !== 'undefined' && DJ.activo && !DJ.solo) { if (typeof AutoMix !== 'undefined' && AutoMix.quiere) DJ.automix(true); else DJ.desactivar(); }
  const s = SKINS[id];
  skinId = id; root.dataset.theme = id; setting('theme', id);
  const vault = $('vault');
  PANELS.forEach(p => { const el = $('pn-' + p); el.hidden = false; vault.append(el); });
  $('skin').innerHTML = s.html;
  if (id === 'heroes' && setting('ghEscenario')) $('skin').querySelector('.gh').classList.add('gh-escenario');   /* Héroes de Guitarra: recuerda el modo escenario */
  // botón de maximizar junto a cada botón de minimizar del tema (con el mismo estilo que sus hermanos)
  $('skin').querySelectorAll('[data-act="min"]').forEach(b => {
    if (b.parentNode.querySelector('[data-act="max"]')) return;
    const m = b.cloneNode(true); m.dataset.act = 'max'; m.title = 'Maximizar'; m.setAttribute('aria-label', 'Maximizar');
    const u = m.querySelector('use'); if (u) u.setAttribute('href', '#i-square'); else if (m.textContent.trim()) m.textContent = m.textContent.includes('[') ? '[□]' : '□';
    // semáforo de Mac: maximizar es el verde (como en macOS) y la miniatura pasa a azul
    if (m.classList.contains('l-y')) { m.classList.replace('l-y', 'l-g'); b.parentNode.querySelectorAll('[data-act="mini"].l-g').forEach(x => x.classList.replace('l-g', 'l-b')); }
    b.after(m);
  });
  pintarMax();
  botonVideos($('skin')); botonVisu($('skin'));
  $('mini').innerHTML = s.mini || MINI_GENERIC;
  $('stage').className = 'pass dw-' + (s.drawer || 'right');
  where = {};
  // Paneles en los lugares que el tema les dio
  $('skin').querySelectorAll('[data-slot]').forEach(slot => {
    const names = slot.dataset.slot === 'pages' ? (slot.dataset.pages || PANELS.join(',')).split(',') : [slot.dataset.slot];
    names.forEach(n => { if (PANELS.includes(n) && !where[n]) { slot.append($('pn-' + n)); where[n] = slot.dataset.slot === 'pages' ? 'pages' : 'slot'; } });
  });
  PANELS.forEach(n => { if (!where[n]) where[n] = 'drawer'; });
  // Secciones que el tema abre y cierra (p. ej. el ecualizador del Winamp)
  const tog = (setting('toggles') || {})[id] || {};
  $('skin').querySelectorAll('[data-toggle]').forEach(t => { if (tog[t.dataset.toggle] === false) t.hidden = true; });
  drawerOn = null; $('drawer').hidden = true; $('stage').classList.remove('dw-all');
  setPage(s.start || 'now');
  document.querySelectorAll('.th').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.k === id)));
  if (s.init) try { s.init($('skin')); } catch (e) { console.error(e); }
  lastArt = undefined;
  aplicarForma();
  requestAnimationFrame(() => { aplicarForma(); Vis.readTheme(); Vis.setFuente(getComputedStyle(root).getPropertyValue('--font').trim()); document.querySelectorAll('.rng').forEach(paintRange); refresh(); fitSoon(); if (typeof AutoMix !== 'undefined') AutoMix.colocar(); });
}

/* ======================= Páginas, secciones y cajón ======================= */
function setPage(p) {
  page = p; root.dataset.page = p;
  const slot = $('skin').querySelector('[data-slot=pages]');
  if (slot) [...slot.children].forEach(c => { const k = c.dataset.page || c.dataset.panel; if (k) c.hidden = k !== p; });
  markNav();
}
const visible = n => { const el = $('pn-' + n); return !!el && el.offsetParent !== null; };
function go(x) {
  // Spotify vive dentro de Biblioteca: se abre Biblioteca en su pestaña Spotify
  if (x === 'sp' || x === 'list') {
    const quiereSp = x === 'sp', enSp = setting('libTab') === 'sp';
    if (visible('list') && quiereSp === enSp) return go('list:toggle');
    Spot.showLib(quiereSp);
    if (visible('list')) { markNav(); return; }
    x = 'list';
    return openPanel('list');
  }
  if (x === 'list:toggle') x = 'list';
  if (x === 'all') return openDrawer(drawerOn === 'all' ? null : 'all');
  if (x === 'now') { setPage('now'); openDrawer(null); return; }
  const t = $('skin').querySelector(`[data-toggle="${x}"]`);
  if (t) {
    t.hidden = !t.hidden;
    const all = setting('toggles') || {}; all[skinId] = Object.assign({}, all[skinId], { [x]: !t.hidden }); setting('toggles', all);
    markNav(); fitSoon(); return;
  }
  if (where[x] === 'pages') { setPage(page === x ? 'now' : x); return; }
  openDrawer(drawerOn === x ? null : x);
}
function openPanel(x) {
  const t = $('skin').querySelector(`[data-toggle="${x}"]`);
  if (t) {
    if (t.hidden) { t.hidden = false; const all = setting('toggles') || {}; all[skinId] = Object.assign({}, all[skinId], { [x]: true }); setting('toggles', all); }
    markNav(); fitSoon(); return;
  }
  if (where[x] === 'pages') { setPage(x); return; }
  if (drawerOn !== x) openDrawer(x);
}
function openDrawer(x) {
  const dw = $('drawer'), body = dw.querySelector('.dw-body');
  const enCajon = PANELS.filter(n => where[n] === 'drawer');
  // Si el tema no deja nada para el cajón, "ver todo" abre las páginas por turno
  if (x === 'all' && !enCajon.length) { toast('Este tema ya muestra todo en su pantalla'); return; }
  if (x && x !== 'all' && where[x] !== 'drawer') return go(x);
  drawerOn = x;
  $('stage').classList.toggle('dw-all', x === 'all');
  if (!x) { dw.hidden = true; enCajon.forEach(n => $('vault').append($('pn-' + n))); markNav(); fitSoon(); return; }
  const show = x === 'all' ? enCajon : [x];
  enCajon.forEach(n => { $('pn-' + n).hidden = false; });
  enCajon.forEach(n => { const p = $('pn-' + n); if (show.includes(n)) body.append(p); else $('vault').append(p); });
  body.classList.toggle('all', x === 'all');
  dw.querySelector('.dw-title').textContent = x === 'all' ? 'Todo' : PANEL_NAMES[x];
  dw.hidden = false; dw.dataset.p = x;
  markNav(); fitSoon();
}
function markNav() {
  document.querySelectorAll('[data-act^="go:"]').forEach(b => {
    let x = b.dataset.act.slice(3);
    if (x === 'sp' || x === 'list') { const tab = setting('libTab') === 'sp' ? 'sp' : 'list'; if (tab !== x) { b.setAttribute('aria-current', 'false'); return; } x = 'list'; }
    const t = $('skin').querySelector(`[data-toggle="${x}"]`);
    const on = t ? !t.hidden : where[x] === 'pages' || x === 'now' ? page === x : drawerOn === x || (drawerOn === 'all' && where[x] === 'drawer');
    b.setAttribute('aria-current', String(!!on));
  });
}

/* ======================= Tamaño de la ventana ======================= */
let fitT = 0, maxInfo = null, area = null, arrastrando = false;
/* Pantallas chicas: el tema se encoge lo justo para caber en el espacio libre (sin pasar del tamaño que eligió el usuario)
   (las ventanas de Opciones, Biblioteca... flotan encima del tema). */
const ajusta = () => !!area && setting('ajustePantalla') !== false;
const limite = r => Math.min((area.w - 6) / r.width, (area.h - 6) / r.height);
/* Ventana flotante: Opciones, Biblioteca, Ecualizador... se abren como una ventanita encima del reproductor
   que se arrastra de su barra de título. Si el tema es más chico que ella, el área crece (transparente, deja pasar los clics). */
function acomodarCajon() {
  const st = $('stage'), dw = $('drawer'), fr = dw.querySelector('.dw-frame');
  st.dataset.encima = '0'; st.style.minWidth = st.style.minHeight = '';
  if (dw.hidden || !fr) return;
  const pad = parseFloat(getComputedStyle(st).paddingLeft) || 0;
  st.style.minWidth = (fr.offsetWidth + pad * 2) + 'px'; st.style.minHeight = (fr.offsetHeight + pad * 2) + 'px';
  colocarCajon();
}
function colocarCajon(x, y) {
  const st = $('stage'), dw = $('drawer'), fr = dw.querySelector('.dw-frame');
  if (dw.hidden || !fr) return;
  const W = st.offsetWidth, H = st.offsetHeight, w = fr.offsetWidth, h = fr.offsetHeight;
  if (x == null) { const p = setting('dwPos'); if (p) { x = p.x * W - w / 2; y = p.y * H - h / 2; } else { const sk = $('skin'); x = sk.offsetLeft + (sk.offsetWidth - w) / 2; y = sk.offsetTop + (sk.offsetHeight - h) / 2; } }
  x = clamp(x, 0, Math.max(0, W - w)); y = clamp(y, 0, Math.max(0, H - h));
  dw.style.left = Math.round(x) + 'px'; dw.style.top = Math.round(y) + 'px';
  return { x, y, W, H, w, h };
}
function iniciarCajonFlotante() {
  const head = document.querySelector('#drawer .dw-head'); if (!head) return;
  head.addEventListener('pointerdown', e => {
    if (e.button !== 0 || e.target.closest('button')) return;
    e.preventDefault(); e.stopPropagation();
    const dw = $('drawer'), x0 = dw.offsetLeft, y0 = dw.offsetTop, cx = e.clientX, cy = e.clientY;
    try { head.setPointerCapture(e.pointerId); } catch (er) {}
    head.classList.add('arrastrando');
    const mover = ev => colocarCajon(x0 + (ev.clientX - cx), y0 + (ev.clientY - cy));
    const fin = () => {
      head.classList.remove('arrastrando'); head.removeEventListener('pointermove', mover); head.removeEventListener('pointerup', fin); head.removeEventListener('lostpointercapture', fin);
      const r = colocarCajon(dw.offsetLeft, dw.offsetTop); if (r) setting('dwPos', { x: (r.x + r.w / 2) / r.W, y: (r.y + r.h / 2) / r.H });   // se guarda en proporción: sirve aunque cambie el tamaño
    };
    head.addEventListener('pointermove', mover); head.addEventListener('pointerup', fin); head.addEventListener('lostpointercapture', fin);
  });
  head.addEventListener('dblclick', e => { e.stopPropagation(); setting('dwPos', null); colocarCajon(); });   // doble clic: al centro
}
/* maximizada: el tema se agranda lo más que cabe y queda al centro, con su fondo detrás */
function layoutMax() {
  const st = $('stage'); st.style.left = st.style.top = '0px';
  /* temas flexibles (DJ Xtreme, Simple): no se agrandan con zoom, se estiran a toda la pantalla y se reacomodan */
  const S = SKINS[skinId], raiz = $('skin').firstElementChild;
  st.style.minWidth = st.style.minHeight = '';
  if (S && S.flexible && raiz) {
    st.classList.add('maxflex');
    const sk = $('skin').getBoundingClientRect(), rs = st.getBoundingClientRect();
    if (!sk.width || !rs.width) return;
    const exW = Math.max(0, rs.width - sk.width), exH = Math.max(0, rs.height - sk.height);   // lo que ocupa el cajón de al lado
    const minW = S.minW || S.w || 640, minH = S.minH || S.h || 440;
    const z = clamp(Math.min(setting('zoom'), maxInfo.w / (minW + exW), maxInfo.h / (minH + exH)), .5, 2.5);
    if (Math.abs(z - zoom) > .004) { zoom = z; XP.win.zoom(z); }
    const fw = Math.floor(maxInfo.w / z - exW) + 'px', fh = Math.floor(maxInfo.h / z - exH) + 'px';
    if (raiz.style.getPropertyValue('--fw') !== fw) raiz.style.setProperty('--fw', fw);
    if (raiz.style.getPropertyValue('--fh') !== fh) raiz.style.setProperty('--fh', fh);
    root.dataset.estirado = '1';
    colocarCajon(); return;
  }
  st.classList.remove('maxflex'); root.dataset.estirado = '0';
  /* aparatos (Game Boy, GameCube...): no se deforman; se agrandan al centro sobre el escritorio de su estilo */
  const r = st.getBoundingClientRect(), sw = r.width, sh = r.height;
  if (!sw || !sh) return;
  const tb = parseFloat(getComputedStyle(root).getPropertyValue('--task-h')) || 0;
  const z = Math.min(2.5, Math.max(.5, Math.min(maxInfo.w / sw, (maxInfo.h - tb) / sh) * .94));
  if (Math.abs(z - zoom) > .004) { zoom = z; XP.win.zoom(z); }
  st.style.left = Math.max(0, (maxInfo.w / zoom - sw) / 2) + 'px';
  st.style.top = Math.max(0, ((maxInfo.h - tb) / zoom - sh) / 2) + 'px';
  colocarCajon();
}
function pintarMax() {
  document.querySelectorAll('[data-act="max"]').forEach(b => {
    b.title = maxInfo ? 'Restaurar tamaño' : 'Maximizar'; b.setAttribute('aria-label', b.title);
    const u = b.querySelector('use'); if (u) u.setAttribute('href', maxInfo ? '#i-restore' : '#i-square');
  });
}
function ponerMax(info) {
  maxInfo = info || null;
  root.dataset.max = maxInfo ? '1' : '0';
  if (!maxInfo) { const st = $('stage'); st.style.left = st.style.top = ''; st.classList.remove('maxflex'); zoom = setting('zoom'); if (XP) XP.win.zoom(zoom); }
  pintarMax(); fitSoon();
}
/* agarradera de la esquina: arrastrarla estira el tema a la forma que quieras (con Shift, en proporción);
   los temas flexibles (como Simple) no se deforman: crecen y se reacomodan */
let shiftOn = false, arr0 = null;
addEventListener('keydown', e => { if (e.key === 'Shift') shiftOn = true; });
addEventListener('keyup', e => { if (e.key === 'Shift') shiftOn = false; });
addEventListener('blur', () => { shiftOn = false; });
const formaDe = id => Object.assign({}, (setting('formas') || {})[id]);
function guardarForma(id, f) { const all = Object.assign({}, setting('formas') || {}); if (f) all[id] = f; else delete all[id]; setting('formas', all); }
/* aplica la forma guardada del tema: ancho/alto propios (flexible) o estirado a lo ancho */
function aplicarForma(f = formaDe(skinId)) {
  const sk = $('skin'), raiz = sk.firstElementChild; if (!raiz) return;
  if (SKINS[skinId] && SKINS[skinId].flexible) {
    sk.style.width = sk.style.height = ''; raiz.style.transform = '';
    const S = SKINS[skinId], fw = f.w || S.w || 640, fh = f.h || S.h || 440;
    raiz.style.setProperty('--fw', fw + 'px'); raiz.style.setProperty('--fh', fh + 'px');
    root.dataset.estirado = (Math.abs(fw - (S.w || 640)) > 2 || Math.abs(fh - (S.h || 440)) > 2) ? '1' : '0';   // estirado: cada tema reparte el espacio extra a su manera
    return;
  }
  const ex = f.ex || 1;
  root.dataset.estirado = '0';
  raiz.style.transform = ''; sk.style.width = sk.style.height = '';
  if (Math.abs(ex - 1) < .005) return;
  const w = raiz.offsetWidth, h = raiz.offsetHeight;
  raiz.style.transformOrigin = '0 0'; raiz.style.transform = `scaleX(${ex})`;
  sk.style.width = Math.round(w * ex) + 'px'; sk.style.height = h + 'px';
}
function iniciarAgarradera() {
  const g = document.createElement('div'); g.id = 'grip'; g.title = 'Arrastra para estirar el tema a tu gusto · Shift: en proporción · doble clic: tamaño normal';
  $('stage').append(g);
  g.addEventListener('pointerdown', e => {
    if (e.button !== 0 || !XP || maxInfo) return;
    e.preventDefault(); e.stopPropagation();
    try { g.setPointerCapture(e.pointerId); } catch (er) {}
    const f = formaDe(skinId), raiz = $('skin').firstElementChild;
    arr0 = { z: zoom, ex: f.ex || 1, w: raiz ? raiz.offsetWidth : 640, h: raiz ? raiz.offsetHeight : 440 };
    g.classList.add('on'); arrastrando = true; XP.win.resize(true, zoom);
    const fin = () => {
      g.classList.remove('on'); arrastrando = false; XP.win.resize(false); g.removeEventListener('pointerup', fin); g.removeEventListener('lostpointercapture', fin);
      setting('zoom', zoom); syncZoomOpt(); fitSoon(); arr0 = null;
    };
    g.addEventListener('pointerup', fin); g.addEventListener('lostpointercapture', fin);
  });
  g.addEventListener('dblclick', e => { e.stopPropagation(); if (maxInfo) return; guardarForma(skinId, null); aplicarForma({}); setZoom(1); syncZoomOpt(); });
}
/* durante el arrastre: rx/ry = cuánto creció la ventana a lo ancho y a lo alto */
function arrastreVivo({ rx, ry }) {
  if (!arr0) return;
  const flex = SKINS[skinId] && SKINS[skinId].flexible;
  let z = arr0.z;
  if (shiftOn) z = clamp(arr0.z * (rx + ry) / 2, .5, 2.5);
  else if (!flex) z = clamp(arr0.z * ry, .5, 2.5);
  if (Math.abs(z - zoom) > .004) { zoom = z; XP.win.zoom(z); }
  const f = formaDe(skinId);
  if (!shiftOn) {
    if (flex) { const S = SKINS[skinId]; f.w = Math.round(clamp(arr0.w * rx, S.minW || 300, 3000)); f.h = Math.round(clamp(arr0.h * ry, S.minH || 220, 2000)); }
    else f.ex = clamp(arr0.ex * rx * arr0.z / z, .35, 3.5);
    guardarForma(skinId, f);
  }
  aplicarForma(f); fitNow();
}
function syncZoomOpt() { const z = $('zoom'); if (z) { z.value = Math.round(setting('zoom') * 100); paintRange(z); etiquetaZoom(); } }
// si la pantalla obliga a encogerlo, se dice a cuánto quedó
function etiquetaZoom() { const o = $('zoomO'); if (!o) return; const u = Math.round(setting('zoom') * 100), e = Math.round(zoom * 100); o.textContent = !maxInfo && ajusta() && e < u ? u + '% → ' + e + '%' : u + '%'; o.title = e < u ? 'Se encogió para caber en la pantalla' : ''; }
function fitSoon() { cancelAnimationFrame(fitT); fitT = requestAnimationFrame(() => requestAnimationFrame(fitNow)); }
function fitNow() {
  if (!XP) return;
  const m = root.dataset.mode;
  if (m === 'full') return;
  if (m === 'normal' && maxInfo) return layoutMax();
  const el = m === 'mini' ? $('mini') : $('stage');
  if (m === 'normal') { aplicarForma(); acomodarCajon(); }
  const r = el.getBoundingClientRect();
  if (ajusta() && !arrastrando && r.width && r.height) {
    const z = Math.max(.5, Math.floor(Math.min(setting('zoom'), limite(r)) * 100) / 100);
    if (Math.abs(z - zoom) > .004) { zoom = z; XP.win.zoom(z); }
  }
  etiquetaZoom();
  XP.win.fit(Math.ceil(r.width * zoom), Math.ceil(r.height * zoom), m);
  if (m === 'normal') { const mr = $('mini'); mr.hidden = false; const q = mr.getBoundingClientRect(); mr.hidden = true; if (q.width) XP.win.fit(Math.ceil(q.width * zoom), Math.ceil(q.height * zoom), 'mini'); }
}
new ResizeObserver(() => fitSoon()).observe($('stage'));
new ResizeObserver(() => { if (root.dataset.mode === 'mini') fitSoon(); }).observe($('mini'));

/* ======================= Pintar el estado ======================= */
const pad2 = n => String(Math.floor(n)).padStart(2, '0');
function marquee(box, text) {
  let sp = box.firstElementChild;
  if (!sp) { sp = document.createElement('span'); box.append(sp); }
  if (sp.textContent === text) return;
  sp.textContent = text; box.classList.remove('run');
  requestAnimationFrame(() => {
    const over = sp.scrollWidth - box.clientWidth;
    if (over > 3) { box.style.setProperty('--mx', -(sp.scrollWidth) + 'px'); box.style.setProperty('--mq', Math.max(6, sp.scrollWidth / 30) + 's'); box.classList.add('run'); sp.dataset.dup = '1'; }
  });
}
function refresh() {
  let n = Player.now(); const mode = root.dataset.mode;
  // si suena un video tuyo y la música está en pausa, el tema muestra el video
  const ve = window.Videos ? Videos.estado() : null;
  if (ve && ve.playing && !n.playing) n = Object.assign({}, n, { title: ve.cancion || ve.title || 'Video', artist: ve.artista || 'Mis videos', album: '', playing: true, status: 'Viendo video', pos: ve.pos, dur: ve.dur, canSeek: false, art: ve.thumb || n.art, index: -2, video: true });
  const host = mode === 'mini' ? $('mini') : mode === 'full' ? $('full') : $('stage');
  { const to = $('tuboOpts'); if (to) { const h = setting('scene') !== 'tubo'; if (to.hidden !== h) to.hidden = h; } }
  root.dataset.src = n.source; root.dataset.playing = n.playing ? '1' : '0';
  const line = n.artist ? `${n.title} — ${n.artist}` : n.title;
  const frac = n.dur ? clamp(n.pos / n.dur, 0, 1) : 0;
  const val = {
    title: n.title, artist: n.artist || '', album: n.album, line, status: n.status,
    src: n.video ? 'VIDEO' : n.source === 'spotify' ? 'SPOTIFY' : 'MI MÚSICA', via: n.source === 'spotify' ? (n.via === 'web' ? 'NAVEGADOR' : 'APP') : 'LOCAL',
    time: fmt(n.pos), time2: pad2(n.pos / 60) + ':' + pad2(n.pos % 60), remain: '-' + fmt(Math.max(0, n.dur - n.pos)), dur: fmt(n.dur),
    kbps: n.kbps ? String(n.kbps) : '—', khz: n.khz ? String(n.khz) : '—', stereo: n.stereo ? 'STEREO' : 'MONO',
    vol: (n.muted ? 0 : n.vol) + '%', track: n.index >= 0 ? `${n.index + 1}/${n.count}` : n.count ? `—/${n.count}` : '—',
    clock: new Date().toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' }), pct: Math.round(frac * 100) + '%', shufTxt: setting('shuffle') ? 'Sí' : 'No'
  };
  host.querySelectorAll('[data-show]').forEach(e => {
    const k = e.dataset.show;
    let v = val[k];
    if (k === 'asciibar') { const len = +e.dataset.len || 30, f = Math.round(frac * len); v = '[' + '#'.repeat(f) + '-'.repeat(len - f) + ']'; }
    if (v != null && e.textContent !== v) e.textContent = v;
  });
  host.querySelectorAll('[data-marquee]').forEach(b => marquee(b, b.dataset.marquee === 'title' ? n.title : b.dataset.marquee === 'status' ? n.status : line));
  host.querySelectorAll('[data-ctl=seek]').forEach(r => { r.disabled = !n.canSeek; if (!seeking) { r.value = Math.round(frac * (+r.max || 1000)); paintRange(r); } });
  host.querySelectorAll('[data-ctl=vol]').forEach(r => { if (document.activeElement !== r) { r.value = n.muted ? 0 : n.vol; paintRange(r); } });
  host.querySelectorAll('[data-bar=seek]').forEach(b => b.style.setProperty('--p', frac * 100 + '%'));
  host.querySelectorAll('[data-bar=vol]').forEach(b => b.style.setProperty('--p', (n.muted ? 0 : n.vol) + '%'));
  host.querySelectorAll('[data-knob]').forEach(k => { if (!k.classList.contains('turning')) k.style.setProperty('--a', knobAngle(k.dataset.knob, n, frac) + 'deg'); });
  host.querySelectorAll('[data-act=play]').forEach(b => {
    b.classList.toggle('on', n.playing);
    const u = b.querySelector('use'); if (u && b.dataset.swap !== 'no') u.setAttribute('href', n.playing ? '#i-pause' : '#i-play');
  });
  host.querySelectorAll('[data-act=shuffle]').forEach(b => b.setAttribute('aria-pressed', String(!!setting('shuffle'))));
  host.querySelectorAll('[data-act=repeat]').forEach(b => { b.setAttribute('aria-pressed', String(setting('repeat') !== 'off')); b.dataset.rep = setting('repeat'); });
  host.querySelectorAll('[data-act=mute]').forEach(b => { b.setAttribute('aria-pressed', String(!!n.muted)); const u = b.querySelector('use'); if (u) u.setAttribute('href', n.muted ? '#i-mute' : '#i-vol'); });
  host.querySelectorAll('[data-led]').forEach(l => {
    const k = l.dataset.led;
    l.classList.toggle('on', k === 'play' ? n.playing : k === 'pause' ? !n.playing && n.pos > 0 : k === 'stop' ? !n.playing && !n.pos : k === 'sp' ? n.source === 'spotify' : k === 'local' ? n.source === 'local' : k === 'shuf' ? !!setting('shuffle') : k === 'rep' ? setting('repeat') !== 'off' : false);
  });
  if (n.art !== lastArt) {
    lastArt = n.art;
    document.querySelectorAll('img[data-art]').forEach(im => { if (n.art) im.src = n.art; else im.removeAttribute('src'); });
    document.querySelectorAll('.scr, #full').forEach(s => { s.classList.toggle('has-art', !!n.art); if (n.art) s.style.setProperty('--cover-bg', `url("${n.art}")`); else s.style.removeProperty('--cover-bg'); });
    if (n.art) {
      const im = new Image(), url = n.art; im.crossOrigin = 'anonymous';
      im.onload = () => { if (lastArt === url) Vis.setCover(im); };
      im.onerror = () => { const b = new Image(); b.onload = () => { if (lastArt === url) Vis.setCover(b); }; b.src = url; };   // servidores sin CORS
      im.src = url;
    } else Vis.setCover(null);
    if (window.Scenes) window.Scenes.setCover(n.art);
  }
  if (n.title) Vis.cambioCancion(n.index + '|' + n.title);
  if (window.Scenes && Scenes.setTitulo) Scenes.setTitulo(line);
  if (XP) { const k = n.playing + '|' + line; if (k !== refresh.sent) { refresh.sent = k; XP.state({ playing: n.playing, title: line }); } }
}
App.on('change', refresh);
App.on('letra', () => { const L = Letras.ahora(); if (window.Scenes && Scenes.setLetra) Scenes.setLetra(L && L.txt ? L : null); document.querySelectorAll('[data-show=letra]').forEach(e => { const t = L ? (L.txt || '♪') : ''; if (e.textContent !== t) e.textContent = t; e.closest('[data-letra]')?.classList.toggle('on', !!(L && (L.txt || L.sig))); }); document.querySelectorAll('[data-show=letra2]').forEach(e => { const t = L ? L.sig || '' : ''; if (e.textContent !== t) e.textContent = t; }); });
function forceArt() { lastArt = undefined; refresh(); }
function knobAngle(k, n, frac) {
  const span = 270, from = -135;
  if (k === 'vol') return from + span * ((n.muted ? 0 : n.vol) / 100);
  if (k === 'seek') return from + span * frac;
  if (k === 'pre') return from + span * ((setting('pre') + 12) / 24);
  if (k === 'bass' || k === 'treble') { const g = setting('eq'), v = k === 'bass' ? (g[0] + g[1] + g[2]) / 3 : (g[7] + g[8] + g[9]) / 3; return from + span * ((v + 12) / 24); }
  return 0;
}

/* ======================= Acciones de los botones ======================= */
function act(a, el, e) {
  if (a.startsWith('go:')) return go(a.slice(3));
  if (a.startsWith('theme:')) {
    const id = a.slice(6);
    if (SKINS[id] && ESCENAS_OK.includes(SKINS[id].scene) && (setting('scene') !== 'ninguna' || id === 'tuboalter')) { setting('scene', SKINS[id].scene); const sel = $('scene'); if (sel) sel.value = SKINS[id].scene; }
    return renderSkin(id);
  }
  switch (a) {
    case 'play': return Player.toggle();
    case 'pause': return Player.pause();
    case 'stop': return Player.stop();
    case 'eject': return Player.eject();
    case 'prev': return Player.prev();
    case 'next': return Player.next();
    case 'shuffle': setting('shuffle', !setting('shuffle')); syncListOpts(); return refresh();
    case 'repeat': { const o = ['all', 'one', 'off']; setting('repeat', o[(o.indexOf(setting('repeat')) + 1) % 3]); syncListOpts(); toast(setting('repeat') === 'one' ? 'Repetir una canción' : setting('repeat') === 'all' ? 'Repetir la lista' : 'Sin repetir'); return refresh(); }
    case 'mute': return Player.setMuted(!setting('muted'));
    case 'vol+': return Player.setVolume(setting('vol') + 5);
    case 'vol-': return Player.setVolume(setting('vol') - 5);
    case 'seek+': return Player.seekBy(10);
    case 'seek-': return Player.seekBy(-10);
    case 'seekclick': { const r = el.getBoundingClientRect(); return Player.seekFrac((e.clientX - r.left) / r.width); }
    case 'open': return addMusic('audio');
    case 'folder': return addMusic('folder');
    case 'refrescar': return window.Carpetas && Carpetas.actualizar();
    case 'src': if (Player.sp.found) Player.useSpotify(Player.source !== 'spotify'); else toast('Spotify no está sonando'); return;
    case 'launch-sp': return Spot.launch(false);
    case 'close-drawer': return openDrawer(null);
    case 'min': return XP && XP.win.min();
    case 'max': return XP && XP.win.max('toggle');
    case 'close': return XP ? XP.win.quit() : window.close();
    case 'mini': return XP && XP.win.mode('mini');
    case 'normal': return XP && XP.win.mode('normal');
    case 'full': return XP && XP.win.mode('full');
    case 'escenario': { const g = $('skin').querySelector('.gh'); if (!g) return; const on = !g.classList.contains('gh-escenario'); g.classList.toggle('gh-escenario', on); setting('ghEscenario', on); return; }
    case 'menu': return XP && XP.win.menu();
    case 'ipodmenu': return setPage(page === 'menu' ? 'now' : 'menu');
    case 'eqtoggle': $('eqOn').click(); return;
    case 'eqpreset': { const k = Object.keys(PRESETS), i = (k.indexOf(setting('preset')) + 1) % k.length; applyPreset(k[i]); return toast('Ecualizador: ' + k[i]); }
  }
}
async function addMusic(tipo) {
  if (!XP) return;
  if (tipo === 'folder') {   /* se recuerda la carpeta para que «Actualizar» la vuelva a revisar */
    const dirs = await XP.files.pick('carpetas'); if (!dirs.length) return;
    if (window.Carpetas) Carpetas.recordar(dirs);
    const files = await XP.files.expand(dirs); if (files.length) Player.add(files, !Player.count); else toast('No encontré canciones en esa carpeta');
    return;
  }
  const files = await XP.files.pick(tipo || 'audio');
  if (files.length) Player.add(files, !Player.count);
}

function wireEvents() {
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (!b || b.disabled) return;
    act(b.dataset.act, b, e);
  });
  // Deslizadores de los temas
  document.addEventListener('input', e => {
    const c = e.target.dataset && e.target.dataset.ctl;
    if (c === 'seek') seeking = true;
    if (c === 'vol') Player.setVolume(+e.target.value);
  });
  document.addEventListener('change', e => {
    const c = e.target.dataset && e.target.dataset.ctl;
    if (c === 'seek') { Player.seekFrac(e.target.value / (+e.target.max || 1000)); seeking = false; }
  });
  document.addEventListener('pointerup', () => { if (seeking) setTimeout(() => { seeking = false; }, 80); });
  document.addEventListener('wheel', e => {
    const t = e.target.closest('[data-ctl=vol],[data-knob=vol],.vol-wheel');
    if (t) { Player.setVolume(setting('vol') + (e.deltaY < 0 ? 4 : -4)); e.preventDefault(); return; }
    const k = e.target.closest('[data-knob]');
    if (k) { turnKnob(k.dataset.knob, e.deltaY < 0 ? 1 : -1); e.preventDefault(); }
  }, { passive: false });
  // Perillas: se giran arrastrando hacia arriba o hacia abajo
  document.addEventListener('pointerdown', e => {
    const k = e.target.closest('[data-knob]');
    if (k && e.button === 0) {
      e.preventDefault(); k.setPointerCapture(e.pointerId); k.classList.add('turning');
      let y0 = e.clientY;
      const mv = ev => { const dy = y0 - ev.clientY; if (Math.abs(dy) >= 3) { turnKnob(k.dataset.knob, Math.round(dy / 3)); y0 = ev.clientY; refreshKnob(k); } };
      const up = () => { k.classList.remove('turning'); k.removeEventListener('pointermove', mv); k.removeEventListener('pointerup', up); k.removeEventListener('lostpointercapture', up); refresh(); };
      k.addEventListener('pointermove', mv); k.addEventListener('pointerup', up); k.addEventListener('lostpointercapture', up);
      return;
    }
    // Arrastrar la ventana desde cualquier parte "de adorno" del tema
    if (e.button !== 0) return;
    const t = e.target;
    const grab = t.closest('[data-grab]') || (t.closest('#skin, #mini') && !t.closest('button, input, select, textarea, a, label, [data-act], [data-knob], [data-ctl], .panel, [data-slot], .nodrag, ol, ul, canvas[data-vis-click]'));
    if (!grab || t.closest('.pass') === t && t.classList.contains('pass')) return;
    if (t.closest('input, select, textarea, button, [data-act]')) return;
    startDrag(t, e);
  });
  document.addEventListener('dblclick', e => {
    const m = root.dataset.mode;
    if (m === 'full') return XP && XP.win.mode('normal');
    if (e.target.closest('button, input, select, [data-act], .panel, [data-knob]')) return;
    if (m === 'mini') return XP && XP.win.mode('normal');
    if (e.target.closest('.scr, canvas[data-vis]')) return XP && XP.win.mode('full');
    if (e.target.closest('[data-grab]') && !e.target.closest('#grip')) return XP && XP.win.max('toggle');   // doble clic en la barra de título: maximizar o restaurar
  });
  document.addEventListener('contextmenu', e => { if (e.target.closest('input, textarea, .plist')) return; e.preventDefault(); if (XP) XP.win.menu(); });
}
function startDrag(el, e) {
  try { el.setPointerCapture(e.pointerId); } catch (er) {}
  if (XP) XP.win.drag(true);
  const fin = () => { if (XP) XP.win.drag(false); el.removeEventListener('pointerup', fin); el.removeEventListener('lostpointercapture', fin); };
  el.addEventListener('pointerup', fin); el.addEventListener('lostpointercapture', fin);
}
function turnKnob(k, steps) {
  if (k === 'vol') return Player.setVolume(setting('vol') + steps * 2);
  if (k === 'seek') return Player.seekBy(steps * 2);
  if (k === 'pre') { setting('pre', clamp(setting('pre') + steps * .5, -12, 12)); return syncEq(); }
  if (k === 'bass' || k === 'treble') {
    const g = setting('eq').slice(), idx = k === 'bass' ? [0, 1, 2] : [7, 8, 9];
    idx.forEach((i, j) => { g[i] = clamp(g[i] + steps * .5 * (k === 'bass' ? 1 - j * .25 : .5 + j * .25), -12, 12); });
    setting('eq', g.map(v => Math.round(v * 2) / 2)); setting('preset', ''); return syncEq();
  }
}
function refreshKnob(k) { const n = Player.now(); k.style.setProperty('--a', knobAngle(k.dataset.knob, n, n.dur ? n.pos / n.dur : 0) + 'deg'); }

/* ======================= Ecualizador ======================= */
function buildEq() {
  const eq = $('eq');
  eq.innerHTML = Engine.BANDS.map((f, i) => `<div class="band"><output id="eqo${i}">0</output><input type="range" class="rng v" min="-12" max="12" step="0.5" value="0" data-b="${i}" aria-label="${f} Hz"><span>${f >= 1000 ? f / 1000 + 'k' : f}</span></div>`).join('');
  $('preset').innerHTML = '<option value="">Personalizado</option>' + Object.keys(PRESETS).map(k => `<option>${k}</option>`).join('');
  eq.addEventListener('input', e => { const i = +e.target.dataset.b, g = setting('eq').slice(); g[i] = +e.target.value; setting('eq', g); setting('preset', ''); syncEq(); });
  $('preset').addEventListener('change', e => { if (PRESETS[e.target.value]) applyPreset(e.target.value); });
  $('pre').addEventListener('input', e => { setting('pre', +e.target.value); syncEq(); });
  $('eqOn').addEventListener('change', e => { setting('eqOn', e.target.checked); syncEq(); });
  $('eqReset').onclick = () => { setting('pre', 0); applyPreset('Plano'); };
  syncEq();
}
function applyPreset(k) { setting('eq', PRESETS[k].slice()); setting('preset', k); syncEq(); }
function syncEq() {
  const g = setting('eq');
  $('eq').querySelectorAll('input').forEach((r, i) => { r.value = g[i]; paintRange(r); $('eqo' + i).textContent = (g[i] > 0 ? '+' : '') + g[i]; });
  $('pre').value = setting('pre'); paintRange($('pre')); $('preO').textContent = (setting('pre') > 0 ? '+' : '') + setting('pre');
  $('eqOn').checked = setting('eqOn'); $('eq').classList.toggle('off', !setting('eqOn'));
  $('preset').value = setting('preset') || '';
  Engine.setBands(g); Engine.setPre(setting('pre')); Engine.setEqOn(setting('eqOn'));
  drawCurve();
  document.querySelectorAll('[data-show=eqname]').forEach(e => { e.textContent = setting('preset') || 'Personal'; });
  document.querySelectorAll('[data-led=eq]').forEach(e => e.classList.toggle('on', !!setting('eqOn')));
}
function drawCurve() {
  const cv = $('eqCurve'); const r = cv.getBoundingClientRect(); if (!r.width) return;
  cv.width = r.width; cv.height = r.height;
  const x = cv.getContext('2d'), g = setting('eq'), w = cv.width, h = cv.height;
  x.clearRect(0, 0, w, h);
  x.strokeStyle = getComputedStyle(root).getPropertyValue('--v1').trim() || '#3c3'; x.lineWidth = 2;
  x.beginPath();
  g.forEach((v, i) => { const X = (i + .5) / g.length * w, Y = h / 2 - v / 12 * h / 2; i ? x.lineTo(X, Y) : x.moveTo(X, Y); });
  x.stroke();
}

/* ======================= Opciones ======================= */
function applyDesk() {
  root.dataset.desk = setting('desk') ? 'on' : 'off';
  const b = setting('bg'), def = BGS[b], d = $('desk');
  let css = null;
  if (def && def[1] === 'color') css = setting('bgColor');
  else if (def && def[1] === 'image') { const im = setting('bgImage'); css = im ? `center/cover no-repeat url("${im.url}")` : null; }
  else if (def) css = def[1];
  if (css) d.style.setProperty('--desk-bg', css); else d.style.removeProperty('--desk-bg');
  if (css) root.style.setProperty('--desk-max', css); else root.style.removeProperty('--desk-max');
  fitSoon();
}
function syncListOpts() { $('lShuf').checked = !!setting('shuffle'); $('lRep').value = setting('repeat'); }
function buildOptions() {
  $('themes').innerHTML = Object.entries(SKINS).map(([k, s]) => `<button class="th" data-k="${k}" data-act="theme:${k}" aria-pressed="false"><i style="background:${s.card}"></i>${s.name}</button>`).join('');
  const bind = (id, key, prop, after) => {
    const el = $(id); el[prop] = setting(key);
    el.addEventListener(el.type === 'range' ? 'input' : 'change', () => { setting(key, el.type === 'range' ? +el[prop] : el[prop]); after && after(); });
    if (el.classList.contains('rng')) paintRange(el);
  };
  bind('vt', 'vt', 'value'); bind('vc', 'vc', 'value');
  // visualizadores que quedan: el espectro (2D), la pista de tubos y el paseo Frutiger Aero
  // el reproductor abre siempre sin visualizador: el 3D se carga (con su barra) cuando eliges uno
  setting('scene', 'ninguna');
  if (setting('vt') !== 'espectro') setting('vt', 'espectro');
  if (!['delta', 'turbogx', 'xeno', 'bastion', 'aracnia', 'zumbon', 'cobalto'].includes(setting('pNave'))) setting('pNave', 'delta');   // la flota ahora son tus 7 modelos
  bind('scene', 'scene', 'value', () => anunciarEscena());
  // monitor de rendimiento (Ctrl+Shift+P)
  { const mc = $('monitorChk'); if (mc) { mc.checked = !!setting('monitor'); mc.addEventListener('change', () => Mon.activar(mc.checked)); } if (window.Mon) Mon.iniciar(); }
  // ya no se precarga nada al abrir: el reproductor se muestra en cuanto la interfaz está lista
  const avisar = (p, t) => { try { xp.carga && xp.carga(p, t); } catch (e) {} };
  avisar(100, 'Listo');
  requestAnimationFrame(() => setTimeout(() => { try { xp.listo && xp.listo(); } catch (e) {} }, 0));
  // cuando llega el motor 3D, se le pasa lo que ya estaba en pantalla (portada, título, letra, ajustes)
  App.on('scenes-listo', () => {
    try {
      Scenes.setCalidad(setting('gfx')); Scenes.setMotor(setting('motor3d')); Scenes.setObjetivo(setting('fps')); Scenes.setResDin(setting('resDin'));
      Scenes.setPista({ mundo: setting('pMundo'), clima: setting('pClima'), nave: setting('pNave') });
      if (Scenes.setPaseo) Scenes.setPaseo({ mapa: setting('aMapa'), clima: setting('aClima'), hora: setting('aHora') });
    } catch (e) { console.warn(e); }
    lastArt = undefined; refresh(); App.emit('letra');
  }); bind('scene3dScreen', 'scene3dScreen', 'checked'); bind('gfx', 'gfx', 'value', () => { if (window.Scenes) window.Scenes.setCalidad(setting('gfx')); }); (() => { const c = $('sfxNaves'), r = $('sfxVol'); c.checked = setting('sfxNaves') !== false; r.value = Math.round((setting('sfxVol') ?? .8) * 100); if (typeof paintRange === "function") paintRange(r);
    c.addEventListener('change', () => setting('sfxNaves', c.checked)); r.addEventListener('input', () => { setting('sfxVol', r.value / 100); if (typeof paintRange === "function") paintRange(r); }); })();
  bind('teclaBoost', 'teclaBoost', 'checked');
  bind('motor3d', 'motor3d', 'value', () => { if (window.Scenes) window.Scenes.setMotor(setting('motor3d')); }); bind('fps', 'fps', 'value', () => { if (window.Scenes) window.Scenes.setObjetivo(setting('fps')); }); bind('pausa3d', 'pausa3d', 'checked'); bind('resDin', 'resDin', 'checked', () => { if (window.Scenes) window.Scenes.setResDin(setting('resDin')); }); bind('sceneAuto', 'sceneAuto', 'checked');
  const pistaCambio = k => () => { if (window.Scenes) window.Scenes.setPista({ [k]: setting({ mundo: 'pMundo', clima: 'pClima', nave: 'pNave' }[k]) }); };
  const paseoCambio = () => { if (window.Scenes && window.Scenes.setPaseo) window.Scenes.setPaseo({ mapa: setting('aMapa'), clima: setting('aClima'), hora: setting('aHora') }, true); };
  bind('aPersonaje', 'personaje', 'value'); bind('aToma', 'aToma', 'value'); bind('aHud', 'paseoHud', 'checked');
  if (setting('fujiToma') === 'interior') setting('fujiToma', 'auto');   // la cámara de Conductor se quitó (traspasaba el modelo)
  bind('fujiAuto', 'fujiAuto', 'value'); bind('fujiHora', 'fujiHora', 'value'); bind('fujiClima', 'fujiClima', 'value'); bind('fujiToma', 'fujiToma', 'value');
  bind('rutaAuto', 'rutaAuto', 'value'); bind('rutaHora', 'rutaHora', 'value'); bind('rutaClima', 'rutaClima', 'value'); bind('rutaToma', 'rutaToma', 'value'); bind('rutaCentro', 'rutaCentro', 'value');
  bind('cToma', 'cToma', 'value'); bind('rToma', 'rToma', 'value'); bind('rEstilo', 'rEstilo', 'value'); bind('rSaldo', 'rSaldo', 'value'); bind('casinoHud', 'casinoHud', 'checked'); bind('cEscenario', 'cEscenario', 'value', () => { const a = window.Scenes && window.Scenes._actual; if (a && a.irMapa && setting('scene') === 'cocina') a.irMapa(setting('cEscenario'), null, null); }); bind('cocinaHud', 'cocinaHud', 'checked'); bind('cHora', 'cHora', 'value', () => { const a = window.Scenes && window.Scenes._actual; if (a && a.irMapa && setting('scene') === 'cocina') a.irMapa(null, null, setting('cHora')); });
  bind('aMapa', 'aMapa', 'value', paseoCambio); bind('aClima', 'aClima', 'value', paseoCambio); bind('aHora', 'aHora', 'value', paseoCambio);
  setTimeout(() => { if (window.Scenes && window.Scenes.setPaseo) window.Scenes.setPaseo({ mapa: setting('aMapa'), clima: setting('aClima'), hora: setting('aHora') }); }, 500);
  bind('pMundo', 'pMundo', 'value', pistaCambio('mundo')); bind('pClima', 'pClima', 'value', pistaCambio('clima')); bind('pNave', 'pNave', 'value', pistaCambio('nave'));
  bind('letras', 'letras', 'checked'); bind('cinematica', 'cinematica', 'checked'); bind('letrasWeb', 'letrasWeb', 'checked'); bind('visCover', 'visCover', 'checked');
  const opcionesTubo = () => { $('tuboOpts').hidden = setting('scene') !== 'tubo'; const po = $('paseoOpts'); if (po) po.hidden = setting('scene') !== 'paseo'; const co = $('cocinaOpts'); if (co) co.hidden = setting('scene') !== 'cocina'; const ro = $('rutaOpts'); if (ro) ro.hidden = setting('scene') !== 'ruta'; const fo = $('fujiOpts'); if (fo) fo.hidden = setting('scene') !== 'fuji'; const no = $('ningunaOpts'); if (no) no.hidden = (setting('scene') || 'ninguna') !== 'ninguna'; marcarGaleria(); const ca = $('casinoOpts'); if (ca) ca.hidden = setting('scene') !== 'casino'; };
  armarGaleria();
  $('scene').addEventListener('change', opcionesTubo); App.on('escena', opcionesTubo); opcionesTubo();
  bind('claMedidor', 'claMedidor', 'checked'); bind('claTelefono', 'claTelefono', 'checked');
  bind('beatFx', 'beatFx', 'checked', () => { root.dataset.beatfx = setting('beatFx') ? 'on' : 'off'; });
  root.dataset.beatfx = setting('beatFx') ? 'on' : 'off';
  if (!setting('loopV2')) { setting('loop', true); setting('loopV2', true); }   // la captura del sonido real queda encendida (una vez)
  bind('loop', 'loop', 'checked', () => { if (Player.source === 'spotify') setting('loop') ? Engine.startLoop() : Engine.stopLoop(); });
  bind('useCover', 'useCover', 'checked', forceArt);
  bind('noMix', 'noMix', 'checked'); bind('spAuto', 'spAuto', 'checked');
  bind('deskOn', 'desk', 'checked', applyDesk);
  $('bg').innerHTML = Object.entries(BGS).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join('');
  bind('bg', 'bg', 'value', () => { if (setting('bg') === 'imagen' && !setting('bgImage')) $('bgPick').click(); applyDesk(); });
  $('bgCol').value = setting('bgColor');
  $('bgCol').addEventListener('input', e => { setting('bgColor', e.target.value); setting('bg', 'color'); $('bg').value = 'color'; applyDesk(); });
  $('bgPick').onclick = async () => { if (!XP) return; const [im] = await XP.files.pick('image'); if (!im) return; setting('bgImage', im); setting('bg', 'imagen'); $('bg').value = 'imagen'; applyDesk(); };
  $('imgPick').onclick = async () => { if (!XP) return; const [im] = await XP.files.pick('image'); if (im) { setting('image', im); forceArt(); toast('Imagen de la pantalla cambiada'); } };
  $('imgClr').onclick = () => { setting('image', null); forceArt(); };
  $('ajustePantalla').checked = setting('ajustePantalla') !== false;
  $('ajustePantalla').addEventListener('change', e => { setting('ajustePantalla', e.target.checked); zoom = setting('zoom'); if (XP) XP.win.zoom(zoom); fitSoon(); });
  $('miniTop').checked = setting('miniTop');
  $('miniTop').addEventListener('change', e => { setting('miniTop', e.target.checked); if (XP) XP.win.top(e.target.checked); });
  $('miniOp').value = Math.round(setting('miniOpacity') * 100); paintRange($('miniOp'));
  $('miniOp').addEventListener('input', e => { setting('miniOpacity', e.target.value / 100); if (XP) XP.win.opacity(e.target.value / 100); });
  $('zoom').value = Math.round(setting('zoom') * 100); paintRange($('zoom')); $('zoomO').textContent = $('zoom').value + '%';
  $('zoom').addEventListener('input', e => { $('zoomO').textContent = e.target.value + '%'; });
  $('zoom').addEventListener('change', e => setZoom(e.target.value / 100));
  $('lShuf').onchange = e => { setting('shuffle', e.target.checked); refresh(); };
  $('lRep').onchange = e => { setting('repeat', e.target.value); refresh(); };
  syncListOpts();
}
function siguienteEscena() {
  const o = ['ninguna'].concat(window.Scenes ? window.Scenes.ORDEN : []);
  setting('scene', o[(o.indexOf(setting('scene')) + 1) % o.length]);
  $('scene').value = setting('scene'); anunciarEscena(); App.emit('escena');
}
let escenaT = 0;
function anunciarEscena() {
  const n = setting('scene'), nombre = n === 'ninguna' ? 'Sin escena 3D' : (window.Scenes && window.Scenes.NOMBRES[n]) || n;
  const f = $('fscene'); f.textContent = nombre; f.classList.add('on');
  clearTimeout(escenaT); escenaT = setTimeout(() => f.classList.remove('on'), 1800);
  if (root.dataset.mode !== 'full') toast('Escena: ' + nombre);
}
function setZoom(z) { z = clamp(z, .5, 2.5); setting('zoom', z); if (maxInfo) return; zoom = z; if (XP) XP.win.zoom(zoom); fitSoon(); }

/* ======================= Teclado ======================= */
function wireKeys() {
  document.addEventListener('keydown', e => {
    const tag = (e.target.tagName || '').toLowerCase();
    if ((tag === 'input' && !/range|checkbox/.test(e.target.type)) || tag === 'select' || tag === 'textarea') return;
    const full = root.dataset.mode === 'full';
    if (e.ctrlKey && e.key.toLowerCase() === 'o') { addMusic(); e.preventDefault(); return; }
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    switch (e.key) {
      case ' ': Player.toggle(); break;
      case 'ArrowRight': full ? Player.next() : Player.seekBy(5); break;
      case 'ArrowLeft': full ? Player.prev() : Player.seekBy(-5); break;
      case 'ArrowUp': Player.setVolume(setting('vol') + 5); break;
      case 'ArrowDown': Player.setVolume(setting('vol') - 5); break;
      case 'n': case 'N': Player.next(); break;
      case 'p': case 'P': Player.prev(); break;
      case 'm': case 'M': Player.setMuted(!setting('muted')); break;
      case 'l': case 'L': go('list'); break;
      case 'e': case 'E': go('eq'); break;
      case 'F11': if (XP) XP.win.mode(full ? 'normal' : 'full'); break;
      case 'v': case 'V': siguienteEscena(); break;
      case 'b': case 'B':   // Tubo GP: lanzar el boost de tu nave (si la opción está activada)
        if (setting('teclaBoost') !== false && window.Scenes && !e.repeat && performance.now() - (window.__boostT || 0) > 500) { window.__boostT = performance.now(); window.Scenes._turbo(); }
        break;
      case 'F1': go('now'); break;
      case 'F2': go('list'); break;
      case 'F3': go('eq'); break;
      case 'F4': go('sp'); break;
      case 'F5': go('opt'); break;
      case 'F6': addMusic(); break;
      case 'F7': if (XP) XP.win.mode('full'); break;
      case 'F8': go('video'); break;
      case 'F9': go('visu'); break;
      default: return;
    }
    e.preventDefault();
  });
}

/* ======================= Arrastrar archivos ======================= */
function wireDrop() {
  let depth = 0;
  const esArchivo = e => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  window.addEventListener('dragenter', e => { if (!esArchivo(e)) return; depth++; root.classList.add('dragging'); e.preventDefault(); });
  window.addEventListener('dragleave', e => { if (!esArchivo(e)) return; if (--depth <= 0) { depth = 0; root.classList.remove('dragging'); } });
  window.addEventListener('dragover', e => { if (esArchivo(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
  window.addEventListener('drop', async e => {
    if (!esArchivo(e)) return;
    e.preventDefault(); depth = 0; root.classList.remove('dragging');
    if (!XP) return;
    const paths = [...e.dataTransfer.files].map(f => XP.files.pathOf(f)).filter(Boolean);
    const imgs = paths.filter(p => /\.(png|jpe?g|gif|bmp|webp)$/i.test(p));
    if (imgs.length && imgs.length === paths.length) {
      const url = await XP.files.url(imgs[0]);
      if (url) { setting('image', { path: imgs[0], url }); forceArt(); toast('Imagen de la pantalla cambiada'); }
      return;
    }
    if (window.Carpetas) Carpetas.recordar(paths);
    const audio = await XP.files.expand(paths);
    if (!audio.length) return toast('Ahí no encontré archivos de música', true);
    Player.add(audio, !Player.count);
  });
}

/* ======================= Arranque ======================= */
(async function init() {
  let saved = {};
  if (XP) { try { saved = await XP.store.all(); } catch (e) {} }
  App.settings = Object.assign({}, saved.settings || {});
  if (App.settings.pMundo && !['auto', 'neo', 'factory', 'underwater', 'space', 'mega', 'fabrica', 'ciudad', 'nocturna', 'futurista', 'bosque', 'espacio', 'aero', 'aeronoche', 'evil', 'marino', 'montana'].includes(App.settings.pMundo)) App.settings.pMundo = 'auto';
  zoom = setting('zoom');
  if (XP) {
    XP.win.zoom(zoom);
    XP.setProbe((x, y) => {
      const el = document.elementFromPoint(x / zoom, y / zoom);
      return !!el && el !== root && el !== document.body && el.id !== 'app' && !el.classList.contains('pass');
    });
  }
  Engine.init();
  Engine.setVolume(setting('vol') / 100); Engine.setMuted(setting('muted'));
  buildEq(); buildOptions(); iniciarAgarradera(); iniciarCajonFlotante(); wireEvents(); wireKeys(); wireDrop(); Player.wireList(); Carpetas.init(); Videos.init();
  applyDesk();
  renderSkin(setting('theme'));
  Player.restore(saved.playlist, saved.resume);
  await Spot.init();
  Vis.start();
  setInterval(refresh, 200);
  if (XP) {
    XP.onMode(m => { root.dataset.mode = m; lastArt = undefined; refresh(); fitSoon(); });
    XP.onMax(ponerMax);
    XP.onZoomLive(arrastreVivo);
    XP.onArea(a => { area = a; fitSoon(); });
    XP.win.area().then(a => { if (a) { area = a; fitSoon(); } }).catch(() => {});
    XP.onCmd(c => ({ toggle: Player.toggle, next: Player.next, prev: Player.prev, config: () => openPanel('opt'), biblioteca: () => openPanel('list'), videos: () => openPanel('video'), visu: () => openPanel('visu') })[c]?.());
    XP.onFiles(f => Player.add(f, true));
    XP.onMiniTop(v => { setting('miniTop', v); $('miniTop').checked = v; });
    const r = await XP.ready();
    root.dataset.mode = r.mode || 'normal';
    $('about').textContent = `Reproductor Xtreme ${r.version} · Código hecho por Claude · Idea por DRPIELZ · Tus ajustes y tu lista se guardan solos.`;
    /* actualizaciones: avisos y botón para buscar a mano */
    if (XP.update) {
      const est = $('estadoAct'), pon = t => { if (est) est.textContent = t; };
      XP.update.on(m => {
        if (m.estado === 'descargando') { pon(`Descargando la versión ${m.version}…`); toast(`Hay una versión nueva (${m.version}): se está descargando`); }
        else if (m.estado === 'progreso') pon(`Descargando… ${m.pct}%`);
        else if (m.estado === 'lista') pon(`La versión ${m.version} está lista: se instala al reiniciar`);
        else if (m.estado === 'al-dia') pon('Tienes la versión más reciente');
        else if (m.estado === 'error') pon('No se pudo revisar ahora (¿sin internet?)');
      });
      const b = $('buscarAct');
      if (b) b.onclick = async () => { pon('Buscando…'); const res = await XP.update.check(); if (res.estado === 'portable') pon('La versión portátil no se actualiza sola: usa el instalador'); else if (res.estado === 'dev') pon('Modo de desarrollo'); else if (res.estado === 'al-dia') pon('Tienes la versión más reciente'); else if (res.estado === 'error') pon('No se pudo revisar ahora (¿sin internet?)'); };
    }
    if (r.files && r.files.length) Player.add(r.files, true);
  }
})();
