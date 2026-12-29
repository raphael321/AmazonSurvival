// Galhos onde uma ave grande pousa, achados na própria malha da árvore (em metros, no espaço da árvore).
// Serve galho quase deitado, com espaço livre em cima e pouca folha em volta: assim a ave fica à vista.
const celula = (x, y, z) => Math.floor(x) + 64 * (Math.floor(y) + 64 * Math.floor(z));

function grade(P) {
  const G = new Map();
  for (let i = 0; i < P.length; i += 3) { const c = celula(P[i] + 32, P[i + 1] + 2, P[i + 2] + 32); if (!G.has(c)) G.set(c, []); G.get(c).push(i); }
  return (x, y, z, r, f) => {
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) for (const i of G.get(celula(x + 32 + a, y + 2 + b, z + 32 + c)) || []) {
      const dx = P[i] - x, dy = P[i + 1] - y, dz = P[i + 2] - z;
      if (dx * dx + dy * dy + dz * dz < r * r) f(dx, dy, dz);
    }
  };
}
// pontos espalhados pelos triângulos, um a cada palmo ou menos: triângulo comprido de galho também conta
function pontos(g, passo) {
  const p = g.attributes.position, ix = g.index, n = (ix ? ix.count : p.count) / 3, C = [], N = [];
  for (let t = 0; t < n; t++) {
    const [A, B, D] = [0, 1, 2].map((k) => { const i = ix ? ix.getX(t * 3 + k) : t * 3 + k; return [p.getX(i), p.getY(i), p.getZ(i)]; });
    const u = B.map((v, k) => v - A[k]), v = D.map((q, k) => q - A[k]), m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...m) || 1;
    const k = Math.max(1, Math.min(12, Math.ceil(Math.max(Math.hypot(...u), Math.hypot(...v), Math.hypot(...u.map((q, i) => q - v[i]))) / passo)));
    for (let i = 0; i < k; i++) for (let j = 0; j < k - i; j++) {
      const a = (i + 1 / 3) / k, b = (j + 1 / 3) / k;
      C.push(A[0] + u[0] * a + v[0] * b, A[1] + u[1] * a + v[1] * b, A[2] + u[2] * a + v[2] * b); N.push(m[1] / l);
    }
  }
  return { C, N };
}

/** madeira, folha: geometrias da mesma árvore. Devolve [{ x, y, z, dx, dz, folhas }], do mais aberto ao mais fechado. */
export function achaPoleiros(madeira, folha, quantos = 5) {
  const { C, N } = pontos(madeira, 0.2), perto = grade(C), folhas = folha ? grade(pontos(folha, 0.4).C) : () => {}, achados = [];
  let alto = 0;
  for (let i = 1; i < C.length; i += 3) alto = Math.max(alto, C[i]);
  for (let i = 0; i < C.length; i += 3) {
    const x = C[i], y = C[i + 1], z = C[i + 2];
    if (N[i / 3] < 0.7 || Math.hypot(x, z) < 0.7 || y < alto * 0.35 || y < 4) continue;
    // direção do galho: onde está a madeira vizinha
    let xx = 0, xz = 0, zz = 0, yy = 0, sobre = 0, fundo = 0;
    perto(x, y, z, 0.95, (a, b, c) => { if (Math.abs(b) < 0.4) { xx += a * a; xz += a * c; zz += c * c; yy += b * b; } if (b > 0.22 && b < 0.95 && Math.hypot(a, c) < 0.5) sobre++; if (Math.hypot(a, c) < 0.3 && b < 0) fundo = Math.min(fundo, b); });
    if (sobre || xx + zz < 0.1 || yy > 0.35 * (xx + zz) || fundo < -0.75) continue; // sem espaço em cima, inclinado ou grosso demais (tronco)
    const ang = 0.5 * Math.atan2(2 * xz, xx - zz), l = xx + zz, reto = Math.hypot(xx - zz, 2 * xz) / l;
    if (reto < 0.6) continue; // forquilha
    let n = 0;
    folhas(x, y + 0.5, z, 1, () => n++);
    achados.push({ x, y, z, dx: Math.cos(ang), dz: Math.sin(ang), folhas: n });
  }
  achados.sort((a, b) => a.folhas - b.folhas || b.y - a.y);
  const bons = [];
  for (const a of achados) if (bons.length < quantos && bons.every((b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) > 1.5)) bons.push(a);
  return bons;
}
