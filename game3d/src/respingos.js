import * as THREE from 'three';
import { LUZ, LUZ_GLSL } from './luz.js';
import { RIO } from './nivel.js';

// Gotas no ar: nascem com posição e velocidade e a placa de vídeo faz a parábola sozinha.
const N = 1100;

export class Respingos {
  constructor(scene) {
    this.i = 0;
    this.t = 0;
    const g = (this.g = new THREE.BufferGeometry());
    this.p = new THREE.BufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.v = new THREE.BufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.n = new THREE.BufferAttribute(new Float32Array(N * 2).fill(-99), 2).setUsage(THREE.DynamicDrawUsage); // nascimento, tamanho
    g.setAttribute('position', this.p); g.setAttribute('aV', this.v); g.setAttribute('aN', this.n);
    this.u = { uT: { value: 0 }, uAlt: { value: 900 }, uNivel: RIO.u, ...LUZ, ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog) };
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: true, uniforms: this.u,
      vertexShader: /* glsl */ `
#include <common>
#include <fog_pars_vertex>
attribute vec3 aV; attribute vec2 aN;
uniform float uT, uAlt, uNivel;
varying float vA; varying vec2 vDir;
void main() {
  float t = uT - aN.x;
  vec3 p = position + aV * t - vec3(0.0, 290.0, 0.0) * t * t;
  vec4 mvPosition = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  float vivo = step(0.0, t) * step(uNivel - 1.0, p.y) * step(t, 2.0);
  vA = vivo;
  vec3 v = mat3(viewMatrix) * (aV - vec3(0.0, 580.0, 0.0) * t);
  vDir = v.xy / max(1.0, length(v)); // gota rápida estica no sentido do movimento
  gl_PointSize = vivo * clamp(aN.y * uAlt / max(1.0, -mvPosition.z), 1.5, 60.0);
  if (vivo < 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  #include <fog_vertex>
}`,
      fragmentShader: /* glsl */ `
#include <common>
#include <fog_pars_fragment>
${LUZ_GLSL}
varying float vA; varying vec2 vDir;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0; q.y = -q.y;
  float l = length(vDir); vec2 d = l > 0.01 ? vDir / l : vec2(0.0, 1.0);
  float ao = dot(q, d), pe = dot(q, vec2(-d.y, d.x));
  float r = length(vec2(ao, pe * (1.7 + 4.5 * l))); // risco fino, não bolinha
  float a = smoothstep(1.0, 0.25, r) * vA * 0.36;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vec3(0.80, 0.84, 0.84) * luzDifusa(vec3(0.0, 1.0, 0.0)), a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}` });
    this.mesh = new THREE.Points(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.mesh.layers.set(2); // rápidas: desenhadas depois do antisserrilhado temporal
    scene.add(this.mesh);
  }

  solta(x, y, forca, raio) {
    const n = Math.round(12 + forca * 74), i0 = this.i;
    for (let k = 0; k < n; k++) {
      const i = (this.i = (this.i + 1) % N), a = Math.random() * 6.283, c = Math.random(), r = raio * (0.4 + 0.7 * Math.random());
      const fora = (30 + 110 * c) * (0.4 + forca), alto = (90 + 260 * (1 - c) * Math.random()) * (0.45 + 0.75 * forca);
      this.p.setXYZ(i, x + Math.cos(a) * r, RIO.z + 1, y + Math.sin(a) * r);
      this.v.setXYZ(i, Math.cos(a) * fora, alto, Math.sin(a) * fora);
      this.n.setXY(i, this.t + Math.random() * 0.05, 0.75 + Math.random() ** 4 * 2.3 * (0.6 + forca));
    }
    if (this.i !== i0) this.p.needsUpdate = this.v.needsUpdate = this.n.needsUpdate = true;
  }

  update(dt, alturaTela) {
    this.t += dt;
    this.u.uT.value = this.t;
    this.u.uAlt.value = alturaTela;
  }
}
