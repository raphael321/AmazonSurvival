import * as THREE from 'three';
import { TEX } from './texturas.js';
import { T, BLOCK } from './field.js';
import { buildProps } from './props3d.js';
import { climaUniforms, CLIMA_GLSL } from './clima.js';
import { BRILHO } from './brilho.js';

// Terreno 3D em chunks (um chunk = um bloco do gerador = 16×16 tiles = 1024 unidades).
// Coordenadas: jogo (x, y sul, z cima) -> three (x, z, y).
export const CHUNK = BLOCK * T;
// detalhe da malha por distância (em chunks): perto 80, média 32, longe 12
const LOD_SEG = [80, 32, 12];
const lodFor = (d) => (d <= 1.6 ? 0 : d <= 3.6 ? 1 : 2);

// Chão com texturas fotográficas misturadas por ambiente (folhiço, musgo, capim, lama, areia, rocha)
const terrainMat = new THREE.MeshLambertMaterial({ vertexColors: true });
// buraco no terreno (boca da caverna): corredor do ponto A (x, z, raio) ao ponto B (x, z);
// raio 0 = sem buraco. Só onde o túnel ainda está raso, embaixo da boca.
export const terrainHole = { value: new THREE.Vector3(0, 0, 0) };
export const terrainHoleB = { value: new THREE.Vector2(0, 0) };
terrainMat.onBeforeCompile = (sh) => {
  Object.assign(sh.uniforms, {
    uHole: terrainHole, uHoleB: terrainHoleB, tFolhas: { value: TEX.chao_folhas }, tMusgo: { value: TEX.chao_musgo }, tLama: { value: TEX.chao_lama }, tAreia: { value: TEX.chao_areia },
    tRocha: { value: TEX.chao_rocha }, tCapim: { value: TEX.chao_capim }, tFolhasN: { value: TEX.chao_folhas_n }, tRochaN: { value: TEX.chao_rocha_n }, ...climaUniforms,
  });
  sh.vertexShader = 'attribute vec4 aSolo;\nattribute float aSombra;\nvarying vec3 vW, vWN;\nvarying vec4 vSolo;\nvarying float vSombra;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
vW = (modelMatrix * vec4(position, 1.0)).xyz; vWN = normal; vSolo = aSolo; vSombra = aSombra;`);
  sh.fragmentShader = `uniform vec3 uHole;
uniform vec2 uHoleB;
uniform sampler2D tFolhas, tMusgo, tLama, tAreia, tRocha, tCapim, tFolhasN, tRochaN;
${CLIMA_GLSL}
varying vec3 vW, vWN;
varying vec4 vSolo;
varying float vSombra;
` + sh.fragmentShader.replace('void main() {', `void main() {
  if (uHole.z > 0.0) {
    vec2 ab = uHoleB - uHole.xy;
    float t0 = dot(vW.xz - uHole.xy, ab) / max(dot(ab, ab), 1.0);
    // começo reto (sem a "tampa" redonda antes do ponto A)
    if (t0 > 0.0 && distance(vW.xz, uHole.xy + ab * min(t0, 1.0)) < uHole.z) discard;
  }`).replace('#include <map_fragment>', `
  vec2 P = vW.xz;
  float dist = length(vViewPosition), longe = smoothstep(350.0, 2400.0, dist);
  // manchas largas quebram a repetição das texturas
  float macro = texture2D(tMusgo, P / 2300.0).g * 0.6 + texture2D(tFolhas, P.yx / 5100.0).g * 0.4;
  float man = smoothstep(0.10, 0.26, macro);
  vec3 an = abs(normalize(vWN));
  vec2 PL = an.x > an.z ? vW.zy : vW.xy;
  float lado = smoothstep(0.86, 0.70, an.y); // encosta: projeta de lado, sem esticar a foto
  vec3 folhas = mix(texture2D(tFolhas, P / 118.0).rgb, texture2D(tFolhas, PL / 118.0).rgb, lado);
  folhas = mix(folhas, texture2D(tFolhas, P.yx / 410.0 + 0.37).rgb, 0.12 + 0.55 * longe);
  folhas = mix(vec3(dot(folhas, vec3(0.3, 0.55, 0.15))), folhas, 0.72) * vec3(0.92, 0.86, 0.78);
  vec3 musgo = texture2D(tMusgo, P / 150.0).rgb * vec3(0.92, 1.0, 0.82);
  folhas = mix(folhas, musgo, man * 0.9);
  // barranco: terra exposta projetada de lado (sem textura esticada)
  vec3 terraNua = mix(texture2D(tLama, PL / 230.0).rgb * vec3(1.45, 1.12, 0.82), texture2D(tMusgo, PL / 170.0).rgb, 0.55 * man);
  // torrões e folhas presas: segunda escala, fina, para o barranco não virar borrão de perto
  float torrao = dot(texture2D(tFolhas, PL / 62.0).rgb, vec3(0.3, 0.55, 0.15));
  terraNua *= 0.45 + 4.2 * torrao;
  terraNua = mix(terraNua, folhas, 0.55 * smoothstep(0.10, 0.24, torrao));
  folhas = mix(folhas, terraNua, smoothstep(0.74, 0.54, an.y));
  vec3 capim = texture2D(tCapim, P / 150.0).rgb * vec3(0.88, 1.0, 0.72), lama = texture2D(tLama, P / 190.0).rgb;
  vec3 areia = texture2D(tAreia, P / 330.0).rgb * vec3(1.42, 1.22, 0.90);
  vec3 rocha = texture2D(tRocha, an.y > 0.62 ? P / 420.0 : PL / 420.0).rgb;
  // mistura pela "altura" da textura (o claro fica por cima): transição recortada, não esfumada
  float w0 = max(0.0, 1.0 - vSolo.x - vSolo.y - vSolo.z - vSolo.w);
  vec4 w = vSolo; vec3 lum = vec3(0.3, 0.55, 0.15);
  float f0 = w0 * (0.25 + 2.4 * dot(folhas, lum));
  w *= vec4(0.25 + 2.4 * dot(capim, lum), 0.35 + 2.4 * dot(lama, lum), 0.4 + dot(areia, lum), 0.3 + 2.0 * dot(rocha, lum));
  f0 = f0 * f0; w = w * w;
  vec3 solo = (folhas * f0 + capim * w.x + lama * w.y + areia * w.z + rocha * w.w) / max(1e-4, f0 + w.x + w.y + w.z + w.w);
  solo *= 0.78 + 0.5 * macro / 0.35 * 0.55;
  // terra úmida e escura nas dobras, clara e seca nos altos: manchas de poucos metros
  float mancha = texture2D(tMusgo, P / 640.0 + 0.21).g;
  solo *= mix(vec3(0.70, 0.66, 0.62), vec3(1.12, 1.08, 1.0), smoothstep(0.06, 0.30, mancha));
  float alturaSolo = dot(solo, vec3(0.3, 0.55, 0.15));
  float molhado = smoothstep(18.0, 0.0, vW.y);
  molhado = max(molhado, uMolhado * mix(1.0, 0.55, vSolo.x));
  solo *= mix(1.0, 0.52, molhado);
  // sob o dossel, além do alcance da sombra em tempo real
  solo *= mix(1.0, 0.32, vSombra * smoothstep(650.0, 1150.0, dist));
  diffuseColor.rgb *= solo;`).replace('#include <normal_fragment_maps>', `
  vec3 nt = texture2D(tFolhasN, P / 118.0).xyz * 2.0 - 1.0;
  vec3 wn = normalize(vWN);
  vec3 nr = texture2D(tRochaN, an.y > 0.62 ? P / 420.0 : PL / 420.0).xyz * 2.0 - 1.0;
  nt = mix(nt, nr * 1.4, vSolo.w);
  wn.xz += vec2(nt.x, -nt.y) * 0.62 * (1.0 - longe) * (1.0 - vSolo.z) * (1.0 - 0.6 * lado);
  normal = normalize((viewMatrix * vec4(normalize(wn), 0.0)).xyz);
  vec3 nLiso = normal; // a lâmina d'água por cima da lama é mais lisa que a lama
  // relevo tirado da própria foto (lama, areia, barranco): o claro sobe, o escuro afunda
  {
    vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
    float a = alturaSolo * 20.0 * exp(-dist / 380.0), ax = dFdx(a), ay = dFdy(a);
    vec3 r1 = cross(dy, normal), r2 = cross(normal, dx); float det = dot(dx, r1);
    normal = normalize(abs(det) * normal - sign(det) * clamp(vec2(ax, ay), -abs(det), abs(det)).x * r1 - sign(det) * clamp(ay, -abs(det), abs(det)) * r2);
  }`)
    .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + BRILHO('0.03 + molhado * (0.10 + 0.34 * smoothstep(0.20, 0.06, mancha)) * (1.0 - 0.7 * longe) * (1.0 - 0.8 * lado)', '0.2 + 0.45 * molhado', 'normalize(mix(normal, nLiso, 0.35 + 0.5 * molhado))'));
};

function buildChunkGeometry(field, cx, cy, SEG) {
  const n = SEG + 1, step = CHUNK / SEG;
  const pos = new Float32Array(n * n * 3), nor = new Float32Array(n * n * 3), col = new Float32Array(n * n * 3), solo = new Float32Array(n * n * 4), som = new Float32Array(n * n);
  const g0 = {};
  // amostra uma faixa a mais em volta para derivadas sem costura entre chunks
  const hs = new Float32Array((n + 2) * (n + 2));
  for (let j = -1; j <= n; j++)
    for (let i = -1; i <= n; i++) hs[(j + 1) * (n + 2) + (i + 1)] = field.H(cx + i * step, cy + j * step);
  const Hs = (i, j) => hs[(j + 1) * (n + 2) + (i + 1)];
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const k = j * n + i, x = cx + i * step, y = cy + j * step, h = Hs(i, j);
      pos[k * 3] = x;
      pos[k * 3 + 1] = h;
      pos[k * 3 + 2] = y;
      const dx = (Hs(i + 1, j) - Hs(i - 1, j)) / (2 * step), dy = (Hs(i, j + 1) - Hs(i, j - 1)) / (2 * step);
      const l = Math.hypot(dx, 1, dy);
      nor[k * 3] = -dx / l;
      nor[k * 3 + 1] = 1 / l;
      nor[k * 3 + 2] = -dy / l;
      const g = field.ground(x, y, Math.hypot(dx, dy), g0);
      solo[k * 4] = g.capim; solo[k * 4 + 1] = g.lama; solo[k * 4 + 2] = g.areia; solo[k * 4 + 3] = g.rocha;
      som[k] = g.sombra;
      // laterita: barranco de terra avermelhada
      col[k * 3] = 1 + 0.75 * g.laterita;
      col[k * 3 + 1] = 1 + 0.02 * g.laterita;
      col[k * 3 + 2] = 1 - 0.38 * g.laterita;
    }
  // saias: uma borda vertical abaixo dos quatro lados esconde frestas entre níveis de detalhe
  const edge = [];
  for (let i = 0; i < n; i++) edge.push(i); // norte
  for (let j = 1; j < n; j++) edge.push(j * n + n - 1); // leste
  for (let i = n - 2; i >= 0; i--) edge.push((n - 1) * n + i); // sul
  for (let j = n - 2; j >= 1; j--) edge.push(j * n); // oeste
  const base = n * n, ne = edge.length;
  const ext = (a, k) => { const b = new Float32Array((base + ne) * k); b.set(a); edge.forEach((v, q) => { for (let c = 0; c < k; c++) b[(base + q) * k + c] = a[v * k + c]; }); return b; };
  const P = ext(pos, 3);
  for (let q = 0; q < ne; q++) P[(base + q) * 3 + 1] -= 60;
  const idx = new Uint16Array(SEG * SEG * 6 + ne * 6);
  let t = 0;
  for (let k = 0; k < ne; k++) {
    const a = edge[k], b = edge[(k + 1) % ne], a2 = base + k, b2 = base + ((k + 1) % ne);
    idx[t++] = a; idx[t++] = b; idx[t++] = a2;
    idx[t++] = b; idx[t++] = b2; idx[t++] = a2;
  }
  for (let j = 0; j < SEG; j++)
    for (let i = 0; i < SEG; i++) {
      const a = j * n + i, b = a + 1, d = a + n, e = d + 1;
      // ordem que deixa a face virada para cima no three (y para cima)
      idx[t++] = a; idx[t++] = d; idx[t++] = b;
      idx[t++] = b; idx[t++] = d; idx[t++] = e;
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(ext(nor, 3), 3));
  g.setAttribute('color', new THREE.BufferAttribute(ext(col, 3), 3));
  g.setAttribute('aSolo', new THREE.BufferAttribute(ext(solo, 4), 4));
  g.setAttribute('aSombra', new THREE.BufferAttribute(ext(som, 1), 1));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  return g;
}

// Streaming: chunks dentro do raio existem; os mais próximos são gerados primeiro,
// com orçamento de milissegundos por quadro; os que ficam longe são descartados.
export class TerrainStreamer {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.chunks = new Map();
    this.radius = 7; // enxerga longe (terceira pessoa); detalhe cai com a distância
    this.stats = { built: 0, disposed: 0, ms: 0, queue: 0 };
  }

  key(i, j) {
    return i + ',' + j;
  }

  update(x, y, budgetMs = 5) {
    const ci = Math.floor(x / CHUNK), cj = Math.floor(y / CHUNK), R = this.radius;
    const want = [];
    for (let j = cj - R; j <= cj + R; j++)
      for (let i = ci - R; i <= ci + R; i++) {
        const d = Math.hypot(i - ci, j - cj);
        if (d > R + 0.5) continue;
        const have = this.chunks.get(this.key(i, j));
        // falta, ou está com menos detalhe do que a distância pede (o jogador chegou perto)
        if (have && have.lod <= lodFor(d)) continue;
        want.push({ i, j, d });
      }
    want.sort((a, b) => a.d - b.d);
    const t0 = performance.now();
    for (const w of want) {
      // o chunk sob o jogador sempre sai na hora; o resto respeita o orçamento
      if (w.d > 1.5 && performance.now() - t0 > budgetMs) break;
      const s = performance.now();
      this.build(w.i, w.j, lodFor(w.d));
      this.stats.ms = this.stats.ms * 0.8 + (performance.now() - s) * 0.2;
      this.stats.built++;
    }
    this.stats.queue = want.length;
    for (const [k, c] of this.chunks) {
      if (Math.hypot(c.i - ci, c.j - cj) > R + 1.6) this.dispose(k);
    }
  }

  build(i, j, lod = 0) {
    const field = this.world.field;
    const k = this.key(i, j);
    if (this.chunks.has(k)) this.dispose(k); // troca de nível de detalhe
    const group = new THREE.Group();
    const mesh = new THREE.Mesh(buildChunkGeometry(field, i * CHUNK, j * CHUNK, LOD_SEG[lod]), terrainMat);
    mesh.receiveShadow = lod < 2;
    group.add(mesh);
    // perto: tudo; longe: só as árvores (fotos de 2 triângulos)
    if (lod < 2) this.world.bridges.forChunk(i, j); // ponte do trecho (entra no orçamento do chunk)
    const props = buildProps(this.world, i, j, lod);
    group.add(props.group);
    this.scene.add(group);
    this.chunks.set(k, { i, j, group, mesh, props, lod });
    this.world.pool.dirty = true;
  }

  dispose(k) {
    const c = this.chunks.get(k);
    this.scene.remove(c.group);
    c.mesh.geometry.dispose();
    c.props.dispose();
    this.chunks.delete(k);
    this.stats.disposed++;
    this.world.pool.dirty = true;
  }

  clear() {
    for (const k of [...this.chunks.keys()]) this.dispose(k);
  }

  propsNear(x, y, r) {
    const out = [];
    const ci = Math.floor(x / CHUNK), cj = Math.floor(y / CHUNK);
    for (let j = cj - 1; j <= cj + 1; j++)
      for (let i = ci - 1; i <= ci + 1; i++) {
        const c = this.chunks.get(this.key(i, j));
        if (!c) continue;
        for (const p of c.props.list) if (Math.abs(p.x - x) < r && Math.abs(p.y - y) < r) out.push(p);
      }
    return out;
  }
}
