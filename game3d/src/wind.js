import * as THREE from 'three';
import { makePerlin } from '../../game/src/engine/perlin.js';

// Vento global: UM campo (ruído Perlin) compartilhado entre GPU e CPU.
// Direção muda devagar; rajadas são faixas de ruído que viajam no sentido do vento.
// Grama, árvores, traços brancos e fumaça leem o mesmo campo, então se movem juntos.
// Coordenadas: plano xz do three = (x, y) do jogo.

export const windUniforms = {
  uTime: { value: 0 },
  uWindDir: { value: new THREE.Vector2(0.8, 0.6) },
  uWindStr: { value: 1 },
  // caminho já percorrido pelo vento (segundos): sem e com a força. Use no lugar de
  // uWindDir * uTime, que dispara quando a direção ou a força mudam no meio do jogo.
  uWindDesl: { value: new THREE.Vector2() },
  uWindDeslF: { value: new THREE.Vector2() },
};

// clima e rajada são escritos pelo tempo (tempo3d.js); os outros vêm do painel
export const windSettings = { strength: 0.8, direction: 35, gust: 0.35, clima: 1, rajada: 0.3 };

// Perlin 2D clássico (Stefan Gustavson) em GLSL, com nomes prefixados para não colidir.
export const WIND_GLSL = /* glsl */ `
uniform float uTime;
uniform vec2 uWindDir;
uniform float uWindStr;
uniform vec2 uWindDesl, uWindDeslF;
vec4 wPermute(vec4 x) { return mod(((x * 34.0) + 1.0) * x, 289.0); }
vec2 wFade(vec2 t) { return t * t * t * (t * (t * 6.0 - 15.0) + 10.0); }
float wNoise(vec2 P) {
  vec4 Pi = floor(P.xyxy) + vec4(0.0, 0.0, 1.0, 1.0);
  vec4 Pf = fract(P.xyxy) - vec4(0.0, 0.0, 1.0, 1.0);
  Pi = mod(Pi, 289.0);
  vec4 ix = Pi.xzxz, iy = Pi.yyww, fx = Pf.xzxz, fy = Pf.yyww;
  vec4 i = wPermute(wPermute(ix) + iy);
  vec4 gx = 2.0 * fract(i * 0.0243902439) - 1.0;
  vec4 gy = abs(gx) - 0.5;
  gx = gx - floor(gx + 0.5);
  vec2 g00 = vec2(gx.x, gy.x), g10 = vec2(gx.y, gy.y), g01 = vec2(gx.z, gy.z), g11 = vec2(gx.w, gy.w);
  vec4 norm = 1.79284291400159 - 0.85373472095314 * vec4(dot(g00, g00), dot(g01, g01), dot(g10, g10), dot(g11, g11));
  g00 *= norm.x; g01 *= norm.y; g10 *= norm.z; g11 *= norm.w;
  float n00 = dot(g00, vec2(fx.x, fy.x)), n10 = dot(g10, vec2(fx.y, fy.y));
  float n01 = dot(g01, vec2(fx.z, fy.z)), n11 = dot(g11, vec2(fx.w, fy.w));
  vec2 f = wFade(Pf.xy);
  vec2 nx = mix(vec2(n00, n01), vec2(n10, n11), f.x);
  return 2.3 * mix(nx.x, nx.y, f.y);
}
// vento no ponto (vetor no plano xz): direção global × força com rajadas que viajam
// rajadas largas e lentas: faixas grandes de ruído que atravessam o campo devagar
vec2 windAt(vec2 p) {
  float g = wNoise(p * 0.0009 - uWindDesl * 0.14);
  return uWindDir * uWindStr * (0.5 + 0.5 * g);
}
`;

// Patch de shader: copas e folhas balançam (altura ao quadrado = topo mexe mais), com tremor.
const SWAY_GLSL = /* glsl */ `
vec4 wpos = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  wpos = instanceMatrix * wpos;
  vec4 worg = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
#else
  vec4 worg = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
#endif
wpos = modelMatrix * wpos;
float swH = max(0.0, wpos.y - worg.y);
vec2 swW = windAt(worg.xz);
float swF = wNoise(worg.xz * 0.013 + vec2(uTime * 0.8, uTime * 0.6));
wpos.xz += swW * (9.0 * pow(swH / 300.0, 2.0) + 0.035 * swH) * (1.0 + 0.2 * swF);
vec4 mvPosition = viewMatrix * wpos;
gl_Position = projectionMatrix * mvPosition;
`;

// devolve uma cópia do material que balança com o vento
const swayCache = new Map();
export function swaying(material) {
  if (swayCache.has(material)) return swayCache.get(material);
  const m = material.clone();
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, windUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n' + WIND_GLSL)
      .replace('#include <project_vertex>', SWAY_GLSL);
  };
  m.customProgramCacheKey = () => 'sway:' + material.type;
  swayCache.set(material, m);
  return m;
}

// lado CPU (partículas): mesmo comportamento, ruído Perlin do jogo
const perlin = makePerlin(4242);
export function windAt(x, y, t) {
  const d = windUniforms.uWindDir.value, s = windUniforms.uWindStr.value, o = windUniforms.uWindDesl.value;
  const g = perlin.noise(x * 0.0009 - o.x * 0.14, y * 0.0009 - o.y * 0.14);
  const k = s * (0.5 + 0.5 * g);
  return [d.x * k, d.y * k];
}

// atualiza direção (muda devagar) e força (rajadas no tempo)
let antes = 0;
export function updateWind(t) {
  const dt = Math.max(0, Math.min(0.1, t - antes));
  antes = t;
  windUniforms.uTime.value = t;
  const base = THREE.MathUtils.degToRad(windSettings.direction);
  const a = base + perlin.noise(t * 0.02, 7.3) * 0.45;
  windUniforms.uWindDir.value.set(Math.cos(a), Math.sin(a));
  // tempestade: rajadas mais fundas e mais rápidas
  const g = Math.min(0.9, windSettings.gust + 0.45 * windSettings.rajada);
  const n = perlin.noise(t * 0.08, 3.1) + windSettings.rajada * 0.6 * perlin.noise(t * 0.45, 9.7);
  windUniforms.uWindStr.value = Math.max(0.05, windSettings.strength * windSettings.clima * (1 - g * 0.5 + g * 0.5 * (n + 1)));
  windUniforms.uWindDesl.value.addScaledVector(windUniforms.uWindDir.value, dt);
  windUniforms.uWindDeslF.value.addScaledVector(windUniforms.uWindDir.value, dt * windUniforms.uWindStr.value);
}
