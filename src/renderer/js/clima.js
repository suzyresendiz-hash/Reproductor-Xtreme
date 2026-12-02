/* =============================================================================
   Clima: lluvia, nieve y lluvia de meteoros.
   Las gotas no se mueven una por una en JavaScript: la tarjeta de video las
   calcula en el shader con el tiempo, dentro de una caja que sigue a la cámara.
   Así miles de gotas cuestan casi nada.
============================================================================= */
import * as THREE from '../vendor/three.module.min.js';

export const CLIMAS = {
  despejado: { nombre: 'Despejado' },
  nublado: { nombre: 'Nublado' },
  lluvia: { nombre: 'Lluvia' },
  tormenta: { nombre: 'Tormenta' },
  niebla: { nombre: 'Niebla' },
  nieve: { nombre: 'Nieve' },
  meteoros: { nombre: 'Lluvia de meteoros' }
};

const VS_LLUVIA = `
  attribute float extremo; uniform vec3 centro, viento; uniform float t, vel, largo, caja; varying float vA;
  void main(){
    vec3 off = viento * t - vec3(0., vel * t, 0.);
    vec3 q = mod(position * (caja / 90.) + off - centro + caja * .5, caja) - caja * .5 + centro;
    vec3 dir = normalize(vec3(viento.x, -vel, viento.z));
    q -= dir * largo * extremo;
    vA = 1. - extremo;
    vec4 mv = viewMatrix * vec4(q, 1.); gl_Position = projectionMatrix * mv;
    vA *= smoothstep(caja * .5, caja * .2, length(q - centro));
  }`;
const FS_LLUVIA = `uniform vec3 color; uniform float opac; varying float vA; void main(){ gl_FragColor = vec4(color, vA * opac); }`;

export function crearClima(n) {
  const g = new THREE.Group();
  /* lluvia / meteoros: segmentos */
  const pos = new Float32Array(n * 6), ext = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { const x = Math.random() * 90, y = Math.random() * 90, z = Math.random() * 90; pos.set([x, y, z, x, y, z], i * 6); ext[i * 2 + 1] = 1; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('extremo', new THREE.BufferAttribute(ext, 1));
  const uni = { centro: { value: new THREE.Vector3() }, viento: { value: new THREE.Vector3(6, 0, 2) }, t: { value: 0 }, vel: { value: 60 }, largo: { value: 2.2 }, caja: { value: 90 }, color: { value: new THREE.Color(0xc8d8ff) }, opac: { value: .45 } };
  const lluvia = new THREE.LineSegments(geo, new THREE.ShaderMaterial({ uniforms: uni, vertexShader: VS_LLUVIA, fragmentShader: FS_LLUVIA, transparent: true, depthWrite: false }));
  lluvia.frustumCulled = false; g.add(lluvia);
  /* nieve: puntos que bajan meciéndose */
  const nn = Math.round(n * .7), pp = new Float32Array(nn * 3);
  for (let i = 0; i < nn * 3; i++) pp[i] = Math.random() * 120;
  const gn = new THREE.BufferGeometry(); gn.setAttribute('position', new THREE.BufferAttribute(pp, 3));
  const un = { centro: { value: new THREE.Vector3() }, t: { value: 0 }, caja: { value: 120 }, tam: { value: 1.1 } };
  const nieve = new THREE.Points(gn, new THREE.ShaderMaterial({
    uniforms: un, transparent: true, depthWrite: false,
    vertexShader: `uniform vec3 centro; uniform float t, caja, tam; varying float vA;
      void main(){ vec3 p = position; p.y -= t * 6.; p.x += sin(t * .8 + position.y) * 3.; p.z += cos(t * .6 + position.x) * 3.;
        vec3 q = mod(p - centro + caja * .5, caja) - caja * .5 + centro; vec4 mv = viewMatrix * vec4(q, 1.);
        gl_PointSize = min(14., tam * 220. / -mv.z); gl_Position = projectionMatrix * mv; vA = smoothstep(caja * .5, caja * .25, length(q - centro)); }`,
    fragmentShader: `varying float vA; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(1., 1., 1., smoothstep(.5, .1, d) * .85 * vA); }`
  }));
  nieve.frustumCulled = false; g.add(nieve);

  let tipo = 'despejado', relampago = 0, proximo = 3;
  return {
    grupo: g,
    poner(t) {
      tipo = t;
      lluvia.visible = t === 'lluvia' || t === 'tormenta' || t === 'meteoros';
      nieve.visible = t === 'nieve';
      if (t === 'meteoros') { uni.vel.value = 90; uni.viento.value.set(70, 0, 30); uni.largo.value = 14; uni.caja.value = 900; uni.color.value.set(0xffd8a0); uni.opac.value = .9; geo.setDrawRange(0, Math.round(n * .04) * 2); }
      else { uni.vel.value = t === 'tormenta' ? 80 : 60; uni.viento.value.set(t === 'tormenta' ? 16 : 6, 0, 3); uni.largo.value = t === 'tormenta' ? 3 : 2.2; uni.caja.value = 90; uni.color.value.set(0xc8d8ff); uni.opac.value = t === 'tormenta' ? .55 : .42; geo.setDrawRange(0, n * 2); }
    },
    /* devuelve cuánta luz de relámpago hay (0..1) */
    update(dt, t, centro, golpe) {
      uni.t.value = t; uni.centro.value.copy(centro); un.t.value = t; un.centro.value.copy(centro);
      if (tipo === 'tormenta') {
        proximo -= dt; if (proximo < 0 || (golpe && Math.random() < .08)) { relampago = 1; proximo = 4 + Math.random() * 9; }
        relampago *= .86; if (relampago > .3 && Math.random() < .2) relampago = Math.max(relampago, .8);
      } else relampago = 0;
      return relampago;
    },
    get tipo() { return tipo; }
  };
}
