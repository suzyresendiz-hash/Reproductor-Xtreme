'use strict';
/* =============================================================================
   Interfaz: pestañas, temas, opciones, ecualizador, ventana, miniatura,
   escritorio retro, atajos de teclado y arrastrar archivos.
============================================================================= */
const THEMES = [
  ['xp', 'Windows XP', '#ece9d8', '#0a5ce0', '#3a7bd5'], ['vista', 'Windows Vista', '#f0f0f0', '#2c3a4a', '#0a5a36'],
  ['win7', 'Windows 7', '#f0f0f0', '#9cc8ee', '#0f5ea8'], ['win8', 'Windows 8', '#fff', '#2672ec', '#1d1d5e'],
  ['win98', 'Windows 98', '#c0c0c0', '#000080', '#008080'], ['win10', 'Windows 10', '#fff', '#fff', '#00142e'],
  ['win11', 'Windows 11', '#f7f9fd', '#eef1f8', '#9fc1ec'], ['mac9', 'Mac OS 9', '#ddd', '#bbb', '#6a7fc0'],
  ['aqua', 'Mac OS X Aqua', '#eee', '#e2e2e2', '#1f5fbf'], ['mac', 'macOS', '#f6f6f6', '#f6f6f6', '#9b45b8'],
  ['linux', 'Linux (Ubuntu)', '#f6f5f4', '#3c3b37', '#4a0f3a'], ['gamecube', 'GameCube', '#e4e0f7', '#6b55d8', '#2c1d80'],
  ['switch', 'Nintendo Switch', '#ebebeb', '#2d2d2d', '#00c3e3'], ['gameboy', 'Game Boy', '#9bbc0f', '#c4c0b4', '#8b8b9a'],
  ['ps1', 'PlayStation', '#14143a', '#b8b8bd', '#05052a'], ['winamp', 'Winamp', '#000', '#3a3a4d', '#1b2a3a'],
  ['ipod', 'iPod Classic', '#e9eef5', '#f4f4f6', '#cfd0d4'], ['terminal', 'Terminal', '#000', '#33ff66', '#0a1f10']
];
const BGS = {
  tema: ['Según el tema', null],
  bliss: ['Colina verde', 'radial-gradient(130% 70% at 30% 108%,#6ab53d 0 42%,#4f9c2d 52%,transparent 53%),radial-gradient(120% 60% at 90% 115%,#3d8c22 0 45%,transparent 46%),linear-gradient(#2f6ee0,#5d9cf2 45%,#b6d6f7 72%,#e3f0fc)'],
  luna: ['Azul Luna', 'linear-gradient(#3a6fd8,#245edb)'],
  olive: ['Verde oliva', 'linear-gradient(#b5c48a,#6f7d4a)'],
  plata: ['Plata', 'linear-gradient(#f0f0f5,#a9a9b8)'],
  atardecer: ['Atardecer', 'linear-gradient(#ffb36b,#e0607e 50%,#3a2a7a)'],
  teal: ['Clásico verde azulado', '#008080'],
  aurora: ['Aurora', 'radial-gradient(60% 70% at 20% 30%,#ff7aa2,transparent 60%),radial-gradient(60% 70% at 80% 30%,#7a6bff,transparent 60%),linear-gradient(#5b3bd6,#d24b8a)'],
  noche: ['Noche estrellada', 'radial-gradient(1px 1px at 20% 30%,#fff,transparent),radial-gradient(1px 1px at 70% 20%,#fff,transparent),radial-gradient(1.5px 1.5px at 40% 70%,#fff,transparent),radial-gradient(1px 1px at 85% 60%,#fff,transparent),linear-gradient(#020214,#1a1a4a)'],
  negro: ['Negro', '#000'],
  color: ['Color sólido', 'color'],
  imagen: ['Mi imagen', 'image']
};
const PRESETS = {
  Plano: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], Rock: [5, 4, 3, 1, -1, -1, 1, 3, 4, 5], Pop: [-1, 2, 4, 5, 3, 0, -1, -1, -2, -2],
  Bajos: [7, 6, 4, 2, 0, 0, 0, 0, 0, 0], Agudos: [0, 0, 0, 0, 0, 1, 3, 5, 6, 7], Voz: [-3, -2, -1, 2, 4, 4, 3, 1, 0, -1],
  'Clásica': [0, 0, 0, 0, 0, 0, -3, -3, -3, -5], 'Electrónica': [5, 4, 1, 0, -2, 2, 1, 1, 4, 5],
  'Hip hop': [5, 4, 2, 3, -1, -1, 1, -1, 2, 3], Jazz: [3, 2, 1, 2, -1, -1, 0, 1, 2, 3], Acústica: [4, 3, 2, 1, 2, 2, 3, 3, 2, 1],
  Reggaetón: [6, 5, 2, 0, -1, 1, 2, 1, 3, 3], Fiesta: [6, 5, 1, 0, 0, 0, 1, 2, 5, 6]
};
const root = document.documentElement;

/* ---------------- Tema y escritorio ---------------- */
function applyTheme(k) {
  if (!THEMES.some(t => t[0] === k)) k = 'xp';
  root.dataset.theme = k; setting('theme', k);
  document.querySelectorAll('.th').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.k === k)));
  requestAnimationFrame(() => { Vis.readTheme(); document.querySelectorAll('.rng').forEach(paintRange); });
}
function applyDesk() {
  const on = !!setting('desk');
  root.dataset.desk = on ? 'on' : 'off';
  const b = setting('bg'), d = $('desk'), def = BGS[b];
  let css = null;
  if (def && def[1] === 'color') css = setting('bgColor');
  else if (def && def[1] === 'image') { const im = setting('bgImage'); css = im ? `center/cover no-repeat url("${im.url}")` : null; }
  else if (def) css = def[1];
  if (css) d.style.setProperty('--desk-bg', css); else d.style.removeProperty('--desk-bg');
}

/* ---------------- Pestañas ---------------- */
function showTab(id) {
  if (!$(id)) id = 'p-player';
  document.querySelectorAll('.tabs [role=tab]').forEach(t => t.setAttribute('aria-selected', String(t.dataset.t === id)));
  document.querySelectorAll('.pane').forEach(p => { p.hidden = p.id !== id; });
  setting('tab', id);
}

/* ---------------- Ecualizador ---------------- */
function buildEq() {
  const eq = $('eq');
  eq.innerHTML = Engine.BANDS.map((f, i) => `<div class="band"><output id="eqo${i}">0</output><input type="range" class="rng" min="-12" max="12" step="0.5" value="0" data-b="${i}" aria-label="${f} Hz"><span>${f >= 1000 ? f / 1000 + 'k' : f}</span></div>`).join('');
  const p = $('preset');
  p.innerHTML = '<option value="">Personalizado</option>' + Object.keys(PRESETS).map(k => `<option>${k}</option>`).join('');
  const sync = () => {
    const g = setting('eq');
    eq.querySelectorAll('input').forEach((r, i) => { r.value = g[i]; paintRange(r); $('eqo' + i).textContent = (g[i] > 0 ? '+' : '') + g[i]; });
    $('pre').value = setting('pre'); paintRange($('pre')); $('preO').textContent = (setting('pre') > 0 ? '+' : '') + setting('pre') + ' dB';
    $('eqOn').checked = setting('eqOn'); eq.classList.toggle('off', !setting('eqOn'));
    p.value = setting('preset') || '';
    Engine.setBands(g); Engine.setPre(setting('pre')); Engine.setEqOn(setting('eqOn'));
  };
  eq.addEventListener('input', e => {
    const i = +e.target.dataset.b, g = setting('eq').slice(); g[i] = +e.target.value;
    setting('eq', g); setting('preset', ''); sync();
  });
  p.addEventListener('change', () => { if (PRESETS[p.value]) { setting('eq', PRESETS[p.value].slice()); setting('preset', p.value); sync(); } });
  $('pre').addEventListener('input', e => { setting('pre', +e.target.value); sync(); });
  $('eqOn').addEventListener('change', e => { setting('eqOn', e.target.checked); sync(); });
  $('eqReset').onclick = () => { setting('eq', PRESETS.Plano.slice()); setting('pre', 0); setting('preset', 'Plano'); sync(); };
  sync();
}

/* ---------------- Opciones ---------------- */
function buildOptions() {
  $('themes').innerHTML = THEMES.map(([k, n, body, title, desk]) => `<button class="th" data-k="${k}" aria-pressed="false" style="--b:${body};--t:${title}"><i style="background:${desk}"></i>${n}</button>`).join('');
  $('themes').addEventListener('click', e => { const b = e.target.closest('.th'); if (b) applyTheme(b.dataset.k); });
  const bind = (id, key, prop, after) => {
    const el = $(id); el[prop] = setting(key);
    el.addEventListener(el.type === 'range' ? 'input' : 'change', () => { setting(key, el.type === 'range' ? +el[prop] : el[prop]); after && after(); });
    if (el.classList.contains('rng')) paintRange(el);
  };
  bind('vt', 'vt', 'value'); bind('vc', 'vc', 'value');
  bind('loop', 'loop', 'checked', () => { if (Player.source === 'spotify') setting('loop') ? Engine.startLoop() : Engine.stopLoop(); });
  bind('useCover', 'useCover', 'checked', () => Player.updateArt());
  bind('noMix', 'noMix', 'checked'); bind('spAuto', 'spAuto', 'checked');
  bind('deskOn', 'desk', 'checked', () => { applyDesk(); if (XP) XP.win.desk(setting('desk')); });
  $('bg').innerHTML = Object.entries(BGS).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join('');
  bind('bg', 'bg', 'value', () => { if (setting('bg') === 'imagen' && !setting('bgImage')) $('bgPick').click(); applyDesk(); });
  $('bgCol').value = setting('bgColor');
  $('bgCol').addEventListener('input', e => { setting('bgColor', e.target.value); setting('bg', 'color'); $('bg').value = 'color'; applyDesk(); });
  $('bgPick').onclick = async () => {
    if (!XP) return;
    const [im] = await XP.files.pick('image'); if (!im) return;
    setting('bgImage', im); setting('bg', 'imagen'); $('bg').value = 'imagen'; applyDesk();
  };
  $('imgPick').onclick = async () => { if (!XP) return; const [im] = await XP.files.pick('image'); if (im) { setting('image', im); Player.updateArt(); toast('Imagen de la pantalla cambiada'); } };
  $('imgClr').onclick = () => { setting('image', null); Player.updateArt(); };
  $('miniTop').checked = setting('miniTop');
  $('miniTop').addEventListener('change', e => { setting('miniTop', e.target.checked); syncPin(); });
  $('miniOp').value = Math.round(setting('miniOpacity') * 100); paintRange($('miniOp'));
  $('miniOp').addEventListener('input', e => { setting('miniOpacity', e.target.value / 100); if (XP) XP.win.opacity(e.target.value / 100); });
}
function syncPin() {
  $('mPin').setAttribute('aria-pressed', String(!!setting('miniTop')));
  $('miniTop').checked = !!setting('miniTop');
  if (XP) XP.win.top(setting('miniTop'));
}

/* ---------------- Controles principales ---------------- */
function syncToggles() {
  $('shuf').setAttribute('aria-pressed', String(!!setting('shuffle')));
  $('lShuf').checked = !!setting('shuffle');
  const r = setting('repeat');
  $('rep').setAttribute('aria-pressed', String(r !== 'off'));
  $('rep').classList.toggle('one', r === 'one');
  $('rep').title = r === 'one' ? 'Repetir una canción' : r === 'all' ? 'Repetir la lista' : 'No repetir';
  $('lRep').value = r;
}
function setVol(v) {
  v = clamp(Math.round(v), 0, 100);
  setting('vol', v); $('vol').value = v; paintRange($('vol'));
  Engine.setVolume(v / 100);
  if (setting('muted') && v > 0) setMute(false);
}
function setMute(m) {
  setting('muted', !!m); Engine.setMuted(!!m);
  $('mute').querySelector('use').setAttribute('href', m ? '#i-mute' : '#i-vol');
  $('mute').title = m ? 'Quitar silencio' : 'Silencio';
}
async function addMusic(tipo) {
  if (!XP) return;
  const files = await XP.files.pick(tipo || 'audio');
  if (files.length) Player.add(files, !Player.count);
}

function wireControls() {
  $('play').onclick = $('mPlay').onclick = () => Player.toggle();
  $('prev').onclick = $('mPrev').onclick = () => Player.prev();
  $('next').onclick = $('mNext').onclick = () => Player.next();
  $('stop').onclick = () => Player.stop();
  $('shuf').onclick = () => { setting('shuffle', !setting('shuffle')); syncToggles(); };
  $('lShuf').onchange = e => { setting('shuffle', e.target.checked); syncToggles(); };
  $('rep').onclick = () => { const o = ['all', 'one', 'off']; setting('repeat', o[(o.indexOf(setting('repeat')) + 1) % 3]); syncToggles(); };
  $('lRep').onchange = e => { setting('repeat', e.target.value); syncToggles(); };
  $('vol').addEventListener('input', e => setVol(+e.target.value));
  $('mute').onclick = () => setMute(!setting('muted'));
  $('vol').addEventListener('wheel', e => { setVol(setting('vol') + (e.deltaY < 0 ? 5 : -5)); e.preventDefault(); }, { passive: false });
  Player.wireSeek('seek'); Player.wireSeek('mseek'); Player.wireList();
  $('addMusic').onclick = () => addMusic();
  $('lAdd').onclick = () => addMusic();
  $('lFolder').onclick = () => addMusic('folder');
  $('goFull').onclick = () => XP && XP.win.full(true);
  $('goMini').onclick = $('goMini2').onclick = $('bMini').onclick = () => XP && XP.win.mini(true);
  $('goSpotify').onclick = () => { showTab('p-spotify'); Spot.launch(false); };
  $('src').onclick = () => { if (Player.sp.found) Player.source === 'spotify' ? (Player.useSpotify(false)) : Player.useSpotify(true); };
  $('src').title = 'Clic: cambiar entre tu música y Spotify';
  document.querySelector('.tabs').addEventListener('click', e => { const t = e.target.closest('[role=tab]'); if (t) showTab(t.dataset.t); });

  // Ventana
  $('bMin').onclick = () => XP && XP.win.min();
  $('bMax').onclick = () => XP && XP.win.max(root.dataset.mode !== 'max');
  $('bX').onclick = () => (XP ? XP.win.quit() : window.close());
  $('mX').onclick = () => XP && XP.win.quit();
  $('mBack').onclick = () => XP && XP.win.mini(false);
  $('mPin').onclick = () => { setting('miniTop', !setting('miniTop')); syncPin(); };
  trackPointer($('grip'), 'resize');

  // Miniatura: se arrastra desde cualquier parte libre; doble clic o clic derecho para volver
  const mini = $('mini');
  const libre = e => !e.target.closest('button,input,select,a');
  mini.addEventListener('pointerdown', e => { if (e.button === 0 && libre(e)) startTrack(mini, e, 'move'); });
  mini.addEventListener('dblclick', e => { if (libre(e) && XP) XP.win.mini(false); });
  mini.addEventListener('contextmenu', e => { e.preventDefault(); if (XP) XP.win.menu(); });
  $('titlebar').addEventListener('contextmenu', e => { e.preventDefault(); if (XP) XP.win.menu(); });

  // Pantalla completa
  $('full').addEventListener('dblclick', () => XP && XP.win.full(false));
  $('screen').addEventListener('dblclick', () => XP && XP.win.full(true));

  // Escritorio retro
  $('start').onclick = () => showTab('p-opt');
  document.querySelectorAll('.dicon').forEach(d => d.addEventListener('dblclick', () => { if (d.dataset.act === 'list') showTab('p-list'); else { showTab('p-spotify'); Spot.launch(false); } }));
  const reloj = () => { $('clock').textContent = new Date().toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' }); };
  reloj(); setInterval(reloj, 10000);
}
function startTrack(el, e, tipo) {
  try { el.setPointerCapture(e.pointerId); } catch (er) {}
  if (XP) XP.win.track(tipo);
  const fin = () => { if (XP) XP.win.track(null); el.removeEventListener('pointerup', fin); el.removeEventListener('pointercancel', fin); el.removeEventListener('lostpointercapture', fin); };
  el.addEventListener('pointerup', fin); el.addEventListener('pointercancel', fin); el.addEventListener('lostpointercapture', fin);
}
function trackPointer(el, tipo) { el.addEventListener('pointerdown', e => { if (e.button === 0) { e.preventDefault(); startTrack(el, e, tipo); } }); }

/* ---------------- Teclado ---------------- */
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
      case 'ArrowUp': setVol(setting('vol') + 5); break;
      case 'ArrowDown': setVol(setting('vol') - 5); break;
      case 'n': case 'N': Player.next(); break;
      case 'p': case 'P': Player.prev(); break;
      case 'm': case 'M': setMute(!setting('muted')); break;
      case 'F11': if (XP) XP.win.full(!full); break;
      default: return;
    }
    e.preventDefault();
  });
}

/* ---------------- Arrastrar archivos a la ventana ---------------- */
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
    const files = [...e.dataTransfer.files], paths = files.map(f => XP.files.pathOf(f)).filter(Boolean);
    const imgs = paths.filter(p => /\.(png|jpe?g|gif|bmp|webp)$/i.test(p));
    if (imgs.length && imgs.length === paths.length) {
      const url = await XP.files.url(imgs[0]);
      if (url) { setting('image', { path: imgs[0], url }); Player.updateArt(); toast('Imagen de la pantalla cambiada'); }
      return;
    }
    const audio = await XP.files.expand(paths);
    if (!audio.length) return toast('Ahí no encontré archivos de música', true);
    Player.add(audio, !Player.count);
  });
}

/* ---------------- Arranque ---------------- */
(async function init() {
  let saved = {};
  if (XP) { try { saved = await XP.store.all(); } catch (e) {} }
  App.settings = Object.assign({}, saved.settings || {});
  applyTheme(setting('theme'));
  applyDesk();
  showTab(setting('tab'));
  Engine.init();
  setVol(setting('vol')); setMute(setting('muted'));
  buildEq(); buildOptions(); syncToggles(); syncPin();
  wireControls(); wireKeys(); wireDrop();
  Player.restore(saved.playlist, saved.resume);
  document.querySelectorAll('.rng').forEach(paintRange);
  root.dataset.src = 'local';
  await Spot.init();
  Vis.start();
  setInterval(() => { Player.tick(); Spot.tick(); }, 250);
  Player.updateNow();
  if (XP) {
    XP.onMode(m => {
      root.dataset.mode = m;
      const max = m === 'max';
      $('bMax').querySelector('use').setAttribute('href', max ? '#i-restore' : '#i-square');
      $('bMax').title = max ? 'Restaurar' : 'Maximizar';
      if (m === 'mini') syncPin();
      Player.updateNow();
    });
    XP.onCmd(c => ({ toggle: Player.toggle, next: Player.next, prev: Player.prev })[c]?.());
    XP.onFiles(f => Player.add(f, true));
    XP.onMiniTop(v => { setting('miniTop', v); syncPin(); });
    const r = await XP.ready();
    $('about').textContent = `Reproductor XP ${r.version} · Tus ajustes y tu lista se guardan solos.`;
    if (r.files && r.files.length) Player.add(r.files, true);
  }
})();
