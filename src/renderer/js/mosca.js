'use strict';
/* =============================================================================
   Modo Mosca: el lado de la ventana del cerebro de mosca.
   Arranca el worker (js/mosca-worker.js), le pasa lo que "siente" de la
   música, le pregunta qué canción le "huele" mejor, le da premios o castigos
   (dopamina) y dibuja sus neuronas encendiéndose.
   Lo que aprende se guarda (ajuste moscaPesos) para la próxima vez.
============================================================================= */
const Mosca = (() => {
  let w = null, info = null, est = null, brillo = null, pedidoN = 0, ultGuardar = 0, versionB = 0;
  const pendientes = new Map();
  const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192)); return btoa(s); };
  const deB64 = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };

  function activar(on) {
    if (on && !w) {
      w = new Worker('js/mosca-worker.js');
      w.onmessage = e => recibir(e.data);
      w.onerror = e => console.warn('Mosca:', e.message);
      const g = setting('moscaPesos'), pr = setting('moscaPremios') || {}; if (g) try { w.postMessage({ cmd: 'cargarPesos', q: deB64(g), premios: pr.n || 0, felicidad: pr.f || 0 }); } catch (er) {}
    } else if (!on && w) { guardar(); const ww = w; setTimeout(() => ww.terminate(), 400); w = null; info = null; est = null; brillo = null; pendientes.forEach(p => p([])); pendientes.clear(); }
  }
  function recibir(m) {
    if (m.tipo === 'listo') { info = m; brillo = new Float32Array(m.neuronas); posiciones = null; }
    else if (m.tipo === 'estado') {
      est = m;
      if (brillo) { for (let i = 0; i < m.spk.length; i++) brillo[i] = m.spk[i] ? 1 : brillo[i] * .82; versionB++; }
      if (performance.now() - ultGuardar > 120000) guardar();
    }
    else if (m.tipo === 'olores') { const p = pendientes.get(m.pedido); if (p) { pendientes.delete(m.pedido); p(m.r); } }
    else if (m.tipo === 'pesos') { try { setting('moscaPesos', b64(m.q)); setting('moscaPremios', { n: m.premios, f: +m.felicidad.toFixed(3) }); } catch (e) {} }
  }
  function guardar() { ultGuardar = performance.now(); if (w) w.postMessage({ cmd: 'pesos' }); }
  const rasgos = f => { if (w) w.postMessage({ cmd: 'rasgos', f }); };
  const oler = candidatos => new Promise(res => {
    if (!w || !candidatos.length) return res([]);
    const id = ++pedidoN; pendientes.set(id, res); w.postMessage({ cmd: 'oler', pedido: id, candidatos });
    setTimeout(() => { if (pendientes.has(id)) { pendientes.delete(id); res([]); } }, 3000);
  });
  const premio = (id, valor) => { if (w) w.postMessage({ cmd: 'premio', id, valor }); };
  let fiesta = 0;   /* para la animación del premio */
  const actuo = k => { if (w) w.postMessage({ cmd: 'actuo', k }); };
  const premioTruco = (k, valor) => { if (w) { w.postMessage({ cmd: 'premioTruco', k, valor }); if (valor > 0) fiesta = performance.now(); } };
  const tasa = n => (est && est.tasas[n]) || 0;

  /* ---------- lo que la mosca "quiere" hacer (lo lee el DJ) ---------- */
  function decision() {
    if (!est) return null;
    const p9 = tasa('p9'), mdn = tasa('mdn'), gf = tasa('gf'), acic = tasa('acic'), a = tasa('mbonA'), e = tasa('mbonE');
    return {
      avanzar: Math.max(0, Math.min(1, (p9 - mdn * .6) / 45)),   // P9: caminar hacia adelante → ganas de mezclar ya
      reversa: Math.max(0, Math.min(1, mdn / 35)),                // MDN: reversa → un eco hacia atrás
      escape: Math.max(0, Math.min(1, gf / 3)),                   // Fibra Gigante: escape → un corte en seco
      acicalar: Math.max(0, Math.min(1, acic / 25)),              // acicalarse: aburrimiento → un barrido de filtro
      valencia: (a - e) / Math.max(1, a + e),                     // acercarse o alejarse (lo aprendido)
      suenos: est.suenos || 0, sonando: !!est['soñando'], sorpresa: est.dopa || 0,
      rumbo: est.bulto, rumboK: est.bultoK,                      // la brújula del complejo central
      acecho: Math.max(0, Math.min(1, tasa('lplc2') / 10)),       // LPLC2: algo se acerca → riser antes del drop
      dopamina: Math.max(0, Math.min(1, tasa('pam') / 30)),       // PAM: subidón → bocina en el drop
      giro: Math.max(0, Math.min(1, Math.abs(tasa('giroD') - tasa('giroI')) / 25)),   // giro → flanger
      novedad: Math.max(0, Math.min(1, tasa('kc') / 8)),          // células de Kenyon: algo nuevo → stutter
      trucos: est.trucos ? Array.from(est.trucos, v => Math.min(1, v / 160)) : [],   // ganas de cada truco (lo aprendido + el momento)
      premios: est.premios || 0, felicidad: est.felicidad || 0
    };
  }

  /* ---------- dibujo del cerebro ---------- */
  let posiciones = null, tamano = '';
  const COL = { mem: '#ff9de2', jo: '#ffd23a', retI: '#5fd3ff', retD: '#5fd3ff', lam: '#7fe0ff', lplc2: '#b6f0ff', gf: '#ff4a4a', orn: '#9cff6a', ln: '#5fbf3a', pn: '#c8ff9a', kc: '#d58bff', mbonA: '#4affb4', mbonE: '#ff7aa8', pam: '#ffb03a', ppl1: '#ff6a3a', epg: '#ffffff', penI: '#a8b4ff', penD: '#a8b4ff', trucos: '#ff9628', tiempo: '#7fd0ff', herr: '#ffd23a', p9: '#4affb4', mdn: '#ff7aa8', acic: '#ffd23a', giroI: '#a8b4ff', giroD: '#a8b4ff' };
  function caja(W, H) { const BW = Math.min(W * .62, H * 2.3); return { x0: W - BW - W * .01, BW }; }
  function armar(W, H) {
    const { x0, BW } = caja(W, H);
    const mp = info.mapa, P = new Float32Array(info.neuronas * 2), R = new Float32Array(info.neuronas);
    let s = 7;
    const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    const pon = (n, f, r = 1.3) => { const [a, c] = mp[n]; for (let k = 0; k < c; k++) { const [x, y] = f(k, c); P[(a + k) * 2] = x0 + x * BW; P[(a + k) * 2 + 1] = y * H; R[a + k] = r; } };
    const nube = (cx, cy, rx, ry) => () => { const t = rnd() * 2 * Math.PI, q = Math.sqrt(rnd()); return [cx + Math.cos(t) * rx * q, cy + Math.sin(t) * ry * q]; };
    const arco = (cx, cy, r, a0, a1) => (k, c) => { const t = a0 + (a1 - a0) * (k + .5) / c; return [cx + Math.cos(t) * r, cy + Math.sin(t) * r * (BW / H)]; };
    pon('retI', arco(.2, .5, .16, Math.PI * .7, Math.PI * 1.3), 1.6); pon('retD', arco(.8, .5, .16, -Math.PI * .3, Math.PI * .3), 1.6);
    pon('lam', (k, c) => k < 48 ? arco(.2, .5, .125, Math.PI * .72, Math.PI * 1.28)(k, 48) : arco(.8, .5, .125, -Math.PI * .28, Math.PI * .28)(k - 48, 48), 1.3);
    pon('lplc2', (k) => { const lado = k < 8 ? 0 : 1, j = k % 8; return [lado ? .72 - .02 * (j % 2) : .28 + .02 * (j % 2), .32 + j * .045]; }, 1.8);
    pon('gf', k => [k ? .53 : .47, .82], 2.6);
    pon('orn', k => { const g = Math.floor(k / 10), lado = g < 12 ? 0 : 1, gg = g % 12, cx = (lado ? .585 : .415) + Math.cos(gg) * .035, cy = .74 + Math.sin(gg) * .06; return nube(cx, cy, .012, .025)(); }, 1.3);
    pon('ln', k => nube(k < 12 ? .415 : .585, .74, .05, .09)(), 1.2);
    pon('pn', k => { const lado = k < 36 ? 0 : 1, j = k % 36; return [(lado ? .565 : .435) + (rnd() - .5) * .02, .66 - j * .008]; }, 1.3);
    const anillo = (rr, a0, a1) => (k, c) => { const t = a0 + (a1 - a0) * (k + .5) / c; return [.5 + Math.cos(t) * rr, .3 + Math.sin(t) * rr * BW / H]; };
    pon('tiempo', anillo(.08, 0, Math.PI * 2), 1.3);
    pon('herr', k => [.4 + (k % 12) * .018, .8 + Math.floor(k / 12) * .02], 1.5);
    pon('kc', (k, c) => k < c / 2 ? nube(.36, .22, .07, .13)() : nube(.64, .22, .07, .13)(), .9);
    pon('mbonA', k => [.42 + (k % 4) * .012, .4 + Math.floor(k / 4) * .03], 1.9); pon('mbonE', k => [.548 + (k % 4) * .012, .4 + Math.floor(k / 4) * .03], 1.9);
    pon('pam', k => [.455 + k * .01, .49], 1.7); pon('ppl1', k => [.515 + k * .01, .49], 1.7);
    pon('epg', anillo(.05, 0, Math.PI * 2), 1.9); pon('penI', anillo(.032, 0, Math.PI), 1.4); pon('penD', anillo(.032, Math.PI, Math.PI * 2), 1.4);
    pon('trucos', k => [.35 + (k >> 2) * .0122 + (k & 1) * .004, .875 + ((k >> 1) & 1) * .012], 1.4);
    pon('p9', k => [.44 + k * .02, .93], 2.4); pon('mdn', k => [.49 + k * .02, .93], 2.4); pon('acic', k => [.54 + k * .02, .93], 2.4);
    pon('mem', k => [.35 + (k >> 2) * .0122 + (k & 1) * .004, .835 + ((k >> 1) & 1) * .012], 1.3);
    pon('giroI', () => [.4, .9], 2); pon('giroD', () => [.6, .9], 2);
    const col = new Array(info.neuronas);
    for (const n in mp) { const [a, c] = mp[n]; for (let k = 0; k < c; k++) col[a + k] = COL[n] || '#fff'; }
    return { P, R, col };
  }
  function dibujar(cv) {
    const d = devicePixelRatio || 1, W = Math.max(10, Math.round(cv.clientWidth * d)), H = Math.max(10, Math.round(cv.clientHeight * d));
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const x = cv.getContext('2d');
    const aviso = !w ? 'Modo Mosca apagado' : (!info || !brillo) ? 'Despertando a la mosca…' : '';
    if (aviso) {
      const ka = aviso + W + 'x' + H; if (cv._mk === ka) return; cv._mk = ka;
      x.clearRect(0, 0, W, H); x.fillStyle = 'rgba(255,255,255,.55)'; x.font = `${Math.round(10 * d)}px sans-serif`; x.textAlign = 'center';
      x.fillText(aviso, W / 2, H / 2); return;
    }
    const k = W + 'x' + H;
    if (!posiciones || tamano !== k) { posiciones = armar(W, H); tamano = k; }
    /* sólo se redibuja cuando el cerebro manda un estado nuevo (o cambia el tamaño o hay festejo) */
    const fe0 = performance.now() - fiesta, clave = versionB + '|' + k + '|' + (fe0 < 1400 ? Math.round(fe0 / 33) : -1);
    if (cv._mk === clave) return; cv._mk = clave;
    x.clearRect(0, 0, W, H);
    // silueta del cerebro
    x.strokeStyle = 'rgba(160,190,255,.22)'; x.lineWidth = 1.2 * d; x.fillStyle = 'rgba(90,110,200,.07)';
    const { x0, BW } = caja(W, H), X = v => x0 + v * BW;
    x.beginPath(); x.ellipse(X(.5), H * .5, BW * .21, H * .45, 0, 0, Math.PI * 2); x.fill(); x.stroke();
    x.beginPath(); x.ellipse(X(.17), H * .5, BW * .11, H * .44, 0, 0, Math.PI * 2); x.stroke(); x.beginPath(); x.ellipse(X(.83), H * .5, BW * .11, H * .44, 0, 0, Math.PI * 2); x.stroke();
    const { P, R, col } = posiciones;
    /* agrupadas por color y por 8 niveles de brillo: unas decenas de rellenos en vez de 10,000 cambios de estilo */
    if (!posiciones.ci) { const u = [...new Set(col)], m = new Map(u.map((c, i) => [c, i])); posiciones.colores = u; posiciones.ci = Uint16Array.from(col, c => m.get(c) || 0); }
    const NA = 8, ci = posiciones.ci, cols = posiciones.colores, cubos = new Map();
    const cubo = key => { let p = cubos.get(key); if (!p) { p = new Path2D(); cubos.set(key, p); } return p; };
    for (let i = 0; i < brillo.length; i++) {
      const b = brillo[i], r = R[i] * d, na = Math.min(NA - 1, Math.round(b * (NA - 1)));
      if (b > .6 && r > 1.6 * d) { const p = cubo(ci[i] * 32 + 16 + na); p.moveTo(P[i * 2] + r * 1.7, P[i * 2 + 1]); p.arc(P[i * 2], P[i * 2 + 1], r * 1.7, 0, Math.PI * 2); }
      else cubo(ci[i] * 32 + na).rect(P[i * 2] - r / 2, P[i * 2 + 1] - r / 2, r, r);
    }
    x.globalCompositeOperation = 'lighter';
    for (const [key, p] of cubos) { const na = key % 16; x.globalAlpha = .12 + na / (NA - 1) * .88; x.fillStyle = cols[key >> 5]; x.fill(p); }
    x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
    // la brújula del complejo central
    if (est) {
      const a = est.bulto * Math.PI * 2, cx = X(.5), cy = H * .3, rr = BW * .055 * 1.4;
      x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 1.5 * d; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); x.stroke();
    }
    const fe = performance.now() - fiesta;
    if (fe < 1400) { const k = 1 - fe / 1400; x.fillStyle = `rgba(255,210,58,${k * .9})`; x.font = `bold ${Math.round(14 * d)}px sans-serif`; x.textAlign = 'center'; x.fillText('✨ ¡Premio! ✨', X(.5), H * (.55 - (1 - k) * .2)); x.strokeStyle = `rgba(255,210,58,${k * .6})`; x.lineWidth = 2 * d; x.beginPath(); x.ellipse(X(.5), H * .5, BW * .21 * (1 + (1 - k) * .15), H * .45 * (1 + (1 - k) * .15), 0, 0, Math.PI * 2); x.stroke(); x.textAlign = 'center'; }
    if (H > 120 * d) {
      x.fillStyle = 'rgba(255,255,255,.5)'; x.font = `${Math.round(8.5 * d)}px sans-serif`;
      const et = (t, px, py) => x.fillText(t, X(px), py * H);
      et('ojo', .1, .08); et('ojo', .9, .08); et('cuerpos fungiformes', .5, .06); et('olfato', .5, .62); et('oído', .5, .99);
    }
  }
  /* ---------- ¿en qué parte de la canción mezclar? (lo aprende con premios y castigos) ---------- */
  const PUNTOS = ['inicio', 'mitad', 'final', 'fin'];
  let gustos = null;
  const misGustos = () => { if (!gustos) { gustos = Object.assign({ inicio: -1.4, mitad: -.6, final: .7, fin: .1 }, setting('moscaPuntos') || {}); if (!gustos.v2) { gustos.inicio = Math.min(gustos.inicio, -1.4); gustos.mitad = Math.min(gustos.mitad, -.6); gustos.v2 = 1; }   /* que las canciones no queden cortas */ } return gustos; };
  function elegirPunto() {
    const g = misGustos(), dd = decision() || { avanzar: .5, valencia: 0, rumbo: Math.random() };
    // las ganas de avanzar (P9) la vuelven impaciente; el rumbo de la brújula le da lo espontáneo
    const imp = (dd.avanzar - .5) * .5, ruido = k => Math.sin((dd.rumbo * 6.283) * (k + 1) * 1.7) * .45 + (Math.random() - .5) * .5;
    const val = { inicio: g.inicio + imp, mitad: g.mitad + imp * .5, final: g.final - imp * .3, fin: g.fin - imp };
    const w = PUNTOS.map((k, i) => Math.exp((val[k] + ruido(i)) / .45)), tot = w.reduce((a, b) => a + b, 0);
    let r = Math.random() * tot; for (let i = 0; i < 4; i++) { r -= w[i]; if (r <= 0) return PUNTOS[i]; } return 'final';
  }
  function premioPunto(k, v) { const g = misGustos(); if (!(k in g)) return; g[k] = Math.max(-2, Math.min(2, g[k] + v * .2)); try { setting('moscaPuntos', g); } catch (e) {} }

  /* estilos de mezcla que le han salido bien (también con premios) */
  let gEst = null;
  const gustosEstilo = () => { if (!gEst) gEst = Object.assign({ extender: .45 }, setting('moscaEstilos') || {}); return gEst; };   /* extender: se lo enseñamos con un buen gusto inicial */
  function premioEstilo(k, v) { const g = gustosEstilo(); g[k] = Math.max(-1.5, Math.min(1.5, (g[k] || 0) + v * .15)); try { setting('moscaEstilos', g); } catch (e) {} if (w) w.postMessage({ cmd: 'premio', id: '_', valor: v }); if (v > 0) fiesta = performance.now(); }

  return {
    premioEstilo, get gustosEstilo() { return Object.assign({}, gustosEstilo()); },
    activar, rasgos, oler, premio, actuo, premioTruco, decision, dibujar, guardar, elegirPunto, premioPunto, get gustos() { return Object.assign({}, misGustos()); },
    get activa() { return !!w; }, get listo() { return !!info; },
    get info() { return info ? { neuronas: info.neuronas, sinapsis: info.sinapsis } : null; },
    get estado() { return est; }, tasa
  };
})();
