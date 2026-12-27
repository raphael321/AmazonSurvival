import * as THREE from 'three';
import { avisaClima } from './clima.js';

// Raios: o risco (fita ramificada que olha para a câmera), o clarão em pulsos e o aviso do trovão,
// que chega depois, na velocidade do som. Metade dos raios fica dentro da nuvem: só clarão.
// No máximo três pulsos por raio e um intervalo mínimo entre raios (conforto de quem é sensível a luz).
const MAX = 1400, SOM = 343;

export class Raios {
  constructor(scene) {
    this.clarao = 0;
    this.dir = new THREE.Vector3(1, 0.3, 0).normalize();
    this.espera = 4;
    this.pulsos = [];
    this.trovoes = [];
    const g = (this.geo = new THREE.BufferGeometry());
    this.p = new Float32Array(MAX * 12); this.q = new Float32Array(MAX * 12); this.l = new Float32Array(MAX * 8);
    const idx = [];
    for (let i = 0; i < MAX; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
    g.setIndex(idx);
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3));
    g.setAttribute('aOutro', new THREE.BufferAttribute(this.q, 3));
    g.setAttribute('aLado', new THREE.BufferAttribute(this.l, 2)); // lado (-1/1) e grossura
    this.uniforms = { uForca: { value: 0 }, uTopo: { value: new THREE.Vector2(0, 1) }, uPx: { value: 0.001 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        attribute vec3 aOutro; attribute vec2 aLado; uniform vec2 uTopo; uniform float uPx; varying float vL; varying float vG;
        void main() {
          vec4 a = modelViewMatrix * vec4(position, 1.0), b = modelViewMatrix * vec4(aOutro, 1.0);
          vec3 n = normalize(cross(b.xyz - a.xyz, a.xyz));
          // o miolo é fino; a fita larga é o brilho em volta. Galho longe nunca fica mais fino que o pixel: apaga
          float w = max(abs(aLado.y), -a.z * uPx * 9.0);
          a.xyz += n * aLado.x * w * sign(aLado.y);
          vL = aLado.x; vG = smoothstep(2.0, 26.0, abs(aLado.y)) * smoothstep(1.0, 0.72, (position.y - uTopo.x) / uTopo.y); // some dentro da nuvem
          gl_Position = projectionMatrix * a;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uForca; varying float vL; varying float vG;
        void main() {
          float r = abs(vL), miolo = smoothstep(0.16, 0.05, r), aura = pow(1.0 - r, 3.0) * 0.38;
          gl_FragColor = vec4((vec3(1.0) * miolo * 5.0 + vec3(0.42, 0.56, 1.0) * aura) * uForca * vG, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 0.6; // logo depois do céu
    scene.add(this.mesh);
  }

  // caminho quebrado por deslocamento do ponto médio, com galhos que descem
  risca(a, b, grossura, nivel) {
    let pts = [a, b], amp = a.distanceTo(b) * 0.17;
    const voltas = nivel === 0 ? 7 : 5;
    for (let v = 0; v < voltas; v++) {
      const novo = [pts[0]];
      for (let i = 1; i < pts.length; i++) {
        const m = pts[i - 1].clone().lerp(pts[i], 0.35 + Math.random() * 0.3);
        m.x += (Math.random() - 0.5) * amp; m.y += (Math.random() - 0.5) * amp * 0.45; m.z += (Math.random() - 0.5) * amp;
        novo.push(m, pts[i]);
      }
      pts = novo; amp *= 0.52;
    }
    for (let i = 1; i < pts.length && this.n < MAX; i++) {
      const u = i / pts.length, w = grossura * (nivel ? 1 - u * 0.85 : 1), o = this.n * 4;
      for (let k = 0; k < 4; k++) {
        const e = k < 2 ? pts[i - 1] : pts[i], f = k < 2 ? pts[i] : pts[i - 1], s = k % 2 ? 1 : -1;
        this.p.set([e.x, e.y, e.z], (o + k) * 3); this.q.set([f.x, f.y, f.z], (o + k) * 3);
        this.l.set([s, k < 2 ? w : -w], (o + k) * 2); // na ponta final o 'outro' fica atrás: inverte o lado
      }
      this.n++;
      if (nivel < 2 && u > 0.12 && u < 0.85 && (nivel ? Math.random() < 0.02 : i >= this.prox)) {
        this.prox = i + pts.length * (0.07 + Math.random() * 0.17);
        const c = a.distanceTo(b) * (0.14 + Math.random() * 0.26), t = Math.random() * Math.PI * 2;
        this.risca(pts[i], pts[i].clone().add(new THREE.Vector3(Math.cos(t) * c * 0.7, -c * (0.5 + Math.random() * 0.5), Math.sin(t) * c * 0.7)), w * 0.5, nivel + 1);
      }
    }
  }

  /** Solta um raio. dist em metros (só conta para o som e a força); visivel = com risco no céu. */
  solta(foco, camera, { dist = 400 + Math.random() ** 1.5 * 3200, visivel = Math.random() < 0.55, az } = {}) {
    const olha = Math.atan2(-camera.matrixWorld.elements[10], -camera.matrixWorld.elements[8]);
    const a = az ?? (Math.random() < 0.6 ? olha + (Math.random() - 0.5) * 1.6 : Math.random() * Math.PI * 2);
    const forca = THREE.MathUtils.clamp(1.15 - dist / 4200, 0.3, 1);
    this.dir.set(Math.cos(a), visivel ? 0.32 : 0.5, Math.sin(a)).normalize();
    // o desenho fica sempre dentro do alcance da câmera; mais longe = menor e mais baixo
    const R = 9500, alto = R * THREE.MathUtils.clamp(0.95 - dist / 7000, 0.45, 0.9), c = camera.position;
    if (visivel) {
      this.n = 0; this.prox = 0;
      const pe = new THREE.Vector3(c.x + Math.cos(a) * R, -150, c.z + Math.sin(a) * R);
      const topo = pe.clone().add(new THREE.Vector3((Math.random() - 0.5) * alto * 0.8, alto, (Math.random() - 0.5) * alto * 0.8));
      this.risca(topo, pe, 30 + 34 * forca, 0);
      this.uniforms.uTopo.value.set(-150, alto);
      this.uniforms.uPx.value = Math.tan((camera.fov * Math.PI) / 360) / innerHeight;
      this.geo.setDrawRange(0, this.n * 6);
      for (const k of ['position', 'aOutro', 'aLado']) this.geo.attributes[k].needsUpdate = true;
    }
    this.temRisco = visivel;
    const n = 1 + Math.floor(Math.random() * 3);
    this.pulsos = [];
    for (let k = 0, t = 0; k < n; k++) { this.pulsos.push({ t, f: forca * (k ? 0.45 + Math.random() * 0.5 : 1) }); t += 0.09 + Math.random() * 0.13; }
    this.idade = 0;
    // posição no mapa: 48 unidades por metro, para bichos e som saberem de que lado veio
    const x = foco.x + Math.cos(a) * dist * 48, y = foco.y + Math.sin(a) * dist * 48;
    avisaClima('raio', { x, y, dist, forca });
    this.trovoes.push({ falta: dist / SOM, dist, forca, x, y });
  }

  update(dt, taxa, foco, camera) {
    if (taxa > 0.02 && (this.espera -= dt * taxa) <= 0) { this.espera = 2.5 + Math.random() * 7.5; this.solta(foco, camera); }
    for (let i = this.trovoes.length - 1; i >= 0; i--) if ((this.trovoes[i].falta -= dt) <= 0) avisaClima('trovao', this.trovoes.splice(i, 1)[0]);
    let f = 0;
    if (this.pulsos.length) {
      this.idade += dt;
      for (const p of this.pulsos) { const t = this.idade - p.t; if (t >= 0) f = Math.max(f, p.f * Math.exp(-t * 11)); }
      if (this.idade > 1) this.pulsos = [];
    }
    this.clarao = f < 0.004 ? 0 : f;
    this.uniforms.uForca.value = Math.min(1.4, f * 1.8);
    this.mesh.visible = this.temRisco && f > 0.02;
  }
}
