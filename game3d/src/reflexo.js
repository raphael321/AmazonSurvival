import * as THREE from 'three';
import { SKY, SKY_GLSL } from './sky.js';
import { VISTA } from './vista.js';
import { TEX } from './texturas.js';
import { CLIMA_GLSL, climaUniforms } from './clima.js';

// Reflexo do molhado: poças, barro e rio mostram a imagem do quadro anterior (escrita por pos.js,
// cor linear e a distância no alfa); fora dela, a silhueta da mata contra o céu.
export const cenaAnterior = { uCena: { value: null }, uVPAnt: { value: new THREE.Matrix4() }, uTemCena: { value: 0 }, uQuadro: VISTA.uQuadro };
export const uniformesReflexo = { ...climaUniforms, ...cenaAnterior, uCeu: { value: TEX.ceu }, uHorizonte: { value: SKY.horizonSrgb } };

export const REFLEXO_GLSL = /* glsl */ `
${CLIMA_GLSL}
${SKY_GLSL}
uniform float uTemCena, uQuadro;
uniform sampler2D uCena;
uniform mat4 uVPAnt;
vec3 ceuLinear(vec3 d) { return pow(corDoCeu(d), vec3(2.2)); }
float granulado(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
// anéis das gotas: devolve a inclinação da água em volta de cada pingo
vec2 aneis(vec2 p, float cel, float t) {
  vec2 soma = vec2(0.0), q = p / cel, b = floor(q);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 c = b + vec2(float(i), float(j));
    vec3 h = fract(sin(vec3(dot(c, vec2(127.1, 311.7)), dot(c, vec2(269.5, 183.3)), dot(c, vec2(419.2, 371.9)))) * 43758.5453);
    float fase = t * (0.9 + 0.5 * h.z) + h.z * 7.0, k = fract(fase), n = floor(fase);
    vec2 d = q - c - fract(h.xy + n * vec2(0.754877, 0.569840));
    float r = length(d), x = (r - k * 0.95) * 22.0;
    if (fract(h.x * 57.0 + n * 0.381966) < 0.4) continue;
    soma += (d / max(r, 0.02)) * sin(x * 2.2) * exp(-x * x * 0.55) * (1.0 - k) * (1.0 - k);
  }
  return soma;
}
// segue o raio refletido dentro da imagem do quadro anterior. a = quanto achou
vec4 reflexoCena(vec3 P, vec3 R, float gr) {
  if (uTemCena < 0.5) return vec4(0.0);
  float t = 9.0 + 9.0 * gr, ta = 0.0, livre = 0.0;
  vec2 ul = vec2(0.0);
  for (int i = 0; i < 30; i++) {
    vec4 c = uVPAnt * vec4(P + R * t, 1.0);
    if (c.w <= 1.0) break;
    vec2 u = c.xy / c.w * 0.5 + 0.5;
    if (u.x < 0.0 || u.x > 1.0 || u.y < 0.0 || u.y > 1.0) break;
    float za = textureLod(uCena, u, 0.0).a, dz = c.w - za;
    livre = za > 9000.0 ? 1.0 : 0.0; ul = u;
    if (dz > 1.5 + c.w * 0.006) {
      if (dz < (t - ta) * 1.6 + 14.0) {
        float a = ta, b = t;
        for (int k = 0; k < 4; k++) {
          float m = (a + b) * 0.5;
          vec4 q = uVPAnt * vec4(P + R * m, 1.0);
          vec2 v = q.xy / q.w * 0.5 + 0.5;
          if (q.w > textureLod(uCena, v, 0.0).a) { b = m; u = v; } else a = m;
        }
        vec2 e = smoothstep(vec2(0.0), vec2(0.10, 0.06), u) * smoothstep(vec2(0.0), vec2(0.10, 0.06), 1.0 - u);
        return vec4(min(textureLod(uCena, u, 0.0).rgb, vec3(4.0)), e.x * e.y);
      }
    }
    ta = t;
    t *= 1.23;
  }
  // não bateu em nada e saiu no céu: é o próprio céu da tela
  if (livre > 0.5) { vec2 e = smoothstep(vec2(0.0), vec2(0.10), ul) * smoothstep(vec2(0.0), vec2(0.10), 1.0 - ul); return vec4(min(textureLod(uCena, ul, 0.0).rgb, vec3(4.0)), e.x * e.y); }
  return vec4(0.0);
}
// o que há em volta quando a imagem não mostra: copas e troncos escuros com frestas de céu
vec3 reflexoMata(vec3 R) {
  vec3 ceu = ceuLinear(vec3(R.x, max(R.y, 0.05), R.z));
  ceu = mix(vec3(dot(ceu, vec3(0.3, 0.6, 0.1))), ceu, 0.3) * vec3(1.0, 1.0, 0.9); // coado pela copa, sem azul
  float az = atan(R.z, R.x);
  // folhas: ruído em três tamanhos recorta a borda das copas e abre frestas miúdas
  vec2 f = vec2(az * 9.0, R.y * 11.0); float folha = 0.0, peso = 0.5;
  for (int i = 0; i < 4; i++) { vec2 b = floor(f), r = f - b; r = r * r * (3.0 - 2.0 * r);
    #define FH(o) fract(sin(dot(b + o, vec2(127.1, 311.7))) * 43758.5453)
    folha += peso * mix(mix(FH(vec2(0.0)), FH(vec2(1.0, 0.0)), r.x), mix(FH(vec2(0.0, 1.0)), FH(vec2(1.0)), r.x), r.y); peso *= 0.62; f = f * 2.13 + 7.0; }
  float copa = 0.50 + 0.13 * sin(az * 5.0 + 1.3) + 0.09 * sin(az * 13.0) + 0.05 * sin(az * 31.0 + R.y * 9.0) + 0.03 * sin(az * 67.0 + R.y * 41.0) + (folha - 0.53) * 0.75;
  float tronco = smoothstep(0.80, 0.97, sin(az * 23.0 + 2.0 * sin(az * 4.0))) * smoothstep(0.75, 0.35, R.y);
  float fresta = smoothstep(0.55, 0.95, sin(az * 17.0 + 3.0 * sin(R.y * 11.0)) * sin(R.y * 23.0 + az * 9.0)) * smoothstep(0.45, 0.65, folha);
  float mata = max(smoothstep(copa + 0.05, copa - 0.05, R.y) * (1.0 - 0.45 * fresta), 0.8 * tronco);
  return mix(ceu, ceu * vec3(0.085, 0.115, 0.07), mata);
}`;
