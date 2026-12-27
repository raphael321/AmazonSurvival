import * as THREE from 'three';
import { TEX } from './texturas.js';
import { LUZ, LUZ_GLSL } from './luz.js';
import { windUniforms } from './wind.js';
import { REFLEXO_GLSL, uniformesReflexo } from './reflexo.js';

// Água parada das poças: reflete as árvores do quadro anterior e o céu, mostra o barro no raso
// e abre anéis onde os pingos caem.
export const materialPoca = new THREE.ShaderMaterial({
  uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...LUZ, ...uniformesReflexo, uTime: windUniforms.uTime, tLama: { value: TEX.chao_lama } },
  fog: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  vertexShader: /* glsl */ `
#include <common>
#include <fog_pars_vertex>
attribute float aProf;
varying float vProf;
varying vec3 vP;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vP = wp.xyz; vProf = aProf;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
  fragmentShader: /* glsl */ `
#include <common>
#include <fog_pars_fragment>
${LUZ_GLSL}
${REFLEXO_GLSL}
uniform float uTime;
uniform sampler2D tLama;
varying float vProf;
varying vec3 vP;
void main() {
  float grao = dot(texture2D(tLama, vP.xz / 95.0).rgb, vec3(0.4, 0.5, 0.1));
  float prof = vProf - (grao - 0.10) * 9.0 - (texture2D(tLama, vP.zx / 410.0).g - 0.09) * 26.0 + (uMolhado - 1.0) * 7.0; // beira recortada pelo barro; seca de fora para dentro
  if (prof <= 0.0) discard;
  float beira = smoothstep(0.0, 0.9, prof), dist = length(cameraPosition - vP);
  vec3 V = normalize(cameraPosition - vP);
  vec2 n = (aneis(vP.xz, 19.0, uTime * 1.5) + aneis(vP.zx + 13.0, 12.0, uTime * 1.9) * 0.7) * uChuva * smoothstep(1500.0, 300.0, dist);
  n += vec2(sin(vP.x * 0.09 + uTime * 1.4), sin(vP.z * 0.08 - uTime * 1.2)) * 0.02;
  vec3 N = normalize(vec3(n.x * 0.10, 1.0, n.y * 0.10));
  vec3 R = reflect(-V, N); R.y = max(R.y, 0.02);
  float fres = 0.16 + 0.84 * pow(1.0 - max(0.0, dot(N, V)), 2.3);
  vec4 cena = reflexoCena(vP, normalize(R), granulado(gl_FragCoord.xy + 5.588238 * mod(uQuadro, 64.0)));
  vec3 refl = mix(reflexoMata(R), cena.rgb, cena.a);
  vec3 barro = texture2D(tLama, vP.xz / 190.0 + N.xz * 0.05).rgb * vec3(1.3, 0.9, 0.58) * 0.5;
  vec3 fundo = mix(barro, vec3(0.040, 0.029, 0.017), 1.0 - exp(-prof * 0.42)) * luzDifusa(vec3(0.0, 1.0, 0.0));
  vec3 col = mix(fundo, refl, clamp(fres * 1.15, 0.0, 0.94));
  gl_FragColor = vec4(col, beira * mix(0.78, 0.97, smoothstep(0.0, 4.0, prof)));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`,
});
