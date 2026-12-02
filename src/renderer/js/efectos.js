/* =============================================================================
   Lente: el último toque de la imagen, ya con el brillo aplicado.
   - desenfoque radial con la velocidad (sensación de turbo)
   - separación de colores en los bordes (aberración cromática)
   - gotas de lluvia que resbalan sobre la "cámara"
   - destello de relámpago, viñeta y un poco de grano de película
============================================================================= */
export const LenteShader = {
  uniforms: {
    tDiffuse: { value: null }, t: { value: 0 }, vel: { value: 0 }, aberr: { value: .0015 }, vineta: { value: .35 },
    gotas: { value: 0 }, destello: { value: 0 }, grano: { value: .035 }, aspecto: { value: 1.6 }
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float t, vel, aberr, vineta, gotas, destello, grano, aspecto; varying vec2 vUv;
    float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    /* gotas: una por celda, cada una cae a su ritmo y deja un rastro */
    vec2 capa(vec2 uv, float tt){
      vec2 a = vec2(aspecto, 1.); vec2 g = uv * a * vec2(10., 4.); g.y += tt * .25;
      vec2 id = floor(g), st = fract(g) - .5; float n = h21(id), fase = fract(tt * .25 + n);
      float y = -sin(fase * 6.283 + sin(fase * 6.283) * .5) * .4; float x = (n - .5) * .7;
      vec2 p = (st - vec2(x, y)) / a.yx * vec2(1., 1.); float d = length((st - vec2(x, y)) * vec2(1., .6));
      float gota = smoothstep(.07, .02, d) * step(.35, n);
      float rastro = smoothstep(.04, .0, abs(st.x - x)) * smoothstep(-.05, .05, st.y - y) * smoothstep(.45, y, st.y) * step(.35, n) * .35;
      return vec2(gota, rastro) ;
    }
    void main(){
      vec2 uv = vUv, c = uv - .5;
      if (gotas > .001) {
        vec2 a = capa(uv, t), b = capa(uv * 1.7 + 3.1, t * 1.2);
        float m = max(a.x, b.x) + max(a.y, b.y);
        uv += c * -m * .08 * gotas + vec2(0., m * .01 * gotas);
      }
      vec3 col = vec3(0.);
      if (vel > .01) {
        float s = 0.;
        for (int i = 0; i < 8; i++) { float k = 1. - float(i) * vel * .012; col += texture2D(tDiffuse, .5 + (uv - .5) * k).rgb; s += 1.; }
        col /= s;
      } else col = texture2D(tDiffuse, uv).rgb;
      float ab = aberr * dot(c, c) * 4.;
      col.r = mix(col.r, texture2D(tDiffuse, uv + c * ab).r, .7);
      col.b = mix(col.b, texture2D(tDiffuse, uv - c * ab).b, .7);
      col += destello * vec3(.75, .8, 1.);
      col *= 1. - vineta * smoothstep(.25, .85, length(c * vec2(1.1, 1.)));
      col *= 1. + (h21(uv * 500. + t) - .5) * grano;
      gl_FragColor = vec4(col, 1.);
    }`
};
