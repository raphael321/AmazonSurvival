import * as THREE from 'three';

// Material físico do terreno e da mata (padrão em docs/12-padrao-visual.md): relevo e aspereza saem
// de um mapa só, nome_nr.webp (R, G = normal com Y para cima; B = aspereza).

/** Lê o mapa: devolve a aspereza e guarda a normal do texel em nrN. Vai em <roughnessmap_fragment>. */
export const NR_LE = (fator = '1.0') => /* glsl */ `
  float roughnessFactor = roughness;
  vec3 nrN = vec3(0.0, 0.0, 1.0);
  #ifdef USE_NORMALMAP_TANGENTSPACE
    vec3 nrT = texture2D(normalMap, vNormalMapUv).xyz;
    nrN.xy = (nrT.xy * 2.0 - 1.0) * normalScale;
    nrN.z = sqrt(max(0.04, 1.0 - dot(nrN.xy, nrN.xy)));
    roughnessFactor = nrT.z;
  #endif
  roughnessFactor = clamp(roughnessFactor * (${fator}), 0.06, 1.0);`;
/** Aplica a normal lida (precisa da matriz tbn). Vai em <normal_fragment_maps>. */
export const NR_USA = /* glsl */ `
  #ifdef USE_NORMALMAP_TANGENTSPACE
    normal = normalize(tbn * nrN);
  #endif`;
/** Normal macia (da copa, da touceira) que não vira no verso da folha, com a base para o relevo. */
export const NORMAL_MACIA = /* glsl */ `
  float faceDirection = 1.0;
  vec3 normal = normalize(vNormal);
  #ifdef USE_NORMALMAP_TANGENTSPACE
    mat3 tbn = getTangentFrame(-vViewPosition, normal, vNormalMapUv);
  #endif
  vec3 nonPerturbedNormal = normal;`;
/** Sombra da copa com furos: o sol chega salpicado ao chão. O furo é escolhido pelo ponto do chão onde
 *  aquele raio cai, então atravessa todas as camadas de folha e a mancha fica parada quando o sol anda. */
export const FUROS = { value: 0.63 }; // corte do ruído: menor = mais sol
export function sombraFurada() {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uFuros = FUROS;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vChao;').replace('#include <project_vertex>', /* glsl */ `#include <project_vertex>
  vec4 wS = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    wS = instanceMatrix * wS;
  #endif
  wS = modelMatrix * wS;
  vec3 sL = vec3(viewMatrix[0].z, viewMatrix[1].z, viewMatrix[2].z); // direção do sol = eixo da câmera de sombra
  vChao = wS.xz - sL.xz / max(sL.y, 0.2) * wS.y;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', /* glsl */ `#include <common>
varying vec2 vChao;
uniform float uFuros;
float fH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float fN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(fH(i), fH(i + vec2(1, 0)), f.x), mix(fH(i + vec2(0, 1)), fH(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <alphatest_fragment>', /* glsl */ `#include <alphatest_fragment>
  // clareiras largas onde a copa é rala, e nelas manchas do tamanho de um palmo a um passo
  float ralo = fN(vChao / 330.0), furo = 0.62 * fN(vChao / 46.0) + 0.38 * fN(vChao / 17.0 + 7.3);
  if (furo > uFuros + 0.30 * (0.55 - ralo)) discard;`);
  };
  return m;
}
/** Reflexo do céu do momento, coberto em parte pela copa. A luz difusa do céu é a da HemisphereLight
 *  (a mesma conta dos cartões de longe), só que tapada pela copa. Vai em <lights_fragment_maps>. */
export const CEU_REFLETIDO = (aberto) => /* glsl */ `
  #if defined(RE_IndirectDiffuse)
    irradiance *= mix(0.38, 0.85, uMolhado) * mix(vec3(1.02, 1.0, 0.70), vec3(1.0, 1.0, 0.86), uMolhado * 0.6); // a copa esconde boa parte do céu; com ele fechado a luz vem de todo lado
  #endif
  #if defined(USE_ENVMAP) && defined(RE_IndirectSpecular)
    { // debaixo da copa o que reflete é céu coado por folhas: quase sem azul
      vec3 ceuR = getIBLRadiance(geometryViewDir, geometryNormal, material.roughness);
      radiance += mix(vec3(dot(ceuR, vec3(0.3, 0.6, 0.1))), ceuR, 0.18) * vec3(1.0, 1.0, 0.86) * (${aberto});
    }
  #endif`;
