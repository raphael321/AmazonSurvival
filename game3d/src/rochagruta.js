import * as THREE from 'three';
import { VISTA } from './vista.js';
import { TEX, CHAO_NR, CAMADAS } from './texturas.js';

// Rocha da gruta: arenito em camadas, com a foto projetada dos três lados. A tocha e a claridade da chaminé fazem sombra
// macia sem mapa de sombra: cada ponto anda até a luz dentro de uma textura 3D que guarda a distância até a parede.

export const LUZ = { tVol: { value: null }, uVolA: { value: new THREE.Vector3() }, uVolB: { value: new THREE.Vector3(1, 1, 1) }, uCham: { value: new THREE.Vector4(0, 1e6, 0, 2e6) }, uDia: { value: new THREE.Color(0, 0, 0) } };

/** volume: o que Gruta.malha() devolve. */
export function ligaVolume({ dados, lados, min, passo, teto }) {
  const t = new THREE.Data3DTexture(dados, ...lados);
  t.format = THREE.RedFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true;
  LUZ.tVol.value = t; LUZ.teto = teto;
  LUZ.uVolB.value.set(...lados.map((n) => 1 / (n * passo)));
  LUZ.uVolA.value.set(...min.map((m) => m - passo / 2));
  return t;
}

const VERT = /* glsl */ `
  mat4 mG = modelMatrix;
  #ifdef USE_INSTANCING
    mG = modelMatrix * instanceMatrix;
  #endif
  vPG = (mG * vec4(position, 1.0)).xyz; vNG = mat3(mG) * (normal / vec3(dot(mG[0].xyz, mG[0].xyz), dot(mG[1].xyz, mG[1].xyz), dot(mG[2].xyz, mG[2].xyz)));`;
const SOMBRA = /* glsl */ `
uniform highp sampler3D tVol; uniform vec3 uVolA, uVolB; varying vec3 vPG, vNG;
float arG(vec3 p) { return (texture(tVol, (p.xzy - uVolA) * uVolB).r - 0.5) * 128.0; } // quanto falta até a parede; negativo dentro da pedra
float sombraG(vec3 p, vec3 n, vec3 luz) {
  vec3 o = p + n * 20.0, v = luz - o; float l = length(v), q = 8.0, s = 1.0; v /= l;
  for (int i = 0; i < 14; i++) { if (q > l - 8.0 || s < 0.03) break; float e = arG(o + v * q); s = min(s, clamp((e + 8.0) / (3.0 + q * 0.1), 0.0, 1.0)); q += clamp(e * 0.9, 10.0, 60.0); }
  return s * s * (3.0 - 2.0 * s); }`;

/** Põe a sombra da gruta num material comum (minérios). mexe(sh): o que mais mudar no shader. */
export function naGruta(m, chave, mexe) {
  m.volume = LUZ.tVol.value; // a abertura só manda para a placa as texturas que são propriedade do material
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { tVol: LUZ.tVol, uVolA: LUZ.uVolA, uVolB: LUZ.uVolB });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPG, vNG;').replace('#include <begin_vertex>', '#include <begin_vertex>' + VERT);
    const luz = THREE.ShaderChunk.lights_fragment_begin, pede = 'getPointLightInfo( pointLight, geometryPosition, directLight );';
    if (!luz.includes(pede)) console.error('rochagruta: o three mudou o laço das luzes');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + SOMBRA)
      .replace('#include <lights_fragment_begin>', luz.replace(pede, pede + '\n\t\tif ( directLight.visible ) directLight.color *= sombraG( vPG, normalize( vNG ), ( vec4( pointLight.position - viewMatrix[ 3 ].xyz, 0.0 ) * viewMatrix ).xyz );'));
    mexe?.(sh);
  };
  m.customProgramCacheKey = () => 'gruta|' + chave;
  return m;
}

/** aG: [oclusão, umidade, água parada]; aV: cor do minério na rocha e quanto dele há. */
export function rochaGruta() {
  const c = CAMADAS.indexOf('chao_rocha') + '.0';
  return naGruta(new THREE.MeshStandardMaterial({ name: 'rocha_gruta', roughness: 0.85, vertexColors: true, side: THREE.DoubleSide }), 'rocha', (sh) => {
    Object.assign(sh.uniforms, { tRocha: { value: TEX.chao_rocha }, tNR: { value: CHAO_NR }, uBoca: VISTA.uBoca, uCham: LUZ.uCham, uDia: LUZ.uDia });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aG; attribute vec4 aV; varying vec3 vG3; varying vec4 vV;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vG3 = aG; vV = aV;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uBoca, uCham; uniform vec3 uDia; uniform sampler2D tRocha; uniform highp sampler2DArray tNR; varying vec3 vG3; varying vec4 vV;')
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
  vec3 gN = normalize(vNG), gW = pow(abs(gN), vec3(4.0)); gW /= gW.x + gW.y + gW.z;
  vec3 gP = vPG / 190.0;
  vec3 gC = texture2D(tRocha, gP.zy).rgb * gW.x + texture2D(tRocha, gP.xz).rgb * gW.y + texture2D(tRocha, gP.xy).rgb * gW.z;
  gC = mix(gC, vec3(dot(gC, vec3(0.3333))), 0.55);
  float gG = texture2D(tRocha, vPG.xz / 1300.0 + vPG.y / 2100.0).g; // manchas grandes: a foto não se repete à vista
  float veio = texture2D(tRocha, vec2((vPG.x + vPG.z) / 150.0, vPG.y / 1500.0)).g, umido = clamp(smoothstep(0.34, 0.66, gG * 0.8 + veio * 0.6 - 0.15 * abs(gN.y)) * 0.8 + vG3.y, 0.0, 1.0);
  diffuseColor.rgb *= gC * (0.75 + 1.5 * gG) * mix(vec3(1.0), vec3(0.52, 0.52, 0.50), umido);
  float poca = smoothstep(0.35, 0.75, vG3.z); diffuseColor.rgb *= 1.0 - 0.55 * poca;
  float gM = texture2D(tRocha, vec2(vPG.x + vPG.z, vPG.y * 1.9) / 61.0).g, minerio = smoothstep(0.40, 0.54, vV.a + (gM - 0.40) * 0.9) * smoothstep(0.02, 0.12, vV.a);
  diffuseColor.rgb = mix(diffuseColor.rgb, vV.rgb * (0.45 + 1.5 * gM), minerio);`)
      .replace('#include <roughnessmap_fragment>', /* glsl */ `vec3 nX = texture(tNR, vec3(gP.zy, ${c})).xyz, nY = texture(tNR, vec3(gP.xz, ${c})).xyz, nZ = texture(tNR, vec3(gP.xy, ${c})).xyz;
  float roughnessFactor = clamp(mix(dot(vec3(nX.z, nY.z, nZ.z), gW), 0.3, umido * 0.7), 0.1, 1.0);
  roughnessFactor = mix(mix(roughnessFactor, 0.36, minerio), 0.05, poca);`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `nX = nX * 2.0 - 1.0; nY = nY * 2.0 - 1.0; nZ = nZ * 2.0 - 1.0;
  normal = normalize(normal + (viewMatrix * vec4(vec3(0.0, -nX.y, nX.x) * gW.x + vec3(nY.x, 0.0, -nY.y) * gW.y + vec3(nZ.x, -nZ.y, 0.0) * gW.z, 0.0)).xyz * 1.5 * (1.0 - poca));
  normal = normalize(mix(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, poca));`)
      .replace('#include <aomap_fragment>', /* glsl */ `{ // de fora, a luz do dia morre logo depois da boca; quem está dentro enxerga pela tocha
    float fora = smoothstep(150.0, 330.0, dot(cameraPosition.xz - uBoca.xy, uBoca.zw)), fundo = 230.0 - dot(vPG.xz - uBoca.xy, uBoca.zw);
    float breu = mix(1.0, 0.05, fora * smoothstep(0.0, 210.0, fundo));
    reflectedLight.indirectDiffuse *= breu * vG3.x; reflectedLight.directDiffuse *= breu * mix(0.6, 1.0, vG3.x); reflectedLight.indirectSpecular *= breu * vG3.x; reflectedLight.directSpecular *= breu * vG3.x;
    // o alto da chaminé está claro: a saída fica depois da curva
    float alto = smoothstep(uCham.y, uCham.w, vPG.y) * smoothstep(210.0, 120.0, distance(vPG.xz, uCham.xz)); reflectedLight.indirectDiffuse += diffuseColor.rgb * uDia * alto * alto; }`);
  });
}

/** Facho de claridade que desce da chaminé até o piso. de, ate: Vector3 */
export function facho(de, ate, r0, r1) {
  const g = new THREE.CylinderGeometry(r0, r1, 1, 32, 1, true), m = new THREE.ShaderMaterial({
    name: 'facho_gruta', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uDia: LUZ.uDia },
    vertexShader: 'varying vec3 vN, vP; varying float vA; void main() { vA = position.y + 0.5; vN = normalMatrix * normal; vec4 p = modelViewMatrix * vec4(position, 1.0); vP = p.xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: 'uniform vec3 uDia; varying vec3 vN, vP; varying float vA; void main() { float f = abs(dot(normalize(vN), normalize(vP))); gl_FragColor = vec4(uDia * f * f * f * (0.15 + 0.85 * vA) * smoothstep(0.0, 0.25, vA) * smoothstep(40.0, 160.0, -vP.z) * 0.045, 1.0); }',
  });
  const o = new THREE.Mesh(g, m), d = de.clone().sub(ate), l = d.length();
  o.position.copy(de).add(ate).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); o.scale.y = l;
  return o;
}
