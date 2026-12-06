'use strict';
/* =============================================================================
   Los temas. Cada uno es una plantilla con su propia forma, tamaño y acomodo.
   Su aspecto está en css/skins.css (bloque [data-theme=ID]).
============================================================================= */
const ic = n => `<svg><use href="#i-${n}"/></svg>`;
const B = (act, icon, cls = '', title = '', extra = '') => `<button class="${cls}" data-act="${act}"${title ? ` title="${title}" aria-label="${title}"` : ''}${extra}>${icon ? ic(icon) : ''}</button>`;
const T = (act, text, cls = '', title = '') => `<button class="${cls}" data-act="${act}"${title ? ` title="${title}"` : ''}>${text}</button>`;
const SCR = (cls = '', vis = '') => `<div class="scr ${cls}"><div class="blur"></div><img data-art alt=""><canvas data-vis ${vis}></canvas></div>`;
const CAPS = (cls = 'caps') => `<div class="${cls}">${B('mini', 'mini', 'cap', 'Miniatura')}${B('min', 'minus', 'cap', 'Minimizar')}${B('close', 'x', 'cap x', 'Cerrar')}</div>`;

/* Miniatura común (los temas que no traen la suya usan esta, con sus colores) */
const MINI_GENERIC = `
<div class="mg" data-grab>
  <div class="mg-top"><span class="mg-t" data-marquee><span></span></span>${B('normal', 'restore', 'cap', 'Volver a la ventana completa')}${B('close', 'x', 'cap x', 'Cerrar')}</div>
  ${SCR('mg-scr')}
  <input type="range" class="rng" data-ctl="seek" min="0" max="1000" value="0" aria-label="Progreso">
  <div class="mg-ctl">${B('prev', 'prev', '', 'Anterior')}${B('play', 'play', 'big', 'Reproducir')}${B('next', 'next', '', 'Siguiente')}</div>
</div>`;

const SKINS = {};

/* ───────────────────────────── Simple: limpio y funcional, al estilo VLC ─────────────────────────────
   Tema flexible: al estirarlo con la agarradera la pantalla crece y los controles se reacomodan (no se deforma) */
SKINS.simple = {
  name: 'Simple (tipo VLC)', drawer: 'right', flexible: true, w: 640, h: 440, card: 'linear-gradient(#3a3a3a 0 14%,#111 14% 78%,#2d2d2d 78%)',
  html: `
<div class="vlc">
  <header class="vlc-tb" data-grab><span class="vlc-cono"></span><b data-marquee="title"><span></span></b><div class="vlc-caps">${B('mini', 'mini', '', 'Miniatura')}${B('min', 'minus', '', 'Minimizar')}${B('close', 'x', 'x', 'Cerrar')}</div></header>
  <nav class="vlc-menu">${T('open', 'Medio')}${T('folder', 'Carpeta')}${T('go:list', 'Lista')}${T('go:eq', 'Audio')}${T('go:opt', 'Opciones')}<span class="grow" data-grab></span></nav>
  ${SCR('vlc-scr')}
  <div class="vlc-seek"><span data-show="time">0:00</span><input type="range" class="rng" data-ctl="seek" min="0" max="1000" value="0" aria-label="Progreso"><span data-show="dur">0:00</span></div>
  <div class="vlc-ctl">
    ${B('play', 'play', 'vlc-play', 'Reproducir')}<i class="vlc-sep"></i>
    ${B('prev', 'prev', '', 'Anterior')}${B('stop', 'stop', '', 'Detener')}${B('next', 'next', '', 'Siguiente')}${B('eject', 'eject', '', 'Expulsar canción')}<i class="vlc-sep"></i>
    ${B('full', 'full', '', 'Pantalla completa')}${B('go:eq', 'eq', '', 'Ecualizador')}${B('go:list', 'list', '', 'Lista de reproducción')}${B('shuffle', 'shuf', '', 'Aleatorio')}${B('repeat', 'rep', '', 'Repetir')}
    <span class="grow"></span>${B('mute', 'vol', '', 'Silencio')}<input type="range" class="rng vlc-vol" data-ctl="vol" min="0" max="100" aria-label="Volumen"><span class="vlc-pv" data-show="vol"></span>
  </div>
  <footer class="vlc-st" data-grab><span data-show="artist"></span><span class="grow"></span><span data-show="status"></span></footer>
</div>`,
  mini: `
<div class="vlcm" data-grab>
  <div class="vlcm-t"><span class="vlc-cono"></span><b data-marquee="title"><span></span></b>${B('normal', 'restore', '', 'Volver')}${B('close', 'x', 'x', 'Cerrar')}</div>
  <input type="range" class="rng" data-ctl="seek" min="0" max="1000" value="0" aria-label="Progreso">
  <div class="vlcm-c">${B('prev', 'prev', '', 'Anterior')}${B('play', 'play', 'vlc-play', 'Reproducir')}${B('stop', 'stop', '', 'Detener')}${B('next', 'next', '', 'Siguiente')}<span class="grow"></span><input type="range" class="rng vlc-vol" data-ctl="vol" min="0" max="100" aria-label="Volumen"></div>
</div>`
};

/* ───────────────────────────── DJ Xtreme: dos platos, mezcla automática y Modo Mosca (js/dj.js) ───────────────────────────── */
const DJ_DECK = i => `
<div class="dj-deck" data-d="${i}">
  <div class="dj-head"><span class="dj-L">${'AB'[i]}</span><div class="dj-ti"><b data-djt="tit:${i}"></b><small data-djt="art:${i}"></small></div><em data-djt="est:${i}"></em></div>
  <canvas class="dj-ovw" data-d="${i}" title="Toca para ir a esa parte (cae en el tiempo más cercano)"></canvas>
  <div class="dj-nums">
    <div><small>BPM</small><b data-djt="bpm:${i}">—</b><i data-djt="pit:${i}"></i></div>
    <div><small>TONO</small><b data-djt="key:${i}">—</b></div>
    <div><small>TIEMPO</small><b data-djt="t:${i}">0:00</b><i data-djt="r:${i}"></i></div>
    <div class="dj-fase" data-d="${i}" title="Tiempo del compás"><i></i><i></i><i></i><i></i></div>
  </div>
  <div class="dj-stems" title="Stems: apaga o prende cada parte de la canción">
    <button data-dj="stem:${i}:V">VOZ</button><button data-dj="stem:${i}:D">BATERÍA</button><button data-dj="stem:${i}:B">BAJO</button><button data-dj="stem:${i}:O">OTROS</button>
  </div>
  <div class="dj-ctl">
    <button data-dj="cue:${i}" title="Al primer tiempo fuerte">CUE</button>
    <button class="dj-play" data-dj="play:${i}" title="Tocar / pausar este plato">${ic('play')}</button>
    <button data-dj="sync:${i}" title="Cuadrar tempo y fase con el otro plato">SYNC</button>
    <button data-dj="cargar:${i}" title="Cargar aquí la canción elegida en la lista">CARGAR</button>
  </div>
  <label class="dj-pitch"><small>PITCH</small><input type="range" class="rng" min="-80" max="80" value="0" data-djr="pitch:${i}" data-def="0" aria-label="Velocidad del plato ${'AB'[i]}"></label>
  <div class="dj-jog"><canvas class="dj-plat" data-d="${i}" title="Plato: gíralo en el centro para scratch; en la orilla empujas el tempo"></canvas><div class="dj-jtx"><small>PLATO ${'AB'[i]}</small><button data-dj="slip:${i}" title="SLIP: al soltar el plato, la canción regresa donde iría (rollback al tiempo)">SLIP</button><i>Centro: scratch<br>Orilla: empujar</i><b data-djt="jog:${i}"></b></div></div>
  <div class="dj-dvis">${SCR('dj-scr', 'data-over="no"')}</div>
</div>`;
const DJ_CANAL = i => `
<div class="dj-canal" data-d="${i}">
  <b>${'AB'[i]}</b>
  <label><small>AGUDOS</small><input type="range" class="rng" min="-100" max="100" value="0" data-djr="a:${i}" data-def="0"></label>
  <label><small>MEDIOS</small><input type="range" class="rng" min="-100" max="100" value="0" data-djr="m:${i}" data-def="0"></label>
  <label><small>GRAVES</small><input type="range" class="rng" min="-100" max="100" value="0" data-djr="b:${i}" data-def="0"></label>
  <label><small>FILTRO</small><input type="range" class="rng" min="-100" max="100" value="0" data-djr="filt:${i}" data-def="0"></label>
  <div class="dj-vu" data-d="${i}"><b></b></div>
  <label class="dj-fad"><small>VOL</small><input type="range" class="rng" min="0" max="100" value="100" data-djr="vol:${i}" data-def="100"></label>
</div>`;
SKINS.dj = {
  name: 'DJ Xtreme', drawer: 'right', start: 'now', flexible: true, w: 1080, h: 850, minW: 980, minH: 760,
  card: 'linear-gradient(160deg,#0b0d18 0 30%,#2a6cff 30% 36%,#ff9628 36% 42%,#0b0d18 42% 70%,#4affb4 70% 74%,#0b0d18 74%)',
  html: `
<div class="dj">
  <header class="dj-top" data-grab>
    <div class="dj-logo"><b>XTREME</b><i>DJ</i></div>
    <span class="dj-mbpm" data-djt="master">— BPM</span>
    <span class="dj-lay" title="Dónde va el visualizador">${[1, 2, 3, 4].map(n => `<button data-dj="lay:${n}" title="${['Normal: abajo, junto a la mosca', 'En los huecos de los platos', 'De fondo, detrás de platos y mezclador', 'Pantalla grande: sólo las pistas, controles y efectos'][n - 1]}">${n}</button>`).join('')}</span>
    <select class="dj-escena" title="Escena 3D del visualizador"></select>
    <button class="dj-tg" data-dj="auto" title="El DJ automático elige, cuadra y mezcla solo">AUTO</button>
    <button class="dj-tg mosca" data-dj="mosca" title="Un cerebro de mosca de 2,658 neuronas decide cuándo y cómo mezclar">🪰 <span class="dj-xl">MODO </span>MOSCA</button>
    <span class="grow" data-grab></span>
    <label class="dj-amp" title="Amplificar la mezcla (hasta 300 %, con limitador para que no se sature)"><small>AMPLI</small><input type="range" class="rng" min="50" max="300" step="5" value="100" data-djr="amp" data-def="100" aria-label="Amplificar"><b data-djt="amp">100%</b><em data-djt="nivel" title="Lo que la mosca está ajustando para que el volumen no brinque"></em><i data-djt="lim" title="El limitador está trabajando">LIM</i></label>
    <button class="dj-tg" data-dj="preescucha" title="La mosca escucha la siguiente canción en silencio, ya cuadrada, antes de meterla">🎧 PRE<span class="dj-xl">-ESCUCHA</span></button>
    <button class="dj-tg" data-dj="nivelar" title="Volumen parejo: iguala las canciones, la que entra se ajusta a la que suena y no hay saltos">NIVELAR</button>
    ${B('min', 'minus', 'dj-cap', 'Minimizar')}${B('mini', 'mini', 'dj-cap', 'Miniatura')}${B('close', 'x', 'dj-cap x', 'Cerrar')}
  </header>
  <div class="dj-ondas"><canvas class="dj-zoom" data-d="0"></canvas><canvas class="dj-zoom" data-d="1"></canvas></div>
  <div class="dj-mini">
    ${[0, 1].map(i => `<div class="dj-mdeck" data-d="${i}"><span class="dj-L">${'AB'[i]}</span><button class="dj-play" data-dj="play:${i}">${ic('play')}</button><button data-dj="cue:${i}">CUE</button><button data-dj="sync:${i}">SYNC</button><b data-djt="mt:${i}"></b><i data-djt="mb:${i}"></i></div>`).join('<div class="dj-mxf"><span>A</span><input type="range" class="rng" min="-100" max="100" value="0" data-djr="xf" data-def="0" aria-label="Crossfader"><span>B</span><button class="dj-ya" data-dj="ya">MEZCLAR YA</button></div>')}
  </div>
  <div class="dj-grande">${SCR('dj-scr', 'data-over="no"')}<canvas class="dj-gmosca" aria-hidden="true"></canvas><div class="dj-gtx"><b data-djt="infoG"></b><span data-djt="moscaG"></span></div></div>
  <div class="dj-mesa"><div class="dj-fondo">${SCR('dj-scr', 'data-over="no"')}</div>
    ${DJ_DECK(0)}
    <div class="dj-mix">
      <div class="dj-canales">${DJ_CANAL(0)}${DJ_CANAL(1)}</div>
      <div class="dj-info" data-djt="info"></div>
      <div class="dj-xf"><span>A</span><input type="range" class="rng" min="-100" max="100" value="0" data-djr="xf" data-def="0" aria-label="Crossfader"><span>B</span></div>
      <button class="dj-ya" data-dj="ya" title="Mezclar ya a la siguiente canción">MEZCLAR YA</button>
    </div>
    ${DJ_DECK(1)}
  </div>
  <div class="dj-fx">
    <div class="dj-fxpanel"></div>
    <div class="dj-fxf">
      <small>EFECTOS EN</small>
      <span class="dj-seg"><button data-dj="dest:auto" title="El plato que está al aire">AL AIRE</button><button data-dj="dest:0">A</button><button data-dj="dest:1">B</button></span>
      <span class="dj-seg fx">${Object.entries({ eco: 'ECO', reverb: 'REVERB', flanger: 'FLANGER', phaser: 'PHASER', lofi: 'LO-FI', gate: 'GATE' }).map(([k, v]) => `<button data-dj="fx:${k}">${v}</button>`).join('')}</span>
      <span class="dj-seg loop" title="Loop al compás: repite ½, 1, 2, 4 u 8 tiempos (otra vez el mismo para soltarlo)">${[['0.5', '½'], ['1', '1'], ['2', '2'], ['4', '4'], ['8', '8']].map(([k, v]) => `<button data-dj="loop:${k}">${v}</button>`).join('')}<button data-dj="loop:0">SALIR</button></span>
      <span class="dj-seg golpe">${Object.entries({ roll: 'ROLL', freno: 'FRENO', backspin: 'BACKSPIN' }).map(([k, v]) => `<button data-dj="golpe:${k}" title="Al siguiente tiempo; regresa en el compás">${v}</button>`).join('')}</span>
      <button class="dj-mas" data-dj="fxpanel" title="Ajustes de cada efecto">⚙</button>
    </div>
    <div class="dj-fxf">
      <small>SONIDOS</small>
      <span class="dj-seg sfx">${Object.entries({ bocina: 'BOCINA', sirena: 'SIRENA', laser: 'LÁSER', impacto: 'IMPACTO', riser: 'RISER', rebobinar: 'REBOBINAR' }).map(([k, v]) => `<button data-dj="sfx:${k}">${v}</button>`).join('')}</span>
      <small class="sep">MEZCLAR</small>
      <span class="dj-seg punto">${Object.entries({ inicio: 'AL INICIO', mitad: 'A LA MITAD', final: 'CASI AL FINAL', fin: 'AL TERMINAR', mosca: '🪰 ESPONTÁNEA' }).map(([k, v]) => `<button data-dj="punto:${k}">${v}</button>`).join('')}</span>
    </div>
  </div>
  <div class="dj-bajo">
    <div class="dj-visu">${SCR('dj-scr', 'data-over="no"')}</div>
    <div class="dj-mosca"><canvas></canvas><div class="dj-mtx"><b data-djt="mosca1"></b><span data-djt="mosca2"></span><span data-djt="mosca3"></span><em data-djt="mosca4"></em></div><span class="dj-seg ganas" title="Qué tanto se avienta la mosca con los efectos"><button data-dj="ganas:0">TRANQUILA</button><button data-dj="ganas:1">NORMAL</button><button data-dj="ganas:2">FIESTERA</button></span></div>
  </div>
  <footer class="dj-pie">
    ${T('go:list', 'BIBLIOTECA', 'dj-tab', 'Tu música')}${T('refrescar', '⟳ ACTUALIZAR', 'dj-tab', 'Buscar canciones nuevas en tus carpetas')}${T('go:eq', 'ECUALIZADOR', 'dj-tab', 'Ecualizador general')}${T('go:opt', 'OPCIONES', 'dj-tab', 'Opciones')}
    <span class="grow"></span>
    ${B('open', 'eject', 'dj-sb', 'Abrir archivos')}${B('play', 'play', 'dj-sb big', 'Tocar / pausar')}${B('next', 'next', 'dj-sb', 'Mezclar a la siguiente')}
    <input type="range" class="rng dj-vol" data-ctl="vol" min="0" max="100" aria-label="Volumen" title="Volumen">
  </footer>
</div>`,
  init(el) { DJ.activar(el); }
};

/* ───────────────────────────── Winamp clásico: tres ventanas apiladas ───────────────────────────── */
SKINS.winamp = {
  name: 'Winamp', drawer: 'bottom', card: 'linear-gradient(#3a3a4d 0 18%,#000 18% 60%,#3a3a4d 60%)',
  html: `
<div class="wa">
  <section class="wa-win wa-main">
    <header class="wa-tb" data-grab>${T('menu', '≡', 'wa-menu', 'Menú')}<i></i><b>REPRODUCTOR XP</b><i></i>${B('min', '', 'wa-c min', 'Minimizar')}${B('mini', '', 'wa-c shade', 'Miniatura')}${B('close', '', 'wa-c x', 'Cerrar')}</header>
    <div class="wa-body">
      <div class="wa-lcd">
        <div class="wa-state"><span data-led="play">▶</span><span data-led="pause">❚❚</span><span data-led="stop">■</span></div>
        <div class="wa-time" data-show="time2">00:00</div>
        <canvas class="wa-spec" data-vis data-vis-type="barras" data-vis-n="19"></canvas>
      </div>
      <div class="wa-right">
        <div class="wa-title" data-marquee><span></span></div>
        <div class="wa-info"><span class="wa-box" data-show="kbps">—</span><small>KBPS</small><span class="wa-box" data-show="khz">—</span><small>KHZ</small><span class="wa-ms" data-show="stereo">STEREO</span><span class="badge-sp">${ic('spotify')}SPOTIFY</span></div>
        <div class="wa-sliders">
          <input type="range" class="rng wa-vol" data-ctl="vol" min="0" max="100" aria-label="Volumen" title="Volumen">
          ${T('go:eq', 'EQ', 'wa-tg', 'Ecualizador')}${T('go:list', 'PL', 'wa-tg', 'Lista')}
        </div>
      </div>
    </div>
    <input type="range" class="rng wa-seek" data-ctl="seek" min="0" max="1000" value="0" aria-label="Progreso">
    <div class="wa-ctl">
      ${B('prev', 'prev', 'wa-b', 'Anterior')}${B('play', 'play', 'wa-b', 'Reproducir', ' data-swap="no"')}${B('pause', 'pause', 'wa-b', 'Pausa')}${B('stop', 'stop', 'wa-b', 'Detener')}${B('next', 'next', 'wa-b', 'Siguiente')}${B('eject', 'eject', 'wa-b', 'Expulsar canción')}${B('open', 'folder', 'wa-b ej', 'Abrir archivos')}
      ${T('shuffle', 'SHUFFLE', 'wa-t', 'Aleatorio')}${T('repeat', '↻', 'wa-t rp', 'Repetir')}
      ${T('go:opt', '⚙', 'wa-logo', 'Opciones')}
    </div>
  </section>
  <section class="wa-win wa-eq" data-toggle="eq">
    <header class="wa-tb" data-grab><i></i><b>ECUALIZADOR</b><i></i>${T('go:eq', '', 'wa-c x', 'Cerrar')}</header>
    <div class="wa-eqbar"><button class="wa-t" data-led="eq" data-act="eqtoggle">ON</button>${T('eqpreset', 'PRESETS', 'wa-t', 'Cambiar preajuste')}<span class="wa-pn" data-show="eqname"></span></div>
    <div data-slot="eq"></div>
  </section>
  <section class="wa-win wa-pl" data-toggle="list">
    <header class="wa-tb" data-grab><i></i><b>LISTA DE REPRODUCCIÓN</b><i></i>${T('go:list', '', 'wa-c x', 'Cerrar')}</header>
    <div data-slot="list"></div>
    <div class="wa-plfoot"><span data-show="time">0:00</span>/<span data-show="dur">0:00</span><span class="wa-mini-ctl">${B('prev', 'prev')}${B('play', 'play')}${B('stop', 'stop')}${B('next', 'next')}</span></div>
  </section>
</div>`,
  mini: `
<div class="wa-shade" data-grab>
  ${T('menu', '≡', 'wa-menu', 'Menú')}
  <div class="wa-sm-ctl">${B('prev', 'prev')}${B('play', 'play')}${B('stop', 'stop')}${B('next', 'next')}</div>
  <div class="wa-sm-t" data-marquee><span></span></div>
  <span class="wa-sm-time" data-show="time2"></span>
  <canvas data-vis data-vis-type="barras" data-vis-n="10" class="wa-sm-vis"></canvas>
  ${B('normal', '', 'wa-c shade', 'Volver')}${B('close', '', 'wa-c x', 'Cerrar')}
</div>`
};

/* ───────────────────────────── Windows XP: barra lateral como el Media Player de la época ───────────────────────────── */
SKINS.xp = {
  name: 'Windows XP', drawer: 'right', card: 'linear-gradient(#0a5ce0 0 22%,#ece9d8 22%)',
  html: `
<div class="xpw">
  <header class="xp-tb" data-grab><span class="xp-ico">${ic('note')}</span><b>Reproductor Xtreme</b>${CAPS('xp-caps')}</header>
  <div class="xp-main">
    <nav class="xp-nav">
      ${T('go:now', ic('play') + '<span>Reproduciendo</span>')}
      ${T('go:list', ic('list') + '<span>Biblioteca</span>')}
      ${T('go:eq', ic('eq') + '<span>Ecualizador</span>')}
      ${T('go:opt', ic('gear') + '<span>Opciones</span>')}
      <div class="xp-navart"><div class="scr cover"><img data-art alt=""></div><span data-show="album"></span></div>
    </nav>
    <div class="xp-content" data-slot="pages">
      <div class="xp-now" data-page="now">
        ${SCR()}
        <div class="xp-info"><b data-marquee="title"><span></span></b><span data-show="artist"></span><span class="badge-sp">${ic('spotify')}Spotify</span></div>
      </div>
    </div>
  </div>
  <div class="xp-bar">
    <div class="xp-seek"><span data-show="time"></span><input type="range" class="rng" data-ctl="seek" min="0" max="1000" value="0" aria-label="Progreso"><span data-show="dur"></span></div>
    <div class="xp-ctl">
      ${B('play', 'play', 'xp-play', 'Reproducir')}
      ${B('stop', 'stop', 'xp-b', 'Detener')}${B('eject', 'eject', 'xp-b', 'Expulsar canción')}${B('prev', 'prev', 'xp-b', 'Anterior')}${B('next', 'next', 'xp-b', 'Siguiente')}
      <span class="xp-sep"></span>${B('shuffle', 'shuf', 'xp-t', 'Aleatorio')}${B('repeat', 'rep', 'xp-t', 'Repetir')}
      <span class="xp-status" data-show="status"></span>
      ${B('mute', 'vol', 'xp-t', 'Silencio')}<input type="range" class="rng xp-vol" data-ctl="vol" min="0" max="100" aria-label="Volumen">
      ${B('full', 'full', 'xp-t', 'Visualizador a pantalla completa')}
    </div>
  </div>
</div>`,
  mini: `
<div class="xpm" data-grab><div class="scr cover xpm-art"><img data-art alt=""></div><div class="xpm-t"><b data-marquee><span></span></b><span data-show="time"></span></div>${B('prev', 'prev', 'xp-b', 'Anterior')}${B('play', 'play', 'xp-play xpm-play', 'Reproducir')}${B('next', 'next', 'xp-b', 'Siguiente')}${B('normal', 'restore', 'xpm-r', 'Volver')}</div>`
};

/* ───────────────────────────── Windows Vista: cristal negro con orbe central ───────────────────────────── */
SKINS.vista = {
  name: 'Windows Vista', drawer: 'right', card: 'linear-gradient(#1b2633 0 20%,#000 20% 78%,#1b2633 78%)',
  html: `
<div class="vs">
  <header class="vs-top" data-grab>
    <nav class="vs-nav">${T('go:now', 'Reproduciendo')}${T('go:list', 'Biblioteca')}${T('go:eq', 'Ecualizador')}${T('go:opt', 'Opciones')}</nav>
    <div class="vs-caps">${B('mini', 'mini', 'cap', 'Miniatura')}${B('min', 'minus', 'cap', 'Minimizar')}${B('close', 'x', 'cap x', 'Cerrar')}</div>
  </header>
  <div class="vs-content" data-slot="pages">
    <div class="vs-now" data-page="now">
      ${SCR('cover')}
      <div class="vs-glow"></div>
      <div class="vs-meta"><b data-marquee="title"><span></span></b><span data-show="artist"></span><small data-show="album"></small></div>
    </div>
  </div>
  <footer class="vs-bar">
    <input type="range" class="rng vs-seek" data-ctl="seek" min="0" max="1000" value="0" aria-label="Progreso">
    <div class="vs-left"><div class="scr cover vs-thumb"><img data-art alt=""></div><div class="vs-tt"><b data-show="title"></b><span data-show="status"></span></div></div>
    <div class="vs-center">
      ${B('shuffle', 'shuf', 'vs-s', 'Aleatorio')}${B('repeat', 'rep', 'vs-s', 'Repetir')}${B('stop', 'stop', 'vs-s', 'Detener')}${B('eject', 'eject', 'vs-s', 'Expulsar canción')}
      <div class="vs-trio">${B('prev', 'prev', 'vs-pn l', 'Anterior')}${B('play', 'play', 'vs-orb', 'Reproducir')}${B('next', 'next', 'vs-pn r', 'Siguiente')}</div>
      ${B('mute', 'vol', 'vs-s', 'Silencio')}<input type="range" class="rng vs-vol" data-ctl="vol" min="0" max="100" aria-label="Volumen">
    </div>
    <div class="vs-right"><span data-show="time"></span>${B('full', 'full', 'vs-s', 'Pantalla completa')}</div>
  </footer>
</div>`
};

/* ───────────────────────────── Windows 7: gadget redondo de escritorio ───────────────────────────── */
SKINS.win7 = {
  name: 'Windows 7', drawer: 'right', card: 'radial-gradient(circle,#0b2d55 0 30%,#7ec4f0 31% 55%,#c9e6fa 56% 62%,#1d6fb8 63%)',
  html: `
<div class="w7">
  <div class="w7-ring" data-grab>
    <canvas class="w7-vis" data-vis data-vis-type="circulo" data-vis-r=".33" data-vis-l=".15" data-vis-n="90"></canvas>
    <div class="w7-disc scr cover"><div class="blur"></div><img data-art alt=""><div class="w7-note">${ic('note')}</div></div>
    <div class="w7-title" data-marquee><span></span></div>
    <div class="w7-letra" data-letra><b data-show="letra"></b><i data-show="letra2"></i></div>
    <div class="w7-time"><span data-show="time"></span> / <span data-show="dur"></span></div>
    <input type="range" class="rng w7-seek" data-ctl="seek" min="0" max="1000" value="0" aria-label="Progreso">
    ${B('play', 'play', 'w7-b w7-play', 'Reproducir')}
    ${B('prev', 'prev', 'w7-b w7-prev', 'Anterior')}${B('next', 'next', 'w7-b w7-next', 'Siguiente')}
    ${B('stop', 'stop', 'w7-b w7-stop', 'Detener')}${B('eject', 'eject', 'w7-s w7-eject', 'Expulsar canción')}
    ${B('shuffle', 'shuf', 'w7-s w7-shuf', 'Aleatorio')}${B('repeat', 'rep', 'w7-s w7-rep', 'Repetir')}
    ${B('vol-', 'minus', 'w7-s w7-vm', 'Bajar volumen')}${B('vol+', 'add', 'w7-s w7-vp', 'Subir volumen')}
    <span class="w7-volv vol-wheel" data-show="vol"></span>
    ${B('go:list', 'list', 'w7-s w7-l', 'Lista')}${B('go:eq', 'eq', 'w7-s w7-e', 'Ecualizador')}
  </div>
  <div class="w7-tools">${B('close', 'x', '', 'Cerrar')}${B('min', 'minus', '', 'Minimizar')}${B('mini', 'mini', '', 'Miniatura')}${B('go:opt', 'gear', '', 'Opciones')}<i data-grab class="w7-grip"></i></div>
</div>`,
  mini: `
<div class="w7m" data-grab>
  <canvas data-vis data-vis-type="circulo" data-vis-r=".34" data-vis-l=".14" data-vis-n="60"></canvas>
  <div class="w7-disc scr cover"><div class="blur"></div><img data-art alt=""><div class="w7-note">${ic('note')}</div></div>
  ${B('play', 'play', 'w7-b w7m-play', 'Reproducir')}${B('prev', 'prev', 'w7-s w7m-prev', 'Anterior')}${B('next', 'next', 'w7-s w7m-next', 'Siguiente')}
  ${B('normal', 'restore', 'w7-s w7m-back', 'Volver')}
</div>`
};

/* ───────────────────────────── Windows 8: pantalla de mosaicos ───────────────────────────── */
SKINS.win8 = {
  name: 'Windows 8', drawer: 'right', card: 'linear-gradient(90deg,#1d1d5e 0 10%,#2d89ef 10% 40%,#1d1d5e 40% 44%,#00a300 44% 70%,#1d1d5e 70% 74%,#ff0097 74%)',
  html: `
<div class="w8">
  <header class="w8-head" data-grab>
    ${B('go:now', 'back', 'w8-back', 'Volver a los mosaicos')}
    <h1>Música</h1><span class="w8-clock" data-show="clock"></span>
    <div class="w8-caps">${B('mini', 'mini', '', 'Miniatura')}${B('min', 'minus', '', 'Minimizar')}${B('close', 'x', 'x', 'Cerrar')}</div>
  </header>
  <div class="w8-area" data-slot="pages">
    <div class="w8-grid" data-page="now">
      <div class="tile t-art">${SCR('cover')}<div class="t-lbl"><b data-marquee="title"><span></span></b><span data-show="artist"></span></div></div>
      <div class="tile t-now"><small>Reproduciendo</small><b data-show="status"></b><div class="t-bar" data-bar="seek" data-act="seekclick"><i></i></div><span><span data-show="time"></span> / <span data-show="dur"></span></span></div>
      ${B('play', 'play', 'tile t-play', 'Reproducir')}
      ${B('prev', 'prev', 'tile t-prev', 'Anterior')}${B('next', 'next', 'tile t-next', 'Siguiente')}${B('stop', 'stop', 'tile t-stop', 'Detener')}${B('eject', 'eject', 'tile t-eject', 'Expulsar canción')}
      <div class="tile t-vol vol-wheel">${B('vol-', 'minus', '', 'Bajar')}<b data-show="vol"></b>${B('vol+', 'add', '', 'Subir')}<small>Volumen</small></div>
      <button class="tile t-list" data-act="go:list">${ic('list')}<b>Lista</b><small data-show="track"></small></button>
      <button class="tile t-eq" data-act="go:eq"><canvas data-vis data-vis-type="barras" data-vis-n="8" data-vis-colors="#ffffff|#ffffff|#ffffff" data-vis-mono></canvas><b>Ecualizador</b></button>
      <button class="tile t-sp" data-act="go:sp">${ic('spotify')}<b>Spotify</b></button>
      <button class="tile t-opt" data-act="go:opt">${ic('gear')}<b>Opciones</b></button><button class="tile t-vid" data-act="go:video">${ic('video')}<b>Videos</b></button>
      ${B('shuffle', 'shuf', 'tile t-shuf', 'Aleatorio')}${B('repeat', 'rep', 'tile t-rep', 'Repetir')}
      <button class="tile t-open" data-act="open">${ic('add')}<b>Agregar</b></button>
      <button class="tile t-full" data-act="full">${ic('full')}<b>Visualizador</b></button>
    </div>
  </div>
</div>`
};

/* ───────────────────────────── Windows 98: el reproductor de CD clásico ───────────────────────────── */
SKINS.win98 = {
  name: 'Windows 98', drawer: 'bottom', card: 'linear-gradient(#000080 0 18%,#c0c0c0 18%)',
  html: `
<div class="w98">
  <header class="w98-tb" data-grab><span class="w98-ico">${ic('note')}</span><b>Reproductor de CD</b>
    <div class="w98-caps">${B('mini', 'mini', '', 'Miniatura')}${B('min', 'minus', '', 'Minimizar')}${B('close', 'x', '', 'Cerrar')}</div></header>
  <nav class="w98-menu">${T('open', '<u>A</u>rchivo')}${T('go:list', '<u>L</u>ista')}${T('go:eq', '<u>E</u>cualizador')}${T('go:opt', '<u>O</u>pciones')}</nav>
  <div class="w98-body">
    <div class="w98-art scr cover"><img data-art alt=""><canvas data-vis data-vis-type="barras" data-vis-n="12"></canvas></div>
    <div class="w98-right">
      <div class="w98-top">
        <div class="w98-lcd"><span class="w98-trk">[<span data-show="track"></span>]</span><span class="w98-time" data-show="time2"></span></div>
        <div class="w98-btns">
          <div class="w98-row">${B('play', 'play', 'w98-b wide', 'Reproducir')}${B('pause', 'pause', 'w98-b', 'Pausa')}${B('stop', 'stop', 'w98-b', 'Detener')}${B('eject', 'eject', 'w98-b', 'Expulsar canción')}</div>
          <div class="w98-row">${B('prev', 'prev', 'w98-b', 'Anterior')}${B('seek-', 'back', 'w98-b', 'Retroceder')}${B('seek+', 'next', 'w98-b', 'Adelantar')}${B('next', 'next', 'w98-b', 'Siguiente')}${B('open', 'folder', 'w98-b', 'Abrir')}</div>
        </div>
      </div>
      <label class="w98-f">Artista: <span class="w98-combo"><span data-show="artist"></span><i>▼</i></span></label>
      <label class="w98-f">Pista: <span class="w98-combo"><span data-show="title"></span><i>▼</i></span></label>
      <div class="w98-sl"><span>Posición</span><input type="range" class="rng" data-ctl="seek" min="0" max="1000" value="0"><span>Vol.</span><input type="range" class="rng w98-vol" data-ctl="vol" min="0" max="100"></div>
      <div class="w98-chk"><label><button class="w98-cb" data-act="shuffle"></button>Orden aleatorio</label><label><button class="w98-cb" data-act="repeat"></button>Repetir</label></div>
    </div>
  </div>
  <footer class="w98-status"><span>Total: <span data-show="dur"></span></span><span>Pista: <span data-show="time"></span></span><span data-show="status"></span></footer>
</div>`,
  mini: `
<div class="w98 w98m" data-grab><header class="w98-tb"><span class="w98-ico">${ic('note')}</span><b>Reproductor de CD</b><div class="w98-caps">${B('normal', 'restore', '', 'Volver')}${B('close', 'x', '', 'Cerrar')}</div></header><div class="w98m-r"><div class="w98-lcd w98m-lcd"><span class="w98-time" data-show="time2"></span></div><div class="w98m-c"><div class="w98-combo"><span data-show="title"></span></div><div class="w98-row">${B('play', 'play', 'w98-b', 'Reproducir')}${B('pause', 'pause', 'w98-b', 'Pausa')}${B('stop', 'stop', 'w98-b', 'Detener')}${B('prev', 'prev', 'w98-b', 'Anterior')}${B('next', 'next', 'w98-b', 'Siguiente')}</div></div></div></div>`
};

/* ───────────────────────────── Windows 10: barra lateral + barra inferior de "reproduciendo" ───────────────────────────── */
SKINS.win10 = {
  name: 'Windows 10', drawer: 'right', card: 'linear-gradient(90deg,#2b2b2b 0 22%,#171717 22%)',
  html: `
<div class="w10">
  <aside class="w10-side">
    <div class="w10-app" data-grab>${ic('note')}<span>Reproductor</span></div>
    ${T('go:now', ic('play') + '<span>Reproduciendo</span>')}
    ${T('go:list', ic('list') + '<span>Mi música</span>')}
    ${T('go:eq', ic('eq') + '<span>Ecualizador</span>')}
    <span class="grow" data-grab></span>
    ${T('open', ic('add') + '<span>Agregar música</span>')}
    ${T('go:opt', ic('gear') + '<span>Configuración</span>')}
  </aside>
  <div class="w10-main">
    <header class="w10-tb" data-grab><span class="grow"></span><div class="w10-caps">${B('mini', 'mini', '', 'Miniatura')}${B('min', 'minus', '', 'Minimizar')}${B('close', 'x', 'x', 'Cerrar')}</div></header>
    <div class="w10-content" data-slot="pages">
      <div class="w10-now" data-page="now">
        <div class="w10-bg scr cover"><div class="blur"></div></div>
        <div class="w10-hero">
          <div class="w10-art scr cover"><img data-art alt=""><div class="w10-ph">${ic('note')}</div></div>
          <div class="w10-meta"><small>REPRODUCIENDO AHORA</small><b data-marquee="title"><span></span></b><span data-show="artist"></span><em data-show="album"></em><span class="badge-sp">${ic('spotify')} Spotify</span></div>
        </div>
        <canvas class="w10-vis" data-vis data-vis-type="espectro"></canvas>
      </div>
    </div>
  </div>
  <footer class="w10-bar">
    <div class="w10-np"><div class="scr cover w10-thumb"><img data-art alt=""></div><div><b data-show="title"></b><span data-show="artist"></span></div></div>
    <div class="w10-mid">
      <div class="w10-ctl">${B('shuffle', 'shuf', 'w10-s', 'Aleatorio')}${B('prev', 'prev', 'w10-s', 'Anterior')}${B('play', 'play', 'w10-play', 'Reproducir')}${B('next', 'next', 'w10-s', 'Siguiente')}${B('repeat', 'rep', 'w10-s', 'Repetir')}${B('eject', 'eject', 'w10-s', 'Expulsar canción')}</div>
      <div class="w10-seek"><span data-show="time"></span><input type="range" class="rng" data-ctl="seek" min="0" max="1000" value="0" aria-label="Progreso"><span data-show="dur"></span></div>
    </div>
    <div class="w10-r">${B('mute', 'vol', 'w10-s', 'Silencio')}<input type="range" class="rng" data-ctl="vol" min="0" max="100" aria-label="Volumen">${B('full', 'full', 'w10-s', 'Pantalla completa')}</div>
  </footer>
</div>`
};

/* ───────────────────────────── Windows 11: tarjeta compacta redondeada ───────────────────────────── */
SKINS.win11 = {
  name: 'Windows 11', drawer: 'bottom', card: 'linear-gradient(135deg,#c9dcf5,#9fc1ec)',
  html: `
<div class="w11">
  <div class="w11-art scr cover"><div class="blur"></div><img data-art alt=""><div class="w11-ph">${ic('note')}</div><canvas data-vis data-vis-type="barras" data-vis-n="24" data-vis-colors="rgba(255,255,255,.85)|rgba(255,255,255,.7)|#fff"></canvas></div>
  <div class="w11-side">
    <header class="w11-tb" data-grab>
      <span class="w11-app">${ic('note')} Reproductor</span>
      <nav class="w11-pills">${B('go:list', 'list', '', 'Lista')}${B('go:eq', 'eq', '', 'Ecualizador')}${B('go:opt', 'gear', '', 'Opciones')}</nav>
      <div class="w11-caps">${B('mini', 'mini', '', 'Miniatura')}${B('min', 'minus', '', 'Minimizar')}${B('close', 'x', 'x', 'Cerrar')}</div>
    </header>
    <div class="w11-meta" data-grab><b data-marquee="title"><span></span></b><span data-show="artist"></span><span class="badge-sp">${ic('spotify')} Spotify</span></div>
    <div class="w11-seek"><input type="range" class="rng" data-ctl="seek" min="0" max="1000" value="0" aria-label="Progreso"><div><span data-show="time"></span><span data-show="dur"></span></div></div>
    <div class="w11-ctl">${B('shuffle', 'shuf', 'w11-s', 'Aleatorio')}${B('prev', 'prev', 'w11-s', 'Anterior')}${B('play', 'play', 'w11-play', 'Reproducir')}${B('next', 'next', 'w11-s', 'Siguiente')}${B('repeat', 'rep', 'w11-s', 'Repetir')}${B('eject', 'eject', 'w11-s', 'Expulsar canción')}</div>
    <div class="w11-vol">${B('mute', 'vol', 'w11-s', 'Silencio')}<input type="range" class="rng" data-ctl="vol" min="0" max="100" aria-label="Volumen"><span data-show="vol"></span></div>
  </div>
</div>`,
  mini: `
<div class="w11m" data-grab>
  <div class="scr cover w11m-art"><img data-art alt=""><div class="w11-ph">${ic('note')}</div></div>
  <div class="w11m-t"><b data-marquee="title"><span></span></b><span data-show="artist"></span></div>
  ${B('prev', 'prev', 'w11-s', 'Anterior')}${B('play', 'play', 'w11-play', 'Reproducir')}${B('next', 'next', 'w11-s', 'Siguiente')}${B('normal', 'restore', 'w11-s', 'Volver')}
  <div class="w11m-bar" data-bar="seek"><i></i></div>
</div>`
};

/* ───────────────────────────── Mac OS 9: reproductor de CD "Platinum" ───────────────────────────── */
SKINS.mac9 = {
  name: 'Mac OS 9', drawer: 'bottom', card: 'repeating-linear-gradient(#fff 0 1px,#999 1px 2px,#ddd 2px 3px) 0 0/100% 20% no-repeat,#ddd',
  html: `
<div class="m9">
  <header class="m9-tb" data-grab>${B('close', '', 'm9-box', 'Cerrar')}<i></i><b>Reproductor de Audio</b><i></i>${B('mini', '', 'm9-box zoom', 'Miniatura')}${B('min', '', 'm9-box coll', 'Minimizar')}</header>
  <div class="m9-body">
    <div class="m9-volcol vol-wheel"><span>${ic('vol')}</span><input type="range" class="rng v m9-vol" data-ctl="vol" min="0" max="100" aria-label="Volumen"></div>
    <div class="m9-lcd">
      <div class="m9-r1"><span class="m9-trk"><small>Pista</small><b data-show="track"></b></span><span class="m9-tm"><small>Tiempo</small><b data-show="time2"></b></span>
        <span class="m9-modes"><i data-led="local">NORMAL</i><i data-led="shuf">ALEATORIO</i><i data-led="rep">REPETIR</i><i data-led="sp">SPOTIFY</i></span></div>
      <div class="m9-title" data-marquee><span></span></div>
      <div class="m9-letra" data-letra>♪ <b data-show="letra"></b></div>
      <div class="m9-bar" data-bar="seek" data-act="seekclick"><i></i></div>
    </div>
    <div class="m9-grid">
      ${B('stop', 'stop', 'm9-b', 'Detener')}${B('eject', 'eject', 'm9-b', 'Expulsar canción')}${B('play', 'play', 'm9-b', 'Reproducir/Pausa')}${B('open', 'folder', 'm9-b', 'Abrir archivos')}
      ${B('prev', 'prev', 'm9-b', 'Anterior')}${B('next', 'next', 'm9-b', 'Siguiente')}${B('go:list', 'list', 'm9-b', 'Lista')}
    </div>
  </div>
  <div class="m9-foot">
    ${T('shuffle', 'Aleatorio', 'm9-t')}${T('repeat', 'Repetir', 'm9-t')}${T('go:eq', 'Ecualizador', 'm9-t')}${T('go:opt', 'Ajustes', 'm9-t')}
    <span class="grow"></span><canvas class="m9-vis" data-vis data-vis-type="onda" data-vis-colors="#2f3f2a|#2f3f2a|#2f3f2a" data-vis-mono></canvas>
  </div>
</div>`
};

/* ───────────────────────────── Mac OS X Aqua: metal cepillado con fuentes a la izquierda ───────────────────────────── */
SKINS.aqua = {
  name: 'Mac OS X Aqua', drawer: 'right', start: 'list', card: 'linear-gradient(#cfcfcf 0 26%,#fff 26%)',
  html: `
<div class="aq">
  <header class="aq-top" data-grab>
    <div class="aq-lights">${B('close', 'x', 'l-r', 'Cerrar')}${B('min', 'minus', 'l-y', 'Minimizar')}${B('mini', 'add', 'l-g', 'Miniatura')}</div>
    <div class="aq-tport">
      <div class="aq-gel">${B('prev', 'prev', 'aq-g', 'Anterior')}${B('play', 'play', 'aq-g big', 'Reproducir')}${B('next', 'next', 'aq-g', 'Siguiente')}</div>
      <div class="aq-volr">${ic('vol')}<input type="range" class="rng" data-ctl="vol" min="0" max="100" aria-label="Volumen">${ic('vol')}</div>
    </div>
    <div class="aq-lcd">
      <b data-marquee="title"><span></span></b><span data-show="artist"></span>
      <div class="aq-seek"><span data-show="time"></span><input type="range" class="rng" data-ctl="seek" min="0" max="1000" value="0" aria-label="Progreso"><span data-show="remain"></span></div>
    </div>
    <div class="aq-right">
      <label class="aq-search">${ic('search')}<input placeholder="Buscar" class="nodrag" data-filter></label>
      <div class="aq-rb">${B('full', 'full', 'aq-g', 'Visualizador')}${B('open', 'folder', 'aq-g', 'Agregar música')}${B('eject', 'eject', 'aq-g', 'Expulsar canción')}</div>
    </div>
  </header>
  <div class="aq-mid">
    <nav class="aq-src">
      <small>FUENTE</small>
      ${T('go:list', ic('note') + '<span>Biblioteca</span>')}
      ${T('go:now', ic('full') + '<span>Visualizador</span>')}
      ${T('go:eq', ic('eq') + '<span>Ecualizador</span>')}
      ${T('go:opt', ic('gear') + '<span>Preferencias</span>')}
      <div class="aq-art scr cover"><img data-art alt=""><div class="aq-ph">${ic('note')}</div></div>
    </nav>
    <div class="aq-pages" data-slot="pages">
      <div class="aq-now" data-page="now">${SCR('', 'data-vis-type="circulo"')}</div>
    </div>
  </div>
  <footer class="aq-foot" data-grab>${B('open', 'add', 'aq-sq', 'Agregar')}${B('shuffle', 'shuf', 'aq-sq', 'Aleatorio')}${B('repeat', 'rep', 'aq-sq', 'Repetir')}<span class="grow aq-info" data-show="status"></span>${B('go:eq', 'eq', 'aq-sq', 'Ecualizador')}${B('mini', 'mini', 'aq-sq', 'Miniatura')}</footer>
</div>`,
  init(el) {
    const f = el.querySelector('[data-filter]'), src = $('lFind');
    f.addEventListener('input', () => { src.value = f.value; src.dispatchEvent(new Event('input')); if (f.value) setPage('list'); });
  }
};

/* ───────────────────────────── macOS: reproductor vertical con portada grande ───────────────────────────── */
SKINS.mac = {
  name: 'macOS', drawer: 'right', card: 'linear-gradient(#f5f5f7 0 12%,#ff375f 12% 62%,#f5f5f7 62%)',
  html: `
<div class="mc">
  <header class="mc-tb" data-grab><div class="mc-lights">${B('close', 'x', 'l-r', 'Cerrar')}${B('min', 'minus', 'l-y', 'Minimizar')}${B('mini', 'add', 'l-g', 'Miniatura')}</div><span>Reproductor</span>${B('menu', 'grid', 'mc-more', 'Menú')}</header>
  <div class="mc-art scr cover" data-grab><div class="blur"></div><img data-art alt=""><div class="mc-ph">${ic('note')}</div><canvas data-vis data-vis-type="espectro" data-vis-colors="rgba(255,255,255,.5)|rgba(255,255,255,.35)|rgba(255,255,255,.8)"></canvas></div>
  <div class="mc-meta"><b data-marquee="title"><span></span></b><span data-show="artist"></span></div>
  <div class="mc-seek"><input type="range" class="rng" data-ctl="seek" min="0" max="1000" value="0" aria-label="Progreso"><div><span data-show="time"></span><span data-show="remain"></span></div></div>
  <div class="mc-ctl">${B('shuffle', 'shuf', 'mc-s', 'Aleatorio')}${B('prev', 'prev', 'mc-b', 'Anterior')}${B('play', 'play', 'mc-play', 'Reproducir')}${B('next', 'next', 'mc-b', 'Siguiente')}${B('repeat', 'rep', 'mc-s', 'Repetir')}${B('eject', 'eject', 'mc-s', 'Expulsar canción')}</div>
  <div class="mc-vol">${B('mute', 'vol', 'mc-s', 'Silencio')}<input type="range" class="rng" data-ctl="vol" min="0" max="100" aria-label="Volumen">${ic('vol')}</div>
  <nav class="mc-dock">${B('go:list', 'list', '', 'Lista')}${B('go:eq', 'eq', '', 'Ecualizador')}${B('full', 'full', '', 'Visualizador')}${B('go:opt', 'gear', '', 'Ajustes')}</nav>
</div>`,
  mini: `
<div class="mcm" data-grab>
  <div class="scr cover mcm-art"><img data-art alt=""><div class="mc-ph">${ic('note')}</div></div>
  <div class="mcm-r">
    <div class="mcm-t"><b data-marquee="title"><span></span></b><span data-show="artist"></span></div>
    <div class="mcm-ctl">${B('prev', 'prev', 'mc-b', 'Anterior')}${B('play', 'play', 'mc-b', 'Reproducir')}${B('next', 'next', 'mc-b', 'Siguiente')}<span class="grow"></span>${B('normal', 'restore', 'mc-s', 'Volver')}</div>
    <div class="mcm-bar" data-bar="seek"><i></i></div>
  </div>
</div>`
};

/* ───────────────────────────── Linux (Ubuntu): barra superior + tarjeta desplegable ───────────────────────────── */
SKINS.linux = {
  name: 'Linux (Ubuntu)', drawer: 'bottom', card: 'linear-gradient(#1d1d1d 0 16%,transparent 16% 22%,#2c001e 22%)',
  html: `
<div class="lx">
  <header class="lx-panel" data-grab>
    ${B('go:opt', '', 'lx-act', 'Opciones')}
    <div class="lx-mini">${B('prev', 'prev', '', 'Anterior')}${B('play', 'play', '', 'Reproducir')}${B('next', 'next', '', 'Siguiente')}</div>
    <div class="lx-center" data-marquee><span></span></div>
    <span class="lx-clock" data-show="clock"></span>
    ${B('mute', 'vol', 'lx-i', 'Silencio')}${B('min', 'minus', 'lx-i', 'Minimizar')}${B('mini', 'mini', 'lx-i', 'Miniatura')}${B('close', 'power', 'lx-i lx-off', 'Cerrar')}
  </header>
  <div class="lx-card">
    <div class="lx-leaf scr cover"><div class="blur"></div><img data-art alt=""><canvas data-vis data-vis-type="onda"></canvas></div>
    <div class="lx-r">
      <div class="lx-meta"><small data-show="src"></small><b data-marquee="title"><span></span></b><span data-show="artist"></span></div>
      <div class="lx-seek"><span data-show="time"></span><input type="range" class="rng" data-ctl="seek" min="0" max="1000" value="0" aria-label="Progreso"><span data-show="dur"></span></div>
      <div class="lx-ctl">${B('shuffle', 'shuf', 'lx-s', 'Aleatorio')}${B('prev', 'prev', 'lx-b', 'Anterior')}${B('play', 'play', 'lx-play', 'Reproducir')}${B('next', 'next', 'lx-b', 'Siguiente')}${B('repeat', 'rep', 'lx-s', 'Repetir')}${B('eject', 'eject', 'lx-s', 'Expulsar canción')}</div>
      <div class="lx-vol">${ic('vol')}<input type="range" class="rng" data-ctl="vol" min="0" max="100" aria-label="Volumen"><span data-show="vol"></span></div>
      <nav class="lx-tabs">${T('go:list', 'Lista')}${T('go:eq', 'Ecualizador')}${T('open', '+ Agregar')}</nav>
    </div>
  </div>
</div>`
};

/* ───────────────────────────── GameCube: cubo con tapa redonda y control de mando ───────────────────────────── */
SKINS.gamecube = {
  name: 'GameCube', drawer: 'right', card: 'radial-gradient(circle at 50% 38%,#2c1d80 0 22%,#6b55d8 23% 60%,#4b3aa8 61%)',
  html: `
<div class="gc">
  <div class="gc-handle" data-grab></div>
  <div class="gc-cube" data-grab>
    <div class="gc-lid">
      <canvas data-vis data-vis-type="circulo" data-vis-r=".36" data-vis-l=".13" data-vis-n="64"></canvas>
      <div class="gc-disc"><div class="gc-label scr cover"><div class="blur"></div><img data-art alt=""></div><i class="gc-ring"></i><i class="gc-hole"></i></div><i class="gc-gloss"></i>
    </div>
    <div class="gc-lcd"><span data-marquee><span></span></span><b data-show="time2"></b></div>
    <div class="gc-pad">
      <div class="gc-dpad">${B('go:list', 'list', 'u', 'Lista')}${B('go:sp', 'spotify', 'l', 'Spotify')}${B('go:opt', 'gear', 'r', 'Opciones')}${B('go:eq', 'eq', 'd', 'Ecualizador')}${B('go:video', 'video', 'c', 'Videos')}</div>
      <div class="gc-stick" data-knob="seek" title="Adelantar / retroceder (gira)"><div class="kn"><i></i></div></div>
      <div class="gc-face">
        ${B('play', 'play', 'gc-a', 'Reproducir (A)')}${B('stop', 'stop', 'gc-bb', 'Detener (B)')}${B('next', 'next', 'gc-x', 'Siguiente (X)')}${B('prev', 'prev', 'gc-y', 'Anterior (Y)')}
      </div>
      <div class="gc-c" data-knob="vol" title="Volumen (gira)"><div class="kn"><i></i></div><small>VOL</small></div>
    </div>
    <div class="gc-front">
      ${B('close', 'power', 'gc-pw', 'Apagar')}<i class="gc-led" data-led="play"></i>${B('open', 'folder', 'gc-small', 'Abrir archivos')}${B('eject', 'eject', 'gc-small', 'Expulsar canción')}
      <span class="grow"></span>${T('shuffle', 'Z', 'gc-z', 'Aleatorio')}${T('repeat', '↻', 'gc-z', 'Repetir')}${B('mini', 'mini', 'gc-small', 'Miniatura')}${B('min', 'minus', 'gc-small', 'Minimizar')}
    </div>
  </div>
</div>`,
  mini: `
<div class="gcm" data-grab><div class="gc-lid gcm-lid"><canvas data-vis data-vis-type="circulo" data-vis-r=".36" data-vis-l=".13" data-vis-n="40"></canvas><div class="gc-disc scr cover gcm-disc"><img data-art alt=""><i class="gc-hole"></i></div></div><div class="gcm-ctl">${B('prev', 'prev', 'gc-small', 'Anterior')}${B('play', 'play', 'gc-a gcm-a', 'Reproducir')}${B('next', 'next', 'gc-small', 'Siguiente')}${B('normal', 'restore', 'gc-small', 'Volver')}</div></div>`
};

/* ───────────────────────────── Nintendo Switch: consola con dos controles a los lados ───────────────────────────── */
SKINS.switch = {
  name: 'Nintendo Switch', drawer: 'bottom', card: 'linear-gradient(90deg,#00c3e3 0 16%,#2d2d2d 16% 84%,#ff4554 84%)',
  html: `
<div class="sw">
  <div class="sw-joy left" data-grab>
    ${B('go:eq', 'minus', 'sw-sm', 'Ecualizador (−)')}
    <div class="sw-stick" data-knob="vol" title="Volumen (gira)"><div class="kn"><i></i></div></div>
    <div class="sw-dpad">${B('vol+', 'add', 'u', 'Subir volumen')}${B('prev', 'prev', 'l', 'Anterior')}${B('next', 'next', 'r', 'Siguiente')}${B('vol-', 'minus', 'd', 'Bajar volumen')}</div>
    ${B('full', 'full', 'sw-cap', 'Captura: visualizador')}
  </div>
  <div class="sw-body" data-grab>
    <div class="sw-top">${B('eject', 'eject', 'sw-ts', 'Expulsar canción')}${B('mini', 'mini', 'sw-ts', 'Miniatura')}${B('min', 'minus', 'sw-ts', 'Minimizar')}${B('close', 'power', 'sw-ts', 'Apagar')}</div>
    <div class="sw-screen">
      <div class="sw-status"><span data-show="clock"></span><span class="grow"></span><span class="badge-sp">${ic('spotify')} Spotify</span><span>${ic('vol')} <span data-show="vol"></span></span><i class="sw-batt"></i></div>
      <div class="sw-pages" data-slot="pages">
        <div class="sw-now" data-page="now">
          <div class="sw-art scr cover"><div class="blur"></div><img data-art alt=""><div class="sw-ph">${ic('note')}</div></div>
          <div class="sw-info">
            <b data-marquee="title"><span></span></b><span data-show="artist"></span>
            <canvas data-vis data-vis-type="barras" data-vis-n="28"></canvas>
            <input type="range" class="rng" data-ctl="seek" min="0" max="1000" value="0" aria-label="Progreso">
            <div class="sw-t"><span data-show="time"></span><span data-show="dur"></span></div>
          </div>
        </div>
      </div>
      <div class="sw-hints">${T('play', '<i>A</i> Reproducir')}${T('stop', '<i>B</i> Detener')}${T('go:list', '<i>X</i> Lista')}${T('go:sp', '<i>Y</i> Spotify')}${T('go:opt', '<i>+</i> Opciones')}</div>
    </div>
  </div>
  <div class="sw-joy right" data-grab>
    ${B('go:opt', 'add', 'sw-sm', 'Opciones (+)')}
    <div class="sw-abxy">${B('go:list', '', 'x', 'X: Lista')}${B('go:sp', '', 'y', 'Y: Spotify')}${B('play', '', 'a', 'A: Reproducir', ' data-swap="no"')}${B('stop', '', 'b', 'B: Detener')}</div>
    <div class="sw-stick" data-knob="seek" title="Adelantar / retroceder (gira)"><div class="kn"><i></i></div></div>
    ${B('go:now', '', 'sw-home', 'Inicio')}
  </div>
</div>`,
  mini: `
<div class="swm" data-grab><div class="sw-joy left swm-j">${B('prev', 'prev', 'sw-sm', 'Anterior')}</div><div class="swm-scr"><b data-marquee><span></span></b><div class="swm-bar" data-bar="seek"><i></i></div></div><div class="sw-joy right swm-j"><div class="swm-ab">${B('play', '', 'a', 'A: Reproducir', ' data-swap="no"')}</div>${B('next', 'next', 'sw-sm', 'Siguiente')}${B('normal', 'restore', 'sw-sm', 'Volver')}</div></div>`
};

/* ───────────────────────────── Game Boy: consola vertical; los paneles se ven en su pantalla verde ───────────────────────────── */
SKINS.gameboy = {
  name: 'Game Boy', drawer: 'bottom', card: 'linear-gradient(#c4c0b4 0 12%,#545468 12% 16%,#9bbc0f 16% 56%,#c4c0b4 56%)',
  html: `
<div class="gb">
  <div class="gb-top" data-grab><span class="gb-off">◄ APAGAR</span>${B('close', '', 'gb-switch', 'Apagar (cerrar)')}<span class="grow"></span>${B('min', 'minus', 'gb-tiny', 'Minimizar')}${B('mini', 'mini', 'gb-tiny', 'Miniatura')}</div>
  <div class="gb-bezel" data-grab>
    <div class="gb-led" data-led="play"></div><small class="gb-batt">BATERÍA</small>
    <div class="gb-lcd" data-slot="pages" data-pages="list,eq">
      <div class="gb-now" data-page="now">
        <div class="gb-hdr"><span data-show="src"></span><span data-show="track"></span></div>
        <div class="gb-art scr cover"><img data-art alt=""><canvas data-vis data-vis-type="matriz" data-vis-n="14" data-vis-colors="#0f380f|#306230|#0f380f"></canvas></div>
        <div class="gb-title" data-marquee><span></span></div>
        <div class="gb-prog" data-bar="seek" data-act="seekclick"><i></i></div>
        <div class="gb-time"><span data-show="time"></span><span data-show="status"></span><span data-show="dur"></span></div>
      </div>
    </div>
  </div>
  <div class="gb-brand" data-grab><b>Reproductor</b><i>XP</i></div>
  <div class="gb-ctl" data-grab>
    <div class="gb-dpad">${B('vol+', '', 'u', 'Subir volumen')}${B('prev', '', 'l', 'Anterior')}${B('next', '', 'r', 'Siguiente')}${B('vol-', '', 'd', 'Bajar volumen')}<i></i></div>
    <div class="gb-ab">${B('stop', '', 'gb-b', 'B: Detener', ' data-l="B"')}${B('play', '', 'gb-a', 'A: Reproducir', ' data-swap="no" data-l="A"')}</div>
  </div>
  <div class="gb-ss" data-grab>
    <span>${B('eject', '', 'gb-pill', 'Expulsar canción')}<small>EJECT</small></span>
    <span>${B('go:list', '', 'gb-pill', 'Lista')}<small>LISTA</small></span>
    <span>${B('go:eq', '', 'gb-pill', 'Ecualizador')}<small>EQ</small></span>
    <span>${B('go:sp', '', 'gb-pill', 'Spotify')}<small>SPOTIFY</small></span>
    <span>${B('go:opt', '', 'gb-pill', 'Opciones')}<small>MENÚ</small></span>
    <span>${B('go:video', '', 'gb-pill', 'Videos')}<small>VIDEO</small></span>
  </div>
  <div class="gb-speaker" data-grab><i></i><i></i><i></i><i></i><i></i><i></i></div>
</div>`,
  mini: `
<div class="gbm" data-grab>
  <div class="gb-lcd gbm-lcd"><div class="gb-title" data-marquee><span></span></div><canvas data-vis data-vis-type="matriz" data-vis-n="16" data-vis-colors="#0f380f|#306230|#0f380f"></canvas><div class="gb-prog" data-bar="seek"><i></i></div></div>
  <div class="gbm-ctl">${B('prev', 'prev', 'gb-sq', 'Anterior')}${B('play', '', 'gb-a', 'Reproducir', ' data-swap="no" data-l="A"')}${B('next', 'next', 'gb-sq', 'Siguiente')}${B('normal', 'restore', 'gb-sq', 'Volver')}</div>
</div>`
};

/* ───────────────────────────── PlayStation: consola vista desde arriba, disco que gira ───────────────────────────── */
SKINS.ps1 = {
  name: 'PlayStation', drawer: 'bottom', card: 'radial-gradient(circle at 34% 50%,#7a7a82 0 26%,#c8c8cd 27%)',
  html: `
<div class="ps">
  <div class="ps-body" data-grab>
    <div class="ps-lid">
      <canvas data-vis data-vis-type="circulo" data-vis-r=".37" data-vis-l=".12" data-vis-n="80"></canvas>
      <div class="ps-cd scr cover"><img data-art alt=""><i></i></div>
    </div>
    <div class="ps-side">
      <div class="ps-screen">
        <div class="ps-shapes"><i class="t"></i><i class="c"></i><i class="x"></i><i class="s"></i></div>
        <div class="ps-tt" data-marquee><span></span></div>
        <div class="ps-ar" data-show="artist"></div>
        <div class="ps-row"><span>PISTA <b data-show="track"></b></span><span>TIEMPO <b data-show="time2"></b></span></div>
        <div class="ps-bar" data-bar="seek" data-act="seekclick"><i></i></div>
        <canvas class="ps-wave" data-vis data-vis-type="onda"></canvas>
      </div>
      <div class="ps-btns">
        <span class="ps-pw">${B('close', 'power', 'ps-r', 'Apagar')}<small>POWER</small><i class="ps-led" data-led="play"></i></span>
        <span>${B('stop', '', 'ps-r', 'Reset (detener)')}<small>RESET</small></span>
        <span>${B('open', '', 'ps-r big', 'Abrir archivos')}<small>OPEN</small></span>
        <span>${B('eject', '', 'ps-r', 'Expulsar canción')}<small>EJECT</small></span>
      </div>
      <div class="ps-face">
        ${B('next', '', 'ps-f ps-tri', '△ Siguiente')}${B('prev', '', 'ps-f ps-sq', '□ Anterior')}${B('play', '', 'ps-f ps-cr', '✕ Reproducir', ' data-swap="no"')}${B('stop', '', 'ps-f ps-ci', '○ Detener')}
      </div>
      <div class="ps-shoulder">${T('shuffle', 'L1 ALEAT.', 'ps-sh')}${T('repeat', 'R1 REPET.', 'ps-sh')}${T('mini', 'L2 MINI', 'ps-sh')}${T('min', 'R2 MIN', 'ps-sh')}</div>
      <div class="ps-vol vol-wheel"><small>VOL</small><input type="range" class="rng" data-ctl="vol" min="0" max="100" aria-label="Volumen"></div>
    </div>
  </div>
  <div class="ps-front" data-grab>
    <span class="ps-port">${T('go:list', 'MEMORY CARD 1 · LISTA', 'ps-mc')}${T('go:eq', 'MEMORY CARD 2 · EQ', 'ps-mc')}</span>
    <span class="ps-port">${T('go:sp', '1 · SPOTIFY', 'ps-cp')}${T('go:opt', '2 · OPCIONES', 'ps-cp')}</span>
  </div>
</div>`,
  mini: `
<div class="psm" data-grab>
  <div class="psm-grip l"><div class="psm-dpad">${B('prev', '', 'l', 'Anterior')}${B('next', '', 'r', 'Siguiente')}${B('vol+', '', 'u', 'Subir volumen')}${B('vol-', '', 'd', 'Bajar volumen')}</div></div>
  <div class="psm-mid"><div class="ps-screen psm-scr"><div class="ps-tt" data-marquee><span></span></div><div class="ps-bar" data-bar="seek"><i></i></div></div>
    <div class="psm-ss">${T('normal', 'SELECT', 'psm-pill', 'Volver')}${T('play', 'START', 'psm-pill', 'Reproducir')}</div></div>
  <div class="psm-grip r"><div class="ps-face psm-face">${B('next', '', 'ps-f ps-tri', '△ Siguiente')}${B('prev', '', 'ps-f ps-sq', '□ Anterior')}${B('play', '', 'ps-f ps-cr', '✕ Reproducir', ' data-swap="no"')}${B('stop', '', 'ps-f ps-ci', '○ Detener')}</div></div>
</div>`
};

/* ───────────────────────────── iPod Classic: pantalla con menús y rueda de clic ───────────────────────────── */
/* ───────────────────────────── Terminal: interfaz de texto con atajos de teclas ───────────────────────────── */
SKINS.terminal = {
  name: 'Terminal', drawer: 'right', card: 'linear-gradient(#000 0 100%)',
  html: `
<div class="tm">
  <header class="tm-tb" data-grab><span>usuario@reproductor-xtreme: ~/música</span><span class="grow"></span>${T('mini', '[_]', '', 'Miniatura')}${T('min', '[-]', '', 'Minimizar')}${T('close', '[x]', '', 'Cerrar')}</header>
  <div class="tm-screen">
    <pre class="tm-logo" data-grab>╔══════════════════════════════════════╗
║   R E P R O D U C T O R    X P   v3  ║
╚══════════════════════════════════════╝</pre>
    <div class="tm-pages" data-slot="pages">
      <div class="tm-now" data-page="now">
        <div class="tm-box tm-np"><span class="tm-lbl">─ reproduciendo ─</span>
          <div><span class="tm-k">pista  :</span> <span data-marquee="title" class="tm-v"><span></span></span></div>
          <div><span class="tm-k">artista:</span> <span data-show="artist" class="tm-v"></span></div>
          <div><span class="tm-k">fuente :</span> <span data-show="src" class="tm-v"></span> <span class="tm-k">estado:</span> <span data-show="status" class="tm-v"></span></div>
          <div class="tm-prog" data-act="seekclick"><span data-show="time"></span> <span data-show="asciibar" data-len="44"></span> <span data-show="dur"></span></div>
        </div>
        <div class="tm-box tm-vis"><span class="tm-lbl">─ espectro ─</span><canvas data-vis data-vis-type="matriz" data-vis-n="40" data-vis-colors="#33ff66|#7dffa0|#d6ffe0"></canvas></div>
        <div class="tm-cmds">
          ${T('prev', '[ &lt;&lt; ]', 'tm-c', 'Anterior')}${T('play', '[ ► / ❚❚ ]', 'tm-c', 'Reproducir/Pausa')}${T('stop', '[ ■ ]', 'tm-c', 'Detener')}${T('eject', '[ ⏏ ]', 'tm-c', 'Expulsar canción')}${T('next', '[ &gt;&gt; ]', 'tm-c', 'Siguiente')}
          ${T('shuffle', '[aleatorio]', 'tm-c', 'Aleatorio')}${T('repeat', '[repetir]', 'tm-c', 'Repetir')}${T('vol-', '[vol-]', 'tm-c')}<span class="tm-v" data-show="vol"></span>${T('vol+', '[vol+]', 'tm-c')}
        </div>
        <div class="tm-prompt" data-grab>$ reproducir --tema terminal<i class="tm-cur">█</i></div>
      </div>
    </div>
  </div>
  <footer class="tm-keys">${T('go:now', '<b>F1</b>Inicio')}${T('go:list', '<b>F2</b>Lista')}${T('go:eq', '<b>F3</b>EQ')}${T('go:opt', '<b>F5</b>Opciones')}${T('open', '<b>F6</b>Agregar')}${T('full', '<b>F7</b>Visual')}${T('close', '<b>F10</b>Salir')}</footer>
</div>`,
  mini: `
<div class="tmm" data-grab>
  <div class="tmm-l"><span data-led="play" class="tmm-st">[▶]</span><span data-marquee class="tmm-t"><span></span></span><span data-show="time"></span></div>
  <div class="tmm-l"><span data-show="asciibar" data-len="22"></span>${T('prev', '[&lt;&lt;]')}${T('play', '[►❚❚]')}${T('next', '[&gt;&gt;]')}${T('normal', '[^]', '', 'Volver')}${T('close', '[x]', '', 'Cerrar')}</div>
</div>`
};

/* ───────────────────────────── Cromo 2003: metal plateado, pantalla azul, perillas y racimo de botones ───────────────────────────── */
SKINS.cromo = {
  name: 'Cromo 2003', drawer: 'bottom', card: 'radial-gradient(ellipse at 50% 40%,#2a5fb8 0 28%,#c8ccd4 29% 70%,#8a909c 71%)',
  html: `
<div class="cr">
  <div class="cr-body" data-grab>
    <div class="cr-colL">${B('open', 'folder', 'cr-r', 'Abrir')}${B('eject', 'eject', 'cr-r', 'Expulsar canción')}${B('go:list', 'list', 'cr-r', 'Lista')}${B('go:eq', 'eq', 'cr-r', 'Ecualizador')}${B('go:sp', 'spotify', 'cr-r', 'Spotify')}</div>
    <div class="cr-screen">
      <div class="cr-scan"></div>
      <div class="cr-row"><span class="cr-lbl">MEZCLA</span><span class="cr-lbl" data-led="shuf">ALEATORIO</span><span class="cr-lbl" data-led="rep">REPETIR</span><span class="grow"></span><span class="cr-lbl">VOLUMEN <b data-show="vol"></b></span></div>
      <div class="cr-mid"><canvas data-vis data-vis-type="barras" data-vis-n="26"></canvas><div class="cr-time" data-show="remain"></div></div>
      <div class="cr-row"><span class="cr-lbl" data-show="src"></span><span class="grow"></span><span class="cr-lbl">KBPS <b data-show="kbps"></b> · KHZ <b data-show="khz"></b></span></div>
      <div class="cr-title" data-marquee><span></span></div>
    </div>
    <div class="cr-colR">${B('close', 'x', 'cr-r', 'Cerrar')}${B('min', 'minus', 'cr-r', 'Minimizar')}${B('mini', 'mini', 'cr-r', 'Miniatura')}${B('go:opt', 'gear', 'cr-r', 'Opciones')}</div>
    <div class="cr-pos"><small>POSICIÓN</small><input type="range" class="rng" data-ctl="seek" min="0" max="1000" value="0" aria-label="Progreso"></div>
    <div class="cr-lower">
      <div class="cr-pad">${B('shuffle', 'shuf', 'cr-pq a', 'Aleatorio')}${B('repeat', 'rep', 'cr-pq b', 'Repetir')}${B('full', 'full', 'cr-pq c', 'Visualizador')}${B('mute', 'vol', 'cr-pq d', 'Silencio')}<i></i></div>
      <div class="cr-knobs">
        <div class="cr-kb"><div class="cr-knob s" data-knob="treble" title="Agudos"><div class="kn"><i></i></div></div><small>AGUDOS</small></div>
        <div class="cr-kb"><div class="cr-knob s" data-knob="bass" title="Graves"><div class="kn"><i></i></div></div><small>GRAVES</small></div>
      </div>
      <div class="cr-kb big"><div class="cr-knob" data-knob="vol" title="Volumen"><div class="kn"><i></i></div></div></div>
      <div class="cr-cluster">
        ${B('stop', 'stop', 'cr-q t', 'Detener')}${B('next', 'next', 'cr-q r', 'Siguiente')}${B('prev', 'prev', 'cr-q l', 'Anterior')}${B('play', 'play', 'cr-q m', 'Reproducir')}
        <small class="cr-st">DETENER</small><small class="cr-pl">REPRODUCIR</small>
      </div>
    </div>
  </div>
</div>`,
  mini: `
<div class="crm" data-grab><div class="crm-scr"><b data-marquee><span></span></b><span data-show="remain"></span></div>${B('prev', 'prev', 'cr-r', 'Anterior')}${B('play', 'play', 'cr-q m crm-p', 'Reproducir')}${B('next', 'next', 'cr-r', 'Siguiente')}${B('normal', 'restore', 'cr-r', 'Volver')}</div>`
};

/* ───────────────────────────── Nave: cápsula futurista con ojo de cristal y luces de neón ───────────────────────────── */
/* ───────────────────────────── Tubo GP: HUD de carrera futurista dentro de un tubo ───────────────────────────── */
const TG_PISTA = 'M50 130 L50 104 C50 92 30 92 26 80 C22 66 40 60 36 46 C32 32 14 34 16 20 C18 8 38 6 46 14 C54 22 60 32 72 28 C84 24 92 36 86 48 C78 62 62 58 62 72 C62 86 82 86 82 102 C82 120 64 116 62 130 C60 138 50 138 50 130 Z';
const TG_MAPA = `<svg viewBox="0 0 100 140" aria-hidden="true"><path class="tg-road" d="${TG_PISTA}"/><path class="tg-done" d="${TG_PISTA}"/><rect class="tg-goal" x="44" y="118" width="12" height="4"/><circle class="tg-rv r1" r="3.4"/><circle class="tg-rv r2" r="3.4"/><circle class="tg-rv r3" r="3.4"/><circle class="tg-rv r4" r="2.6"/><circle class="tg-rv r5" r="2.6"/><circle class="tg-rv r6" r="2.6"/><circle class="tg-rv r7" r="2.6"/><circle class="tg-rv r8" r="2.6"/><circle class="tg-rv r9" r="2.6"/><circle class="tg-rv r10" r="2.6"/><circle class="tg-rv r11" r="2.6"/><circle class="tg-me" r="5"/></svg>`;
SKINS.tubo = {
  name: 'Tubo GP', drawer: 'right', start: 'now', scene: 'tubo',
  card: 'linear-gradient(135deg,#c81e28 0 30%,#f2f2f2 30% 38%,#1a1d24 38% 68%,#f2c018 68% 74%,#1a1d24 74%)',
  html: `
<div class="tg">
  <header class="tg-top" data-grab>
    <div class="tg-logo"><img class="tg-logo-img" src="skins/tubogp/logo.webp" alt="Tubo GP" draggable="false"><small>CAMPEONATO DE FÓRMULA SONORA</small></div>
    <span class="grow"></span>
    ${B('min', 'minus', 'tg-cap', 'Minimizar')}${B('mini', 'mini', 'tg-cap', 'Miniatura')}${B('close', 'x', 'tg-cap x', 'Cerrar')}
  </header>
  <div class="tg-tv">
    ${SCR('tg-scr', 'data-scene="tubo" data-over="no" data-vis-type="espectro"')}
    <div class="tg-total"><small>TIEMPO</small><b data-tg="race">00'00"00</b></div>
    <nav class="tg-rank">
      ${T('go:now', ic('full') + '<b>1</b>', 'tg-card', 'Carrera')}
      ${T('go:list', ic('list') + '<b>2</b>', 'tg-card', 'Biblioteca')}
      ${T('go:eq', ic('eq') + '<b>3</b>', 'tg-card', 'Ecualizador')}
      ${T('go:video', ic('video') + '<b>4</b>', 'tg-card', 'Videos')}
      ${T('go:opt', ic('gear') + '<b>5</b>', 'tg-card', 'Opciones')}
    </nav>
    <div class="tg-pages" data-slot="pages" data-pages="list,video,eq,opt">
      <div class="tg-now" data-page="now">
        <div class="tg-letra" data-letra><span class="tg-lt">♪ LETRA</span><b data-show="letra"></b><i data-show="letra2"></i></div>
        <div class="tg-lap"><small>VUELTA</small><b data-tg="lap">1</b><i>/3</i></div>
        <div class="tg-map" title="Toca el circuito para ir a esa parte de la canción">${TG_MAPA}</div>
        <div class="tg-volbar" title="Volumen"><span class="tg-arrow"></span><input type="range" class="rng v" data-ctl="vol" min="0" max="100" aria-label="Volumen"><span class="tg-flag"></span></div>
        <div class="tg-boost">
          <div class="tg-tokens">${B('shuffle', 'shuf', 'tg-tok', 'Aleatorio')}${B('repeat', 'rep', 'tg-tok', 'Repetir')}${B('mute', 'vol', 'tg-tok', 'Silencio')}</div>
          <div class="tg-gauge" title="Booster: se carga con el tiempo y robando energía (Lock On)"><span class="tg-b">B</span><small>BOOSTER</small><div class="tg-seg"><i></i></div><span class="tg-cargas"><i></i><i></i><i></i></span></div>
          <div class="tg-speed"><b data-tg="speed">0</b><small>km/h</small></div>
        </div>
      </div>
    </div>
    <div class="tg-banner" aria-hidden="true"><b></b></div>
    <div class="tg-ord" data-tg="ord"><b>1</b><i>º</i><small></small></div>
    <div class="tg-legend"><span class="tg-ga">A</span>ELEGIR ${T('go:now', 'B', 'tg-gb', 'Volver a la carrera')}VOLVER</div>
  </div>
  <footer class="tg-deck">
    <div class="tg-title"><span data-marquee><span></span></span><em data-show="time2"></em></div>
    <div class="tg-seek"><span class="tg-ar l"></span><input type="range" class="rng" data-ctl="seek" min="0" max="1000" value="0" aria-label="Progreso"><span class="tg-ar"></span></div>
    <div class="tg-ctl">${B('prev', 'prev', 'tg-btn', 'Anterior')}${B('play', 'play', 'tg-play', 'Reproducir')}${B('stop', 'stop', 'tg-btn', 'Detener')}${B('eject', 'eject', 'tg-btn', 'Expulsar canción')}${B('next', 'next', 'tg-btn', 'Siguiente')}<span class="tg-sep"></span>${B('open', 'folder', 'tg-btn s', 'Abrir archivos')}${B('full', 'full', 'tg-btn s', 'Pantalla completa')}</div>
  </footer>
</div>`,
  mini: `
<div class="tgm" data-grab>
  <div class="tg-lap tgm-lap"><small>VUELTA</small><b data-tg="lap">1</b><i>/3</i></div>
  <div class="tgm-mid"><div class="tg-title"><span data-marquee><span></span></span><em data-show="time2"></em></div><div class="tg-seg tgm-seg"><i></i></div></div>
  <div class="tgm-ctl">${B('prev', 'prev', 'tg-btn', 'Anterior')}${B('play', 'play', 'tg-play', 'Reproducir')}${B('next', 'next', 'tg-btn', 'Siguiente')}${B('normal', 'restore', 'tg-cap', 'Volver')}</div>
</div>`,
  init(el) {
    // el mapa del circuito: el punto rojo es la canción; tocar el mapa adelanta o regresa
    const road = el.querySelector('.tg-road'), pts = []; let largo = road.getTotalLength(), planoVisto = null;
    const medir = () => { largo = road.getTotalLength(); pts.length = 0; for (let i = 0; i <= 240; i++) pts.push(road.getPointAtLength(largo * i / 240)); };
    medir();
    // el minimapa dibuja el trazado real del circuito en curso
    const revisarPlano = () => {
      const d = window.Scenes && Scenes.plano; if (!d || d === planoVisto) return; planoVisto = d;
      el.querySelectorAll('.tg-road,.tg-done').forEach(p => p.setAttribute('d', d)); medir();
      const g = el.querySelector('.tg-goal'); if (g) { g.setAttribute('x', pts[0].x - 6); g.setAttribute('y', pts[0].y - 2); }
      const dn = el.querySelector('.tg-done'); if (dn) dn.style.strokeDasharray = largo;
    };
    const svg = el.querySelector('.tg-map svg');
    svg.addEventListener('click', e => {
      const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY;
      const q = p.matrixTransform(svg.getScreenCTM().inverse());
      let mejor = 0, d = 1e9; pts.forEach((r, i) => { const dd = (r.x - q.x) ** 2 + (r.y - q.y) ** 2; if (dd < d) { d = dd; mejor = i; } });
      Player.seekFrac(mejor / 240);
    });
    const done = el.querySelector('.tg-done'); done.style.strokeDasharray = largo; 
    const en = f => pts[Math.round((((f % 1) + 1) % 1) * 240)];
    cancelAnimationFrame(SKINS.tubo._raf);
    const p2 = n => String(Math.floor(n)).padStart(2, '0');
    let vel = 0;
    const tick = t => {
      if (root.dataset.theme !== 'tubo' && root.dataset.theme !== 'tuboalter') return;
      SKINS.tubo._raf = requestAnimationFrame(tick);
      if (window.CarreraFx && CarreraFx.libre) return;          // el HUD de la carrera no trabaja mientras estás en la selección
      revisarPlano();
      const n = Player.now(), f = n.dur ? Math.min(1, n.pos / n.dur) : 0, a = Vis.audio || { level: 0, pulse: 0 };
      const me = en(f); el.querySelector('.tg-me').setAttribute('cx', me.x); el.querySelector('.tg-me').setAttribute('cy', me.y);
      done.style.strokeDashoffset = largo * (1 - f);
      const car0 = window.Scenes && window.Scenes.carrera && setting('scene') === 'tubo' ? window.Scenes.carrera : null;
      // en el mapa: las rivales más cercanas, en su lugar real de la carrera
      const cercanas = car0 && car0.mapa ? car0.mapa.slice().sort((x, y) => Math.abs(x) - Math.abs(y)) : null;
      el.querySelectorAll('.tg-rv').forEach((c, i) => { const r = en(cercanas && cercanas[i] != null ? f + cercanas[i] : f + .03 + i * .035 + Math.sin(t / 1800 + i * 2) * .02); c.setAttribute('cx', r.x); c.setAttribute('cy', r.y); });
      vel += ((n.playing ? (car0 ? car0.vel : 180 + a.level * 420 + a.pulse * 90) : 0) - vel) * .12;
      const pos = n.pos || 0, txt = {
        race: `${p2(pos / 60)}'${p2(pos % 60)}"${p2((pos * 100) % 100)}`,
        lap: String(Math.min(3, Math.floor(f * 3) + 1)), speed: String(Math.round(vel))
      };
      document.querySelectorAll('[data-tg]').forEach(x => { const k = x.dataset.tg; if (txt[k] != null && x.textContent !== txt[k]) x.textContent = txt[k]; });
      // posición en la carrera (si la pista 3D está corriendo) o número de canción
      const car = window.Scenes && window.Scenes.carrera && setting('scene') !== 'ninguna' ? window.Scenes.carrera : null;
      const ord = el.querySelector('[data-tg=ord]'), num = car ? car.pos : (n.index >= 0 ? n.index + 1 : 1), tot = car ? '/' + car.total : '';
      if (ord.firstChild.textContent !== String(num) || ord.dataset.c == null) {
        const mejoro = car && SKINS.tubo._pos && num < SKINS.tubo._pos && SKINS.tubo._idx === n.index;
        ord.firstChild.textContent = num; ord.dataset.c = car ? (num === 1 ? 2 : num <= 3 ? 1 : 0) : (num - 1) % 4;
        ord.classList.remove('sube'); if (mejoro) { void ord.offsetWidth; ord.classList.add('sube'); }
      }
      SKINS.tubo._pos = num; SKINS.tubo._idx = n.index;
      if (ord.lastChild.textContent !== tot) ord.lastChild.textContent = tot;
      // booster: la barra se llena con el tiempo y al robar energía; cada barra llena es una carga (hasta 3)
      const lvl = car0 ? Math.min(1, car0.energia) : Math.min(1, a.level * 1.6 + a.pulse * .25);
      document.querySelectorAll('.tg-seg>i').forEach(x => x.style.width = Math.round(lvl * 100) + '%');
      const gg = el.querySelector('.tg-gauge'); gg.classList.toggle('max', car0 ? car0.cargas >= 3 : a.pulse > .6);
      gg.dataset.lock = car0 ? car0.lock || '' : '';
      gg.querySelectorAll('.tg-cargas>i').forEach((x, i) => x.classList.toggle('on', !!car0 && i < car0.cargas));
      // avisos de carrera
      let aviso = '', tipo = '';
      const lapN = Math.min(3, Math.floor(f * 3) + 1);
      if (n.dur > 12 && n.playing) {
        // la cuenta regresiva empieza cuando termina la cinemática (o al inicio de la canción si no hubo)
        const c0 = window.CarreraFx ? CarreraFx.inicio(n.index) : 0, pc = pos - c0, enCine = window.CarreraFx && CarreraFx.activa;
        if (enCine) aviso = '';
        else if (pc >= 0 && pc < .7) aviso = '3'; else if (pc >= 0 && pc < 1.4) aviso = '2'; else if (pc >= 0 && pc < 2.1) aviso = '1'; else if (pc >= 0 && pc < 3) { aviso = '¡YA!'; tipo = 'go'; }
        else if (n.dur - pos < 3.5) { aviso = 'META'; tipo = 'meta'; }
        else if (lapN > 1 && (f * 3 - (lapN - 1)) * n.dur / 3 < 2.2) { aviso = lapN === 3 ? '¡ÚLTIMA VUELTA!' : 'VUELTA ' + lapN; tipo = 'vuelta'; }
        else if (SKINS.tubo._aviso && performance.now() - SKINS.tubo._aviso.t < 1800) { aviso = SKINS.tubo._aviso.txt; tipo = aviso.startsWith('¡') ? 'go' : 'vuelta'; }
      }
      const ban = el.querySelector('.tg-banner');
      if (ban.dataset.t !== aviso) { ban.dataset.t = aviso; ban.dataset.k = tipo; ban.firstChild.textContent = aviso; ban.classList.remove('on'); if (aviso) { void ban.offsetWidth; ban.classList.add('on'); } }
    };
    SKINS.tubo._raf = requestAnimationFrame(tick);
  }
};

/* Tubo GrandPrix Alter: el mismo Tubo GP, dibujado con ClaEngineMobile (estilo PS2, sin efectos) */
SKINS.tuboalter = Object.assign({}, SKINS.tubo, {
  name: 'Tubo GrandPrix Alter',
  card: 'linear-gradient(135deg,#2a3cff 0 30%,#f2f2f2 30% 38%,#14161e 38% 68%,#19e0ff 68% 74%,#14161e 74%)',
  html: SKINS.tubo.html.replace('<small>CAMPEONATO DE FÓRMULA SONORA</small>', '<small>ALTER · CLAENGINE MOBILE</small>')
});

/* ───────────────────────────── Rally 64: HUD de carreras de consola de 64 bits ───────────────────────────── */
const RL_VEL = 'M10 92 C12 52 40 30 112 24';
SKINS.rally = {
  name: 'Rally 64', drawer: 'right', start: 'now', scene: 'rally',
  card: 'linear-gradient(160deg,#5a8ae8 0 34%,#e8e8e8 34% 40%,#4a4c52 40% 78%,#d8261e 78%)',
  html: `
<div class="rl">
  <header class="rl-top" data-grab>
    <div class="rl-logo"><b>RALLY</b><i>64</i><small>TURBO · EDICIÓN SONORA</small></div>
    <span class="grow"></span>
    ${B('min', 'minus', 'rl-cap', 'Minimizar')}${B('mini', 'mini', 'rl-cap', 'Miniatura')}${B('close', 'x', 'rl-cap x', 'Cerrar')}
  </header>
  <div class="rl-tv">
    ${SCR('rl-scr', 'data-scene="rally" data-over="no" data-vis-type="espectro"')}
    <div class="rl-pages" data-slot="pages" data-pages="list,video,eq,opt">
      <div class="rl-now" data-page="now">
        <div class="rl-time"><b data-rl="tiempo">0'00"00</b><span class="rl-cash" data-rl="cash">$0</span></div>
        <div class="rl-lap"><b data-rl="vuelta">0</b><i data-rl="vueltas">/3</i></div>
        <div class="rl-map" title="Toca el circuito para ir a esa parte de la canción"><svg viewBox="-6 -6 112 112" aria-hidden="true"><polyline class="rl-road"/><g class="rl-dots"></g></svg></div>
        <div class="rl-letra" data-letra><b data-show="letra"></b><i data-show="letra2"></i></div>
        <div class="rl-pos"><b data-rl="pos">12</b><i>/12</i></div>
        <div class="rl-gauge">
          <svg viewBox="0 0 124 100" aria-hidden="true">
            <defs><linearGradient id="rlGrad" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#c81010"/><stop offset=".6" stop-color="#ff7a10"/><stop offset="1" stop-color="#ffe23a"/></linearGradient></defs>
            <path class="rl-arc0" d="${RL_VEL}"/><path class="rl-arc" d="${RL_VEL}"/><polygon class="rl-aguja" points="-5,-9 5,-9 0,2"/>
          </svg>
          <div class="rl-nitro" title="Nitro: se enciende solo con los golpes fuertes de la música"><span class="rl-lata"></span><b data-rl="nitro">1</b></div>
          <div class="rl-gear"><b data-rl="marcha">1</b></div>
          <div class="rl-speed"><b data-rl="vel">0</b><small>MPH</small></div>
        </div>
      </div>
    </div>
    <div class="rl-banner" aria-hidden="true"><b></b></div>
  </div>
  <footer class="rl-deck">
    <div class="rl-title"><span data-marquee><span></span></span><em data-show="time2"></em></div>
    <div class="rl-seek"><input type="range" class="rng" data-ctl="seek" min="0" max="1000" value="0" aria-label="Progreso"></div>
    <nav class="rl-nav">
      ${T('go:now', 'CARRERA', 'rl-tab', 'Carrera')}${T('go:list', 'BIBLIOTECA', 'rl-tab', 'Biblioteca')}${T('go:eq', 'ECUALIZADOR', 'rl-tab', 'Ecualizador')}${T('go:video', 'VIDEOS', 'rl-tab', 'Videos')}${T('go:opt', 'OPCIONES', 'rl-tab', 'Opciones')}
    </nav>
    <div class="rl-pad">
      <div class="rl-c">${B('prev', 'prev', 'rl-cb', 'Anterior')}${B('next', 'next', 'rl-cb', 'Siguiente')}${B('shuffle', 'shuf', 'rl-cb', 'Aleatorio')}${B('repeat', 'rep', 'rl-cb', 'Repetir')}</div>
      ${B('stop', 'stop', 'rl-bb', 'Detener')}${B('play', 'play', 'rl-ab', 'Reproducir')}
      <div class="rl-side">${B('open', 'folder', 'rl-sb', 'Abrir archivos')}${B('eject', 'eject', 'rl-sb', 'Expulsar canción')}${B('full', 'full', 'rl-sb', 'Pantalla completa')}<input type="range" class="rng rl-vol" data-ctl="vol" min="0" max="100" aria-label="Volumen" title="Volumen"></div>
    </div>
  </footer>
</div>`,
  mini: `
<div class="rlm" data-grab>
  <div class="rl-pos rlm-pos"><b data-rl="pos">12</b><i>/12</i></div>
  <div class="rlm-mid"><div class="rl-title"><span data-marquee><span></span></span><em data-show="time2"></em></div></div>
  <div class="rlm-ctl">${B('prev', 'prev', 'rl-cb', 'Anterior')}${B('play', 'play', 'rl-ab', 'Reproducir')}${B('next', 'next', 'rl-cb', 'Siguiente')}${B('normal', 'restore', 'rl-cap', 'Volver')}</div>
</div>`,
  init(el) {
    const svg = el.querySelector('.rl-map svg'), road = el.querySelector('.rl-road'), dots = el.querySelector('.rl-dots');
    const arc = el.querySelector('.rl-arc'), aguja = el.querySelector('.rl-aguja'), largo = arc.getTotalLength();
    arc.style.strokeDasharray = largo;
    let trazoListo = false, vel = 0, pts = [];
    const ns = 'http://www.w3.org/2000/svg';
    for (let i = 0; i < 12; i++) { const c = document.createElementNS(ns, 'circle'); c.setAttribute('r', i === 11 ? 4.6 : 3.4); c.setAttribute('class', i === 11 ? 'yo' : ''); dots.appendChild(c); }
    svg.addEventListener('click', e => {
      if (!pts.length) return;
      const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; const q = p.matrixTransform(svg.getScreenCTM().inverse());
      let m = 0, d = 1e9; pts.forEach((r, i) => { const dd = (r[0] - q.x) ** 2 + (r[1] - q.y) ** 2; if (dd < d) { d = dd; m = i; } });
      // el mapa es una vuelta; se va a la misma parte de la vuelta en curso
      const n = Player.now(), f = n.dur ? n.pos / n.dur : 0, nv = (Scenes.carrera && Scenes.carrera.vueltas) || 3, v = Math.min(nv - 1, Math.floor(f * nv));
      Player.seekFrac(Math.min(.99, (v + m / pts.length) / nv));
    });
    const p2 = n => String(Math.floor(n)).padStart(2, '0');
    let ultAviso = 0, ultPos = 12, ultIdx = -1;
    cancelAnimationFrame(SKINS.rally._raf);
    const tick = () => {
      if (root.dataset.theme !== 'rally') return;
      SKINS.rally._raf = requestAnimationFrame(tick);
      const n = Player.now(), car = window.Scenes && setting('scene') === 'rally' ? Scenes.carrera : null, a = Vis.audio || { level: 0, pulse: 0 };
      const ok = car && car.trazo && car.puntos;
      if (ok && !trazoListo && car.trazo.length) { pts = car.trazo.map(([x, y]) => [x * 100, y * 100]); road.setAttribute('points', pts.map(p => p.join(',')).join(' ')); trazoListo = true; }
      if (ok) dots.querySelectorAll('circle').forEach((c, i) => { const p = car.puntos[i]; if (!p) return; c.setAttribute('cx', (p.x * 100).toFixed(1)); c.setAttribute('cy', (p.y * 100).toFixed(1)); });
      const t = ok ? car.tiempo : (n.pos || 0);
      vel += ((ok ? car.vel : n.playing ? 60 + a.level * 80 : 0) - vel) * .2;
      const txt = {
        tiempo: `${Math.floor(t / 60)}'${p2(t % 60)}"${p2((t * 100) % 100)}`,
        vuelta: String(ok ? (car.tiempo > 0 ? car.vuelta : 0) : Math.min(3, Math.floor((n.dur ? n.pos / n.dur : 0) * 3) + 1)),
        pos: String(ok ? car.pos : 12), vel: String(Math.round(vel)), nitro: String(ok ? car.nitro : 0),
        marcha: String(ok ? car.marcha : 1), vueltas: '/' + (ok ? car.vueltas : 3), cash: '$' + (ok ? car.cash : 0).toLocaleString('en-US')
      };
      document.querySelectorAll('[data-rl]').forEach(x => { const k = x.dataset.rl; if (txt[k] != null && x.textContent !== txt[k]) x.textContent = txt[k]; });
      const k = Math.min(1, vel / 160);
      arc.style.strokeDashoffset = largo * (1 - k);
      const pt = arc.getPointAtLength(largo * k); aguja.setAttribute('transform', `translate(${pt.x.toFixed(1)},${(pt.y - 8).toFixed(1)})`);
      el.querySelector('.rl-gauge').classList.toggle('nitro', !!(ok && car.enNitro));
      // posición: cuando subes de lugar, el número brinca
      const pe = el.querySelector('.rl-pos');
      if (ok && car.pos < ultPos && ultIdx === n.index) { pe.classList.remove('sube'); void pe.offsetWidth; pe.classList.add('sube'); }
      if (ok) { ultPos = car.pos; ultIdx = n.index; }
      // letreros grandes: cuenta regresiva, vueltas, nitro, dinero y meta
      let aviso = '', tipo = '';
      if (ok && n.playing !== false) {
        if (car.cuenta) { aviso = car.cuenta; tipo = car.cuenta === 'GO!' ? 'go' : 'cuenta'; }
        else if (car.final) { aviso = car.pos === 1 ? '¡GANASTE!' : 'META'; tipo = 'meta'; }
        else if (car.avisoN !== ultAviso && car.aviso) { SKINS.rally._av = { txt: car.aviso, k: car.avisoK, t: performance.now() }; }
        if (!aviso && car.vuelta > 1 && car.prog != null) {
          const fl = car.prog * car.vueltas - (car.vuelta - 1);
          if (fl >= 0 && fl < .025) { aviso = car.vuelta === car.vueltas ? 'ÚLTIMA VUELTA' : 'VUELTA ' + car.vuelta; tipo = 'vuelta'; }
        }
        ultAviso = car.avisoN;
        const av = SKINS.rally._av;
        if (!aviso && av && performance.now() - av.t < 1500) { aviso = av.txt; tipo = av.k; }
      }
      const ban = el.querySelector('.rl-banner');
      if (ban.dataset.t !== aviso) { ban.dataset.t = aviso; ban.dataset.k = tipo; ban.firstChild.textContent = aviso; ban.classList.remove('on'); if (aviso) { void ban.offsetWidth; ban.classList.add('on'); } }
    };
    SKINS.rally._raf = requestAnimationFrame(tick);
  }
};

/* ───────────────────────────── Héroes de Guitarra: escenario de rock con púas de metal ─────────────────────────────
   El fondo es el diseño de la autora (img/heroes-fondo.webp, sin textos); encima van los controles reales en su lugar exacto.
   Las medidas están en % del diseño original (1672×941) para que escale igual al maximizar. */
SKINS.heroes = {
  name: 'Héroes de Guitarra', drawer: 'right', card: 'linear-gradient(135deg,#120606 0 30%,#b3120c 30% 55%,#1b1414 55%)',
  html: `
<div class="gh" data-grab>
  <div class="gh-caps">${B('mini', 'mini', 'gh-cap', 'Miniatura')}${B('min', 'minus', 'gh-cap', 'Minimizar')}${B('close', 'x', 'gh-cap x', 'Cerrar')}</div>
  <div class="gh-pantalla" data-act="escenario" title="Clic: visualizador en grande (otro clic lo regresa)">${SCR('gh-scr', 'data-scene="concierto" data-over="no" data-letras="no" data-vis-type="barras" data-vis-n="18" data-vis-colors="#2bd14a|#f2d022|#ff2a1c"')}<i class="gh-perno a"></i><i class="gh-perno b"></i><i class="gh-perno c"></i><i class="gh-perno d"></i></div>
  <div class="gh-art"><img data-art alt=""></div>
  <div class="gh-tt" data-marquee="title"><span></span></div>
  <div class="gh-ar" data-show="artist"></div>
  <div class="gh-al" data-show="album"></div>
  <div class="gh-time"><span data-show="time"></span> / <span data-show="dur"></span></div>
  <div class="gh-seek" data-bar="seek" data-act="seekclick" title="Adelantar / regresar"><i></i></div>
  ${B('shuffle', '', 'gh-pua gh-shuf', 'Aleatorio')}${B('prev', '', 'gh-pua gh-prev', 'Anterior')}${B('play', 'play', 'gh-pua gh-play', 'Reproducir')}${B('next', '', 'gh-pua gh-next', 'Siguiente')}${B('repeat', '', 'gh-pua gh-rep', 'Repetir')}
  <div class="gh-util">
    ${B('stop', 'stop', 'gh-u', 'Detener')}${B('eject', 'eject', 'gh-u', 'Expulsar canción')}${B('go:sp', 'spotify', 'gh-u', 'Spotify')}${B('go:opt', 'gear', 'gh-u', 'Opciones')}${B('full', 'full', 'gh-u', 'Visualizador a pantalla completa')}
    <span class="gh-vol">${B('mute', 'vol', 'gh-u', 'Silencio')}<input type="range" class="rng" data-ctl="vol" min="0" max="100" aria-label="Volumen"></span>
  </div>
  ${B('go:list', '', 'gh-menu', 'Menú: biblioteca y lista')}${B('go:eq', '', 'gh-eq', 'Ecualizador')}
</div>`
};

/* ───────────────────────── Temas que se estiran (como DJ Xtreme y Simple) ─────────────────────────
   Al maximizar (o estirar con la agarradera) llenan la pantalla y se reacomodan por dentro,
   cada uno con su propio estilo. En tamaño normal se ven igual que siempre. */
const TEMAS_FLEX = {
  winamp: ['wa', 550, 715], xp: ['xpw', 780, 540], vista: ['vs', 820, 540], win8: ['w8', 840, 428], win98: ['w98', 520, 222],
  win10: ['w10', 880, 560], win11: ['w11', 600, 260], mac9: ['m9', 520, 195], aqua: ['aq', 820, 540], linux: ['lx', 660, 282],
  switch: ['sw', 880, 390], ps1: ['ps', 780, 426], terminal: ['tm', 760, 500], tubo: ['tg', 780, 556], tuboalter: ['tg', 780, 556], rally: ['rl', 760, 638]
};
(() => {
  let css = '';
  for (const [k, [cls, w, h]] of Object.entries(TEMAS_FLEX)) {
    const S = SKINS[k]; if (!S) continue;
    Object.assign(S, { flexible: true, w, h, minW: w, minH: h });
    // el ancho sigue a la ventana siempre; el alto sólo al estirar (en tamaño normal cada tema conserva su altura natural, p. ej. Winamp sin ecualizador)
    css += `[data-theme="${k}"] .${cls}{width:var(--fw,${w}px)!important;box-sizing:border-box}\n[data-estirado="1"][data-theme="${k}"] .${cls}{height:var(--fh,${h}px)!important}\n`;
  }
  const st = document.createElement('style'); st.id = 'temas-flex'; st.textContent = css; document.head.append(st);
})();
