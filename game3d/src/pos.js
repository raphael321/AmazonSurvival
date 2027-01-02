import * as THREE from 'three';
import { CLIMA, climaUniforms } from './clima.js';
import { cenaAnterior } from './reflexo.js';
import { TEX } from './texturas.js';
import { VISTA } from './vista.js';
import { LUZ } from './luz.js';
import { Movimento } from './movimento.js';

// Caminho da imagem até a tela, tudo em HDR:
// cena (câmera tremendo menos de um pixel) → oclusão, sombra de contato, névoa baixa e feixes de sol em
// meia resolução → antisserrilhado temporal (junta os quadros seguindo o movimento) → chuva por cima →
// desfoque de movimento, brilho, exposição que se adapta, curva de cinema e acerto de cor.
const VERT = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const passe = (uniforms, fragmentShader) => new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: 'varying vec2 vUv;\n' + fragmentShader, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
const alvo = (w, h, opts) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, ...opts });
const NIV = 5, CAMADA = 2;
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };

// ajustes do painel
export const imagem = { temporal: true, desfoque: 0.5, feixes: 1, brilho: 1, contraste: 1.72, saturacao: 1.18 };

export class Pos {
  constructor(renderer, sun) {
    this.renderer = renderer;
    this.sun = sun;
    this.mov = new Movimento();
    this.quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)));
    this.quad.frustumCulled = false;
    this.cam = new THREE.Camera();
    this.w = this.h = this.q = 0;
    this.vp = new THREE.Matrix4(); this.vpAnt = new THREE.Matrix4();
    this.exp = [alvo(1, 1), alvo(1, 1)];
    const u = (v) => ({ value: v }), V2 = () => u(new THREE.Vector2());
    const U = (this.u = {
      tCena: u(null), tProf: u(null), tRed: u(null), tOcl: u(null), tMov: u(null), tHist: u(null), tBrilho: u(null), tChuva: u(null), tExp: u(null), tRuido: u(TEX.chao_musgo), tSombra: u(null),
      uNF: V2(), uInv: u(new THREE.Matrix4()), uCam: u(new THREE.Vector3()), uTan: V2(), uPasso: V2(), uP: V2(), uTime: u(0), uQuadro: VISTA.uQuadro, uChao: u(0), uVento: V2(), uBaixa: u(0), uGruta: u(0), uRico: u(1),
      uNevoa: u(new THREE.Color()), uSolV: u(new THREE.Vector3()), uSM: u(new THREE.Matrix4()), uFeixe: u(0), uBoca: VISTA.uBoca, uBocaAlto: VISTA.uBocaAlto, uInvVP: u(new THREE.Matrix4()), uVPAnt: u(new THREE.Matrix4()), uNovo: u(1), uDesf: u(0), uBri: u(1), uCS: V2(), uDt: u(0.016),
      uChuva: climaUniforms.uChuva, uFechado: u(0), uNoite: climaUniforms.uNoite, uSunDir: LUZ.uSunDir, uSunCol: LUZ.uSunCol, uSkyCol: LUZ.uSkyCol,
    });
    const f = (nomes, src) => passe(Object.fromEntries(nomes.split(' ').map((n) => [n, U[n]])), src);
    const LIN = 'float lin(float d) { return min(uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x)), 30000.0); }\n';

    // metade do tamanho, distância no alfa (o mais perto de 4 pontos: folha fina não some)
    this.mRed = f('tCena tProf uNF uP', `uniform sampler2D tCena, tProf; uniform vec2 uNF, uP; ${LIN}
void main() { vec2 e = uP * 0.5; float d = min(min(texture2D(tProf, vUv + e).r, texture2D(tProf, vUv - e).r), min(texture2D(tProf, vUv + vec2(e.x, -e.y)).r, texture2D(tProf, vUv + vec2(-e.x, e.y)).r)); vec3 c = texture2D(tCena, vUv).rgb; if (any(isnan(c)) || any(isinf(c))) c = vec3(0.0); gl_FragColor = vec4(min(c, vec3(24.0)), lin(d)); }`);

    // R oclusão · G névoa baixa · B sombra de contato · A feixes de sol
    this.mOcl = f('tRed tRuido tSombra uTan uPasso uInv uCam uTime uChao uVento uBaixa uQuadro uSolV uSM uSunDir uSunCol uFeixe uBoca uBocaAlto', /* glsl */ `
#include <packing>
uniform sampler2D tRed, tRuido, tSombra; uniform vec2 uTan, uPasso, uVento; uniform mat4 uInv, uSM; uniform vec3 uCam, uSolV, uSunDir, uSunCol; uniform float uTime, uChao, uBaixa, uQuadro, uFeixe, uBocaAlto; uniform vec4 uBoca;
vec3 pos(vec2 uv) { float z = textureLod(tRed, uv, 0.0).a; return vec3((uv * 2.0 - 1.0) * uTan * z, -z); }
void main() {
  vec3 P = pos(vUv); float z = -P.z;
  vec3 a = pos(vUv + vec2(uPasso.x, 0.0)) - P, b = P - pos(vUv - vec2(uPasso.x, 0.0)), c = pos(vUv + vec2(0.0, uPasso.y)) - P, d = P - pos(vUv - vec2(0.0, uPasso.y));
  vec3 N = normalize(cross(abs(a.z) < abs(b.z) ? a : b, abs(c.z) < abs(d.z) ? c : d));
  float g = fract(52.9829189 * fract(dot(gl_FragCoord.xy + uQuadro * 5.588238, vec2(0.06711056, 0.00583715)))), oc = 1.0, contato = 1.0;
  if (z < 2600.0) {
    // dois tamanhos: canto fechado (perto) e massa de folhagem (longe)
    float soma = 0.0, some = smoothstep(2600.0, 1500.0, z);
    for (int i = 0; i < 12; i++) {
      float R = i < 6 ? 26.0 : 105.0 + z * 0.02, raio = min(R / (z * uTan.y) * 0.5, 0.2);
      float k = (float(i < 6 ? i : i - 6) + g) / 6.0, an = (float(i) + g) * 2.39996;
      vec3 v = pos(vUv + vec2(cos(an) * uTan.y / uTan.x, sin(an)) * raio * sqrt(k)) - P;
      float vv = dot(v, v);
      soma += max(0.0, dot(v, N) - 0.003 * z) / sqrt(vv + 2.0) * max(0.0, 1.0 - vv / (R * R));
    }
    oc = 1.0 - clamp(soma / 12.0 * 2.5, 0.0, 0.86) * some;
    // sombra de contato: segue até o sol dentro da imagem, só os últimos palmos
    if (z < 1500.0 && dot(N, uSolV) > 0.0) {
      float ate = 16.0 + z * 0.03;
      for (int i = 0; i < 8; i++) {
        vec3 q = P + N * (0.4 + z * 0.0015) + uSolV * ate * (float(i) + g) / 8.0;
        vec2 uv = q.xy / (-q.z * uTan) * 0.5 + 0.5;
        float dz = -q.z - textureLod(tRed, uv, 0.0).a;
        if (dz > 0.3 + z * 0.001 && dz < 9.0 + z * 0.01) { contato = 0.0; break; }
      }
      contato = mix(1.0, contato, smoothstep(1500.0, 900.0, z));
    }
  }
  vec3 dir = (uInv * vec4(P, 0.0)).xyz; float L = length(dir), m = 0.0, fim = min(L, 3600.0); dir /= L;
  for (int i = 0; i < 6; i++) {
    float t0 = (float(i) + g) / 6.0, s = t0 * t0 * fim, ds = 2.0 * t0 * fim / 6.0; vec3 w = uCam + dir * s;
    float r = texture2D(tRuido, w.xz / 2600.0 + uVento * 0.004, 3.0).g * 2.6 + texture2D(tRuido, w.zx / 900.0 - uVento * 0.009, 3.0).g * 1.6;
    vec2 bg = w.xz - uBoca.xy; float gruta = step(dot(bg, uBoca.zw), 120.0) * step(abs(bg.x * uBoca.w - bg.y * uBoca.z), 300.0) * step(length(bg), 1600.0) * step(w.y, uBocaAlto - 260.0); // a névoa baixa não desce para dentro da caverna
    m += ds * exp(-max(0.0, w.y - uChao) / 105.0) * smoothstep(0.32, 1.0, r) * smoothstep(160.0, 700.0, s) * (1.0 - gruta);
  }
  // feixes: soma a luz do sol que passa entre as copas ao longo do raio (lê o mapa de sombra do jogo)
  float fx = 0.0, aberto = 0.0, visto = 0.001;
  if (uFeixe > 0.001) {
    float ate = min(L, 850.0), ds = ate / 16.0;
    for (int i = 0; i < 16; i++) {
      float s = (float(i) + g) * ds; vec3 w = uCam + dir * s; vec4 q = uSM * vec4(w, 1.0);
      vec2 borda = smoothstep(vec2(0.0), vec2(0.08), q.xy) * smoothstep(vec2(0.0), vec2(0.08), 1.0 - q.xy);
      float luz = step(q.z - 0.002, unpackRGBAToDepth(textureLod(tSombra, q.xy, 0.0)));
      float po = 0.6 + 1.6 * texture2D(tRuido, w.xz / 700.0 + vec2(w.y / 500.0) - uVento * 0.006, 2.0).g;
      // dentro e logo na frente da caverna não há feixe: o breu baixava a média de ar aberto e o buraco acendia inteiro
      vec2 bo = w.xz - uBoca.xy; float fora = max(max(step(320.0, dot(bo, uBoca.zw)), step(300.0, abs(bo.x * uBoca.w - bo.y * uBoca.z))), step(700.0, length(bo)));
      float b = borda.x * borda.y * step(q.z, 1.0) * max(fora, step(uBocaAlto, w.y)); aberto += luz * b; visto += b; // fora do mapa de sombra não se sabe: não soma
      fx += b * luz * ds * po * exp(-max(0.0, w.y - uChao) / 900.0);
    }
    float mu = dot(dir, uSunDir), h = 0.70;
    fx *= uFeixe * max(0.0, (1.0 - h * h) / pow(1.0 + h * h - 2.0 * h * mu, 1.5) * 0.25 - 0.10) * 0.00055; // só na direção do sol: de costas para ele, feixe vira véu
    aberto /= visto;
    fx *= 6.0 * max(0.0, aberto - 0.12) * (1.0 - aberto) * (1.0 - aberto); // ar todo iluminado já é a névoa (nevoa.js): aqui só o desenho das frestas
    float teto = 0.10 / max(0.4, dot(uSunCol, vec3(0.333)));
    fx = teto * (1.0 - exp(-fx / teto));
  }
  gl_FragColor = vec4(oc, 1.0 - exp(-m * 0.0007 * uBaixa), contato, fx);
}`);
    this.mLimpa = f('tOcl tRed uPasso', /* glsl */ `
uniform sampler2D tOcl, tRed; uniform vec2 uPasso;
void main() {
  float z = texture2D(tRed, vUv).a, sw = 0.0; vec4 s = vec4(0.0);
  for (int j = -2; j < 2; j++) for (int i = -2; i < 2; i++) {
    vec2 q = vUv + (vec2(float(i), float(j)) + 0.5) * uPasso; float w = 1.0 / (0.02 + abs(texture2D(tRed, q).a - z) / z * 10.0);
    s += texture2D(tOcl, q) * w; sw += w;
  }
  gl_FragColor = s / sw;
}`);
    // aplica luz e ar sobre a cena
    this.mLuz = f('tCena tProf tRed tOcl uNF uPasso uNevoa uGruta uRico uSunCol uSkyCol', /* glsl */ `
uniform sampler2D tCena, tProf, tRed, tOcl; uniform vec2 uNF, uPasso; uniform vec3 uNevoa, uSunCol, uSkyCol; uniform float uGruta, uRico; ${LIN}
void main() {
  vec3 c = texture2D(tCena, vUv).rgb;
  if (any(isnan(c)) || any(isinf(c))) c = vec3(0.0); // um pixel inválido não pode entrar no histórico: ele se espalha
  c = clamp(c, 0.0, 40.0);
  if (uRico > 0.5) {
    float z = lin(texture2D(tProf, vUv).r), sw = 0.0; vec4 o = vec4(0.0);
    // sobe da meia resolução respeitando a borda dos objetos
    for (int i = 0; i < 4; i++) { vec2 q = vUv + (vec2(float(i & 1), float(i >> 1)) - 0.5) * uPasso; float w = 1.0 / (0.01 + abs(texture2D(tRed, q).a - z) / z * 12.0); o += texture2D(tOcl, q) * w; sw += w; }
    o /= sw;
    // feixe é o que destaca do ar em volta: tira a média larga, senão a claridade igual vira véu
    float larga = 0.0; for (int i = 0; i < 8; i++) { float a = float(i) * 2.39996; larga += texture2D(tOcl, vUv + vec2(cos(a) * 0.5625, sin(a)) * (0.05 + 0.02 * float(i))).a; }
    o.a = max(0.0, o.a - larga / 8.0 * 0.95) * 1.5;
    float ar = exp(-z * 0.0005), solar = dot(uSunCol, vec3(0.33)); solar = solar / (solar + dot(uSkyCol, vec3(0.45)) + 0.01);
    vec3 alb = c / (0.35 + dot(c, vec3(0.333)));
    // oclusão com rebote: canto escurece puxando para a cor do próprio material
    vec3 oc = mix(max(vec3(o.r), vec3(o.r) * (0.55 + 0.75 * alb) * (1.0 - o.r) + o.r * o.r), vec3(1.0), 0.06);
    c *= mix(vec3(1.0), min(oc, vec3(1.0)), ar);
    c *= mix(1.0, mix(1.0 - 0.75 * solar, 1.0, o.b), ar);
    c = mix(c, uNevoa, o.g * 0.8 * (1.0 - uGruta));
    c += uSunCol * o.a * (1.0 - uGruta);
  }
  gl_FragColor = vec4(c, 1.0);
}`);
    // junta com os quadros anteriores
    this.mTemp = f('tCena tProf tMov tHist uP uInvVP uVPAnt uNovo', /* glsl */ `
uniform sampler2D tCena, tProf, tMov, tHist; uniform vec2 uP; uniform mat4 uInvVP, uVPAnt; uniform float uNovo;
vec3 ida(vec3 c) { c /= 1.0 + max(c.r, max(c.g, c.b)); return vec3(dot(c, vec3(0.25, 0.5, 0.25)), dot(c, vec3(0.5, 0.0, -0.5)), dot(c, vec3(-0.25, 0.5, -0.25))); }
vec3 volta(vec3 y) { vec3 c = vec3(y.x + y.y - y.z, y.x + y.z, y.x - y.y - y.z); return max(vec3(0.0), c / max(1e-3, 1.0 - max(c.r, max(c.g, c.b)))); }
vec3 historia(vec2 uv) {
  vec2 t = 1.0 / uP, p = uv * t, c = floor(p - 0.5) + 0.5, f = p - c, w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f), w12 = w1 + w2;
  vec2 a = (c - 1.0) * uP, b = (c + w2 / w12) * uP, d = (c + 2.0) * uP;
  vec4 s = vec4(texture2D(tHist, vec2(b.x, a.y)).rgb, 1.0) * (w12.x * w0.y) + vec4(texture2D(tHist, vec2(a.x, b.y)).rgb, 1.0) * (w0.x * w12.y) + vec4(texture2D(tHist, b).rgb, 1.0) * (w12.x * w12.y) + vec4(texture2D(tHist, vec2(d.x, b.y)).rgb, 1.0) * (w3.x * w12.y) + vec4(texture2D(tHist, vec2(b.x, d.y)).rgb, 1.0) * (w12.x * w3.y);
  vec3 r = s.rgb / s.a;
  return any(isnan(r)) || any(isinf(r)) ? vec3(0.0) : clamp(r, 0.0, 64.0);
}
void main() {
  vec3 m1 = vec3(0.0), m2 = vec3(0.0), cor = vec3(0.0); float perto = 2.0; vec2 up = vUv;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 q = vUv + vec2(float(i), float(j)) * uP; vec3 c = ida(texture2D(tCena, q).rgb);
    m1 += c; m2 += c * c; if (i == 0 && j == 0) cor = c;
    float d = texture2D(tProf, q).r; if (d < perto) { perto = d; up = q; }
  }
  vec4 mv = texture2D(tMov, up); vec2 v;
  if (mv.a > 0.5) v = mv.xy;
  else { vec4 w = uInvVP * vec4(vec3(up, perto) * 2.0 - 1.0, 1.0); vec4 a = uVPAnt * vec4(w.xyz / w.w, 1.0); v = up - (a.xy / a.w * 0.5 + 0.5); }
  vec2 h = vUv - v; float anda = length(v / uP);
  m1 /= 9.0; vec3 des = sqrt(max(vec3(0.0), m2 / 9.0 - m1 * m1)) * mix(1.25, 0.9, clamp(anda / 12.0, 0.0, 1.0)) + 0.0001 + 0.008 * m1.x; // folga proporcional: fixa, no escuro ela deixava rastro
  vec3 ant = ida(historia(h)), dif = ant - m1, r = abs(dif / des); float k = max(r.x, max(r.y, r.z));
  if (k > 1.0) ant = m1 + dif / k;
  float a = mix(0.07, 0.16, clamp(anda / 20.0, 0.0, 1.0));
  if (h.x < 0.0 || h.y < 0.0 || h.x > 1.0 || h.y > 1.0) a = 1.0;
  gl_FragColor = vec4(volta(mix(ant, cor, max(a, uNovo))), anda);
}`);
    this.uD = { tFonte: u(null), tFogo: u(null), uP: u(new THREE.Vector2()), uLim: u(0) };
    this.mDesce = passe(this.uD, /* glsl */ `
uniform sampler2D tFonte, tFogo; uniform vec2 uP; uniform float uLim;
void main() {
  vec3 c = vec3(0.0); float sw = 0.0;
  for (int i = 0; i < 5; i++) { vec2 d = i == 0 ? vec2(0.0) : vec2(i < 3 ? 1.0 : -1.0, (i & 1) == 1 ? 1.0 : -1.0); vec3 s = min(texture2D(tFonte, vUv + d * uP).rgb + (uLim > 0.0 ? texture2D(tFogo, vUv + d * uP).rgb : vec3(0.0)), vec3(30.0)); /* a chama também brilha */ float w = (i == 0 ? 4.0 : 1.0) / (uLim > 0.0 ? 1.0 + max(s.r, max(s.g, s.b)) : 1.0); c += s * w; sw += w; }
  gl_FragColor = vec4(c / sw, 1.0);
}`);
    this.uS = { tFonte: u(null), tBase: u(null), uP: u(new THREE.Vector2()) };
    this.mSobe = passe(this.uS, /* glsl */ `
uniform sampler2D tFonte, tBase; uniform vec2 uP;
void main() {
  vec3 c = texture2D(tFonte, vUv).rgb * 4.0;
  for (int i = 0; i < 4; i++) { vec2 d = vec2(i < 2 ? 1.0 : -1.0, (i == 0 || i == 2) ? 1.0 : -1.0); c += texture2D(tFonte, vUv + d * uP).rgb + texture2D(tFonte, vUv + (i < 2 ? vec2(d.x * 1.4, 0.0) : vec2(0.0, d.y * 1.4)) * (i == 0 || i == 2 ? 1.0 : -1.0) * uP).rgb * 2.0; }
  gl_FragColor = vec4(mix(texture2D(tBase, vUv).rgb, c / 16.0, 0.62), 1.0);
}`);
    // o olho se acostuma: média da luz (o meio da tela pesa mais), clareia devagar e escurece depressa
    this.mExp = f('tBrilho tExp uDt uNovo', /* glsl */ `
uniform sampler2D tBrilho, tExp; uniform float uDt, uNovo;
void main() {
  // duas voltas: a média geral e depois outra em que o que está acima dela pesa menos, para o céu ao
  // fundo não escurecer a mata. Só depende da imagem de agora: sem realimentação, não deriva com o tempo
  float l = 0.0, a = texture2D(tExp, vec2(0.5)).r;
  for (int k = 0; k < 2; k++) {
    float s = 0.0, sw = 0.0;
    for (int j = 0; j < 8; j++) for (int i = 0; i < 12; i++) {
      vec2 q = (vec2(float(i), float(j)) + 0.5) / vec2(12.0, 8.0);
      float v = max(1e-4, dot(texture2D(tBrilho, q).rgb, vec3(0.2126, 0.7152, 0.0722))), w = exp(-dot(q - vec2(0.5, 0.34), q - vec2(0.5, 0.34)) * 5.0);
      if (k > 0) w /= 1.0 + v / exp(l);
      s += log(v) * w; sw += w;
    }
    l = s / sw;
  }
  if (isnan(a) || isinf(a)) a = l;
  gl_FragColor = vec4(mix(a, l, uNovo > 0.5 ? 1.0 : 1.0 - exp(-uDt * (l > a ? 2.6 : 1.1))), 0.0, 0.0, 1.0);
}`);
    this.mFim = f('tCena tProf tMov tBrilho tChuva tExp uP uInvVP uVPAnt uDesf uBri uCS uChuva uFechado uNoite uTime uGruta', /* glsl */ `
#include <common>
uniform sampler2D tCena, tProf, tMov, tBrilho, tChuva, tExp; uniform vec2 uP, uCS; uniform mat4 uInvVP, uVPAnt; uniform float uDesf, uBri, uChuva, uFechado, uNoite, uTime, uGruta;
void main() {
  vec3 c = texture2D(tCena, vUv).rgb;
  vec4 mv = texture2D(tMov, vUv); vec2 v;
  if (mv.a > 0.5) v = mv.xy;
  else { vec4 w = uInvVP * vec4(vec3(vUv, texture2D(tProf, vUv).r) * 2.0 - 1.0, 1.0), a = uVPAnt * vec4(w.xyz / w.w, 1.0); v = vUv - (a.xy / a.w * 0.5 + 0.5); }
  v *= uDesf; float px = length(v / uP); v *= min(1.0, 26.0 / max(px, 1e-3));
  if (px > 1.5) {
    float g = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); vec3 s = c; float sw = 1.0;
    // quem está parado na tela (o personagem) não mancha o fundo que passa
    for (int i = 0; i < 9; i++) { vec2 q = vUv + v * ((float(i) + g) / 9.0 - 0.5); float w = (texture2D(tMov, q).a > 0.5) == (mv.a > 0.5) ? 1.0 : 0.0; s += texture2D(tCena, q).rgb * w; sw += w; }
    c = s / sw;
  } else {
    vec3 n = texture2D(tCena, vUv + vec2(uP.x, 0.0)).rgb, o = texture2D(tCena, vUv - vec2(uP.x, 0.0)).rgb, r = texture2D(tCena, vUv + vec2(0.0, uP.y)).rgb, t = texture2D(tCena, vUv - vec2(0.0, uP.y)).rgb;
    vec3 mi = min(c, min(min(n, o), min(r, t))), ma = max(c, max(max(n, o), max(r, t)));
    // nitidez que respeita o contraste em volta: não cria halo
    vec3 k = sqrt(clamp(min(mi, 2.0 - ma) / max(ma, 1e-3), 0.0, 1.0)) * -0.16;
    c = max(vec3(0.0), (c + (n + o + r + t) * k) / (1.0 + 4.0 * k));
  }
  float media = exp(texture2D(tExp, vec2(0.5)).r);
  // abre a sombra onde a vizinhança toda é escura e segura o céu: o detalhe fica, o clima também
  float volta = dot(texture2D(tBrilho, vUv).rgb, vec3(0.2126, 0.7152, 0.0722));
  c *= clamp(pow((media + 0.002) / (volta + 0.002), 0.17), 0.84, 1.7);
  vec2 mp = uP * 0.5; // média dos vizinhos: esta camada não passa pelo temporal e a borda saía em degraus
  vec4 ch = 0.25 * (texture2D(tChuva, vUv + mp) + texture2D(tChuva, vUv - mp) + texture2D(tChuva, vUv + vec2(mp.x, -mp.y)) + texture2D(tChuva, vUv + vec2(-mp.x, mp.y)));
  c = c * (1.0 - clamp(ch.a, 0.0, 1.0)) + ch.rgb;
  c = mix(c, texture2D(tBrilho, vUv).rgb, clamp(uBri * mix(0.045, 0.075, uChuva), 0.0, 0.4)); // luz que vaza na lente
  c *= clamp(pow(mix(0.075, 0.040, uNoite) * mix(1.0, mix(1.3 - 0.6 * smoothstep(0.6, 1.0, uChuva), 1.35, uNoite), uFechado) / max(media, 1e-3), 0.72), 0.35, 7.0);
  vec2 q = vUv - 0.5; c *= 1.0 - dot(q, q) * 0.62;
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  // acabamento já na escala da tela: contraste em volta do cinza médio, sombra fria e luz morna
  vec3 e = pow(clamp(gl_FragColor.rgb, 0.0, 1.0), vec3(0.4545));
  e = pow(e, vec3(uCS.x)); // a curva AgX entrega o preto levantado: aqui ele volta ao lugar, sem cortar detalhe
  e = max(vec3(0.0), e - 0.018) / 0.982;
  float l = dot(e, vec3(0.3, 0.59, 0.11)), sat = max(e.r, max(e.g, e.b)) - min(e.r, min(e.g, e.b));
  // de noite o olho perde a cor do que está na sombra fria; a luz do fogo continua laranja
  float verde = smoothstep(0.02, 0.2, e.g - max(e.r, e.b));
  e = mix(vec3(l), e, uCS.y * (1.0 - 0.28 * verde) * (1.0 - 0.45 * uNoite * (1.0 - 0.7 * smoothstep(0.04, 0.20, e.r - e.b))) * (1.0 - 0.10 * uChuva));
  { // curva final: o meio-tom assenta e a luz do sol abre, com ombro macio para a nuvem e a espuma não estourarem
    float x = max(1e-4, dot(e, vec3(0.3, 0.59, 0.11))), alto = 1.75 * x * sqrt(x);
    alto = alto < 0.6 ? alto : 0.6 + 0.36 * (1.0 - exp(-(alto - 0.6) / 0.36));
    float y = mix(x, mix(x * 0.97, alto, smoothstep(0.10, 0.34, x)), 1.0 - 0.75 * uNoite);
    e = mix(vec3(y), e * (y / x), y > x ? 0.90 : 1.0);
  }
  e *= mix(vec3(0.95, 1.0, 1.03), vec3(1.025, 1.0, 0.955), smoothstep(0.08, 0.6, l));
  e.r += 0.012 * verde * l;
  e += (fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 61.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.022 * (1.0 - l);
  gl_FragColor = vec4(e, 1.0);
}`);
  }

  ajusta() {
    const b = this.renderer.getDrawingBufferSize(this._b ||= new THREE.Vector2());
    this.tamanho(b.x, b.y);
    return this.rt;
  }

  tamanho(w, h) {
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h;
    this.rt?.depthTexture?.dispose();
    for (const t of [this.rt, this.luz, this.movRT, this.chuvaRT, this.red, this.ocl, this.ocl2, this.refl, ...(this.hist || []), ...(this.d || []), ...(this.s || [])]) t?.dispose();
    const depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    // as três imagens cheias dividem a mesma profundidade: corpo e chuva somem atrás do que está na frente
    this.rt = alvo(w, h, { depthBuffer: true, depthTexture });
    this.movRT = alvo(w, h, { depthBuffer: true, depthTexture, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.chuvaRT = alvo(w, h, { depthBuffer: true, depthTexture });
    this.luz = alvo(w, h); this.hist = [alvo(w, h), alvo(w, h)];
    const m = (k) => [Math.max(1, Math.ceil(w / k)), Math.max(1, Math.ceil(h / k))];
    this.red = alvo(...m(2)); this.ocl = alvo(...m(2)); this.ocl2 = alvo(...m(2)); this.refl = alvo(...m(2));
    this.d = []; this.s = [];
    for (let i = 0; i < NIV; i++) { this.d.push(alvo(...m(4 << i))); if (i < NIV - 1) this.s.push(alvo(...m(4 << i))); }
    cenaAnterior.uTemCena.value = 0;
    this.novo = true;
  }

  /** Para a abertura: [cena, câmera, alvo] de cada passe, para os shaders deles serem pedidos junto com os da mata. */
  passes(camera) {
    const cheias = new THREE.Scene(), fim = new THREE.Scene();
    for (const m of Object.values(this)) if (m?.isShaderMaterial) (m === this.mFim ? fim : cheias).add(new THREE.Mesh(this.quad.geometry, m));
    return [[cheias, this.cam, this.luz], [this.mov.cena, camera, this.movRT], [fim, this.cam, null]];
  }

  desenha(mat, dest) {
    this.quad.material = mat;
    this.renderer.setRenderTarget(dest);
    this.renderer.render(this.quad, this.cam);
  }

  render(scene, camera, { dt, t, chao, nevoa, vento, gruta, nivel }) {
    const R = this.renderer, U = this.u, rico = nivel >= 1;
    this.ajusta();
    R.info.autoReset = false; R.info.reset();
    const P = camera.projectionMatrix.elements, i = (this.q = (this.q + 1) % 4096), temp = imagem.temporal;
    this.vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    // corte de câmera (nascer, trocar de lugar): começa de novo em vez de arrastar a imagem antiga
    if (this.pAnt && this.pAnt.distanceTo(camera.position) > 400) this.novo = true;
    (this.pAnt ||= new THREE.Vector3()).copy(camera.position);
    if (this.novo) this.vpAnt.copy(this.vp);
    U.uInvVP.value.copy(this.vp).invert(); U.uVPAnt.value.copy(this.vpAnt); U.uNovo.value = this.novo || !temp ? 1 : 0;
    U.uQuadro.value = temp ? i % 64 : 0; U.uTime.value = t; U.uDt.value = dt;

    // ---- cena, com a câmera deslocada uma fração de pixel ----
    cenaAnterior.uCena.value = this.refl.texture;
    const p8 = P[8], p9 = P[9], masc = camera.layers.mask;
    if (temp) { P[8] += ((halton((i % 16) + 1, 2) - 0.5) * 2) / this.w; P[9] += ((halton((i % 16) + 1, 3) - 0.5) * 2) / this.h; camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); }
    camera.layers.disable(CAMADA);
    R.setRenderTarget(this.rt);
    R.render(scene, camera);

    // ---- quanto cada corpo andou ----
    const fundo = scene.background, limpa = R.autoClear, limpaZ = R.autoClearDepth, cor = R.getClearColor(this._c ||= new THREE.Color()), alfa = R.getClearAlpha();
    R.setClearColor(0, 0); R.autoClear = true; R.autoClearDepth = false;
    this.mov.uVP.value.copy(this.vp); this.mov.uVPAnt.value.copy(this.vpAnt);
    this.mov.prepara(scene, camera);
    R.setRenderTarget(this.movRT);
    R.render(this.mov.cena, camera);
    this.mov.guarda();
    // ---- chuva e fumaça: fora do temporal, por isso sem o deslocamento da câmera (senão tremem) ----
    P[8] = p8; P[9] = p9; camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    scene.background = null;
    camera.layers.mask = 1 << CAMADA;
    // as luzes entram também nesta passada: sem elas o three via outra iluminação e refazia a chave de todos os materiais, duas vezes por quadro
    if (i % 60 === 1) scene.traverse((o) => { if (o.isLight) o.layers.enable(CAMADA); });
    const anda = scene.matrixWorldAutoUpdate; scene.matrixWorldAutoUpdate = false; // as posições já foram calculadas neste quadro
    R.setRenderTarget(this.chuvaRT);
    R.render(scene, camera);
    scene.matrixWorldAutoUpdate = anda;
    camera.layers.mask = masc; scene.background = fundo;
    R.setClearColor(cor, alfa); R.autoClear = limpa; R.autoClearDepth = limpaZ;

    // ---- luz e ar ----
    U.tCena.value = this.rt.texture; U.tProf.value = this.rt.depthTexture; U.tMov.value = this.movRT.texture; U.tChuva.value = this.chuvaRT.texture;
    U.uNF.value.set(camera.near, camera.far); U.uP.value.set(1 / this.w, 1 / this.h); U.uPasso.value.set(1 / this.red.width, 1 / this.red.height);
    const tan = Math.tan((camera.fov * Math.PI) / 360), S = this.sun.shadow;
    U.uTan.value.set(tan * camera.aspect, tan); U.uInv.value.copy(camera.matrixWorld); U.uCam.value.copy(camera.position);
    U.uChao.value = chao; U.uNevoa.value.copy(nevoa); U.uGruta.value = gruta; U.uBaixa.value = 0.2 + 0.8 * CLIMA.nevoa; U.uVento.value.set(vento.x * t, vento.y * t);
    U.uSolV.value.copy(LUZ.uSunDir.value).transformDirection(camera.matrixWorldInverse);
    U.tSombra.value = S.map ? S.map.texture : null; U.uSM.value.copy(S.matrix);
    U.uFeixe.value = S.map && gruta < 0.5 ? imagem.feixes * (0.55 + 1.1 * Math.max(CLIMA.nevoa, 0.6 * CLIMA.molhado)) * (1 - CLIMA.noite) * (0.35 + 0.65 * THREE.MathUtils.smoothstep(LUZ.uSunDir.value.y, 0.12, 0.42)) : 0; // a lua não faz feixe; com o sol rente, feixe forte vira fumaça laranja
    U.uFechado.value = Math.min(1, Math.max(0, (CLIMA.nuvens - 0.7) / 0.25)) * (0.5 + 0.5 * CLIMA.chuva);
    U.uRico.value = rico ? 1 : 0;
    this.desenha(this.mRed, this.red); U.tRed.value = this.red.texture;
    if (rico) {
      this.desenha(this.mOcl, this.ocl); U.tOcl.value = this.ocl.texture;
      this.desenha(this.mLimpa, this.ocl2); U.tOcl.value = this.ocl2.texture;
    }
    this.desenha(this.mLuz, this.luz);

    // ---- temporal ----
    U.tCena.value = this.luz.texture; U.tHist.value = this.hist[0].texture;
    this.desenha(this.mTemp, this.hist[1]);
    this.hist.reverse(); // [0] = a mais nova
    U.tCena.value = this.hist[0].texture;
    this.desenha(this.mRed, this.refl); // o que poças e rio refletem no próximo quadro
    cenaAnterior.uVPAnt.value.copy(this.vp); cenaAnterior.uTemCena.value = 1;

    // ---- brilho e exposição ----
    let f = this.refl;
    this.uD.tFogo.value = this.chuvaRT.texture;
    for (let k = 0; k < NIV; k++) { this.uD.tFonte.value = f.texture; this.uD.uP.value.set(1 / f.width, 1 / f.height); this.uD.uLim.value = k ? 0 : 1; this.desenha(this.mDesce, this.d[k]); f = this.d[k]; }
    U.tBrilho.value = this.d[NIV - 1].texture; U.tExp.value = this.exp[0].texture; U.uNovo.value = this.novo ? 1 : 0;
    this.desenha(this.mExp, this.exp[1]); this.exp.reverse(); U.tExp.value = this.exp[0].texture;
    for (let k = NIV - 2; k >= 0; k--) { this.uS.tFonte.value = f.texture; this.uS.tBase.value = this.d[k].texture; this.uS.uP.value.set(1 / f.width, 1 / f.height); this.desenha(this.mSobe, this.s[k]); f = this.s[k]; }
    U.tBrilho.value = f.texture;

    // ---- tela ---- (o rastro vale para um obturador fixo, não para o tempo do quadro)
    U.uDesf.value = this.novo ? 0 : imagem.desfoque * Math.min(1.5, 1 / 60 / Math.max(dt, 0.004)); U.uBri.value = imagem.brilho; U.uCS.value.set(imagem.contraste, imagem.saturacao);
    this.desenha(this.mFim, null);
    this.vpAnt.copy(this.vp);
    this.novo = false;
  }
}
