import * as THREE from 'three';
import { windUniforms, WIND_GLSL } from './wind.js';

import { LUZ, LUZ_GLSL } from './luz.js';
import { REFLEXO_GLSL, uniformesReflexo } from './reflexo.js';

// Água realista dos dois tipos amazônicos: branca (barrenta, tipo Solimões) e clara/azulada
// (tipo Tapajós). Um mapa em volta do jogador guarda por ponto: R = profundidade, G/B = correnteza,
// A = tipo de água. O shader rola ondulações pela correnteza (flowmap de duas fases), reflete o
// céu de verdade (com a linha escura da mata na borda) e deixa ver o fundo só no raso.
// O mapa é refeito aos poucos (fatias por quadro) quando o jogador se afasta.

const N = 240; // texels de lado
const SIZE = 9600; // unidades do mundo cobertas

const VERT = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
varying vec3 vP;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vP = wp.xyz;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const FRAG = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
${WIND_GLSL}
${LUZ_GLSL}
${REFLEXO_GLSL}
uniform sampler2D uMap, uOndas;
uniform vec3 uOrigin; // x, z do canto e tamanho
uniform vec3 uClaraRaso, uClaraFundo, uBarroRaso, uBarroFundo;
uniform float uFiel; // 1 = bacias barrentas e azuis alternadas, 0 = tudo azul
varying vec3 vP;
vec2 onda(vec2 p) { return texture2D(uOndas, p).xy * 2.0 - 1.0; }
void main() {
  vec2 xz = vP.xz, uv = (xz - uOrigin.xy) / uOrigin.z;
  vec4 m = texture2D(uMap, clamp(uv, 0.002, 0.998));
  bool fora = uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0;
  float depth = fora ? 1.0 : m.r;
  if (depth < 0.004) discard;
  vec2 flow = fora ? vec2(0.0) : (m.gb * 2.0 - 1.0);
  float clara = mix(1.0, m.a, uFiel);
  float dist = length(cameraPosition - vP);
  // duas fases defasadas misturadas em triângulo: a ondulação corre rio abaixo sem "pulo"
  float ph0 = fract(uTime * 0.11), ph1 = fract(uTime * 0.11 + 0.5), mk = abs(ph0 * 2.0 - 1.0);
  vec2 dv = uWindDir * uWindStr * uTime;
  vec2 a = xz - flow * 330.0 * ph0, b = xz - flow * 330.0 * ph1 + 71.0;
  vec2 n = mix(onda(a / 250.0) + onda(a / 97.0 - dv * 0.02), onda(b / 250.0) + onda(b / 97.0 - dv * 0.02), mk);
  n += onda(xz / 640.0 + dv * 0.012) * 0.9 + onda(xz / 41.0 - dv * 0.05) * 0.35 * smoothstep(1500.0, 200.0, dist);
  vec2 pingo = (aneis(xz, 46.0, uTime * 1.4) + aneis(xz.yx + 9.0, 29.0, uTime * 1.8)) * uChuva * smoothstep(1300.0, 250.0, dist);
  float forca = mix(0.10, 0.055, clara) * (0.55 + 0.6 * length(flow)) / (1.0 + dist / 2600.0);
  vec3 nn = normalize(vec3(n.x * forca + pingo.x * 0.10, 1.0, n.y * forca + pingo.y * 0.10));
  vec3 V = normalize(cameraPosition - vP);
  float fres = 0.02 + 0.98 * pow(1.0 - max(0.0, dot(nn, V)), 4.0);
  // cor do corpo d'água: some a luz no fundo; o barro espalha a luz de volta
  float k = 1.0 - exp(-depth * mix(5.0, 2.4, clara));
  vec3 corpo = mix(mix(uBarroRaso, uBarroFundo, k), mix(uClaraRaso, uClaraFundo, k), clara);
  corpo *= luzDifusa(vec3(0.0, 1.0, 0.0));
  // reflexo: céu real; perto do horizonte entra a parede de mata das margens
  vec3 R = reflect(-V, nn);
  R.y = abs(R.y);
  vec3 ceu = pow(corDoCeu(R), vec3(2.2)) * 0.82;
  vec3 mata = vec3(0.035, 0.055, 0.03) * luzDifusa(vec3(0.0, 1.0, 0.0)) * 1.4;
  float borda = 1.0 - smoothstep(0.20, 0.42, R.y + n.x * 0.05);
  ceu = mix(ceu, mata, borda * 0.88 * smoothstep(6500.0, 1500.0, dist));
  vec4 cena = reflexoCena(vP, normalize(R + vec3(0.0, 0.02, 0.0)), 0.3);
  ceu = mix(ceu, cena.rgb, cena.a * 0.9);
  vec3 col = mix(corpo, ceu, clamp(fres, 0.0, 0.92));
  // sol: brilho quebrado pelas ondas
  float esp = pow(max(0.0, dot(normalize(V + uSunDir), normalize(vec3(n.x * forca * 2.2, 1.0, n.y * forca * 2.2)))), 420.0);
  col += uSunCol * esp * 0.55 * (1.0 - uChuva);
  // beira: água rasa transparente e um fio de espuma fina
  float raso = smoothstep(0.0, 0.10, depth);
  float fio = (1.0 - smoothstep(0.0, 0.07, abs(depth - 0.035 - 0.02 * n.x))) * 0.22 * (0.5 + 0.5 * length(flow));
  col = mix(col, vec3(0.75, 0.72, 0.62) * luzDifusa(vec3(0.0, 1.0, 0.0)), fio);
  float alpha = max(mix(0.30, mix(0.965, 0.90, clara), smoothstep(0.0, mix(0.22, 0.6, clara), depth)) * raso, fres * raso);
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

// mapa de ondas que repete sem emenda (soma de senos com número inteiro de voltas)
function ondas() {
  const S = 256, d = new Uint8Array(S * S * 4), W = [];
  let s = 7;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 26; i++) { const k = 2 + Math.floor(r() * 13), a = r() * Math.PI * 2, kx = Math.round(Math.cos(a) * k), ky = Math.round(Math.sin(a) * k); if (kx || ky) W.push([kx, ky, r() * 6.283, 1 / Math.hypot(kx, ky) ** 0.85]); }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let gx = 0, gy = 0;
    for (const [kx, ky, p, a] of W) { const c = Math.cos(((kx * x + ky * y) / S) * 6.28318 + p + 0.9 * Math.sin(((ky * x - kx * y) / S) * 6.28318)) * a; gx += c * kx * 0.18; gy += c * ky * 0.18; }
    const o = (y * S + x) * 4;
    d[o] = Math.max(0, Math.min(255, 127.5 + gx * 60)); d[o + 1] = Math.max(0, Math.min(255, 127.5 + gy * 60)); d[o + 3] = 255;
  }
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

export class Water {
  constructor(scene, world) {
    this.world = world;
    this.data = new Uint8Array(N * N * 4);
    this.stage = new Uint8Array(N * N * 4);
    this.tex = new THREE.DataTexture(this.data, N, N, THREE.RGBAFormat);
    this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter;
    this.tex.needsUpdate = true;
    this.uniforms = {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      ...windUniforms,
      uMap: { value: this.tex },
      uOrigin: { value: new THREE.Vector3(-1e6, -1e6, SIZE) },
      ...LUZ,
      ...uniformesReflexo,
      uOndas: { value: ondas() },
      uClaraRaso: { value: new THREE.Color('#4f8a86') },
      uClaraFundo: { value: new THREE.Color('#123f55') },
      uBarroRaso: { value: new THREE.Color('#84683f') },
      uBarroFundo: { value: new THREE.Color('#634e30') },
      uFiel: { value: 1 },
    };
    const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, fog: true, transparent: true, depthWrite: false });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(17000, 17000, 1, 1).rotateX(-Math.PI / 2), mat);
    this.mesh.renderOrder = 1;
    scene.add(this.mesh);
    this.job = null;
    this.center = null;
  }

  reset() {
    this.center = null;
    this.job = null;
  }

  // um texel: profundidade + direção do rio
  sample(x, y, o) {
    const f = this.world.field, h = f.H(x, y), d = this.stage;
    d[o] = Math.max(0, Math.min(255, ((3 - h) / 48) * 255));
    let fx = 0, fy = 0;
    if (h < 3) [fx, fy] = f.flow(x, y);
    d[o + 1] = (fx * 0.5 + 0.5) * 255;
    d[o + 2] = (fy * 0.5 + 0.5) * 255;
    // igarapé de terra firme corre claro; só perto da foz pega a cor do rio
    const a = f.amz.at(x, y), claro = a.d1 < 60 ? Math.max(0, Math.min(1, (a.e0 - 60) / 260)) : 0;
    d[o + 3] = Math.max(f.waterType(x, y), claro) * 255;
  }

  update(px, py, budgetMs = 2) {
    this.mesh.position.set(Math.round(px / 500) * 500, 0, Math.round(py / 500) * 500);
    // novo mapa quando o jogador se afasta de 1/4 do lado
    if (!this.job && (!this.center || Math.hypot(px - this.center[0], py - this.center[1]) > SIZE / 4)) {
      const cx = Math.round(px / 256) * 256, cy = Math.round(py / 256) * 256;
      this.job = { cx, cy, x0: cx - SIZE / 2, y0: cy - SIZE / 2, row: 0, first: !this.center };
    }
    if (!this.job) return;
    const j = this.job, step = SIZE / N, t0 = performance.now();
    // o primeiro mapa sai inteiro (sem rio "sem água"); os seguintes vêm em fatias
    while (j.row < N && (j.first || performance.now() - t0 < budgetMs)) {
      for (let i = 0; i < N; i++) this.sample(j.x0 + (i + 0.5) * step, j.y0 + (j.row + 0.5) * step, (j.row * N + i) * 4);
      j.row++;
    }
    if (j.row >= N) {
      this.data.set(this.stage);
      this.tex.needsUpdate = true;
      this.uniforms.uOrigin.value.set(j.x0, j.y0, SIZE);
      this.center = [j.cx, j.cy];
      this.job = null;
    }
  }
}
