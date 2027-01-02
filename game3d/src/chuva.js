import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { windUniforms } from './wind.js';
import { CLIMA, climaUniforms } from './clima.js';
import { LUZ, LUZ_GLSL } from './luz.js';
import { SKY } from './sky.js';
import { RIO } from './nivel.js';

// Chuva: riscos finos numa caixa que anda com a câmera (só a placa de vídeo trabalha) e
// coroinhas de respingo no chão perto do personagem. As gotas vão da mais fina à mais grossa:
// a garoa só tem as primeiras, e o temporal junta as grandes, compridas e rápidas.
// Tudo na camada 2, que só a câmera do jogo enxerga (os espelhos da água não desenham chuva).
const RISCOS = 26000, CAIXA = [1500, 900, 1500], RESP = 1100, CAMADA = 2;
const VENTO = '130.0'; // quanto o vento empurra a gota (unidades por segundo)

export class Chuva {
  constructor(scene, world) {
    this.world = world;
    const quad = new Float32Array([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0]);
    const g = new THREE.InstancedBufferGeometry(), s = new Float32Array(RISCOS * 4);
    for (let i = 0; i < s.length; i++) s[i] = i % 4 === 3 ? (i >> 2) / RISCOS : Math.random();
    g.setAttribute('position', new THREE.BufferAttribute(quad, 3));
    g.setIndex([0, 1, 2, 2, 1, 3]);
    g.setAttribute('aS', new THREE.InstancedBufferAttribute(s, 4));
    g.instanceCount = RISCOS;
    this.uniforms = { ...LUZ, uTime: windUniforms.uTime, uWindDir: windUniforms.uWindDir, uWindStr: windUniforms.uWindStr, uWindDeslF: windUniforms.uWindDeslF, uChuva: climaUniforms.uChuva, uRelampago: climaUniforms.uRelampago, uDet: { value: 1 }, uAbrigo: { value: 0 }, uHor: { value: new THREE.Color() }, uPx: { value: 0.001 }, uMove: { value: new THREE.Vector3() } };
    const cx = CAIXA.map((v) => v.toFixed(1)).join();
    this.riscos = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
attribute vec4 aS;
uniform float uTime, uChuva, uPx, uWindStr, uDet, uAbrigo;
uniform vec2 uWindDir, uWindDeslF;
varying float vA, vX, vY;
void main() {
  vY = position.y;
  vec3 B = vec3(${cx});
  float gr = min(aS.w / uDet, 1.0); // grossura da gota
  float vel = 380.0 + 270.0 * gr;
  vec3 V = vec3(uWindDir.x * uWindStr * ${VENTO}, -vel, uWindDir.y * uWindStr * ${VENTO});
  // o caminho do vento vem somado (uWindDeslF): direção × tempo daria um salto a cada rajada
  vec3 anda = vec3(uWindDeslF.x * ${VENTO}, -vel * mod(uTime, 1000.0), uWindDeslF.y * ${VENTO});
  vec3 p = mod(aS.xyz * B + anda - cameraPosition, B) - B * 0.5 + cameraPosition;
  vec3 dir = V / vel, olho = p - cameraPosition;
  float d = length(olho);
  vec3 lado = normalize(cross(dir, olho));
  float larg = 0.05 + 0.08 * gr, minimo = d * uPx * 0.55, w = max(larg, minimo);
  p += lado * position.x * w - dir * position.y * (8.0 + 20.0 * gr);
  // no temporal a chuva vem em cortinas que passam com o vento
  float cortina = 0.5 + 0.5 * sin(dot(p.xz - uWindDeslF * 150.0, uWindDir) * 0.011 + sin(p.x * 0.004 + p.z * 0.003) * 2.0);
  vA = smoothstep(gr, gr + 0.04, uChuva * 1.04) * sqrt(larg / w) * smoothstep(110.0 + uAbrigo, 340.0 + uAbrigo, d) * smoothstep(750.0, 480.0, d) * (0.35 + 0.65 * position.y);
  vA *= mix(1.0, 0.55 + 0.75 * cortina, smoothstep(0.6, 1.0, uChuva));
  vX = position.x;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`,
      fragmentShader: /* glsl */ `
${LUZ_GLSL}
uniform vec3 uHor;
uniform float uRelampago;
varying float vA, vX, vY;
void main() {
  // a gota mostra o céu de trás dela: clara contra a mata, quase some contra o céu
  vec3 c = max(uSkyCol * 0.42, uHor * 1.15) + vec3(0.75, 0.85, 1.0) * uRelampago * 0.8;
  gl_FragColor = vec4(c, max(vA, 0.0) * max(1.0 - vX * vX, 0.0) * 0.31 * smoothstep(0.0, 0.45, vY) * smoothstep(1.0, 0.7, vY)); // as pontas somem: cortadas, pareciam palitos // na borda do traço vX passa de 1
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
varying float vK, vL; flat varying float vS; // flat: o sorteio amplia qualquer erro de interpolação e quebra a gota em listras
void main() {
  vL = 1.0 - 0.75 * smoothstep(150.0, 650.0, length(cameraPosition - aR.xyz)); // longe vira só textura
  vS = floor(aR.x) * 0.13;
  vK = clamp((uTime - aR.w) / 0.20, 0.0, 1.0);
  vQ = position.xy;
  vec3 dir = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
  float s = 0.55 + 0.75 * fract(aR.x * 0.37);
  vec3 p = aR.xyz + dir * position.x * 2.4 * s + vec3(0.0, position.y * 3.4 * s, 0.0); // coroa de uns 5 cm
  gl_Position = projectionMatrix * viewMatrix * vec4(p, uChuva > 0.05 && vK < 1.0 ? 1.0 : 0.0);
}`,
      fragmentShader: /* glsl */ `
${LUZ_GLSL}
uniform float uRelampago;
varying vec2 vQ;
varying float vK, vL; flat varying float vS;
void main() {
  // gotículas em arco: sobem, abrem e caem
  float a = 0.0;
  for (int i = 0; i < 6; i++) {
    vec2 h = fract(sin(vec2(float(i) + vS, float(i) * 1.7 + vS * 3.1)) * 4375.5); float f = h.x * 2.0 - 1.0, alt = (0.2 + 0.8 * h.y * h.y) * 4.0 * vK * (1.0 - vK);
    vec2 d = (vQ - vec2(f * (0.15 + 0.8 * vK), alt)) * vec2(1.0, 1.4);
    a += smoothstep(0.035 + 0.05 * h.y, 0.0, length(d)) * 0.7;
  }
  // a lâmina da coroa, baixa e larga, some primeiro
  // beira fina e rasgada, vazia no meio: cheia ela parecia um chapéu de cogumelo
  float ang = atan(vQ.y * 2.6, vQ.x), dente = 0.45 + 0.55 * sin(ang * (5.0 + mod(vS * 7.0, 4.0)) + vS * 40.0) * sin(ang * 11.0 + vS * 17.0);
  a += smoothstep(0.13, 0.0, abs(length(vQ * vec2(1.0, 2.6 + mod(vS * 3.0, 2.0))) - 0.15 - 0.7 * vK)) * 0.6 * dente * (1.0 - vK);
  gl_FragColor = vec4(uSkyCol * 0.45 + vec3(0.75, 0.85, 1.0) * uRelampago, min(a, 1.0) * 0.30 * vL * (1.0 - vK * 0.7));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    }));
    // chuva ao longe: dois véus em volta da câmera, com fios que não se contam mais um a um
    const veu = [560, 1050].map((r, i) => { const c = new THREE.CylinderGeometry(r, r, 1400, 48, 1, true); c.setAttribute('aR', new THREE.Float32BufferAttribute(new Float32Array(c.attributes.position.count * 2).map((_, k) => (k % 2 ? i : r)), 2)); return c; });
    const gv = mergeGeometries(veu);
    this.pe = new THREE.BufferAttribute(new Float32Array(gv.attributes.position.count), 1).setUsage(THREE.DynamicDrawUsage); // altura do chão ou da água embaixo de cada coluna
    gv.setAttribute('aPe', this.pe);
    this.veu = new THREE.Mesh(gv, new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, side: THREE.BackSide,
      vertexShader: 'attribute vec2 aR; attribute float aPe; varying vec3 vP; varying vec2 vR; varying float vPe; void main() { vP = position; vR = aR; vPe = position.y + cameraPosition.y - aPe; gl_Position = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.0); }',
      fragmentShader: /* glsl */ `
${LUZ_GLSL}
uniform vec3 uHor; uniform vec2 uWindDir; uniform float uTime, uChuva, uRelampago, uWindStr;
varying vec3 vP; varying vec2 vR; varying float vPe;
float h1(float n) { return fract(sin(mod(n, 6151.0) * 12.9898) * 43758.5453); }
void main() {
  float an = atan(vP.z, vP.x), y = vP.y, soma = 0.0;
  float cai = dot(vec2(-sin(an), cos(an)), uWindDir) * uWindStr * 0.24; // inclinação vista daqui
  for (int k = 0; k < 2; k++) {
    float fk = float(k), larg = (2.3 + 1.6 * fk) * (1.0 + 0.7 * vR.y), voltas = floor(6.2831853 * vR.x / larg);
    float u = (an / 6.2831853 + 0.5) * voltas + (y * cai) / larg + fk * 0.37, id = mod(floor(u), voltas), f = fract(u) - 0.5;
    float per = 95.0 + 90.0 * h1(id + 3.7 + 71.0 * fk), v = y / per + mod(uTime * (520.0 + 130.0 * h1(id + 9.1)), per * 64.0) / per + h1(id + 1.3) * 7.0;
    float g = fract(v), sorte = h1(id * 1.7 + mod(floor(v), 64.0) * 13.0 + 5.0 + fk);
    soma += step(sorte, uChuva * 0.85) * smoothstep(0.24, 0.0, abs(f)) * smoothstep(0.0, 0.16, g) * smoothstep(0.26, 0.18, g) * (0.4 + 0.6 * h1(sorte * 91.0));
  }
  // cortinas largas que passam com o vento
  float cortina = 0.55 + 0.45 * sin(an * 3.0 + uTime * 0.35 + 1.7 * sin(an * 2.0 - uTime * 0.21));
  float a = (soma * 0.085 + 0.034 * uChuva) * mix(0.8, 1.35 * cortina, smoothstep(0.6, 1.0, uChuva)) * smoothstep(0.12, 0.55, uChuva) * smoothstep(700.0, 380.0, abs(vP.y)) * smoothstep(12.0, 200.0, vPe); // some antes de tocar o chão: o corte desenhava um arco no rio
  gl_FragColor = vec4(max(uSkyCol * 0.34, uHor * 0.95) + vec3(0.75, 0.85, 1.0) * uRelampago * 1.1, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    }));
    this.veu.frustumCulled = false; this.veu.renderOrder = 3; this.veu.layers.set(CAMADA);
    scene.add(this.veu);
    this.resp.frustumCulled = false;
    this.resp.renderOrder = 4;
    this.i = 0; this.falta = 0;
    this.riscos.layers.set(CAMADA); this.resp.layers.set(CAMADA);
    scene.add(this.riscos, this.resp);
  }

  piso(x, y) { return this.world.teto?.(x, y) ?? Math.max(this.world.field.H(x, y), this.world.nivelPoca?.(x, y) ?? RIO.z + 2.5); }

  update(dt, t, camera, altura, visivel, detalhe) {
    const f = CLIMA.chuva, on = visivel && f > 0.02;
    this.riscos.visible = this.resp.visible = on; this.veu.visible = visivel && f > 0.12;
    if (!on) return;
    this.riscos.geometry.instanceCount = Math.ceil(RISCOS * detalhe * Math.min(1, f + 0.02));
    this.uniforms.uDet.value = detalhe;
    // debaixo de telhado os riscos só existem lá fora
    const abrigo = this.world.coberto?.(camera.position.x, camera.position.z, camera.position.y) ? 230 : 0;
    this.uniforms.uAbrigo.value += (abrigo - this.uniforms.uAbrigo.value) * Math.min(1, dt * 6);
    this.uniforms.uHor.value.copy(SKY.horizon);
    this.uniforms.uPx.value = (2 * Math.tan((camera.fov * Math.PI) / 360)) / altura; // tamanho de 1 pixel a 1 unidade
    if (this.veu.visible) {
      const p = this.veu.geometry.attributes.position, h = this.pe.array;
      for (let i = 0; i < p.count; i++) h[i] = p.getY(i) < 0 && i >= 49 && p.getX(i) === p.getX(i - 49) ? h[i - 49] : this.piso(camera.position.x + p.getX(i), camera.position.z + p.getZ(i));
      this.pe.needsUpdate = true;
    }
    // respingos caem à frente da câmera, mais densos perto
    this.falta += dt * RESP * 3.6 * f;
    const e = camera.matrixWorld.elements, ang = Math.atan2(-e[10], -e[8]);
    for (; this.falta > 1; this.falta--) {
      const a = ang + (Math.random() - 0.5) * 1.7, d = 90 + 620 * Math.random() ** 1.5, x = camera.position.x + Math.cos(a) * d, y = camera.position.z + Math.sin(a) * d;
      this.r.set([x, this.piso(x, y) + 0.5, y, t - Math.random() * dt], this.i * 4);
      this.i = (this.i + 1) % RESP;
    }
    this.rAttr.needsUpdate = true;
  }
}
