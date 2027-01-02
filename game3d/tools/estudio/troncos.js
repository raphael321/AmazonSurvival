// Mede a forma dos troncos nas malhas do jogo e devolve o src/troncos.js pronto.
// Uso: node tools/estudio/paredes.mjs tools/estudio/troncos.js > src/troncos.js   (sempre que a flora mudar)
const FAIXAS = [[0.35, 0.9], [0.9, 1.4], [1.4, 1.9], [1.9, 2.5], [2.5, 3.2], [3.2, 4]], P = g.world.pool, U = 48, saida = [];
const mede = (geo, [h0, h1]) => {
  const I = geo.index, A = geo.attributes.position, n = I ? I.count : A.count, R = 170, N = 2 * R + 1, cheio = new Uint8Array(N * N), v = [0, 1, 2].map(() => new THREE.Vector3());
  for (const t of [0.05, 0.5, 0.95]) { // corte deitado; conta de voltas, para partes que se cruzam não virarem furo
    const h = h0 + (h1 - h0) * t, lin = Array.from({ length: N }, () => []);
    for (let q = 0; q < n; q += 3) {
      const p = []; let sobe = null;
      for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(A, I ? I.getX(q + k) : q + k);
      for (let k = 0; k < 3; k++) { const a = v[k], b = v[(k + 1) % 3]; if ((a.y < h) === (b.y < h)) continue; const u = (h - a.y) / (b.y - a.y), c = [(a.x + (b.x - a.x) * u) * U, (a.z + (b.z - a.z) * u) * U]; if (a.y < h) p[0] = c; else p[1] = c; }
      if (!p[0] || !p[1]) continue;
      const [[x0, y0], [x1, y1]] = p, lo = Math.min(y0, y1), hi = Math.max(y0, y1);
      for (let j = Math.max(0, Math.ceil(lo + R)); j < N && j - R < hi; j++) { const y = j - R; if (y < lo) continue; lin[j].push([x0 + ((x1 - x0) * (y - y0)) / (y1 - y0), y1 > y0 ? 1 : -1]); }
    }
    lin.forEach((L, j) => { L.sort((a, b) => a[0] - b[0]); let w = 0; for (let k = 0; k + 1 < L.length; k++) { w += L[k][1]; if (w) for (let i = Math.max(0, Math.ceil(L[k][0] + R)); i < N && i - R <= L[k + 1][0]; i++) cheio[j * N + i] = 1; } });
  }
  const pts = [], borda = []; for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const c = j * N + i; if (cheio[c]) { pts.push([i, j]); if (!cheio[c - 1] || !cheio[c + 1] || !cheio[c - N] || !cheio[c + N]) borda.push([i, j]); } }
  let resta = pts.map(([i, j]) => { let d = 1e9; for (const [a, b] of borda) d = Math.min(d, (a - i) ** 2 + (b - j) ** 2); return [i, j, Math.sqrt(d) + 0.6]; }); const total = resta.length, out = [];
  while (resta.length > total * 0.015 && out.length < 70) { let m = resta[0]; for (const q of resta) if (q[2] > m[2]) m = q; if (m[2] < 1.3) break; out.push([m[0] - R, m[1] - R, Math.round(m[2] * 10) / 10]); resta = resta.filter(([i, j]) => Math.hypot(i - m[0], j - m[1]) > m[2] + 0.8); }
  return out;
};
const esp = arg ? arg.split(',') : ['sumauma', 'castanheira', 'angelim', 'matamata', 'angelim2', 'matamata2', 'ipe', 'igapo', 'acai', 'buriti', 'paxiuba', 'embauba', 'arvoreta', 'arvoreta2', 'arvoreta3', 'arvoreta4'];
for (const sp of esp) { const e = P.especies[sp], geo = P.entries.get(e.pecas.find((n) => /__[TB]$/.test(n))).geo; saida.push(`  ${sp}: [${FAIXAS.map((f) => `[${mede(geo, f).map((c) => c.join(', ')).join(', ')}]`).join(', ')}],`); }
return `// Feito por tools/estudio/troncos.js a partir das malhas: não editar à mão.
// Forma de cada tronco vista de cima, por faixa de altura: círculos [x, y, raio, ...] no tamanho 1 (48 = 1 m), com a árvore sem giro.
export const FAIXAS = ${JSON.stringify(FAIXAS.map((f) => f[1]))}; // até que altura (m) vale cada faixa
export const TRONCOS = {\n${saida.join('\n')}\n};`;
