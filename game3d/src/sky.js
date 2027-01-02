import * as THREE from 'three';
import { TEX } from './texturas.js';
import { AR, AR_GLSL } from './nevoa.js';

// Céu calculado: atmosfera (Rayleigh + Mie) e nuvens com volume, iluminadas pelo sol do momento.
// A conta pesada não roda na tela: é feita aos pedaços numa textura panorâmica (uma faixa por
// quadro) e o domo só mistura as duas últimas versões prontas. Um quadro paga ~1/48 do céu.
// A água lê uma cópia menor pela função corDoCeu, com os uniforms uCeu e uHorizonte.
export const SKY = {
  horizon: new THREE.Color('#c0ccc9'), // cor da névoa úmida; o clima muda estes dois no lugar
  horizonSrgb: new THREE.Vector3(0xc0 / 255, 0xcc / 255, 0xc9 / 255),
};
/** Direção da luz principal (sol de dia, lua de noite). Mesmo objeto sempre: leia a cada quadro. */
export const SUN_DIR = new THREE.Vector3(-0.66, 0.743, -0.115).normalize();

const LARG = 3072, ALT = 1024, COLUNAS = 12, LINHAS = 4, FAIXAS = COLUNAS * LINHAS;

const alvo = (w, h) => {
  const t = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  t.texture.wrapS = THREE.RepeatWrapping;
  return t;
};
const reflexo = alvo(1024, 384);
TEX.ceu = reflexo.texture;

// panorama: x = volta completa, y = altura (mais resolução perto do horizonte)
const MAPA = /* glsl */ `
vec2 uvDoCeu(vec3 d) {
  float el = clamp(asin(clamp(d.y, 0.0, 1.0)) / 1.5707963, 0.0, 1.0);
  return vec2(atan(d.z, d.x) / 6.2831853 + 0.5, clamp(pow(el, 0.6666667), 0.001, 0.999));
}`;

// cor do céu já em sRGB numa direção; usada também no reflexo da água
export const SKY_GLSL = /* glsl */ `
uniform sampler2D uCeu;
uniform vec3 uHorizonte;
${MAPA}
vec3 corDoCeu(vec3 d) {
  return mix(uHorizonte, textureLod(uCeu, uvDoCeu(d), 0.0).rgb, smoothstep(0.012, 0.17, d.y));
}`;

const TELA_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

// ---------- ruído 3D que se repete (Perlin + Worley), feito na placa ao abrir ----------
const RUIDO_FRAG = /* glsl */ `
varying vec2 vUv;
uniform float uZ;
vec3 h3(vec3 p) {
  uvec3 q = uvec3(ivec3(p)) * uvec3(1597334673U, 3812015801U, 2798796415U);
  uint n = q.x ^ q.y ^ q.z;
  return vec3(n * uvec3(1597334673U, 3812015801U, 2798796415U)) / 4294967295.0;
}
float worley(vec3 p, float f) {
  p *= f; vec3 i = floor(p), g = fract(p); float m = 1.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 o = vec3(x, y, z), r = o + h3(mod(i + o, f)) - g;
    m = min(m, dot(r, r));
  }
  return 1.0 - sqrt(m);
}
float perlin(vec3 p, float f) {
  p *= f; vec3 i = floor(p), g = fract(p), u = g * g * g * (g * (g * 6.0 - 15.0) + 10.0);
  float v[8];
  for (int k = 0; k < 8; k++) {
    vec3 o = vec3(k & 1, (k >> 1) & 1, (k >> 2) & 1);
    v[k] = dot(h3(mod(i + o, f)) * 2.0 - 1.0, g - o);
  }
  return mix(mix(mix(v[0], v[1], u.x), mix(v[2], v[3], u.x), u.y), mix(mix(v[4], v[5], u.x), mix(v[6], v[7], u.x), u.y), u.z);
}
void main() {
  vec3 p = vec3(vUv, uZ);
  float pf = 0.0, a = 1.0, f = 4.0;
  for (int k = 0; k < 5; k++) { pf += perlin(p, f) * a; a *= 0.5; f *= 2.0; }
  pf = clamp(pf * 0.62 + 0.5, 0.0, 1.0);
  float w1 = worley(p, 4.0) * 0.625 + worley(p, 8.0) * 0.25 + worley(p, 16.0) * 0.125;
  float w2 = worley(p, 8.0) * 0.625 + worley(p, 16.0) * 0.25 + worley(p, 32.0) * 0.125;
  // Perlin inchado por Worley: massa contínua com contorno de couve-flor
  gl_FragColor = vec4(mix(w1, 1.0, pf) * 0.5 + pf * w1 * 0.5, w1, w2, pf);
}`;

// ---------- atmosfera e nuvens (uma faixa do panorama) ----------
const CEU_FRAG = /* glsl */ `
precision highp sampler3D;
varying vec2 vUv;
uniform sampler3D uRuido;
uniform vec3 uSol, uLuzDir, uLuzCor, uAmbAlto, uAmbBaixo;
uniform float uCobertura, uEspessura, uEscuro, uNoiteCeu, uTurvo;
uniform vec3 uDesl;
uniform float uSorteio;
uniform vec3 uTeto; // cor do horizonte, em sRGB

const float RT = 6371e3, RA = 6471e3;
vec2 esfera(vec3 o, vec3 d, float r) {
  float b = dot(o, d), c = dot(o, o) - r * r, h = b * b - c;
  if (h < 0.0) return vec2(1e9, -1e9);
  h = sqrt(h); return vec2(-b - h, -b + h);
}
vec3 atmosfera(vec3 d, vec3 s) {
  vec3 o = vec3(0.0, RT + 200.0, 0.0);
  float fim = esfera(o, d, RA).y, ds = fim / 14.0;
  float mu = dot(d, s), g = 0.76;
  float pR = 0.0596831 * (1.0 + mu * mu);
  float pM = 0.1193662 * ((1.0 - g * g) * (1.0 + mu * mu)) / ((2.0 + g * g) * pow(1.0 + g * g - 2.0 * g * mu, 1.5));
  vec3 bR = vec3(5.5e-6, 13.0e-6, 22.4e-6), tR = vec3(0.0), tM = vec3(0.0);
  float bM = 11e-6 * uTurvo, oR = 0.0, oM = 0.0;
  for (int i = 0; i < 14; i++) {
    vec3 p = o + d * ds * (float(i) + 0.5);
    float h = length(p) - RT, hr = exp(-h / 8000.0) * ds, hm = exp(-h / 1200.0) * ds;
    oR += hr; oM += hm;
    float dj = esfera(p, s, RA).y / 5.0, jR = 0.0, jM = 0.0;
    for (int j = 0; j < 5; j++) {
      float hj = max(0.0, length(p + s * dj * (float(j) + 0.5)) - RT);
      jR += exp(-hj / 8000.0) * dj; jM += exp(-hj / 1200.0) * dj;
    }
    // sombra da Terra suave: o crepúsculo não corta
    float terra = smoothstep(-0.12, 0.02, dot(normalize(p), s));
    vec3 at = exp(-(bR * (oR + jR) + bM * 1.1 * (oM + jM))) * terra;
    tR += hr * at; tM += hm * at;
  }
  return 20.0 * (pR * bR * tR + pM * bM * tM);
}

const float BASE = 1300.0;
float densidade(vec3 p, float h, bool fino) {
  vec3 q = p + uDesl;
  float grande = texture(uRuido, vec3(q.xz * 0.000021, 0.37)).a;
  float cob = clamp(uCobertura + (grande - 0.5) * 1.7 * (1.0 - uCobertura * 0.72), 0.0, 1.0);
  // base chata, topo arredondado; nuvem de tempestade sobe mais
  float perfil = smoothstep(0.0, 0.10, h) * smoothstep(1.0, mix(0.25, 0.72, uEspessura), h);
  float n = texture(uRuido, q * vec3(0.000135, 0.000190, 0.000135)).r;
  float d = clamp((n * perfil - (1.0 - cob) * 0.88) / max(cob, 0.05), 0.0, 1.0) * cob;
  if (d <= 0.0 || !fino) return d;
  float e = texture(uRuido, q * 0.00058).b * 0.62 + texture(uRuido, q * 0.0021).b * 0.38;
  e = mix(1.0 - e, e, clamp(h * 6.0, 0.0, 1.0));
  return clamp((d - e * 0.42 * (1.0 - d)) / (1.0 - e * 0.42), 0.0, 1.0);
}
float hg(float mu, float g) { return 0.0795775 * (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5); }

vec4 nuvens(vec3 d) {
  float esp = mix(1300.0, 4200.0, uEspessura);
  vec3 o = vec3(0.0, RT, 0.0);
  float a = esfera(o, d, RT + BASE).y, b = esfera(o, d, RT + BASE + esp).y;
  if (a > 60000.0) return vec4(0.0);
  b = min(b, a + 14000.0);
  const int N = 60;
  float ds = (b - a) / float(N);
  float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))) + uSorteio);
  float mu = dot(d, uLuzDir), tr = 1.0;
  float fase = mix(hg(mu, 0.72), hg(mu, -0.18), 0.45) + 0.035;
  float sigma = mix(0.026, 0.040, uEscuro);
  vec3 cor = vec3(0.0);
  for (int i = 0; i < N; i++) {
    vec3 p = o + d * (a + ds * (float(i) + 0.15 + 0.7 * j));
    float h = (length(p) - RT - BASE) / esp;
    vec3 q = vec3(p.x, p.y - RT, p.z);
    float den = densidade(q, h, true);
    if (den < 0.002) continue;
    // luz que chega do sol através da própria nuvem
    float od = 0.0, passo = esp * 0.045;
    vec3 l = q;
    for (int k = 0; k < 5; k++) {
      l += uLuzDir * passo;
      od += densidade(l, (l.y - BASE) / esp, k < 2) * passo;
      passo *= 1.7;
    }
    od *= sigma;
    // luz direta mais duas parcelas espalhadas várias vezes dentro da nuvem
    float luz = exp(-od) * fase + exp(-od * 0.28) * 0.055 + exp(-od * 0.07) * 0.022;
    luz *= 1.0 - 0.55 * exp(-den * 9.0);
    // base do temporal: bojos escuros e claros, para o teto fechado não virar uma chapa cinza
    float rel = texture(uRuido, vec3(q.xz * 0.000075, 0.13)).a * 0.6 + texture(uRuido, vec3(q.xz * 0.00026, 0.71)).r * 0.4;
    float bojo = mix(1.0, 0.30 + 1.9 * smoothstep(0.34, 0.72, rel), uEscuro * 0.85 + 0.15);
    vec3 amb = mix(uAmbBaixo * bojo, uAmbAlto, clamp(h * 1.25, 0.0, 1.0)) * mix(0.55, 1.0, h);
    vec3 s = uLuzCor * luz * 12.0 + amb;
    float ab = exp(-den * sigma * ds);
    cor += tr * (1.0 - ab) * s;
    tr *= ab;
    if (tr < 0.01) break;
  }
  float longe = exp(-a / 26000.0);
  return vec4(cor * longe, (1.0 - tr) * longe);
}

void main() {
  float az = (vUv.x - 0.5) * 6.2831853, el = pow(vUv.y, 1.5) * 1.5707963;
  vec3 d = vec3(cos(az) * cos(el), sin(el), sin(az) * cos(el));
  vec3 c = atmosfera(d, uSol) + vec3(0.0070, 0.0098, 0.0150) * uNoiteCeu * (1.5 - d.y);
  c *= mix(vec3(0.86, 1.02, 1.30), vec3(1.0), smoothstep(0.30, 0.05, uSol.y)) * (1.0 - 0.6 * uEscuro); // azul fundo do trópico com sol alto
  // crepúsculo: o sol já se foi do chão, mas ainda acende o alto do ar. Azul fundo em cima, brasa no poente
  float cre = smoothstep(0.05, -0.05, uSol.y) * smoothstep(-0.30, -0.09, uSol.y);
  if (cre > 0.0) {
    float lado = 0.5 + 0.5 * dot(normalize(d.xz + 1e-4), normalize(uSol.xz + 1e-4)), fundo = smoothstep(-0.26, -0.04, uSol.y);
    c += cre * (vec3(0.050, 0.085, 0.190) * (0.55 + 0.45 * (1.0 - d.y)) * mix(0.55, 1.0, fundo)
      + vec3(0.60, 0.235, 0.075) * exp(-d.y * 7.5) * lado * lado * fundo
      + vec3(0.210, 0.105, 0.110) * exp(-d.y * 3.0) * (0.55 + 0.45 * lado) * mix(0.4, 1.0, fundo));
  }
  // cirros altos e ralos
  vec2 cz = d.xz / (d.y + 0.12) * 0.16 + uDesl.xz * 0.000004;
  float ci = texture(uRuido, vec3(cz * vec2(1.0, 0.32), 0.61)).a * texture(uRuido, vec3(cz * vec2(6.3, 1.1), 0.23)).r;
  ci = smoothstep(0.30, 0.66, ci) * 0.17 * smoothstep(0.03, 0.3, d.y) * smoothstep(0.75, 0.55, uCobertura);
  c = mix(c, uLuzCor * 0.75 + uAmbAlto * 0.5, ci);
  vec4 n = nuvens(d);
  c = c * (1.0 - n.a) + n.rgb;
  c = 1.0 - exp(-c * 1.15);
  c = pow(c, vec3(1.0 / 2.2));
  // teto fechado: entre as nuvens e ao longe há mais nuvem, não céu azul
  float cheio = smoothstep(0.70, 0.93, uCobertura), teto = cheio * (1.0 - n.a);
  c = mix(c, vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))) * vec3(0.985, 1.0, 1.005), cheio * 0.75); // nuvem de chuva é cinza, não azul
  float bolsa = texture(uRuido, vec3(cz * 1.6, 0.37)).a * 0.65 + texture(uRuido, vec3(cz * 4.3, 0.71)).a * 0.35; // barriga da nuvem
  float peso = 1.0 - cheio * smoothstep(0.02, 0.35, d.y) * (0.10 + 0.55 * uEscuro) * smoothstep(0.35, 0.62, bolsa);
  c *= mix(1.0, peso, 0.8);
  gl_FragColor = vec4(mix(c, uTeto * (1.0 - 0.38 * d.y) * peso, teto), max(n.a, teto));
}`;

// ---------- domo ----------
const VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww; // sempre no fundo
}`;
const FRAG = /* glsl */ `
uniform vec3 uArSol, uArCor;
${AR_GLSL}
#include <common>
uniform sampler2D uA, uB;
uniform float uMistura, uChuvaCeu, uEstrelas, uClarao, uSolCara, uLuaCara;
uniform vec3 uHorizonte, uSol, uSolTom, uLua, uRaioDir;
varying vec3 vDir;
${MAPA}
// quatro leituras deslocadas meio ponto: desfaz o grão do sorteio sem borrar a nuvem
vec4 le(sampler2D s, vec2 u) {
  const vec2 e = vec2(0.75 / 3072.0, 0.75 / 1024.0);
  return 0.25 * (textureLod(s, u + e * vec2(1.0, 0.35), 0.0) + textureLod(s, u + e * vec2(-0.35, 1.0), 0.0) + textureLod(s, u + e * vec2(-1.0, -0.35), 0.0) + textureLod(s, u + e * vec2(0.35, -1.0), 0.0));
}
float h31(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
void main() {
  vec3 d = normalize(vDir);
  vec2 uv = uvDoCeu(d);
  vec4 t = mix(le(uA, uv), le(uB, uv), uMistura);
  float livre = 1.0 - t.a;
  livre *= livre;
  vec3 c = t.rgb;
  if (uEstrelas > 0.01) {
    vec3 g = d * 190.0, id = floor(g);
    float s = h31(id), r = length(fract(g) - 0.5 - 0.3 * (vec3(h31(id + 7.0), h31(id + 13.0), h31(id + 29.0)) - 0.5));
    c += vec3(0.85, 0.92, 1.0) * step(0.985, s) * smoothstep(0.24, 0.02, r) * fract(s * 517.0) * uEstrelas * livre * smoothstep(0.05, 0.3, d.y);
  }
  float s = max(dot(d, uSol), 0.0);
  c += uSolTom * (smoothstep(0.99988, 0.99996, s) * 2.2 + pow(s, 1800.0) * 0.7) * livre * uSolCara + uSolTom * uSolTom * pow(s, 18.0) * mix(0.34, 0.07, smoothstep(0.0, 0.35, uSol.y)) * uSolCara * (1.0 - 0.6 * t.a);
  // lua: disco com manchas e uma auréola fraca
  float m = dot(d, uLua);
  if (m > 0.99 && uLuaCara > 0.01) {
    vec3 q = (d - uLua) * 90.0;
    float disco = smoothstep(0.99986, 0.99990, m), manchas = 0.78 + 0.22 * sin(q.x * 2.1 + sin(q.y * 3.3)) * cos(q.z * 2.7 + q.y);
    c += (vec3(0.93, 0.94, 0.9) * disco * manchas + vec3(0.35, 0.42, 0.55) * pow(max(m, 0.0), 2600.0) * 0.5) * livre * uLuaCara;
  }
  // clarão: acende a nuvem por dentro em volta do raio
  float perto = max(dot(d, uRaioDir), 0.0);
  c += vec3(0.72, 0.80, 1.0) * uClarao * t.a * (0.18 + 0.72 * pow(perto, 12.0)) * (0.45 + dot(t.rgb, vec3(0.7)));
  // a névoa do horizonte acende em volta do sol baixo
  // (mesma conta da névoa que cobre a mata ao longe)
  vec3 hz = pow(pow(uHorizonte, vec3(2.2)) + uArCor * arFase(dot(d, uArSol)), vec3(1.0 / 2.2));
  // na chuva o ar cheio de água apaga também o céu baixo: sem isso a mata ao longe ficava mais clara que ele
  c = mix(hz, c, smoothstep(0.012, 0.17 + 0.30 * uChuvaCeu, d.y));
  // a cena sai em HDR: o disco do sol passa de 1 para o brilho do pós-processamento
  gl_FragColor = vec4(pow(max(c, vec3(0.0)), vec3(2.2)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const RUIDO_N = 96, RT = 6371e3, BASE = 1300, _d = new THREE.Vector3();
const lim = (x) => Math.min(1, Math.max(0, x));
const sm = (x, a, b) => { const k = lim((x - a) / (b - a)); return k * k * (3 - 2 * k); };

export class Sky {
  constructor(scene) {
    this.a = alvo(LARG, ALT);
    this.b = alvo(LARG, ALT);
    this.c = alvo(LARG, ALT); // em obra
    this.faixa = -1;
    this.encoberto = 0; // quanto a nuvem tapa o sol agora (0 a 1)
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.cena = new THREE.Scene();
    this.cena.add(this.quad);
    this.nuvem = new THREE.ShaderMaterial({
      vertexShader: TELA_VERT, fragmentShader: CEU_FRAG, depthTest: false, depthWrite: false,
      uniforms: {
        uRuido: { value: null }, uSol: { value: new THREE.Vector3(0, 1, 0) }, uLuzDir: { value: new THREE.Vector3(0, 1, 0) }, uLuzCor: { value: new THREE.Color(1, 1, 1) },
        uAmbAlto: { value: new THREE.Color(0.5, 0.6, 0.8) }, uAmbBaixo: { value: new THREE.Color(0.3, 0.35, 0.4) },
        uCobertura: { value: 0.4 }, uEspessura: { value: 0.2 }, uEscuro: { value: 0 }, uNoiteCeu: { value: 0 }, uTurvo: { value: 1 }, uDesl: { value: new THREE.Vector3() }, uSorteio: { value: 0 }, uTeto: { value: SKY.horizonSrgb },
      },
    });
    this.copia = new THREE.ShaderMaterial({
      vertexShader: TELA_VERT, depthTest: false, depthWrite: false, uniforms: { uT: { value: null } },
      fragmentShader: 'varying vec2 vUv; uniform sampler2D uT; void main() { gl_FragColor = textureLod(uT, vUv, 0.0); }',
    });
    this.versao = 0; // sobe a cada céu novo pronto
    this.uniforms = {
      ...AR, uA: { value: this.a.texture }, uB: { value: this.b.texture }, uMistura: { value: 1 }, uChuvaCeu: { value: 0 }, uHorizonte: { value: SKY.horizonSrgb },
      uSol: { value: new THREE.Vector3(0, 1, 0) }, uSolTom: { value: new THREE.Color(1, 0.93, 0.78) }, uSolCara: { value: 1 },
      uLua: { value: new THREE.Vector3(0, -1, 0) }, uLuaCara: { value: 0 }, uEstrelas: { value: 0 }, uClarao: { value: 0 }, uRaioDir: { value: new THREE.Vector3(1, 0, 0) },
    };
    this.mesh = new THREE.Mesh(
      new THREE.SphereGeometry(1, 48, 32),
      new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, side: THREE.BackSide, depthWrite: false, fog: false }),
    );
    this.mesh.scale.setScalar(12000);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 0.5; // depois dos opacos: só pinta os pixels de céu que sobraram
    scene.add(this.mesh);
  }

  // desenha com 'material' em 'rt', sem mexer no estado do jogo
  pinta(renderer, material, rt, camada = 0) {
    this.quad.material = material;
    const antes = renderer.getRenderTarget(), limpa = renderer.autoClear, sombra = renderer.shadowMap.needsUpdate;
    renderer.autoClear = false;
    renderer.shadowMap.needsUpdate = false; // senão a sombra do jogo seria gasta aqui
    renderer.setRenderTarget(rt, camada);
    renderer.render(this.cena, this.cam);
    renderer.setRenderTarget(antes);
    renderer.autoClear = limpa;
    renderer.shadowMap.needsUpdate = sombra;
  }

  fazRuido(renderer) {
    const N = RUIDO_N, rt = new THREE.WebGL3DRenderTarget(N, N, N, { depthBuffer: false });
    const t = rt.texture;
    t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
    t.minFilter = t.magFilter = THREE.LinearFilter;
    const m = new THREE.ShaderMaterial({ vertexShader: TELA_VERT, fragmentShader: RUIDO_FRAG, uniforms: { uZ: { value: 0 } }, depthTest: false, depthWrite: false });
    this.grao = new Uint8Array(N * N * N * 4);
    for (let k = 0; k < N; k++) {
      m.uniforms.uZ.value = (k + 0.5) / N; this.pinta(renderer, m, rt, k);
      // cópia no processador, uma vez só, ao abrir (a camada k ainda está presa no alvo)
      renderer.readRenderTargetPixels(rt, 0, 0, N, N, this.grao.subarray(k * N * N * 4, (k + 1) * N * N * 4));
    }
    m.dispose();
    this.nuvem.uniforms.uRuido.value = t;
  }

  umaFaixa(renderer, k) {
    const w = LARG / COLUNAS, h = ALT / LINHAS, rt = this.c;
    rt.scissorTest = true;
    rt.scissor.set((k % COLUNAS) * w, Math.floor(k / COLUNAS) * h, w, h);
    this.pinta(renderer, this.nuvem, rt);
  }

  // versão nova pronta: vira o destino da mistura e a cópia do reflexo é refeita
  troca(renderer) {
    // grão diferente a cada versão: a mistura das duas o desfaz
    this.nuvem.uniforms.uSorteio.value = (this.nuvem.uniforms.uSorteio.value + 0.5) % 1;
    [this.a, this.b, this.c] = [this.b, this.c, this.a];
    this.uniforms.uA.value = this.a.texture;
    this.uniforms.uB.value = this.b.texture;
    this.copia.uniforms.uT.value = this.b.texture;
    this.pinta(renderer, this.copia, reflexo);
    this.versao++;
    this.medeSol();
  }

  // quanto a nuvem tapa o sol. Calculado no processador com o mesmo ruído: ler o panorama de volta
  // da placa parava o jogo até ela esvaziar a fila
  medeSol() {
    const s = this.nuvem.uniforms.uLuzDir.value;
    if (s.y < 0.02) return;
    let t = 0;
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) t += this.tapa(_d.set(s.x + x * 0.004, s.y, s.z + z * 0.004).normalize());
    this.encoberto = t / 4;
  }

  /** Opacidade da nuvem numa direção: a mesma conta de nuvens() no shader, sem a luz. */
  tapa(d) {
    const u = this.nuvem.uniforms, esp = 1300 + 2900 * u.uEspessura.value, sigma = 0.026 + 0.014 * u.uEscuro.value;
    const fim = (r) => { const b = RT * d.y; return -b + Math.sqrt(b * b - RT * RT + r * r); };
    const a = fim(RT + BASE), N = 60, ds = (Math.min(fim(RT + BASE + esp), a + 14000) - a) / N;
    if (a > 60000) return 0;
    let od = 0;
    for (let i = 0; i < N; i++) {
      const l = a + ds * (i + 0.5), x = d.x * l, y = d.y * l, z = d.z * l;
      od += this.densidade(x, y, z, (Math.hypot(x, y + RT, z) - RT - BASE) / esp) * sigma * ds;
    }
    return (1 - Math.exp(-od)) * Math.exp(-a / 26000);
  }

  // cópia de densidade() do shader: mudou lá, muda aqui
  densidade(x, y, z, h) {
    const u = this.nuvem.uniforms, C = u.uCobertura.value, o = u.uDesl.value;
    x += o.x; y += o.y; z += o.z;
    const cob = lim(C + (this.ruido(x * 0.000021, z * 0.000021, 0.37, 3) - 0.5) * 1.7 * (1 - C * 0.72));
    const perfil = sm(h, 0, 0.10) * sm(h, 1, 0.25 + 0.47 * u.uEspessura.value);
    const d = lim((this.ruido(x * 0.000135, y * 0.000190, z * 0.000135, 0) * perfil - (1 - cob) * 0.88) / Math.max(cob, 0.05)) * cob;
    if (d <= 0) return 0;
    let e = this.ruido(x * 0.00058, y * 0.00058, z * 0.00058, 2) * 0.62 + this.ruido(x * 0.0021, y * 0.0021, z * 0.0021, 2) * 0.38;
    const k = lim(h * 6);
    e = (1 - e) * (1 - k) + e * k;
    return lim((d - e * 0.42 * (1 - d)) / (1 - e * 0.42));
  }

  // leitura do ruído com a mesma mistura entre vizinhos que a placa faz
  ruido(x, y, z, canal) {
    const N = RUIDO_N, R = this.grao;
    x = (x - Math.floor(x)) * N - 0.5; y = (y - Math.floor(y)) * N - 0.5; z = (z - Math.floor(z)) * N - 0.5;
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), fx = x - i, fy = y - j, fz = z - k;
    const x0 = (i + N) % N, x1 = (i + 1) % N, y0 = ((j + N) % N) * N, y1 = ((j + 1) % N) * N, z0 = ((k + N) % N) * N * N, z1 = ((k + 1) % N) * N * N;
    const le = (a) => R[a * 4 + canal];
    const p = (le(x0 + y0 + z0) * (1 - fx) + le(x1 + y0 + z0) * fx) * (1 - fy) + (le(x0 + y1 + z0) * (1 - fx) + le(x1 + y1 + z0) * fx) * fy;
    const q = (le(x0 + y0 + z1) * (1 - fx) + le(x1 + y0 + z1) * fx) * (1 - fy) + (le(x0 + y1 + z1) * (1 - fx) + le(x1 + y1 + z1) * fx) * fy;
    return (p * (1 - fz) + q * fz) / 255;
  }

  /** Refaz o céu inteiro de uma vez (ao abrir ou quando a hora pula). */
  tudo(renderer) {
    if (!this.nuvem.uniforms.uRuido.value) this.fazRuido(renderer);
    for (let v = 0; v < 2; v++) { for (let k = 0; k < FAIXAS; k++) this.umaFaixa(renderer, k); this.troca(renderer); }
    this.faixa = 0;
  }

  /** Um pedaço por quadro. */
  passo(renderer) {
    if (this.faixa < 0) { this.tudo(renderer); return; }
    this.umaFaixa(renderer, this.faixa++);
    this.uniforms.uMistura.value = this.faixa / FAIXAS;
    if (this.faixa >= FAIXAS) { this.faixa = 0; this.troca(renderer); this.uniforms.uMistura.value = 0; }
  }

  update(t, camera) {
    this.mesh.position.copy(camera.position);
  }
}
