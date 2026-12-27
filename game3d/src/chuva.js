import * as THREE from 'three';
import { windUniforms } from './wind.js';
import { CLIMA, climaUniforms } from './clima.js';
import { LUZ, LUZ_GLSL } from './luz.js';

// Chuva: riscos finos numa caixa que anda com a câmera (só a placa de vídeo trabalha) e
// coroinhas de respingo no chão perto do personagem.
const RISCOS = 16000, CAIXA = [1500, 900, 1500], RESP = 300;

export class Chuva {
  constructor(scene, world) {
    this.world = world;
    const quad = new Float32Array([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0]);
    const g = new THREE.InstancedBufferGeometry(), s = new Float32Array(RISCOS * 4);
    for (let i = 0; i < s.length; i++) s[i] = Math.random();
    g.setAttribute('position', new THREE.BufferAttribute(quad, 3));
    g.setIndex([0, 1, 2, 2, 1, 3]);
    g.setAttribute('aS', new THREE.InstancedBufferAttribute(s, 4));
    g.instanceCount = RISCOS;
    this.uniforms = { ...LUZ, uTime: windUniforms.uTime, uWindDir: windUniforms.uWindDir, uWindStr: windUniforms.uWindStr, uChuva: climaUniforms.uChuva, uPx: { value: 0.001 }, uMove: { value: new THREE.Vector3() } };
    const cx = CAIXA.map((v) => v.toFixed(1)).join();
    this.riscos = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
attribute vec4 aS;
uniform float uTime, uChuva, uPx, uWindStr;
uniform vec2 uWindDir;
varying float vA, vX;
void main() {
  vec3 B = vec3(${cx});
  float vel = 480.0 + 170.0 * aS.w;
  vec3 V = vec3(uWindDir.x * uWindStr * 85.0, -vel, uWindDir.y * uWindStr * 85.0);
  vec3 p = mod(aS.xyz * B + V * mod(uTime, 1000.0) - cameraPosition, B) - B * 0.5 + cameraPosition;
  vec3 dir = V / vel, olho = p - cameraPosition;
  float d = length(olho);
  vec3 lado = normalize(cross(dir, olho));
  float larg = 0.16 + 0.12 * aS.w, minimo = d * uPx * 0.5, w = max(larg, minimo);
  p += lado * position.x * w - dir * position.y * (15.0 + 13.0 * aS.w);
  vA = step(aS.w * 0.999, uChuva) * (larg / w) * smoothstep(120.0, 380.0, d) * smoothstep(750.0, 450.0, d) * (0.35 + 0.65 * position.y);
  vX = position.x;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`,
      fragmentShader: /* glsl */ `
${LUZ_GLSL}
varying float vA, vX;
void main() {
  gl_FragColor = vec4(uSkyCol * 0.42, vA * (1.0 - vX * vX) * 0.27);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    }));
    this.riscos.frustumCulled = false;
    this.riscos.renderOrder = 4;
    // respingos
    const h = new THREE.InstancedBufferGeometry();
    h.setAttribute('position', new THREE.BufferAttribute(quad, 3));
    h.setIndex([0, 1, 2, 2, 1, 3]);
    this.r = new Float32Array(RESP * 4); // x, y, z, instante em que caiu
    this.rAttr = new THREE.InstancedBufferAttribute(this.r, 4).setUsage(THREE.DynamicDrawUsage);
    h.setAttribute('aR', this.rAttr);
    h.instanceCount = RESP;
    this.resp = new THREE.Mesh(h, new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
attribute vec4 aR;
uniform float uTime, uChuva;
varying vec2 vQ;
varying float vK, vS;
void main() {
  vS = floor(aR.x) * 0.13;
  vK = clamp((uTime - aR.w) / 0.26, 0.0, 1.0);
  vQ = position.xy;
  vec3 dir = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
  float s = 0.7 + fract(aR.x * 0.37) * 0.8;
  vec3 p = aR.xyz + dir * position.x * (1.2 + 3.0 * vK) * s + vec3(0.0, position.y * 6.0 * s, 0.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, uChuva > 0.05 && vK < 1.0 ? 1.0 : 0.0);
}`,
      fragmentShader: /* glsl */ `
${LUZ_GLSL}
varying vec2 vQ;
varying float vK, vS;
void main() {
  // gotículas em arco: sobem, abrem e caem
  float a = 0.0;
  for (int i = 0; i < 6; i++) {
    vec2 h = fract(sin(vec2(float(i) + vS, float(i) * 1.7 + vS * 3.1)) * 4375.5); float f = h.x * 2.0 - 1.0, alt = (0.25 + 0.75 * h.y) * 4.0 * vK * (1.0 - vK);
    vec2 d = (vQ - vec2(f * 0.85, alt)) * vec2(1.0, 0.7);
    a += smoothstep(0.10, 0.0, length(d)) * 0.8;
  }
  gl_FragColor = vec4(uSkyCol * 0.45, min(a, 1.0) * 0.38 * (1.0 - vK * 0.6));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    }));
    this.resp.frustumCulled = false;
    this.resp.renderOrder = 4;
    this.i = 0; this.falta = 0;
    scene.add(this.riscos, this.resp);
  }

  update(dt, t, camera, altura, visivel, detalhe) {
    const f = CLIMA.chuva, on = visivel && f > 0.02;
    this.riscos.visible = this.resp.visible = on;
    if (!on) return;
    this.riscos.geometry.instanceCount = Math.round(RISCOS * detalhe);
    this.uniforms.uPx.value = (2 * Math.tan((camera.fov * Math.PI) / 360)) / altura; // tamanho de 1 pixel a 1 unidade
    // respingos caem à frente da câmera, mais densos perto
    this.falta += dt * RESP * 3.6 * f;
    const e = camera.matrixWorld.elements, ang = Math.atan2(-e[10], -e[8]);
    for (; this.falta > 1; this.falta--) {
      const a = ang + (Math.random() - 0.5) * 1.7, d = 90 + 620 * Math.random() ** 1.5, x = camera.position.x + Math.cos(a) * d, y = camera.position.z + Math.sin(a) * d;
      this.r.set([x, Math.max(this.world.field.H(x, y), this.world.nivelPoca?.(x, y) ?? 2.5) + 0.5, y, t - Math.random() * dt], this.i * 4);
      this.i = (this.i + 1) % RESP;
    }
    this.rAttr.needsUpdate = true;
  }
}
