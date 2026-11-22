/* =============================================================================
   Modo compacto (miniatura): una forma única para cada tema, todas con volumen.
   Cada diseño trae sus propios estilos en css/minis.css (no dependen de la
   ventana grande del tema, así no se rompen si el tema cambia).
============================================================================= */
(function () {
  const VOL = (cls = '', t = 'Volumen') => `<input type="range" class="rng ${cls}" data-ctl="vol" min="0" max="100" aria-label="${t}" title="${t}">`;
  const SEEK = (cls = '') => `<input type="range" class="rng ${cls}" data-ctl="seek" min="0" max="1000" value="0" aria-label="Progreso">`;
  const BAR = (cls = '') => `<div class="${cls}" data-bar="seek" data-act="seekclick" title="Toca para ir a esa parte"><i></i></div>`;
  const ART = (cls, ph = 'note') => `<div class="scr cover ${cls}"><img data-art alt=""><span class="mn-ph">${ic(ph)}</span></div>`;
  const TIT = (cls = '') => `<span class="${cls}" data-marquee><span></span></span>`;
  const KNOB = (cls, t = 'Volumen (gira)') => `<div class="${cls}" data-knob="vol" title="${t}"><div class="kn"><i></i></div></div>`;
  const M = {};

  /* Winamp: la tira "windowshade" de siempre, con su barrita de volumen */
  M.winamp = `
<div class="wa-shade" data-grab>
  ${T('menu', '≡', 'wa-menu', 'Menú')}
  <div class="wa-sm-ctl">${B('prev', 'prev')}${B('play', 'play')}${B('stop', 'stop')}${B('next', 'next')}</div>
  <div class="wa-sm-t" data-marquee><span></span></div>
  <span class="wa-sm-time" data-show="time2"></span>
  ${VOL('wa-sm-vol')}
  <canvas data-vis data-vis-type="barras" data-vis-n="10" class="wa-sm-vis"></canvas>
  ${B('normal', '', 'wa-c shade', 'Volver')}${B('close', '', 'wa-c x', 'Cerrar')}
</div>`;

  /* Windows XP: cápsula azul Luna con el orbe verde de reproducir saliéndose por la izquierda */
  M.xp = `
<div class="mxp" data-grab>
  ${B('play', 'play', 'mxp-orb', 'Reproducir')}
  <div class="mxp-pill">
    ${ART('mxp-art')}
    <div class="mxp-t">${TIT('mxp-tt')}<small><span data-show="time"></span> · <span data-show="status"></span></small>${SEEK('mxp-seek')}</div>
    <div class="mxp-ctl">${B('prev', 'prev', 'mxp-b', 'Anterior')}${B('stop', 'stop', 'mxp-b', 'Detener')}${B('next', 'next', 'mxp-b', 'Siguiente')}</div>
    <div class="mxp-vol">${ic('vol')}${VOL()}</div>
    <div class="mxp-caps">${B('normal', 'restore', 'mxp-cap', 'Volver')}${B('close', 'x', 'mxp-cap x', 'Cerrar')}</div>
  </div>
</div>`;

  /* Windows Vista: barra de cristal negro con el orbe azul al centro, más alto que la barra */
  M.vista = `
<div class="mvs" data-grab>
  <div class="mvs-bar">
    <div class="mvs-l">${TIT('mvs-tt')}<small data-show="time"></small></div>
    ${B('prev', 'prev', 'mvs-b', 'Anterior')}
    <div class="mvs-hole"></div>
    ${B('next', 'next', 'mvs-b', 'Siguiente')}
    <div class="mvs-r"><span class="mvs-vi">${ic('vol')}</span>${VOL('mvs-vol')}${B('normal', 'restore', 'mvs-cap', 'Volver')}</div>
    ${BAR('mvs-seek')}
  </div>
  ${B('play', 'play', 'mvs-orb', 'Reproducir')}
</div>`;

  /* Windows 7: el círculo de cristal de siempre, ahora con volumen arriba */
  M.win7 = `
<div class="w7m" data-grab>
  <canvas data-vis data-vis-type="circulo" data-vis-r=".34" data-vis-l=".14" data-vis-n="60"></canvas>
  <div class="w7-disc scr cover"><div class="blur"></div><img data-art alt=""><div class="w7-note">${ic('note')}</div></div>
  ${B('play', 'play', 'w7-b w7m-play', 'Reproducir')}${B('prev', 'prev', 'w7-s w7m-prev', 'Anterior')}${B('next', 'next', 'w7-s w7m-next', 'Siguiente')}
  ${B('normal', 'restore', 'w7-s w7m-back', 'Volver')}
  <div class="w7m-vol">${VOL()}</div>
</div>`;

  /* Windows 8: mosaicos planos de colores (Metro) */
  M.win8 = `
<div class="mw8" data-grab>
  <div class="mw8-big">${ART('mw8-art')}<div class="mw8-cap">${TIT('mw8-tt')}<small data-show="artist"></small></div></div>
  <div class="mw8-grid">
    ${B('prev', 'prev', 'mw8-t c1', 'Anterior')}${B('play', 'play', 'mw8-t c2', 'Reproducir')}
    ${B('next', 'next', 'mw8-t c3', 'Siguiente')}${B('normal', 'restore', 'mw8-t c4', 'Volver')}
  </div>
  <div class="mw8-vol"><span>${ic('vol')}</span>${VOL()}<b data-show="vol"></b></div>
  ${BAR('mw8-seek')}
</div>`;

  /* Windows 98: el "Reproductor de CD" clásico con su control de volumen */
  M.win98 = `
<div class="m98" data-grab>
  <header class="m98-tb"><span>${ic('note')}</span><b>Reproductor de CD</b>${B('normal', 'restore', 'm98-cap', 'Volver')}${B('close', 'x', 'm98-cap', 'Cerrar')}</header>
  <div class="m98-body">
    <div class="m98-lcd"><small>[01]</small><b data-show="time2"></b></div>
    <div class="m98-r">
      <div class="m98-combo"><span data-show="title"></span><i>▼</i></div>
      <div class="m98-row">${B('play', 'play', 'm98-b', 'Reproducir')}${B('stop', 'stop', 'm98-b', 'Detener')}${B('prev', 'prev', 'm98-b', 'Anterior')}${B('next', 'next', 'm98-b', 'Siguiente')}</div>
    </div>
  </div>
  <div class="m98-volrow"><span>Volumen:</span>${VOL('m98-vol')}<span class="m98-st" data-show="vol"></span></div>
</div>`;

  /* Windows 10: mosaico cuadrado de Groove con la portada de fondo */
  M.win10 = `
<div class="mw10" data-grab>
  ${ART('mw10-art')}
  <div class="mw10-top">${B('normal', 'restore', 'mw10-cap', 'Volver')}${B('close', 'x', 'mw10-cap x', 'Cerrar')}</div>
  <div class="mw10-low">
    <div class="mw10-t">${TIT('mw10-tt')}<small data-show="artist"></small></div>
    ${BAR('mw10-seek')}
    <div class="mw10-ctl">${B('prev', 'prev', 'mw10-b', 'Anterior')}${B('play', 'play', 'mw10-p', 'Reproducir')}${B('next', 'next', 'mw10-b', 'Siguiente')}</div>
    <div class="mw10-vol">${ic('vol')}${VOL()}</div>
  </div>
</div>`;

  /* Windows 11: píldora de Fluent con portada redondeada */
  M.win11 = `
<div class="w11m" data-grab>
  <div class="scr cover w11m-art"><img data-art alt=""><div class="w11-ph">${ic('note')}</div></div>
  <div class="w11m-t"><b data-marquee="title"><span></span></b><span data-show="artist"></span></div>
  ${B('prev', 'prev', 'w11-s', 'Anterior')}${B('play', 'play', 'w11-play', 'Reproducir')}${B('next', 'next', 'w11-s', 'Siguiente')}
  <div class="w11m-vol">${ic('vol')}${VOL()}</div>
  ${B('normal', 'restore', 'w11-s', 'Volver')}
  <div class="w11m-bar" data-bar="seek"><i></i></div>
</div>`;

  /* Mac OS 9: el reproductor de CD platino, con rayitas en el título y volumen vertical */
  M.mac9 = `
<div class="mm9" data-grab>
  <header class="mm9-tb">${B('close', '', 'mm9-box', 'Cerrar')}<b>Reproductor de CD</b>${B('normal', '', 'mm9-box r', 'Volver')}</header>
  <div class="mm9-body">
    <div class="mm9-lcd"><div class="mm9-row"><small>Pista</small><small>Tiempo</small></div><div class="mm9-row"><b data-show="track"></b><b data-show="time2"></b></div>${TIT('mm9-tt')}</div>
    <div class="mm9-grid">${B('stop', 'stop', 'mm9-b', 'Detener')}${B('play', 'play', 'mm9-b big', 'Reproducir')}${B('prev', 'prev', 'mm9-b', 'Anterior')}${B('next', 'next', 'mm9-b', 'Siguiente')}</div>
    <div class="mm9-vol" title="Volumen">${VOL('v')}<small>Vol</small></div>
  </div>
</div>`;

  /* Mac OS X Aqua: la píldora de metal cepillado de iTunes con su pantallita al centro */
  M.aqua = `
<div class="maq" data-grab>
  <div class="maq-lights">${B('close', '', 'maq-l r', 'Cerrar')}${B('min', '', 'maq-l y', 'Minimizar')}${B('normal', '', 'maq-l g', 'Volver')}</div>
  <div class="maq-ctl">${B('prev', 'prev', 'maq-b', 'Anterior')}${B('play', 'play', 'maq-b big', 'Reproducir')}${B('next', 'next', 'maq-b', 'Siguiente')}</div>
  <div class="maq-lcd">${TIT('maq-tt')}<div class="maq-row"><small data-show="time"></small>${BAR('maq-seek')}<small data-show="remain"></small></div></div>
  <div class="maq-vol"><span>${ic('vol')}</span>${VOL()}</div>
</div>`;

  /* macOS moderno: tarjeta clara con portada y volumen */
  M.mac = `
<div class="mcm" data-grab>
  <div class="scr cover mcm-art"><img data-art alt=""><div class="mc-ph">${ic('note')}</div></div>
  <div class="mcm-r">
    <div class="mcm-t"><b data-marquee="title"><span></span></b><span data-show="artist"></span></div>
    <div class="mcm-ctl">${B('prev', 'prev', 'mc-b', 'Anterior')}${B('play', 'play', 'mc-b', 'Reproducir')}${B('next', 'next', 'mc-b', 'Siguiente')}<span class="grow"></span>${B('normal', 'restore', 'mc-s', 'Volver')}</div>
    <div class="mcm-bar" data-bar="seek"><i></i></div>
    <div class="mcm-vol">${ic('vol')}${VOL()}</div>
  </div>
</div>`;

  /* Linux: widget redondo de GNOME con anillo de progreso alrededor del botón */
  M.linux = `
<div class="mlx" data-grab>
  <div class="mlx-ring" data-bar="seek" data-act="seekclick" title="Progreso"><div class="mlx-hole">${B('play', 'play', 'mlx-p', 'Reproducir')}</div></div>
  <div class="mlx-r">
    <div class="mlx-t">${TIT('mlx-tt')}<small data-show="artist"></small></div>
    <div class="mlx-ctl">${B('prev', 'prev', 'mlx-b', 'Anterior')}${B('next', 'next', 'mlx-b', 'Siguiente')}<span class="mlx-time" data-show="time"></span><span class="grow"></span>${B('normal', 'restore', 'mlx-b', 'Volver')}${B('close', 'x', 'mlx-b', 'Cerrar')}</div>
    <div class="mlx-vol">${ic('vol')}${VOL()}</div>
  </div>
</div>`;

  /* GameCube: un cubito morado con su asa, la tapa redonda con el disco y los botones al frente */
  M.gamecube = `
<div class="mgc" data-grab>
  <div class="mgc-asa"></div>
  <div class="mgc-top">
    <div class="mgc-lid"><canvas data-vis data-vis-type="circulo" data-vis-r=".36" data-vis-l=".14" data-vis-n="40" data-letras="no"></canvas>
      <div class="mgc-disc scr cover"><img data-art alt=""><i></i></div></div>
  </div>
  <div class="mgc-front">
    ${B('prev', 'prev', 'mgc-s', 'Anterior')}${B('play', 'play', 'mgc-a', 'Reproducir')}${B('next', 'next', 'mgc-s', 'Siguiente')}
    <div class="mgc-vol">${VOL()}</div>${B('normal', 'restore', 'mgc-s', 'Volver')}
  </div>
</div>`;

  /* Nintendo Switch: los dos controles a los lados y la pantallita en medio */
  M.switch = `
<div class="msw" data-grab>
  <div class="msw-joy l">${B('vol-', 'minus', 'msw-sm', 'Bajar volumen (−)')}${KNOB('msw-stick')}${B('prev', 'prev', 'msw-dp', 'Anterior')}</div>
  <div class="msw-scr">${TIT('msw-tt')}<small><span data-show="time"></span> / <span data-show="dur"></span></small>${BAR('msw-seek')}<div class="msw-vol">${ic('vol')}${VOL()}</div></div>
  <div class="msw-joy r">${B('vol+', 'add', 'msw-sm', 'Subir volumen (+)')}
    <div class="msw-abxy">${B('next', '', 'x', 'X: Siguiente', ' data-l="X"')}${B('prev', '', 'y', 'Y: Anterior', ' data-l="Y"')}${B('play', '', 'a', 'A: Reproducir', ' data-swap="no" data-l="A"')}${B('stop', '', 'b', 'B: Detener', ' data-l="B"')}</div>
    ${B('normal', 'home', 'msw-home', 'Volver')}</div>
</div>`;

  /* Game Boy: la consolita con su rueda de volumen al costado */
  M.gameboy = `
<div class="mgb" data-grab>
  <div class="mgb-lcd"><div class="mgb-tt" data-marquee><span></span></div><canvas data-vis data-vis-type="matriz" data-vis-n="16" data-vis-colors="#0f380f|#306230|#0f380f" data-letras="no"></canvas>${BAR('mgb-prog')}</div>
  <div class="mgb-ctl">
    <div class="mgb-cruz">${B('prev', '', 'l', 'Anterior')}${B('next', '', 'r', 'Siguiente')}${B('vol+', '', 'u', 'Subir volumen')}${B('vol-', '', 'd', 'Bajar volumen')}</div>
    <div class="mgb-ab">${B('stop', '', 'mgb-btn b', 'B: Detener', ' data-l="B"')}${B('play', '', 'mgb-btn a', 'A: Reproducir', ' data-swap="no" data-l="A"')}</div>
  </div>
  <div class="mgb-pie">${T('normal', 'SELECT', 'mgb-pill', 'Volver')}<span class="mgb-voltxt">VOL <b data-show="vol"></b></span></div>
  <div class="mgb-rueda" title="Volumen">${VOL('v')}</div>
</div>`;

  /* PlayStation: el control con su pantallita, ahora con barra de volumen */
  M.ps1 = `
<div class="psm" data-grab>
  <div class="psm-grip l"><div class="psm-dpad">${B('prev', '', 'l', 'Anterior')}${B('next', '', 'r', 'Siguiente')}${B('vol+', '', 'u', 'Subir volumen')}${B('vol-', '', 'd', 'Bajar volumen')}</div></div>
  <div class="psm-mid"><div class="ps-screen psm-scr"><div class="ps-tt" data-marquee><span></span></div><div class="ps-bar" data-bar="seek"><i></i></div><div class="psm-vol"><small>VOL</small>${VOL()}</div></div>
    <div class="psm-ss">${T('normal', 'SELECT', 'psm-pill', 'Volver')}${T('play', 'START', 'psm-pill', 'Reproducir')}</div></div>
  <div class="psm-grip r"><div class="ps-face psm-face">${B('next', '', 'ps-f ps-tri', '△ Siguiente')}${B('prev', '', 'ps-f ps-sq', '□ Anterior')}${B('play', '', 'ps-f ps-cr', '✕ Reproducir', ' data-swap="no"')}${B('stop', '', 'ps-f ps-ci', '○ Detener')}</div></div>
</div>`;

  /* Terminal: dos renglones de texto, con volumen en ASCII */
  M.terminal = `
<div class="tmm" data-grab>
  <div class="tmm-l"><span data-led="play" class="tmm-st">[▶]</span><span data-marquee class="tmm-t"><span></span></span><span data-show="time"></span></div>
  <div class="tmm-l"><span data-show="asciibar" data-len="18"></span>${T('prev', '[&lt;&lt;]')}${T('play', '[►❚❚]')}${T('next', '[&gt;&gt;]')}${T('vol-', '[-]', '', 'Bajar volumen')}<span>vol <span data-show="vol"></span></span>${T('vol+', '[+]', '', 'Subir volumen')}${T('normal', '[^]', '', 'Volver')}${T('close', '[x]', '', 'Cerrar')}</div>
</div>`;

  /* Cromo 2003: un frijol de cromo con pantalla azul ovalada y perilla de volumen */
  M.cromo = `
<div class="mcr" data-grab>
  ${KNOB('mcr-knob')}
  <div class="mcr-lcd">${TIT('mcr-tt')}<div class="mcr-row"><b data-show="remain"></b><small data-show="vol"></small></div>${BAR('mcr-seek')}</div>
  <div class="mcr-ctl">${B('prev', 'prev', 'mcr-b', 'Anterior')}${B('play', 'play', 'mcr-p', 'Reproducir')}${B('next', 'next', 'mcr-b', 'Siguiente')}</div>
  <div class="mcr-caps">${B('normal', 'restore', 'mcr-c', 'Volver')}${B('close', 'x', 'mcr-c', 'Cerrar')}</div>
</div>`;

  /* Tubo GP y Rally 64: sus barras de carrera, ahora con volumen */
  if (SKINS.tubo && SKINS.tubo.mini) SKINS.tubo.mini = SKINS.tubo.mini.replace(`${B('normal', 'restore', 'tg-cap', 'Volver')}`, `<span class="mn-vol tgm-vol">${ic('vol')}${VOL()}</span>${B('normal', 'restore', 'tg-cap', 'Volver')}`);
  if (SKINS.tuboalter && SKINS.tubo) SKINS.tuboalter.mini = SKINS.tubo.mini;
  if (SKINS.rally && SKINS.rally.mini) SKINS.rally.mini = SKINS.rally.mini.replace(`${B('normal', 'restore', 'rl-cap', 'Volver')}`, `<span class="mn-vol rlm-vol">${ic('vol')}${VOL()}</span>${B('normal', 'restore', 'rl-cap', 'Volver')}`);

  for (const k in M) if (SKINS[k]) SKINS[k].mini = M[k];
})();
