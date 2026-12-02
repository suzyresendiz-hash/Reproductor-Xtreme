/* Esqueleto de la hormiga humanoide (modelo de DRPIELZ). Medido sobre el modelo girado -57.5° (así mira a +z)
   y de 1.9 de alto; luego se escala a la altura que se use. Código hecho por Claude · Idea por DRPIELZ. */
export const GIRO_HORMIGA = -57.5, ALTO_BASE_HORMIGA = 1.9;
const L = (s, x) => s * x;
export const DEF_HORMIGA = {
  torsoX: .2, caderaY: .86,
  huesos: [
    ['cadera', null, [0, .88, .036], [0, 1.1, .039], 0, 'tronco'],
    ['columna', 'cadera', [0, 1.1, .039], [0, 1.35, .075], 0, 'tronco'],
    ['pecho', 'columna', [0, 1.35, .075], [0, 1.58, 0], 0, 'tronco'],
    ['cuello', 'pecho', [0, 1.58, 0], [0, 1.68, .04], 0, 'cabeza'],
    ['cabeza', 'cuello', [0, 1.68, .04], [0, 1.9, .06], 0, 'cabeza'],
    ...[1, -1].flatMap(s => {
      const k = s > 0 ? 'I' : 'D';
      return [
        // [nombre, padre, junta, punta, lado, grupo, grosor (radio de lo que agarra)]
        ['brazo' + k, 'pecho', [L(s, .257), 1.45, .004], [L(s, .327), 1.15, .036], s, 'brazo', .13],
        ['ante' + k, 'brazo' + k, [L(s, .327), 1.15, .036], [L(s, .343), .92, .119], s, 'brazo', .1],
        ['mano' + k, 'ante' + k, [L(s, .343), .92, .119], [L(s, .35), .78, .14], s, 'brazo', .1],
        ['muslo' + k, 'cadera', [L(s, .12), .86, .012], [L(s, .248), .47, -.061], s, 'pierna', .14],
        ['pierna' + k, 'muslo' + k, [L(s, .248), .47, -.061], [L(s, .34), .1, -.13], s, 'pierna', .11],
        ['pie' + k, 'pierna' + k, [L(s, .34), .1, -.13], [L(s, .36), .02, .07], s, 'pierna', .12]
      ];
    })
  ]
};
