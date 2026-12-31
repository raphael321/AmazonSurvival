// O que caiu com a física e as lendas: o Boitatá sobe na tora que rolou, e golpe não passa por parede nem paliçada.
// Uso: node tools/estudio/paredes.mjs tools/fisica/lendas.js
const W = g.world, S = W.streamer, F = W.field, O = g.obras, P = g.player, M = 48, L = g.lendas, out = []; let ruim = 0; const ok = (v, t) => { if (!v) ruim++; out.push((v ? 'ok   ' : 'ERRO ') + t); };
for (let i = 0; i < 300 && !(L.corpos.boitata && L.corpos.mapinguari && W.fisica); i++) await new Promise((r) => setTimeout(r, 200));
ok(!!W.fisica, 'o motor ligou');
let C = null, menor = 1e9; for (let x = P.x - 3000; x < P.x + 3000; x += 90) for (let y = P.y - 3000; y < P.y + 3000; y += 90) { const h = F.H(x, y); if (h < 30) continue; let p = 0; for (let k = 0; k < 12 && p < menor; k++) for (const r of [120, 260]) p = Math.max(p, Math.abs(F.H(x + Math.cos(k * 0.524) * r, y + Math.sin(k * 0.524) * r) - h)); if (p < menor) { menor = p; C = [x, y, h]; } }
const [cx, cy, h0] = C, i0 = Math.floor(cx / 1024), j0 = Math.floor(cy / 1024); for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) if (!S.chunks.has(i0 + a + ',' + (j0 + b))) S.build(i0 + a, j0 + b, 0); for (const q of S.propsNear(cx, cy, 520)) W.cut.add(q.id); W.physics.perto && (W.physics.perto.length = 0);
// toras que rolam de verdade
const eixo = new THREE.Vector3(0, 0, 1), n0 = W.obras.length; g.combat.aoTombar({ id: 'prova', sp: 'angelim', x: cx, y: cy - 150, z: h0, collider: 26 }, [0, 1], { em: (d) => ({ pos: new THREE.Vector3(cx, h0 + 40, cy - 150 + d), eixo }) });
const longe = { x: 1e6, y: 1e6, z: 0 }; let t = 0; for (; t < 16 && W.fisica.coisas.length; t += 1 / 60) W.fisica.update(1 / 60, longe);
const T = W.obras.slice(n0).filter((p) => p.sp === 'tora'); ok(T.length >= 3 && T.every((p) => !p.solta && p.quat), T.length + ' toras pararam em ' + t.toFixed(1) + ' s');
const p = T[1], e = p.m.elements, k = M * p.s, c = [e[12] + e[4] * 0.15, e[13] + e[5] * 0.15, e[14] + e[6] * 0.15], topo = c[1] + 0.155 * k, a = Math.atan2(e[2], e[0]) + Math.PI / 2; // atravessa a tora pelo meio
const passa = (mundo) => { const B = L.corpos.boitata, d = { x: c[0] - Math.cos(a) * 420, y: c[2] - Math.sin(a) * 420, z: h0, a, speed: 120, t: 0, ergue: 0, olha: 0, boca: 0, forca: 1 }; let dentro = 0, vezes = 0, baixo = 1e9; B.rastro = null;
for (let q = 0; q < 60 * 9; q++) {
  d.x += Math.cos(a) * 2; d.y += Math.sin(a) * 2; d.z = W.groundZ(d.x, d.y); d.t += 1 / 60; B.update(d, mundo, 1 / 60);
  for (const v of B.Pt) { const l = ((v.x - c[0]) * e[0] + (v.z - c[2]) * e[2]) / k, r = Math.abs((v.x - c[0]) * e[2] - (v.z - c[2]) * e[0]) / k; if (Math.abs(l) < 0.5 * k && r < 4) { vezes++; const s = v.y - topo; baixo = Math.min(baixo, s); if (s < 0) dentro++; } }
}
return { vezes, dentro, baixo }; };
const r1 = passa(W), r0 = passa(Object.create(W, { obras: { value: [] } })); // o segundo não enxerga a tora: mostra que a prova pega
ok(r1.vezes > 100 && !r1.dentro && r0.dentro > 0, 'Boitatá por cima da tora: ' + r1.vezes + ' passagens, ' + r1.dentro + ' dentro dela, folga menor ' + r1.baixo.toFixed(1) + ' (sem enxergar a tora: ' + r0.dentro + ' dentro)'); L.esconde();
// golpe do Mapinguari
const casa = { x: cx + 300, y: cy, z: h0 + 4, ang: 0, r: 4 * M, casa: new g.Casa() }; O.casas.push(casa); for (const [q, v] of [['fundacao', [0, 0, 0, -1]], ['parede', [0, 0, 0, 0]], ['parede', [0, 1, 0, 0]], ['parede', [0, 0, 0, 1]], ['parede', [1, 0, 0, 1]]]) O.ergue(casa, casa.casa.poe(q, v, 0), true);
const poe = (x, y) => Object.assign(P, { x, y, z: h0 + 10 }); poe(casa.x, casa.y); let tapa = 0; for (let q = 0; q < 24; q++) { const r = q * 0.262; if (L.tapado({ x: casa.x + Math.cos(r) * 125, y: casa.y + Math.sin(r) * 125, z: h0 })) tapa++; }
ok(tapa === 24, 'dentro da casa o golpe não passa em ' + tapa + ' de 24 rumos'); const R = 3 * M, n = 9, D = new THREE.Vector3(), px = cx - 300; for (let q = 0; q < n; q++) { const r = q * 6.2832 / n, x = px + Math.cos(r) * R, y = cy + Math.sin(r) * R; O.poeMovel('palicada', new THREE.Matrix4().makeRotationY(Math.PI / 2 - r).scale(D.set(M, M, M)).setPosition(x, F.H(x, y), y)); }
poe(px, cy); tapa = 0; for (let q = 0; q < 24; q++) { const r = q * 0.262; if (L.tapado({ x: px + Math.cos(r) * 200, y: cy + Math.sin(r) * 200, z: h0 })) tapa++; }
ok(tapa === 24, 'dentro da paliçada o golpe não passa em ' + tapa + ' de 24 rumos'); poe(cx, cy - 420); ok(!L.tapado({ x: cx + 100, y: cy - 420, z: h0 }), 'em campo aberto passa');
return out.join('\n') + '\n' + (ruim ? ruim + ' erros' : 'tudo certo');
