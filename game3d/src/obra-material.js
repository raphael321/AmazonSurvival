import * as THREE from 'three';
import { climaUniforms } from './clima.js';
import { CEU_REFLETIDO } from './materia.js';

// Um material só para tudo o que se constrói e se cata do chão: madeira, tronco, palha, corda, topo de tora, pedra e
// tecido são camadas de duas pilhas de textura. Cada vértice traz a camada, o tom da peça e a luz que chega (kit.mjs).
const CAMADAS = ['tabua', 'tronco', 'palha', 'corda', 'topo', 'pedra', 'tecido'], LADO = 1024;

const pilha = (px, srgb) => {
  const t = new THREE.DataArrayTexture(new Uint8Array(CAMADAS.length * 4).map((_, i) => px[i % 4]), 1, 1, CAMADAS.length);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
  return t;
};
const COR = pilha([110, 92, 70, 255], true), NR = pilha([128, 128, 215, 255], false);

export async function carregaTexturasDeObra(base = '') {
  const le = async (t, fim) => {
    const c = new OffscreenCanvas(LADO, LADO), x = c.getContext('2d', { willReadFrequently: true }), d = new Uint8Array(LADO * LADO * 4 * CAMADAS.length);
    await Promise.all(CAMADAS.map(async (n, i) => {
      const f = `assets/tex/obra_${n}${fim}.webp`, b64 = window.__EMBEDDED_ASSETS && window.__EMBEDDED_ASSETS[f];
      const blob = b64 ? new Blob([Uint8Array.from(atob(b64), (q) => q.charCodeAt(0))], { type: 'image/webp' }) : await (await fetch(base + f)).blob();
      const b = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
      x.drawImage(b, 0, 0, LADO, LADO); d.set(x.getImageData(0, 0, LADO, LADO).data, i * LADO * LADO * 4); b.close();
    }));
    t.dispose(); t.image = { data: d, width: LADO, height: LADO, depth: CAMADAS.length };
    t.onUpdate = () => { t.image.data = null; t.onUpdate = null; }; // já está na placa
    t.needsUpdate = true;
  };
  await Promise.all([le(COR, ''), le(NR, '_nr')]);
}

export function materialDeObra() {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide, envMapIntensity: 1 });
  m.name = 'obra';
  // as pilhas ficam também no material: a abertura procura ali as texturas que manda para a placa
  m.obraCor = COR; m.obraNr = NR;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uObraCor: { value: COR }, uObraNr: { value: NR }, uMolhado: climaUniforms.uMolhado });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute vec3 aPeca;
varying vec2 vUvO, vTomLuz; flat varying float vCam;`).replace('#include <begin_vertex>', `#include <begin_vertex>
  vUvO = uv; vTomLuz = aPeca.xy; vCam = floor(aPeca.z * 8.0 + 0.5);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', /* glsl */ `#include <common>
precision highp sampler2DArray;
uniform sampler2DArray uObraCor, uObraNr;
uniform float uMolhado;
varying vec2 vUvO, vTomLuz; flat varying float vCam;
vec3 nrO;`)
      .replace('#include <map_fragment>', /* glsl */ `
  nrO = texture(uObraNr, vec3(vUvO, vCam)).xyz;
  vec3 corO = texture(uObraCor, vec3(vUvO, vCam)).rgb * (0.40 + 1.20 * vTomLuz.x);
  // sujeira nas frestas: onde a luz quase não chega a madeira nunca é limpa nem desbota
  corO *= mix(vec3(0.62, 0.60, 0.50), vec3(1.0), smoothstep(0.15, 0.75, vTomLuz.y));
  // molhado: a palha e a corda encharcam, a madeira escurece, a pedra só brilha
  float bebe = vCam > 4.5 && vCam < 5.5 ? 0.25 : 0.36;
  diffuseColor.rgb *= corO * (1.0 - bebe * uMolhado);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(nrO.z * mix(1.0, vCam > 1.5 && vCam < 3.5 ? 0.72 : 0.52, uMolhado), 0.08, 1.0);')
      .replace('#include <normal_fragment_maps>', /* glsl */ `
  { // relevo pela derivada na tela: as peças não guardam tangente
    vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vUvO), s1 = dFdy(vUvO);
    vec3 a = cross(q1, normal), b = cross(normal, q0), Tg = a * s0.x + b * s1.x, Bt = a * s0.y + b * s1.y;
    float det = max(dot(Tg, Tg), dot(Bt, Bt)), esc = det == 0.0 ? 0.0 : inversesqrt(det);
    vec3 n = vec3((nrO.xy * 2.0 - 1.0) * vec2(1.0, -1.0), 0.0); n.z = sqrt(max(0.04, 1.0 - dot(n.xy, n.xy)));
    normal = normalize(mat3(Tg * esc, Bt * esc, normal) * n);
  }`)
      .replace('#include <lights_fragment_maps>', CEU_REFLETIDO('0.35 * vTomLuz.y'))
      .replace('#include <aomap_fragment>', /* glsl */ `
  reflectedLight.indirectDiffuse *= vTomLuz.y; reflectedLight.indirectSpecular *= vTomLuz.y;
  reflectedLight.directDiffuse *= mix(0.55, 1.0, vTomLuz.y);`);
  };
  m.customProgramCacheKey = () => 'obra';
  return m;
}
