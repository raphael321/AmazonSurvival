import * as THREE from 'three';
import { CLIMA, climaUniforms } from './clima.js';
import { cenaAnterior } from './reflexo.js';
import { TEX } from './texturas.js';

// Pós-processamento: a cena sai em HDR numa imagem à parte e daqui vai para a tela com oclusão
// (cantos e pés de planta escurecem), névoa baixa que anda com o vento, brilho suave e acerto de cor.
// A mesma imagem, reduzida e com a distância no alfa, é o que as poças refletem no quadro seguinte.
const VERT = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const passe = (uniforms, fragmentShader, defines = {}) => new THREE.ShaderMaterial({ uniforms, defines, vertexShader: VERT, fragmentShader: 'varying vec2 vUv;\n' + fragmentShader, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
const alvo = (w, h, opts) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, ...opts });
const NIV = 5;

export class Pos {
  constructor(renderer) {
    this.renderer = renderer;
    this.ligado = true;
    this.quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)));
    this.quad.frustumCulled = false;
    this.cam = new THREE.Camera();
    this.w = this.h = 0;
    const u = (v) => ({ value: v });
    this.u = { tCena: u(null), tProf: u(null), uNF: u(new THREE.Vector2()), uInv: u(new THREE.Matrix4()), uCam: u(new THREE.Vector3()), uTan: u(new THREE.Vector2()), uPasso: u(new THREE.Vector2()), uTime: u(0), uChao: u(0), uNevoa: u(new THREE.Color()), uForca: u(1), uVento: u(new THREE.Vector2()), uGruta: u(0), uBaixa: u(0),
      tRed: u(null), tOcl: u(null), tBrilho: u(null), tRuido: u(TEX.chao_musgo), uChuva: climaUniforms.uChuva, tFonte: u(null), uTemOcl: u(1) };
    const U = this.u;
    // reduz pela metade e guarda a distância
    this.mRed = passe({ tCena: U.tCena, tProf: U.tProf, uNF: U.uNF }, `uniform sampler2D tCena, tProf; uniform vec2 uNF;
void main() { float d = texture2D(tProf, vUv).r; gl_FragColor = vec4(min(texture2D(tCena, vUv).rgb, vec3(24.0)), min(uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x)), 30000.0)); }`);
    // R = oclusão, G = névoa baixa acumulada no raio
    this.mOcl = passe({ tRed: U.tRed, uTan: U.uTan, uPasso: U.uPasso, uInv: U.uInv, uCam: U.uCam, uTime: U.uTime, uChao: U.uChao, uVento: U.uVento, tRuido: U.tRuido, uBaixa: U.uBaixa }, /* glsl */ `
uniform sampler2D tRed, tRuido; uniform vec2 uTan, uPasso, uVento; uniform mat4 uInv; uniform vec3 uCam; uniform float uTime, uChao, uBaixa;
vec3 pos(vec2 uv) { float z = textureLod(tRed, uv, 0.0).a; return vec3((uv * 2.0 - 1.0) * uTan * z, -z); }
void main() {
  vec3 P = pos(vUv); float z = -P.z;
  vec3 a = pos(vUv + vec2(uPasso.x, 0.0)) - P, b = P - pos(vUv - vec2(uPasso.x, 0.0)), c = pos(vUv + vec2(0.0, uPasso.y)) - P, d = P - pos(vUv - vec2(0.0, uPasso.y));
  vec3 N = normalize(cross(abs(a.z) < abs(b.z) ? a : b, abs(c.z) < abs(d.z) ? c : d));
  float g = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), oc = 0.0;
  if (z < 2600.0) {
    float R = 46.0 + z * 0.02, raio = min(R / (z * uTan.y) * 0.5, 0.16);
    for (int i = 0; i < 12; i++) {
      float k = (float(i) + g) / 12.0, an = (float(i) + g) * 2.39996;
      vec3 v = pos(vUv + vec2(cos(an) * uTan.y / uTan.x, sin(an)) * raio * sqrt(k)) - P;
      float vv = dot(v, v), vn = dot(v, N) - 0.02 * z * 0.1;
      oc += max(0.0, vn) / sqrt(vv + 4.0) * max(0.0, 1.0 - vv / (R * R));
    }
    oc = 1.0 - clamp(oc / 12.0 * 2.2, 0.0, 0.78) * smoothstep(2600.0, 1500.0, z);
  } else oc = 1.0;
  // névoa rasteira: densa junto ao chão, em bancos que passam devagar
  vec3 dir = (uInv * vec4(P, 0.0)).xyz; float L = length(dir), m = 0.0, fim = min(L, 3600.0); dir /= L;
  for (int i = 0; i < 6; i++) {
    float t0 = (float(i) + g) / 6.0, s = t0 * t0 * fim, ds = 2.0 * t0 * fim / 6.0; vec3 w = uCam + dir * s;
    float r = texture2D(tRuido, w.xz / 2600.0 + uVento * 0.004, 3.0).g * 2.6 + texture2D(tRuido, w.zx / 900.0 - uVento * 0.009, 3.0).g * 1.6;
    m += ds * exp(-max(0.0, w.y - uChao) / 105.0) * smoothstep(0.32, 1.0, r) * smoothstep(160.0, 700.0, s);
  }
  gl_FragColor = vec4(oc, 1.0 - exp(-m * 0.0011 * uBaixa), 0.0, 1.0);
}`);
    this.mLimpa = passe({ tOcl: U.tOcl, tRed: U.tRed, uPasso: U.uPasso }, /* glsl */ `
uniform sampler2D tOcl, tRed; uniform vec2 uPasso;
void main() {
  float z = texture2D(tRed, vUv).a, sw = 0.0; vec2 s = vec2(0.0);
  for (int j = -2; j < 2; j++) for (int i = -2; i < 2; i++) {
    vec2 q = vUv + (vec2(float(i), float(j)) + 0.5) * uPasso; float w = 1.0 / (0.02 + abs(texture2D(tRed, q).a - z) / z * 8.0);
    s += texture2D(tOcl, q).rg * w; sw += w;
  }
  gl_FragColor = vec4(s / sw, 0.0, 1.0);
}`);
    this.uD = { tFonte: u(null), uP: u(new THREE.Vector2()), uLim: u(0) };
    this.mDesce = passe(this.uD, /* glsl */ `
uniform sampler2D tFonte; uniform vec2 uP; uniform float uLim;
void main() {
  vec3 c = texture2D(tFonte, vUv).rgb * 4.0;
  c += texture2D(tFonte, vUv + uP).rgb + texture2D(tFonte, vUv - uP).rgb + texture2D(tFonte, vUv + vec2(uP.x, -uP.y)).rgb + texture2D(tFonte, vUv + vec2(-uP.x, uP.y)).rgb;
  c /= 8.0; float l = max(c.r, max(c.g, c.b));
  gl_FragColor = vec4(uLim > 0.0 ? c * smoothstep(uLim, uLim * 2.5, l) : c, 1.0);
}`);
    this.uS = { tFonte: u(null), tBase: u(null), uP: u(new THREE.Vector2()) };
    this.mSobe = passe(this.uS, /* glsl */ `
uniform sampler2D tFonte, tBase; uniform vec2 uP;
void main() {
  vec3 c = texture2D(tFonte, vUv).rgb * 4.0;
  for (int i = 0; i < 4; i++) { vec2 d = vec2(i < 2 ? 1.0 : -1.0, (i == 0 || i == 2) ? 1.0 : -1.0); c += texture2D(tFonte, vUv + d * uP).rgb * 2.0 + texture2D(tFonte, vUv + vec2(d.x + d.y, d.y - d.x) * uP).rgb; }
  gl_FragColor = vec4(texture2D(tBase, vUv).rgb + c / 16.0, 1.0);
}`);
    this.mFim = passe({ tCena: U.tCena, tRed: U.tRed, tOcl: U.tOcl, tBrilho: U.tBrilho, uNevoa: U.uNevoa, uChuva: U.uChuva, uNoite: climaUniforms.uNoite, uTime: U.uTime, uTemOcl: U.uTemOcl, uGruta: U.uGruta, uP: u(new THREE.Vector2()) }, /* glsl */ `
#include <common>
uniform sampler2D tCena, tRed, tOcl, tBrilho; uniform vec3 uNevoa; uniform float uChuva, uNoite, uTime, uTemOcl, uGruta; uniform vec2 uP;
void main() {
  vec3 c = texture2D(tCena, vUv).rgb;
  // nitidez leve
  vec3 viz = (texture2D(tCena, vUv + vec2(uP.x, 0.0)).rgb + texture2D(tCena, vUv - vec2(uP.x, 0.0)).rgb + texture2D(tCena, vUv + vec2(0.0, uP.y)).rgb + texture2D(tCena, vUv - vec2(0.0, uP.y)).rgb) * 0.25;
  c = max(vec3(0.0), c + clamp((c - viz) * 0.35, -0.08, 0.08));
  float z = texture2D(tRed, vUv).a;
  vec2 o = mix(vec2(1.0, 0.0), texture2D(tOcl, vUv).rg, uTemOcl);
  c *= mix(vec3(1.0), mix(vec3(0.20, 0.22, 0.17), vec3(1.0), o.r), exp(-z * 0.0005));
  c = mix(c, uNevoa, o.g * 0.8 * (1.0 - uGruta));
  c += texture2D(tBrilho, vUv).rgb * mix(0.035, 0.06, uChuva);
  // acerto de cor: sombra fria, luz neutra, verdes menos gritantes na chuva
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, mix(1.04, 0.98, uChuva) * (1.0 - 0.5 * uNoite));
  c *= mix(vec3(1.0), mix(vec3(0.90, 1.0, 1.06), vec3(1.03, 1.0, 0.95), smoothstep(0.0, 0.5, l)), 0.8);
  c = mix(c, c * c * (3.0 - 2.0 * min(c, vec3(1.0))) * 1.05, 0.16 * step(l, 1.0)); // contraste
  vec2 q = vUv - 0.5; c *= 1.0 - dot(q, q) * 0.55;
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 61.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.018;
}`);
  }

  tamanho(w, h, amostras) {
    if (w === this.w && h === this.h && amostras === this.am) return;
    this.w = w; this.h = h; this.am = amostras;
    for (const t of [this.rt, this.red, this.ocl, this.ocl2, ...(this.d || []), ...(this.s || [])]) { t?.depthTexture?.dispose(); t?.dispose(); }
    this.rt = alvo(w, h, { samples: amostras, depthBuffer: true, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
    const m = (k) => [Math.max(1, Math.ceil(w / k)), Math.max(1, Math.ceil(h / k))];
    this.red = alvo(...m(2)); this.ocl = alvo(...m(2)); this.ocl2 = alvo(...m(2));
    this.d = []; this.s = [];
    for (let i = 0; i < NIV; i++) { this.d.push(alvo(...m(4 << i))); if (i < NIV - 1) this.s.push(alvo(...m(4 << i))); }
    cenaAnterior.uTemCena.value = 0;
  }

  desenha(mat, dest) {
    this.quad.material = mat;
    this.renderer.setRenderTarget(dest);
    this.renderer.render(this.quad, this.cam);
  }

  // qualidade: 0 = sem oclusão nem brilho; 1 = tudo
  render(scene, camera, { t, chao, nevoa, vento, gruta, nivel }) {
    const R = this.renderer, U = this.u, buf = R.getDrawingBufferSize(new THREE.Vector2()), rico = nivel >= 2;
    this.tamanho(buf.x, buf.y, nivel >= 3 ? 4 : 2);
    cenaAnterior.uCena.value = this.red.texture;
    R.info.autoReset = false; R.info.reset();
    R.setRenderTarget(this.rt);
    R.render(scene, camera);
    U.tCena.value = this.rt.texture; U.tProf.value = this.rt.depthTexture; U.uNF.value.set(camera.near, camera.far);
    // a imagem reduzida é lida pelas poças durante a cena e reescrita só depois dela
    this.desenha(this.mRed, this.red);
    cenaAnterior.uVPAnt.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    cenaAnterior.uTemCena.value = 1;
    const tan = Math.tan((camera.fov * Math.PI) / 360);
    U.uTan.value.set(tan * camera.aspect, tan); U.uPasso.value.set(1 / this.red.width, 1 / this.red.height);
    U.uInv.value.copy(camera.matrixWorld); U.uCam.value.copy(camera.position);
    U.uTime.value = t; U.uBaixa.value = 0.2 + 0.8 * CLIMA.nevoa; U.uChao.value = chao; U.uNevoa.value.copy(nevoa); U.uGruta.value = gruta;
    U.uVento.value.set(vento.x * t, vento.y * t);
    U.tRed.value = this.red.texture; U.uTemOcl.value = rico ? 1 : 0;
    if (rico) {
      this.desenha(this.mOcl, this.ocl);
      U.tOcl.value = this.ocl.texture;
      this.desenha(this.mLimpa, this.ocl2);
      U.tOcl.value = this.ocl2.texture;
    }
    let f = this.red;
    for (let i = 0; i < NIV; i++) { this.uD.tFonte.value = f.texture; this.uD.uP.value.set(1 / f.width, 1 / f.height); this.uD.uLim.value = i ? 0 : 0.7; this.desenha(this.mDesce, this.d[i]); f = this.d[i]; }
    for (let i = NIV - 2; i >= 0; i--) { this.uS.tFonte.value = f.texture; this.uS.tBase.value = this.d[i].texture; this.uS.uP.value.set(1 / f.width, 1 / f.height); this.desenha(this.mSobe, this.s[i]); f = this.s[i]; }
    U.tBrilho.value = f.texture;
    this.mFim.uniforms.uP.value.set(1 / this.w, 1 / this.h);
    this.desenha(this.mFim, null);
  }
}
