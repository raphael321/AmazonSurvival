import * as THREE from 'three';
import { TEX } from './texturas.js';
import { LUZ, LUZ_GLSL } from './luz.js';
import { windUniforms } from './wind.js';
import { climaUniforms } from './clima.js';
import { BEIRA_GLSL } from './beira.js';
import { makePerlin } from '../../game/src/engine/perlin.js';
import { RIO, SECA } from './nivel.js';

// Cachoeira: procura no relevo um barranco alto colado na água e ergue ali um paredão de arenito
// em degraus (como as quedas de Presidente Figueiredo), de onde a água despenca num poço. O que
// se move (cortina, névoa, gotas) é todo calculado na placa de vídeo. O turbilhão e a espuma no
// pé são desenhados pela própria água (water.queda). O jogador começa de frente para ela.

const L = 370; // meia-largura do paredão
const VAO = 88; // meia-largura da cortina
const G = 620; // gravidade da queda (unidades/s²)
const ruido = makePerlin(5151);
const passo = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

// como nas quedas de Presidente Figueiredo: uma massa larga de um lado, rocha escura no meio e quedas
// finas do outro. c, w = centro e meia-largura na beirada; h = altura do sulco por onde sai;
// bate = alturas (fração da queda) das pedras em que a água cai no caminho; torto = quanto serpenteia
const FIOS = [
  { c: -30, w: 50, h: -12, bate: [], torto: 2 },
  { c: 39, w: 3.4, h: -13, bate: [], torto: 1.6 }, { c: 48, w: 2.4, h: -12, bate: [], torto: 1.4 }, { c: 70, w: 15, h: -9, bate: [0.20], torto: 4 },
];
const V0 = 50, SALTO = 30, SAI = 42, CAI = 24; // velocidade na beirada; empurrão, saída e queda depois de bater
// o caminho de cada fio: trechos de queda livre entre uma pedra e outra
function caminhos(alto) {
  for (const f of FIOS) {
    let z = alto + f.h, t = 5, tau = 0, v = V0, vz = 0; f.trechos = []; f.pedras = [];
    for (const zl of [...f.bate.map((b) => alto * b), SECA - 17]) {
      const d = (-vz + Math.sqrt(vz * vz + 2 * G * (z - zl))) / G;
      f.trechos.push({ z, t, tau, v, vz, dura: d });
      t += v * d; tau += d; z = zl;
      if (zl > 0) { f.pedras.push({ z: zl, av: t + 7, c: f.c, pende: (sorte(zl, f.c) - 0.5) * 0.9 }); t += SALTO; v = SAI; vz = CAI; }
    }
    f.total = tau; f.cai = t;
  }
}
const sorte = (q, k) => { const v = Math.sin(q * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
// patamares de largura irregular com quina curta entre eles: a pedra quebra em blocos, não em ondas
const blocos = (x, k) => { const u = x + 0.35 * Math.sin(x * 1.7 + k * 2.1), q = Math.floor(u); return mix(sorte(q, k), sorte(q + 1, k), passo(0.80, 1, u - q)); };
// quanto a pedra avança sob cada fio que bate nela: tampo quase plano, que some para baixo
const quina = (p, s) => p.z + (s - p.c) * p.pende + ruido.noise(s / 7, p.z) * 9;
// recorte da beirada: a água passa mais funda aqui, mais rasa ali
const labio = (s) => ruido.noise(s / 13, 6.6) * 5 + ruido.noise(s / 5, 1.3) * 1.6 - 2;
const saliencia = (s, z) => {
  let a = 0;
  for (const f of FIOS) for (const p of f.pedras) {
    const m = f.w + 7, zl = quina(p, s), l = passo(m * 1.2, m * 0.65, Math.abs(s - f.c + ruido.noise(z / 15, f.c) * 8));
    a = Math.max(a, p.av * l * (z > zl ? 1 - passo(zl - 5, zl + 13, z) : 1 - 0.75 * passo(0, 1, (zl - z) / 62)) + l * ruido.noise(s / 8, z / 8) * 7);
  }
  return a;
};

const RUIDO_GLSL = /* glsl */ `
float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }`;

// aLado = posição na largura (-1 a 1) · aTempo = há quantos segundos esta água saiu da beirada
// (negativo no riacho de cima). Rolar o desenho no TEMPO, e não na altura, faz os fios esticarem
// e acelerarem como numa queda de verdade.
const CORTINA_VERT = /* glsl */ `
attribute float aLado, aTempo, aFio, aBate;
varying float vLado, vTempo, vY, vFio, vBate;
uniform float uTime, uCamada, uNivel;
uniform vec2 uFrente;
#include <common>
#include <fog_pars_vertex>
${RUIDO_GLSL}
void main() {
  vLado = aLado; vTempo = aTempo; vFio = aFio; vBate = aBate;
  vec3 p = position;
  float cai = max(0.0, aTempo);
  // cada feixe sai com um impulso um pouco diferente, que muda devagar
  float imp = n(vec2(aLado * 5.0 + uCamada * 9.0, (aTempo - uTime) * 1.3)) * 0.6 + n(vec2(aLado * 17.0, (aTempo - uTime) * 3.6)) * 0.5 - 0.50;
  p.xz += uFrente * (imp * 26.0 * cai + uCamada * 7.0 * step(0.001, cai));
  vY = p.y - uNivel;
  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const CORTINA_FRAG = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
${LUZ_GLSL}
${RUIDO_GLSL}
uniform float uTime, uCamada, uFim;
uniform vec2 uFrente;
varying float vLado, vTempo, vY, vFio, vBate;
// blocos de água que caem: cabeça cheia, cauda comprida, cada coluna no seu compasso
float bloco(float s, float t, float fs, float ft) {
  float c = floor(s * fs), f = fract(s * fs), a = 0.0;
  for (int k = 0; k < 2; k++) {
    float q = c + float(k), y = t * ft * (0.8 + 0.4 * h(vec2(q, 3.7))) + h(vec2(q, 9.1)) * 17.0, i = floor(y), r = y - i;
    float v = h(vec2(q, i)); // força deste bloco
    a += (k == 0 ? 1.0 - smoothstep(0.0, 1.0, f) : smoothstep(0.0, 1.0, f)) * v * smoothstep(0.0, 0.62, r) * smoothstep(1.0, 0.80, r);
  }
  return a;
}
void main() {
  #ifdef NUCLEO // faixa lisa no miolo do fio: recortar pelos furos da água desenhava um contorno em volta de cada um
    if (1.0 - abs(vFio) < 0.34 || vTempo < 0.02 || vY < 4.0) discard; gl_FragColor = vec4(0.0); return;
  #endif
  float cai = max(0.0, vTempo), t = vTempo - uTime, s = vLado * 88.0 + uCamada * 31.0;
  float ar = clamp(cai / max(0.3, uFim), 0.0, 1.0);
  // logo depois de bater a água anda devagar e a torção virava veio de mármore: ali ela é só espuma miúda
  float estouro = vBate < 0.0 ? 0.0 : exp(-vBate * 15.0), lento = vBate < 0.0 ? 0.0 : exp(-vBate * 4.5);
  s += ((n(vec2(s * 0.06, t * 1.6)) - 0.5) * (1.6 + 2.6 * ar) + (n(vec2(s * 0.30, t * 6.0)) - 0.5) * 2.8 * ar) * (1.0 - 0.85 * lento);
  // desenho em três tamanhos; o fino some de longe, onde só cintilaria
  float fino = 1.0 - smoothstep(0.35, 1.1, fwidth(vLado) * 88.0);
  float g1 = n(vec2(s * 0.11, t * 2.4)), g2 = n(vec2(s * 0.36 + 5.0, t * 5.0));
  float b1 = bloco(s, t, 0.24, 7.5), b2 = mix(0.33, bloco(s + 40.0, t, 0.75, 13.0), fino), b3 = mix(0.5, n(vec2(s * 2.3, t * 13.0)), fino);
  float agua = g1 * 0.30 + g2 * 0.22 + b1 * 0.42 + b2 * 0.30 + b3 * 0.12; // ~0.15 a 1.1
  float grao = 0.5; // o grão mais fino vem na malha à parte (GRAO_FRAG)
  if (fino > 0.01) {
    float sg = s + (n(vec2(s * 0.5, t * 22.0)) - 0.5) * 3.0 * ar;
    grao = mix(0.5, n(vec2(sg * 0.9, t * 46.0)), fino);
  }
  float rasga = smoothstep(0.0, 0.25, ar + (g1 - 0.5) * 0.20);
  if (vBate >= 0.0) agua = agua * 1.15 - 0.10;
  agua = mix(0.10 + 0.34 * g1 + 0.20 * g2, agua, rasga);
  if (lento > 0.02) agua = mix(agua, 0.34 + 0.50 * n(vec2(s * 0.55, t * 26.0)) + 0.34 * mix(0.5, n(vec2(s * 1.5, t * 64.0)), fino), 0.85 * lento);
  agua += rasga * (0.35 + 0.65 * ar) * (grao - 0.5) * 0.70;
  float meio = 1.0 - abs(vFio), beirada = n(vec2(t * 3.4, sign(vFio) * 5.0 + 2.0)) * 0.6 + n(vec2(t * 9.0, sign(vFio) * 3.0)) * 0.4;
  // na beirada a lâmina é lisa e âmbar; descendo ela pega ar e fica creme
  float branco = clamp(rasga * smoothstep(0.26, 0.98, agua * 0.98 + 0.42 * ar - 0.04) + estouro * 0.7 + lento * 0.25, 0.0, 1.0);
  float a;
  if (uCamada < 0.5) {
    a = smoothstep(0.02 + 0.16 * ar, 0.10 + (0.46 + 0.16 * fino) * ar, agua * 0.85 + meio * 0.24); // abre vãos só embaixo
    float solta = vBate < 0.0 ? 0.0 : 0.55, franja = beirada + (g2 - 0.5) * 0.8 * solta + (grao - 0.5) * 1.1 * ar;
    a *= smoothstep(0.0, 0.14 + (0.24 + 0.22 * fino) * ar + 0.35 * solta, meio - franja * (0.08 + 0.42 * ar + 0.40 * solta));
    a = mix(a * mix(0.92, 0.98, branco), a, estouro);
  } else {
    // véu: borrifo macio que o ar da queda arranca da massa; dá volume e desfaz a silhueta
    a = smoothstep(0.32, 0.95, g1 * 0.55 + g2 * 0.55) * smoothstep(0.10, 0.95, meio + (g2 - 0.5) * 0.4) * (0.05 + 0.30 * ar + 0.40 * estouro);
    branco = 1.0;
  }
  // depois da batida o lençol abre sem contorno: a borda da malha aparecia como uma caixa de vidro
  if (vBate >= 0.0) a *= uCamada > 0.5 ? smoothstep(0.02, 0.22, vBate) * smoothstep(0.10, 0.80, meio) : smoothstep(0.02, 0.62, meio + (g2 - 0.5) * 0.5 + (grao - 0.5) * 0.35);
  float pe = smoothstep(48.0, 4.0, vY + 22.0 * (g1 - 0.5));
  a *= smoothstep(-3.0, mix(15.0, 20.0, uCamada), vY + 7.0 * (g2 - 0.5));
  a *= smoothstep(-0.62, -0.40, vTempo);
  if (a < mix(mix(0.14 + 0.34 * n(vec2(s * 1.7, t * 16.0)) * (1.0 - pe), 0.05, fino), 0.004, uCamada)) discard;
  // água de igarapé, cor de chá: fina deixa passar o âmbar, com ar vira creme
  vec3 cor = mix(mix(vec3(0.085, 0.052, 0.022), vec3(0.30, 0.195, 0.092), smoothstep(0.15, 0.62, agua)), mix(vec3(0.68, 0.585, 0.44), vec3(0.94, 0.92, 0.87), smoothstep(0.08, 0.60, ar)), branco);
  cor = mix(cor, vec3(0.93, 0.91, 0.86), clamp(pe * 0.85 + 0.30 * ar * ar * agua, 0.0, 1.0));
  cor = mix(cor, vec3(0.76, 0.72, 0.64), max(estouro * 0.6, uCamada * 0.7));
  // onde a lâmina se desfaz só resta ar e gota: clara, nunca um contorno escuro
  cor = mix(cor, vec3(0.74, 0.70, 0.62), (1.0 - smoothstep(0.10, 0.75, a)) * rasga * (0.35 + 0.65 * ar) * (1.0 - uCamada));
  // relevo da lâmina: a cabeça do bloco pega o céu, o vão entre dois fica na sombra
  float lado = b1 - bloco(s + 1.5, t, 0.24, 7.5) + (g2 - n(vec2((s + 1.0) * 0.36 + 5.0, t * 5.0)));
  float sombra = clamp(0.10 + 1.08 * agua + lado * 0.60 * rasga + 0.10 * estouro, mix(0.20, 0.52, branco), 1.20);
  vec3 nl = normalize(vec3(uFrente.x, 0.9, uFrente.y));
  vec3 luz = luzDifusa(nl) * sombra + uSunCol * 0.05 * max(0.0, -dot(nl.xz, uSunDir.xz)) * (1.0 - branco); // sol por trás atravessa a parte fina
  gl_FragColor = vec4(cor * luz + uSkyCol * 0.040 * g2 * g2 * (1.0 - rasga), a); // a curva da beirada espelha o céu
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

// grão da queda visto de perto: gotas e riscos curtos na velocidade da água. Fica fora do
// antisserrilhado temporal, que borrava tudo e deixava a queda com cara de pano
const GRAO_FRAG = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
${LUZ_GLSL}
${RUIDO_GLSL}
uniform float uTime, uFim;
varying float vLado, vTempo, vY, vFio, vBate;
void main() {
  float px = fwidth(vLado) * 88.0, perto = 1.0 - smoothstep(0.16, 0.50, px);
  if (perto < 0.02 || vTempo < 0.04) discard;
  float t = vTempo - uTime, s = vLado * 88.0, ar = clamp(vTempo / max(0.3, uFim), 0.0, 1.0);
  s += (n(vec2(s * 0.30, t * 6.0)) - 0.5) * 2.6 * ar + (n(vec2(s * 0.7, t * 19.0)) - 0.5) * 1.5 * ar;
  float massa = n(vec2(s * 0.36 + 5.0, t * 5.0)) * 0.6 + n(vec2(s * 0.11, t * 2.4)) * 0.4;
  float c1 = n(vec2(s * 1.5, t * 48.0)), c2 = n(vec2(s * 3.1 + 7.0, t * 92.0)), c3 = n(vec2(s * 6.0, t * 150.0));
  float g = c1 * 0.34 + mix(0.5, c2, 1.0 - smoothstep(0.10, 0.30, px)) * 0.38 + mix(0.5, c3, 1.0 - smoothstep(0.05, 0.15, px)) * 0.28;
  float borda = smoothstep(0.0, 0.30, 1.0 - abs(vFio) + (c1 - 0.5) * 0.5);
  float claro = smoothstep(0.52, 0.80, g + (massa - 0.5) * 0.34), escuro = smoothstep(0.42, 0.22, g) * 0.30;
  float a = max(claro, escuro) * perto * borda * mix(0.30, 1.0, smoothstep(0.12, 0.50, 1.0 - abs(vFio))) * smoothstep(0.03, 0.40, ar) * (0.20 + 0.22 * ar) * smoothstep(2.0, 16.0, vY) * (vBate < 0.0 ? 1.0 : 0.35);
  if (a < 0.01) discard;
  vec3 cor = mix(vec3(0.30, 0.25, 0.18), vec3(0.92, 0.90, 0.85), step(escuro, claro));
  gl_FragColor = vec4(cor * luzDifusa(vec3(0.0, 1.0, 0.0)), a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

// névoa: bolas macias que nascem no pé, sobem, crescem e vão com o vento
const NEVOA_VERT = /* glsl */ `
attribute vec4 aSemente, aOnde; // aOnde: lado, altura, frente e tamanho (0 = no pé)
${LUZ_GLSL}
uniform float uTime, uWindStr;
uniform vec2 uWindDir, uFrente;
varying vec2 vUv; varying float vA, vG; varying vec3 vLuz;
#include <common>
#include <fog_pars_vertex>
void main() {
  float vida = 3.6 + aSemente.w * 3.0, k = fract(uTime / vida + aSemente.x), t = k * vida;
  vec2 lado = vec2(-uFrente.y, uFrente.x);
  vec3 c = position * 0.0 + (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  float tam = aOnde.w > 0.0 ? aOnde.w : 1.0;
  c.xz += lado * (aOnde.x + (aSemente.y * 2.0 - 1.0) * (92.0 + 20.0 * t) * tam) + uFrente * (aOnde.z + ((aSemente.z - 0.25) * 130.0 + 30.0 * t) * tam);
  c.xz += uWindDir * uWindStr * 16.0 * t * t * 0.5;
  c.y += aOnde.y + (6.0 + 46.0 * sqrt(t) * (0.5 + aSemente.w)) * tam;
  float r = (46.0 + 44.0 * t) * tam, g = aSemente.x * 40.0 + t * 0.12;
  vec4 mvPosition = viewMatrix * vec4(c, 1.0);
  mvPosition.xy += mat2(cos(g), -sin(g), sin(g), cos(g)) * position.xy * r;
  gl_Position = projectionMatrix * mvPosition;
  vUv = uv; vG = aSemente.z; vLuz = vec3(0.58, 0.62, 0.61) * luzDifusa(vec3(0.0, 1.0, 0.0));
  // colada na câmera a névoa some, para não virar uma parede branca
  vA = smoothstep(0.0, 0.12, k) * pow(1.0 - k, 1.4) * smoothstep(60.0, 240.0, -mvPosition.z);
  #include <fog_vertex>
}`;
const NEVOA_FRAG = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
${RUIDO_GLSL}
varying vec2 vUv; varying float vA, vG; varying vec3 vLuz;
void main() {
  vec2 q = vUv * 2.0 - 1.0;
  float a = smoothstep(1.0, 0.1, length(q)) * vA * 0.046;
  if (a < 0.0015) discard;
  a *= 0.35 + 0.65 * n(q * 2.2 + vG * 50.0);
  gl_FragColor = vec4(vLuz, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

const JATO_VERT = /* glsl */ `
attribute vec4 aSemente, aOnde;
uniform float uTime, uNivel;
uniform vec2 uFrente;
varying vec2 vUv; varying float vA, vG, vH;
#include <common>
#include <fog_pars_vertex>
void main() {
  float vida = 0.55 + aSemente.w * 0.55, k = fract(uTime / vida + aSemente.x * 5.0), t = k * vida, cheio = min(1.0, 0.45 + aOnde.w / 16.0);
  vec2 lado = vec2(-uFrente.y, uFrente.x);
  vec3 c = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  c.xz += lado * (aOnde.x + (aSemente.y * 2.0 - 1.0) * (aOnde.w * 0.92 + 11.0 * t)) + uFrente * (aOnde.z + (aSemente.z - 0.15) * (12.0 + 52.0 * t));
  float forte = 0.55 + 1.1 * aSemente.x * aSemente.x;
  c.y += -2.0 + cheio * forte * (72.0 * t - 84.0 * t * t);
  vec4 mvPosition = viewMatrix * vec4(c, 1.0);
  float r = (6.0 + 10.0 * k) * cheio * (0.6 + 0.8 * aSemente.z), g = aSemente.x * 6.283;
  vec2 pq = mat2(cos(g), -sin(g), sin(g), cos(g)) * (position.xy * vec2(1.0, 0.86)) * r;
  mvPosition.xy += pq; vH = c.y + pq.y - uNivel;
  gl_Position = projectionMatrix * mvPosition;
  vUv = uv; vG = aSemente.z * 60.0 + t * 1.5;
  vA = smoothstep(0.0, 0.10, k) * pow(1.0 - k, 1.2) * smoothstep(40.0, 130.0, -mvPosition.z);
  #include <fog_vertex>
}`;
const JATO_FRAG = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
${LUZ_GLSL}
${RUIDO_GLSL}
varying vec2 vUv; varying float vA, vG, vH;
void main() {
  vec2 q = vUv * 2.0 - 1.0;
  float ab = q.x / (0.55 + 0.45 * (q.y * 0.5 + 0.5)); // o leque abre para cima
  float g = n(vec2(ab * 3.0 + vG, q.y * 1.1 - vG)) * 0.40 + n(vec2(ab * 9.0 - vG, q.y * 2.6 - vG * 1.7)) * 0.34 + n(vec2(ab * 21.0, q.y * 7.0 - vG * 2.0)) * 0.26;
  g = g * 0.12 + 0.88 * (n(q * 1.9 + vG) * 0.50 + n(q * 4.6 - vG * 1.3) * 0.30 + n(q * 11.0 + vG) * 0.20);
  float a = smoothstep(0.30, 0.90, g + 0.45 * (1.0 - length(q)) - 0.12) * smoothstep(1.0, 0.35, length(q)) * vA * 0.40 * smoothstep(-3.0, 9.0, vH);
  if (a < 0.01) discard;
  gl_FragColor = vec4(vec3(0.80, 0.80, 0.77) * luzDifusa(vec3(0.0, 1.0, 0.0)), a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

// gotas: saltam do pé em parábola, sem parar
const GOTA_VERT = /* glsl */ `
attribute vec4 aSemente, aOnde;
uniform float uTime, uAlt;
uniform vec2 uFrente;
varying float vA; varying vec2 vDir;
#include <common>
#include <fog_pars_vertex>
void main() {
  float vida = 0.55 + aSemente.w * 0.75, k = fract(uTime / vida + aSemente.x * 7.0), t = k * vida;
  vec2 lado = vec2(-uFrente.y, uFrente.x);
  float sobe = 290.0 * vida * (aOnde.w > 0.0 ? 0.6 : 1.0), larg = aOnde.w > 0.0 ? aOnde.w : 1.0;
  vec3 c = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  c.xz += lado * (aOnde.x + (aSemente.y * 2.0 - 1.0) * 92.0 * larg + (aSemente.x - 0.5) * 90.0 * t) + uFrente * (aOnde.z + (aSemente.z - 0.5) * 34.0 * larg + (aSemente.z - 0.2) * 130.0 * t);
  c.y += aOnde.y + 2.0 + sobe * t - 290.0 * t * t;
  vec4 mvPosition = viewMatrix * vec4(c, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  vec2 vv = (viewMatrix * vec4(uFrente.x * 40.0 + lado.x * (aSemente.x - 0.5) * 90.0, sobe - 580.0 * t, uFrente.y * 40.0 + lado.y * (aSemente.x - 0.5) * 90.0, 0.0)).xy;
  vDir = vv / 260.0;
  gl_PointSize = clamp((0.9 + 2.0 * aSemente.z * aSemente.z) * uAlt / -mvPosition.z, 1.5, 12.0);
  vA = (1.0 - k) * 0.5;
  #include <fog_vertex>
}`;
const GOTA_FRAG = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
${LUZ_GLSL}
varying float vA; varying vec2 vDir;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0; q.y = -q.y;
  float l = length(vDir); vec2 d = l > 0.01 ? vDir / l : vec2(0.0, 1.0);
  float a = smoothstep(1.0, 0.2, length(vec2(dot(q, d), dot(q, vec2(-d.y, d.x)) * (1.6 + 4.0 * min(l, 1.0))))) * vA;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vec3(0.80, 0.84, 0.84) * luzDifusa(vec3(0.0, 1.0, 0.0)), a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

// arenito em camadas: molhado e escorrendo perto da queda, com musgo onde não bate água
function materialPedra(u) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, envMapIntensity: 0.22 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { tRocha: { value: TEX.chao_rocha }, tMusgo: { value: TEX.chao_musgo }, tTerra: { value: TEX.chao_lama }, uTime: windUniforms.uTime, uNivel: RIO.u, uMolhado: climaUniforms.uMolhado, uVao: u.uVao, uAltura: u.uAltura, uSkyCol: LUZ.uSkyCol });
    sh.vertexShader = 'attribute float aLado, aFenda;\nvarying float vLado, vFenda;\nvarying vec3 vW, vWN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.0)).xyz; vWN = normal; vLado = aLado; vFenda = aFenda;');
    sh.fragmentShader = `uniform sampler2D tRocha, tMusgo, tTerra;
uniform float uTime, uMolhado, uVao, uAltura;
uniform vec3 uSkyCol;
varying float vLado, vFenda;
varying vec3 vW, vWN;
${RUIDO_GLSL}
${BEIRA_GLSL}
` + sh.fragmentShader.replace('#include <map_fragment>', `
  vec3 an = abs(normalize(vWN)); an = pow(an, vec3(4.0)); an /= an.x + an.y + an.z;
  vec3 r = texture2D(tRocha, vW.zy / 190.0).rgb * an.x + texture2D(tRocha, vW.xz / 190.0).rgb * an.y + texture2D(tRocha, vW.xy / 190.0).rgb * an.z;
  vec3 r2 = texture2D(tRocha, vW.zy / 620.0 + 0.3).rgb * an.x + texture2D(tRocha, vW.xz / 620.0).rgb * an.y + texture2D(tRocha, vW.xy / 620.0 + 0.7).rgb * an.z;
  r = mix(r, r2, 0.4);
  // camadas do arenito: faixas finas mais claras e mais ferruginosas
  float faixa = n(vec2(vW.y * 0.085, vLado * 0.006)) * 0.6 + n(vec2(vW.y * 0.31, vLado * 0.011)) * 0.4;
  r *= mix(vec3(0.40, 0.34, 0.27), vec3(0.86, 0.72, 0.55), faixa);
  vec3 mu = texture2D(tMusgo, (an.y > 0.5 ? vW.xz : vec2(vLado, vW.y)) / 120.0).rgb * vec3(0.60, 0.92, 0.36);
  // dos lados e atrás a pedra some debaixo da terra do barranco
  float terra = smoothstep(uVao * 1.45, uVao * 2.0, abs(vLado) + (n(vec2(vLado, vW.y * 1.7) * 0.028) - 0.5) * 130.0);
  vec3 te = (texture2D(tTerra, vW.zy / 150.0).rgb * an.x + texture2D(tTerra, vW.xz / 150.0).rgb * an.y + texture2D(tTerra, vW.xy / 150.0).rgb * an.z) * vec3(1.05, 0.82, 0.62);
  r = mix(r, te, terra);
  float perto = smoothstep(uVao * 1.75, uVao * 0.85, abs(vLado) + (n(vec2(vLado * 0.04, vW.y * 0.03)) - 0.5) * 60.0);
  // musgo: nos tampos e nas fendas, em manchas de borda recortada; some só onde a água bate de verdade
  float verde = smoothstep(0.31, 0.45, n(vec2(vLado, vW.y * 1.3) * 0.030) * 0.52 + n(vec2(vLado, vW.y) * 0.13) * 0.20 + 0.42 * max(0.0, normalize(vWN).y) + 0.16 * max(0.0, vFenda)) * (1.0 - perto * 0.25);
  mu *= 0.65 + 0.7 * n(vec2(vLado, vW.y) * 0.21);
  r = mix(r, mu, verde * 0.9);
  r *= 1.0 - 0.62 * clamp(vFenda, 0.0, 1.0) + 0.22 * clamp(-vFenda, 0.0, 1.0); // fenda escura, quina gasta
  float cota = vW.y + 7.0 * n(vec2(vLado, vW.y) * 0.022) + 0.05 * vLado;
  float lamina = n(vec2(cota * 0.17, vLado * 0.006)) * 0.6 + n(vec2(cota * 0.55, vLado * 0.014 + 4.0)) * 0.4;
  r *= mix(1.0, mix(0.50, 1.28, smoothstep(0.25, 0.72, lamina)), smoothstep(0.75, 0.35, abs(normalize(vWN).y)) * (1.0 - verde * 0.6));
  // acima da beirada é morro de mata, não pedra lavada: musgo e folha escura
  float morro = 0.94 * smoothstep(uAltura + 1.0, uAltura + 13.0, vW.y + 9.0 * n(vec2(vLado, vW.y) * 0.09) + 14.0 * smoothstep(84.0, 104.0, abs(vLado)));
  r = mix(r, mu * vec3(0.52, 0.66, 0.40), morro);
  r *= 1.0 - 0.50 * perto * smoothstep(uAltura + 2.0, uAltura - 18.0, vW.y);
  float molh = max(max(perto, molhaBeira(vW, uTime)), uMolhado * 0.8);
  r *= mix(vec3(1.0), vec3(0.36, 0.31, 0.26), molh);
  // filetes que escorrem pela pedra, por trás e ao lado da cortina
  float fil = smoothstep(0.60, 0.86, n(vec2(vLado * 0.16, vW.y * 0.012 + uTime * 1.3)) * 0.55 + n(vec2(vLado * 0.55, vW.y * 0.03 + uTime * 2.6)) * 0.45);
  r = mix(r, vec3(0.62, 0.64, 0.61), fil * perto * 0.10 * smoothstep(uAltura + 4.0, uAltura - 14.0, vW.y) * smoothstep(0.9, 0.5, normalize(vWN).y));
  diffuseColor.rgb *= r;
  float relevo = dot(r, vec3(0.33)) / mix(1.0, 0.42, molh);`).replace('#include <roughnessmap_fragment>', `
  float roughnessFactor = mix(0.92, mix(0.40, 0.62, verde), molh);`).replace('#include <normal_fragment_maps>', `
  { // relevo tirado do claro e escuro da própria pedra
    vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), r1 = cross(dy, normal), r2 = cross(normal, dx);
    float det = dot(dx, r1), amp = 10.0 * smoothstep(1500.0, 300.0, length(vViewPosition));
    amp *= mix(1.0, 0.62, molh); // a película d'água arredonda o grão
    normal = normalize(abs(det) * normal - sign(det) * (dFdx(relevo) * r1 + dFdy(relevo) * r2) * amp);
    // relevo menor que o pixel vira rugosidade: sem isso a pedra molhada cintila
    vec3 nx = dFdx(normal), ny = dFdy(normal);
    roughnessFactor = sqrt(min(1.0, roughnessFactor * roughnessFactor + min(0.45, dot(nx, nx) + dot(ny, ny))));
  }`).replace('#include <opaque_fragment>', `
  // brilho de pedra molhada contra o céu
  { float fr = 0.02 + 0.98 * pow(1.0 - max(0.12, abs(dot(normalize(normal), normalize(vViewPosition)))), 5.0) * (1.0 - roughnessFactor) * (1.0 - roughnessFactor); outgoingLight += vec3(dot(uSkyCol, vec3(0.33))) * vec3(0.060, 0.060, 0.056) * fr * molh * (1.0 - morro) * smoothstep(-0.2, 0.7, (vec4(normal, 0.0) * viewMatrix).y); }
  #include <opaque_fragment>`);
  };
  return m;
}

const sementes = (n) => { const a = new Float32Array(n * 4); for (let i = 0; i < a.length; i++) a[i] = Math.random(); return a; };

export class Waterfall {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.site = null;
  }

  // barranco alto (B) a poucos passos de água funda (A); o melhor perto de (cx, cy)
  find(cx, cy) {
    const f = this.world.field;
    let best = null;
    for (let r = 300; r < 7000 && !best; r += 400)
      for (let y = cy - r; y <= cy + r; y += 160)
        for (let x = cx - r; x <= cx + r; x += 160) {
          if (Math.max(Math.abs(x - cx), Math.abs(y - cy)) < r - 400) continue; // só o anel novo
          if (f.H(x, y) > -14) continue;
          for (let k = 0; k < 16; k++) {
            const a = (k / 16) * Math.PI * 2, dx = Math.cos(a), dy = Math.sin(a);
            for (let d = 140; d <= 420; d += 70) {
              const bx = x + dx * d, by = y + dy * d, hb = f.H(bx, by);
              if (hb < 170) continue; // queda alta (≥ 3,5 m)
              // a encosta precisa descer de forma contínua (sem vale no meio)
              let ok = true, prev = hb;
              for (let s = 1; s <= 6 && ok; s++) {
                const hh = f.H(bx - dx * d * (s / 6), by - dy * d * (s / 6));
                if (hh > prev + 6) ok = false;
                prev = hh;
              }
              // em cima precisa ter chão firme para a água "vir" de algum lugar
              if (!ok || f.H(bx + dx * 120, by + dy * 120) < hb - 30) continue;
              const score = hb / d - Math.hypot(x - cx, y - cy) * 0.0002;
              if (!best || score > best.score) best = { score, ax: x, ay: y, bx, by, dx, dy, d, hb };
              break;
            }
          }
        }
    return best;
  }

  /** Dentro da pedra ou atrás da cortina d'água? O terreno (field.H) não sabe do paredão, e bicho não pode entrar nele. */
  rocha(x, y) {
    if (!this.base) return false;
    const { bx, by, dx, dy } = this.site, t = -(x - bx) * dx - (y - by) * dy, s = (x - bx) * dy - (y - by) * dx;
    return t > -215 && t < this.tPe + 45 && /* meio corpo de bicho à frente da cortina */ Math.abs(s) < L * 0.85;
  }

  // perfil do paredão em cada coluna: onde fica a beirada e a que altura
  coluna(s) {
    const { bx, by, dx, dy, hb } = this.site, f = this.world.field, fx = -dx, fy = -dy, sx = -fy, sy = fx;
    const H = (t) => f.H(bx + fx * t + sx * s, by + fy * t + sy * s);
    let tw = 0;
    while (tw < 620 && H(tw) > -2) tw += 8;
    return { H, tw, hb };
  }

  build(site) {
    this.site = site;
    const { bx, by, dx, dy, hb } = site, fx = -dx, fy = -dy, sx = -fy, sy = fx;
    const f = this.world.field, C = 230, TOPO = 34, FACE = 46, R = TOPO + FACE;
    const P = (s, t) => [bx + fx * t + sx * s, by + fy * t + sy * s];
    // onde a água começa em cada coluna, alisado, para o paredão acompanhar a margem sem dentes
    const cols = [];
    for (let i = 0; i <= C; i++) cols.push(this.coluna(((i / C) * 2 - 1) * L));
    const tw0 = cols[C / 2].tw, tw = cols.map((c) => Math.max(tw0 - 90, Math.min(tw0 + 90, c.tw)));
    for (let k = 0; k < 10; k++) for (let i = 1; i < C; i++) tw[i] = (tw[i - 1] + tw[i] * 2 + tw[i + 1]) / 4;
    this.tw = tw0;
    const degraus = 4 + Math.round(hb / 90);
    const crista = (s) => blocos(s / 58, 1) * 22 + blocos(s / 23, 3) * 10 - 2;
    const beira = (s, i) => {
      const e = passo(0.42, 1, Math.abs(s) / L), canal = passo(VAO * 1.45, VAO * 1.12, Math.abs(s));
      const T = tw[i] - 34 + 10 * canal + ruido.noise(s / 46, 3.3) * 20 + (1 - canal) * (blocos(s / 44, 5) - 0.5) * 34;
      // os flancos descem aos saltos, e entre um fio e outro a pedra fica acima da água
      const u = e * 5 + blocos(s / 31, 2) * 0.7 * passo(0, 0.1, e), q = Math.floor(u), es = Math.min(1, (q + passo(0.72, 1, u - q)) / 5);
      let seco = 1, sulco = 0;
      for (const f of FIOS) { const d = passo(f.w * 1.6 + 5, f.w * 1.1, Math.abs(s - f.c)); seco = Math.min(seco, 1 - d); sulco += d * f.h; }
      const alto = hb + 10 + crista(s) * (1 - canal) + canal * (seco * (7 + 9 * blocos(s / 17, 8)) - 10 + sulco) + ruido.noise(s / 21, 4.4) * 5;
      return { e, canal, T, z: mix(alto, Math.max(4, cols[i].H(T)) - 10 + blocos(s / 26, 4) * 16, es) };
    };
    const altoFio = hb + 5; // altura da água na beirada, de onde as pedras do caminho são contadas
    caminhos(altoFio);
    // o morro continua atrás da queda e abraça os lados; só o riacho corta um vale nele
    const lombo = (s, t) => (34 + 40 * (ruido.noise(s / 90, t / 90 + 3) + 0.5)) * (0.72 + 0.34 * blocos(s / 37 + t / 60, 9)) * passo(-215, -150, t) * (1 - passo(tw0 - 190, tw0 - 95, t + ruido.noise(s / 35, 8) * 40)) * passo(0, 1, (Math.abs(s + 18 * Math.sin(t / 40)) - mix(24, 112, passo(-150, tw0 - 150, t))) / 80 + 1.2 * passo(-60, -140, t));
    const pos = [], lado = [], idx = [];
    for (let i = 0; i <= C; i++) {
      const s = ((i / C) * 2 - 1) * L, b = beira(s, i), c = cols[i];
      for (let j = 0; j <= R; j++) {
        let t, z;
        if (j <= TOPO) {
          // laje de cima: nasce enterrada no morro e avança até a beirada
          const k = j / TOPO;
          t = mix(-210, b.T, k);
          z = mix(c.H(-210) - 40, b.z, passo(0, 0.18, k)) + ruido.noise(s / 40 + 7, t / 40) * 6 * Math.sin(k * Math.PI);
          // os flancos descem em blocos irregulares até sumir no barranco
          const chao = c.H(t), solta = Math.abs(s) / L + ruido.noise(s / 70 + 40, t / 62) * 0.42 + ruido.noise(s / 24, t / 21 + 9) * 0.14, e = passo(0.52, 1.04, solta);
          const pleno = mix(c.H(-210) - 40, hb + 10 - b.canal * 20 + (1 - b.canal) * (crista(s) * 0.8 + (blocos(s / 33 + t / 90, 6) - 0.5) * 40), passo(0, 0.18, k)) + lombo(s, t);
          let fl = mix(pleno, chao - 14, e);
          const deg = 38 + 14 * ruido.noise(s / 120, t / 120), al = (fl - chao) / deg, ba = Math.floor(al);
          fl = chao + (ba + passo(0.62, 1, al - ba)) * deg + ruido.noise(s / 17, t / 17) * 5;
          z = mix(z, mix(fl, b.z, passo(0.86, 1, k)), passo(VAO * 1.05, VAO * 1.5, Math.abs(s)));
          z += lombo(s, t) * (1 - passo(VAO * 1.05, VAO * 1.5, Math.abs(s)));
        } else {
          // face em degraus: cada camada recua ou avança um pouco, com quinas gastas
          const k = (j - TOPO) / FACE, fundo = -46;
          z = mix(b.z, fundo, k);
          const u = k * degraus + ruido.noise(s / 90, 1.7) * 0.8, q = Math.floor(u), r = u - q;
          const bloco = (blocos(s / 47 + q * 1.37, q + 11) - 0.5) * 24 + (blocos(s / 19 + q * 0.61, q + 31) - 0.5) * 8 + (sorte(q, 77) - 0.5) * 22 * passo(0, 0.18, r) * passo(1, 0.82, r) + ruido.noise(s / 9, z / 9) * 2.5;
          t = b.T + (q * 5.5 + passo(0.72, 1, r) * 5.5) * (1 - 0.85 * b.canal) + bloco * passo(0, 0.12, k) * (1 - b.canal * 0.45) - b.canal * 7 + saliencia(s, z)
            + passo(VAO * 1.5, VAO * 2.6, Math.abs(s)) * (k * 70 + ruido.noise(s / 50, k * 3) * 26); // o talude dos lados deita para a frente
        }
        const [x, y] = P(s + ruido.noise(j * 0.7, s / 30) * 4, t);
        pos.push(x, z, y); lado.push(s);
        if (i < C && j < R) { const a = i * (R + 1) + j, d = a + R + 1; idx.push(a, a + 1, d, d, a + 1, d + 1); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aLado', new THREE.Float32BufferAttribute(lado, 1));
    g.setIndex(idx);
    g.computeVertexNormals();
    { // fenda (+) ou quina (−): quanto o vizinho médio fica à frente da pedra neste ponto
      const N = g.attributes.normal.array, W = R + 1, fe = new Float32Array((C + 1) * W);
      for (let i = 0; i <= C; i++) for (let j = 0; j <= R; j++) {
        const o = (i * W + j) * 3; let m = 0;
        for (const [a, c] of [[-3, 0], [3, 0], [0, -2], [0, 2], [-2, -2], [2, 2]]) {
          const v = (Math.max(0, Math.min(C, i + a)) * W + Math.max(0, Math.min(R, j + c))) * 3;
          m += (pos[v] - pos[o]) * N[o] + (pos[v + 1] - pos[o + 1]) * N[o + 1] + (pos[v + 2] - pos[o + 2]) * N[o + 2];
        }
        fe[i * W + j] = Math.max(-1, Math.min(1, m / 30));
      }
      g.setAttribute('aFenda', new THREE.BufferAttribute(fe, 1));
    }
    this.uniforms = { uVao: { value: VAO }, uAltura: { value: altoFio } };
    const mat = materialPedra(this.uniforms);
    mat.side = THREE.DoubleSide; mat.shadowSide = THREE.BackSide; // a frente sombreava a si mesma e saía granulada
    this.pedra = new THREE.Mesh(g, mat);
    this.pedra.castShadow = this.pedra.receiveShadow = true;
    this.scene.add(this.pedra);

    // cortina: riacho na laje e depois queda livre
    const meio = beira(6, Math.round(((6 / L + 1) / 2) * C)), z0 = meio.z + 5, fim = Math.sqrt((2 * (z0 - SECA)) / G) * 1.04, fimPe = Math.sqrt((2 * z0) / G) * 1.04; // a cortina vai até a água da seca
    const frente = { value: new THREE.Vector2(fx, fy) }, fog = THREE.UniformsUtils.clone(THREE.UniformsLib.fog);
    const NR = 88, RI = 8, batidas = [], pes = [];
    this.cortinas = [0, 1].map((camada) => {
      const p = [], la = [], te = [], fi = [], ba = [], ix = [];
      for (const f of FIOS) {
        const NC = Math.max(6, Math.round(f.w * 0.9)), bc = beira(f.c, Math.round(((f.c / L + 1) / 2) * C)), ini = p.length / 3;
        // a água sai toda da altura do meio do fio; quem bate numa pedra perde a velocidade, abre e segue
        for (let i = 0; i <= NC; i++) {
          const u = (i / NC) * 2 - 1, desvio = ruido.noise((f.c + u * f.w) / 9, 2.2) * 5;
          for (let j = 0; j <= NR; j++) {
            let t, z, tau, d = 0, k = 0, bt = -1, meia = f.w * (camada ? 1.75 : 1.2) + (camada ? 5 : 0), eixo = f.c;
            if (j <= RI) { tau = (j / RI - 1) * 0.6; t = 5 + tau * 200; z = altoFio + f.h - 3 * (j / RI) ** 3 + 2 + labio(f.c + u * f.w) * (j / RI) ** 2; }
            else {
              const e = (j - RI) / (NR - RI); tau = (e + Math.sqrt(e)) * 0.5 * f.total; // metade por tempo, metade por altura: sem quina no pé
              k = f.trechos.length - 1; while (k && f.trechos[k].tau > tau) k--;
              const r = f.trechos[k]; d = tau - r.tau;
              t = r.t + r.v * d + desvio * Math.min(1, tau * 3); z = r.z - r.vz * d - (G / 2) * d * d + (k ? 0 : (labio(f.c + u * f.w) - 1) * (1 - passo(0, r.dura * 0.6, d)));
              // cada filete bate na altura da pedra embaixo dele, sem degrau reto
              const sc = f.c + u * f.w, q0 = k ? quina(f.pedras[k - 1], sc) - f.pedras[k - 1].z : 0, q1 = f.pedras[k] ? quina(f.pedras[k], sc) - f.pedras[k].z : 0;
              z += mix(q0, q1, Math.min(1, d / r.dura));
              if (k) { bt = d; t -= SALTO * (1 - passo(0, 0.09, d)); }
              // estreita ao cair, abre em leque quando bate, e o eixo serpenteia pela pedra
              const cheio = 1 + 0.16 * k + (k ? 0.22 * passo(0, 0.10, d) * (1 - 0.5 * passo(0.1, 0.5, d)) : 0);
              meia *= cheio * (0.95 + 0.10 * (ruido.noise(z / 34, f.c) + 0.5) * Math.min(1, 18 / f.w));
              eixo += (sorte(k, f.c) - 0.5) * f.torto * 1.6 * passo(0, 0.12, d) + (k ? (sorte(k - 1, f.c) - 0.5) * f.torto * 1.6 * (1 - passo(0, 0.12, d)) : 0) + ruido.noise(z / 40, f.c + 9) * f.torto * 0.10;
            }
            const [x, y] = P(eixo + u * meia, bc.T + t);
            p.push(x, z, y); la.push((f.c + u * f.w) / VAO); te.push(tau); fi.push(u); ba.push(bt);
            if (i < NC && j < NR) { const a = ini + i * (NR + 1) + j, d = a + NR + 1; ix.push(a, a + 1, d, d, a + 1, d + 1); }
          }
        }
        if (!camada) { for (const g of f.pedras) batidas.push([f.c, g.z, bc.T + g.av + 2, f.w]); pes.push([f.c, 0, bc.T + f.cai, f.w]); }
      }
      const q = new THREE.BufferGeometry();
      q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      q.setAttribute('aLado', new THREE.Float32BufferAttribute(la, 1));
      q.setAttribute('aTempo', new THREE.Float32BufferAttribute(te, 1));
      q.setAttribute('aFio', new THREE.Float32BufferAttribute(fi, 1));
      q.setAttribute('aBate', new THREE.Float32BufferAttribute(ba, 1));
      q.setIndex(ix);
      q.computeBoundingSphere();
      const m = new THREE.Mesh(q, new THREE.ShaderMaterial({
        vertexShader: CORTINA_VERT, fragmentShader: CORTINA_FRAG, transparent: true, side: THREE.DoubleSide, depthWrite: false, fog: true, // sem gravar profundidade: a borda translúcida virava contorno na névoa e na sombra de contato
        uniforms: { uNivel: RIO.u, uTime: windUniforms.uTime, uCamada: { value: camada }, uFim: { value: fim }, uFrente: frente, ...LUZ, ...fog },
      }));
      m.renderOrder = 1 + camada * 0.1;
      this.scene.add(m);
      return m;
    });
    // só o miolo grava profundidade, e depois da névoa: sem isso a sombra de contato da pedra aparece por cima da água
    const miolo = this.cortinas[0].material.clone(); miolo.uniforms = this.cortinas[0].material.uniforms;
    miolo.defines = { NUCLEO: 1 }; miolo.colorWrite = false; miolo.depthWrite = true;
    this.miolo = new THREE.Mesh(this.cortinas[0].geometry, miolo); this.miolo.renderOrder = 3; this.scene.add(this.miolo);
    this.grao = new THREE.Mesh(this.cortinas[0].geometry, new THREE.ShaderMaterial({
      vertexShader: CORTINA_VERT, fragmentShader: GRAO_FRAG, transparent: true, side: THREE.DoubleSide, depthWrite: false, fog: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4,
      uniforms: { uNivel: RIO.u, uTime: windUniforms.uTime, uCamada: { value: 0 }, uFim: { value: fim }, uFrente: frente, ...LUZ, ...fog },
    }));
    this.grao.renderOrder = 1.5; this.grao.layers.set(2);
    this.scene.add(this.grao);
    const tPe = meio.T + 5 + V0 * fimPe, pe = P(0, tPe);
    // um terço da névoa e das gotas nasce nas pedras em que os fios batem
    const onde = (n, cada, tam) => { const a = new Float32Array(n * 4); for (let i = 0; i < n; i += cada) { const [s, z, t, w] = batidas[(i / cada) % batidas.length]; a.set([s, z, t - tPe, tam * w], i * 4); } return a; };
    this.base = pe; this.tPe = tPe;
    this.top = [...P(0, meio.T), z0];

    const placa = new THREE.PlaneGeometry(2, 2), ng = new THREE.InstancedBufferGeometry();
    ng.index = placa.index; ng.setAttribute('position', placa.attributes.position); ng.setAttribute('uv', placa.attributes.uv);
    ng.setAttribute('aSemente', new THREE.InstancedBufferAttribute(sementes(64), 4));
    ng.setAttribute('aOnde', new THREE.InstancedBufferAttribute(onde(64, 2, 0.017), 4));
    ng.instanceCount = 42;
    const vento = { uTime: windUniforms.uTime, uWindDir: windUniforms.uWindDir, uWindStr: windUniforms.uWindStr };
    this.nevoa = new THREE.Mesh(ng, new THREE.ShaderMaterial({ vertexShader: NEVOA_VERT, fragmentShader: NEVOA_FRAG, transparent: true, depthWrite: false, fog: true, uniforms: { ...vento, uFrente: frente, ...LUZ, ...fog } }));
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(420 * 3), 3));
    gg.setAttribute('aSemente', new THREE.BufferAttribute(sementes(420), 4));
    gg.setAttribute('aOnde', new THREE.BufferAttribute(onde(420, 2, 0.011), 4));
    this.uAlt = { value: 900 };
    this.gotas = new THREE.Points(gg, new THREE.ShaderMaterial({ vertexShader: GOTA_VERT, fragmentShader: GOTA_FRAG, transparent: true, depthWrite: false, fog: true, uniforms: { uTime: windUniforms.uTime, uAlt: this.uAlt, uFrente: frente, ...LUZ, ...fog } }));
    // respingo: jatos brancos curtos que estouram onde cada fio entra na água
    const rg = new THREE.InstancedBufferGeometry(), NJ = 200, jo = new Float32Array(NJ * 4), peso = pes.reduce((a, q) => a + q[3] + 5, 0);
    for (let i = 0; i < NJ; i++) { let r = ((i + 0.5) / NJ) * peso, k = 0; while (r > pes[k][3] + 5) r -= pes[k++][3] + 5; const q = pes[k]; jo.set([q[0], 0, q[2] - tPe, q[3]], i * 4); }
    rg.index = placa.index; rg.setAttribute('position', placa.attributes.position); rg.setAttribute('uv', placa.attributes.uv);
    rg.setAttribute('aSemente', new THREE.InstancedBufferAttribute(sementes(NJ), 4)); rg.setAttribute('aOnde', new THREE.InstancedBufferAttribute(jo, 4));
    rg.instanceCount = NJ;
    this.jatos = new THREE.Mesh(rg, new THREE.ShaderMaterial({ vertexShader: JATO_VERT, fragmentShader: JATO_FRAG, transparent: true, depthWrite: false, fog: true, uniforms: { uNivel: RIO.u, uTime: windUniforms.uTime, uFrente: frente, ...LUZ, ...fog } }));
    this.gotas.onBeforeRender = (r) => { this.uAlt.value = r.domElement.height; };
    for (const [o, ordem] of [[this.jatos, 1.8], [this.gotas, 2], [this.nevoa, 2.5]]) {
      o.position.set(pe[0], 0, pe[1]);
      o.frustumCulled = false;
      o.renderOrder = ordem;
      if (o !== this.nevoa) o.layers.set(2); // rápidas: desenhadas depois do antisserrilhado temporal
      this.scene.add(o);
    }

    // sem árvores em cima do paredão nem na frente da queda
    const zone = [];
    for (let t = -60; t <= meio.T + 220; t += 70) for (const s of [-150, 0, 150]) { const [x, y] = P(s, t); zone.push({ x, y, r: 105 }); }
    this.clearZones = zone;
    // matacões meio enterrados: quebram a beirada e cercam o poço
    const props = [{ id: 'cachoeira-paredao', kind: 'paredao', x: pe[0], y: pe[1], z: 0, parts: [], phys: { name: 'paredao', model: { geometry: g }, m: new THREE.Matrix4(), reach: L + 260 } }];
    const rock = (s, t, z, k, sp = 'matacao') => {
      const [x, y] = P(s, t);
      props.push({ id: 'cachoeira' + props.length, kind: 'planta', sp, x, y, z: z ?? Math.max(-26, f.H(x, y)) - (sp === 'matacao' ? 38 : 16) * k, s: k, rot: props.length * 2.3 + 0.4 });
    };
    const tb = meio.T + 5 + V0 * fimPe;
    rock(118, meio.T - 34, meio.z - 14, 0.62); rock(-122, meio.T - 40, meio.z - 16, 0.75);
    rock(6, meio.T - 14, meio.z - 14, 0.26, 'pedra_b'); rock(-46, meio.T - 4, meio.z - 13, 0.20, 'pedra_a'); rock(-82, meio.T - 10, meio.z - 12, 0.30, 'pedra_c'); rock(26, meio.T - 8, meio.z - 12, 0.26, 'pedra_a');
    // pedras soltas ao pé dos fios, onde a água termina de quebrar
    rock(22, tb + 6, -16, 0.40, 'pedra_b'); rock(84, tb + 8, -14, 0.46, 'pedra_c'); rock(-76, tb - 2, -12, 0.42, 'pedra_a');
    rock(150, tb + 14, null, 0.95); rock(-158, tb + 4, null, 0.85); rock(118, tb + 58, null, 0.5, 'pedra_a');
    rock(-104, tb + 48, null, 0.55, 'pedra_c'); rock(-206, tb + 40, null, 0.7, 'pedra_b'); rock(44, tb + 34, -14, 0.34, 'pedra_c');
    // samambaias e antúrios nas fendas dos flancos, onde a névoa molha
    const V = (R + 1), alt = (s, t) => { // altura da pedra no ponto (coluna mais próxima)
      const i = Math.round(((s / L + 1) / 2) * C); let z = -1e9;
      for (let j = 0; j < TOPO; j++) { const o = (i * V + j) * 3, a = (pos[o] - bx) * fx + (pos[o + 2] - by) * fy; if (Math.abs(a - t) < 9) z = Math.max(z, pos[o + 1]); }
      return z;
    };
    for (let k = 0; k < 170; k++) {
      const a = ruido.noise(k * 3.7, 0.4) * 1.6, lado = k % 2 ? 1 : -1, fundo = k % 5 === 0, s = lado * (fundo ? 30 + (k * 29) % 90 : 112 + (k * 53) % 235), t = fundo ? meio.T - 150 - ((k * 23) % 90) : meio.T - 12 - ((k * 37) % 250), z = alt(s, t);
      const [x, y] = P(s, t);
      if (z < f.H(x, y) - 2) continue;
      props.push({ id: 'cachoeira' + props.length, kind: 'planta', sp: ['feto', 'anturio', 'feto2', 'ubim', 'taja', 'calateia', 'feto'][k % 7], x, y, z: z - 3, s: 0.6 + Math.abs(a) * 0.5, rot: k * 1.9 });
    }
    for (let k = 0; k < 90; k++) {
      const s = (k % 2 ? 1 : -1) * (95 + sorte(k, 11) * 205), t = -185 + sorte(k, 13) * 150, z = alt(s, t), [x, y] = P(s, t);
      if (z < f.H(x, y) - 2) continue;
      props.push({ id: 'cachoeira' + props.length, kind: 'planta', sp: ['ubim', 'feto', 'calateia', 'feto2', 'anturio', 'taja'][k % 6], x, y, z: z - 7, s: 1.0 + sorte(k, 17) * 0.8, rot: k * 2.1 });
    }
    // folhagem nos dois cantos da beirada, onde a pedra lisa dobrava como uma casca
    for (let k = 0; k < 18; k++) {
      const s = (k % 2 ? 1 : -1) * (91 + sorte(k, 21) * 27), t = meio.T - 6 - sorte(k, 23) * 46, z = alt(s, t), [x, y] = P(s, t);
      if (z < f.H(x, y) - 2) continue;
      props.push({ id: 'cachoeira' + props.length, kind: 'planta', sp: ['feto', 'anturio', 'feto2', 'calateia'][k % 4], x, y, z: z - 4, s: 0.55 + sorte(k, 27) * 0.4, rot: k * 2.7 });
    }
    // capoeira agarrada no talude dos lados: é o que faz a pedra parecer parte do morro
    for (let k = 0; k < 130; k++) {
      const lado = k % 2 ? 1 : -1, s = lado * (VAO * 1.32 + sorte(k, 3) * 225), i = Math.round(((s / L + 1) / 2) * C), j = TOPO + Math.floor(Math.pow(sorte(k, 5), 1.2) * FACE * 0.86), o = (i * V + j) * 3;
      const [x, z, y] = [pos[o], pos[o + 1], pos[o + 2]];
      if (z < 8 || z < f.H(x, y) - 2) continue;
      props.push({ id: 'cachoeira' + props.length, kind: 'planta', sp: ['feto', 'ubim', 'anturio', 'feto2', 'calateia', 'feto', 'taja'][k % 7], x, y, z: z - 5, s: 0.65 + sorte(k, 7) * 0.7, rot: k * 2.4 });
    }
    this.props = props;
    return props;
  }

  // o turbilhão no pé é desenhado pela água
  update(dt, water) {
    if (this.base) for (const o of [this.jatos, this.gotas, this.nevoa]) o.position.y = RIO.z;
    if (water && this.base && !this.ligada) { this.ligada = true; water.queda(this.base[0], this.base[1], 140, -this.site.dx, -this.site.dy); }
  }

  // ponto de vista para começar o jogo: em terra, de frente para a queda
  viewpoint() {
    const f = this.world.field, s = this.site, side = [-s.dy, s.dx];
    for (const d of [380, 460, 540, 300, 620]) for (const sgn of [1, -1]) for (const lat of [0, 0.5, 1]) {
      const x = this.base[0] - s.dx * d * 0 + side[0] * d * sgn * (0.6 + lat * 0.3) - s.dx * d * 0.5, y = this.base[1] + side[1] * d * sgn * (0.6 + lat * 0.3) - s.dy * d * 0.5;
      if (f.H(x, y) > 6 && f.slope(x, y) < 0.5) return [x, y];
    }
    return null;
  }
}
