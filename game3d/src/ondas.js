import * as THREE from 'three';
import { RIO, MAPA } from './nivel.js';

// Texturas e simulação da superfície da água.

/** Mapa que repete sem emenda: RG = inclinação da onda, B = altura, A = renda de espuma. */
export function mapaOndas(S = 512) {
  let s = 7;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647), TAU = Math.PI * 2;
  const alt = new Float32Array(S * S), cx = new Float32Array(S), sx = new Float32Array(S), cy = new Float32Array(S), sy = new Float32Array(S);
  // soma de ondas com número inteiro de voltas: muitas direções e tamanhos, as curtas mais fracas
  for (let i = 0; i < 90; i++) {
    const k = 3 * 1.034 ** i, a = r() * TAU, kx = Math.round(Math.cos(a) * k), ky = Math.round(Math.sin(a) * k), f = r() * TAU, amp = 1 / Math.hypot(kx, ky) ** 1.45;
    if (!kx && !ky) continue;
    for (let q = 0; q < S; q++) { cx[q] = Math.cos((kx * q * TAU) / S + f); sx[q] = Math.sin((kx * q * TAU) / S + f); cy[q] = Math.cos((ky * q * TAU) / S); sy[q] = Math.sin((ky * q * TAU) / S); }
    for (let y = 0, o = 0; y < S; y++) for (let x = 0; x < S; x++, o++) alt[o] += (cx[x] * cy[y] - sx[x] * sy[y]) * amp;
  }
  let m = 0;
  for (const v of alt) m = Math.max(m, Math.abs(v));
  // crista estreita e vale largo, como na água de verdade
  for (let o = 0; o < alt.length; o++) alt[o] = 2 * ((alt[o] / m) * 0.5 + 0.5) ** 1.35 - 1;
  // renda: distância entre as duas bolhas mais próximas (parede fina = espuma)
  const G = 18, px = [], renda = new Float32Array(S * S);
  for (let i = 0; i < G * G; i++) px.push([r(), r()]);
  for (let y = 0, o = 0; y < S; y++) for (let x = 0; x < S; x++, o++) {
    const w = alt[o] * 0.35, u = (x / S) * G + w, v = (y / S) * G - w, iu = Math.floor(u), iv = Math.floor(v);
    let a = 9, b = 9;
    for (let j = iv - 1; j <= iv + 1; j++) for (let i = iu - 1; i <= iu + 1; i++) {
      const q = px[((j + G) % G) * G + ((i + G) % G)], d = Math.hypot(i + q[0] - u, j + q[1] - v);
      if (d < a) { b = a; a = d; } else if (d < b) b = d;
    }
    renda[o] = Math.max(0, 1 - (b - a) * 2.2) ** 2;
  }
  const d = new Uint8Array(S * S * 4), at = (x, y) => alt[((y + S) % S) * S + ((x + S) % S)], c = (v) => Math.max(0, Math.min(255, v));
  for (let y = 0, o = 0; y < S; y++) for (let x = 0; x < S; x++, o += 4) {
    d[o] = c(127.5 + (at(x + 1, y) - at(x - 1, y)) * 900);
    d[o + 1] = c(127.5 + (at(x, y + 1) - at(x, y - 1)) * 900);
    d[o + 2] = c(127.5 + at(x, y) * 127);
    d[o + 3] = c(renda[o >> 2] * 255);
  }
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

const TELA_VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const LADO = 256, TOQUES = 16;

/** Ondas de contato: equação da onda numa grade em volta do jogador, na placa de vídeo.
 *  R = altura agora, G = altura antes, B = espuma deixada por quem passou. */
export class Contato {
  constructor(tamanho = 900) {
    this.tam = tamanho;
    this.passo = tamanho / LADO;
    const rt = () => new THREE.WebGLRenderTarget(LADO, LADO, { type: THREE.HalfFloatType, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter });
    this.a = rt(); this.b = rt();
    this.origem = new THREE.Vector3(0, 0, tamanho); // canto e tamanho, para o shader da água
    this.centro = null;
    this.toques = Array.from({ length: TOQUES }, () => new THREE.Vector4());
    this.espuma = new Float32Array(TOQUES);
    this.resto = 0;
    this.ativo = 0.1; // segundos que ainda vale a pena simular; os primeiros são o ensaio na abertura
    this.mat = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false,
      uniforms: { uAntes: { value: null }, uDesl: { value: new THREE.Vector2() }, uOrig: { value: this.origem }, uT: { value: this.toques }, uE: { value: this.espuma }, uN: { value: 0 }, uPerto: { value: null }, uPertoO: { value: null }, uFase: { value: 0 }, uNivel: RIO.u },
      vertexShader: TELA_VERT,
      fragmentShader: /* glsl */ `
varying vec2 vUv;
uniform sampler2D uAntes, uPerto;
uniform vec2 uDesl;
uniform vec3 uOrig, uPertoO;
uniform vec4 uT[${TOQUES}];
uniform float uE[${TOQUES}], uFase, uNivel;
uniform int uN;
vec3 le(vec2 p) { return (p.x < 0.0 || p.y < 0.0 || p.x > 1.0 || p.y > 1.0) ? vec3(0.0) : texture2D(uAntes, p).rgb; }
void main() {
  vec2 p = vUv + uDesl, e = vec2(1.0 / ${LADO}.0, 0.0);
  vec3 c = le(p), l = le(p - e.xy), r = le(p + e.xy), b = le(p - e.yx), t = le(p + e.yx);
  float h = ((l.r + r.r + b.r + t.r) * 0.5 - c.g) * 0.982;
  float espuma = mix(c.b, (l.b + r.b + b.b + t.b) * 0.25, 0.22) * 0.984;
  vec2 xz = uOrig.xy + vUv * uOrig.z;
  for (int i = 0; i < ${TOQUES}; i++) {
    if (i >= uN) break;
    float d = distance(xz, uT[i].xy) / uT[i].z, s = exp(-d * d * 2.0);
    h += s * uT[i].w * sin(uFase + float(i));
    espuma = max(espuma, uE[i] * exp(-d * d * 1.6));
  }
  // a margem segura a onda; a borda da grade a apaga
  float agua = smoothstep(-2.0, 1.4, uNivel - ${MAPA.topo}.0 + texture2D(uPerto, (xz - uPertoO.xy) / uPertoO.z).r * ${MAPA.faixa}.0);
  vec2 q = min(vUv, 1.0 - vUv);
  h *= agua * smoothstep(0.0, 0.06, min(q.x, q.y));
  gl_FragColor = vec4(clamp(h, -2.0, 2.0), c.r * agua, espuma * agua, 1.0);
}` });
    this.cena = new THREE.Scene();
    this.cena.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat));
    this.cam = new THREE.Camera();
  }

  get textura() { return this.a.texture; }

  anda(renderer, dt, x, y, lista, perto, pertoO) {
    if (lista.length) this.ativo = 5;
    this.ativo -= dt;
    if (this.ativo <= 0) { this.centro = null; return; }
    this.resto = Math.min(this.resto + dt, 1 / 30);
    const u = this.mat.uniforms, alvo = renderer.getRenderTarget(), auto = renderer.autoClear;
    u.uPerto.value = perto; u.uPertoO.value = pertoO;
    let n = 0;
    for (const t of lista) { if (n >= TOQUES) break; this.toques[n].set(t.x, t.y, Math.max(t.raio, this.passo * 1.6), t.gotas ? t.forca * 1.1 : t.forca * 0.32); this.espuma[n++] = t.gotas ? Math.min(1, 0.35 + t.forca) : t.forca * 0.75; }
    while (this.resto >= 1 / 60) {
      this.resto -= 1 / 60;
      const cx = Math.round(x / this.passo) * this.passo, cy = Math.round(y / this.passo) * this.passo;
      if (this.centro) u.uDesl.value.set((cx - this.centro[0]) / this.tam, (cy - this.centro[1]) / this.tam);
      else u.uDesl.value.set(9, 9); // começa parada
      this.centro = [cx, cy];
      this.origem.set(cx - this.tam / 2, cy - this.tam / 2, this.tam);
      u.uFase.value += 0.21;
      u.uN.value = n;
      u.uAntes.value = this.a.texture;
      renderer.setRenderTarget(this.b);
      renderer.render(this.cena, this.cam);
      [this.a, this.b] = [this.b, this.a];
    }
    renderer.setRenderTarget(alvo);
    renderer.autoClear = auto;
  }
}
