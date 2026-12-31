import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { windAt, windUniforms } from './wind.js';
import { CLIMA, climaUniforms } from './clima.js';
import { makePerlin } from '../../game/src/engine/perlin.js';
import { LUZ, LUZ_GLSL } from './luz.js';

// Fogueira: pedras com fuligem, lenha em brasa, cinza no chão, chama com volume, clarão no ar
// úmido, fagulhas e fumaça. O que é luz ou ar vai na camada 2 (desenhada depois da suavização
// temporal e composta sobre a imagem, já com o alfa multiplicado). 48 unidades = 1 m.

const noise = makePerlin(911), CAMADA = 2;

// ---------- ruído 3D que se repete, uma textura para tudo daqui ----------
// r, g, b: três campos lisos independentes (4 células por volta) · a: quatro oitavas somadas
const N3 = 32;
export function fazGrao() {
  const P = 16, tab = new Float32Array(P * P * P * 3 * 4);
  let s = 90210;
  const sorte = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < tab.length; i += 3) { const z = sorte() * 2 - 1, a = sorte() * 6.2832, r = Math.sqrt(1 - z * z); tab[i] = Math.cos(a) * r; tab[i + 1] = Math.sin(a) * r; tab[i + 2] = z; }
  const curva = (t) => t * t * t * (t * (t * 6 - 15) + 10), mix = (a, b, k) => a + (b - a) * k;
  const perlin = (x, y, z, f, campo) => {
    x *= f; y *= f; z *= f;
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = x - i, v = y - j, w = z - k;
    const c = (a, b, d) => { const o = ((((i + a) % f) + ((j + b) % f) * P + ((k + d) % f) * P * P) + campo * P * P * P) * 3; return tab[o] * (u - a) + tab[o + 1] * (v - b) + tab[o + 2] * (w - d); };
    const U = curva(u), V = curva(v), W = curva(w);
    return mix(mix(mix(c(0, 0, 0), c(1, 0, 0), U), mix(c(0, 1, 0), c(1, 1, 0), U), V), mix(mix(c(0, 0, 1), c(1, 0, 1), U), mix(c(0, 1, 1), c(1, 1, 1), U), V), W);
  };
  const d = new Uint8Array(N3 ** 3 * 4), oito = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let k = 0, o = 0; k < N3; k++) for (let j = 0; j < N3; j++) for (let i = 0; i < N3; i++, o += 4) {
    const x = (i + 0.5) / N3, y = (j + 0.5) / N3, z = (k + 0.5) / N3;
    for (let c = 0; c < 3; c++) d[o + c] = oito(0.5 + 0.72 * perlin(x, y, z, 4, c));
    d[o + 3] = oito(0.5 + 0.62 * (perlin(x, y, z, 4, 3) + 0.5 * perlin(x, y, z, 8, 3) + 0.27 * perlin(x, y, z, 16, 3)));
  }
  const t = new THREE.Data3DTexture(d, N3, N3, N3);
  t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 4; t.needsUpdate = true;
  return t;
}

// ---------- pedras, lenha e cinza ----------
// aL: ponto no espaço do desenho (a veia da madeira corre em y)
// aT: tipo (0 pedra, 1 lenha, 2 chão), queimado, sorte (na lenha: volta em torno da tora, em quadros de carvão)
function poeAtributos(g, tipo, queima, sorte, desenho, volta) {
  const p = g.attributes.position, L = new Float32Array(p.count * 3), T = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const v = [p.getX(i), p.getY(i), p.getZ(i)];
    L.set(desenho ? desenho(v) : v, i * 3); T.set([tipo, queima(v), volta ? g.attributes.uv.getX(i) * volta : sorte], i * 3);
  }
  g.setAttribute('aL', new THREE.BufferAttribute(L, 3)); g.setAttribute('aT', new THREE.BufferAttribute(T, 3));
  if (g.attributes.uv) g.deleteAttribute('uv');
  return g;
}
const lim = (v) => Math.min(1, Math.max(0, v)), sm = (x, a, b) => { const k = lim((x - a) / (b - a)); return k * k * (3 - 2 * k); };

function pedra(k, n) {
  let g = new THREE.IcosahedronGeometry(1, 5);
  g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, 1e-4); // vértices comuns: a pedra não fica facetada
  const p = g.attributes.position, v = new THREE.Vector3(), cortes = [];
  for (let c = 0; c < 13; c++) cortes.push([new THREE.Vector3(noise.noise(k * 7.1 + c, 1.5), noise.noise(k * 3.3 + c, 5.5) * 0.8, noise.noise(k * 5.7 + c, 9.5)).normalize(), 0.56 + 0.42 * Math.abs(noise.noise(k + c * 1.7, 3.1))]);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    for (const [d, r] of cortes) { const a = v.dot(d); if (a > r) v.addScaledVector(d, (r - a) * 0.93); } // lascas: faces quase planas de quina gasta
    v.multiplyScalar(1.12 + 0.07 * noise.noise(v.x * 2.6 + k * 9, v.y * 2.6 + v.z * 2) + 0.03 * noise.noise(v.x * 7 + k, v.y * 7 - v.z * 6));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  const a = ((k + 0.28 * noise.noise(k * 1.9, 0.4)) / n) * Math.PI * 2, R = 24.5 + 2.5 * noise.noise(k * 2.7, 8.8), t = 7.0 + 6.5 * noise.noise(k * 4.1, 2.2);
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a) * R, t * 0.26, Math.sin(a) * R), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.3 * noise.noise(k, 7), k * 2.4, 0.3 * noise.noise(k, 17))), new THREE.Vector3(t * (1.15 + 0.3 * noise.noise(k * 6.3, 4.4)), t * (0.78 + 0.25 * noise.noise(k * 5.1, 6.6)), t)));
  if (g.attributes.normal) g.computeVertexNormals();
  return poeAtributos(g, 0, ([x, y, z]) => sm(-(x * Math.cos(a) + z * Math.sin(a)) + R, -t * 0.6, t * 0.9), k / n);
}

/** Tora de 'a' até 'b' (pontos), com a ponta de cima queimada. */
function tora(k, a, b, r) {
  const L = a.distanceTo(b), g = new THREE.CylinderGeometry(r * 0.78, r, L, 12, 14), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), an = Math.atan2(z, x), u = y / L + 0.5;
    const e = 1 + 0.16 * noise.noise(Math.cos(an) * 1.7 + k * 5, y * 0.09 + Math.sin(an)) + 0.09 * noise.noise(an * 3 + k, y * 0.4) - 0.34 * sm(u, 0.72, 1.02);
    p.setXYZ(i, x * e + 1.3 * Math.sin(u * 4 + k * 2), y + (Math.abs(y) > L * 0.49 ? noise.noise(x * 0.6 + k, z * 0.6) * 2.2 : 0), z * e + 1.0 * Math.sin(u * 3 + k));
  }
  g.computeVertexNormals();
  const desenho = ([x, y, z]) => [x + k * 31, y, z + k * 17];
  poeAtributos(g, 1, ([, y]) => sm(y / L + 0.5, 0.18, 0.66), 0, desenho, 6);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  return g.applyMatrix4(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)));
}

const RCHAO = 46; // cinza no meio, terra queimada em volta
function chao(altura) {
  let g = new THREE.BufferGeometry(); const pos = [], A = 9, S = 44;
  for (let i = 0; i < A; i++) for (let j = 0; j < S; j++) {
    const P = (u, w) => { const r = (u / A) * RCHAO, a = (w / S) * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r; return [x, altura(x, z) + 0.7 + 2.2 * sm(r, 21, 4), z]; };
    pos.push(...P(i, j), ...P(i + 1, j + 1), ...P(i + 1, j), ...P(i, j), ...P(i, j + 1), ...P(i + 1, j + 1));
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g = mergeVertices(g, 1e-3); g.computeVertexNormals();
  return poeAtributos(g, 2, ([x, , z]) => Math.hypot(x, z) / RCHAO, 0);
}

function materialBase(u, opcoes) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.92, envMapIntensity: 0.3, ...opcoes });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, { uMolhado: climaUniforms.uMolhado, uNoite: climaUniforms.uNoite });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aL, aT; varying vec3 vL, vT;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = aL; vT = aT;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', /* glsl */ `#include <common>
precision highp sampler3D;
uniform sampler3D uGrao; uniform float uTime, uVivo, uMolhado, uNoite;
varying vec3 vL, vT;
float altura(vec3 p) {
  float a = texture(uGrao, p * (vT.x > 0.5 && vT.x < 1.5 ? vec3(0.105, 0.022, 0.105) : vec3(0.036))).a, b = texture(uGrao, p * 0.13 + 0.31).a;
  return vT.x < 0.5 ? a * 0.9 + (b + texture(uGrao, p * 0.47).a) * 0.18 : vT.x < 1.5 ? a * 1.5 + b * 0.4 : a + b * 0.9;
}
vec3 relevo(vec3 N, float forca) { // a altura é lida de novo ao lado: a derivada dela sairia em blocos de 2x2 pontos
  vec3 X = dFdx(vViewPosition), Y = dFdy(vViewPosition), A = cross(Y, N), B = cross(N, X);
  float h = altura(vL), det = dot(X, A); vec3 g = sign(det) * ((altura(vL + dFdx(vL)) - h) * A + (altura(vL + dFdy(vL)) - h) * B);
  return normalize(abs(det) * N + forca * g);
}`).replace('#include <map_fragment>', /* glsl */ `
float alto = 0.0, aspero = 0.92, brasa = 0.0, seco = 1.0;
{
  vec3 f = vT.x > 0.5 && vT.x < 1.5 ? vL * vec3(0.105, 0.022, 0.105) : vL * 0.036; // na lenha o desenho é esticado
  vec4 a = texture(uGrao, f), b = texture(uGrao, vL * 0.13 + 0.31);
  float fino = b.a;
  vec3 c;
  if (vT.x < 0.5) {
    float poro = texture(uGrao, vL * 0.47).a; fino = mix(fino, poro, 0.5);
    vec3 tom = mix(vec3(1.0, 0.93, 0.80), vec3(0.90, 0.96, 1.0), fract(vT.z * 5.3));
    c = tom * mix(vec3(0.080, 0.072, 0.060), vec3(0.185, 0.172, 0.148), smoothstep(0.25, 0.78, a.a)) * (0.72 + 0.56 * vT.z) * (0.35 + 1.3 * fino);
    c = mix(c, vec3(0.085, 0.052, 0.032), smoothstep(2.6, 0.2, vL.y + (a.a - 0.5) * 7.0) * 0.85); // terra grudada embaixo
    c = mix(c, vec3(0.055, 0.075, 0.030), smoothstep(0.50, 0.78, a.g + (fino - 0.5) * 0.4) * 0.55 * (1.0 - vT.y)); // limo do lado de fora
    c = mix(c, vec3(0.013, 0.012, 0.011), smoothstep(0.02, 0.85, vT.y + (a.a - 0.5) * 0.7) * 0.88); // fuligem do lado do fogo
    alto = a.a * 0.9 + fino * 0.35; aspero = 0.86;
  } else if (vT.x < 1.5) {
    float q = clamp(vT.y + (a.a - 0.5) * 0.8, 0.0, 1.0);
    c = mix(vec3(0.050, 0.032, 0.020), vec3(0.150, 0.102, 0.064), smoothstep(0.34, 0.68, a.a)) * (0.7 + 0.6 * fino);
    // carvão racha em quadrinhos atravessados na veia
    vec4 r = texture(uGrao, vL * vec3(0.060, 0.090, 0.060) + 0.7);
    vec2 cel = vec2(vT.z + (r.r - 0.5) * 1.1 + (fino - 0.5) * 0.22, 0.0); float col = mod(floor(cel.x), 6.0);
    cel.y = vL.y * 0.27 + fract(col * 0.618) + (r.g - 0.5) * 1.6 + (fino - 0.5) * 0.25;
    vec2 e2 = 0.5 - abs(fract(cel) - 0.5); float e = min(e2.x * 2.8, e2.y * 3.7);
    float larga = 0.05 + 0.42 * smoothstep(0.40, 0.72, r.b), racha = 1.0 - smoothstep(larga * 0.25, larga, e), face = fract(sin(dot(floor(cel), vec2(12.99, 78.23))) * 437.5);
    c = mix(c, vec3(0.012, 0.011, 0.011) + 0.05 * vec3(0.9, 0.95, 1.0) * smoothstep(0.62, 0.8, fino), smoothstep(0.25, 0.6, q));
    c = mix(c, vec3(0.30, 0.29, 0.275), smoothstep(0.62, 0.95, q) * smoothstep(0.48, 0.64, b.b) * 0.45); // casca de cinza na ponta
    float pulsa = texture(uGrao, vec3(vL.xz * 0.02, uTime * 0.045)).b;
    brasa = smoothstep(0.45, 0.9, q) * (racha * smoothstep(0.30, 0.60, r.b + (fino - 0.5) * 0.5) + (1.0 - racha) * 0.22 * smoothstep(0.55, 1.0, face + (fino - 0.5) * 1.4)) * smoothstep(0.32, 0.62, pulsa);
    alto = a.a * 1.5 + fino * 0.4 - racha * 0.7 * smoothstep(0.3, 0.7, q);
  } else {
    float borda = vT.y + (a.a - 0.5) * 0.85 + (fino - 0.5) * 0.3;
    diffuseColor.a = smoothstep(1.0, 0.45, borda) * smoothstep(1.0, 0.8, vT.y);
    c = mix(vec3(0.036, 0.030, 0.025), vec3(0.075, 0.052, 0.035), smoothstep(0.45, 0.85, borda));
    float cinza = smoothstep(0.58, 0.22, borda) * (0.45 + 0.55 * smoothstep(0.32, 0.62, a.g));
    c = mix(c, vec3(0.27, 0.26, 0.245) * (0.45 + 1.1 * fino), cinza);
    c = mix(c, vec3(0.012), smoothstep(0.64, 0.70, b.r) * 0.85 * smoothstep(0.8, 0.5, borda)); // pedaços de carvão
    float pulsa = texture(uGrao, vec3(vL.xz * 0.03, uTime * 0.05)).g;
    brasa = smoothstep(0.42, 0.12, borda) * smoothstep(0.56, 0.72, b.g) * smoothstep(0.34, 0.66, pulsa) * 1.2;
    alto = a.a + fino * 0.9; seco = 1.0 - smoothstep(0.55, 0.3, borda);
  }
  diffuseColor.rgb = c * mix(1.0, 0.6, uMolhado * seco * (1.0 - 0.7 * vT.y * step(vT.x, 1.5)));
  aspero = mix(aspero, 0.45, uMolhado * seco * 0.6);
}`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = aspero;')
      .replace('#include <normal_fragment_maps>', 'normal = relevo(normal, vT.x > 1.5 ? 0.9 : 1.0);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += mix(vec3(0.95, 0.075, 0.006), vec3(1.0, 0.40, 0.075), smoothstep(0.45, 1.0, brasa)) * brasa * (uVivo + 1.9 * (1.0 - uVivo) * (1.0 - uVivo)) * mix(1.4, 0.85, uNoite);\n\n  if (vT.x < 1.5) totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.36, 0.11) * 0.38 * uNoite * uVivo; // o chão aceso devolve luz no lado escuro das pedras')
      // o fogo não é um ponto: encostada nele a luz não passa do brilho da própria chama
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{ float l = max(max(reflectedLight.directDiffuse.r, reflectedLight.directDiffuse.g), reflectedLight.directDiffuse.b); reflectedLight.directDiffuse /= 1.0 + (vT.x > 1.5 ? 0.3 : vT.x > 0.5 ? 2.4 : 0.9) * l; reflectedLight.directSpecular /= 1.0 + 3.0 * l; }');
  };
  m.customProgramCacheKey = () => 'fogueira';
  return m;
}

// ---------- chama ----------
// Volume percorrido raio a raio. O fogo de lenha arde numa casca fina onde o gás encontra o ar:
// por isso a borda brilha mais que o miolo e se dobra em lençóis. O desenho sobe acelerando com a
// raiz da altura (medida clássica de chama livre) e bojos nascem embaixo umas 1,8 vez por segundo.
const CX = 40, CY = 104;
const CHAMA_VERT = /* glsl */ `
varying vec3 vP, vCam;
void main() {
  vP = position; vCam = (inverse(modelViewMatrix) * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const CHAMA_FRAG = /* glsl */ `
precision highp sampler3D;
uniform sampler3D uGrao;
uniform mat4 modelViewMatrix, projectionMatrix;
uniform float uT, uVivo, uNoite; uniform vec2 uDeita;
varying vec3 vP, vCam;
const int N = 84;
void main() {
  vec3 rd = normalize(vP - vCam), k = 1.0 / rd;
  vec3 a = (vec3(-${CX}.0, 0.0, -${CX}.0) - vCam) * k, b = (vec3(${CX}.0, ${CY}.0, ${CX}.0) - vCam) * k, lo = min(a, b), hi = max(a, b);
  float t0 = max(max(lo.x, lo.y), max(lo.z, 0.0)), t1 = min(hi.x, min(hi.y, hi.z));
  // cilindro justo: os passos ficam curtos e as camadas não aparecem
  float A = dot(rd.xz, rd.xz), B = dot(vCam.xz, rd.xz), D = B * B - A * (dot(vCam.xz, vCam.xz) - 1100.0);
  if (D <= 0.0) discard;
  D = sqrt(D); t0 = max(t0, (-B - D) / A); t1 = min(t1, (-B + D) / A);
  if (t1 <= t0) discard;
  float gr = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
  // passo longo no vazio e curto dentro do fogo: a casca tem uns 2 cm e um passo fixo desenhava curvas de nível
  float t = t0 + (gr + 0.5) * 0.6, ds = 0.9, tr = 1.0, viva = mix(0.45, 1.0, uVivo);
  vec3 cor = vec3(0.0);
  for (int i = 0; i < N; i++) {
    t += ds; if (t > t1 || tr < 0.03) break;
    vec3 p = vCam + rd * t; ds = 3.0;
    float h = p.y / ${CY}.0, s = sqrt(h + 0.015);
    p.xz -= uDeita * h * h * 34.0;
    if (dot(p.xz, p.xz) > 1600.0) continue;
    float v = s * 0.92 - uT * 0.80;
    vec3 g = texture(uGrao, vec3(p.x * 0.0125, v, p.z * 0.0125)).rgb - 0.5;
    vec2 q = p.xz + g.xy * 40.0 * smoothstep(0.02, 0.55, h);
    vec3 m = texture(uGrao, vec3(q.x * 0.034, v * 1.5 + 0.3, q.y * 0.034)).rgb - 0.5;
    q += m.xy * 19.0 * smoothstep(0.0, 0.4, h);
    vec3 fi = texture(uGrao, vec3(q.x * 0.085, v * 2.5 + 0.7, q.y * 0.085)).rgb - 0.5; // fios compridos que lambem para cima
    q += fi.xy * 9.0 * smoothstep(0.0, 0.25, h);
    float bojo = 1.0 + 0.12 * sin(6.2831853 * (1.75 * uT - s * 2.1)) * smoothstep(0.05, 0.3, h);
    // três pés de fogo entre as toras, que se juntam e se separam
    float pe = min(length(q - vec2(6.5, 2.0)), min(length(q - vec2(-5.0, 6.0)), length(q + vec2(2.0, 7.5))));
    float junto = mix(pe + 5.5, length(q), smoothstep(0.08, 0.60, h));
    float raio = 16.5 * bojo * smoothstep(-0.12, 0.13, h) * pow(max(1.0 - h / viva, 0.0), 0.82);
    float z = 1.0 - junto / max(raio, 0.01) + (m.b * 1.7 + g.b * 0.7 + fi.b * 1.3) * (0.36 + 1.0 * h);
    if (z <= 0.0) { ds = clamp(-z * raio * 0.35, 1.0, 2.6); continue; }
    ds = 0.9;
    float casca = smoothstep(0.0, 0.13, z) * (1.0 - mix(0.30, 0.86, smoothstep(0.08, 0.42, h)) * smoothstep(0.13, 0.50, z)) * (0.22 + 1.9 * smoothstep(-0.12, 0.26, fi.r + 0.6 * m.r));
    casca *= 1.0 - smoothstep(0.55, 0.98, h / viva + 0.35 * m.r);
    // quente embaixo e por dentro; a ponta esfria e avermelha
    float q2 = clamp(1.12 - 0.95 * h + 0.45 * z + 0.5 * m.g, 0.0, 1.0);
    vec3 c = mix(vec3(0.36, 0.018, 0.001), vec3(1.0, 0.135, 0.006), smoothstep(0.05, 0.45, q2));
    c = mix(c, vec3(1.0, 0.330, 0.030), smoothstep(0.50, 1.0, q2));
    float ab = 1.0 - exp(-casca * ds * 0.085);
    c = mix(c, vec3(1.0, 0.50, 0.13), smoothstep(0.30, 0.02, h) * smoothstep(0.10, 0.55, z)); // miolo quase branco entre as toras
    cor += tr * ab * c * (0.22 + 1.9 * q2 * q2 * q2) * (1.0 + 1.6 * smoothstep(0.34, 0.03, h) * smoothstep(0.05, 0.5, z)); tr *= 1.0 - ab;
  }
  // profundidade do eixo: tora na frente recorta a chama, tora atrás fica encoberta
  float te = clamp(-dot(vCam.xz, rd.xz) / max(dot(rd.xz, rd.xz), 1e-4), t0, t1);
  vec4 c = projectionMatrix * modelViewMatrix * vec4(vCam + rd * te, 1.0);
  gl_FragDepth = clamp(c.z / c.w * 0.5 + 0.5, 0.0, 1.0);
  // só brasa: resta uma língua fraca, que vai e volta
  float acesa = mix(0.30 * smoothstep(-0.25, 0.7, sin(uT * 1.7) + sin(uT * 0.73)), 1.0, smoothstep(0.16, 0.45, uVivo));
  gl_FragColor = vec4(cor * mix(1.25, 0.62, uNoite), (1.0 - tr) * mix(0.28, 0.6, uNoite)) * acesa;
}`;
const SOMA = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }; // cor já multiplicada; alfa 0 = só soma luz

const PUFFS = 110, FAG = 34;
const quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); g.setIndex([0, 1, 2, 2, 1, 3]); return g; };

// um exemplar de cada tipo de peça opaca, cada um precedido de uma peça do tipo oposto
function pares(malhas) {
  const opacas = malhas.filter((o) => !o.customDepthMaterial && !Array.isArray(o.material) && !(o.material.alphaTest > 0)), out = [], vistos = new Set();
  for (const o of opacas) {
    const m = o.material, k = [!!o.isInstancedMesh, !!o.isSkinnedMesh, !!o.geometry.morphAttributes.position, !!m.map, m.side, m.shadowSide].join();
    const oposta = opacas.find((q) => (!!q.isInstancedMesh !== !!o.isInstancedMesh || !!q.isSkinnedMesh !== !!o.isSkinnedMesh) && !q.children.length); // com ossos ou sem também conta: junto do fogo não há peça instanciada, e a carne na mão compilava a sombra dela no meio do jogo
    if (vistos.has(k) || !oposta) continue;
    vistos.add(k); out.push(oposta, o);
  }
  return out;
}

export class Campfire {
  constructor(scene, world, x, y) {
    this.world = world; this.x = x; this.y = y;
    const z = (this.z = world.groundZ(x, y));
    this.group = new THREE.Group();
    this.group.position.set(x, z, y);
    this.fogo = { uNoite: climaUniforms.uNoite, uTime: windUniforms.uTime, uGrao: { value: fazGrao() }, uVivo: { value: 1 }, uT: { value: 0 }, uDeita: { value: new THREE.Vector2() } };

    const V = (a, r, h) => new THREE.Vector3(Math.cos(a) * r, h, Math.sin(a) * r), partes = [];
    for (let k = 0; k < 11; k++) partes.push(pedra(k, 11));
    // lenha armada em cone frouxo, com duas toras deitadas por baixo
    for (const [k, [a, r, aa, rr, h, g]] of [[0.35, 19, 3.3, 3, 25, 2.9], [1.75, 20, 4.9, 4, 23, 2.4], [2.9, 18, 5.9, 2, 27, 3.1], [4.15, 21, 1.1, 5, 22, 2.5], [5.35, 19, 2.3, 3, 24, 2.7]].entries()) partes.push(tora(k + 1, V(a, r, 2.5), V(aa, rr, h), g));
    partes.push(tora(8, V(0.9, 17, 3.2), V(3.9, 13, 4.4), 3.3), tora(9, V(2.4, 16, 3.4), V(5.7, 14, 3.9), 2.9));
    const base = (this.base = new THREE.Mesh(mergeGeometries(partes.map((g) => (g.index ? g : mergeVertices(g)))), materialBase(this.fogo)));
    base.castShadow = base.receiveShadow = true;
    base.material.shadowSide = THREE.FrontSide; // a pedra está meio enterrada: pela face de trás só sobrava o contorno da sombra
    const cinza = (this.cinza = new THREE.Mesh(chao((dx, dz) => world.groundZ(x + dx, y + dz) - z), materialBase(this.fogo, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })));
    cinza.receiveShadow = true; cinza.renderOrder = -1;
    this.group.add(base, cinza);

    // chama
    this.chama = new THREE.Mesh(new THREE.BoxGeometry(CX * 2, CY, CX * 2).translate(0, CY / 2, 0), new THREE.ShaderMaterial({ ...SOMA, uniforms: this.fogo, vertexShader: CHAMA_VERT, fragmentShader: CHAMA_FRAG.replace('uniform mat4 modelViewMatrix, projectionMatrix;', 'uniform mat4 uMV, uPJ;').replaceAll('projectionMatrix * modelViewMatrix', 'uPJ * uMV'), side: THREE.BackSide }));
    Object.assign(this.fogo, { uMV: { value: new THREE.Matrix4() }, uPJ: { value: new THREE.Matrix4() } });
    this.chama.onBeforeRender = (_, __, cam) => { this.fogo.uMV.value.copy(this.chama.modelViewMatrix); this.fogo.uPJ.value.copy(cam.projectionMatrix); this.chama.material.uniformsNeedUpdate = true; };
    this.chama.position.y = 3; this.chama.renderOrder = 3;
    this.group.add(this.chama);

    // clarão no ar úmido em volta: oito fatias em profundidade. Uma só cortava o chão em linha; sem teste
    // de profundidade ela acendia por cima da folha que esconde o fogo
    this.halo = new THREE.Mesh(quad(), new THREE.ShaderMaterial({
      ...SOMA, uniforms: { ...this.fogo, uForca: { value: 0 } },
      vertexShader: 'varying vec2 vQ; varying float vF; void main() { vQ = position.xy; vec4 mv = modelViewMatrix * vec4(0.0, 34.0, 0.0, 1.0); float f = (float(gl_InstanceID) - 3.5) / 3.5; vF = 0.1875 * (1.0 - 0.75 * f * f) ; mv.z += f * 110.0; mv.xy += position.xy * 230.0; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying vec2 vQ; varying float vF; uniform float uForca; void main() { float r = length(vQ * vec2(1.0, 0.9)); float g = max(0.0, 1.0 - r); g *= g; gl_FragColor = vec4(vec3(1.0, 0.27, 0.045) * uForca * vF * (0.16 * g + 0.75 * g * g * g * g), 0.0); }',
    }));
    this.halo.geometry.instanceCount = 8; this.halo.frustumCulled = false; this.halo.renderOrder = 1;
    this.group.add(this.halo);

    // fagulhas: riscos que esfriam subindo; a conta toda na placa
    const fg = quad(), semente = new Float32Array(FAG * 4);
    for (let i = 0; i < semente.length; i++) semente[i] = Math.random();
    fg.setAttribute('aS', new THREE.InstancedBufferAttribute(semente, 4)); fg.instanceCount = FAG;
    this.fagulhas = new THREE.Mesh(fg, new THREE.ShaderMaterial({
      ...SOMA, side: THREE.DoubleSide, uniforms: { ...windUniforms, uNoite: climaUniforms.uNoite, uGrao: this.fogo.uGrao, uVivo: this.fogo.uVivo, uPx: { value: 0.001 } },
      vertexShader: /* glsl */ `
precision highp sampler3D;
attribute vec4 aS; uniform sampler3D uGrao; uniform float uTime, uVivo, uPx, uWindStr; uniform vec2 uWindDir; varying float vB, vK; varying vec2 vQ;
vec3 onde(float k, float c) {
  float a = fract(aS.z + c * 0.618) * 6.2831853, alt = 60.0 + 150.0 * fract(aS.w + c * 0.37);
  vec3 p = vec3(cos(a) * 8.0, 20.0 + alt * (1.0 - (1.0 - k) * (1.0 - k) * (1.0 + 0.2 * k)), sin(a) * 8.0);
  vec3 g = texture(uGrao, vec3(aS.x * 7.0 + k * 0.22, aS.y * 5.0 + c * 0.31, k * 0.34 + aS.z)).rgb - 0.5;
  p.xz += g.xy * 110.0 * k; p.xz += uWindDir * uWindStr * k * k * 70.0;
  return p;
}
void main() {
  float vida = uTime * (0.30 + 0.32 * aS.y) + aS.x * 7.0, k = fract(vida), c = floor(vida), passa = step(fract(aS.w * 3.1 + c * 0.41), 0.62 * uVivo);
  vec4 A = modelViewMatrix * vec4(onde(k, c), 1.0), B = modelViewMatrix * vec4(onde(max(0.0, k - 0.006), c), 1.0);
  vec2 d = A.xy - B.xy; float l = length(d); d = l > 1e-3 ? d / l : vec2(0.0, 1.0);
  float gr = 0.10 + 0.14 * aS.w, w = max(gr, -A.z * uPx * 0.6);
  vec4 mv = mix(B, A, position.y * 0.5 + 0.5); mv.xy += vec2(-d.y, d.x) * position.x * w + d * position.y * w;
  vK = k; vQ = position.xy; vB = passa * smoothstep(0.0, 0.05, k) * (1.0 - k) * (gr / w) * (0.65 + 0.35 * sin(uTime * 23.0 + aS.x * 40.0));
  gl_Position = projectionMatrix * mv;
}`,
      fragmentShader: 'varying float vB, vK; varying vec2 vQ; uniform float uNoite; void main() { float m = max(0.0, 1.0 - vQ.x * vQ.x) * max(0.0, 1.0 - vQ.y * vQ.y * 0.8); gl_FragColor = vec4(mix(vec3(1.0, 0.42, 0.08), vec3(0.9, 0.09, 0.008), vK) * vB * m * mix(2.6, 0.9, uNoite), 0.0); }',
    }));
    this.fagulhas.frustumCulled = false; this.fagulhas.renderOrder = 4;
    this.group.add(this.fagulhas);

    this.light = new THREE.PointLight('#ffa861', 100, 1000, 1.65);
    this.group.add(this.light);
    scene.add(this.group);
    // sombra do fogo: só de quem está em volta dele. A mata inteira custaria seis desenhos por quadro
    const so = this.light.shadow;
    this.light.castShadow = true; so.mapSize.set(512, 512); so.radius = 2.5; so.bias = -0.004; so.normalBias = 0.6; so.camera.near = 4; so.autoUpdate = false; so.intensity = 0.88;
    this.sombra = { visible: true, layers: scene.layers, children: [base] };

    // fumaça: novelos macios desenhados de trás para a frente
    this.puffs = [];
    const fu = quad();
    this.aPos = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.aVar = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * 4), 4).setUsage(THREE.DynamicDrawUsage);
    fu.setAttribute('aP', this.aPos); fu.setAttribute('aV', this.aVar); fu.instanceCount = 0;
    this.smoke = new THREE.Mesh(fu, new THREE.ShaderMaterial({
      ...SOMA, uniforms: { ...LUZ, uGrao: this.fogo.uGrao, uFogo: { value: new THREE.Vector4() }, uNoite: climaUniforms.uNoite },
      vertexShader: 'attribute vec4 aP, aV; varying vec2 vQ; varying vec4 vV; varying vec3 vW; void main() { vQ = position.xy; vV = aV; vec4 mv = viewMatrix * vec4(aP.xyz, 1.0); mv.xy += position.xy * aP.w;  vW = aP.xyz + (vec4(position.xy * aP.w, 0.0, 0.0) * viewMatrix).xyz; gl_Position = projectionMatrix * mv; }',
      fragmentShader: /* glsl */ `
precision highp sampler3D;
uniform sampler3D uGrao; uniform vec4 uFogo; uniform float uNoite; varying vec2 vQ; varying vec4 vV; varying vec3 vW; ${LUZ_GLSL}
// aV: idade 0..1, alfa, sorte, giro
float denso(vec2 q, float r2) {
  float c = cos(vV.w), s = sin(vV.w); q = vec2(q.x * c - q.y * s, q.x * s + q.y * c);
  vec3 a = texture(uGrao, vec3(q * 0.16 + vV.z, vV.z * 3.0 + vV.x * 0.42)).rgb - 0.5;
  float n = texture(uGrao, vec3(q * 0.33 + a.xy * 0.20 + vV.z * 1.7, vV.x * 0.55 + vV.z)).a;
  return smoothstep(0.0, 0.95, (1.0 - r2) * 1.05 + (n - 0.5) * 3.6 - 0.28 - 0.35 * vV.x);
}
void main() {
  float r2 = dot(vQ, vQ); if (r2 > 1.0) discard;
  float d = denso(vQ, r2) * smoothstep(1.0, 0.55, r2); if (d < 0.004) discard;
  vec3 S = (viewMatrix * vec4(uSunDir, 0.0)).xyz;
  vec2 L = S.xy * 0.34; vec2 q = vQ + L;
  float sombra = exp(-1.25 * denso(q, dot(q, q))) ; // o próprio novelo tapa a luz
  float mu = max(0.0, -S.z), frente = 0.55 + 0.9 * mu * mu * mu; // contra a luz a fumaça acende
  vec3 luz = (mix(uGroundCol, uSkyCol, 0.5 + 0.35 * vQ.y + 0.15 * (1.0 - d)) * 0.85 + uSunCol * sombra * frente * 0.75) * 0.318309886;
  float alt = max(0.0, vW.y - uFogo.y), brasa = uFogo.w * exp(-alt / 34.0) * (0.55 + 0.45 * exp(-0.8 * denso(vQ - vec2(0.0, 0.35), dot(vQ - vec2(0.0, 0.35), vQ - vec2(0.0, 0.35)))));
  float a = d * vV.y;
  gl_FragColor = vec4((vec3(0.50, 0.50, 0.49) * luz + vec3(1.0, 0.27, 0.05) * brasa) * a, a);
}`,
    }));
    this.smoke.frustumCulled = false; this.smoke.renderOrder = 2;
    scene.add(this.smoke);
    for (const o of [this.chama, this.halo, this.fagulhas, this.smoke]) o.layers.set(CAMADA);
    this.light.layers.enable(CAMADA);
    this.acc = 0; this.n = 0;
    for (let i = 0; i < 100; i++) this.fumo(0.1, i * 0.1); // já começa com a coluna formada
  }

  /** Outra fogueira acesa, sem luz própria: pedras, cinza e chama. Usa os mesmos shaders. */
  copia(x, y, z) {
    const g = new THREE.Group(), base = new THREE.Mesh(this.base.geometry, this.base.material), cinza = new THREE.Mesh(chao((dx, dz) => this.world.groundZ(x + dx, y + dz) - z), this.cinza.material), chama = new THREE.Mesh(this.chama.geometry, this.chama.material);
    base.castShadow = base.receiveShadow = cinza.receiveShadow = true; cinza.renderOrder = -1;
    chama.position.copy(this.chama.position); chama.scale.copy(this.chama.scale); chama.renderOrder = 3; chama.layers.set(CAMADA);
    chama.onBeforeRender = (_, __, cam) => { this.fogo.uMV.value.copy(chama.modelViewMatrix); this.fogo.uPJ.value.copy(cam.projectionMatrix); chama.material.uniformsNeedUpdate = true; };
    g.add(base, cinza, chama); g.position.set(x, z, y); g.userData.cinza = cinza.geometry;
    return g;
  }

  /** A luz, a fumaça e as fagulhas são uma só no jogo: vão para a fogueira mais perto de quem joga. */
  muda(x, y, z, cinza) {
    this.x = x; this.y = y; this.z = z; this.group.position.set(x, z, y);
    if (cinza) this.cinza.geometry = cinza;
    this.puffs.length = 0; for (let i = 0; i < 100; i++) this.fumo(0.1, i * 0.1);
  }

  /** Desenha a sombra do fogo junto com a do sol, só com a lenha, as pedras e os corpos passados aqui. */
  ligaSombra(renderer, corpos) {
    const mapa = renderer.shadowMap, todas = mapa.render.bind(mapa), so = this.light.shadow;
    this.sombra.children.push(...corpos);
    so.needsUpdate = true;
    mapa.render = (luzes, cena, camera) => {
      const outras = luzes.filter((l) => l !== this.light);
      if (this.ensaio && !this.ensaiada && luzes.includes(this.light)) { this.ensaiada = true; this.ensaia(mapa, todas, outras, cena, camera); }
      todas(outras, cena, camera);
      if (!this.pede || !luzes.includes(this.light)) return; // só no desenho da cena: dentro de outro passe (onda, céu) o three compilava uma segunda versão destes shaders
      this.pede = false;
      const antes = mapa.needsUpdate;
      mapa.needsUpdate = so.needsUpdate = true;
      todas([this.light], this.sombra, camera);
      mapa.needsUpdate = antes;
    };
  }

  // Abertura: desenha uma vez a sombra de tudo o que existe na cena, à vista ou não. O three só compila o shader de
  // sombra ao usá-lo, e a primeira raiz ou pedra de gruta a entrar na sombra parava o jogo.
  // As peças opacas dividem um só material de sombra, e o three só confere a versão dele quando a peça anterior era de
  // outro tipo (instanciada ou não): se a pedra sem foto vinha depois de outra instanciada, a versão dela não nascia aqui,
  // nascia na caverna. Por isso cada tipo é desenhado uma vez logo depois de uma peça do tipo oposto.
  ensaia(mapa, todas, outras, cena, camera) {
    const roda = (luzes, raizes) => {
      const L = [];
      for (const r of raizes) r.traverse((o) => { if (o.isMesh && o.castShadow) L.push([o, o.visible, o.frustumCulled]); });
      for (const [o] of L) { o.visible = true; o.frustumCulled = false; }
      for (const l of luzes) l.shadow.needsUpdate = true;
      mapa.needsUpdate = true;
      todas(luzes, { visible: true, layers: cena.layers, children: [...pares(L.map(([o]) => o)), ...L.map(([o]) => o)] }, camera);
      for (const [o, v, f] of L) { o.visible = v; o.frustumCulled = f; }
    };
    roda(outras, [cena]); roda([this.light], this.sombra.children);
    mapa.needsUpdate = true;
  }

  // sobe rápido enquanto está quente, desacelera, engorda e é levada pelo vento
  fumo(dt, t) {
    for (this.acc += dt; this.acc > 0.08; this.acc -= 0.08) if (this.puffs.length < PUFFS) {
      const a = Math.random() * 6.283, r = Math.random() * 6;
      this.puffs.push({ x: this.x + Math.cos(a) * r, y: this.y + Math.sin(a) * r, z: this.z + 10 + 16 * (this.vivo ?? 1) + Math.random() * 8, age: 0, life: (6.2 + Math.random() * 2.6) * (0.45 + 0.55 * Math.min(1, (this.forca ?? 1) * 1.6)), m: Math.min(1, 0.3 + (this.forca ?? 1)), s: Math.random() * 10, g: (Math.random() - 0.5) * 0.5, f: 0.75 + Math.random() * 0.5 });
    }
    for (let k = this.puffs.length - 1; k >= 0; k--) {
      const p = this.puffs[k];
      p.age += dt;
      if (p.age > p.life) { this.puffs.splice(k, 1); continue; }
      const [wx, wy] = windAt(p.x, p.y, t), push = sm(p.age, 0.3, 3.4), h = (p.z - this.z) * 0.013;
      // redemoinho comum à coluna: vizinhos vão juntos e ela ondula inteira
      p.x += (wx * 78 * push + (noise.noise(h - t * 0.33, 1.7) * 42 + noise.noise(p.s, p.age * 0.7) * 13) * Math.min(1, p.age)) * dt;
      p.y += (wy * 78 * push + (noise.noise(h - t * 0.33, 8.3) * 42 + noise.noise(p.s + 5, p.age * 0.7) * 13) * Math.min(1, p.age)) * dt;
      p.z += (88 * Math.exp(-p.age * 0.42) + 16) * dt;
    }
  }

  update(dt, t, camera, sh) {
    // chuva forte abafa o fogo sem apagar; o vento deita a chama
    const vivo = (this.vivo = (1 - 0.55 * CLIMA.chuva) * (this.forca ?? 1)) /* forca: quanta lenha resta (noite.js) */, u = this.fogo, passo = Math.min(dt, 0.1);
    u.uVivo.value = vivo; u.uT.value = (u.uT.value + passo * (0.85 + 0.15 * vivo)) % 400; // 400 = múltiplo de todas as voltas do desenho
    const [wx, wy] = windAt(this.x, this.y, t);
    u.uDeita.value.set(wx, wy);
    const px = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / sh;
    this.fagulhas.material.uniforms.uPx.value = px;
    // a luz respira no ritmo dos bojos e treme por cima; o centro dela passeia com a chama
    const treme = 1 + 0.10 * Math.sin(6.2832 * 1.75 * u.uT.value) * (0.6 + 0.4 * noise.noise(t * 0.9, 3.3)) + 0.16 * noise.noise(t * 5.5, 4.2) + 0.07 * noise.noise(t * 13, 9.1);
    const breu = Math.max(CLIMA.noite, 0.55 * CLIMA.chuva); // na tempestade o dia escurece e o fogo volta a aparecer no chão
    this.light.intensity = (170 + 4600 * breu) * treme * vivo;
    this.light.position.set(noise.noise(t * 2.3, 1.1) * 5 + wx * 5, 44 + noise.noise(t * 2.9, 6.1) * 6, noise.noise(t * 2.3, 11.1) * 5 + wy * 5);
    this.pede = this.ensaio || (this.vez = !this.vez) && Math.hypot(camera.position.x - this.x, camera.position.z - this.y) < 2200;
    this.halo.material.uniforms.uForca.value = 0.030 * CLIMA.noite * (1 + 0.5 * CLIMA.nevoa) * treme * vivo;
    this.halo.visible = CLIMA.noite > 0.02;
    this.smoke.material.uniforms.uFogo.value.set(this.x, this.z + 40, this.y, (0.02 + 0.30 * CLIMA.noite) * treme * vivo);
    this.fumo(passo, t);
    // de trás para a frente, para um novelo tapar o outro direito
    const c = camera.position, L = this.puffs;
    for (const p of L) p.d = (p.x - c.x) ** 2 + (p.z - c.y) ** 2 + (p.y - c.z) ** 2;
    L.sort((a, b) => b.d - a.d);
    const P = this.aPos.array, W = this.aVar.array;
    L.forEach((p, i) => {
      const k = p.age / p.life, tam = (9 + 78 * Math.pow(k, 0.8) * p.f) * (0.35 + 0.65 * p.m); // brasa: um fio de fumaça
      P.set([p.x, p.z, p.y, tam], i * 4);
      W.set([k, sm(p.age, 0, 0.7) * Math.pow(1 - k, 1.5) * 0.19 * p.m * sm(Math.sqrt(p.d), tam * 0.6, tam * 1.8), p.s * 0.731, p.s * 3 + p.age * p.g], i * 4);
    });
    this.smoke.geometry.instanceCount = L.length; this.smoke.visible = L.length > 0;
    this.aPos.needsUpdate = this.aVar.needsUpdate = true;
  }
}
