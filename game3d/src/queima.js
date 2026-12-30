import * as THREE from 'three';

// O mapa do queimado: uma textura em volta do jogador que capim, folhas caídas, plantas e chão leem para escurecer, encolher
// e brotar de novo. Quem escreve é incendio.js. Nada some: a planta queimada fica preta e murcha até a mata cobrir.

export const N = 256, CEL = 32, LADO = N * CEL; // texels, unidades por texel (o mesmo de fogo-mato.js), lado da janela
export const dados = new Uint8Array(N * N * 4);
export const mapa = new THREE.DataTexture(dados, N, N, THREE.RGBAFormat);
mapa.wrapS = mapa.wrapT = THREE.RepeatWrapping;
mapa.magFilter = mapa.minFilter = THREE.LinearFilter;
mapa.needsUpdate = true;

export const queimaUniforms = {
  tQueima: { value: mapa },
  uQueima: { value: new THREE.Vector4(1e9, 1e9, 0, 0) }, // centro da janela (x, z), ligada (0 enquanto nada queimou), quanto o capim secou
  uQLuz: { value: new THREE.Vector4(0, 0, 0, 0) }, // cor do clarão das chamas neste quadro; w = brasa, que respira
};
// queima(p): x = queimado, y = chama ou brasa agora, z = broto novo no preto, w = clarão das chamas em volta
export const QUEIMA_GLSL = /* glsl */ `
uniform sampler2D tQueima;
uniform vec4 uQueima, uQLuz;
vec4 queima(vec2 p) {
  if (uQueima.z <= 0.0) return vec4(0.0);
  vec2 q = abs(p - uQueima.xy);
  float k = smoothstep(${(LADO / 2 - 5 * CEL).toFixed(1)}, ${(LADO / 2 - 20 * CEL).toFixed(1)}, max(q.x, q.y));
  return k <= 0.0 ? vec4(0.0) : textureLod(tQueima, p / ${LADO.toFixed(1)}, 0.0) * k;
}
// folha verde → palha → marrom → carvão. k: quanto queimou, s: sorte daquele pedaço
vec3 carvao(vec3 c, float k, float s) {
  float l = dot(c, vec3(0.3, 0.6, 0.1));
  c = mix(c, vec3(1.45, 0.86, 0.42) * (0.02 + l * 0.85), smoothstep(0.02, 0.38, k));
  return mix(c, vec3(0.020, 0.018, 0.0165) * (0.55 + 0.9 * s) + l * 0.05, smoothstep(0.34, 0.78, k));
}`;
