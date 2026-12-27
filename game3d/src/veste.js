import * as THREE from 'three';
import { climaUniforms } from './clima.js';

// Uso e tempo na pessoa: barro que sobe da barra da calça e da bota, manchas de suor e chuva no tecido,
// pele com poros, vermelhidão e barba por fazer. Tudo na pose de descanso, para não escorregar com o gesto.
const RUIDO = /* glsl */ `
float vH(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(vH(i), vH(i + vec3(1, 0, 0)), f.x), mix(vH(i + vec3(0, 1, 0)), vH(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(vH(i + vec3(0, 0, 1)), vH(i + vec3(1, 0, 1)), f.x), mix(vH(i + vec3(0, 1, 1)), vH(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
// a altura vira relevo pela derivada na tela
vec3 vRelevo(vec3 n, float h) { vec3 x = dFdx(vViewPosition), y = dFdy(vViewPosition), a = cross(y, n), b = cross(n, x); float d = dot(x, a);
  vec3 r = abs(d) * n - sign(d) * (dFdx(h) * a + dFdy(h) * b); return dot(r, r) > 1e-20 ? normalize(r) : n; }`;

const TECIDO = {
  cor: /* glsl */ `
  float mancha = vN(vP * 9.0) * 0.6 + vN(vP * 31.0) * 0.4, fino = vN(vP * 140.0);
  float barro = clamp(smoothstep(0.62, 0.0, vP.y + (mancha - 0.5) * 0.55) * 1.15 + smoothstep(0.58, 0.74, mancha) * 0.6, 0.0, 0.88) * (0.7 + 0.3 * fino);
  float encard = smoothstep(0.42, 0.62, vN(vP * 5.0 + 3.0)); // encardido em áreas grandes
  // suor: gola, meio das costas e axilas
  float suor = max(exp(-pow(vP.x / 0.10, 2.0)) * smoothstep(1.12, 1.40, vP.y), smoothstep(0.10, 0.03, length(vec2(abs(vP.x) - 0.17, vP.y - 1.36)))) * smoothstep(0.25, 0.55, mancha);
  float umido = clamp(max(uMolhado * 1.25 - 0.55 * mancha + 0.3 * smoothstep(1.05, 1.5, vP.y), suor * 0.75), 0.0, 1.0); // a chuva pega primeiro os ombros
  diffuseColor.rgb = mix(diffuseColor.rgb * (0.46 + 0.62 * mancha) * mix(vec3(1.0), vec3(0.80, 0.74, 0.62), encard), vec3(0.125, 0.078, 0.042) * (0.7 + 0.6 * fino), barro);
  diffuseColor.rgb *= mix(1.0, 0.46, umido);`,
  aspereza: 'roughnessFactor = mix(clamp(roughnessFactor + barro * 0.15, 0.0, 1.0), 0.30 + 0.25 * fino, umido * 0.85);',
  relevo: 'normal = vRelevo(normal, (vN(vP * 34.0) * 0.0035 + barro * vN(vP * 60.0) * 0.003) * 48.0);',
};
const PELE = (barba) => ({
  cor: /* glsl */ `
  float mancha = vN(vP * 38.0) * 0.6 + vN(vP * 95.0) * 0.4, fino = vN(vP * 420.0), topo = uTopo - vP.y; // topo = distância ao alto da cabeça, em metros
  float rosto = smoothstep(0.07, 0.11, vP.z) * step(topo, 0.32);
  float maca = rosto * exp(-pow((topo - 0.150) / 0.025, 2.0)) * smoothstep(0.012, 0.04, abs(vP.x));
  float queixo = ${barba} * step(topo, 0.30) * smoothstep(0.160, 0.188, topo) * smoothstep(0.262, 0.225, topo) * smoothstep(0.03, 0.08, vP.z);
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.86, 0.78, 0.74), mancha * 0.95);
  diffuseColor.rgb *= mix(vec3(1.0), vec3(1.06, 0.80, 0.74), maca * 0.7);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.52, 0.50, 0.52), queixo * (0.45 + 0.5 * fino));
  float suor = mix(0.25, 1.0, uMolhado) * smoothstep(0.35, 0.75, mancha + 0.2 * rosto);`,
  aspereza: 'roughnessFactor = mix(0.62 + 0.18 * fino, 0.27, suor * 0.8);',
  relevo: 'normal = vRelevo(normal, (vN(vP * 420.0) * 0.00045 + vN(vP * 150.0) * 0.0006) * 48.0);',
});
const CABELO = {
  cor: /* glsl */ `
  float fio = vN(vec3(vP.x * 520.0, vP.y * 60.0, vP.z * 90.0)), mecha = vN(vP * vec3(110.0, 26.0, 40.0));
  diffuseColor.rgb = mix(vec3(0.014, 0.010, 0.008), vec3(0.055, 0.036, 0.024), fio * mecha);
  diffuseColor.a -= (1.0 - smoothstep(0.15, 0.6, fio * 0.7 + mecha * 0.5)) * smoothstep(0.98, 0.7, diffuseColor.a);`,
  aspereza: 'roughnessFactor = mix(0.70, 0.40, max(uMolhado * 0.8, mecha * 0.4));',
  relevo: 'normal = vRelevo(normal, (fio * 0.0011 + mecha * 0.0035) * 48.0);',
};

/** Aplica ao material de uma malha com esqueleto. 'topo' = altura da cabeça em metros. */
export function veste(o, topo, homem) {
  const m = o.material, n = m.name;
  if (m.userData.veste) return;
  m.userData.veste = true;
  if (/sobrancelha/.test(n)) { m.color.set('#20160f'); m.alphaTest = 0.18; return; }
  const p = /corpo/.test(n) ? PELE(homem ? '1.0' : '0.0') : /cabelo/.test(n) ? CABELO : /cilios|olhos/.test(n) ? null : TECIDO;
  if (!p) return;
  // a posição do arquivo é comprimida (-1 a 1); a inversa do osso raiz a leva a metros, com Z para cima
  const rep = new THREE.Matrix4().makeRotationX(-Math.PI / 2).multiply(o.skeleton.boneInverses[0]);
  const U = { uRepV: { value: rep }, uTopo: { value: topo }, uMolhado: climaUniforms.uMolhado };
  const antes = m.onBeforeCompile, chave = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (sh, r) => {
    antes.call(m, sh, r);
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uRepV;\nvarying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vP = (uRepV * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uTopo, uMolhado;\nvarying vec3 vP;`)
      .replace('void main() {', `${RUIDO}\nvoid main() {`)
      .replace('#include <map_fragment>', '#include <map_fragment>\n' + p.cor)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  ' + p.aspereza)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  ' + p.relevo);
  };
  m.customProgramCacheKey = () => chave() + '|veste' + n + homem;
}
