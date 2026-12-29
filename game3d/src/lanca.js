import * as THREE from 'three';

// Lança feita por código: haste de madeira aparada, ponta de lâmina de bambu lascado presa com fibra.
// Y = haste, origem na mão de trás; do pé (-0,62 m) até a ponta (1,38 m).

const PE = -0.62, PONTA = 1.38, ENCAIXE = 1.1;

function haste() {
  const n = 40, lados = 9, p = [], uv = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, y = PE + (ENCAIXE + 0.05 - PE) * t;
    // galho de verdade: afina para a ponta, tem nós e não é reto
    const nos = [0.16, 0.43, 0.71, 0.9].reduce((s, c) => s + Math.exp(-(((t - c) / 0.012) ** 2)), 0);
    const r = (0.0165 - 0.0045 * t) * (1 + 0.035 * Math.sin(t * 37) + 0.16 * nos) * Math.min(1, 0.55 + t * 30);
    const cx = 0.005 * Math.sin(t * 5.1 + 0.4), cz = 0.004 * Math.sin(t * 7.3 + 1.2);
    for (let k = 0; k <= lados; k++) {
      const a = (k / lados) * Math.PI * 2;
      p.push(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r); uv.push(k / lados, t * 5);
      if (i < n && k < lados) { const q = i * (lados + 1) + k; idx.push(q, q + lados + 1, q + 1, q + 1, q + lados + 1, q + lados + 2); }
    }
  }
  return geo(p, uv, idx);
}
// ponta em folha: seção em losango achatado, com fio serrilhado de leve
function ponta() {
  const n = 22, p = [], uv = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, y = ENCAIXE - 0.05 + (PONTA - ENCAIXE + 0.05) * t;
    const meia = t < 0.22 ? 0.009 + 0.016 * THREE.MathUtils.smoothstep(t, 0, 0.22) : 0.025 * Math.pow(Math.max(0, 1 - (t - 0.22) / 0.78), 0.72);
    const g = 0.0065 * (1 - t * 0.75), lasca = meia * (1 + 0.05 * Math.sin(i * 2.4));
    for (const [x, z] of [[0, lasca], [g, 0], [0, -meia], [-g, 0], [0, lasca]]) { p.push(x, y, z); uv.push(0.5 + z * 9, t); }
    if (i < n) for (let k = 0; k < 4; k++) { const q = i * 5 + k; idx.push(q, q + 1, q + 5, q + 1, q + 6, q + 5); }
  }
  const o = geo(p, uv, idx).toNonIndexed(); // faces lascadas, sem suavizar
  o.computeVertexNormals();
  return o;
}
// amarração: voltas de fibra por cima do encaixe
function fibra() {
  const pts = [];
  for (let i = 0; i <= 120; i++) { const t = i / 120, a = t * Math.PI * 2 * 11; pts.push(new THREE.Vector3(Math.cos(a) * 0.0152, ENCAIXE - 0.055 + 0.085 * t, Math.sin(a) * 0.0158)); }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 150, 0.0034, 5);
}
function geo(p, uv, idx) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** itens: cena das ferramentas, de onde vem a madeira do cabo do machado. */
export function fazLanca(itens) {
  const g = new THREE.Group();
  g.name = 'lanca';
  let madeira = null;
  const m = itens.getObjectByName('machado');
  if (m) m.traverse((o) => { if (o.isMesh && !madeira) madeira = o.material; });
  madeira = madeira ? madeira.clone() : new THREE.MeshStandardMaterial();
  madeira.color.multiply(new THREE.Color('#c9b394')); madeira.name = 'lanca_madeira';
  g.add(
    new THREE.Mesh(haste(), madeira),
    new THREE.Mesh(ponta(), new THREE.MeshStandardMaterial({ name: 'lanca_ponta', color: '#a98d5c', roughness: 0.5, side: THREE.DoubleSide })),
    new THREE.Mesh(fibra(), new THREE.MeshStandardMaterial({ name: 'lanca_fibra', color: '#6d5637', roughness: 0.9 })),
  );
  return g;
}
