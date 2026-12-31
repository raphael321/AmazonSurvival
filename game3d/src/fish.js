import * as THREE from 'three';
import { loadGlb, toFloat as floatGeometry } from './assets.js';
import { afinaMaterial } from './real.js';
import { respingaAgua, tocaAgua } from './toque-agua.js';
import { windUniforms } from './wind.js';
import { makePerlin } from '../../game/src/engine/perlin.js';
import { RIO } from './nivel.js';

// Peixes no rio: cardumes de tucunaré e, raramente, um pirarucu, que sobe de tempos em tempos
// para respirar ar, como na vida real.
// Nadam um pouco abaixo da superfície, a favor da correnteza (tangente ao traçado do rio),
// com volteios de ruído; ficam sempre na água funda; de vez em quando um salta. A cauda ondula no shader. Tudo instanciado: um desenho por espécie.

const noise = makePerlin(77);
const SMALL = 46, BIG = 4;
const PERTO = 380; // daqui em diante o tucunaré usa o modelo leve
const FUNDO = 750; // mais longe que isto a água barrenta esconde quem está submerso

// ondulação do corpo no shader: quanto mais para trás, mais balança (o peixe olha para +X)
function ondula(m) {
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = windUniforms.uTime;
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  { float dorso = smoothstep(-0.45, 0.6, dot(normalize(vNormal), (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)); float cinza = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
    diffuseColor.rgb = mix(mix(vec3(cinza), diffuseColor.rgb, 0.45) * 0.42, vec3(0.50, 0.58, 0.32) * cinza * 0.15, dorso); }`);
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
    this.guia = null; // (peixe) → { ang, pressa } quando a pescaria manda nele (pesca.js), ou nada
    this.gente = null; // { x, y, r }: quem está na água; nenhum peixe passa por dentro dele
    this.casco = null; // (x, y, folga) → há canoa em cima deste ponto? Ali o peixe não sobe nem salta
    this.fish = [];
    this.carrega(scene, base).catch((e) => console.error('peixes não carregaram', e));
    for (let k = 0; k < SMALL + BIG; k++) this.fish.push({ big: k >= SMALL, alive: false });
    this.m4 = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
    this.e = new THREE.Euler();
    this.p = new THREE.Vector3();
    this.vista = new THREE.Frustum();
    this.pv = new THREE.Matrix4();
    this.bola = new THREE.Sphere();
  }

  // modelo no tamanho do código: olhando para +X, meio corpo = 1,25
  async carrega(scene, base) {
    [this.small, this.leve, this.big] = await Promise.all([
      this.especie(scene, base, 'assets/bicho-peixe.glb', SMALL, Math.PI / 2), // o tucunaré olha para +Z
      this.especie(scene, base, 'assets/bicho-peixe-lod.glb', SMALL, Math.PI / 2),
      this.especie(scene, base, 'assets/bicho-pirarucu.glb', BIG, 0),
    ]);
  }

  async especie(scene, base, arquivo, n, gira) {
    const gltf = await loadGlb(base, arquivo);
    gltf.scene.updateMatrixWorld(true);
    let malha;
    gltf.scene.traverse((o) => { if (o.isMesh) malha = o; });
    const g = floatGeometry(malha.geometry, malha.matrixWorld);
    g.rotateY(gira);
    g.computeBoundingBox();
    const b = g.boundingBox, k = 2.5 / (b.max.x - b.min.x);
    g.translate(-(b.max.x + b.min.x) / 2, -(b.max.y + b.min.y) / 2, -(b.max.z + b.min.z) / 2);
    g.scale(k, k, k);
    const mesh = new THREE.InstancedMesh(g, ondula(afinaMaterial(malha.material)), n);
    mesh.frustumCulled = false;
    // a câmera do último quadro diz quem está à vista (com folga, para não aparecer atrasado)
    mesh.onBeforeRender = (_r, _s, cam) => { this.cam = cam; };
    scene.add(mesh);
    return mesh;
  }

  // direção da correnteza no ponto
  flowAt(x, y) {
    const [fx, fy] = this.world.field.flow(x, y), l = Math.hypot(fx, fy) || 1;
    return [fx / l, fy / l];
  }

  spawn(f, px, py) {
    const H = (x, y) => this.world.field.A(x, y);
    for (let k = 0; k < 14; k++) {
      const a = Math.random() * Math.PI * 2, r = 120 + Math.random() * 1100;
      const x = px + Math.cos(a) * r, y = py + Math.sin(a) * r;
      if (H(x, y) > (f.big ? -44 : -16)) continue; // só na água funda
      const G = this.gente; if (G && Math.hypot(x - G.x, y - G.y) < G.r + 140) continue; // nem em cima de quem nada
      if (f.jaNadou && this.cam && r < 1000 && this.vista.containsPoint(this.p.set(x, RIO.z - 12, y))) continue; // nem surge do nada diante da câmera
      Object.assign(f, { alive: true, jaNadou: true, volta: 0, preso: 0, medo: 0, lado: 0, x, y, ang: Math.random() * Math.PI * 2, depth: f.big ? 24 : 22 + Math.random() * 12, nado: undefined, seed: Math.random() * 100, jump: -1, ar: 4 + Math.random() * 25, puxou: false, size: f.big ? 42 + Math.random() * 12 : 8 + Math.random() * 5 });
      return;
    }
  }

  update(dt, t, px, py) {
    if (!this.small) return;
    const H = (x, y) => this.world.field.A(x, y);
    let si = 0, li = 0, bi = 0;
    const cam = this.cam;
    if (cam) this.vista.setFromProjectionMatrix(this.pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    for (const f of this.fish) {
      if (!f.alive || Math.hypot(f.x - px, f.y - py) > 1500) this.spawn(f, px, py);
      if (!f.alive) continue;
      // o rio baixou e o lugar secou: quem ficou no raso e fora da vista vai para outro ponto do rio
      if (H(f.x, f.y) > (f.big ? -30 : -9) && Math.hypot(f.x - px, f.y - py) > 260 && !(cam && this.vista.containsPoint(this.p.set(f.x, RIO.z, f.y)))) { f.alive = false; continue; }
      // a favor da correnteza, com volteios; pirarucu nada devagar
      const [fx, fy] = this.flowAt(f.x, f.y);
      const G = this.guia?.(f), g0 = !G && this.gente, gx = g0 ? f.x - g0.x : 0, gy = g0 ? f.y - g0.y : 0, gl = Math.hypot(gx, gy);
      const medo = g0 ? Math.max(0, Math.min(1, (g0.r + f.size * 1.3 + 45 - gl) / 60)) : 0; f.medo = Math.max(medo, (f.medo || 0) - dt); // o susto passa em um segundo
      const want = G ? G.ang : medo > 0 ? Math.atan2(gy, gx) : Math.atan2(fy, fx) + noise.noise(f.seed, t * 0.25) * 1.4;
      let d = ((want - f.ang + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      const a0 = f.ang;
      f.ang += d * Math.min(1, dt * (G ? 4 : 1.5 + medo * 2.5));
      const sp = (f.big ? 45 : 70 + noise.noise(f.seed + 9, t) * 30) * (G ? G.pressa : 1 + f.medo * (f.big ? 2 : 0.8)); f.vel = sp;
      let nx = f.x + Math.cos(f.ang) * sp * dt, ny = f.y + Math.sin(f.ang) * sp * dt;
      // margem à frente: dá a volta nadando, para o lado mais fundo (antes virava de um quadro para o outro)
      const raso = f.big ? -36 + 9 * f.medo : -13; // assustado, o grande passa por água mais rasa
      f.volta = (f.volta || 0) - dt;
      if (G) f.volta = 0; // quem pesca manda: o peixe vem até a beira
      else if (H(nx + Math.cos(f.ang) * 30, ny + Math.sin(f.ang) * 30) > raso || H(nx, ny) > raso) {
        if (f.volta <= 0 || f.preso > 0.3) { // procura em volta por onde a água continua funda
          let nota = 1e9; f.preso = 0;
          for (let k = -6; k < 6; k++) {
            const a = f.ang + k * 0.524, c = Math.cos(a), n = Math.sin(a); let v = Math.abs(k) * 1.5 + (medo > 0 ? Math.cos(a - Math.atan2(-gy, -gx)) * 60 : 0), seco = false;
            for (const r of [12, 35, 70, 110]) { const h = H(f.x + c * r, f.y + n * r); seco ||= h > raso; v += seco ? Math.max(h, raso + 6) : Math.max(h, raso - 12); } // água funda atrás de um raso não vale
            if (v < nota) { nota = v; f.rumo = a; }
          }
        }
        f.volta = 0.35;
      }
      if (f.volta > 0) { const g = Math.atan2(Math.sin(f.rumo - f.ang), Math.cos(f.rumo - f.ang)); f.ang += Math.sign(g) * Math.min(Math.abs(g), dt * (f.big ? 2.2 : 5)) - d * Math.min(1, dt * 1.5); nx = f.x + (nx - f.x) * 0.45; ny = f.y + (ny - f.y) * 0.45; }
      f.ang = a0 + Math.max(-10 * dt, Math.min(10 * dt, f.ang - a0)); // susto e margem juntos não giram o corpo de estalo
      f.ang = Math.atan2(Math.sin(f.ang), Math.cos(f.ang));
      // um não nada por dentro do outro
      if (!f.big) for (const o of this.fish) {
        if (o === f || !o.alive || o.big) continue;
        const dx = nx - o.x, dy = ny - o.y, l = Math.hypot(dx, dy), r = (f.size + o.size) * 0.75;
        if (l < r && l > 0.01) { const e = Math.min(40, (r - l) * 2.5) * dt / l; nx += dx * e; ny += dy * e; }
      }
      // nem por dentro de quem nada: o corpo inteiro do peixe, da boca à cauda, se afasta
      if (g0 && gl < g0.r + f.size * 1.6) {
        const c = Math.cos(f.ang), n = Math.sin(f.ang), s = Math.max(-1.1, Math.min(1.1, ((g0.x - nx) * c + (g0.y - ny) * n) / f.size)) * f.size;
        const dx = nx + c * s - g0.x, dy = ny + n * s - g0.y, l = Math.hypot(dx, dy), falta = g0.r + f.size * 0.25 - l;
        if (falta > 0 && l > 0.01) { const e = Math.min(150, falta * 9) * dt / l; nx += dx * e; ny += dy * e; }
      }
      if (H(nx, ny) > raso + (f.volta > 0 ? 3 : 0) && H(nx, ny) > H(f.x, f.y)) { nx = f.x; ny = f.y; f.preso = (f.preso || 0) + dt; if (medo > 0) { // encurralado entre quem nada e o raso: escorrega rente à margem, sem trocar de lado no caminho
          const longe = Math.atan2(gy, gx), v = (f.big ? 150 : 90) * dt, fundo = f.big ? -19 : -9; f.lado ||= Math.sin(f.ang - longe) < 0 ? -1 : 1;
          for (const k of [0, 0.5, 1, 1.5, -0.5, -1, -1.5]) { const a = longe + k * f.lado, c = Math.cos(a), n = Math.sin(a); if (H(f.x + c * 14, f.y + n * 14) < fundo && H(f.x + c * v, f.y + n * v) < fundo) { nx += c * v; ny += n * v; if (k < 0) f.lado = -f.lado; break; } }
        } } else { f.preso = 0; if (!medo) f.lado = 0; }
      f.x = nx;
      f.y = ny;
      // salto de vez em quando (só os pequenos): arco acima da água e respingo
      // nunca encosta no fundo: no raso ele sobe um pouco
      if (!f.big) f.nado = (f.nado ?? f.depth) + (Math.min(f.depth, Math.max(5, -H(f.x, f.y) - 5)) - (f.nado ?? f.depth)) * Math.min(1, dt * 2);
      if (f.big) f.nado = (f.nado ?? f.depth) + (Math.min(f.depth, Math.max(9, -H(f.x, f.y) - 12)) - (f.nado ?? f.depth)) * Math.min(1, dt * 2);
      const fundo = f.nado;
      let z = RIO.z - fundo, pitch = 0;
      if (!f.big && f.jump < 0 && !f.medo && Math.random() < dt * 0.006 && !(cam && Math.hypot(cam.position.x - f.x, cam.position.z - f.y) < 300) && !this.casco?.(f.x, f.y, 60)) { f.jump = 0; respingaAgua(f.x, f.y, 0.35, f.size); }
      if (f.jump >= 0) {
        f.jump += dt / 0.8;
        const s = Math.sin(Math.PI * f.jump);
        z = RIO.z - fundo + s * (fundo + 38);
        pitch = Math.cos(Math.PI * f.jump) * 0.9;
        if (f.jump >= 1) { f.jump = -1; respingaAgua(f.x, f.y, 0.5, f.size); }
      }
      // pirarucu respira ar: sobe devagar, rompe a superfície com a boca e afunda de novo
      if (f.big) {
        f.ar -= dt;
        // com gente ou canoa por cima, fica no fundo e respira depois
        const tampado = medo > 0 || !!this.casco?.(f.x, f.y, f.size); if (tampado && f.ar < 5.3 && f.ar > 4.7) f.ar = 5.3;
        f.livre = Math.max(0, Math.min(1, (f.livre ?? 1) + (tampado ? -2 : 0.7) * dt));
        const s = f.ar < 5 ? Math.sin((Math.PI * Math.max(0, f.ar)) / 5) * f.livre : 0;
        z = RIO.z - fundo + s * (fundo - 1);
        pitch = f.ar < 5 ? Math.cos((Math.PI * (5 - f.ar)) / 5) * 0.32 * f.livre : 0;
        if (s > 0.9) tocaAgua(f.x, f.y, f.size * 0.6, 0.35);
        if (f.ar < 2.5 && !f.puxou) { f.puxou = true; if (f.livre > 0.8) respingaAgua(f.x + Math.cos(f.ang) * f.size, f.y + Math.sin(f.ang) * f.size, 0.45, f.size * 0.6); }
        if (f.ar <= 0) { f.ar = 18 + Math.random() * 25; f.puxou = false; }
      }
      // nada fora da vista é desenhado, mas continua nadando
      this.p.set(f.x, z, f.y);
      this.bola.set(this.p, f.size * 1.4 + 40);
      const longe = cam ? cam.position.distanceTo(this.p) : 0;
      if (cam && (!this.vista.intersectsSphere(this.bola) || (longe > FUNDO && z < -4))) continue;
      this.e.set(0, -f.ang, pitch);
      this.q.setFromEuler(this.e);
      this.m4.compose(this.p, this.q, new THREE.Vector3(f.size, f.size, f.size));
      if (f.big) this.big.setMatrixAt(bi++, this.m4);
      else if (longe > PERTO) this.leve.setMatrixAt(li++, this.m4);
      else this.small.setMatrixAt(si++, this.m4);
    }
    for (const [o, n] of [[this.small, si], [this.leve, li], [this.big, bi]]) {
      o.count = n;
      o.instanceMatrix.needsUpdate = true;
    }
  }
}
