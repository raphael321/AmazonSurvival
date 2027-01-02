import * as THREE from 'three';

// Facão e machado feitos por código, em metros. Y = cabo, Z = gume, origem no meio da pega.
// O desgaste (ferrugem, riscos, fio claro, madeira engordurada na pega) é calculado na superfície, sem imagem.

const RUIDO = /* glsl */ `
float gH(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float gN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(gH(i), gH(i + vec3(1, 0, 0)), f.x), mix(gH(i + vec3(0, 1, 0)), gH(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(gH(i + vec3(0, 0, 1)), gH(i + vec3(1, 0, 1)), f.x), mix(gH(i + vec3(0, 1, 1)), gH(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
vec3 gRelevo(vec3 n, float h) { vec3 x = dFdx(vViewPosition), y = dFdy(vViewPosition), a = cross(y, n), b = cross(n, x); float d = dot(x, a);
  vec3 r = abs(d) * n - sign(d) * (dFdx(h) * a + dFdy(h) * b); return dot(r, r) > 1e-20 ? normalize(r) : n; }`;

function material(nome, base, cor, aspereza, relevo) {
  const m = new THREE.MeshStandardMaterial({ name: nome, side: THREE.DoubleSide, ...base });
  m.onBeforeCompile = (sh) => {
    // aFio: 0 no lombo, 1 no gume (na madeira, 1 onde a mão pega)
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aFio;\nvarying float vFio;\nvarying vec3 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vFio = aFio; vG = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFio;\nvarying vec3 vG;').replace('void main() {', RUIDO + '\nvoid main() {')
      .replace('#include <map_fragment>', '#include <map_fragment>\n' + cor)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + aspereza)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + relevo);
  };
  m.customProgramCacheKey = () => 'ferramenta|' + nome;
  return m;
}
const aco = () => material('aco_usado', { color: '#8f9391', metalness: 0.55, roughness: 0.42 }, /* glsl */ `
  float area = gN(vG * 38.0) * 0.6 + gN(vG * 110.0) * 0.4, risco = gN(vec3(vG.x * 900.0, vG.y * 60.0, vG.z * 900.0)), golpe = gN(vec3(3.0, vG.y * 420.0, vG.z * 90.0));
  float fio = smoothstep(0.80, 0.90, vFio), ferrugem = smoothstep(0.50, 0.72, area + 0.16 * (1.0 - vFio)) * (1.0 - fio);
  diffuseColor.rgb *= 0.55 + 0.30 * area + 0.25 * risco;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.055, 0.022) * (0.6 + 0.8 * risco), ferrugem * 0.85);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.64, 0.63) * (0.75 + 0.25 * golpe), fio);`,
'  roughnessFactor = mix(mix(0.36 + 0.24 * risco, 0.85, ferrugem), 0.24, fio);\n',
'  normal = gRelevo(normal, (risco * 0.00012 + ferrugem * area * 0.0005) * 48.0);\n');
export const madeira = (cor) => material('madeira_cabo' + cor, { color: cor, roughness: 0.7 }, /* glsl */ `
  float veio = gN(vec3(vG.x * 260.0, vG.y * 13.0, vG.z * 260.0)) * 0.6 + gN(vec3(vG.x * 700.0, vG.y * 34.0, vG.z * 700.0)) * 0.4, uso = gN(vG * 60.0);
  diffuseColor.rgb *= 0.38 + 0.95 * veio;
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.50, 0.44, 0.38), vFio * (0.55 + 0.45 * uso)); // suor e barro da mão`,
'  roughnessFactor = mix(0.62 + 0.22 * veio, 0.40, vFio * 0.8);\n',
'  normal = gRelevo(normal, veio * 0.0005 * 48.0);\n');

/** Costura fatias (listas de [x, y, z, fio] do mesmo tamanho) numa malha; quinas: índices que não alisam. */
export function casca(fatias, fecha = true) {
  const p = [], fio = [], idx = [], n = fatias[0].length;
  const poe = (v) => { p.push(v[0], v[1], v[2]); fio.push(v[3] ?? 0); return p.length / 3 - 1; };
  for (const f of fatias) for (const v of f) poe(v);
  for (let i = 0; i < fatias.length - 1; i++) for (let k = 0; k < n; k++) {
    const a = i * n + k, b = i * n + ((k + 1) % n), c = a + n, d = b + n; idx.push(a, c, b, b, c, d);
  }
  if (fecha) for (const [f, s] of [[fatias[0], 0], [fatias[fatias.length - 1], 1]]) {
    const m = [0, 0, 0, 0]; for (const v of f) for (let j = 0; j < 4; j++) m[j] += (v[j] ?? 0) / n;
    const c = poe(m), q = f.map(poe);
    for (let k = 0; k < n; k++) s ? idx.push(c, q[(k + 1) % n], q[k]) : idx.push(c, q[k], q[(k + 1) % n]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aFio', new THREE.Float32BufferAttribute(fio, 1));
  g.setIndex(idx);
  return g;
}
export const facetada = (g) => { const o = g.toNonIndexed(); o.computeVertexNormals(); return o; };
const lisa = (g) => { g.computeVertexNormals(); return g; };
const sm = THREE.MathUtils.smoothstep;

/** Cabo: tubo oval ao longo de Y. forma(t) → [centro z, meia largura x, meia largura z, quanto a mão pega]. */
export function cabo(de, ate, forma, n = 40, lados = 18) {
  const F = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, [cz, rx, rz, mao] = forma(t), f = [];
    for (let k = 0; k < lados; k++) { const a = (k / lados) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); f.push([Math.sign(s) * Math.abs(s) ** 0.85 * rx, de + (ate - de) * t, cz + c * rz, mao]); }
    F.push(f);
  }
  return lisa(casca(F));
}
/** Perfil da lâmina a uma altura: lombo, chapa, começo do desbaste e fio, dos dois lados. */
const seccao = (y, zl, zg, esp, bisel) => { const b = zg - bisel; return [[esp * 0.8, y, zl, 0], [esp, y, zl + 0.0015, 0.05], [esp, y, b, 0.78], [esp * 0.72, y, b + bisel * 0.25, 0.84], [0.0001, y, zg, 1], [-esp * 0.72, y, b + bisel * 0.25, 0.84], [-esp, y, b, 0.78], [-esp, y, zl + 0.0015, 0.05], [-esp * 0.8, y, zl, 0]]; };

export function fazFacao() {
  const g = new THREE.Group(), F = [], n = 46, de = 0.052, ate = 0.572;
  for (let i = 0; i <= n; i++) {
    const t = i / n, y = de + (ate - de) * t, ponta = Math.max(0, (t - 0.86) / 0.14);
    // terçado: estreito na pega, largo perto da ponta; o lombo desce na ponta e o gume sobe em curva
    const zg = 0.016 + 0.017 * sm(t, 0.05, 0.85) - 0.050 * ponta ** 2.6 - 0.0009 * Math.max(0, Math.sin(t * 61) * Math.sin(t * 23) - 0.55) * 4, zl = -0.016 - 0.002 * t + 0.004 * ponta;
    F.push(seccao(y, zl, Math.max(zl + 0.002, zg), 0.00125 * (1 - 0.35 * t), Math.min(0.009, Math.max(0.001, (zg - zl) * 0.4))));
  }
  const lamina = facetada(casca(F));
  const M = madeira('#8a5a34');
  // talas de madeira com barriga na palma e gancho no pomo, para não escapar da mão
  const pega = cabo(-0.078, 0.056, (t) => { const pomo = Math.exp(-(((t - 0.05) / 0.10) ** 2)), barriga = Math.exp(-(((t - 0.52) / 0.24) ** 2)); return [-0.001 + 0.006 * pomo, 0.0098 + 0.0022 * barriga + 0.001 * pomo, 0.0135 + 0.0028 * barriga + 0.0045 * pomo, sm(t, 0.02, 0.2) * (1 - sm(t, 0.85, 1))]; });
  g.add(new THREE.Mesh(lamina, aco()), new THREE.Mesh(pega, M));
  const latao = new THREE.MeshStandardMaterial({ name: 'rebite', color: '#8c7040', metalness: 0.6, roughness: 0.45 });
  for (const y of [-0.045, -0.008, 0.032]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.0034, 0.0034, 0.0262, 12), latao); r.rotation.z = Math.PI / 2; r.position.set(0, y, 0); g.add(r); }
  g.name = 'facao';
  return g;
}

export function fazMachado() {
  const g = new THREE.Group();
  // cabo de curva dupla, mais grosso no olho e com pé de bode embaixo
  const curva = (t) => 0.010 * Math.sin((t - 0.08) * 5.2) * (1 - t * 0.55);
  const haste = cabo(-0.125, 0.618, (t) => { const pe = Math.exp(-((t / 0.06) ** 2)), olho = sm(t, 0.72, 0.86); return [curva(t) + 0.009 * pe - 0.004 * olho, 0.0112 + 0.0012 * olho + 0.001 * pe, 0.0158 + 0.005 * olho + 0.006 * pe, Math.max(Math.exp(-(((t - 0.17) / 0.1) ** 2)), 0.6 * Math.exp(-(((t - 0.55) / 0.12) ** 2)))]; }, 70);
  g.add(new THREE.Mesh(haste, madeira('#8d6a43')));
  // cabeça: do martelo (z negativo) ao gume, abrindo em barba para baixo
  const F = [], n = 22, y0 = 0.548, zc = curva(0.9) - 0.004;
  for (let i = 0; i <= n; i++) {
    const t = i / n, z = zc - 0.048 + 0.198 * t, abre = sm(t, 0.42, 1);
    const cima = 0.030 + 0.016 * abre ** 1.6, baixo = 0.030 + 0.046 * abre ** 1.8;
    const face = t < 0.38 ? 0.0185 + 0.002 * Math.sin((t / 0.38) * Math.PI) : 0.0185 * (1 - sm(t, 0.36, 0.86)) + 0.0042 * (1 - sm(t, 0.84, 1)), e = Math.max(0.0002, face);
    const fio = t < 0.86 ? t * 0.85 : 0.78 + 0.22 * ((t - 0.86) / 0.14), arco = (v) => z - (t > 0.6 ? 0.016 * ((t - 0.6) / 0.4) * (v * v) : 0); // o gume é curvo
    const f = [];
    for (const [l, v] of [[1, -1], [1, -0.55], [1, 0], [1, 0.55], [1, 1], [-1, 1], [-1, 0.55], [-1, 0], [-1, -0.55], [-1, -1]]) f.push([l * e * (Math.abs(v) === 1 ? 0.80 : 1), y0 + (v > 0 ? v * cima : v * baixo), arco(v), fio]);
    F.push(f);
  }
  g.add(new THREE.Mesh(facetada(casca(F)), aco()));
  // cunha no topo e corda de fibra logo abaixo da cabeça
  const cunha = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.012, 0.034), new THREE.MeshStandardMaterial({ name: 'cunha', color: '#5d6060', metalness: 0.5, roughness: 0.6 })); cunha.position.set(0, 0.616, zc); g.add(cunha);
  const pts = [];
  for (let i = 0; i <= 110; i++) { const t = i / 110, a = t * Math.PI * 2 * 9, y = 0.452 + 0.040 * t; pts.push(new THREE.Vector3(Math.sin(a) * 0.0142, y, curva((y + 0.125) / 0.743) - 0.002 + Math.cos(a) * 0.0205)); }
  g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 220, 0.0021, 5), new THREE.MeshStandardMaterial({ name: 'fibra', color: '#6d5637', roughness: 0.92 })));
  g.name = 'machado';
  return g;
}
