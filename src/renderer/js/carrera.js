'use strict';
/* =============================================================================
   Tubo GP · cinemáticas de la carrera (sólo en el tema Tubo GP con la Pista de tubos)

   Al terminar la canción:
     1) la pantalla se va a negro suavemente
     2) tabla de resultados: posiciones, tiempos por vuelta y tus estadísticas → «Continuar»
     3) selección de circuito con tarjetas → «¡A correr!»
     4) si la siguiente canción tarda: «En unos instantes comenzará la carrera»
     5) ya sonando: pantalla negra con el título y el artista en neón
     6) entra la carrera y empieza la cuenta regresiva 3-2-1
   Si cambias de canción a mano, sólo aparece el título en neón.
   Al abrir el programa (o tras un Game Over) la pista no se carga: se queda en ESPERA en la
   selección de circuito hasta que eliges una canción. Pausa = carrera congelada con «PAUSA»;
   detener la canción = pantalla negra con «GAME OVER» y de vuelta a la selección.
============================================================================= */
const CarreraFx = window.CarreraFx = (() => {
  let fase = null, el = null, tms = [], esperaHasta = 0, ultClave = null;
  let inicioIdx = -1, inicioPos = 0, elegido = null, datos = null, corriendo = false, quieto = 0, pausaT = 0;
  const vueltas = [[], [], []], registro = [];
  const activo = () => (document.documentElement.dataset.theme === 'tubo' || document.documentElement.dataset.theme === 'tuboalter') && setting('scene') === 'tubo' && setting('cinematica') !== false && !!window.Scenes;
  const limpiar = () => { tms.forEach(clearTimeout); tms = []; };
  const luego = (ms, fn) => { const t = setTimeout(fn, ms); tms.push(t); return t; };
  const p2 = n => String(Math.floor(n)).padStart(2, '0');
  const tiempo = s => `${Math.floor(s / 60)}'${p2(s % 60)}"${p2((s * 100) % 100)}`;

  function host() { return root.dataset.mode === 'full' ? $('full') : document.querySelector('.tg-tv'); }
  function asegurar() {
    if (!el) { el = document.createElement('div'); el.className = 'cfx'; el.addEventListener('click', clic); }
    const h = host(); if (h && el.parentElement !== h) h.append(el);
    // escalar el panel al tamaño disponible (pantalla completa o ventana grande)
    if (h) { const z = Math.max(1, Math.min(2.4, Math.min(h.clientWidth / 780, h.clientHeight / 460))).toFixed(2); if (el.style.zoom !== z) el.style.zoom = z; }
    return el;
  }
  function mostrar(f, html) {
    if (f !== 'lobby') pararMotor();
    fase = f; registro.push(f + '@' + Math.round(performance.now())); asegurar(); el.dataset.f = f; el.innerHTML = html; el.classList.add('on');
  }
  function cerrar() {
    limpiar(); fase = null; pararMotor();
    if (el) { el.classList.add('sale'); setTimeout(() => { if (!fase && el) { el.classList.remove('on', 'sale'); el.innerHTML = ''; el.dataset.f = ''; } }, 900); }
  }

  /* ---------- 1 y 2: fin de la carrera y resultados ---------- */
  function terminar() {
    const n = Player.now(), c = Scenes.carrera;
    // tiempos por vuelta: la canción dividida en tres, más rápida la vuelta en que fuiste más veloz
    const con = vueltas.filter(v => v.length > 3), mm = con.length ? con.reduce((a, v) => a + v.reduce((x, y) => x + y, 0) / v.length, 0) / con.length : 1;
    const media = vueltas.map(v => v.length > 3 ? v.reduce((a, b) => a + b, 0) / v.length : mm);
    const bruto = media.map(v => (n.dur / 3) * Math.min(1.12, Math.max(.88, mm / (v || mm)))), suma = bruto.reduce((a, b) => a + b, 0) || 1;
    const lap = bruto.map(x => x * n.dur / suma), mejor = lap.indexOf(Math.min(...lap));
    datos = {
      titulo: n.title, artista: n.artist, total: n.dur || 0, lap, mejor,
      pos: c ? c.pos : 1, inicio: c ? c.inicio : 8, velMax: c ? Math.round(c.velMax) : 0, turbos: c ? c.turbos : 0, choques: c ? c.choques : 0, robos: c ? c.robos || 0 : 0, robado: c ? c.robado || 0 : 0,
      tabla: c && c.clasificacion ? c.clasificacion() : [], mundo: Scenes.mundo || ''
    };
    vueltas.forEach(v => { v.length = 0; });
    mostrar('fundido', '');
    luego(1000, resultados);
  }
  function resultados() {
    const d = datos, ord = d.pos === 1 ? 'er' : 'º';
    const filas = d.tabla.map((r, i) => `<tr class="${r.yo ? 'yo' : ''}"><td class="cp">${i + 1}</td><td><i class="cnum" style="--c:${r.color}">${r.num}</i></td><td class="cn">${esc(r.nombre)}${r.yo ? ' <b>TÚ</b>' : ''}</td><td class="ct">${i === 0 ? tiempo(d.total) : '+' + Math.max(.01, r.gap - d.tabla[0].gap).toFixed(2)}</td></tr>`).join('');
    mostrar('resultados', `
      <div class="cfx-panel">
        <div class="cfx-h"><b>RESULTADOS</b><span>${esc(d.titulo)}${d.artista ? ' · ' + esc(d.artista) : ''}</span></div>
        <div class="cfx-res">
          <div class="cfx-lugar"><b>${d.pos}</b><i>${ord}</i><small>LUGAR FINAL</small></div>
          <table class="cfx-tabla">${filas}</table>
          <ul class="cfx-stats">
            <li><span>Tiempo total</span><b>${tiempo(d.total)}</b></li>
            ${d.lap.map((t, i) => `<li class="${i === d.mejor ? 'best' : ''}"><span>Vuelta ${i + 1}${i === d.mejor ? ' ★' : ''}</span><b>${tiempo(t)}</b></li>`).join('')}
            <li><span>Velocidad máx.</span><b>${d.velMax} km/h</b></li>
            <li><span>Turbos</span><b>${d.turbos}</b></li>
            <li><span>Remontada</span><b>${d.inicio}º → ${d.pos}º</b></li>
            <li><span>Choques</span><b>${d.choques}</b></li>
            <li><span>Energía robada</span><b>${d.robos} · te robaron ${d.robado}</b></li>
          </ul>
        </div>
        <div class="cfx-pie"><button class="cfx-btn" data-c="continuar"><i class="cfx-a">A</i>CONTINUAR</button><small class="cfx-auto">Sigue solo en <b data-cuenta>10</b> s</small></div>
      </div>`);
    cuenta(10, mapas);
  }

  /* ---------- 3: selección de circuito ---------- */
  function tarjetasMapas() {
    const info = Scenes.MUNDOS_INFO || {}, claves = Object.keys(info), actual = Scenes.mundoClave;
    const fijo = setting('pMundo') && setting('pMundo') !== 'auto' ? setting('pMundo') : null;
    if (!elegido || !info[elegido]) elegido = fijo || claves[(claves.indexOf(actual) + 1) % claves.length] || claves[0];
    return claves.map(k => { const m = info[k]; return `<button class="cfx-mapa${k === elegido ? ' sel' : ''}" data-m="${k}" style="--a:${m.arriba};--h:${m.horizonte};--s:${m.suelo};--l:${m.lampara}"><i class="cfx-vista"${m.img ? ` style="background:url(${m.img}) center/cover"` : ''}>${m.img ? '' : '<u></u>'}</i><b>${esc(m.nombre)}</b><small>${m.noche ? 'NOCHE' : 'DÍA'}</small></button>`; }).join('');
  }
  /* ---------- 0: demostración (al abrir el programa o tras un Game Over) ----------
     Como al principio: el circuito ya cargado y las naves rodando despacio (sin música el ritmo
     del pelotón es bajo). Sólo un letrero discreto; al sonar una canción arranca la carrera. */
  function demo() {
    limpiar(); corriendo = false; elegido = null;
    const hay = (Player.now().count || 0) > 0;
    mostrar('demo', `<div class="cfx-demo"><b>TUBO GP</b><small>${hay ? 'Reproduce una canción para empezar la carrera' : 'Elige una canción en la Biblioteca (2) para empezar'}</small></div>`);
  }
  function salirDemo() {
    const m = Scenes.mundoClave; Scenes.elegirProximo(m); Scenes.arrancar(m); titulo(true);
    if (root.dataset.page && root.dataset.page !== 'now' && typeof go === 'function') go('now');
  }
  /* ---------- espera con tarjetas de circuitos (ya no se usa al abrir) ---------- */
  function lobby() {
    limpiar(); corriendo = false; elegido = null;
    const hay = (Player.now().count || 0) > 0;
    mostrar('lobby', `
      <div class="cfx-panel">
        <div class="cfx-h"><b>CIRCUITOS</b><span>En espera · elige dónde correr</span></div>
        <div class="cfx-mapas">${tarjetasMapas()}</div>
        <div class="cfx-pie"><button class="cfx-btn go" data-c="lobby"><i class="cfx-a">A</i>${hay ? '¡A CORRER!' : 'ELEGIR CANCIÓN'}<span class="cfx-flechas"><i>◀</i><i>▶</i>CIRCUITO</span></button><small class="cfx-auto cfx-lob"><i class="cfx-rueda"></i>${hay ? 'La carrera empieza cuando suene una canción' : 'Elige una canción en la Biblioteca (2) y comenzará la carrera'}</small></div>
      </div>`);
    motorFondo();
    // la pista se arma detrás de la espera (sin dibujarse) para que la carrera arranque al instante
    setTimeout(() => { if (fase === 'lobby' && window.Scenes && Scenes.precargar) Scenes.precargar('tubo', elegido); }, 400);
  }
  /* fondo de la espera: la turbina de una nave girando. Se dibuja en su propio hilo
     (motor-worker.js con OffscreenCanvas), separado de la interfaz, el visualizador y el 3D. */
  let motorW = null, motorObs = null;
  function pararMotor() { if (motorW) { motorW.postMessage({ parar: true }); motorW = null; } if (motorObs) { motorObs.disconnect(); motorObs = null; } }
  function motorFondo() {
    pararMotor();
    const cv = document.createElement('canvas'); cv.className = 'cfx-motor'; el.prepend(cv);
    if (!cv.transferControlToOffscreen || !window.Worker) return;                 // sin soporte: queda el fondo liso
    try {
      const off = cv.transferControlToOffscreen(), w = new Worker('js/motor-worker.js');
      w.postMessage({ canvas: off, w: cv.clientWidth, h: cv.clientHeight, dpr: devicePixelRatio || 1 }, [off]);
      motorW = w;
      motorObs = new ResizeObserver(() => { if (motorW) motorW.postMessage({ tam: true, w: cv.clientWidth, h: cv.clientHeight, dpr: devicePixelRatio || 1 }); });
      motorObs.observe(cv);
    } catch (e) { pararMotor(); }
  }
  function salirLobby() {
    // suena la canción: se carga el circuito elegido detrás del título en neón y arranca la parrilla
    const m = elegido; Scenes.elegirProximo(m); Scenes.arrancar(m); titulo(true);
    if (root.dataset.page && root.dataset.page !== 'now' && typeof go === 'function') go('now');   // si elegiste la canción en la lista, de vuelta a la carrera
  }
  /* ---------- pausa y game over ---------- */
  function pausa() {
    if (fase && fase !== 'reanuda') return;
    limpiar();
    // primero la ruedita (la carrera se detiene detrás del difuminado) y luego el letrero
    mostrar('pausa', `<div class="cfx-pausa"><i class="cfx-rueda"></i><b class="tarde" hidden>PAUSA</b><small hidden>Reproduce la canción para continuar</small></div>`);
    luego(700, () => { if (fase !== 'pausa') return; const r = el.querySelector('.cfx-rueda'); if (r) r.remove(); el.querySelectorAll('.cfx-pausa [hidden]').forEach(x => { x.hidden = false; }); });
  }
  function reanudar() {
    // al volver a reproducir: ruedita mientras la carrera arranca otra vez detrás del difuminado
    limpiar();
    mostrar('reanuda', `<div class="cfx-pausa"><i class="cfx-rueda"></i><small>Reanudando…</small></div>`);
    luego(900, () => { if (fase === 'reanuda') cerrar(); });
  }
  function gameOver() {
    limpiar(); corriendo = false;
    mostrar('gameover', `<div class="cfx-neon cfx-go"><b data-t="GAME OVER">GAME OVER</b><i>Carrera detenida</i></div>`);
    luego(3200, () => { if (fase === 'gameover') demo(); });
  }
  function mapas() {
    elegido = null; const tarjetas = tarjetasMapas();
    mostrar('mapas', `
      <div class="cfx-panel">
        <div class="cfx-h"><b>ELIGE EL CIRCUITO</b><span>Siguiente carrera</span></div>
        <div class="cfx-mapas">${tarjetas}</div>
        <div class="cfx-pie"><button class="cfx-btn go" data-c="correr"><i class="cfx-a">A</i>¡A CORRER!</button><small class="cfx-auto">Empieza en <b data-cuenta>9</b> s</small></div>
        <div class="cfx-espera"><i class="cfx-rueda"></i><b>En unos instantes comenzará la carrera…</b></div>
      </div>`);
    cuenta(9, correr);
  }
  function correr() {
    if (fase !== 'mapas') return;
    limpiar(); fase = 'espera'; el.dataset.f = 'espera';
    el.querySelectorAll('.cfx-btn,.cfx-auto').forEach(x => { x.hidden = true; });
    Scenes.elegirProximo(elegido);
    esperaHasta = performance.now() + 20000;
    Player.siguienteAuto();
    esperar();
  }
  /* ---------- 4: esperar a que la canción suene de verdad ---------- */
  function esperar() {
    if (fase !== 'espera') return;
    const n = Player.now(), e = Engine.el;
    const suena = n.source !== 'local' ? n.playing : (!e.paused && e.readyState >= 3 && e.currentTime > .05);
    if (suena || performance.now() > esperaHasta) return titulo(true);
    el.classList.add('esperando');
    luego(150, esperar);
  }

  /* ---------- 5: título en neón ---------- */
  function titulo(largo) {
    limpiar();
    const n = Player.now(), m = (Scenes.MUNDOS_INFO || {})[elegido || Scenes.mundoClave];
    mostrar('titulo', `
      <div class="cfx-neon">
        <small>${m ? 'CIRCUITO · ' + esc(m.nombre.toUpperCase()) : 'TUBO GP'}</small>
        <b data-t="${esc(n.title)}">${esc(n.title)}</b>
        <i>${esc(n.artist || '')}</i>
      </div>`);
    elegido = null;
    luego(largo ? 3400 : 2600, () => {
      const nn = Player.now(); inicioIdx = nn.index; inicioPos = nn.pos || 0;
      cerrar();
    });
  }

  function botonLobby() {
    if ((Player.now().count || 0) > 0) { if (!Player.now().playing) (Player.play || Player.toggle)(); }
    else if (window.openPanel) openPanel('list');
  }
  /* ---------- contadores, clics y teclado ---------- */
  function cuenta(seg, fin) {
    let s = seg;
    const paso = () => { const b = el && el.querySelector('[data-cuenta]'); if (b) b.textContent = s; if (s-- <= 0) return fin(); luego(1000, paso); };
    paso();
  }
  function clic(e) {
    const m = e.target.closest('[data-m]');
    if (m && (fase === 'mapas' || fase === 'lobby')) { elegido = m.dataset.m; if (window.Scenes && Scenes.precargar) setTimeout(() => Scenes.precargar('tubo', elegido), 60); el.querySelectorAll('.cfx-mapa').forEach(x => x.classList.toggle('sel', x === m)); return; }
    const b = e.target.closest('[data-c]'); if (!b) return;
    if (b.dataset.c === 'continuar' && fase === 'resultados') { limpiar(); mapas(); }
    else if (b.dataset.c === 'correr' && fase === 'mapas') correr();
    else if (b.dataset.c === 'lobby' && fase === 'lobby') botonLobby();
  }
  document.addEventListener('keydown', e => {
    if (!fase || e.target.closest && e.target.closest('input,textarea,select')) return;
    if (root.dataset.mode !== 'full' && root.dataset.page && root.dataset.page !== 'now') return;   // con una lista abierta, las teclas son de la lista
    if (e.key === 'Enter' || e.key === ' ') {
      if (fase === 'resultados') { limpiar(); mapas(); } else if (fase === 'mapas') correr(); else if (fase === 'lobby' || fase === 'demo') botonLobby(); else return;
      e.preventDefault(); e.stopImmediatePropagation();
    } else if ((fase === 'mapas' || fase === 'lobby') && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
      const bs = [...el.querySelectorAll('.cfx-mapa')], i = bs.findIndex(x => x.dataset.m === elegido), j = (i + (e.key === 'ArrowRight' ? 1 : -1) + bs.length) % bs.length;
      elegido = bs[j].dataset.m; bs.forEach(x => x.classList.toggle('sel', x === bs[j])); e.preventDefault(); e.stopImmediatePropagation();
      clearTimeout(SKINS._preT); SKINS._preT = setTimeout(() => { if (window.Scenes && Scenes.precargar) Scenes.precargar('tubo', elegido); }, 350);   // armar el circuito elegido mientras esperas
    }
  }, true);

  /* ---------- vigilancia: canciones cambiadas a mano, cambio de tema, estadísticas ---------- */
  Player.alTerminar = () => {
    if (!activo() || Player.now().source !== 'local' || fase) return false;
    terminar(); return true;
  };
  setInterval(() => {
    const n = Player.now(), clave = n.index + '|' + n.title;
    if (!activo()) {
      if (fase) { const pendiente = fase === 'fundido' || fase === 'resultados' || fase === 'mapas'; limpiar(); fase = null; if (el) { el.classList.remove('on'); el.innerHTML = ''; } if (pendiente) Player.siguienteAuto(); }
      ultClave = clave; return;
    }
    asegurar();
    const st = n.status || '', suena = n.playing;
    // espera: sin canción sonando y sin carrera en curso, la pista no se carga
    if (!fase && !corriendo && !suena) { demo(); ultClave = clave; return; }
    if (fase === 'lobby') { ultClave = clave; if (suena) salirLobby(); return; }
    if (fase === 'demo') { ultClave = clave; if (suena) salirDemo(); return; }
    if (fase === 'titulo' || (!fase && suena)) corriendo = true;
    // pausa: la carrera se congela; detenida: game over
    if (corriendo && (!fase || fase === 'pausa' || fase === 'reanuda')) {
      const alFinal = n.dur && n.pos >= n.dur - .4;
      if (!suena && st === 'En pausa' && !alFinal) { pausaT += .25; if (pausaT >= .5 && (!fase || fase === 'reanuda')) pausa(); }
      else pausaT = 0;
      if (!suena && st === 'Detenido') { quieto += .25; if (quieto >= .75) { gameOver(); ultClave = clave; return; } } else quieto = 0;
      if (suena && fase === 'pausa') reanudar();
    }
    // canción nueva puesta a mano (o la primera): sólo el título en neón
    if (clave !== ultClave) {
      const antes = ultClave; ultClave = clave;
      if (antes !== null && n.playing && (!fase || fase === 'resultados' || fase === 'mapas' || fase === 'fundido')) titulo(false);
    }
    // velocidad por vuelta, para los tiempos de la tabla
    if (!fase && n.playing && n.dur && Scenes.carrera) { const lapI = Math.min(2, Math.floor((n.pos / n.dur) * 3)); vueltas[lapI].push(Scenes.carrera.vel || 1); }
  }, 250);

  return {
    get activa() { return !!fase; },
    /* la interfaz de selección (espera, resultados, circuitos, pausa, game over) trabaja sola:
       mientras está en pantalla, el visualizador y el motor 3D no hacen nada */
    get libre() { if (!activo()) return false; if (fase === 'lobby' || fase === 'resultados' || fase === 'mapas' || fase === 'pausa' || fase === 'gameover') return true; return !fase && !corriendo && !Player.now().playing; },
    get tapa() { return fase === 'resultados' || fase === 'mapas' || fase === 'lobby' || fase === 'gameover' || fase === 'pausa'; },
    inicio: idx => idx === inicioIdx ? inicioPos : 0,
    _terminar: terminar, _fase: () => fase, _registro: () => registro.join(' ')
  };
})();
