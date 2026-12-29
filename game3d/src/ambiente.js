import * as THREE from 'three';
import { SKY_GLSL, SKY } from './sky.js';
import { TEX } from './texturas.js';

// Luz do ambiente por imagem: o céu do momento (nuvens, hora e clima) em HDR, com a mata em volta e
// o chão embaixo, vira o mapa que ilumina e reflete em todo material realista do jogo.
// É refeito quando o céu termina uma versão nova, sempre na mesma textura.

// Onde a luz difusa vem deste mapa, sai a da HemisphereLight, senão o céu iluminaria duas vezes.
// Shader que troca o trecho lights_fragment_maps pelo seu (a mata) continua com a HemisphereLight.
const DIFUSA = 'iblIrradiance += getIBLIrradiance( geometryNormal );';
if (!THREE.ShaderChunk.lights_fragment_maps.includes(DIFUSA)) console.warn('ambiente: trecho da luz por imagem mudou no three');
THREE.ShaderChunk.lights_fragment_maps = THREE.ShaderChunk.lights_fragment_maps.replace(DIFUSA, `${DIFUSA}
		#if ( NUM_HEMI_LIGHTS > 0 )
			irradiance -= getHemisphereLightIrradiance( hemisphereLights[ 0 ], geometryNormal );
		#endif`);

const LARG = 512, ALT = 256;
const CEU_GLSL = /* glsl */ `
${SKY_GLSL}
vec3 ceuEm(vec3 d) { return pow(max(corDoCeu(vec3(d.x, max(d.y, 0.0), d.z)), vec3(0.0)), vec3(2.2)); }`;
const CENA_GLSL = /* glsl */ `
uniform vec3 uChao, uMata, uSolDir, uSolCor;
// deixa o céu com a força e, em boa parte, a cor da HemisphereLight. A média fica na placa, num
// ponto só: trazê-la para o processador parava o jogo
uniform sampler2D uMedia;
uniform vec3 uAlvo;
vec3 acerto() {
  const vec3 L = vec3(0.2126, 0.7152, 0.0722);
  vec3 m = max(texelFetch(uMedia, ivec2(0), 0).rgb, vec3(0.0005));
  return mix(vec3(dot(uAlvo, L) / max(dot(m, L), 0.0005)), uAlvo / m, 0.7);
}
vec3 ambienteEm(vec3 d) {
  vec3 c = ceuEm(d) * acerto();
  // claridade larga em volta do sol; o disco fica de fora, porque quem o faz é a luz direta
  float s = max(dot(d, uSolDir), 0.0);
  c += uSolCor * (0.10 * pow(s, 6.0) + 0.5 * pow(s, 60.0));
  // a mata fecha o horizonte, com o contorno das copas irregular
  float a = atan(d.z, d.x), copa = 0.24 + 0.07 * sin(a * 5.0 + 1.3) + 0.05 * sin(a * 11.0) + 0.03 * sin(a * 23.0 + 0.7);
  c = mix(c, uMata, 0.65 * smoothstep(copa + 0.05, copa - 0.05, d.y));
  c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, 0.45) * vec3(1.0, 1.0, 0.92); // dentro da mata a luz do céu chega coada pelas folhas
  return mix(c, uChao, smoothstep(0.02, -0.10, d.y));
}`;
const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

export class Ambiente {
  constructor(renderer, sky) {
    this.renderer = renderer; this.sky = sky;
    this.pm = new THREE.PMREMGenerator(renderer);
    const u = this.uniforms = { uCeu: { value: TEX.ceu }, uHorizonte: { value: SKY.horizonSrgb }, uChao: { value: new THREE.Color() }, uMata: { value: new THREE.Color() }, uSolDir: { value: new THREE.Vector3(0, 1, 0) }, uSolCor: { value: new THREE.Color() }, uAlvo: { value: new THREE.Color(1, 1, 1) }, uMedia: { value: null } };
    const passe = (frag) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: `varying vec2 vUv;\n${frag}`, uniforms: u, depthTest: false, depthWrite: false });
    this.mMapa = passe(/* glsl */ `
${CEU_GLSL}
${CENA_GLSL}
void main() {
  float a = (vUv.x - 0.5) * 6.2831853, e = (vUv.y - 0.5) * 3.14159265;
  gl_FragColor = vec4(min(ambienteEm(vec3(cos(a) * cos(e), sin(e), sin(a) * cos(e))), vec3(12.0)), 1.0);
}`);
    // média do céu puro que uma superfície virada para cima recebe
    this.mMedia = passe(/* glsl */ `
${CEU_GLSL}
void main() {
  vec3 t = vec3(0.0);
  for (int i = 0; i < 96; i++) {
    float r = (float(i) + 0.5) / 96.0, a = float(i) * 2.39996323;
    t += ceuEm(vec3(sqrt(r) * cos(a), sqrt(1.0 - r), sqrt(r) * sin(a)));
  }
  gl_FragColor = vec4(t / 96.0, 1.0);
}`);
    const alvo = (w, h) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false });
    this.mapa = alvo(LARG, ALT); this.mapa.texture.mapping = THREE.EquirectangularReflectionMapping;
    this.um = alvo(1, 1);
    u.uMedia.value = this.um.texture;
  }

  /** Refaz o mapa com o céu que está pronto. Devolve a textura (sempre a mesma). */
  faz() {
    const R = this.renderer, sombra = R.shadowMap.needsUpdate;
    this.sky.pinta(R, this.mMedia, this.um); // primeiro a média: o mapa a usa
    this.sky.pinta(R, this.mMapa, this.mapa);
    R.shadowMap.needsUpdate = false;
    this.alvo = this.pm.fromEquirectangular(this.mapa.texture, this.alvo || null);
    R.shadowMap.needsUpdate = sombra;
    return this.alvo.texture;
  }
}
