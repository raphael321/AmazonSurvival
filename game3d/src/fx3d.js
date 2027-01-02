import * as THREE from 'three';
import { windAt, windUniforms, WIND_GLSL } from './wind.js';
import { makePerlin } from '../../game/src/engine/perlin.js';

// Folhas que o vento carrega (a fogueira está em fogueira.js).
// Leem o mesmo campo de vento (Perlin) que a grama e as árvores.

const noise = makePerlin(911);

// ---------- folhas que o vento arranca ----------
// Poucas com brisa, muitas no temporal. Mesmo campo de vento do capim, então vão para o mesmo lado.
const FOLHAS = 90;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();

/** Folha com cabo, ponta fina, borda ondulada e dobra na nervura, enrolada como folha seca. */
function formaFolha() {
  const N = 9, pos = [], cor = [], idx = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N, x = u * 2.4 - 1.2, v = Math.max(0, (u - 0.14) / 0.86); // o começo é só o cabo
    const larg = 0.025 + 0.46 * Math.pow(Math.sin(Math.PI * Math.pow(v, 0.72)), 0.9) * (v > 0 && v < 1 ? 1 : 0);
    const curva = 0.26 * x * x, onda = 0.05 * Math.sin(i * 2.3);
    pos.push(x, curva + larg * 0.35 + onda, larg, x, curva, 0, x, curva + larg * 0.35 - onda, -larg);
    const seca = 0.72 + 0.28 * Math.sin(Math.PI * v); // ponta e cabo mais queimados
    cor.push(seca, seca, seca * 0.9, 1.18, 1.15, 0.95, seca * 0.94, seca * 0.94, seca * 0.85);
    if (i < N) { const a = i * 3, b = a + 3; idx.push(a, a + 1, b, a + 1, b + 1, b, a + 1, a + 2, b + 1, a + 2, b + 2, b + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(cor, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export class WindTrails {
  constructor(scene, world) {
    this.world = world;
    this.folhas = [];
    // perto demais da câmera a folha some: solta no ar, tapava a vista
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, side: THREE.DoubleSide });
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  transformed *= smoothstep(60.0, 110.0, distance((modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz, cameraPosition));`);
    };
    this.mesh = new THREE.InstancedMesh(formaFolha(), mat, FOLHAS);
    const tons = ['#5d6b2c', '#7c7a35', '#8a6a35', '#6b4a28', '#4c6230'].map((c) => new THREE.Color(c));
    for (let i = 0; i < FOLHAS; i++) this.mesh.setColorAt(i, tons[i % tons.length]);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.layers.set(2); // se move depressa: desenhada depois do antisserrilhado temporal
    scene.add(this.mesh);
  }

  spawn(px, py) {
    const a = Math.random() * Math.PI * 2, r = 80 + Math.random() * 720;
    const x = px + Math.cos(a) * r, y = py + Math.sin(a) * r;
    return { x, y, z: this.world.groundZ(x, y) + 120 + Math.random() * 260, idade: 0, vida: 5 + Math.random() * 5, s: Math.random() * 100, t: 2.4 + Math.random() * 2.2, g: [Math.random() * 6, Math.random() * 6, Math.random() * 6] };
  }

  update(dt, t, px, py) {
    const forca = windUniforms.uWindStr.value;
    const quer = Math.round(FOLHAS * THREE.MathUtils.clamp((forca - 0.35) / 1.5, 0, 1));
    if (this.folhas.length < quer && Math.random() < dt * 30) this.folhas.push(this.spawn(px, py));
    let n = 0;
    for (let k = this.folhas.length - 1; k >= 0; k--) {
      const f = this.folhas[k], chao = this.world.groundZ(f.x, f.y) + 1.5;
      f.idade += dt;
      if (f.idade > f.vida || Math.hypot(f.x - px, f.y - py) > 1100) { this.folhas.splice(k, 1); continue; }
      const [wx, wy] = windAt(f.x, f.y, t), solta = f.z > chao ? 1 : 0.12;
      const v = noise.noise(f.s, f.idade * 1.1), u = noise.noise(f.s + 9, f.idade * 1.4);
      f.x += (wx * 210 + v * 60) * solta * dt;
      f.y += (wy * 210 + u * 60) * solta * dt;
      f.z = Math.max(chao, f.z + (-42 + 75 * noise.noise(f.s + 4, f.idade * 0.9) * Math.min(1.6, forca)) * dt);
      for (let i = 0; i < 3; i++) f.g[i] += (2 + i + forca * 2.2) * solta * dt;
      const cresce = Math.min(1, f.idade * 3, (f.vida - f.idade) * 2);
      _m.compose(_p.set(f.x, f.z, f.y), _q.setFromEuler(_e.set(f.g[0], f.g[1], f.g[2])), _s.setScalar(f.t * cresce));
      this.mesh.setMatrixAt(n++, _m);
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

export { Campfire } from './fogueira.js';
