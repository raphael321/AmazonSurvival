import * as THREE from 'three';
import { TEX } from './texturas.js';
import { LUZ, LUZ_GLSL } from './luz.js';
import { windUniforms } from './wind.js';
import { climaUniforms } from './clima.js';
import { BEIRA_GLSL } from './beira.js';
import { makePerlin } from '../../game/src/engine/perlin.js';

// Cachoeira: procura no relevo um barranco alto colado na água e ergue ali um paredão de arenito
// em degraus (como as quedas de Presidente Figueiredo), de onde a água despenca num poço. O que
// se move (cortina, névoa, gotas) é todo calculado na placa de vídeo. O turbilhão e a espuma no
// pé são desenhados pela própria água (water.queda). O jogador começa de frente para ela.

const L = 250; // meia-largura do paredão
const VAO = 88; // meia-largura da cortina
const G = 620; // gravidade da queda (unidades/s²)
const ruido = makePerlin(5151);
const passo = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

const RUIDO_GLSL = /* glsl */ `
float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }`;

// aLado = posição na largura (-1 a 1) · aTempo = há quantos segundos esta água saiu da beirada
// (negativo no riacho de cima). Rolar o desenho no TEMPO, e não na altura, faz os fios esticarem
// e acelerarem como numa queda de verdade.
const CORTINA_VERT = /* glsl */ `
attribute float aLado, aTempo;
varying float vLado, vTempo, vY;
uniform float uTime, uCamada;
uniform vec2 uFrente;
#include <common>
#include <fog_pars_vertex>
${RUIDO_GLSL}
void main() {
  vLado = aLado; vTempo = aTempo;
  vec3 p = position;
  float cai = max(0.0, aTempo);
  // cada feixe sai com um impulso um pouco diferente, que muda devagar
  float imp = n(vec2(aLado * 5.0 + uCamada * 9.0, (aTempo - uTime) * 1.3)) - 0.45;
  p.xz += uFrente * (imp * 46.0 * cai + uCamada * 7.0 * step(0.001, cai));
  vY = p.y;
  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const CORTINA_FRAG = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
${LUZ_GLSL}
${RUIDO_GLSL}
uniform float uTime, uCamada, uFim;
varying float vLado, vTempo, vY;
void main() {
  float cai = max(0.0, vTempo), t = vTempo - uTime, s = vLado * 88.0 + uCamada * 31.0;
  s += (n(vec2(s * 0.05, t * 1.1)) - 0.5) * (3.0 + 12.0 * cai);
  float fio = n(vec2(s * 0.42, t * 2.6)) * 0.40 + n(vec2(s * 1.05, t * 5.5)) * 0.34 + n(vec2(s * 2.4, t * 11.0)) * 0.26;
  float feixe = n(vec2(s * 0.085 + 3.0, t * 0.55)) * 0.6 + n(vec2(s * 0.13, 7.0)) * 0.4; // línguas d'água com vãos entre elas
  float corpo = smoothstep(0.36, 0.60, feixe + 0.10 * (1.0 - abs(vLado)) - 0.06 * cai);
  float ar = clamp(cai / max(0.3, uFim), 0.0, 1.0); // quanto mais cai, mais branca e desfeita
  float branco = smoothstep(0.62 - 0.34 * ar, 0.86 - 0.22 * ar, fio * 0.75 + corpo * 0.30);
  float borda = 1.0 - smoothstep(0.80, 1.0, abs(vLado) + (n(vec2(t * 2.0, s * 0.3)) - 0.5) * 0.22 + (n(vec2(vTempo * 2.2, sign(vLado) * 4.0 + 9.0)) - 0.35) * 0.55);
  float a = corpo * borda * mix(0.50 + 0.5 * branco, smoothstep(0.24, 0.60, fio + 0.18), ar);
  a *= smoothstep(-6.0, 12.0, vY) * smoothstep(-0.62, -0.40, vTempo) * mix(0.94, 0.60, uCamada);
  vec3 cor = mix(vec3(0.150, 0.130, 0.080), vec3(0.53, 0.56, 0.55), branco);
  // luz por trás: a cortina brilha quando o sol a atravessa
  vec3 luz = luzDifusa(vec3(0.0, 1.0, 0.0)) * (0.62 + 0.38 * fio);
  gl_FragColor = vec4(cor * luz, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

// névoa: bolas macias que nascem no pé, sobem, crescem e vão com o vento
const NEVOA_VERT = /* glsl */ `
attribute vec4 aSemente;
uniform float uTime, uWindStr;
uniform vec2 uWindDir, uFrente;
varying vec2 vUv; varying float vA, vG;
#include <common>
#include <fog_pars_vertex>
void main() {
  float vida = 3.6 + aSemente.w * 3.0, k = fract(uTime / vida + aSemente.x), t = k * vida;
  vec2 lado = vec2(-uFrente.y, uFrente.x);
  vec3 c = position * 0.0 + (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  c.xz += lado * (aSemente.y * 2.0 - 1.0) * (92.0 + 20.0 * t) + uFrente * ((aSemente.z - 0.35) * 70.0 + 22.0 * t);
  c.xz += uWindDir * uWindStr * 16.0 * t * t * 0.5;
  c.y += 6.0 + 46.0 * sqrt(t) * (0.5 + aSemente.w);
  float r = 46.0 + 44.0 * t, g = aSemente.x * 40.0 + t * 0.12;
  vec4 mvPosition = viewMatrix * vec4(c, 1.0);
  mvPosition.xy += mat2(cos(g), -sin(g), sin(g), cos(g)) * position.xy * r;
  gl_Position = projectionMatrix * mvPosition;
  vUv = uv; vG = aSemente.z;
  // colada na câmera a névoa some, para não virar uma parede branca
  vA = smoothstep(0.0, 0.12, k) * pow(1.0 - k, 1.4) * smoothstep(60.0, 240.0, -mvPosition.z);
  #include <fog_vertex>
}`;
const NEVOA_FRAG = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
${LUZ_GLSL}
${RUIDO_GLSL}
varying vec2 vUv; varying float vA, vG;
void main() {
  vec2 q = vUv * 2.0 - 1.0;
  float a = smoothstep(1.0, 0.1, length(q)) * (0.35 + 0.65 * n(q * 2.2 + vG * 50.0)) * vA * 0.085;
  if (a < 0.004) discard;
  gl_FragColor = vec4(vec3(0.58, 0.62, 0.61) * luzDifusa(vec3(0.0, 1.0, 0.0)), a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

// gotas: saltam do pé em parábola, sem parar
const GOTA_VERT = /* glsl */ `
attribute vec4 aSemente;
uniform float uTime, uAlt;
uniform vec2 uFrente;
varying float vA;
#include <common>
#include <fog_pars_vertex>
void main() {
  float vida = 0.55 + aSemente.w * 0.75, k = fract(uTime / vida + aSemente.x * 7.0), t = k * vida;
  vec2 lado = vec2(-uFrente.y, uFrente.x);
  float sobe = 290.0 * vida;
  vec3 c = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  c.xz += lado * ((aSemente.y * 2.0 - 1.0) * 92.0 + (aSemente.x - 0.5) * 90.0 * t) + uFrente * ((aSemente.z - 0.5) * 34.0 + (aSemente.z - 0.2) * 130.0 * t);
  c.y += 2.0 + sobe * t - 290.0 * t * t;
  vec4 mvPosition = viewMatrix * vec4(c, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  gl_PointSize = clamp((1.0 + 3.2 * aSemente.z * aSemente.z) * uAlt / -mvPosition.z, 1.0, 14.0);
  vA = (1.0 - k) * 0.7;
  #include <fog_vertex>
}`;
const GOTA_FRAG = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
${LUZ_GLSL}
varying float vA;
void main() {
  float a = smoothstep(1.0, 0.3, length(gl_PointCoord * 2.0 - 1.0)) * vA;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vec3(0.80, 0.84, 0.84) * luzDifusa(vec3(0.0, 1.0, 0.0)), a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

// arenito em camadas: molhado e escorrendo perto da queda, com musgo onde não bate água
function materialPedra(u) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { tRocha: { value: TEX.chao_rocha }, tMusgo: { value: TEX.chao_musgo }, uTime: windUniforms.uTime, uMolhado: climaUniforms.uMolhado, uVao: u.uVao, uSkyCol: LUZ.uSkyCol });
    sh.vertexShader = 'attribute float aLado;\nvarying float vLado;\nvarying vec3 vW, vWN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.0)).xyz; vWN = normal; vLado = aLado;');
    sh.fragmentShader = `uniform sampler2D tRocha, tMusgo;
uniform float uTime, uMolhado, uVao;
uniform vec3 uSkyCol;
varying float vLado;
varying vec3 vW, vWN;
${RUIDO_GLSL}
${BEIRA_GLSL}
` + sh.fragmentShader.replace('#include <map_fragment>', `
  vec3 an = abs(normalize(vWN)); an = pow(an, vec3(4.0)); an /= an.x + an.y + an.z;
  vec3 r = texture2D(tRocha, vW.zy / 190.0).rgb * an.x + texture2D(tRocha, vW.xz / 190.0).rgb * an.y + texture2D(tRocha, vW.xy / 190.0).rgb * an.z;
  vec3 r2 = texture2D(tRocha, vW.zy / 620.0 + 0.3).rgb * an.x + texture2D(tRocha, vW.xz / 620.0).rgb * an.y + texture2D(tRocha, vW.xy / 620.0 + 0.7).rgb * an.z;
  r = mix(r, r2, 0.4);
  // camadas do arenito: faixas finas mais claras e mais ferruginosas
  float faixa = n(vec2(vW.y * 0.085, vLado * 0.006)) * 0.6 + n(vec2(vW.y * 0.31, vLado * 0.011)) * 0.4;
  r *= mix(vec3(0.40, 0.34, 0.27), vec3(0.86, 0.72, 0.55), faixa);
  vec3 mu = texture2D(tMusgo, (an.y > 0.5 ? vW.xz : vec2(vLado, vW.y)) / 120.0).rgb * vec3(0.60, 0.92, 0.36);
  float perto = smoothstep(uVao * 1.75, uVao * 0.85, abs(vLado) + (n(vec2(vLado * 0.04, vW.y * 0.03)) - 0.5) * 60.0);
  float verde = smoothstep(0.32, 0.62, n(vec2(vLado, vW.y * 1.6) * 0.022) * 0.7 + 0.45 * normalize(vWN).y) * (1.0 - perto * 0.75);
  r = mix(r, mu, verde * 0.9);
  float molh = max(max(perto, molhaBeira(vW, uTime)), uMolhado * 0.8);
  r *= mix(1.0, 0.42, molh);
  // filetes que escorrem pela pedra, por trás e ao lado da cortina
  float fil = smoothstep(0.60, 0.86, n(vec2(vLado * 0.16, vW.y * 0.012 + uTime * 1.3)) * 0.55 + n(vec2(vLado * 0.55, vW.y * 0.03 + uTime * 2.6)) * 0.45);
  r = mix(r, vec3(0.62, 0.64, 0.61), fil * perto * 0.22 * smoothstep(0.9, 0.5, normalize(vWN).y));
  diffuseColor.rgb *= r;
  float relevo = dot(r, vec3(0.33)) / mix(1.0, 0.42, molh);`).replace('#include <roughnessmap_fragment>', `
  float roughnessFactor = mix(0.92, mix(0.30, 0.55, verde), molh);`).replace('#include <normal_fragment_maps>', `
  { // relevo tirado do claro e escuro da própria pedra
    vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), r1 = cross(dy, normal), r2 = cross(normal, dx);
    float det = dot(dx, r1), amp = 7.0 * smoothstep(1500.0, 300.0, length(vViewPosition));
    amp *= mix(1.0, 0.55, molh); // a película d'água arredonda o grão
    normal = normalize(abs(det) * normal - sign(det) * (dFdx(relevo) * r1 + dFdy(relevo) * r2) * amp);
    // relevo menor que o pixel vira rugosidade: sem isso a pedra molhada cintila
    vec3 nx = dFdx(normal), ny = dFdy(normal);
    roughnessFactor = sqrt(min(1.0, roughnessFactor * roughnessFactor + min(0.45, dot(nx, nx) + dot(ny, ny))));
  }`).replace('#include <opaque_fragment>', `
  // brilho de pedra molhada contra o céu
  { float fr = 0.02 + 0.98 * pow(1.0 - max(0.12, abs(dot(normalize(normal), normalize(vViewPosition)))), 5.0) * (1.0 - roughnessFactor) * (1.0 - roughnessFactor); outgoingLight += uSkyCol * 0.10 * fr * molh * smoothstep(-0.2, 0.7, (vec4(normal, 0.0) * viewMatrix).y); }
  #include <opaque_fragment>`);
  };
  return m;
}

const sementes = (n) => { const a = new Float32Array(n * 4); for (let i = 0; i < a.length; i++) a[i] = Math.random(); return a; };

export class Waterfall {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.site = null;
  }

  // barranco alto (B) a poucos passos de água funda (A); o melhor perto de (cx, cy)
  find(cx, cy) {
    const f = this.world.field;
    let best = null;
    for (let r = 300; r < 7000 && !best; r += 400)
      for (let y = cy - r; y <= cy + r; y += 160)
        for (let x = cx - r; x <= cx + r; x += 160) {
          if (Math.max(Math.abs(x - cx), Math.abs(y - cy)) < r - 400) continue; // só o anel novo
          if (f.H(x, y) > -14) continue;
          for (let k = 0; k < 16; k++) {
            const a = (k / 16) * Math.PI * 2, dx = Math.cos(a), dy = Math.sin(a);
            for (let d = 140; d <= 420; d += 70) {
              const bx = x + dx * d, by = y + dy * d, hb = f.H(bx, by);
              if (hb < 170) continue; // queda alta (≥ 3,5 m)
              // a encosta precisa descer de forma contínua (sem vale no meio)
              let ok = true, prev = hb;
              for (let s = 1; s <= 6 && ok; s++) {
                const hh = f.H(bx - dx * d * (s / 6), by - dy * d * (s / 6));
                if (hh > prev + 6) ok = false;
                prev = hh;
              }
              // em cima precisa ter chão firme para a água "vir" de algum lugar
              if (!ok || f.H(bx + dx * 120, by + dy * 120) < hb - 30) continue;
              const score = hb / d - Math.hypot(x - cx, y - cy) * 0.0002;
              if (!best || score > best.score) best = { score, ax: x, ay: y, bx, by, dx, dy, d, hb };
              break;
            }
          }
        }
    return best;
  }

  // perfil do paredão em cada coluna: onde fica a beirada e a que altura
  coluna(s) {
    const { bx, by, dx, dy, hb } = this.site, f = this.world.field, fx = -dx, fy = -dy, sx = -fy, sy = fx;
    const H = (t) => f.H(bx + fx * t + sx * s, by + fy * t + sy * s);
    let tw = 0;
    while (tw < 620 && H(tw) > -2) tw += 8;
    return { H, tw, hb };
  }

  build(site) {
    this.site = site;
    const { bx, by, dx, dy, hb } = site, fx = -dx, fy = -dy, sx = -fy, sy = fx;
    const f = this.world.field, C = 120, TOPO = 26, FACE = 30, R = TOPO + FACE;
    const P = (s, t) => [bx + fx * t + sx * s, by + fy * t + sy * s];
    // onde a água começa em cada coluna, alisado, para o paredão acompanhar a margem sem dentes
    const cols = [];
    for (let i = 0; i <= C; i++) cols.push(this.coluna(((i / C) * 2 - 1) * L));
    const tw0 = cols[C / 2].tw, tw = cols.map((c) => Math.max(tw0 - 90, Math.min(tw0 + 90, c.tw)));
    for (let k = 0; k < 10; k++) for (let i = 1; i < C; i++) tw[i] = (tw[i - 1] + tw[i] * 2 + tw[i + 1]) / 4;
    this.tw = tw0;
    const degraus = 4 + Math.round(hb / 90);
    const beira = (s, i) => {
      const e = passo(0.48, 1, Math.abs(s) / L), canal = passo(VAO * 1.15, VAO * 0.7, Math.abs(s));
      const T = tw[i] - 34 - 30 * canal + ruido.noise(s / 46, 3.3) * 20;
      const alto = hb + 16 + ruido.noise(s / 60, 9.1) * 22 + ruido.noise(s / 21, 4.4) * 7 - canal * 20;
      return { e, canal, T, z: mix(alto, Math.max(4, cols[i].H(T)) + 6, e) };
    };
    const pos = [], lado = [], idx = [];
    for (let i = 0; i <= C; i++) {
      const s = ((i / C) * 2 - 1) * L, b = beira(s, i), c = cols[i];
      for (let j = 0; j <= R; j++) {
        let t, z;
        if (j <= TOPO) {
          // laje de cima: nasce enterrada no morro e avança até a beirada
          const k = j / TOPO;
          t = mix(-70, b.T, k);
          z = mix(c.H(-70) - 30, b.z, passo(0, 0.35, k)) + ruido.noise(s / 40 + 7, t / 40) * 6 * Math.sin(k * Math.PI);
          // os flancos descem em blocos irregulares até sumir no barranco
          const chao = c.H(t), solta = Math.abs(s) / L + ruido.noise(s / 70 + 40, t / 62) * 0.42 + ruido.noise(s / 24, t / 21 + 9) * 0.14, e = passo(0.44, 0.98, solta);
          const pleno = mix(c.H(-70) - 30, hb + 16 - b.canal * 20 + ruido.noise(s / 60, 9.1) * 22, passo(0, 0.35, k));
          let fl = mix(pleno, chao - 14, e);
          const deg = 38 + 14 * ruido.noise(s / 120, t / 120), al = (fl - chao) / deg, ba = Math.floor(al);
          fl = chao + (ba + passo(0.62, 1, al - ba)) * deg + ruido.noise(s / 17, t / 17) * 5;
          z = mix(z, mix(fl, b.z, passo(0.86, 1, k)), passo(VAO * 1.05, VAO * 1.5, Math.abs(s)));
        } else {
          // face em degraus: cada camada recua ou avança um pouco, com quinas gastas
          const k = (j - TOPO) / FACE, fundo = -46;
          z = mix(b.z, fundo, k);
          const u = k * degraus + ruido.noise(s / 90, 1.7) * 0.8, q = Math.floor(u), r = u - q;
          const bloco = ruido.noise(q * 5.3 + s / 34, q * 2.9) * 15 + ruido.noise(q * 9.1 + s / 13, 6.6) * 5;
          t = b.T + q * 5.5 + passo(0.72, 1, r) * 5.5 + bloco * passo(0, 0.12, k) + 3 * Math.sin(r * Math.PI) - b.canal * 7;
        }
        const [x, y] = P(s + ruido.noise(j * 0.7, s / 30) * 4, t);
        pos.push(x, z, y); lado.push(s);
        if (i < C && j < R) { const a = i * (R + 1) + j, d = a + R + 1; idx.push(a, a + 1, d, d, a + 1, d + 1); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aLado', new THREE.Float32BufferAttribute(lado, 1));
    g.setIndex(idx);
    g.computeVertexNormals();
    this.uniforms = { uVao: { value: VAO } };
    const mat = materialPedra(this.uniforms);
    mat.side = THREE.DoubleSide;
    this.pedra = new THREE.Mesh(g, mat);
    this.pedra.castShadow = this.pedra.receiveShadow = true;
    this.scene.add(this.pedra);

    // cortina: riacho na laje e depois queda livre
    const meio = beira(0, C / 2), z0 = meio.z + 5, fim = Math.sqrt((2 * z0) / G) * 1.04, V0 = 50;
    const frente = { value: new THREE.Vector2(fx, fy) }, fog = THREE.UniformsUtils.clone(THREE.UniformsLib.fog);
    const NC = 36, NR = 34, RI = 9;
    this.cortinas = [0, 1].map((camada) => {
      const p = [], la = [], te = [], ix = [];
      for (let i = 0; i <= NC; i++) {
        const u = (i / NC) * 2 - 1, s = u * VAO, b = beira(s, Math.round(((s / L + 1) / 2) * C));
        for (let j = 0; j <= NR; j++) {
          let t, z, tau;
          if (j <= RI) { tau = (j / RI - 1) * 0.6; t = b.T + 5 + tau * 200; z = b.z + 5 - 3 * (j / RI) ** 3; }
          else { tau = ((j - RI) / (NR - RI)) * fim; t = b.T + 5 + V0 * tau * (0.75 + 0.5 * (ruido.noise(s / 18, 2.2) + 0.5)); z = b.z + 2 - (G / 2) * tau * tau; }
          const [x, y] = P(s * (1 + 0.10 * Math.max(0, tau)), t);
          p.push(x, z, y); la.push(u); te.push(tau);
          if (i < NC && j < NR) { const a = i * (NR + 1) + j, d = a + NR + 1; ix.push(a, a + 1, d, d, a + 1, d + 1); }
        }
      }
      const q = new THREE.BufferGeometry();
      q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      q.setAttribute('aLado', new THREE.Float32BufferAttribute(la, 1));
      q.setAttribute('aTempo', new THREE.Float32BufferAttribute(te, 1));
      q.setIndex(ix);
      q.computeBoundingSphere();
      const m = new THREE.Mesh(q, new THREE.ShaderMaterial({
        vertexShader: CORTINA_VERT, fragmentShader: CORTINA_FRAG, transparent: true, side: THREE.DoubleSide, depthWrite: false, fog: true,
        uniforms: { uTime: windUniforms.uTime, uCamada: { value: camada }, uFim: { value: fim }, uFrente: frente, ...LUZ, ...fog },
      }));
      m.renderOrder = 1 + camada * 0.1;
      this.scene.add(m);
      return m;
    });
    const pe = P(0, meio.T + 5 + V0 * fim);
    this.base = pe;
    this.top = [...P(0, meio.T), z0];

    const placa = new THREE.PlaneGeometry(2, 2), ng = new THREE.InstancedBufferGeometry();
    ng.index = placa.index; ng.setAttribute('position', placa.attributes.position); ng.setAttribute('uv', placa.attributes.uv);
    ng.setAttribute('aSemente', new THREE.InstancedBufferAttribute(sementes(64), 4));
    ng.instanceCount = 64;
    const vento = { uTime: windUniforms.uTime, uWindDir: windUniforms.uWindDir, uWindStr: windUniforms.uWindStr };
    this.nevoa = new THREE.Mesh(ng, new THREE.ShaderMaterial({ vertexShader: NEVOA_VERT, fragmentShader: NEVOA_FRAG, transparent: true, depthWrite: false, fog: true, uniforms: { ...vento, uFrente: frente, ...LUZ, ...fog } }));
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(420 * 3), 3));
    gg.setAttribute('aSemente', new THREE.BufferAttribute(sementes(420), 4));
    this.uAlt = { value: 900 };
    this.gotas = new THREE.Points(gg, new THREE.ShaderMaterial({ vertexShader: GOTA_VERT, fragmentShader: GOTA_FRAG, transparent: true, depthWrite: false, fog: true, uniforms: { uTime: windUniforms.uTime, uAlt: this.uAlt, uFrente: frente, ...LUZ, ...fog } }));
    this.gotas.onBeforeRender = (r) => { this.uAlt.value = r.domElement.height; };
    for (const [o, ordem] of [[this.gotas, 2], [this.nevoa, 2.5]]) {
      o.position.set(pe[0], 0, pe[1]);
      o.frustumCulled = false;
      o.renderOrder = ordem;
      if (o === this.gotas) o.layers.set(2); // rápidas: desenhadas depois do antisserrilhado temporal
      this.scene.add(o);
    }

    // sem árvores em cima do paredão nem na frente da queda
    const zone = [];
    for (let t = -60; t <= meio.T + 220; t += 70) for (const s of [-150, 0, 150]) { const [x, y] = P(s, t); zone.push({ x, y, r: 105 }); }
    this.clearZones = zone;
    // matacões meio enterrados: quebram a beirada e cercam o poço
    const props = [{ id: 'cachoeira-paredao', kind: 'paredao', x: pe[0], y: pe[1], z: 0, parts: [], phys: { name: 'paredao', model: { geometry: g }, m: new THREE.Matrix4(), reach: L + 160 } }];
    const rock = (s, t, z, k, sp = 'matacao') => {
      const [x, y] = P(s, t);
      props.push({ id: 'cachoeira' + props.length, kind: 'planta', sp, x, y, z: z ?? Math.max(-26, f.H(x, y)) - 12 * k, s: k, rot: props.length * 2.3 + 0.4 });
    };
    const tb = meio.T + 5 + V0 * fim;
    rock(118, meio.T - 34, meio.z - 14, 0.62); rock(-122, meio.T - 40, meio.z - 16, 0.75);
    rock(6, meio.T - 14, meio.z - 14, 0.26, 'pedra_b');
    // pedras que saem da face e rasgam a cortina
    rock(-34, meio.T + 8, meio.z * 0.42, 0.36, 'pedra_b'); rock(46, meio.T + 10, meio.z * 0.22, 0.42, 'pedra_c'); rock(70, meio.T + 4, meio.z * 0.60, 0.30, 'pedra_a');
    rock(150, tb + 14, null, 0.95); rock(-158, tb + 4, null, 0.85); rock(118, tb + 58, null, 0.5, 'pedra_a');
    rock(-104, tb + 48, null, 0.55, 'pedra_c'); rock(-206, tb + 40, null, 0.7, 'pedra_b'); rock(44, tb + 34, -14, 0.34, 'pedra_c');
    // samambaias e antúrios nas fendas dos flancos, onde a névoa molha
    const V = (R + 1), alt = (s, t) => { // altura da pedra no ponto (coluna mais próxima)
      const i = Math.round(((s / L + 1) / 2) * C); let z = -1e9;
      for (let j = 0; j < TOPO; j++) { const o = (i * V + j) * 3, a = (pos[o] - bx) * fx + (pos[o + 2] - by) * fy; if (Math.abs(a - t) < 9) z = Math.max(z, pos[o + 1]); }
      return z;
    };
    for (let k = 0; k < 70; k++) {
      const a = ruido.noise(k * 3.7, 0.4) * 1.6, lado = k % 2 ? 1 : -1, s = lado * (112 + (k * 53) % 135), t = meio.T - 12 - ((k * 37) % 230), z = alt(s, t);
      const [x, y] = P(s, t);
      if (z < f.H(x, y) - 2) continue;
      props.push({ id: 'cachoeira' + props.length, kind: 'planta', sp: ['feto', 'anturio', 'feto2', 'ubim', 'taja', 'calateia', 'feto'][k % 7], x, y, z: z - 3, s: 0.6 + Math.abs(a) * 0.5, rot: k * 1.9 });
    }
    this.props = props;
    return props;
  }

  // o turbilhão no pé é desenhado pela água
  update(dt, water) {
    if (water && this.base && !this.ligada) { this.ligada = true; water.queda(this.base[0], this.base[1], 175, -this.site.dx, -this.site.dy); }
  }

  // ponto de vista para começar o jogo: em terra, de frente para a queda
  viewpoint() {
    const f = this.world.field, s = this.site, side = [-s.dy, s.dx];
    for (const d of [380, 460, 540, 300, 620]) for (const sgn of [1, -1]) for (const lat of [0, 0.5, 1]) {
      const x = this.base[0] - s.dx * d * 0 + side[0] * d * sgn * (0.6 + lat * 0.3) - s.dx * d * 0.5, y = this.base[1] + side[1] * d * sgn * (0.6 + lat * 0.3) - s.dy * d * 0.5;
      if (f.H(x, y) > 6 && f.slope(x, y) < 0.5) return [x, y];
    }
    return null;
  }
}
