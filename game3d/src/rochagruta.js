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
uniform vec4 uBoca; uniform highp sampler3D tVol; uniform vec3 uVolA, uVolB; varying vec3 vPG, vNG;
float arG(vec3 p) { return (texture(tVol, (p.xzy - uVolA) * uVolB).r - 0.5) * 128.0; } // quanto falta até a parede; negativo dentro da pedra
float sombraG(vec3 p, vec3 n, vec3 luz) {
  vec3 o = p + n * 20.0, v = luz - o; float l = length(v), q = 8.0, s = 1.0; v /= l;
  for (int i = 0; i < 14; i++) { if (q > l - 8.0 || s < 0.03) break; float e = arG(o + v * q); s = min(s, clamp((e + 8.0 + 34.0 * smoothstep(60.0, 8.0, l - q)) / (3.0 + q * 0.1), 0.0, 1.0)); /* perto da luz o teto não conta: senão o último passo salta e desenha um disco */ q += clamp(e * 0.9, 10.0, 60.0); }
  return s * s * (3.0 - 2.0 * s); }`;

/** Põe a sombra da gruta num material comum (minérios). mexe(sh): o que mais mudar no shader. */
export function naGruta(m, chave, mexe) {
  m.volume = LUZ.tVol.value; // a abertura só manda para a placa as texturas que são propriedade do material
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { tVol: LUZ.tVol, uVolA: LUZ.uVolA, uVolB: LUZ.uVolB, uBoca: VISTA.uBoca });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPG, vNG;').replace('#include <begin_vertex>', '#include <begin_vertex>' + VERT);
    const luz = THREE.ShaderChunk.lights_fragment_begin, pede = 'getPointLightInfo( pointLight, geometryPosition, directLight );';
    if (!luz.includes(pede)) console.error('rochagruta: o three mudou o laço das luzes');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + SOMBRA)
      .replace('#include <lights_fragment_begin>', luz.replace(pede, pede + '\n\t\tif ( directLight.visible ) directLight.color *= sombraG( vPG, normalize( vNG ), ( vec4( pointLight.position - viewMatrix[ 3 ].xyz, 0.0 ) * viewMatrix ).xyz );'));
    // vista de fora, a névoa do dia não entra na caverna: sem isto o fundo do túnel, escuro, ficava azul como um pedaço de céu
    sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', `{ vec3 semAr = gl_FragColor.rgb;
  #include <fog_fragment>
  gl_FragColor.rgb = mix(gl_FragColor.rgb, semAr, smoothstep(150.0, 330.0, dot(cameraPosition.xz - uBoca.xy, uBoca.zw)) * smoothstep(0.0, 210.0, 230.0 - dot(vPG.xz - uBoca.xy, uBoca.zw))); }`);
    mexe?.(sh);
  };
  m.customProgramCacheKey = () => 'gruta|' + chave;
  return m;
}

/** aG: [oclusão, umidade, água parada]; aV: cor do minério na rocha e quanto dele há. */
export function rochaGruta() {
  const c = CAMADAS.indexOf('chao_rocha') + '.0';
  return naGruta(new THREE.MeshStandardMaterial({ name: 'rocha_gruta', roughness: 0.85, vertexColors: true, side: THREE.DoubleSide }), 'rocha', (sh) => {
    Object.assign(sh.uniforms, { tRocha: { value: TEX.chao_rocha }, tNR: { value: CHAO_NR }, uCham: LUZ.uCham, uDia: LUZ.uDia });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aG; attribute vec4 aV; varying vec3 vG3; varying vec4 vV;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vG3 = aG; vV = aV;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uCham; uniform vec3 uDia; uniform sampler2D tRocha; uniform highp sampler2DArray tNR; varying vec3 vG3; varying vec4 vV;')
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
  vec3 gN = normalize(vNG), gW = pow(abs(gN), vec3(4.0)); gW /= gW.x + gW.y + gW.z;
  vec3 gP = vPG / 190.0;
  vec3 gC = texture2D(tRocha, gP.zy).rgb * gW.x + texture2D(tRocha, gP.xz).rgb * gW.y + texture2D(tRocha, gP.xy).rgb * gW.z;
  gC = mix(gC, vec3(dot(gC, vec3(0.3333))), 0.55);
  // de perto a foto grande vira um borrão: entra o grão miúdo, que some com a distância
  float dC = length(vViewPosition), junto = smoothstep(420.0, 90.0, dC); vec3 gQ = vPG / 41.0;
  float grao = texture2D(tRocha, gQ.zy).g * gW.x + texture2D(tRocha, gQ.xz).g * gW.y + texture2D(tRocha, gQ.xy).g * gW.z;
  gC *= mix(1.0, 0.45 + 3.8 * grao, junto * 0.8);
  float gG = texture2D(tRocha, vPG.xz / 1300.0 + vPG.y / 2100.0).g; // manchas grandes: a foto não se repete à vista
  float veio = mix(texture2D(tRocha, vec2((vPG.x + vPG.z) / 150.0, vPG.y / 1500.0)).g, gG, 0.75 * junto), umido = clamp(smoothstep(0.34, 0.66, gG * 0.8 + veio * 0.6 - 0.15 * abs(gN.y)) * 0.8 + vG3.y, 0.0, 1.0);
  diffuseColor.rgb *= gC * (0.75 + 1.5 * gG) * mix(vec3(1.0), vec3(0.52, 0.52, 0.50), umido);
  float poca = smoothstep(0.35, 0.75, vG3.z); diffuseColor.rgb *= 1.0 - 0.55 * poca;
  float gM = texture2D(tRocha, vec2(vPG.x + vPG.z, vPG.y * 1.9) / 88.0).g, gF = texture2D(tRocha, vec2((vPG.x + vPG.z) / 120.0, vPG.y / 26.0)).g; // fios deitados na camada, não uma mancha
  float minerio = smoothstep(0.30, 0.75, vV.a * 0.9 + (gM - 0.20) * 0.7 + (gF - 0.20) * 1.1) * smoothstep(0.03, 0.30, vV.a) * 0.72;
  diffuseColor.rgb = mix(diffuseColor.rgb, vV.rgb * (0.35 + 1.0 * gM + 0.9 * dot(gC, vec3(0.3333))), minerio);`)
      .replace('#include <roughnessmap_fragment>', /* glsl */ `vec3 nX = texture(tNR, vec3(gP.zy, ${c})).xyz, nY = texture(tNR, vec3(gP.xz, ${c})).xyz, nZ = texture(tNR, vec3(gP.xy, ${c})).xyz;
  float roughnessFactor = clamp(mix(dot(vec3(nX.z, nY.z, nZ.z), gW), 0.3, umido * 0.7), 0.1, 1.0);
  roughnessFactor = mix(mix(roughnessFactor, 0.36, minerio), 0.28, poca);`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `nX = nX * 2.0 - 1.0; nY = nY * 2.0 - 1.0; nZ = nZ * 2.0 - 1.0;
  if (junto > 0.0) { nX.xy += (texture(tNR, vec3(gQ.zy, ${c})).xy * 2.0 - 1.0) * junto; nY.xy += (texture(tNR, vec3(gQ.xz, ${c})).xy * 2.0 - 1.0) * junto; nZ.xy += (texture(tNR, vec3(gQ.xy, ${c})).xy * 2.0 - 1.0) * junto; }
  normal = normalize(normal + (viewMatrix * vec4(vec3(0.0, -nX.y, nX.x) * gW.x + vec3(nY.x, 0.0, -nY.y) * gW.y + vec3(nZ.x, -nZ.y, 0.0) * gW.z, 0.0)).xyz * 1.5 * (1.0 - poca));
  normal = normalize(mix(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, poca));`)
      .replace('#include <aomap_fragment>', /* glsl */ `{ // de fora, a luz do dia morre logo depois da boca; quem está dentro enxerga pela tocha
    float fora = smoothstep(150.0, 330.0, dot(cameraPosition.xz - uBoca.xy, uBoca.zw)), fundo = 230.0 - dot(vPG.xz - uBoca.xy, uBoca.zw);
    float breu = mix(1.0, 0.05, fora * smoothstep(0.0, 210.0, fundo));
    reflectedLight.indirectDiffuse *= breu * vG3.x; reflectedLight.directDiffuse *= breu * mix(0.6, 1.0, vG3.x); reflectedLight.indirectSpecular *= breu * vG3.x * mix(1.0, 0.06, poca); reflectedLight.directSpecular *= breu * vG3.x * (1.0 - 3.4 * poca * (1.0 - poca)) * mix(1.0, 0.12, poca); // sem fio aceso na beira da água
    { vec3 dE = reflectedLight.directSpecular; reflectedLight.directSpecular = dE / (1.0 + 14.0 * smoothstep(0.0, 0.12, poca) * max(dE.r, max(dE.g, dE.b))); } // a luz na água é um brilho manso: lisa demais, virava uma lâmpada no chão
    if (poca > 0.01) { // a poça espelha a caverna: escura, com a claridade da chaminé quando o reflexo passa por ela
      vec3 olho = normalize(vPG - cameraPosition), rf = vec3(olho.x, -olho.y, olho.z); vec2 pc = uCham.xz - vPG.xz; float tr = max(0.0, dot(pc, rf.xz) / max(1e-4, dot(rf.xz, rf.xz)));
      float hr = vPG.y + rf.y * tr, perto = smoothstep(95.0, 20.0, length(pc - rf.xz * tr)) * smoothstep(uCham.y - 260.0, uCham.w, hr), fr = 0.02 + 0.70 * pow(1.0 - abs(olho.y), 5.0);
      float espelho = texture2D(tRocha, vec2(dot(vPG.xz + rf.xz * 420.0, vec2(0.0021, 0.0017)), vPG.y / 500.0 + rf.y * 1.6)).g; // a parede do outro lado, tremida
      reflectedLight.indirectSpecular += (uDia * 0.08 * perto + vec3(0.030, 0.022, 0.015) * espelho * espelho * 5.0) * fr * poca; }
    // o alto da chaminé está claro: a saída fica depois da curva
    float alto = smoothstep(uCham.y, uCham.w, vPG.y) * smoothstep(210.0, 120.0, distance(vPG.xz, uCham.xz)); reflectedLight.indirectDiffuse += diffuseColor.rgb * uDia * alto * alto; }`);
  });
}

/** Pedaço de minério. A cor nasce no próprio pedaço (não escorrega quando ele cai) e a base é a rocha da parede.
 *  tipo: 0 hematita, 1 malaquita, 2 ouro, 3 cristal (cor por vértice) */
export function peleMinerio(nome, tipo) {
  const c = CAMADAS.indexOf('chao_rocha') + '.0';
  return naGruta(new THREE.MeshStandardMaterial({ name: nome, vertexColors: true, roughness: 0.6 }), 'minerio', (sh) => {
    Object.assign(sh.uniforms, { tRocha: { value: TEX.chao_rocha }, tNR: { value: CHAO_NR }, uTipo: { value: tipo } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL, vNL; varying float vS; varying mat3 vM;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  vL = position; vNL = normal; mat4 mI = modelViewMatrix;
  #ifdef USE_INSTANCING
    mI = modelViewMatrix * instanceMatrix; vS = fract(float(gl_InstanceID) * 0.618) * 7.0;
  #endif
  vM = mat3(normalize(mI[0].xyz), normalize(mI[1].xyz), normalize(mI[2].xyz));`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D tRocha; uniform highp sampler2DArray tNR; uniform float uTipo; varying vec3 vL, vNL; varying float vS; varying mat3 vM;
vec3 mW; float triG(vec3 p) { return texture2D(tRocha, p.zy).g * mW.x + texture2D(tRocha, p.xz).g * mW.y + texture2D(tRocha, p.xy).g * mW.z; }`)
      .replace('#include <color_fragment>', /* glsl */ `
  mW = pow(abs(normalize(vNL)), vec3(3.0)); mW /= mW.x + mW.y + mW.z;
  vec3 mP = vL * 0.19 + vS; float g1 = triG(mP), g2 = triG(mP * 3.1 + 0.37), g3 = triG(mP * 0.45 + 0.71), mR = 0.8, mM = 0.0;
  vec3 mC, arenito = vec3(0.30, 0.20, 0.13) * (0.25 + 1.9 * g1) * (0.6 + 0.9 * g2);
  if (uTipo < 0.5) { // hematita: aço escuro com grão que brilha e ferrugem nas falhas
    float f = smoothstep(0.12, 0.19, g3 * 0.6 + g2 * 0.5);
    mC = mix(vec3(0.105, 0.036, 0.021) * (0.4 + 3.0 * g2), vec3(0.150, 0.140, 0.146) * (0.25 + 3.4 * g2), f); mM = 0.55 * f; mR = mix(0.9, 0.30 + 0.5 * (1.0 - g2), f);
  } else if (uTipo < 1.5) { // malaquita: faixas em volta de centros
    vec3 q = vL - vec3(0.45, 0.5, -0.3); float b = 0.5 + 0.5 * sin((min(length(q), length(vL + vec3(0.5, -0.35, -0.35)) + 0.13) + (g3 - 0.4) * 0.35) * 27.0);
    mC = mix(vec3(0.010, 0.062, 0.036), vec3(0.060, 0.235, 0.135), b * b * 0.8 + 0.2 * g2) * (0.45 + 1.4 * g1); mR = 0.38 + 0.45 * g2;
  } else if (uTipo < 2.5) { // quartzo cinza-escuro, para o ouro saltar: pedra clara virava arenito sob a tocha
    vec3 mL = mP * 0.9 + 0.23; float gl = textureLod(tRocha, mL.zy, 5.0).g * mW.x + textureLod(tRocha, mL.xz, 5.0).g * mW.y + textureLod(tRocha, mL.xy, 5.0).g * mW.z; // nível fixo: liso, e o fio não muda de lugar com a distância
    float onda = (gl - 0.145) * 34.0 + (g2 - 0.145) * 1.2, grosso = clamp(0.10 + 1.1 * gl, 0.12, 0.42);
    float fio = 1.0 - smoothstep(grosso, grosso + 0.10, abs(sin(dot(vL, vec3(3.1, 1.3, 2.2)) + vS + onda))); // fio grosso, que se vê de longe
    fio = max(fio, 1.0 - smoothstep(0.07, 0.15, abs(sin(dot(vL, vec3(-2.3, 3.4, 2.9)) + vS * 1.7 - onda * 0.8)))); // fio fino cruzando
    fio *= 0.35 + 0.65 * smoothstep(0.03, 0.09, g1); // gasto nas falhas da pedra
    mC = mix(vec3(0.105, 0.108, 0.115), vec3(0.060, 0.034, 0.022), smoothstep(0.13, 0.20, g1)) * (0.35 + 2.6 * g2);
    mC = mix(mC, vec3(0.98, 0.62, 0.075) * (0.62 + 1.7 * g2), fio); mM = 0.30 * fio; mR = mix(0.45 + 1.2 * g1, 0.27, fio);
  } else if (vColor.r > 1.5) { mC = arenito * vColor.rgb * 0.25; mR = 0.9; // base dos cristais e toco
  } else { mC = vColor.rgb * (0.40 + 1.9 * g2); mR = 0.12 + 1.1 * g1; }
  float solta = uTipo > 2.5 ? 1.0 : smoothstep(0.0, 0.35, vL.y + (g1 - 0.2) * 1.1 + (g2 - 0.2) * 0.5); // perto da parede ainda é arenito
  diffuseColor.rgb = mix(arenito, mC, solta) * mix(0.45, 1.0, smoothstep(-0.25, 0.5, vL.y));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.9, mR, solta);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mM * solta;')
      .replace('#include <normal_fragment_maps>', /* glsl */ `vec3 aX = texture(tNR, vec3(mP.zy, ${c})).xyz * 2.0 - 1.0, aY = texture(tNR, vec3(mP.xz, ${c})).xyz * 2.0 - 1.0, aZ = texture(tNR, vec3(mP.xy, ${c})).xyz * 2.0 - 1.0;
  normal = normalize(normal + vM * (vec3(0.0, -aX.y, aX.x) * mW.x + vec3(aY.x, 0.0, -aY.y) * mW.y + vec3(aZ.x, -aZ.y, 0.0) * mW.z) * (uTipo > 2.5 ? 0.45 : 1.5));`)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectSpecular *= 0.3; reflectedLight.indirectDiffuse *= mix(0.4, 1.0, smoothstep(-0.2, 0.6, vL.y));'); // o reflexo ambiente é o do céu, que não chega aqui
  });
}

/** Facho de claridade que desce da chaminé até o piso. de, ate: Vector3 */
export function facho(de, ate, r0, r1) {
  const g = new THREE.CylinderGeometry(r0, r1, 1, 32, 1, true), m = new THREE.ShaderMaterial({
    name: 'facho_gruta', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uDia: LUZ.uDia },
    vertexShader: 'varying vec3 vN, vP; varying float vA; void main() { vA = position.y + 0.5; vN = normalMatrix * normal; vec4 p = modelViewMatrix * vec4(position, 1.0); vP = p.xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: 'uniform vec3 uDia; varying vec3 vN, vP; varying float vA; void main() { float f = abs(dot(normalize(vN), normalize(vP))); gl_FragColor = vec4(uDia * f * f * f * (0.15 + 0.85 * vA) * smoothstep(0.0, 0.25, vA) * smoothstep(40.0, 160.0, -vP.z) * 0.032, 1.0); }',
  });
  const o = new THREE.Mesh(g, m), d = de.clone().sub(ate), l = d.length();
  o.position.copy(de).add(ate).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); o.scale.y = l;
  return o;
}
