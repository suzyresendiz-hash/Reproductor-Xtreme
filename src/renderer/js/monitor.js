'use strict';
/* =============================================================================
   Monitor de rendimiento en tiempo real (Ctrl+Shift+P o Visualizadores › Ajustes).
   Mide cada cuadro y, cuando hay un congelón, dice dónde se fue el tiempo:
   - en el código del reproductor (qué función, cuánto),
   - en dibujar la escena 3D (lógica o envío a la tarjeta de video),
   - en el proceso principal,
   - o en nada de lo anterior: el programa estaba libre esperando a la tarjeta de video
     o a Windows (otra app usando la GPU, como Spotify animando su portada).
   Se carga antes que todo para poder medir los temporizadores de los demás scripts.
============================================================================= */
const Mon = window.Mon = (() => {
  let on = false, caja = null, tPinta = 0;
  // ---------- temporizadores medidos (lo que corre en la ventana) ----------
  const tareas = [];          // [fin, nombre, ms] de las tareas de más de 8 ms (últimos 10 s)
  const nombreDe = (fn, tipo) => {
    if (fn.__nom) return fn.__nom;
    let n = fn.name;
    if (!n || n === 'anonymous') { const src = String(fn).replace(/\s+/g, ' ').slice(0, 60); n = src; }
    return (fn.__nom = tipo + ' ' + n);
  };
  const anotar = (nom, ini) => {
    const ms = performance.now() - ini;
    if (ms > 8) { tareas.push([performance.now(), nom, ms]); if (tareas.length > 400) tareas.splice(0, 100); }
  };
  const envolver = (fn, tipo) => {
    if (typeof fn !== 'function') return fn;
    return function () { if (!on) return fn.apply(this, arguments); const t = performance.now(); try { return fn.apply(this, arguments); } finally { anotar(nombreDe(fn, tipo), t); } };
  };
  const sI = window.setInterval, sT = window.setTimeout, rAF = window.requestAnimationFrame;
  window.setInterval = function (fn, ms, ...a) { return sI.call(window, envolver(fn, 'cada ' + ms + ' ms:'), ms, ...a); };
  window.setTimeout = function (fn, ms, ...a) { return sT.call(window, envolver(fn, 'temporizador:'), ms, ...a); };
  window.requestAnimationFrame = function (fn) { return rAF.call(window, envolver(fn, 'cuadro:')); };
  function medirFuncion(obj, clave, nombre) {
    const f = obj && obj[clave]; if (typeof f !== 'function' || f.__medida) return;
    const g = function () { if (!on) return f.apply(this, arguments); const t = performance.now(); try { return f.apply(this, arguments); } finally { anotar(nombre, t); } };
    g.__medida = true; obj[clave] = g;
  }

  // ---------- cuadros ----------
  const hist = [];            // intervalos entre cuadros (ms), últimos 3 s
  const congelones = [];      // los últimos 60, con su causa
  let ult = 0, lt = [], principal = { lag: 0, procs: [], avisosSp: 0 }, principalHist = [];
  try { new PerformanceObserver(l => { if (!on) return; for (const e of l.getEntries()) { lt.push([e.startTime, e.duration]); if (lt.length > 200) lt.splice(0, 50); } }).observe({ entryTypes: ['longtask'] }); } catch (e) {}

  function clasificar(t0, t1) {
    const gap = t1 - t0, enGap = ([fin, , ms]) => fin > t0 && fin - ms < t1;
    const mias = tareas.filter(enGap).sort((a, b) => b[2] - a[2]);
    const sumaMias = mias.reduce((s, x) => s + x[2], 0);
    const largas = lt.filter(([s, d]) => s < t1 && s + d > t0).reduce((s, x) => s + x[1], 0);
    const v = window.Vis && Vis._medida || {};
    const lagP = Math.max(principal.lag, ...principalHist.filter(x => x[0] > t0 - 1200 && x[0] < t1 + 1200).map(x => x[1]));
    let causa, detalle = '';
    if (sumaMias > gap * .5) {
      const top = mias[0];
      if (/^cuadro:/.test(top[1]) && v.upd + v.dib > top[2] * .5) {
        causa = v.dib > v.upd ? 'Dibujar la escena 3D (enviar el cuadro a la tarjeta de video)' : 'Lógica de la escena 3D (física, cámara, efectos)';
        detalle = `lógica ${v.upd.toFixed(0)} ms · dibujo ${v.dib.toFixed(0)} ms · resto ${(top[2] - v.upd - v.dib).toFixed(0)} ms`;
      } else causa = 'Código del reproductor';
      if (/^cuadro:/.test(top[1])) detalle += (detalle ? ' · ' : '') + desglose(v);
      detalle += (detalle ? ' · ' : '') + mias.slice(0, 3).map(x => `${x[1].slice(0, 70)} (${x[2].toFixed(0)} ms)`).join(' | ');
    } else if (lagP > gap * .5) {
      causa = 'Proceso principal ocupado (la ventana transparente espera a que entregue el cuadro)';
      detalle = `retraso del proceso principal ${lagP.toFixed(0)} ms`;
    } else {
      // el código del reproductor casi no tardó: la ventana esperaba a la tarjeta de video para entregar el cuadro
      const gpu = (principal.procs || []).find(p => p.tipo === 'GPU'), gpuTxt = gpu ? ` · el proceso de video del reproductor iba al ${gpu.cpu}% de CPU` : '';
      const sp = estadoAhora();
      causa = 'Esperando a la tarjeta de video (el código del reproductor estaba libre)';
      detalle = `código ${sumaMias.toFixed(0)} ms de ${gap.toFixed(0)} ms${largas > gap * .5 ? ' · la ventana se quedó esperando al entregar el cuadro' : ''}${gpuTxt}` +
        (sp.fuente === 'spotify' && sp.suena ? ' · Spotify está sonando: su app también usa la tarjeta (Canvas, animaciones)' : '');
    }
    return { causa, detalle };
  }
  const desglose = v => `pasos del cuadro: sonido ${(v.muestra || 0).toFixed(0)} · espectros 2D ${(v.dosD || 0).toFixed(0)} · medir ${(v.fit || 0).toFixed(0)} · escena ${(v.render || 0).toFixed(0)} (lógica ${(v.upd || 0).toFixed(0)}, dibujo ${(v.dib || 0).toFixed(0)}) · colocar ${(v.montar || 0).toFixed(0)} · letra ${(v.sub || 0).toFixed(0)} ms`;
  function estadoAhora() {
    let n = {}; try { n = Player.now(); } catch (e) {}
    const sc = (window.setting && setting('scene')) || '';
    const info = (() => { try { return window.Scenes && !Scenes.stub && Scenes._info ? Scenes._info() : null; } catch (e) { return null; } })();
    return {
      fuente: n.source || '', suena: !!n.playing, cancion: (n.title || '').slice(0, 40),
      captura: !!(window.Engine && Engine.loopActive), escena: sc, letra: (() => { try { const L = window.Letras && Letras.ahora(); return !!(L && (L.txt || L.sig)); } catch (e) { return false; } })(),
      res: info ? `${info.w || '?'}x${info.h || '?'}${info.escala && info.escala !== 1 ? ' (resolución ÷' + info.escala + ')' : ''}${info.rescate ? ' · MODO RESCATE' : ''}` : '', llamadas: info ? info.llamadas : '', mallas: info ? info.mallas : ''
    };
  }
  function cuadro(t) {
    rAF.call(window, cuadro);
    if (!on) { ult = 0; return; }
    if (ult) {
      const d = t - ult; hist.push([t, d]);
      while (hist.length && hist[0][0] < t - 3000) hist.shift();
      if (d > 150) {
        const c = clasificar(ult, t), e = estadoAhora();
        congelones.push(Object.assign({ hora: new Date().toLocaleTimeString(), ms: Math.round(d) }, c, e));
        if (congelones.length > 60) congelones.shift();
      }
    }
    ult = t;
    if (t - tPinta > 500) { tPinta = t; pintar(); }
  }
  rAF.call(window, cuadro);

  // ---------- en pantalla ----------
  function resumen() {
    const ds = hist.map(x => x[1]), n = ds.length;
    const fps = n ? Math.round(n / ((hist[n - 1][0] - hist[0][0] + ds[0]) / 1000)) : 0;
    const peor = n ? Math.max(...ds) : 0, prom = n ? ds.reduce((a, b) => a + b, 0) / n : 0;
    const v = window.Vis && Vis._medida || {};
    let heap = ''; try { heap = Math.round(performance.memory.usedJSHeapSize / 1048576) + ' MB'; } catch (e) {}
    return { fps, peor: Math.round(peor), prom: prom.toFixed(1), v, heap };
  }
  function pintar() {
    if (!caja) return;
    const r = resumen(), e = estadoAhora(), v = r.v;
    const procs = principal.procs.map(p => `${p.tipo === 'Browser' ? 'Principal' : p.tipo === 'GPU' ? 'Proceso de video' : p.tipo === 'Tab' ? 'Ventana' : p.tipo} ${p.cpu}% · ${p.memMB} MB`).join('\n  ');
    const u = congelones[congelones.length - 1];
    caja.querySelector('pre').textContent =
`Cuadros por segundo  ${r.fps}   (promedio ${r.prom} ms · peor ${r.peor} ms)
Cuadro del visualizador  ${(v.js || 0).toFixed(1)} ms
  ${desglose(v)}
Escena  ${e.escena}${e.res ? ' · ' + e.res : ''}${e.llamadas !== '' ? ' · llamadas ' + e.llamadas : ''}${e.mallas !== '' ? ' · mallas ' + e.mallas : ''}
Música  ${e.fuente === 'spotify' ? 'Spotify' : 'tus archivos'} · ${e.suena ? 'sonando' : 'en pausa'}${e.fuente === 'spotify' ? ' · captura de sonido ' + (e.captura ? 'activa' : 'apagada' + (window.Engine && Engine.loopError ? ' (' + Engine.loopError + ')' : '')) + ' · avisos ' + principal.avisosSp + '/s' : ''}
Memoria de la ventana (JS)  ${r.heap}
Proceso principal  retraso ${principal.lag} ms
  ${procs || '(midiendo…)'}
Congelones  ${congelones.length}${u ? `   último: ${u.ms} ms a las ${u.hora}\n  → ${u.causa}\n    ${u.detalle}` : ''}`;
  }
  function informe() {
    const r = resumen();
    const l = [`Reproductor Xtreme · informe de rendimiento · ${new Date().toLocaleString()}`, '', `Ahora: ${r.fps} cuadros/s, peor cuadro ${r.peor} ms`, ''];
    l.push('Procesos:'); principal.procs.forEach(p => l.push(`  ${p.tipo}: CPU ${p.cpu}% · ${p.memMB} MB`)); l.push('');
    l.push(`Congelones registrados: ${congelones.length}`);
    congelones.forEach(c => l.push(`- ${c.hora} · ${c.ms} ms · ${c.causa}\n    ${c.detalle}\n    música: ${c.fuente} ${c.suena ? 'sonando' : 'en pausa'}${c.fuente === 'spotify' ? ', captura ' + (c.captura ? 'activa' : 'apagada') : ''}${c.letra ? ' · con letra en pantalla' : ''} · escena ${c.escena} ${c.res}`));
    // resumen por causa
    const porCausa = {}; congelones.forEach(c => { porCausa[c.causa] = (porCausa[c.causa] || 0) + 1; });
    l.push('', 'Por causa:'); Object.entries(porCausa).sort((a, b) => b[1] - a[1]).forEach(([k, n]) => l.push(`  ${n} × ${k}`));
    return l.join('\n');
  }
  function crearCaja() {
    caja = document.createElement('div'); caja.id = 'monitor';
    caja.innerHTML = '<div class="mon-h"><b>Monitor de rendimiento</b><button data-m="guardar">Guardar informe</button><button data-m="limpiar">Limpiar</button><button data-m="x" title="Cerrar (Ctrl+Shift+P)">✕</button></div><pre></pre>';
    caja.addEventListener('click', async ev => {
      const b = ev.target.closest('button'); if (!b) return;
      if (b.dataset.m === 'x') activar(false);
      if (b.dataset.m === 'limpiar') { congelones.length = 0; pintar(); }
      if (b.dataset.m === 'guardar') {
        const txt = informe();
        let r = null; try { r = window.xp && xp.diag ? await xp.diag.guardar(txt) : null; } catch (e) {}
        if (window.toast) toast(r && r.ok ? 'Informe guardado en el Escritorio' : 'No se pudo guardar; se copió al portapapeles');
        if (!r || !r.ok) try { await navigator.clipboard.writeText(txt); } catch (e) {}
      }
    });
    document.body.append(caja);
  }
  function activar(v) {
    on = !!v; if (window.setting) setting('monitor', on);
    try { window.xp && xp.diag && xp.diag.activar(on); } catch (e) {}
    if (on) { if (!caja) crearCaja(); caja.hidden = false; pintar(); } else if (caja) caja.hidden = true;
    const c = document.getElementById('monitorChk'); if (c) c.checked = on;
  }
  try { window.xp && xp.diag && xp.diag.onMain(d => { principal = d; principalHist.push([performance.now(), d.lag]); if (principalHist.length > 30) principalHist.shift(); }); } catch (e) {}
  document.addEventListener('keydown', e => { if (e.ctrlKey && e.shiftKey && (e.key === 'P' || e.key === 'p')) { e.preventDefault(); e.stopImmediatePropagation(); activar(!on); } });
  return {
    activar, get on() { return on; }, informe, medirFuncion,
    iniciar() {   // cuando ya existen Player y los ajustes
      medirFuncion(window.Player, 'onSpotify', 'aviso de Spotify (estado nuevo)');
      if (window.App && App.emit && !App.emit.__medida) { const em = App.emit; App.emit = function (ev) { if (!on) return em.apply(this, arguments); const t = performance.now(); try { return em.apply(this, arguments); } finally { anotar('evento ' + ev, t); } }; App.emit.__medida = true; }
      if (window.setting && setting('monitor')) activar(true);
    }
  };
})();
