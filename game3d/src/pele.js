import * as THREE from 'three';
import { climaUniforms } from './clima.js';

// Materiais físicos dos bichos: relevo fino, aspereza por região, olho com córnea e a luz própria
// de pelo e de membrana fina. Tudo entra no MeshStandardMaterial do three: luz do ambiente, sombra
// e pós-processamento continuam sendo os do jogo.

// ---------- couro: um azulejo de normal + aspereza + cavidade, feito uma vez ----------
let azulejo = null;
/** RG = inclinação, B = aspereza, A = altura (0 no fundo da ruga). Repete sem emenda. */
export function couro() {
  if (azulejo) return azulejo;
  const N = 256, h = new Float32Array(N * N), dado = new Uint8Array(N * N * 4);
  const sorte = (i, j, s) => { const v = Math.sin(i * 127.1 + j * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
  // gomos separados por rugas: distância à fronteira entre células
  const gomos = (x, y, c, s) => {
    const u = (x / N) * c, v = (y / N) * c, iu = Math.floor(u), iv = Math.floor(v);
    let a = 9, b = 9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const cu = (iu + i + c) % c, cv = (iv + j + c) % c;
      const d = Math.hypot(iu + i + sorte(cu, cv, s) - u, iv + j + sorte(cu, cv, s + 1) - v);
      if (d < a) { b = a; a = d; } else if (d < b) b = d;
    }
    return Math.min(1, (b - a) * 2.2);
  };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) h[y * N + x] = 0.55 * Math.sqrt(gomos(x, y, 11, 1)) + 0.3 * Math.sqrt(gomos(x, y, 27, 5)) + 0.15 * gomos(x, y, 61, 9);
  const em = (x, y) => h[((y + N) % N) * N + ((x + N) % N)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 4, gx = (em(x + 1, y) - em(x - 1, y)) * 2.2, gy = (em(x, y + 1) - em(x, y - 1)) * 2.2;
    dado[i] = 127.5 + 127.5 * Math.max(-1, Math.min(1, gx));
    dado[i + 1] = 127.5 + 127.5 * Math.max(-1, Math.min(1, gy));
    dado[i + 2] = 255 * (1 - 0.6 * em(x, y));
    dado[i + 3] = 255 * em(x, y);
  }
  azulejo = new THREE.DataTexture(dado, N, N);
  Object.assign(azulejo, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true });
  return azulejo;
}

// ---------- luz própria ----------
const LUZES = {
  // fio: dois brilhos ao longo do pelo (o de cima claro, o de baixo com a cor do fio) e a luz que atravessa a ponta na contraluz
  pelo: /* glsl */ `
  vec3 T = normalize(vFioT);
  float TL = dot(T, directLight.direction), sTL = sqrt(max(0.0, 1.0 - TL * TL));
  float NL = dot(geometryNormal, directLight.direction);
  vec3 H = normalize(directLight.direction + geometryViewDir);
  float TH1 = dot(normalize(T + geometryNormal * 0.10), H), TH2 = dot(normalize(T - geometryNormal * 0.16), H);
  float s1 = pow(max(0.0, 1.0 - TH1 * TH1), mix(40.0, 110.0, uMolhado)), s2 = pow(max(0.0, 1.0 - TH2 * TH2), 14.0);
  float luz = saturate(NL * 0.75 + 0.25) * mix(1.0, sTL, 0.45);
  float frente = saturate(NL * 2.0 + 0.3);
  float contra = pow(saturate(dot(-directLight.direction, geometryViewDir)), 3.0) * (1.0 - saturate(dot(geometryNormal, geometryViewDir))) * vAlt;
  reflectedLight.directDiffuse += directLight.color * material.diffuseColor * RECIPROCAL_PI * (luz + contra * 2.2);
  reflectedLight.directSpecular += directLight.color * frente * vAlt * vAlt * (s1 * mix(0.016, 0.10, uMolhado) + s2 * 0.10 * material.diffuseColor);`,
  // membrana fina (asa, orelha): a luz de trás passa avermelhada pelo sangue
  membrana: /* glsl */ `
  RE_Direct_Physical(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  reflectedLight.directDiffuse += directLight.color * saturate(-dot(geometryNormal, directLight.direction)) * vec3(0.13, 0.052, 0.03) * (0.25 + 5.0 * material.diffuseColor) * RECIPROCAL_PI;`,
};
/** Bicho no escuro (pele e pelo; chamar por último no onBeforeCompile): a copa tapa o céu da noite, sem isto ele parecia aceso; e o olho
 *  perde a cor, que só volta perto do fogo. */
export function noBreu(sh) {
  sh.uniforms.uBreu = climaUniforms.uNoite;
  sh.fragmentShader = 'uniform float uBreu;\n' + sh.fragmentShader.replace('#include <aomap_fragment>', '#include <aomap_fragment>\n  reflectedLight.indirectDiffuse *= 1.0 - 0.42 * uBreu;')
    .replace('#include <opaque_fragment>', `{ float lz = dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722)); outgoingLight = mix(outgoingLight, lz * vec3(0.86, 0.98, 1.08), 0.6 * uBreu * (1.0 - smoothstep(0.03, 0.22, lz))); }
#include <opaque_fragment>`);
}

/** Troca a conta da luz direta no shader (para usar dentro de onBeforeCompile). */
export function luzPropria(sh, tipo) {
  sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
void RE_Direct_Bicho(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {${LUZES[tipo]}
}
#undef RE_Direct
#define RE_Direct RE_Direct_Bicho`);
}

// ---------- pele ----------
/**
 * Relevo fino e aspereza por região, na pose de descanso (não escorrega com o movimento).
 * tam = lado do azulejo em unidades do jogo; forca = relevo; rugas = quanto a cavidade escurece;
 * liso = [[x, y, z, raio, aspereza]] em frações do comprimento (olho, nariz, boca molhada).
 * D = matriz da malha para o modelo; k = unidade da malha -> unidade do jogo; len = comprimento.
 */
export function pele(mesh, { D, k, len }, { tam = 6, forca = 0.5, rugas = 0.25, liso = [], luz = null } = {}) {
  const m = mesh.material;
  if (m.userData.pele) return m;
  m.userData.pele = true;
  const n = Math.max(1, liso.length);
  const U = {
    tCouro: { value: couro() }, uCouro: { value: k / tam },
    uRep: { value: new THREE.Matrix4().makeScale(1 / len, 1 / len, 1 / len).multiply(D) },
    uLiso: { value: Array.from({ length: n }, (_, i) => new THREE.Vector4(...(liso[i] || [9, 9, 9, 0.001]).slice(0, 4))) },
    uLisoR: { value: Array.from({ length: n }, (_, i) => liso[i]?.[4] ?? 0.1) },
  };
  const antes = m.onBeforeCompile, chave = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (sh, r) => {
    antes.call(m, sh, r);
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform mat4 uRep;\nuniform float uCouro;\nvarying vec3 vRep;\nvarying vec3 vCouro;\nvarying vec3 vCouroN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vRep = (uRep * vec4(position, 1.0)).xyz; vCouro = position * uCouro; vCouroN = normal;');
    sh.fragmentShader = `#define PELE\nuniform sampler2D tCouro;\nuniform vec4 uLiso[${n}];\nuniform float uLisoR[${n}];\nvarying vec3 vRep;\nvarying vec3 vCouro;\nvarying vec3 vCouroN;\n` + sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
  float liso = 0.0, lisoR = 0.1;
  for (int i = 0; i < ${n}; i++) { float q = 1.0 - smoothstep(0.7, 1.0, distance(vRep, uLiso[i].xyz) / uLiso[i].w); if (q > liso) { liso = q; lisoR = uLisoR[i]; } }
  vec3 cw = pow(abs(normalize(vCouroN + 1e-5)), vec3(4.0)) + 1e-6; cw /= cw.x + cw.y + cw.z;
  vec4 cx = texture2D(tCouro, vCouro.yz), cy = texture2D(tCouro, vCouro.zx), cz = texture2D(tCouro, vCouro.xy);
  vec2 couroRA = cx.ba * cw.x + cy.ba * cw.y + cz.ba * cw.z;
  vec3 couroG = vec3(0.0, cx.rg * 2.0 - 1.0) * cw.x + vec3(cy.g * 2.0 - 1.0, 0.0, cy.r * 2.0 - 1.0) * cw.y + vec3(cz.rg * 2.0 - 1.0, 0.0) * cw.z;
  couroG *= (1.0 - liso);
  diffuseColor.rgb *= 1.0 - ${rugas.toFixed(3)} * (1.0 - couroRA.y) * (1.0 - liso);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  roughnessFactor = mix(clamp(roughnessFactor * (0.72 + 0.62 * couroRA.x), 0.05, 1.0), lisoR, liso);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  normal = normalize(mix(normal, nonPerturbedNormal, liso * 0.85));
  {
    vec3 ex = dFdx(vViewPosition), ey = dFdy(vViewPosition), r1 = cross(ey, normal), r2 = cross(normal, ex);
    float det = dot(ex, r1);
    vec2 dh = vec2(dot(couroG, dFdx(vCouro)), dot(couroG, dFdy(vCouro))) * ${(tam * forca * 0.5).toFixed(3)};
    vec3 nr = abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2);
    if (dot(nr, nr) > 1e-20) normal = normalize(nr); // asa vista de lado: a derivada zera
  }`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
  reflectedLight.indirectDiffuse *= mix(1.0, 0.55 + 0.45 * couroRA.y, 1.0 - liso);
  reflectedLight.indirectSpecular *= mix(0.4 + 0.6 * couroRA.y, 3.0, liso);`);
    noBreu(sh);
    if (luz) luzPropria(sh, luz);
  };
  m.customProgramCacheKey = () => chave() + '|pele' + [n, tam, forca, rugas, luz];
  return m;
}

// ---------- unha ----------
const materialUnha = new THREE.MeshStandardMaterial({ color: '#4a3d2e', roughness: 0.68, envMapIntensity: 0.5 });
/** Casco curto e arredondado na beira do pé. p e fora no espaço do modelo, em pose de descanso. */
export function unha(osso, p, fora, raio) {
  const o = globo(osso, p, fora, raio, { material: materialUnha });
  o.scale.multiply(new THREE.Vector3(1.05, 0.95, 0.7));
  o.castShadow = o.receiveShadow = true;
  return o;
}

// ---------- olho ----------
const bola = new THREE.SphereGeometry(1, 20, 14), olhos = new Map();
function materialOlho(cor, fenda) {
  const c = cor + fenda;
  if (olhos.has(c)) return olhos.get(c);
  const m = new THREE.MeshStandardMaterial({ roughness: 0.04, envMapIntensity: 1 }), uIris = { value: new THREE.Color(cor) };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uIris = uIris;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOlho;\nvarying vec3 vOlhoV;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vOlho = position; vOlhoV = (inverse(modelViewMatrix) * vec4(0.0, 0.0, 0.0, 1.0)).xyz - position;');
    sh.fragmentShader = 'uniform vec3 uIris;\nvarying vec3 vOlho;\nvarying vec3 vOlhoV;\n' + sh.fragmentShader.replace('#include <map_fragment>', /* glsl */ `#include <map_fragment>
  // a córnea desvia o olhar: a íris fica um pouco atrás da superfície
  vec3 on = normalize(vOlho), od = refract(-normalize(vOlhoV), on, 0.75);
  vec2 q = (on + od * 0.22 / max(0.35, abs(dot(od, on)))).xy;
  float raio = length(q), ang = atan(q.y, q.x);
  float pup = ${fenda ? 'length(q * vec2(4.2, 1.15))' : 'raio * 1.9'};
  float raia = 0.72 + 0.28 * sin(ang * 23.0 + sin(ang * 7.0) * 2.0) * sin(ang * 41.0 + raio * 9.0);
  vec3 ir = uIris * raia * mix(1.35, 0.55, smoothstep(0.35, 0.85, raio));
  ir = mix(vec3(0.004), ir, smoothstep(0.55, 0.68, pup));
  diffuseColor.rgb = mix(ir, vec3(0.012, 0.009, 0.007), max(smoothstep(0.66, 0.84, raio), step(on.z, 0.05)));
  diffuseColor.rgb *= 1.0 - 0.8 * smoothstep(0.1, 0.6, on.y); // sombra da pálpebra`);
  };
  m.customProgramCacheKey = () => 'olho' + fenda;
  olhos.set(c, m);
  return m;
}
/** Globo do olho preso a um osso. p = centro no espaço do modelo (mundo, na pose de descanso); fora = para onde olha. */
export function globo(osso, p, fora, raio, { cor = '#b98a2e', fenda = false, material = null } = {}) {
  const o = new THREE.Mesh(bola, material || materialOlho(cor, fenda));
  const e = new THREE.Vector3(), q = new THREE.Quaternion(), t = new THREE.Vector3();
  osso.matrixWorld.decompose(t, q, e);
  const z = fora.clone().normalize(), x = new THREE.Vector3(0, 1, 0).cross(z).normalize();
  o.position.copy(p).applyMatrix4(osso.matrixWorld.clone().invert());
  o.quaternion.copy(q.invert()).multiply(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, z.clone().cross(x), z)));
  o.scale.setScalar(raio / e.x);
  o.userData.move = true;
  osso.add(o);
  return o;
}
