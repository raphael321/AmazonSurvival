import * as THREE from 'three';
import { FogoMato, FOGO, CEL, chave, cel } from './fogo-mato.js';
import { N, LADO, dados, mapa, queimaUniforms } from './queima.js';
import { CLIMA, climaUniforms, ouveClima } from './clima.js';
import { RIO } from './nivel.js';
import { windAt, windUniforms } from './wind.js';
import { LUZ, LUZ_GLSL } from './luz.js';

// Fogo no mato, na tela: chamas, fumaça, fagulhas, clarão, som, o susto dos bichos e o queimado que fica no mapa. A regra
// (quem pega, para onde vai, o que apaga) está em fogo-mato.js. Chama e fumaça vão na camada 2, como a fogueira.

const M = 48, CAMADA = 2, TOCHAS = 3, CHAMAS = 960, NOVELOS = 230, FAGULHAS = 200;
const SOMA = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
const lim = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), sm = (a, b, x) => { const t = lim((x - a) / (b - a)); return t * t * (3 - 2 * t); }, mist = (a, b, t) => a + (b - a) * t;
const fixo = (i, j, n) => { let h = Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(n + 1, 83492791); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const inst = (g, nome, n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(nome, a); return a; };

/** O que há para queimar em cada ponto do mapa. Só o que não muda: a cheia de agora é a `agua` do FogoMato. Abaixo de 5
 *  é leito e barro, que na seca aparece mas não tem o que queimar. */
export function soloDoMundo(world) {
  return (x, y) => {
    const f = world.field, z = f.H(x, y), nada = { carga: 0, capim: 0, z };
    if (z < 5 || z > f.rockH || f.slope(x, y) > 1.1) return nada;
    const b = f.trilha ? f.trilha.peso(x, y) : 0; if (b > 0.45) return nada;
    if (world.cave?.holeR && world.cave.inHole(x, y)) return nada;
    const hab = f.habitat(x, y), limpo = 1 - b * 1.6;
    if (hab === 'clareira') return { carga: 0.95 * limpo, capim: 1, z };
    if (hab === 'buritizal') return { carga: 0.62 * limpo, capim: 0.85, z };
    if (hab !== 'terra') return nada; // praia, várzea e igapó: areia ou chão encharcado
    const k = lim(1 - (f.gen.forestAt(x / 64, y / 64) - f.gen.forestTh) / 0.1), borda = k * k; // o capim entra ralo pela borda da mata
    return { carga: mist(0.5, 0.9, borda) * limpo, capim: borda, z };
  };
}

// ---------- chama ----------
// Labaredas em cartões que giram só em torno do eixo de pé e se dobram com o vento. O desenho sobe acelerando, a borda
// arde mais que o miolo e as pontas se soltam, como na fogueira, mas numa conta leve: são centenas.
const CHAMA_V = /* glsl */ `
attribute vec4 aF, aG; // pé (x, y, z), sorte · altura, largura, força, tipo (1 tocha, 0,6 folhiço)
uniform vec2 uWindDir; uniform float uWindStr, uTime;
varying vec2 vQ; varying vec4 vG; varying float vD;
void main() {
  float y = position.y, h = aG.x, t = uTime * (0.9 + 0.35 * fract(aF.w * 7.1));
  float pulo = 0.80 + 0.20 * sin(t * 5.3 + aF.w * 40.0) + 0.14 * sin(t * 11.7 + aF.w * 71.0); h *= pulo;
  vec3 p = aF.xyz, olha = cameraPosition - p; olha.y = 0.0; olha = normalize(olha + 1e-3); vec3 r = vec3(olha.z, 0.0, -olha.x);
  float dobra = pow(y, 1.4) * h * (aG.w > 0.1 && aG.w < 0.9 ? 0.45 : 1.0); // rente ao chão da mata quase não venta
  p.xz += uWindDir * dobra * (0.66 * uWindStr / (1.0 + 0.45 * uWindStr) + 0.16 * sin(t * 3.1 + aF.w * 23.0) * uWindStr);
  p.xz += vec2(sin(t * 2.7 + aF.w * 51.0), cos(t * 2.3 + aF.w * 37.0)) * dobra * 0.10;
  p += r * position.x * aG.y; p.y += y * h * (1.0 - 0.13 * uWindStr);
  vQ = vec2(position.x, y); vG = vec4(aF.w, aG.w, aG.z, aG.x / max(aG.y, 1.0));
  vec4 mv = viewMatrix * vec4(p, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv;
}`;
const CHAMA_F = /* glsl */ `
precision highp sampler3D;
uniform sampler3D uGrao; uniform float uTime, uNoite;
varying vec2 vQ; varying vec4 vG; varying float vD;
void main() {
  float y = vQ.y, s = sqrt(y + 0.02), v = s * 0.62 * sqrt(vG.w) - uTime * 0.85, u = vQ.x;
  vec3 g = texture(uGrao, vec3(u * 0.16 + vG.x * 9.0, v * 0.8, vG.x * 5.0 + uTime * 0.07)).rgb - 0.5;
  u += g.x * 1.9 * smoothstep(0.0, 0.7, y);
  vec3 m = texture(uGrao, vec3(u * 0.36 + vG.x * 3.0, v * 1.7, vG.x * 11.0 + uTime * 0.13)).rgb - 0.5;
  u += m.x * 0.85 * smoothstep(0.0, 0.4, y);
  float fi = texture(uGrao, vec3(u * 0.8 + vG.x, v * 2.6 + 0.3, vG.x * 2.0)).a - 0.5;
  // três pés de labareda que se juntam no meio e se rasgam em pontas
  float pe = min(abs(u), min(abs(u - 0.55 + 0.2 * m.y), abs(u + 0.52 + 0.2 * g.y)) + 0.10 + 0.5 * y);
  float larg = 0.46 * pow(max(1.0 - y, 0.0), 0.62) * smoothstep(-0.10, 0.10, y) * mix(1.0, smoothstep(-0.02, 0.24, y), vG.y); // a da tocha abraça o chumaço
  float z = 1.0 - pe / max(larg, 0.004) + (m.z * 2.1 + g.z * 1.3 + fi * 1.2) * (0.25 + 1.5 * y);
  float corpo = smoothstep(0.0, 0.42, z) * smoothstep(1.0, 0.86, abs(vQ.x)) * smoothstep(1.0, 0.72, y - 0.25 * g.z);
  if (corpo < 0.004) discard;
  float casca = 1.0 - 0.60 * smoothstep(0.10, 0.75, z) * smoothstep(0.10, 0.45, y);
  float q = clamp(1.04 - 0.98 * y + 0.34 * min(z, 1.2) + 0.75 * m.y + 0.42 * fi, 0.0, 1.0);
  vec3 c = mix(vec3(0.55, 0.030, 0.001), vec3(1.0, 0.125, 0.004), smoothstep(0.05, 0.45, q));
  c = mix(c, vec3(1.0, 0.27, 0.014), smoothstep(0.50, 0.92, q));
  c = mix(c, vec3(1.0, 0.42, 0.055), smoothstep(0.86, 1.0, q) * smoothstep(0.4, 0.05, y));
  float a = corpo * casca * vG.z * (vG.y > 0.1 && vG.y < 0.9 ? 0.72 : 1.0) * (0.55 + 0.45 * smoothstep(0.0, 0.22, y)) * smoothstep(mix(30.0, 8.0, vG.y), mix(95.0, 26.0, vG.y), vD);
  gl_FragColor = vec4(c * a * (0.26 + 1.5 * q * q * q) * mix(0.74, 0.28, uNoite), a * (0.25 + 0.75 * q) * mix(0.62, 0.66, uNoite));
}`;

/** Malha com até n labaredas: escreve-se em aF (pé x, y, z, sorte) e aG (altura, largura, força, tipo). Serve ao mato e ao Boitatá. */
export function cartoesDeChama(uGrao, n) {
  const g = new THREE.InstancedBufferGeometry(), P = [], I = []; for (let i = 0; i <= 6; i++) { P.push(-1, i / 6, 0, 1, i / 6, 0); if (i) { const o = i * 2; I.push(o - 2, o - 1, o, o, o - 1, o + 1); } }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); inst(g, 'aF', n); inst(g, 'aG', n); g.instanceCount = 0;
  const o = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...SOMA, side: THREE.DoubleSide, uniforms: { ...windUniforms, uGrao, uNoite: climaUniforms.uNoite }, vertexShader: CHAMA_V, fragmentShader: CHAMA_F }));
  o.renderOrder = 3; o.frustumCulled = false; o.layers.set(CAMADA); return o;
}

// ---------- fumaça ----------
const FUMO_V = 'attribute vec4 aP, aV; varying vec2 vQ; varying vec4 vV; varying float vA; void main() { vQ = position.xy; vV = aV; vA = step(1.0, aV.x); vV.x -= vA; vec4 mv = viewMatrix * vec4(aP.xyz, 1.0); mv.xy += position.xy * aP.w; gl_Position = projectionMatrix * mv; }';
const FUMO_F = /* glsl */ `
precision highp sampler3D;
uniform sampler3D uGrao; uniform vec3 uFogoCor; varying vec2 vQ; varying vec4 vV; varying float vA; ${LUZ_GLSL}
// vA: 1 = vapor; aV: idade 0..1, alfa, sorte, luz do fogo por baixo
float denso(vec2 q, float r2) {
  float g = vV.z * 6.0 + vV.x * 0.8, c = cos(g), s = sin(g); q = vec2(q.x * c - q.y * s, q.x * s + q.y * c);
  vec3 a = texture(uGrao, vec3(q * 0.17 + vV.z, vV.z * 3.0 + vV.x * 0.35)).rgb - 0.5;
  float n = texture(uGrao, vec3(q * 0.36 + a.xy * 0.24 + vV.z * 1.7, vV.x * 0.45 + vV.z)).a;
  return smoothstep(0.0, 1.0, (1.0 - r2) * 1.15 + (n - 0.5) * 2.3 - 0.24 - 0.20 * vV.x);
}
void main() {
  float r2 = dot(vQ, vQ); if (r2 > 1.0) discard;
  float d = denso(vQ, r2) * smoothstep(1.0, 0.5, r2); if (d < 0.004) discard;
  vec3 S = (viewMatrix * vec4(uSunDir, 0.0)).xyz; vec2 q = vQ + S.xy * 0.36;
  float sombra = exp(-1.5 * denso(q, dot(q, q))), mu = max(0.0, -S.z), frente = 0.6 + 0.9 * mu * mu * mu;
  vec3 luz = (mix(uGroundCol, uSkyCol, 0.5 + 0.35 * vQ.y) * 0.85 + uSunCol * sombra * frente * 0.72) * 0.318309886;
  float a = d * vV.y; // nova é parda, com fuligem; velha clareia
  gl_FragColor = vec4((mix(vec3(0.44, 0.40, 0.355), vec3(0.68, 0.67, 0.65), smoothstep(0.0, 0.4, vV.x)) * (1.0 + 0.45 * vA) * luz + uFogoCor * vV.w * (0.65 - 0.35 * vQ.y)) * a, a);
}`;

// ---------- fagulhas ----------
const FAG_V = /* glsl */ `
precision highp sampler3D;
attribute vec4 aS, aT; // nascimento (x, y, z), hora · sorte, vida, vento x, z
uniform sampler3D uGrao; uniform float uTime, uPx; varying float vB, vK; varying vec2 vQ;
vec3 onde(float t) {
  float k = t / aT.y; vec3 p = aS.xyz; p.y += (150.0 + 170.0 * fract(aT.x * 7.3)) * (1.0 - exp(-t * 1.1)) - 14.0 * t * t * k;
  vec3 g = texture(uGrao, vec3(aT.x * 7.0 + t * 0.10, aT.x * 5.0, t * 0.16 + aT.x)).rgb - 0.5;
  p.xz += aT.zw * 105.0 * t * (0.4 + 0.6 * k) + g.xy * 130.0 * min(1.0, t); return p;
}
void main() {
  float t = uTime - aS.w, k = t / max(aT.y, 0.01), vivo = step(0.0, t) * step(k, 1.0);
  vec4 A = viewMatrix * vec4(onde(t), 1.0), B = viewMatrix * vec4(onde(max(0.0, t - 0.028)), 1.0);
  vec2 d = A.xy - B.xy; float l = length(d); d = l > 1e-3 ? d / l : vec2(0.0, 1.0);
  float gr = 0.22 + 0.24 * fract(aT.x * 3.7), w = max(gr, -A.z * uPx * 0.6);
  vec4 mv = mix(B, A, position.y * 0.5 + 0.5); mv.xy += vec2(-d.y, d.x) * position.x * w + d * position.y * w;
  vK = k; vQ = position.xy; vB = vivo * smoothstep(0.0, 0.05, k) * (1.0 - k) * (gr / w) * smoothstep(45.0, 130.0, -A.z) * (0.6 + 0.4 * sin(uTime * 21.0 + aT.x * 90.0));
  gl_Position = vivo > 0.0 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
}`;
const FAG_F = 'varying float vB, vK; varying vec2 vQ; uniform float uNoite; void main() { float m = max(0.0, 1.0 - vQ.x * vQ.x) * max(0.0, 1.0 - vQ.y * vQ.y * 0.8); gl_FragColor = vec4(mix(vec3(1.0, 0.42, 0.08), vec3(0.9, 0.09, 0.008), vK) * vB * m * mix(3.0, 1.2, uNoite), 0.0); }';

// núcleo do clarão: quanto cada célula acesa ilumina as vizinhas
const RAIO = 7, NUCLEO = []; for (let a = -RAIO; a <= RAIO; a++) for (let b = -RAIO; b <= RAIO; b++) { const d = Math.hypot(a, b) / (RAIO + 0.5); if (d < 1) NUCLEO.push([a, b, 0.24 * (1 - d) ** 2 / (1 + 7 * d * d)]); }

export class Incendio {
  /** j: { scene, world, player, dinos, capy, campfire, som, camera, luz (PointLight já existente, ociosa fora da caverna), avisa(texto, cor, seg) } */
  constructor(j) {
    Object.assign(this, j);
    this.sim = new FogoMato({ solo: soloDoMundo(this.world), impede: (x, y) => this.protegido(x, y), agua: () => RIO.z });
    this.puffs = []; this.luzes = []; /* [x, y, força]: o que brilha no chão sem queimar */ this.acc = 0; this.clarao = new Float32Array(N * N); this.linha = 0; this.tChama = 0; this.tBicho = 0; this.tDano = 0; this.tAviso = 0; this.nf = 0; this.dor = 0; this.horaAntes = null; this.ouvido = 0;
    const grao = this.campfire.fogo.uGrao;

    this.chamas = cartoesDeChama(grao, CHAMAS); ({ aF: this.aF, aG: this.aG } = this.chamas.geometry.attributes);

    const quad = () => { const q = new THREE.InstancedBufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); q.setIndex([0, 1, 2, 2, 1, 3]); return q; };
    const fu = quad(); this.aP = inst(fu, 'aP', NOVELOS); this.aV = inst(fu, 'aV', NOVELOS); fu.instanceCount = 0;
    this.fumaca = new THREE.Mesh(fu, new THREE.ShaderMaterial({ ...SOMA, uniforms: { ...LUZ, uGrao: grao, uFogoCor: { value: new THREE.Vector3() } }, vertexShader: FUMO_V, fragmentShader: FUMO_F }));
    this.fumaca.renderOrder = 2;

    const fg = quad(); this.aS = inst(fg, 'aS', FAGULHAS); this.aT = inst(fg, 'aT', FAGULHAS); this.aS.array.fill(-1e6); fg.instanceCount = FAGULHAS;
    this.fagulhas = new THREE.Mesh(fg, new THREE.ShaderMaterial({ ...SOMA, side: THREE.DoubleSide, uniforms: { ...windUniforms, uGrao: grao, uNoite: climaUniforms.uNoite, uPx: { value: 0.001 } }, vertexShader: FAG_V, fragmentShader: FAG_F }));
    this.fagulhas.renderOrder = 4; this.nasceu = -1e9;
    for (const o of [this.chamas, this.fumaca, this.fagulhas]) { o.frustumCulled = false; o.layers.set(CAMADA); this.scene.add(o); }

    // raio em tempestade que chega antes da chuva: o mato seco pega
    ouveClima('raio', (r) => { if (r.forca > 0.4 && Math.random() < 0.6) this.acende(r.x, r.y, 'raio'); });
    const w = this.world, antes = w.fogoAfasta; // o bicho que teme fogo não entra na chama do mato (a da fogueira é da noite.js)
    w.fogoAfasta = (x, y, d) => {
      if (antes && antes(x, y, d)) return true;
      const T = this.tocha; if (T && T.k > 0.4) { const l = Math.hypot(x - T.x, y - T.y); if (l < 165 && l < Math.hypot(d.x - T.x, d.y - T.y)) return true; } // tocha erguida: ela ronda, mas não chega andando; o bote continua valendo
      return this.emChamas(x, y) && !this.emChamas(d.x, d.y); // quem foi alcançado pode sair
    };
    w.queimado = (x, y) => { const S = this.sim, k = chave(cel(x), cel(y)); return S.acesas.has(k) || S.preto(S.queimadas.get(k)) > 0.35; };
    w.emChamas = (x, y) => this.emChamas(x, y);
  }

  get aceso() { return this.sim.acesas.size > 0; }
  emChamas(x, y) { return this.sim.acesas.size > 0 && this.sim.acesas.has(chave(cel(x), cel(y))); }
  /** Terreiro: em volta do que o jogador construiu e da fogueira do acampamento não há mato para queimar. */
  protegido(x, y) { const w = this.world, f = this.campfire; return (!!w.ocupado && w.ocupado(x, y, 60)) || Math.hypot(x - f.x, y - f.y) < 95 || w.clearZones.some((z) => z.rasteira && Math.hypot(x - z.x, y - z.y) < z.r); }

  /** Põe fogo no ponto. Devolve null se pegou, ou o motivo. */
  acende(x, y, como) {
    const p = this.sim.acende(x, y); if (!p) this.dono = como === 'raio' ? this.dono || 'raio' : 'gente'; // o Boitatá quer saber de quem é o fogo
    if (!p && como === 'raio') { const c = this.sim.novas.at(-1); if (c) for (let i = 0; i < 26; i++) this.fagulha(c.x, c.z + 20, c.y, 1.4); }
    return p;
  }

  fagulha(x, z, y, k = 1) {
    const i = (this.nf = (this.nf + 1) % FAGULHAS), [vx, vy] = windAt(x, y, 0), t = windUniforms.uTime.value;
    this.aS.array.set([x + (Math.random() - 0.5) * 24, z, y + (Math.random() - 0.5) * 24, t + Math.random() * 0.1], i * 4);
    this.aT.array.set([Math.random(), (1.2 + 2.2 * Math.random()) * k, vx, vy], i * 4);
    this.aS.needsUpdate = this.aT.needsUpdate = true; this.nasceu = t;
  }

  // ---------- mapa do queimado ----------
  pinta(i, j) {
    const o = ((((j % N) + N) % N) * N + (((i % N) + N) % N)), S = this.sim, k = chave(i, j), c = S.acesas.get(k), q = S.queimadas.get(k); let r = 0, g = 0, b = 0;
    if (q) { r = S.preto(q); b = S.verde(q); const t = S.brasas.get(k); if (t !== undefined) g = 0.55 * Math.exp(-t / 22); }
    if (c) { r = Math.max(r, c.q * mist(0.74, 1, c.capim)); g = Math.max(g, c.f); b = 0; }
    const d = o * 4; dados[d] = r * 255; dados[d + 1] = g * 255; dados[d + 2] = b * 255;
  }

  mapeia(px, py, tudo) {
    const S = this.sim, ci = cel(px), cj = cel(py), U = queimaUniforms.uQueima.value;
    if (tudo || Math.hypot(px - U.x, py - U.y) > LADO / 4) { tudo = true; this.linha = 0; }
    // o que arde muda agora; o resto da janela é revisto aos poucos (brota, entra na vista)
    for (const c of S.acesas.values()) if (Math.abs(c.i - ci) < N / 2 && Math.abs(c.j - cj) < N / 2) this.pinta(c.i, c.j);
    for (let n = 0; n < (tudo ? N : 12); n++) { const j = cj - N / 2 + ((this.linha = (this.linha + 1) % N)); for (let a = -N / 2; a < N / 2; a++) this.pinta(ci + a, j); }
    const L = this.clarao; let algum = false;
    if (S.acesas.size || this.sujo || this.luzes.length) {
      L.fill(0);
      for (const [x, y, f] of this.luzes) { const i = cel(x), j = cel(y); if (Math.abs(i - ci) > N / 2 - RAIO - 1 || Math.abs(j - cj) > N / 2 - RAIO - 1) continue; algum = true; for (const [a, b, k] of NUCLEO) L[((j + b) & (N - 1)) * N + ((i + a) & (N - 1))] += k * f; }
      for (const c of S.acesas.values()) {
        const di = c.i - ci, dj = c.j - cj; if (Math.abs(di) > N / 2 - RAIO - 1 || Math.abs(dj) > N / 2 - RAIO - 1) continue;
        algum = true; const f = c.f * mist(0.4, 1, c.capim);
        for (const [a, b, k] of NUCLEO) L[((c.j + b) & (N - 1)) * N + ((c.i + a) & (N - 1))] += k * f;
      }
      for (let i = 0; i < L.length; i++) dados[i * 4 + 3] = Math.min(255, 255 * (1 - Math.exp(-L[i])));
      this.sujo = algum;
    }
    U.x = px; U.y = py; mapa.needsUpdate = true;
  }

  // ---------- por quadro ----------
  update(dt, t, camera, sh, gruta = 0) {
    const S = this.sim, p = this.player, U = queimaUniforms;
    if (dt > 0) {
      let h = this.horaAntes === null ? 0 : (CLIMA.hora - this.horaAntes + 24) % 24; if (h > 23) h = 0; this.horaAntes = CLIMA.hora; // o relógio do jogo salvo pode voltar um pouco
      S.update(Math.min(dt, 0.1), { chuva: CLIMA.chuva, molhado: CLIMA.molhado, sol: (1 - CLIMA.noite) * (1 - 0.6 * CLIMA.nuvens), estiagem: CLIMA.estiagem ?? 0.5, horas: h, vento: (x, y) => windAt(x, y, t) });
    }
    if (S.novas.length) this.aoPegar?.(S.novas);
    const vivo = S.acesas.size > 0, nada = !vivo && !S.queimadas.size && !this.luzes.length;
    U.uQueima.value.z = nada ? 0 : 1; U.uQueima.value.w += (S.seca * (1 - CLIMA.molhado) - U.uQueima.value.w) * Math.min(1, dt * 0.5);
    if (nada) { U.uQueima.value.x = p.x; U.uQueima.value.y = p.y; if (this.chamas.geometry.instanceCount > TOCHAS) this.poeChamas(camera); }
    else if ((this.tChama -= dt) <= 0) { this.tChama = 0.1; this.mapeia(p.x, p.y, this.tudo); this.tudo = false; if (vivo || this.chamas.geometry.instanceCount) this.poeChamas(camera); }

    // clarão: uma cor só para tudo o que está perto da chama, tremendo com ela
    const treme = 1 + 0.13 * Math.sin(t * 9.1) * Math.sin(t * 3.7 + 1) + 0.09 * Math.sin(t * 17.3 + 2), breu = Math.max(CLIMA.noite, 0.45 * CLIMA.chuva), k = (0.75 + 1.9 * breu) * treme;
    U.uQLuz.value.set(1.0 * k, 0.40 * k, 0.11 * k, (0.85 + 0.35 * Math.sin(t * 1.9)) * mist(1.5, 0.8, CLIMA.noite));
    const perto = vivo ? this.foco(p.x, p.y) : null, T = this.tocha, B = this.corpoAceso; this.perto = perto; // corpoAceso: o Boitatá (lendas.js)
    this.labaredaDaTocha(T);
    if (gruta < 0.02 && this.luz) { // a tocha da caverna está sem uso aqui fora: a luz dela serve ao fogo do mato
      const F = B && (!perto || B.d < perto.d + 300) ? B : perto && perto.d < (T ? 420 : 1500) ? perto : T ? { ...T, d: 0, soma: 5 * T.k, mao: true } : null, alvo = F ? ((F.mao ? 6 : 22) + 330 * breu) * Math.min(1.6, F.soma * 0.16) * sm(1500, 700, F.d) : 0;
      this.brilho = (this.brilho || 0) + (alvo - (this.brilho || 0)) * Math.min(1, dt * 3);
      if (this.brilho > 0.02) { if (F) { (this.pL ||= new THREE.Vector3(F.x, F.z + 60, F.y)).lerp(_v.set(F.x, F.z + (F.mao ? 8 : 58), F.y), Math.min(1, dt * (this.brilho < 1 ? 60 : F.mao ? 14 : 2.5))); } this.luz.position.copy(this.pL); this.luz.intensity = this.brilho * treme; }
    }
    this.fumaca.material.uniforms.uFogoCor.value.set(1.0, 0.30, 0.055).multiplyScalar((0.07 + 0.15 * breu) * treme);
    this.fagulhas.material.uniforms.uPx.value = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / sh;
    this.fagulhas.visible = t - this.nasceu < 6 || this.world.pool?.ensaio > 0;
    this.fumo(Math.min(dt, 0.1), t, camera);
    this.soa(perto, camera);
    if (dt > 0) { this.jogador(dt, perto, gruta); this.bichos(dt); }
    S.novas.length = S.vapor.length = S.saltos.length = 0;
  }

  /** Centro do fogo que está mais à mão: média pesada das células acesas, com as de perto valendo mais. */
  foco(x, y) {
    let X = 0, Y = 0, Z = 0, W = 0, soma = 0, d = 1e9, mx = 0, my = 0;
    for (const c of this.sim.acesas.values()) { const l = Math.hypot(c.x - x, c.y - y), w = c.f / (1 + (l / 260) ** 2); X += c.x * w; Y += c.y * w; Z += c.z * w; W += w; if (l < 900) soma += c.f; if (l < d) { d = l; mx = c.x; my = c.y; } }
    return W > 0 ? { x: X / W, y: Y / W, z: Z / W, soma, d, mx, my } : null;
  }

  /** As três primeiras vagas são da tocha na mão. */
  labaredaDaTocha(T) {
    const F = this.aF.array, G = this.aG.array, L = this.chamas.geometry;
    if (!T && !this.tinhaTocha) return; this.tinhaTocha = !!T;
    for (let q = 0; q < TOCHAS; q++) { if (T) { F.set([T.x, T.z - 5, T.y, 0.13 + q * 0.31], q * 4); G.set([(15 + 5 * q) * (0.5 + 0.5 * T.k), 7.5 - q, Math.min(1, T.k * 1.3), 1], q * 4); } else G[q * 4 + 2] = 0; }
    L.instanceCount = Math.max(L.instanceCount, T ? TOCHAS : 0); if (!T && L.instanceCount === TOCHAS) L.instanceCount = 0; this.chamas.visible = L.instanceCount > 0;
    this.aF.needsUpdate = this.aG.needsUpdate = true;
    if (T && Math.random() < 0.05) this.fagulha(T.x, T.z, T.y, 0.35);
  }

  poeChamas(camera) {
    const F = this.aF.array, G = this.aG.array, c0 = camera.position, L = [...this.sim.acesas.values()].filter((c) => c.f > 0.03); let n = TOCHAS;
    for (const c of L) c.d2 = (c.x - c0.x) ** 2 + (c.y - c0.z) ** 2;
    L.sort((a, b) => a.d2 - b.d2); // com fogo demais, quem perde labaredas é o que está longe
    for (const c of L) {
      const alto = mist(44, 74, c.capim) * (0.55 + 0.45 * c.carga), folhas = c.capim < 0.35, junto = folhas ? 0 : 1 - sm(1.6e5, 4e5, c.d2), longe = sm(7e5, 1e6, c.d2), m = longe >= 1 ? 2 : folhas ? 6 : junto > 0 ? 5 : 3, H = c.alturas ||= []; // no folhiço, muitas línguas baixas e finas
      for (let q = 0; q < m && n < CHAMAS; q++) {
        const a = fixo(c.i, c.j, q), b = fixo(c.i, c.j, q + 9), s = fixo(c.i, c.j, q + 19), x = c.x + (a - 0.5) * 40, y = c.y + (b - 0.5) * 40;
        // cada labareda acende e morre na sua hora dentro da célula
        const f = lim(c.f * 1.35 - 0.38 * s) * (0.6 + 0.6 * s) * (q > 1 ? 1 - longe : 1) * (q > 2 && !folhas ? junto : 1); if (f < 0.03) continue; // de longe entram menos labaredas, mais largas, sem salto
        F.set([x, (H[q] ??= this.world.field.H(x, y)) - (c.capim < 0.35 ? 1 : 3), y, a * 0.9 + s * 0.1], n * 4);
        G.set([alto * (0.35 + 0.85 * f) * (0.7 + 0.6 * b), (15 + 19 * a) * mist(0.32, 1, c.capim) * mist(1, 1.4, longe) * mist(1, 0.72, junto), Math.min(1, f * 2.2), c.capim < 0.35 ? 0.6 : 0], n * 4); n++;
      }
    }
    if (n === TOCHAS && !this.tocha) n = 0;
    this.chamas.geometry.instanceCount = n; this.chamas.visible = n > 0;
    this.aF.needsUpdate = this.aG.needsUpdate = true;
  }

  fumo(dt, t, camera) {
    const S = this.sim, L = this.puffs, A = this.lista ||= []; let soma = 0;
    if (S.acesas.size) { A.length = 0; for (const c of S.acesas.values()) if (c.f > 0.1 || c.agua > 0.2) A.push(c); for (const c of A) soma += c.f; }
    else A.length = 0;
    if (dt > 0 && A.length) {
      // poucas células: fio de fumaça; frente larga: rolos grandes. A chuva levanta vapor branco
      for (this.acc += dt * Math.min(24, 3 + soma * 0.5); this.acc > 1; this.acc--) if (L.length < NOVELOS) {
        const c = A[(Math.random() * A.length) | 0], v = lim(c.agua * 2);
        L.push({ x: c.x + (Math.random() - 0.5) * 30, y: c.y + (Math.random() - 0.5) * 30, z: c.z + (v > 0.4 ? 8 : 22 + 30 * c.f * c.capim), age: 0, life: 7 + 4 * Math.random(), m: v > 0.4 ? 0.75 : 0.45 + 0.55 * lim(soma / 40) * c.capim + 0.15, v, s: Math.random(), f: 0.7 + 0.6 * Math.random(), brilha: v > 0.4 ? 0 : c.f });
      }
      if (Math.random() < dt * Math.min(40, soma * 1.1)) { const c = A[(Math.random() * A.length) | 0]; if (c.capim > 0.3 || Math.random() < 0.3) this.fagulha(c.x, c.z + 26 + 30 * Math.random(), c.y); }
      for (const s of S.saltos) for (let i = 0; i < 5; i++) this.fagulha(s.x, S.em(cel(s.x), cel(s.y)).z + 6, s.y, 0.6);
    }
    // chão que a chuva apagou fumega mais uns segundos
    const Q = this.quentes ||= []; for (const c of S.vapor) if (L.length < NOVELOS) { this.vapora(c); if (c.agua >= 1 && Q.length < 60) Q.push({ c, t: 9 }); }
    if (dt > 0) for (let k = Q.length - 1; k >= 0; k--) { const q = Q[k]; if ((q.t -= dt) <= 0) Q.splice(k, 1); else if (L.length < NOVELOS && Math.random() < dt * 0.055 * q.t) this.vapora(q.c); }
    for (let k = L.length - 1; k >= 0; k--) {
      const q = L[k]; q.age += dt; if (q.age > q.life) { L.splice(k, 1); continue; }
      const [wx, wy] = windAt(q.x, q.y, t), e = sm(0.2, 3, q.age), o = Math.sin(q.z * 0.012 - t * 0.7 + q.s * 2);
      q.x += (wx * 120 * e + o * 16 * e + (q.s - 0.5) * 14) * dt; q.y += (wy * 120 * e + Math.cos(q.z * 0.010 - t * 0.6 + q.s * 5) * 16 * e) * dt;
      q.z += (105 * q.m * Math.exp(-q.age * 0.38) + 14) * dt;
    }
    const c = camera.position; for (const q of L) q.d = (q.x - c.x) ** 2 + (q.z - c.y) ** 2 + (q.y - c.z) ** 2;
    L.sort((a, b) => b.d - a.d);
    const P = this.aP.array, V = this.aV.array;
    L.forEach((q, i) => {
      const k = q.age / q.life, tam = (34 + 175 * Math.pow(k, 0.75) * q.f) * (0.45 + 0.55 * q.m);
      P.set([q.x, q.z, q.y, tam], i * 4);
      V.set([Math.max(k, q.v * 0.6) + (q.v > 0.4 ? 1 : 0), sm(0, 0.28, q.age) * (1 - k) ** 1.4 * 0.40 * q.m * sm(tam * 0.5, tam * 1.9, Math.sqrt(q.d)), q.s, q.brilha * Math.exp(-q.age * 1.5)], i * 4);
    });
    this.fumaca.geometry.instanceCount = L.length; this.fumaca.visible = L.length > 0;
    if (L.length) this.aP.needsUpdate = this.aV.needsUpdate = true;
  }

  /** A chuva na chama levanta vapor branco, rente ao chão. */
  vapora(c) { this.puffs.push({ x: c.x + (Math.random() - 0.5) * 34, y: c.y + (Math.random() - 0.5) * 34, z: c.z + 14, age: 0, life: 3 + 2.5 * Math.random(), m: 0.62, v: 1, s: Math.random(), f: 0.8 + 0.5 * Math.random(), brilha: 0 }); }

  soa(F, camera) {
    const s = this.som; if (!s?.ac) return;
    s.fogo?.(F ? Math.min(1, F.soma / 26) * Math.max(0, 1 - F.d / 1700) ** 2 : 0, F ? ((F.mx - camera.position.x) * camera.matrixWorld.elements[0] + (F.my - camera.position.z) * camera.matrixWorld.elements[2]) / (F.d + 60) : 0);
  }

  // ---------- quem joga ----------
  jogador(dt, F, gruta) {
    const p = this.player, S = this.sim;
    this.tAviso -= dt; this.dor = Math.max(0, this.dor - dt);
    if (!F || gruta > 0.5 || p.hp <= 0) { this.sentiu = false; if (!F) this.avisado = this.avisouBase = false; return; }
    // aviso quando o fogo aparece perto sem ter sido visto, e outro quando chega na base
    if (this.tAviso <= 0) {
      const lado = ['leste', 'sudeste', 'sul', 'sudoeste', 'oeste', 'noroeste', 'norte', 'nordeste'][((Math.round(Math.atan2(F.my - p.y, F.mx - p.x) / (Math.PI / 4)) % 8) + 8) % 8];
      if (!this.avisado && F.d < 2600 && F.soma >= 0 && S.acesas.size > 5) { this.avisado = true; this.tAviso = 14; this.avisa(`Fogo no mato, a ${Math.max(1, Math.round(F.d / M))} m, para o ${lado}`, '#f29a4b', 4); }
      else if (!this.avisouBase && this.base?.()) { const b = this.base(), q = S.perto(b.x, b.y, 700); if (q) { this.avisouBase = true; this.tAviso = 14; this.avisa('O fogo chegou perto da sua base: o terreiro limpo em volta segura as chamas', '#f2c14b', 5); } }
    }
    if (!S.acesas.size) this.avisouBase = false;
    const f = (p.z || 0) - (this.world.field.H(p.x, p.y)) < 40 && !p.swimming ? S.chamaEm(p.x, p.y) : 0;
    if (f > 0.18) {
      if (!this.sentiu) { this.sentiu = true; this.tDano = 0.45; this.avisa('Está queimando! Saia do fogo', '#f2683a', 1.6); }
      else if ((this.tDano -= dt) <= 0) { this.tDano = 0.6; const n = Math.round(3 + 5 * f); p.hp = Math.max(0, p.hp - n); this.dor = 0.5; this.feriu?.(n, F); }
    } else if (f < 0.05) this.sentiu = false;
  }

  // ---------- bichos ----------
  // Quem vê ou cheira o fogo corre para longe dele, saindo de lado da frente que o vento empurra. A onça também.
  bichos(dt) {
    if ((this.tBicho -= dt) > 0) return; this.tBicho = 0.35;
    if (!this.sim.acesas.size) return;
    const L = [...this.sim.acesas.values()];
    const rumoDe = (d) => {
      let fx = 0, fy = 0, m = 1e9, fogo = null;
      for (const c of L) { const dx = d.x - c.x, dy = d.y - c.y, l = Math.hypot(dx, dy) || 1; if (l < m) { m = l; fogo = c; } if (l < 1100) { const w = c.f / (l * l); fx += (dx / l) * w; fy += (dy / l) * w; } }
      if (!fogo) return null;
      const [vx, vy] = windAt(d.x, d.y, 0), alcance = (d.sp?.presa ? 640 : 520) * (0.6 + 0.4 * Math.min(1, L.length / 25)) * (1 + 0.5 * lim((vx * (d.x - fogo.x) + vy * (d.y - fogo.y)) / (m + 1))); // a fumaça avisa antes quem está a favor do vento
      if (m > alcance) return null;
      const l = Math.hypot(fx, fy) || 1; fx /= l; fy /= l;
      const w = Math.hypot(vx, vy) || 1, frente = Math.max(0, (fx * vx + fy * vy) / w), lado = Math.sign(fx * -vy + fy * vx) || 1; // fugir a favor do vento é correr na frente do fogo
      fx += (-vy / w) * lado * frente * 0.9; fy += (vx / w) * lado * frente * 0.9;
      return { a: Math.atan2(fy, fx), m };
    };
    for (const d of this.dinos.list) {
      if (d.dead || d.sp.cave || d.state === 'leap' || Math.abs((d.z || 0) - this.world.field.H(d.x, d.y)) > 200) continue;
      const r = rumoDe(d); if (!r) continue;
      if (r.m < CEL * 0.9 && this.sim.chamaEm(d.x, d.y) > 0.25 && (d.queimou = (d.queimou || 0) + 1) % 3 === 0) { if (d.damage(4)) continue; d.angry = 0; d.state = 'walk'; } // chamuscado, ele foge: não culpa quem joga
      if (d.sp.grazer || d.sp.presa) { if (d.state !== 'flee' || r.m < 220) d.assusta(r.a, 3.2); }
      else { d.angry = 0; d.medo = Math.max(d.medo || 0, 7); d.ronda = null; d.target = null; d.rumo = r.a; if (d.state !== 'flee' || r.m < 220) d.setState('flee', 3.2); }
    }
    const c = this.capy; if (c && !c.montada && !c.swimming) { const r = rumoDe(c); if (r && r.m < 380 && c.state !== 'flee') { const conf = c.trust, a = r.a + Math.PI; c.scare(c.x + Math.cos(a) * 100, c.y + Math.sin(a) * 100); c.trust = conf; } }
    const H = this.harpia; if (H?.estado === 'pousada' && L.some((q) => Math.hypot(q.x - H.P.x, q.y - H.P.z) < 1300)) H.espera = Math.min(H.espera, 0.4);
  }

  // ---------- salvo ----------
  guarda() { return this.sim.guarda(); }
  volta(d) { this.sim.volta(d); this.horaAntes = null; /* a hora do salvo não é tempo passado */ this.avisado = this.avisouBase = false; this.tudo = true; this.tChama = 0; this.puffs.length = 0; if (this.quentes) this.quentes.length = 0; }
}
const _v = new THREE.Vector3();
export { FOGO };
