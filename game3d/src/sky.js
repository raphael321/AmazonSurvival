import * as THREE from 'three';
import { TEX } from './texturas.js';

// Céu fotográfico (Poly Haven "kloofendal", CC0): meia esfera com nuvens de verdade. A direção do
// sol da foto é a mesma da luz do jogo (48° de altura). O horizonte se dissolve na cor da névoa.
export const SKY = {
  horizon: new THREE.Color('#c0ccc9'), // cor da névoa úmida
  horizonSrgb: new THREE.Vector3(0xc0 / 255, 0xcc / 255, 0xc9 / 255),
  uChuva: { value: 1 }, // 1 = tempo fechado (ver clima.js)
  sunU: 0.5928, // posição do sol na foto (fração da volta)
  sunElev: 48,
};
// azimute do sol no mundo (oeste, um pouco ao norte): define quanto a foto gira
export const SUN_DIR = new THREE.Vector3(-0.985, 0, -0.174).normalize().multiplyScalar(Math.cos((SKY.sunElev * Math.PI) / 180)).setY(Math.sin((SKY.sunElev * Math.PI) / 180));
const GIRO = SKY.sunU - Math.atan2(SUN_DIR.z, SUN_DIR.x) / (Math.PI * 2);

// cor do céu já em sRGB (como na foto) numa direção; usada também no reflexo da água
export const SKY_GLSL = /* glsl */ `
uniform sampler2D uCeu;
uniform vec3 uHorizonte;
uniform float uChuva;
vec3 corDoCeu(vec3 d) {
  float el = clamp(asin(clamp(d.y, -1.0, 1.0)) / 1.5707963, 0.0, 1.0);
  vec2 uv = vec2(atan(d.z, d.x) / 6.2831853 + ${GIRO.toFixed(5)}, 1.0 - el);
  vec3 c = textureLod(uCeu, vec2(uv.x, min(uv.y, 0.985)), 0.0).rgb;
  // tempo fechado: a mesma foto de nuvens, cinza e baixa
  float nuvem = dot(textureLod(uCeu, vec2(uv.x * 2.0, min(uv.y, 0.985)), 0.0).rgb, vec3(0.5, 0.3, 0.2));
  c = mix(c, uHorizonte * mix(vec3(0.90, 0.92, 0.93), vec3(1.12, 1.12, 1.11), smoothstep(0.25, 0.95, nuvem)), uChuva);
  return mix(uHorizonte, c, smoothstep(0.015, 0.19, el));
}`;

const VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww; // sempre no fundo
}`;
const FRAG = /* glsl */ `
#include <common>
${SKY_GLSL}
uniform vec3 uSol;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float s = max(dot(d, uSol), 0.0);
  vec3 c = corDoCeu(d) + vec3(1.0, 0.93, 0.78) * (pow(s, 1400.0) * 0.9 + pow(s, 24.0) * 0.10) * (1.0 - uChuva);
  gl_FragColor = vec4(pow(c, vec3(2.2)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Sky {
  constructor(scene) {
    this.uniforms = { uCeu: { value: TEX.ceu }, uHorizonte: { value: SKY.horizonSrgb }, uChuva: SKY.uChuva, uSol: { value: SUN_DIR } };
    this.mesh = new THREE.Mesh(
      new THREE.SphereGeometry(1, 32, 16),
      new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, side: THREE.BackSide, depthWrite: false, fog: false }),
    );
    this.mesh.scale.setScalar(12000);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 0.5; // depois dos opacos: só pinta os pixels de céu que sobraram
    scene.add(this.mesh);
  }

  update(t, camera) {
    this.mesh.position.copy(camera.position);
  }
}
