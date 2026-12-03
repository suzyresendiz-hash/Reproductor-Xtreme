/* AutoMix: el DJ Mosca completo en un solo botón, para todos los temas menos el del DJ.
   La mosca mezcla tu lista con el mismo motor y el mismo cerebro del tema DJ, sin su pantalla. */
const AutoMix = (() => {
  let box = null, btn = null, ya = null, globo = null, quiere = false, ocupado = false, ultAviso = 0, globoT = 0;
  const pos = () => Object.assign({ x: 1, y: .62 }, setting('automixPos') || {});

  function crear() {
    box = document.createElement('div'); box.id = 'automix';
    box.innerHTML = `<div class="am-globo" hidden></div>
      <button class="am-mosca" aria-pressed="false" title="AutoMix: la mosca DJ mezcla tu música (clic para prender/apagar · arrastra para moverla)">
        <img class="am-off" src="img/automix-off.png" alt="AutoMix" draggable="false"><img class="am-on" src="img/automix-on.png" alt="" draggable="false"><img class="am-anim" alt="" draggable="false" hidden>
      </button>
      <button class="am-ya" title="Mezclar ahora: la mosca mete la siguiente canción ya" hidden>Mezclar ahora</button>`;
    $('stage').append(box);
    btn = box.querySelector('.am-mosca'); ya = box.querySelector('.am-ya'); globo = box.querySelector('.am-globo');
    ya.addEventListener('click', () => { if (DJ.activo && DJ.solo) DJ.mezclarAhora(); });
    arrastrable();
    /* al pasar encima, la mosca se anima (azul o negra según esté apagada o prendida) */
    const anim = box.querySelector('.am-anim');
    const animar = () => { anim.src = btn.getAttribute('aria-pressed') === 'true' ? 'img/automix-on-anim.webp' : 'img/automix-off-anim.webp'; anim.hidden = false; btn.classList.add('am-hover'); };
    btn.addEventListener('pointerenter', animar);
    btn.addEventListener('pointerleave', () => { anim.hidden = true; anim.removeAttribute('src'); btn.classList.remove('am-hover'); });
    btn.addEventListener('am-cambio', () => { if (btn.classList.contains('am-hover')) animar(); });
    new ResizeObserver(colocar).observe($('skin'));
    App.on('change', pintar);
    setInterval(() => { pintar(); avisos(); }, 250);
  }

  /* arrastrar la mosca a otro lugar del tema; un clic sin moverse la prende o la apaga */
  function arrastrable() {
    let a = null;
    btn.addEventListener('pointerdown', e => {
      if (e.button > 0) return; e.stopPropagation();
      try { btn.setPointerCapture(e.pointerId); } catch (er) {}
      a = { x0: e.clientX, y0: e.clientY, l0: box.offsetLeft, t0: box.offsetTop, movio: false };
    });
    btn.addEventListener('pointermove', e => {
      if (!a) return;
      const dx = e.clientX - a.x0, dy = e.clientY - a.y0;
      if (!a.movio && Math.hypot(dx, dy) < 5) return;
      a.movio = true; box.classList.add('am-arrastre');
      const r = zona(); if (!r) return;
      const l = Math.max(r.l, Math.min(r.l + r.w - box.offsetWidth, a.l0 + dx)), t = Math.max(r.t, Math.min(r.t + r.h - box.offsetHeight, a.t0 + dy));
      box.style.left = l + 'px'; box.style.top = t + 'px';
    });
    const soltar = () => {
      if (!a) return; const movio = a.movio; a = null; box.classList.remove('am-arrastre');
      if (!movio) { alternar(); return; }
      const r = zona(); if (!r) return;
      const fx = r.w > box.offsetWidth ? (box.offsetLeft - r.l) / (r.w - box.offsetWidth) : 1, fy = r.h > box.offsetHeight ? (box.offsetTop - r.t) / (r.h - box.offsetHeight) : 1;
      setting('automixPos', { x: +Math.max(0, Math.min(1, fx)).toFixed(3), y: +Math.max(0, Math.min(1, fy)).toFixed(3) });
    };
    btn.addEventListener('pointerup', soltar); btn.addEventListener('pointercancel', () => { a = null; box.classList.remove('am-arrastre'); });
  }
  /* el área del tema dentro del escenario (en px del escenario) */
  function zona() {
    const sk = $('skin'), st = $('stage'); if (!sk || !st) return null;
    const a = (sk.firstElementChild || sk).getBoundingClientRect(), b = st.getBoundingClientRect();
    if (!a.width || !a.height) return null;
    return { l: a.left - b.left, t: a.top - b.top, w: a.width, h: a.height };
  }
  function colocar() {
    if (!box || box.classList.contains('am-arrastre')) return;
    const r = zona(); if (!r) return;
    const p = pos(), w = box.offsetWidth, h = box.offsetHeight;
    box.style.left = Math.round(r.l + Math.max(0, r.w - w) * p.x) + 'px';
    box.style.top = Math.round(r.t + Math.max(0, r.h - h) * p.y) + 'px';
  }

  async function alternar() {
    if (ocupado) return;
    const on = !(DJ.activo && DJ.solo);
    if (on && Player.source === 'spotify') { toast('AutoMix mezcla tu música local: elige canciones de «Mi música»'); return; }
    if (on && !Player.lista.length) { toast('Agrega canciones a la lista y la mosca las mezcla'); return; }
    ocupado = true; box.classList.add('am-cargando');
    try {
      quiere = on;
      await DJ.automix(on);
      if (on) {
        toast('🪰 AutoMix encendido: la mosca DJ mezcla tu música');
        if (!DJ.sonando) await esperarYTocar();
      } else toast('AutoMix apagado');
    } catch (e) { console.warn('AutoMix:', e); quiere = false; }
    ocupado = false; box.classList.remove('am-cargando'); pintar();
  }
  /* si no sonaba nada, arranca con la canción elegida (o la primera) */
  async function esperarYTocar() {
    const t0 = performance.now();
    while (performance.now() - t0 < 2500 && !DJ.sonando) { await new Promise(r => setTimeout(r, 150)); }
    if (!DJ.sonando && DJ.activo && DJ.solo) await DJ.toggle();
  }

  function pintar() {
    if (!box) return;
    const on = !!(DJ.activo && DJ.solo);
    if (btn.getAttribute('aria-pressed') !== String(on)) { btn.setAttribute('aria-pressed', String(on)); btn.dispatchEvent(new Event('am-cambio')); }
    box.classList.toggle('am-mezclando', on && DJ.mezclando);
    if (ya.hidden !== !on) { ya.hidden = !on; colocar(); }
    ya.disabled = on && DJ.mezclando;
    ya.textContent = on && DJ.mezclando ? 'Mezclando…' : 'Mezclar ahora';
  }
  /* lo que va diciendo la mosca (estilo de mezcla, trucos), en un globito unos segundos */
  function avisos() {
    if (!box) return;
    const on = DJ.activo && DJ.solo, a = on ? DJ.aviso : null;
    if (a && a.txt && a.t !== ultAviso) { ultAviso = a.t; globo.textContent = a.txt; globo.hidden = false; globoT = performance.now(); }
    if (!globo.hidden && (!on || performance.now() - globoT > 5000)) globo.hidden = true;
  }

  function init() { if (box || !$('stage')) return; crear(); requestAnimationFrame(colocar); }
  return { init, colocar, get quiere() { return quiere; } };
})();
AutoMix.init();
