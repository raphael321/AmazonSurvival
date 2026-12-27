import * as THREE from 'three';
import { TEX } from './texturas.js';
import { SKY, SKY_GLSL } from './sky.js';

// Tempo (chuva ou sol). Um só valor move tudo: luz, céu, névoa, chão molhado, folhas e som.
// 'chuva' é o que cai agora; 'molhado' demora a secar.
export const CLIMA = {
  uChuva: SKY.uChuva,
  uMolhado: { value: 1 },
  // imagem do quadro anterior (cor linear + distância no alfa): é o que as poças refletem
  uCena: { value: null },
  uVPAnt: { value: new THREE.Matrix4() },
  uTemCena: { value: 0 },
  uOndasC: { value: null },
};
export const uniformesClima = { ...CLIMA, uCeu: { value: TEX.ceu }, uHorizonte: { value: SKY.horizonSrgb } };

export const CLIMA_GLSL = /* glsl */ `
${SKY_GLSL}
uniform float uMolhado, uTemCena;
uniform sampler2D uCena;
uniform mat4 uVPAnt;
vec3 ceuLinear(vec3 d) { return pow(corDoCeu(d), vec3(2.2)); }
float granulado(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
// anéis das gotas: devolve a inclinação da água em volta de cada pingo
vec2 aneis(vec2 p, float cel, float t) {
  vec2 soma = vec2(0.0), q = p / cel, b = floor(q);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 c = b + vec2(float(i), float(j));
    vec3 h = fract(sin(vec3(dot(c, vec2(127.1, 311.7)), dot(c, vec2(269.5, 183.3)), dot(c, vec2(419.2, 371.9)))) * 43758.5453);
    float fase = t * (0.9 + 0.5 * h.z) + h.z * 7.0, k = fract(fase), n = floor(fase);
    vec2 d = q - c - fract(h.xy + n * vec2(0.754877, 0.569840));
    float r = length(d), x = (r - k * 0.95) * 15.0;
    soma += (d / max(r, 0.02)) * sin(x * 2.2) * exp(-x * x * 0.55) * (1.0 - k) * (1.0 - k);
  }
  return soma;
}
// segue o raio refletido dentro da imagem do quadro anterior. a = quanto achou
vec4 reflexoCena(vec3 P, vec3 R, float gr) {
  if (uTemCena < 0.5) return vec4(0.0);
  float t = 9.0 + 9.0 * gr, ta = 0.0;
  for (int i = 0; i < 20; i++) {
    vec4 c = uVPAnt * vec4(P + R * t, 1.0);
    if (c.w <= 1.0) break;
    vec2 u = c.xy / c.w * 0.5 + 0.5;
    if (u.x < 0.0 || u.x > 1.0 || u.y < 0.0 || u.y > 1.0) break;
    float dz = c.w - textureLod(uCena, u, 0.0).a;
    if (dz > 1.5 + c.w * 0.006) {
      if (dz < (t - ta) * 1.6 + 14.0) {
        float a = ta, b = t;
        for (int k = 0; k < 4; k++) {
          float m = (a + b) * 0.5;
          vec4 q = uVPAnt * vec4(P + R * m, 1.0);
          vec2 v = q.xy / q.w * 0.5 + 0.5;
          if (q.w > textureLod(uCena, v, 0.0).a) { b = m; u = v; } else a = m;
        }
        vec2 e = smoothstep(vec2(0.0), vec2(0.10, 0.06), u) * smoothstep(vec2(0.0), vec2(0.10, 0.06), 1.0 - u);
        return vec4(min(textureLod(uCena, u, 0.0).rgb, vec3(4.0)), e.x * e.y);
      }
    }
    ta = t;
    t *= 1.32;
  }
  return vec4(0.0);
}
// o que há em volta quando a imagem não mostra: copa escura embaixo, céu em cima
vec3 reflexoMata(vec3 R) {
  vec3 ceu = ceuLinear(vec3(R.x, max(R.y, 0.05), R.z));
  return mix(ceu * vec3(0.10, 0.135, 0.085), ceu, smoothstep(0.42, 0.88, R.y));
}`;

// Muda aos poucos de sol para chuva: 'alvo' 1 = chovendo
export class Clima {
  constructor(luz, { hemi, sun, fog, renderer }) {
    this.renderer = renderer;
    this.luz = luz; this.hemi = hemi; this.sun = sun; this.fog = fog;
    this.alvo = 1; this.f = 1; this.molhado = 1;
    this.relampago = 0; this.proximo = 22; this.trovoes = [];
    const c = (a, b) => [new THREE.Color(a), new THREE.Color(b)];
    this.cor = { ceu: c('#c9dcec', '#c4d2d6'), chao: c('#8f8a55', '#7d7a58'), sol: c('#ffedd0', '#dfeaec'), nevoa: c('#c0ccc9', '#93a19c') };
    this.aplica();
  }

  aplica() {
    const f = this.f, L = this.luz, m = (a, b) => a + (b - a) * f, k = this.cor;
    this.hemi.color.lerpColors(k.ceu[0], k.ceu[1], f);
    this.hemi.groundColor.lerpColors(k.chao[0], k.chao[1], f);
    this.sun.color.lerpColors(k.sol[0], k.sol[1], f);
    const r = this.relampago * this.relampago;
    L.hemiBase = m(2.6, 3.0) + r * 2.2;
    L.sunBase = m(4.0, 1.7);
    L.fogBase.lerpColors(k.nevoa[0], k.nevoa[1], f).multiplyScalar(1 + r * 0.5);
    L.fogDensity = m(0.00023, 0.00030);
    SKY.horizon.copy(L.fogBase);
    const s = SKY.horizon.clone().convertLinearToSRGB();
    SKY.horizonSrgb.set(s.r, s.g, s.b);
    this.renderer.toneMappingExposure = m(1.05, 1.62); // a câmera abre no tempo fechado
    CLIMA.uChuva.value = f;
    CLIMA.uMolhado.value = this.molhado;
  }

  /** Devolve a distância (0 a 1) de um trovão que deve soar agora, ou null. */
  update(dt) {
    this.f += Math.sign(this.alvo - this.f) * Math.min(Math.abs(this.alvo - this.f), dt / 7);
    const am = this.f > 0.3 ? 1 : 0; // o chão molha rápido e seca devagar
    this.molhado += (am - this.molhado) * (1 - Math.exp(-dt * (am ? 0.5 : 0.045)));
    this.relampago = Math.max(0, this.relampago - dt * 1.6);
    let som = null;
    if (this.f > 0.8 && (this.proximo -= dt) < 0) {
      this.proximo = 38 + Math.random() * 55;
      const longe = 0.35 + Math.random() * 0.65;
      this.relampago = 0.75 * (1 - longe * 0.7); // um clarão só e suave, nunca piscando
      this.trovoes.push({ t: 1.2 + longe * 4, longe });
    }
    for (const t of this.trovoes) if ((t.t -= dt) <= 0) som = t.longe;
    this.trovoes = this.trovoes.filter((t) => t.t > 0);
    this.aplica();
    return som;
  }
}
