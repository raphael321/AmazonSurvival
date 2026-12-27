import * as THREE from 'three';
import { uMolhadoBicho } from './tempo-bicho.js';
import { recorta } from './vista.js';
import { luzPropria } from './pele.js';

// Pele dos bichos: pelo em camadas, e escamas em relevo. O molhado da pele vem de
// afinaMaterial (real.js); aqui só os fios encharcam.
//
// Pelo: a malha é desenhada várias vezes, cada vez um pouco mais para fora (uma chamada só,
// instanciada). Cada camada mostra um corte dos fios; empilhadas, viram pelo com volume na
// silhueta. As camadas diminuem com a distância e somem longe, onde ninguém veria um fio.
// Os fios nascem da posição na pose de descanso, então não escorregam quando o bicho se mexe.

const CELULA = /* glsl */ `
vec3 pelHash(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}`;

// uQuadro = número do quadro para o antisserrilhado temporal desfazer o ruído; parado em 0 enquanto ele não existe
const ajustes = { camadas: 20, perto: 170, longe: 950, uQuadro: { value: 0 } };
export const PELAGEM = ajustes; // camadas = 0 desliga (quadro lento demais)
if (typeof window !== 'undefined') window.__pelagem = ajustes; // para medir o custo do pelo em tools/estudio/jogo.mjs

/** Esfera folgada em volta do bicho em qualquer pose: fora da vista (ou da luz) ele não é desenhado. */
export function envolve(mesh, folga = 0.75) {
  const cx = new THREE.Box3().setFromObject(mesh, true), t = cx.getSize(new THREE.Vector3());
  const inv = mesh.matrixWorld.clone().invert();
  mesh.boundingSphere = new THREE.Sphere(cx.getCenter(new THREE.Vector3()), Math.max(t.x, t.y, t.z) * folga).applyMatrix4(inv);
  mesh.frustumCulled = true;
}

/** Matriz que leva a posição gravada na malha para o espaço do modelo (a compressão muda a escala). */
function doArquivo(mesh) {
  const m = new THREE.Matrix4().multiplyMatrices(mesh.skeleton.bones[0].matrixWorld, mesh.skeleton.boneInverses[0]);
  return m.multiply(mesh.bindMatrix);
}

export function preparo(mesh, escala, frente) {
  const D = doArquivo(mesh), k = D.getMaxScaleOnAxis() * escala; // unidade da malha -> unidade do jogo
  const inv = D.clone().invert();
  const dir = (v) => v.clone().transformDirection(inv);
  return { D, k, tras: dir(frente.clone().multiplyScalar(-1)), baixo: dir(new THREE.Vector3(0, -1, 0)) };
}

/** Escamas (ou couro enrugado) em relevo, na pose de descanso. tam = tamanho da escama em unidades. */
export function escamas(mesh, escala, frente, { tam = 1.6, forca = 0.5, estica = 1.5, vinco = 0.3 } = {}) {
  const m = mesh.material;
  if (m.userData.escamas) return m;
  m.userData.escamas = true;
  const { k, tras } = preparo(mesh, escala, frente);
  const uEsc = { value: k / tam }, uEixo = { value: tras };
  const antes = m.onBeforeCompile, chave = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (sh, r) => {
    antes.call(m, sh, r);
    Object.assign(sh.uniforms, { uEsc, uEixo });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uEsc;\nuniform vec3 uEixo;\nvarying vec3 vEsc;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  vEsc = (position - uEixo * dot(position, uEixo) * ${(1 - 1 / estica).toFixed(3)}) * uEsc;`);
    sh.fragmentShader = 'varying vec3 vEsc;\n' + sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + CELULA + /* glsl */ `
// xyz = inclinação, w = altura da escama (0 no vinco, 1 no meio)
vec4 escama(vec3 p) {
  vec3 b = floor(p - 0.5), q1 = vec3(9.0), q2 = q1;
  float d1 = 9.0, d2 = 9.0;
  for (int i = 0; i < 8; i++) {
    vec3 c = b + vec3(float(i & 1), float((i >> 1) & 1), float((i >> 2) & 1));
    vec3 q = c + 0.5 + (pelHash(c) - 0.5) * 0.45 - p;
    float d = dot(q, q);
    if (d < d1) { d2 = d1; q2 = q1; d1 = d; q1 = q; } else if (d < d2) { d2 = d; q2 = q; }
  }
  float t = clamp((sqrt(d2) - sqrt(d1)) / 0.4, 0.0, 1.0);
  return vec4((normalize(q1) - normalize(q2)) * 6.0 * t * (1.0 - t) / 0.4, t * t * (3.0 - 2.0 * t));
}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
  float escPerto = 1.0 - smoothstep(0.25, 0.8, length(fwidth(vEsc)));
#ifdef PELE
  escPerto *= 1.0 - liso;
#endif
  float escS = 0.5, escV = ${vinco.toFixed(3)};
  vec4 esc = vec4(0.0);
  if (escPerto > 0.0) { esc = escama(vEsc); escS = pelHash(floor(vEsc)).x; diffuseColor.rgb *= mix(1.0, (1.0 - escV + 1.15 * escV * esc.w) * (0.88 + 0.24 * escS), escPerto); }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  // placa polida pelo uso, vinco fosco; cada escama com o seu brilho
  roughnessFactor = clamp(roughnessFactor * mix(1.0, mix(1.3, 0.62 + 0.3 * escS, esc.w), escPerto), 0.05, 1.0);`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
  { float c = mix(1.0, 0.45 + 0.55 * esc.w, escPerto); reflectedLight.indirectDiffuse *= c; reflectedLight.indirectSpecular *= c; }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  if (escPerto > 0.0) {
    vec3 ex = dFdx(vViewPosition), ey = dFdy(vViewPosition);
    vec3 r1 = cross(ey, normal), r2 = cross(normal, ex);
    float det = dot(ex, r1);
    vec2 dh = vec2(dot(esc.xyz, dFdx(vEsc)), dot(esc.xyz, dFdy(vEsc))) * escPerto * ${forca.toFixed(3)} * float(${(tam * 0.5).toFixed(3)});
    normal = normalize(abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2));
  }`);
  };
  m.customProgramCacheKey = () => chave() + '|escamas' + [tam, forca, estica, vinco];
  return m;
}

// comprimento do pelo em cada vértice: alfa da cor (bichos feitos por código) ou 1 menos as
// regiões nuas [x, y, z, raio] em frações do comprimento do modelo
function comprimentos(mesh, D, nu, len) {
  const g = mesh.geometry;
  if (g.userData.aPelo) return g.userData.aPelo;
  const n = g.attributes.position.count, a = new Float32Array(n), cor = g.attributes.color, v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    a[i] = cor && cor.itemSize === 4 ? cor.getW(i) : 1;
    if (!nu) continue;
    v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(D).divideScalar(len);
    for (const [x, y, z, r, resto = 0] of nu) {
      const d = Math.hypot(v.x - x, v.y - y, v.z - z) / r;
      if (d < 1) a[i] = Math.min(a[i], resto + (1 - resto) * Math.max(0, d * 2 - 1));
    }
  }
  return (g.userData.aPelo = new THREE.BufferAttribute(a, 1));
}

/**
 * Pelo sobre uma malha com ossos. escala = tamanho do modelo no jogo; frente = para onde ele olha.
 * compr = comprimento do fio e fio = distância entre fios, em unidades do jogo; cai = quanto o fio
 * tomba para trás; nu = regiões sem pelo.
 */
export function pelagem(mesh, escala, frente, { compr = 1.2, fio = 0.55, cai = 0.8, nu = null, len = 1, camadas = 1, seco = false } = {}) {
  const { D, k, tras, baixo } = preparo(mesh, escala, frente);
  const g = new THREE.InstancedBufferGeometry();
  g.index = mesh.geometry.index;
  for (const [n, a] of Object.entries(mesh.geometry.attributes)) g.setAttribute(n, a);
  g.setAttribute('aPelo', comprimentos(mesh, D, nu, len));
  const base = mesh.material;
  const m = new THREE.MeshStandardMaterial({ map: base.map, vertexColors: base.vertexColors, roughness: 0.82, envMapIntensity: 0.25 });
  // a cobertura vai para o MSAA; o alfa da tela fica como estava (senão a página aparece por trás)
  Object.assign(m, { alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  const U = {
    uCompr: { value: compr / k }, uFio: { value: k / fio }, uTras: { value: tras.multiplyScalar(cai).addScaledVector(baixo, cai * 0.55) },
    uN: { value: 1 }, uQuadroPelo: ajustes.uQuadro, uMolhado: seco ? { value: 0 } : uMolhadoBicho,
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute float aPelo;
uniform float uCompr, uFio, uN, uMolhado;
uniform vec3 uTras;
varying vec3 vFio;
varying float vAlt;
varying float vTem;
varying vec3 vFioT;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  vAlt = (float(gl_InstanceID) + 1.0) / uN;
  vTem = aPelo;
  vFio = position * uFio;
  vec3 pn = normalize(normal), tomba = uTras - pn * dot(uTras, pn);
  float alt = vAlt * (1.0 - 0.25 * uMolhado);
  transformed += (pn * alt + tomba * alt * alt * (1.0 + 0.6 * uMolhado)) * uCompr * aPelo;
  vec3 fioT = pn + 2.0 * tomba * (0.35 + 0.65 * alt) * (1.0 + 0.6 * uMolhado);
#ifdef USE_SKINNING
  fioT = (bindMatrixInverse * skinMatrix * bindMatrix * vec4(fioT, 0.0)).xyz;
#endif
  vFioT = normalMatrix * fioT;`);
    sh.fragmentShader = 'varying vec3 vFio;\nvarying vec3 vFioT;\nvarying float vAlt;\nvarying float vTem;\nuniform float uMolhado, uQuadroPelo;\n' + sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + CELULA + /* glsl */ `
// um fio por célula: devolve cobertura e um sorteio por fio
vec2 fioEm(vec3 p, float h, float px) {
  vec3 c = floor(p), s = pelHash(c);
  float d = length(fract(p) - 0.5 - (s - 0.5) * 0.5);
  float topo = 0.55 + 0.45 * s.x, raio = 0.56 * (1.0 - 0.8 * h / topo);
  return vec2(h > topo ? 0.0 : 1.0 - smoothstep(raio - px, raio + px, d), s.y);
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  if (vTem < 0.04) discard;
  // média das duas direções: na silhueta uma delas dispara e apagaria os fios; o ruído quebra os degraus do MSAA
  float px = 0.7 * sqrt(length(dFdx(vFio)) * length(dFdy(vFio))), grao = fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.588238 * (uQuadroPelo + floor(vAlt * 40.0)), vec2(0.06711056, 0.00583715)))) - 0.5;
  // de longe os fios se juntam em mechas: a célula dobra de tamanho para nunca ficar menor que uns 2 pixels
  float grau = max(0.0, log2(px / 0.36)), g0 = floor(grau), e0 = exp2(-g0), longe = smoothstep(1.0, 2.4, grau), macio = smoothstep(0.15, 0.5, px);
  vec2 a = fioEm(vFio * e0 + g0 * 17.7, vAlt, min(px * e0, 0.45)), b = fioEm(vFio * e0 * 0.5 + (g0 + 1.0) * 17.7, vAlt, min(px * e0 * 0.5, 0.45));
  vec2 f = mix(a, b, smoothstep(0.3, 0.7, grau - g0));
  f.x = mix(f.x, min(1.0, f.x * 1.6), uMolhado); // fio molhado gruda no vizinho
  float cobre = mix(f.x, 0.75 * (1.0 - vAlt) * (1.0 - vAlt), longe) + grao * 0.25 * longe;
  if (cobre < 0.08) discard;
  float tom = mix(mix(0.42, 0.7, macio), mix(1.22, 1.08, macio), vAlt) * mix(0.72 + 0.56 * f.y, 1.0, max(longe, macio * 0.6));
  diffuseColor.rgb *= mix(1.0, tom, min(1.0, vTem * 2.0)) * (1.0 - 0.38 * uMolhado);
  diffuseColor.a = cobre;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, 0.52, uMolhado);')
      // a raiz fica na sombra dos outros fios
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n  { float c = mix(0.42, 1.12, vAlt); reflectedLight.indirectDiffuse *= c; reflectedLight.indirectSpecular *= c; }');
    luzPropria(sh, 'pelo');
  };
  m.customProgramCacheKey = () => 'pelo';
  recorta(m);
  const casca = new THREE.SkinnedMesh(g, m);
  casca.bind(mesh.skeleton, mesh.bindMatrix);
  casca.bindMode = mesh.bindMode;
  casca.boundingSphere = mesh.boundingSphere;
  casca.frustumCulled = !!mesh.boundingSphere;
  casca.receiveShadow = true;
  casca.userData.pelo = true;
  const w = new THREE.Vector3(), q = new THREE.Vector3();
  casca.onBeforeRender = (_r, _s, cam) => {
    const osso = mesh.skeleton.bones[0], e = Math.cbrt(Math.abs(osso.matrixWorld.determinant()));
    const dist = q.setFromMatrixPosition(cam.matrixWorld).distanceTo(w.setFromMatrixPosition(osso.matrixWorld)) / Math.max(0.2, e / escala);
    const perto = 1 - THREE.MathUtils.smoothstep(dist, ajustes.perto, ajustes.longe);
    U.uN.value = Math.max(1, Math.round(ajustes.camadas * camadas * (0.35 + 0.65 * perto)));
    g.instanceCount = dist > ajustes.longe || !ajustes.camadas ? 0 : U.uN.value;
  };
  mesh.parent.add(casca);
  casca.position.copy(mesh.position); casca.quaternion.copy(mesh.quaternion); casca.scale.copy(mesh.scale);
  return casca;
}
