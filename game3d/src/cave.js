import { VISTA } from './vista.js';
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { bocaPedra, rochaViva } from './pedras.js';
import { material } from './flora.js';
import { TEX, CHAO_NR, CAMADAS } from './texturas.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { terrainHole, terrainHoleB } from './terrain3d.js';

// Caverna "híbrida": a boca (modelo da Tripo) fica no chão; o terreno ganha um buraco embaixo
// dela e um túnel gerado por código desce por baixo do morro até um salão. Sem tela de
// carregamento: entra andando. Dentro, a física e a câmera usam a malha da caverna (o terreno
// lá em cima vira teto), a luz do sol some e uma tocha ilumina.
// Coordenadas do jogo: x leste, y sul, z cima; three = (x, z, y).

const T3 = (x, y, z) => new THREE.Vector3(x, z, y);

function hash(x, y) {
  const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return s - Math.floor(s);
}
function vnoise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j;
  const u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
}

const uBoca = VISTA.uBoca; // posição da boca e para onde ela olha
// Rocha da gruta: foto de rocha projetada dos três lados, com relevo, veios escorridos e poças de umidade
function rochaGruta(op) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide, ...op });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { tRocha: { value: TEX.chao_rocha }, tNR: { value: CHAO_NR }, uBoca });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPG, vNG;').replace('#include <begin_vertex>', `#include <begin_vertex>
  mat4 mG = modelMatrix;
  #ifdef USE_INSTANCING
    mG = modelMatrix * instanceMatrix;
  #endif
  vPG = (mG * vec4(position, 1.0)).xyz; vNG = mat3(mG) * (normal / vec3(dot(mG[0].xyz, mG[0].xyz), dot(mG[1].xyz, mG[1].xyz), dot(mG[2].xyz, mG[2].xyz)));`);
    const c = CAMADAS.indexOf('chao_rocha') + '.0';
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uBoca; uniform sampler2D tRocha; uniform highp sampler2DArray tNR; varying vec3 vPG, vNG;')
      .replace('#include <aomap_fragment>', `{ // de fora, a luz do dia morre logo depois da boca; quem está dentro enxerga pela tocha
    float fora = smoothstep(150.0, 330.0, dot(cameraPosition.xz - uBoca.xy, uBoca.zw)), fundo = 230.0 - dot(vPG.xz - uBoca.xy, uBoca.zw);
    float breu = mix(1.0, 0.05, fora * smoothstep(0.0, 210.0, fundo));
    reflectedLight.indirectDiffuse *= breu; reflectedLight.directDiffuse *= breu; reflectedLight.indirectSpecular *= breu; reflectedLight.directSpecular *= breu; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  vec3 gN = normalize(vNG), gW = pow(abs(gN), vec3(4.0)); gW /= gW.x + gW.y + gW.z;
  vec3 gP = vPG / 210.0;
  vec3 gC = texture2D(tRocha, gP.zy).rgb * gW.x + texture2D(tRocha, gP.xz).rgb * gW.y + texture2D(tRocha, gP.xy).rgb * gW.z;
  float gG = texture2D(tRocha, vPG.xz / 1300.0 + vPG.y / 2100.0).g; // manchas grandes: a foto não se repete à vista
  float veio = texture2D(tRocha, vec2((vPG.x + vPG.z) / 150.0, vPG.y / 1500.0)).g, umido = smoothstep(0.28, 0.62, gG * 0.8 + veio * 0.6 - 0.15 * abs(gN.y));
  diffuseColor.rgb *= gC * (0.75 + 1.5 * gG) * mix(vec3(1.12, 1.0, 0.84), vec3(0.62, 0.62, 0.60), umido);`)
      .replace('#include <roughnessmap_fragment>', `vec3 nX = texture(tNR, vec3(gP.zy, ${c})).xyz, nY = texture(tNR, vec3(gP.xz, ${c})).xyz, nZ = texture(tNR, vec3(gP.xy, ${c})).xyz;
  float roughnessFactor = clamp(mix(dot(vec3(nX.z, nY.z, nZ.z), gW), 0.26, umido * 0.75), 0.1, 1.0);`)
      .replace('#include <normal_fragment_maps>', `nX = nX * 2.0 - 1.0; nY = nY * 2.0 - 1.0; nZ = nZ * 2.0 - 1.0;
  normal = normalize(normal + (viewMatrix * vec4(vec3(0.0, -nX.y, nX.x) * gW.x + vec3(nY.x, 0.0, -nY.y) * gW.y + vec3(nZ.x, -nZ.y, 0.0) * gW.z, 0.0)).xyz * 1.5);`);
  };
  m.customProgramCacheKey = () => 'rochaGruta';
  return m;
}
// ponta para cima, base em y = 0, altura 1, raio 1
function estalactite(s) {
  const g = new THREE.CylinderGeometry(1, 1, 1, 14, 18), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) + 0.5, a = Math.atan2(p.getZ(i), p.getX(i)), d = Math.hypot(p.getX(i), p.getZ(i));
    const lobo = 0.5 + 0.5 * Math.sin(a * (3 + (s % 2)) + s * 2 + Math.sin(y * 5 + s) * 0.6);
    const r = (Math.pow(1 - y, 1.35) * 0.92 + 0.045) * (0.72 + 0.34 * lobo) * (1 + 0.13 * Math.sin(y * 19 + s * 3 + lobo * 2)) * (y > 0.999 ? 0.3 : 1);
    p.setXYZ(i, Math.cos(a) * r * d + Math.sin(y * 4 + s) * 0.12 * y, y, Math.sin(a) * r * d + Math.cos(y * 3 + s * 2) * 0.1 * y);
  }
  g.computeVertexNormals();
  return g;
}
function pedregulho() {
  let g = new THREE.IcosahedronGeometry(1, 4); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, 1e-4);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i), k = 0.78 + 0.36 * vnoise(X * 1.7 + 5, Y * 1.7 + Z * 1.3 + 9) + 0.16 * vnoise(X * 4 + Z * 3, Y * 4 + 3);
    p.setXYZ(i, X * k, Y * k, Z * k);
  }
  g.computeVertexNormals();
  return g;
}
// cristal: prisma de seis lados com ponta, base em y = 0
function cristal() {
  return new THREE.LatheGeometry([[0, 0], [0.62, 0], [0.7, 0.72], [0.06, 1], [0, 1]].map(([a, b]) => new THREE.Vector2(a, b)), 6).toNonIndexed();
}

export class Cave {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.ready = false;
    this.size = 600; // largura da boca no jogo (o arco tem ~200 de vão)
  }

  // ponto plano em terra, perto do início, com o morro subindo atrás (o túnel fica enterrado)
  find(sx, sy) {
    const f = this.world.field;
    let best = null;
    for (let r = 500; r <= 2600; r += 150)
      for (let a = 0; a < Math.PI * 2; a += 0.2) {
        const x = sx + Math.cos(a) * r, y = sy + Math.sin(a) * r, h = f.H(x, y);
        if (h < 12 || f.slope(x, y) > 0.35 || this.world.inClearZone(x, y)) continue;
        // a boca olha para o jogador; o morro (para dentro) precisa ser mais alto
        const ix = -Math.cos(a), iy = -Math.sin(a); // de frente para o início
        const back = [500, 800, 1100].map((d) => f.H(x - ix * d, y - iy * d));
        const rise = Math.min(...back) - h;
        if (rise < -40) continue;
        // chegada seca: nada de rio na frente da boca
        if ([150, 300, 450, 600].some((d) => f.H(x + ix * d, y + iy * d) < 5)) continue;
        const score = rise - r * 0.05;
        if (!best || score > best.score) best = { score, x, y, h, front: [ix, iy] };
      }
    return best;
  }

  build(site, models) {
    const f = this.world.field, S = this.size;
    this.site = site;
    const [fx, fy] = site.front, inx = -fx, iny = -fy;
    const mx = site.x, my = site.y, h0 = site.h;
    // ---- caminho do túnel: entra pela boca descendo forte, faz curva e chega ao salão ----
    const path = [];
    const R = 105; // raio do túnel
    const HR0 = 560; // raio do salão (o mesmo de baixo)
    // começa já dentro do arco (a ponta não sai para fora da boca)
    let x = mx + fx * S * 0.34, y = my + fy * S * 0.34, dir = Math.atan2(iny, inx);
    // o piso do túnel começa na altura do chão em frente ao arco (o terreno pode descer ali)
    let floor = Math.min(h0, f.H(x, y));
    this.mouthZ = floor - 6;
    const turn = (hash(mx, my) < 0.5 ? 1 : -1) * 0.0011;
    for (let s = 0; s <= 1700; s += 40) {
      // boca no nível do chão; depois desce (0,5 dentro do morro, 0,3 adiante)
      const desc = s < 60 ? 0 : s < 700 ? 0.5 : 0.3;
      if (s > 0) {
        floor -= 40 * desc;
        if (s > 700) dir += turn * 40;
        x += Math.cos(dir) * 40;
        y += Math.sin(dir) * 40;
      }
      // fundo o bastante: o teto do túnel nunca sai na superfície
      // (desce aos poucos: um degrau aqui prendia quem voltava)
      if (s > 280) floor = Math.max(Math.min(floor, f.H(x, y) - R * 2.2 - 50), path[path.length - 1].floor - 29);
      if (path.length) floor = Math.min(floor, path[path.length - 1].floor);
      path.push({ x, y, floor, dir });
    }
    // ---- salão no fim do túnel: a parede dele fica exatamente onde o túnel termina ----
    const end = path[path.length - 1];
    const HR = 560, HH = 250; // raios do salão (largura, altura)
    const hc0 = [end.x + Math.cos(end.dir) * (HR * 0.85 + 160), end.y + Math.sin(end.dir) * (HR * 0.85 + 160)];
    let minSurf = Infinity;
    for (let a = 0; a < 6.28; a += 0.5) for (const r of [0, HR * 0.5, HR]) minSurf = Math.min(minSurf, f.H(hc0[0] + Math.cos(a) * r, hc0[1] + Math.sin(a) * r));
    const hallFloor = Math.min(end.floor, minSurf - HH * 1.6 - 60);
    // rampa final até o piso do salão
    for (let k = 1; k <= 4; k++) path.push({ x: end.x + Math.cos(end.dir) * 40 * k, y: end.y + Math.sin(end.dir) * 40 * k, floor: end.floor + (hallFloor - end.floor) * (k / 4), dir: end.dir });
    const last = path[path.length - 1];
    const hc = [last.x + Math.cos(last.dir) * HR * 0.85, last.y + Math.sin(last.dir) * HR * 0.85];
    // dois anéis a mais, já no piso do salão: o túnel atravessa a parede (sem fresta)
    for (let k = 1; k <= 2; k++) path.push({ x: last.x + Math.cos(last.dir) * 50 * k, y: last.y + Math.sin(last.dir) * 50 * k, floor: hallFloor, dir: last.dir });
    this.path = path;
    this.hall = { x: hc[0], y: hc[1], floor: hallFloor, r: HR, h: HH };

    // ---- malha: túnel (anéis com piso achatado) + salão (elipsoide com abertura) ----
    const pos = [], col = [], idx = [];
    const SEG = 20;
    const rock = new THREE.Color('#b9ad9a'), rockDark = new THREE.Color('#8a8072'), mud = new THREE.Color('#7d684c'), c = new THREE.Color();
    const pushV = (X, Y, Z, floorish, n) => {
      pos.push(X, Z, Y); // three
      c.copy(floorish ? mud : rockDark).lerp(rock, n);
      col.push(c.r, c.g, c.b);
    };
    path.forEach((p, i) => {
      const sx = -Math.sin(p.dir), sy = Math.cos(p.dir);
      for (let k = 0; k < SEG; k++) {
        const a = (k / SEG) * Math.PI * 2, n = vnoise(i * 0.35, k * 0.6);
        const abre = i >= path.length - 3 ? 1.24 : 1; // a ponta que entra no salão abre e some dentro do arco de pedras
        const rw = R * (0.9 + 0.3 * n) * abre, rh = R * (0.95 + 0.25 * vnoise(i * 0.3 + 7, k * 0.5)) * abre;
        let up = Math.sin(a) * rh;
        const pe = rh / abre, floorish = up < -0.5 * pe;
        if (floorish) up = -0.5 * pe; // piso plano para andar
        const cz = p.floor + 0.5 * pe;
        pushV(p.x + sx * Math.cos(a) * rw, p.y + sy * Math.cos(a) * rw, cz + up, floorish, n);
      }
    });
    const hcx = path[path.length - 1].x + Math.cos(path[path.length - 1].dir) * HR0 * 0.85, hcy = path[path.length - 1].y + Math.sin(path[path.length - 1].dir) * HR0 * 0.85;
    for (let i = 0; i < path.length - 1; i++)
      for (let k = 0; k < SEG; k++) {
        const a = i * SEG + k, b = i * SEG + ((k + 1) % SEG), c2 = (i + 1) * SEG + k, d = (i + 1) * SEG + ((k + 1) % SEG);
        // anel que já entrou no salão vira "parede solta" lá dentro: fica de fora
        const cx = (pos[a * 3] + pos[d * 3]) / 2, cy = (pos[a * 3 + 2] + pos[d * 3 + 2]) / 2;
        if (Math.hypot(cx - hcx, cy - hcy) < HR0 * (k >= 12 && k <= 17 ? 0.62 : 0.98)) continue; // o piso segue até emendar com o do salão
        idx.push(a, c2, b, b, c2, d);
      }
    // salão: esfera achatada com ruído; piso plano; abertura onde o túnel chega
    const base = pos.length / 3, NU = 80, NV = 44;
    const tunnelEnd = path[path.length - 3]; // onde o túnel cruza a parede do salão
    const hallVerts = [], eX = Math.cos(tunnelEnd.dir), eY = Math.sin(tunnelEnd.dir);
    const naBoca = (q) => { const X = q[0] - tunnelEnd.x, Y = q[1] - tunnelEnd.y; return Math.abs(X * eX + Y * eY) < 260 && Math.hypot(X * eY - Y * eX, q[2] - (tunnelEnd.floor + R * 0.5)) < R * 1.12; };
    for (let v = 0; v <= NV; v++)
      for (let u = 0; u <= NU; u++) {
        const th = (u / NU) * Math.PI * 2, ph = (v / NV) * Math.PI - Math.PI / 2;
        const n = vnoise(u * 0.2, v * 0.25) * 0.18 + vnoise(u * 0.65, v * 0.8) * 0.08 + (vnoise(u * 1.9, v * 2.1) - 0.5) * 0.035;
        let X = hc[0] + Math.cos(th) * Math.cos(ph) * HR * (0.85 + n), Y = hc[1] + Math.sin(th) * Math.cos(ph) * HR * (0.85 + n);
        let Z = Math.sin(ph) * HH * (0.9 + n * 0.8);
        const floorish = Z < -0.55 * HH;
        if (floorish) Z = -0.55 * HH;
        Z += hallFloor + 0.55 * HH;
        hallVerts.push([X, Y, Z]);
        pushV(X, Y, Z, floorish, n * 2);
      }
    for (let v = 0; v < NV; v++)
      for (let u = 0; u < NU; u++) {
        const a = base + v * (NU + 1) + u, b = a + 1, c2 = a + NU + 1, d = c2 + 1;
        // abertura: tira as faces perto da boca do túnel
        const q = hallVerts[v * (NU + 1) + u];
        // (só parede: o piso do salão continua inteiro)
        const acima = q[2] > hallFloor + 2 ? q : hallVerts[(v + 1) * (NU + 1) + u];
        if (acima[2] > hallFloor + 2 && naBoca(acima)) continue;
        idx.push(a, b, c2, b, d, c2);
      }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mat = rochaGruta({ vertexColors: true });
    this.raio = R;
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.scene.add(this.mesh);
    this.bvh = new MeshBVH(geo);
    this.body = { model: { geometry: geo }, bvh: this.bvh, m: new THREE.Matrix4(), inv: new THREE.Matrix4(), s: 1, cave: true };

    // ---- enfeites: estalactites, estalagmites e cristais que brilham ----
    this.decorate();
    // ---- boca: modelo da Tripo, de frente para o início ----
    this.mouth = { x: mx, y: my, z: this.mouthZ, rot: Math.atan2(fx, fy) };
    uBoca.value.set(mx, my, fx, fy); VISTA.uBocaAlto.value = this.mouthZ + 260;
    const p0 = path[0];
    let pB = path[path.length - 1];
    for (const q of path) if (q.floor + R * 1.9 < f.H(q.x, q.y) - 20) { pB = q; break; }
    // o buraco começa um pouco depois do 1º anel: até ali o próprio chão segura o jogador
    this.holeA = [p0.x + Math.cos(p0.dir) * 45, p0.y + Math.sin(p0.dir) * 45];
    this.holeB = [pB.x, pB.y];
    this.holeR = R * 1.08;
    terrainHole.value.set(this.holeA[0], this.holeA[1], this.holeR);
    terrainHoleB.value.set(this.holeB[0], this.holeB[1]);
    if (models) this.setModels(models);
    // tocha do jogador (acende dentro)
    this.torch = new THREE.PointLight('#ffb35a', 0, 1400, 1.1);
    this.scene.add(this.torch);
    this.ready = true;
    return this;
  }

  setModels(models) {
    if (this.mouthMesh || !this.mouth) return;
    const { rocha, caule, folha } = bocaPedra(), g = new THREE.Group();
    const mesh = new THREE.Mesh(rocha, rochaViva()); mesh.castShadow = mesh.receiveShadow = true; g.add(mesh);
    for (const [geo, nome] of [[caule, 'casca_rugosa'], [folha, 'folhagem']]) { const v = new THREE.Mesh(geo, material(nome)); v.scale.setScalar(48); v.receiveShadow = true; g.add(v); }
    g.position.set(this.mouth.x, this.mouth.z, this.mouth.y);
    g.rotation.y = this.mouth.rot;
    g.updateMatrixWorld(true);
    this.scene.add(g);
    this.mouthMesh = g;
    // paredes da boca também colidem (forma real)
    const mm = g.matrixWorld.clone();
    this.mouthBody = { model: { geometry: rocha }, bvh: new MeshBVH(rocha), m: mm, inv: mm.clone().invert(), s: 1 };
  }

  decorate() {
    const { x, y, floor, r, h } = this.hall;
    const stoneMat = rochaGruta({ vertexColors: false, color: '#8a8071' });
    const crystalMat = new THREE.MeshStandardMaterial({ color: '#86a5a6', emissive: '#1d6f80', emissiveIntensity: 0.10, roughness: 0.10, flatShading: true, vertexColors: true });
    const crystal2 = new THREE.MeshStandardMaterial({ color: '#8d8098', emissive: '#4a2f78', emissiveIntensity: 0.10, roughness: 0.10, flatShading: true, vertexColors: true });
    const cone = cristal();
    { // quartzo: turvo e escuro na raiz, limpo na ponta
      const p = cone.attributes.position, c = new Float32Array(p.count * 3); cone.computeBoundingBox(); const h = cone.boundingBox.max.y;
      for (let i = 0; i < p.count; i++) { const k = p.getY(i) / h, v = 0.10 + 0.75 * k * k + 0.12 * Math.abs(Math.sin(i * 12.9898)); c[i * 3] = v; c[i * 3 + 1] = v; c[i * 3 + 2] = v * 1.04; }
      cone.setAttribute('color', new THREE.BufferAttribute(c, 3));
    }
    const g = new THREE.Group();
    const ceilAt = (px, py) => floor + 0.55 * h + h * 0.85 * Math.sqrt(Math.max(0, 1 - ((px - x) ** 2 + (py - y) ** 2) / (r * r * 0.7)));
    // estalactites e estalagmites: quatro formas escorridas, em grupos (uma grande com filhas em volta)
    const formas = [0, 1, 2, 3].map((k) => new THREE.InstancedMesh(estalactite(k), stoneMat, 120)), conta = [0, 0, 0, 0], M = new THREE.Matrix4(), Q = new THREE.Quaternion(), vira = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI);
    const poe = (px, py, base, w, len, baixo, s) => {
      const k = Math.floor(hash(s, 31) * 4), giro = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), hash(s, 37) * 6.28);
      Q.copy(baixo ? vira : giro); if (baixo) Q.multiply(giro);
      formas[k].setMatrixAt(conta[k]++, M.compose(T3(px, py, base), Q, new THREE.Vector3(w, len, w)));
    };
    for (let i = 0; i < 46; i++) {
      const a = hash(i, 3) * 6.28, d = Math.sqrt(hash(i, 5)) * r * 0.7, px = x + Math.cos(a) * d, py = y + Math.sin(a) * d;
      const len = 40 + hash(i, 9) * 90, w = 10 + hash(i, 11) * 14;
      for (let k = 0; k < 4; k++) {
        const e = k ? 0.3 + hash(i, 40 + k) * 0.35 : 1, qx = px + (k ? (hash(i, 50 + k) - 0.5) * w * 5 : 0), qy = py + (k ? (hash(i, 60 + k) - 0.5) * w * 5 : 0);
        poe(qx, qy, ceilAt(qx, qy) + 26, w * e, len * e + 26, true, i * 7 + k);
      }
      if (i % 2 === 0) { poe(px + 30, py - 20, floor - 4, w * 1.4, len * 0.7, false, i + 500); poe(px + 30 + w * 1.6, py - 12, floor - 4, w * 0.8, len * 0.3, false, i + 700); }
    }
    formas.forEach((f, k) => { f.count = conta[k]; f.receiveShadow = true; f.frustumCulled = false; g.add(f); });
    // pedras em volta da passagem entre o túnel e o salão: escondem a emenda das duas paredes
    const P = this.path, jA = P[P.length - 4], jB = P[P.length - 3], pedra = new THREE.InstancedMesh(pedregulho(), stoneMat, 60);
    let n = 0;
    this.obst = []; // pedras e cristais: a câmera para antes deles
    for (const [q, qtd, fora] of [[jA, 15, 1.16], [jB, 19, 1.2]]) for (let i = 0; i <= qtd; i++) {
      const a = -0.42 + (i / qtd) * (Math.PI + 0.84), sx = -Math.sin(q.dir), sy = Math.cos(q.dir), R = this.raio * fora, t = 30 + hash(i, qtd) * 16;
      Q.setFromEuler(new THREE.Euler(hash(i, 1) * 6, hash(i, 2) * 6, hash(i, qtd + 3) * 6));
      pedra.setMatrixAt(n++, M.compose(T3(q.x + sx * Math.cos(a) * R + Math.cos(q.dir) * (hash(i, 8) - 0.5) * 24, q.y + sy * Math.cos(a) * R + Math.sin(q.dir) * (hash(i, 8) - 0.5) * 24, q.floor + this.raio * 0.5 + Math.sin(a) * R), Q, new THREE.Vector3(t * 1.25, t, t * 0.95)));
      this.obst.push([new THREE.Vector3().setFromMatrixPosition(M), t * 1.05]);
    }
    pedra.count = n; pedra.receiveShadow = true; pedra.frustumCulled = false; g.add(pedra);
    // aglomerados de cristal com luz própria (ajudam a enxergar o salão)
    this.crystals = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.28 + 0.4, d = r * (0.45 + hash(i, 21) * 0.2), px = x + Math.cos(a) * d, py = y + Math.sin(a) * d;
      this.obst.push([new THREE.Vector3(px, floor + 25, py), 42]);
      for (let k = 0; k < 5; k++) {
        const m = new THREE.Mesh(cone, i % 2 ? crystal2 : crystalMat);
        const s = 8 + hash(i, k) * 10;
        m.scale.set(s * 0.8, s * (2.4 + hash(i, k + 9) * 1.8), s * 0.8);
        m.position.copy(T3(px + (hash(k, i) - 0.5) * 40, py + (hash(i + 5, k) - 0.5) * 40, floor - 4));
        m.rotation.set((hash(k, 2) - 0.5) * 0.8, 0, (hash(2, k) - 0.5) * 0.8);
        g.add(m);
      }
      if (i % 2 === 0) {
        const L = new THREE.PointLight(i % 4 ? '#c79bff' : '#7fe3ff', 7, 1000, 1.1);
        L.position.copy(T3(px, py, floor + 135));
        g.add(L);
        this.crystals.push(L);
      }
    }
    this.scene.add(g);
    this.deco = g;
  }

  // dentro da caverna? (perto do túnel/salão e abaixo da superfície, ou no buraco da boca)
  inside(x, y, z) {
    if (!this.ready) return false;
    const f = this.world.field;
    const H = f.H(x, y);
    if (this.inHole(x, y) && z < H + 40) return true;
    if (z > H - 30) return false;
    const hl = this.hall;
    if (Math.hypot(x - hl.x, y - hl.y) < hl.r * 1.2) return true;
    // antes do começo do túnel é sempre lado de fora (quem sai do rio está abaixo do barranco)
    const p0 = this.path[0];
    if ((x - p0.x) * Math.cos(p0.dir) + (y - p0.y) * Math.sin(p0.dir) < 0) return false;
    for (const p of this.path) if (Math.abs(p.x - x) < 180 && Math.abs(p.y - y) < 180 && z > p.floor - 90) return true;
    return false;
  }

  inHole(x, y) {
    const [ax, ay] = this.holeA, [bx, by] = this.holeB;
    const t0 = ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1);
    if (t0 <= 0) return false; // começo reto, igual ao buraco desenhado
    const t = Math.min(1, t0);
    return Math.hypot(x - (ax + (bx - ax) * t), y - (ay + (by - ay) * t)) < this.holeR;
  }

  // perto (no plano) do túnel, do salão ou da boca
  near2D(x, y, pad = 0) {
    if (!this.ready) return false;
    if (Math.hypot(x - this.mouth.x, y - this.mouth.y) < this.size + pad) return true;
    const hl = this.hall;
    if (Math.hypot(x - hl.x, y - hl.y) < hl.r * 1.2 + pad) return true;
    for (const p of this.path) if (Math.abs(p.x - x) < 180 + pad && Math.abs(p.y - y) < 180 + pad) return true;
    return false;
  }

  // a parede do salão sobe em curva e um pulo contra ela passava para fora: segura no raio do piso
  segura(e) {
    if (!this.ready || e.z > this.hall.floor + this.hall.h * 1.6) return;
    const hl = this.hall, X = e.x - hl.x, Y = e.y - hl.y, d = Math.hypot(X, Y), lim = hl.r * 0.8;
    if (d <= lim || d > hl.r * 1.25) return;
    for (const p of this.path) if (Math.hypot(p.x - e.x, p.y - e.y) < 125) return; // na passagem
    e.x = hl.x + (X / d) * lim; e.y = hl.y + (Y / d) * lim;
  }

  // chão da caverna sob o ponto (raio de cima para baixo na malha)
  floorAt(x, y, z) {
    const ray = new THREE.Ray(new THREE.Vector3(x, z + 60, y), new THREE.Vector3(0, -1, 0));
    const hit = this.bvh.raycastFirst(ray, THREE.DoubleSide);
    return hit ? hit.point.y : -Infinity;
  }

  // onde andam as criaturas da caverna
  walkable(x, y) {
    const hl = this.hall;
    return Math.hypot(x - hl.x, y - hl.y) < hl.r * 0.7;
  }

  // câmera não atravessa a rocha: distância livre de "from" na direção "dir" (three)
  rayFree(from, dir, maxD) {
    const hit = this.bvh.raycastFirst(new THREE.Ray(from, dir), THREE.DoubleSide);
    let d = hit && hit.distance < maxD ? Math.max(40, hit.distance - 18) : maxD;
    for (const [c, r] of this.obst) {
      const X = c.x - from.x, Y = c.y - from.y, Z = c.z - from.z, m = X * dir.x + Y * dir.y + Z * dir.z, q = X * X + Y * Y + Z * Z;
      const s = (r + 14) ** 2 - (q - m * m);
      if (m > 0 && s > 0 && q > r * r) d = Math.min(d, Math.max(24, m - Math.sqrt(s)));
    }
    return this.livreDaBoca(from, dir, d);
  }

  // o arco de pedra da entrada também para a câmera (vale dos dois lados da boca)
  livreDaBoca(from, dir, maxD) {
    const b = this.mouthBody;
    if (!b) return maxD;
    const hit = b.bvh.raycastFirst(new THREE.Ray(from.clone(), dir.clone()).applyMatrix4(b.inv), THREE.DoubleSide);
    if (!hit) return maxD;
    const d = hit.point.applyMatrix4(b.m).distanceTo(from);
    return d < maxD ? Math.max(40, d - 18) : maxD;
  }

  // luz e clima: escurece conforme entra, tocha acende
  update(dt, player, light) {
    if (!this.ready) return 0;
    const inside = this.inside(player.x, player.y, player.z);
    const depth = inside ? Math.max(0, this.world.field.H(player.x, player.y) - player.z) : 0;
    const target = inside ? Math.min(1, 0.35 + depth / 220) : 0;
    this.f = (this.f || 0) + (target - (this.f || 0)) * (1 - Math.exp(-dt * 2.5));
    const f = this.f;
    this.torch.intensity = f * (120 + 9 * Math.sin(performance.now() * 0.011) * Math.sin(performance.now() * 0.0047));
    this.torch.position.set(player.x + 20, player.z + 95, player.y + 10);
    light.hemi.intensity = light.hemiBase * (1 - f * 0.48); // um pouco de luz difusa: dá para ver as formas
    light.sun.intensity = light.sunBase * (1 - f * 0.97);
    light.fog.color.copy(light.fogBase).lerp(new THREE.Color('#2b2620'), f);
    light.fog.density = light.fogDensity + f * 0.00025;
    for (const L of this.crystals) L.intensity = 15 * (0.85 + Math.sin(performance.now() * 0.002 + L.id) * 0.15);
    return f;
  }
}
