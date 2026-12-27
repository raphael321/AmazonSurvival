import * as THREE from 'three';
import { windAt, windUniforms, WIND_GLSL } from './wind.js';
import { CLIMA, climaUniforms } from './clima.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makePerlin } from '../../game/src/engine/perlin.js';
import { toon } from './toon.js';
import { LUZ, LUZ_GLSL } from './luz.js';

// Efeitos que o vento carrega: folhas no ar e a fumaça da fogueira.
// Ambos leem o mesmo campo de vento (Perlin) que a grama e as árvores.

const noise = makePerlin(911);
const toThree = (x, y, z) => new THREE.Vector3(x, z, y);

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

// ---------- fogueira com fumaça ----------
const PUFFS = 40;

export class Campfire {
  constructor(scene, world, x, y) {
    this.world = world;
    this.x = x;
    this.y = y;
    const z = world.groundZ(x, y);
    this.z = z;
    this.group = new THREE.Group();
    this.group.position.copy(toThree(x, y, z));
    // pedras em volta e lenha cruzada
    const stone = toon('#8a8470'), wood = toon('#6b4a2e');
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const m = new THREE.Mesh(new THREE.DodecahedronGeometry(7, 0), stone);
      m.position.set(Math.cos(a) * 22, 3, Math.sin(a) * 22);
      m.scale.set(1, 0.7, 1);
      m.castShadow = true;
      this.group.add(m);
    }
    for (let k = 0; k < 4; k++) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.2, 34, 6), wood);
      m.rotation.set(0.9, (k / 4) * Math.PI * 2, 0);
      m.position.set(0, 9, 0);
      this.group.add(m);
    }
    // chama: três painéis em profundidades diferentes, cada um com as suas línguas de fogo
    this.fogo = { ...windUniforms, uVivo: { value: 1 }, uDeita: { value: 0 } };
    const paineis = [];
    for (const [px, pz, esc, fase] of [[-7, -6, 0.78, 11.3], [8, -2, 0.66, 23.9], [0, 5, 1, 3.1]]) {
      const pg = new THREE.PlaneGeometry(56 * esc, 92 * esc).translate(px, 46 * esc, pz);
      pg.setAttribute('aFase', new THREE.Float32BufferAttribute([fase, fase, fase, fase], 1));
      paineis.push(pg);
    }
    this.chama = new THREE.Mesh(mergeGeometries(paineis), new THREE.ShaderMaterial({
      uniforms: this.fogo, transparent: true, depthWrite: false, // soma a luz sem mexer no alfa: a camada 2 é composta depois sobre a imagem
      blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, side: THREE.DoubleSide,
      vertexShader: 'attribute float aFase; varying vec2 vUv; varying float vF; uniform float uDeita; void main(){ vUv = uv; vF = aFase; vec3 p = position; p.x += uDeita * uv.y * uv.y * 30.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }',
      fragmentShader: `varying vec2 vUv; varying float vF; uniform float uVivo; ${WIND_GLSL}
        void main() {
          float x = (vUv.x - 0.5) * 2.0, y = vUv.y / max(uVivo, 0.15), t = uTime + vF;
          // o ar quente sobe torcendo a chama: quanto mais alto, mais ela serpenteia
          float g = wNoise(vec2(x * 1.3 + vF, y * 1.5 - t * 1.7)), m = wNoise(vec2(x * 3.4 - vF, y * 3.0 - t * 3.1)), p = wNoise(vec2(x * 7.5, y * 5.5 - t * 4.6));
          x += (g * 0.55 + m * 0.24) * smoothstep(0.03, 0.75, y);
          // línguas: gotas estreitas que crescem e encolhem cada uma no seu ritmo
          float f = 0.0;
          for (int i = 0; i < 4; i++) {
            float fi = float(i), alt = 0.60 + 0.34 * wNoise(vec2(fi * 5.7 + vF, t * 1.15)) - 0.11 * abs(fi - 1.5);
            float h = y / max(alt, 0.12), cx = (fi - 1.5) * 0.30 * (1.0 - 0.45 * h);
            float larg = 0.40 * pow(max(1.0 - h, 0.0), 0.72) * smoothstep(-0.12, 0.22, h) + 0.001;
            f = max(f, (1.0 - abs(x - cx) / larg) * step(h, 1.0));
          }
          // buracos e pontas soltas: a borda se rasga para cima
          f -= (0.5 - 0.5 * m) * 0.42 * y + max(0.0, p) * 0.38 * (0.25 + y);
          f = clamp(f, 0.0, 1.0) * smoothstep(0.0, 0.05, vUv.y) * smoothstep(1.0, 0.86, abs(vUv.x - 0.5) * 2.0);
          // miolo quase branco embaixo, amarelo, laranja e vermelho escuro na ponta que esfria
          float q = f * (1.18 - 0.62 * y);
          vec3 c = mix(vec3(0.45, 0.035, 0.002), vec3(1.0, 0.22, 0.015), smoothstep(0.04, 0.34, q));
          c = mix(c, vec3(1.0, 0.56, 0.10), smoothstep(0.28, 0.62, q));
          c = mix(c, vec3(1.0, 0.86, 0.50), smoothstep(0.58, 0.95, q));
          gl_FragColor = vec4(c * smoothstep(0.0, 0.22, f) * (0.10 + 1.9 * q * q), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.chama.frustumCulled = false;
    // fagulhas: a conta inteira na placa, cada uma nasce de novo no seu tempo
    const FAG = 26, fg = new THREE.BufferGeometry(), semente = new Float32Array(FAG * 3);
    for (let i = 0; i < semente.length; i++) semente[i] = Math.random();
    fg.setAttribute('position', new THREE.BufferAttribute(semente, 3));
    this.fagulhas = new THREE.Points(fg, new THREE.ShaderMaterial({
      uniforms: { ...windUniforms, uVivo: this.fogo.uVivo, uScale: { value: 600 } }, transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: `uniform float uScale, uVivo; varying float vB; ${WIND_GLSL}
        void main() {
          float k = fract(uTime * (0.32 + 0.30 * position.y) + position.x * 7.0), c = floor(uTime * (0.32 + 0.30 * position.y) + position.x * 7.0);
          float a = fract(position.z + c * 0.618) * 6.2831853;
          vec3 p = vec3(cos(a) * 9.0, 22.0 + k * (70.0 + 80.0 * position.z), sin(a) * 9.0);
          p.x += sin(k * 9.0 + position.x * 20.0) * 9.0 * k; p.z += cos(k * 7.0 + position.y * 20.0) * 9.0 * k;
          p.xz += uWindDir * uWindStr * k * k * 60.0;
          vB = (1.0 - k) * smoothstep(0.0, 0.06, k) * step(position.y, uVivo) * (0.6 + 0.4 * sin(uTime * 31.0 + position.x * 40.0));
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = max(1.5, 1.5 * uScale / -mv.z); gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: 'varying float vB; void main() { gl_FragColor = vec4(vec3(1.0, 0.36, 0.05) * vB * 1.6 * smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5)), 1.0); }',
    }));
    this.fagulhas.frustumCulled = false; this.fagulhas.layers.set(2);
    this.group.add(this.fagulhas);
    this.chama.position.y = 4;
    this.group.add(this.chama);
    this.light = new THREE.PointLight('#ff8f45', 700, 900, 1.6);
    this.light.position.set(0, 40, 0);
    this.group.add(this.light);
    scene.add(this.group);
    // fumaça: pontos com textura macia, um só desenho
    this.puffs = [];
    this.ppos = new Float32Array(PUFFS * 3);
    this.psize = new Float32Array(PUFFS);
    this.palpha = new Float32Array(PUFFS);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.ppos, 3).setUsage(THREE.DynamicDrawUsage));
    this.pgiro = new Float32Array(PUFFS * 2);
    g.setAttribute('aGiro', new THREE.BufferAttribute(this.pgiro, 2).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.psize, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.palpha, 1).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { ...LUZ, ...windUniforms, uPe: { value: z + 30 }, uBrasa: this.fogo.uVivo, uNoite: climaUniforms.uNoite, uScale: { value: 600 } },
      vertexShader: 'attribute float aSize; attribute float aAlpha; attribute vec2 aGiro; uniform float uScale; varying float vA; varying vec4 vG; void main(){ vA = aAlpha; vG = vec4(cos(aGiro.x), sin(aGiro.x), aGiro.y, position.y); vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize * uScale / -mv.z; gl_Position = projectionMatrix * mv; }',
      fragmentShader: `uniform float uPe, uBrasa, uNoite; varying float vA; varying vec4 vG; ${LUZ_GLSL} ${WIND_GLSL}
        float fumo(vec2 p) { return wNoise(p) * 0.55 + wNoise(p * 2.1 + 3.7) * 0.29 + wNoise(p * 4.6 - 1.9) * 0.16; }
        void main() {
          vec2 s = vec2(gl_PointCoord.x - 0.5, 0.5 - gl_PointCoord.y) * 2.0, q = vec2(s.x * vG.x - s.y * vG.y, s.x * vG.y + s.y * vG.x);
          float r = length(s); if (r > 1.0) discard;
          // rolos: o ruído é torcido por ele mesmo, e a borda se desfaz em fiapos
          vec2 d = q * 1.35 + vG.z; d += 0.55 * vec2(wNoise(d * 1.2 + 9.0), wNoise(d * 1.2 - 5.0));
          float n = fumo(d), e = 0.09, dens = smoothstep(0.05, 0.75, 1.0 - r * r + n * 1.15 - 0.42);
          // volume falso: bola mais o relevo dos rolos, para um lado pegar luz e o outro ficar na sombra
          vec2 gr = (vec2(fumo(d + vec2(e, 0.0)), fumo(d + vec2(0.0, e))) - n) / e;
          gr = vec2(gr.x * vG.x + gr.y * vG.y, -gr.x * vG.y + gr.y * vG.x);
          vec3 v = normalize(vec3(s * 0.8 - gr * 0.42, 0.55)), N = normalize((vec4(v, 0.0) * viewMatrix).xyz);
          vec3 luz = luzDifusa(N) * mix(1.0, 0.45, uNoite) * (0.62 + 0.38 * smoothstep(-0.5, 0.4, n));
          float brasa = exp(-max(0.0, vG.w - uPe) / 42.0) * (0.45 + 0.55 * max(0.0, -N.y));
          gl_FragColor = vec4(vec3(0.33, 0.32, 0.30) * luz + vec3(0.34, 0.10, 0.02) * (1.0 + 1.5 * uNoite) * uBrasa * brasa, dens * vA);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.smoke = new THREE.Points(g, mat);
    this.smoke.frustumCulled = false;
    this.smoke.layers.set(2); this.chama.layers.set(2); this.light.layers.enable(2);
    this.smoke.renderOrder = 2;
    scene.add(this.smoke);
    this.acc = 0;
  }

  update(dt, t, camera, sh) {
    // chuva forte abafa o fogo sem apagar; o vento deita a chama
    this.vivo = 1 - 0.55 * CLIMA.chuva;
    this.fogo.uVivo.value = this.vivo;
    this.chama.rotation.y = Math.atan2(camera.position.x - this.x, camera.position.z - this.y);
    const [wx, wy] = windAt(this.x, this.y, t), c = Math.cos(this.chama.rotation.y), s = Math.sin(this.chama.rotation.y);
    this.fogo.uDeita.value = wx * c - wy * s;
    this.light.intensity = (240 + 5760 * CLIMA.noite) * (1 + noise.noise(t * 7, 4.2) * 0.22) * this.vivo;
    this.fagulhas.material.uniforms.uScale.value = this.smoke.material.uniforms.uScale.value = sh / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    // emite e move a fumaça: sobe, cresce, esmaece e é levada pelo vento
    this.acc += dt;
    while (this.acc > 0.14 && this.puffs.length < PUFFS) {
      this.acc -= 0.14;
      this.puffs.push({ x: this.x + (Math.random() - 0.5) * 8, y: this.y + (Math.random() - 0.5) * 8, z: this.z + 30, age: 0, life: 4 + Math.random() * 2, s: Math.random() * 10 });
    }
    let n = 0;
    for (let k = this.puffs.length - 1; k >= 0; k--) {
      const p = this.puffs[k];
      p.age += dt;
      if (p.age > p.life) { this.puffs.splice(k, 1); continue; }
      const [wx, wy] = windAt(p.x, p.y, t);
      const turb = noise.noise(p.s + p.age * 0.8, t * 0.3);
      const push = THREE.MathUtils.smoothstep(p.age, 0.5, 3.2); // perto da chama sobe reto, depois o vento leva
      p.x += (wx * 110 * push + turb * 30) * dt;
      p.y += (wy * 110 * push + noise.noise(p.s + 5, p.age) * 30) * dt;
      p.z += (55 - 18 * push) * dt;
    }
    for (const p of this.puffs) {
      const k = p.age / p.life;
      this.ppos[n * 3] = p.x;
      this.ppos[n * 3 + 1] = p.z;
      this.ppos[n * 3 + 2] = p.y;
      this.pgiro[n * 2] = p.s * 3 + p.age * (p.s > 5 ? 0.35 : -0.35);
      this.pgiro[n * 2 + 1] = p.s * 7;
      this.psize[n] = 17 + 118 * Math.pow(k, 0.85);
      this.palpha[n] = Math.min(1, p.age / 0.4) * Math.pow(1 - k, 1.4) * 0.5;
      n++;
    }
    const g = this.smoke.geometry;
    g.setDrawRange(0, n);
    for (const a of ['position', 'aSize', 'aAlpha', 'aGiro']) g.attributes[a].needsUpdate = true;
  }
}
