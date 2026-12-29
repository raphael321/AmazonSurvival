import { V, Malha, galho } from './mudas.js';

// Galho seco e quebrado logo abaixo da copa de algumas árvores grandes. Sem folha em volta, é onde a harpia
// pousa à vista de quem está no chão. Uma peça a mais da árvore, com a mesma casca (e o mesmo shader) do tronco.
const sorte = (id) => { let h = 2166136261; for (const c of String(id)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };

/** Mede tronco e copa e modela o galho. Devolve { geo, pouso: [x, y, z], dir: [x, z] } em metros, ou null se a copa é baixa demais. */
export function fazGalho(madeira, folha) {
  const T = madeira.attributes.position, F = folha.attributes.position, baixas = [];
  for (let i = 0; i < F.count; i++) baixas.push(F.getY(i));
  baixas.sort((a, b) => a - b);
  const q = (f, folga) => Math.min(9, baixas[Math.floor(baixas.length * f)] - folga);
  let y = q(0.02, 1.5); if (y < 4.2) y = q(0.07, 1.35); // ramo solto pendurado não conta como copa
  if (y < 4) return null;
  let cx = 0, cz = 0, n = 0, r = 0;
  const anel = []; for (let i = 0; i < T.count; i++) if (Math.abs(T.getY(i) - y) < 1.1) anel.push(i);
  if (anel.length < 8) return null;
  for (const i of anel) { cx += T.getX(i); cz += T.getZ(i); n++; }
  cx /= n; cz /= n; for (const i of anel) r += Math.hypot(T.getX(i) - cx, T.getZ(i) - cz) / n;
  const M = new Malha(), d = V(Math.cos(1), 0, Math.sin(1)), l = V(-d.z, 0, d.x), a = V(cx, y - 0.25, cz), tom = (t) => { const k = 0.8 + 0.35 * t; return [1.12 * k, 1.06 * k, 0.96 * k]; };
  const c = a.clone().addScaledVector(d, r + 1.9).add(V(0, 0.42, 0)), pt = galho(M, a, c, V(0, 0.1, 0), 0.13, 0.075, 8, 5, tom);
  galho(M, c.clone().addScaledVector(d, -0.03), c.clone().addScaledVector(d, 0.5).addScaledVector(l, 0.28).add(V(0, 0.3, 0)), V(0, 0, 0), 0.07, 0.018, 6, 2, tom); // ponta lascada
  galho(M, pt(0.55), pt(0.55).addScaledVector(l, -0.55).addScaledVector(d, 0.35).add(V(0, -0.12, 0)), V(0, 0, 0), 0.035, 0.012, 5, 2, tom);
  const p = pt(0.82);
  return { geo: M.geo(), pouso: [p.x, p.y + 0.08, p.z], dir: [d.x, d.z] };
}

/** Depois de registra(): cria as peças e avisa o pool quais árvores ganham o galho (p.seco). */
export function galhosSecos(pool, parte = 0.7) {
  const feitos = {};
  for (const sp of ['angelim', 'angelim2', 'matamata', 'matamata2', 'castanheira', 'sumauma', 'ipe', 'igapo']) {
    const T = pool.entries.get(`f:${sp}__T`), F = pool.entries.get(`f:${sp}__F`), g = T && F && fazGalho(T.geo, F.geo);
    if (!g) continue;
    pool.define(`f:${sp}__seco`, { geo: g.geo, mat: T.mat, cast: true, far: T.far }); feitos[sp] = g;
  }
  pool.enfeita = (p, m, out) => { const g = p.kind === 'tree' && feitos[p.sp]; if (g && sorte(p.id) < parte) { p.seco = g; out.push([`f:${p.sp}__seco`, m]); } };
}
