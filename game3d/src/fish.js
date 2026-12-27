import * as THREE from 'three';
import { loadGlb, toFloat as floatGeometry } from './assets.js';
import { afinaMaterial } from './real.js';
import { windUniforms } from './wind.js';
import { makePerlin } from '../../game/src/engine/perlin.js';

// Peixes no rio: cardumes de tucunaré (modelo) e, raramente, um pirarucu (o mesmo corpo, alongado e escuro).
// Nadam um pouco abaixo da superfície, a favor da correnteza (tangente ao traçado do rio),
// com volteios de ruído; ficam sempre na água funda; de vez em quando um salta (arco +
// respingo). A cauda ondula no shader. Tudo instanciado: um desenho por espécie.

const noise = makePerlin(77);
const SMALL = 46, BIG = 4;

// ondulação do corpo no shader: quanto mais para trás, mais balança (o peixe olha para +X)
function ondula(m) {
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = windUniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float ph = instanceMatrix[3][0] * 0.05 + instanceMatrix[3][2] * 0.07;
        float back = clamp(-transformed.x, 0.0, 1.6);
        transformed.z += sin(uTime * 9.0 + ph - transformed.x * 2.2) * 0.16 * back * back;`);
  };
  m.customProgramCacheKey = () => 'peixe';
  return m;
}

export class Fish {
  constructor(scene, world, base = '') {
    this.world = world;
    this.fish = [];
    this.carrega(scene, base).catch((e) => console.error('peixes não carregaram', e));
    for (let k = 0; k < SMALL + BIG; k++) this.fish.push({ big: k >= SMALL, alive: false });
    this.splashes = [];
    const ringG = new THREE.RingGeometry(0.75, 1, 24).rotateX(-Math.PI / 2);
    this.ringMat = new THREE.MeshBasicMaterial({ color: '#eef8f4', transparent: true, depthWrite: false });
    this.rings = Array.from({ length: 8 }, () => {
      const m = new THREE.Mesh(ringG, this.ringMat.clone());
      m.visible = false;
      m.renderOrder = 2;
      scene.add(m);
      return m;
    });
    this.m4 = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
    this.e = new THREE.Euler();
  }

  // modelo no tamanho do código: olhando para +X, meio corpo = 1,25
  async carrega(scene, base) {
    const gltf = await loadGlb(base, 'assets/bicho-peixe.glb');
    gltf.scene.updateMatrixWorld(true);
    let malha;
    gltf.scene.traverse((o) => { if (o.isMesh) malha = o; });
    const g = floatGeometry(malha.geometry, malha.matrixWorld);
    g.rotateY(Math.PI / 2); // o modelo olha para +Z
    g.computeBoundingBox();
    const b = g.boundingBox, k = 2.5 / (b.max.x - b.min.x);
    g.translate(-(b.max.x + b.min.x) / 2, -(b.max.y + b.min.y) / 2, -(b.max.z + b.min.z) / 2);
    g.scale(k, k, k);
    const cria = (n, tinta, alt) => {
      const m = ondula(afinaMaterial(malha.material.clone()));
      m.color.set(tinta);
      const mesh = new THREE.InstancedMesh(g.clone().scale(1, alt, alt), m, n);
      mesh.frustumCulled = false;
      scene.add(mesh);
      return mesh;
    };
    this.big = cria(BIG, '#8a5a48', 0.62);
    this.small = cria(SMALL, '#ffffff', 1);
  }

  // direção da correnteza no ponto
  flowAt(x, y) {
    const [fx, fy] = this.world.field.flow(x, y), l = Math.hypot(fx, fy) || 1;
    return [fx / l, fy / l];
  }

  spawn(f, px, py) {
    const H = (x, y) => this.world.field.H(x, y);
    for (let k = 0; k < 14; k++) {
      const a = Math.random() * Math.PI * 2, r = 120 + Math.random() * 1100;
      const x = px + Math.cos(a) * r, y = py + Math.sin(a) * r;
      if (H(x, y) > (f.big ? -44 : -16)) continue; // só na água funda
      Object.assign(f, { alive: true, x, y, ang: Math.random() * Math.PI * 2, depth: f.big ? 24 : 6 + Math.random() * 4, seed: Math.random() * 100, jump: -1, jt: 0, size: f.big ? 34 + Math.random() * 10 : 8 + Math.random() * 5 });
      return;
    }
  }

  update(dt, t, px, py) {
    if (!this.small) return;
    const H = (x, y) => this.world.field.H(x, y);
    let si = 0, bi = 0;
    for (const f of this.fish) {
      if (!f.alive || Math.hypot(f.x - px, f.y - py) > 1500) this.spawn(f, px, py);
      if (!f.alive) continue;
      // a favor da correnteza, com volteios; pirarucu nada devagar
      const [fx, fy] = this.flowAt(f.x, f.y);
      const want = Math.atan2(fy, fx) + noise.noise(f.seed, t * 0.25) * 1.4;
      let d = ((want - f.ang + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      f.ang += d * Math.min(1, dt * 1.5);
      const sp = f.big ? 45 : 70 + noise.noise(f.seed + 9, t) * 30;
      let nx = f.x + Math.cos(f.ang) * sp * dt, ny = f.y + Math.sin(f.ang) * sp * dt;
      // margem à frente: vira
      if (H(nx + Math.cos(f.ang) * 30, ny + Math.sin(f.ang) * 30) > (f.big ? -36 : -13)) { f.ang += Math.PI * (0.6 + Math.random() * 0.5); nx = f.x; ny = f.y; }
      f.x = nx;
      f.y = ny;
      // salto de vez em quando (só os pequenos): arco acima da água e respingo
      let z = -f.depth, pitch = 0;
      if (!f.big && f.jump < 0 && Math.random() < dt * 0.04) { f.jump = 0; this.splash(f.x, f.y, f.size * 2.5); }
      if (f.jump >= 0) {
        f.jump += dt / 0.8;
        const s = Math.sin(Math.PI * f.jump);
        z = -f.depth + s * (f.depth + 38);
        pitch = Math.cos(Math.PI * f.jump) * 0.9;
        if (f.jump >= 1) { f.jump = -1; this.splash(f.x, f.y, f.size * 2.5); }
      }
      this.e.set(0, -f.ang, pitch);
      this.q.setFromEuler(this.e);
      this.m4.compose(new THREE.Vector3(f.x, z, f.y), this.q, new THREE.Vector3(f.size, f.size, f.size));
      if (f.big) this.big.setMatrixAt(bi++, this.m4);
      else this.small.setMatrixAt(si++, this.m4);
    }
    for (const [o, n] of [[this.small, si], [this.big, bi]]) {
      o.count = n;
      o.instanceMatrix.needsUpdate = true;
    }
    // respingos: anéis brancos que abrem e somem
    for (const s of this.splashes) {
      s.age += dt;
      const k = s.age / 0.9;
      s.ring.visible = k < 1;
      s.ring.scale.setScalar(s.r * (0.4 + k * 1.4));
      s.ring.material.opacity = (1 - k) * 0.85;
    }
    this.splashes = this.splashes.filter((s) => s.age < 0.9);
  }

  splash(x, y, r) {
    const ring = this.rings.find((m) => !this.splashes.some((s) => s.ring === m));
    if (!ring) return;
    ring.position.set(x, 0.8, y);
    this.splashes.push({ ring, age: 0, r });
  }
}
