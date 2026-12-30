// Cheia e seca sem desenhar: node tools/estudio/paredes.mjs tools/estudio/rio.js
const { RIO, poeNivel, rio, world: W, cave: c, player: p } = g, F = W.field, falhas = [], ok = (n, v, x = '') => { console.log(`> ${v ? 'ok   ' : 'FALHA'} ${n} ${x}`); if (!v) falhas.push(n); };
const CH = 26, SE = -27;
// 1. a boca da caverna fica seca: nenhum ponto do rasgo abaixo da cheia
let lo = 1e9, onde; for (let x = -420; x <= 420; x += 8) for (let y = -420; y <= 420; y += 8) { const X = c.mouth.x + x, Y = c.mouth.y + y; if (c.corteEm(X, Y) > -6) { const h = F.H(X, Y); if (h < lo) { lo = h; onde = [x, y]; } } }
ok('caverna acima da cheia', lo > CH + 3, Math.round(lo) + ' em ' + onde);
// 2. o mesmo ponto da várzea: seco na seca, com água na cheia
let v = null; for (let r = 200; r < 3000 && !v; r += 20) for (let a = 0; a < 6.3; a += 0.3) { const x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r, h = F.H(x, y); if (h > 4 && h < 10 && F.slope(x, y) < 0.1 && !W.noTronco(x, y, h, 30) && !c.inside(x, y, h)) { v = [x, y, h]; break; } }
const corpo = (x, y) => ({ x, y, z: W.groundZ(x, y), vx: 0, vy: 0, vz: 0, grounded: true, height: 88 });
const solta = (e, s) => { for (let t = 0; t < s; t += 1 / 60) W.stepZ(e, 1 / 60); return e; };
poeNivel(CH); let e = solta(corpo(v[0], v[1]), 1); ok('várzea alagada: anda no fundo', !e.swimming && Math.abs(e.z - v[2]) < 1, `chão ${v[2].toFixed(1)} corpo ${e.z.toFixed(1)}`);
// 3. no rio: nada na altura da água, em qualquer nível, e acompanha a subida
let q = null; for (let r = 200; r < 5000 && !q; r += 40) for (let a = 0; a < 6.3; a += 0.2) { const x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r; if (F.H(x, y) < -98) { q = [x, y]; break; } }
for (const N of [SE, 0, CH]) { poeNivel(N); e = solta(corpo(...q), 3); ok('nada com o rio em ' + N, e.swimming && Math.abs(e.z - (N - 56)) < 3, e.z.toFixed(1)); }
for (let N = CH; N > SE; N -= 0.02) { poeNivel(N); W.stepZ(e, 1 / 60); } ok('desce com o rio', e.swimming && Math.abs(e.z - (SE - 56)) < 4, e.z.toFixed(1));
// 4. pontes na cheia: dá para atravessar a pé
poeNivel(CH); const P = []; for (let i = -14; i < 14; i++) for (let j = -14; j < 14; j++) { const b = W.bridges.forChunk(i, j); if (b) P.push(b); }
let nada = 0; for (const b of P) { const z = b.deckZ; if (z < CH - 20) nada++; } ok('pontes', nada === 0, `${P.length} pontes, ${P.filter((b) => b.deckZ < CH).length} com água por cima do tabuleiro`);
// 5. o relógio: dormir conta, relógio para trás não
const H0 = g.CLIMA.hora; rio.t = 0; rio.antes = null; rio.update(); ok('começa no nível do mapa', Math.abs(RIO.z) < 0.01, RIO.z.toFixed(3));
g.CLIMA.hora = 18; rio.antes = 18; g.CLIMA.hora = 5; rio.update(); ok('dormir faz subir', RIO.z > 15, RIO.z.toFixed(1));
const t = rio.t; g.CLIMA.hora = 4; rio.update(); ok('relógio para trás não conta', rio.t === t);
rio.volta({ t: 54 }); ok('volta do salvo', Math.abs(RIO.z - SE) < 0.5, rio.faseAgora); g.CLIMA.hora = H0; rio.t = 0; rio.antes = null;
// 6. fundo do rio na seca
let n = 0, m = 0; poeNivel(SE); for (let x = -4000; x < 4000; x += 50) for (let y = -4000; y < 4000; y += 50) { const a = F.A(x, y); if (a < -50) n++; if (a < 0) m++; } ok('na seca ainda há rio fundo', n > 500, `${n} pontos fundos, ${m} com água, de 25600`);
poeNivel(0); return falhas.length ? 'FALHAS: ' + falhas.join(' | ') : 'tudo certo';
