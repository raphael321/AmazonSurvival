// Casa, cerca e árvore cortada: quem anda não atravessa parede, passa pela porta aberta e pelo lugar da árvore cortada.
// Uso: node tools/estudio/paredes.mjs tools/estudio/casa-solida.js
const W = g.world, S = W.streamer, F = W.field, O = g.obras, P = g.player, M = 48, out = []; let ruim = 0; const ok = (v, t) => { if (!v) ruim++; out.push((v ? 'ok   ' : 'ERRO ') + t); };
const compoe = () => { for (const c of S.chunks.values()) for (const p of c.props.list) if (!p.parts || p.falta) W.pool.compoe(p); W.physics.perto && (W.physics.perto.length = 0); };
const carrega = (x, y) => { const i = Math.floor(x / 1024), j = Math.floor(y / 1024); for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) if (!S.chunks.has(i + a + ',' + (j + b))) S.build(i + a, j + b, 0); compoe(); };
const anda = (x, y, z, a, n, v = 230, dt = 1 / 60, cada) => { const e = { x, y, z, vx: 0, vy: 0, vz: 0, height: 88, grounded: true }; for (let i = 0; i < n; i++) { const X = e.x, Y = e.y; e.x += Math.cos(a) * v * dt; e.y += Math.sin(a) * v * dt; W.resolve(e, 12, X, Y); e.z = W.stepZ(e, dt); if (cada?.(e)) return e; } return e; };
let C = null, menor = 1e9; for (let x = P.x - 3000; x < P.x + 3000; x += 90) for (let y = P.y - 3000; y < P.y + 3000; y += 90) { const h = F.H(x, y); if (h < 20) continue; let p = 0; for (let k = 0; k < 12 && p < menor; k++) for (const r of [100, 220]) p = Math.max(p, Math.abs(F.H(x + Math.cos(k * 0.524) * r, y + Math.sin(k * 0.524) * r) - h)); if (p < menor) { menor = p; C = [x, y, h]; } }
carrega(C[0], C[1]); for (const q of S.propsNear(C[0], C[1], 420)) W.cut.add(q.id); const [cx, cy, h0] = C, z = h0 + 4;
const c = { x: cx, y: cy, z, ang: 0.4, r: 4 * M, casa: new g.Casa() }; O.casas.push(c);
for (const [t, v] of [['fundacao', [0, 0, 0, -1]], ['parede_porta', [0, 0, 0, 0]], ['parede', [0, 1, 0, 0]], ['parede', [0, 0, 0, 1]], ['parede', [1, 0, 0, 1]], ['porta', [0, 0, 0, 0]]]) O.ergue(c, c.casa.poe(t, v, 0), true);
const dentro = (e) => { const [a, , b] = O.local(c, e.x, e.y); return Math.abs(a) < 1.2 && Math.abs(b) < 1.2; };
const roda = (dt, v = 230) => { let n = 0; for (let k = 0; k < 72; k++) { const a = k * 0.0873, x = cx - Math.cos(a) * 190, y = cy - Math.sin(a) * 190; if (((e) => { let d = false; anda(x, y, F.H(x, y), a, Math.round(1.6 / dt), v, dt, (q) => (d ||= dentro(q))); return d; })()) n++; } return n; };
const pr = c.casa.pecas.find((p) => p.tipo === 'porta').prop; out.push('peças ' + c.casa.pecas.map((p) => p.tipo).join(' ') + ' · centro dentro ' + dentro({ x: cx, y: cy }));
ok(roda(1 / 60) === 0, 'casa fechada, 60 quadros: ninguém entra'); ok(roda(0.05) === 0, 'casa fechada, 20 quadros por segundo: ninguém entra'); ok(roda(1 / 60, 620) === 0, 'casa fechada, empurrão de bicho: ninguém entra');
pr.ang = -1.75; O.giraPorta(pr); const n = roda(1 / 60); ok(n > 0, 'porta aberta: entra em ' + n + ' de 72 rumos');
// árvore cortada: some a parede, fica só o toco
let t = null; for (let k = 0; k < 60 && !t; k++) { const x = P.x + Math.cos(k) * k * 60, y = P.y + Math.sin(k) * k * 60; carrega(x, y); t = S.propsNear(x, y, 500).find((q) => q.kind === 'tree' && q.sp === 'castanheira' && !W.cut.has(q.id) && F.slope(q.x, q.y) < 0.2 && !S.propsNear(q.x, q.y, 170).some((o) => o !== q && (o.collider || o.phys))); }
const perto = () => { let m = 1e9; for (const l of [-6, 0, 6]) anda(t.x - 120, t.y + l, F.H(t.x - 120, t.y + l), 0, 70, 230, 1 / 60, (e) => { m = Math.min(m, Math.hypot(e.x - t.x, e.y - t.y)); }); return m; };
const antes = perto(); W.cut.add(t.id); const depois = perto(); g.combat.aoTombar(t, [0, 1]); const toco = perto();
ok(antes > 28, 'árvore em pé segura: chega a ' + antes.toFixed(0) + ' do centro'); ok(depois < 12, 'cortada, a parede some: chega a ' + depois.toFixed(0)); ok(toco < 12, 'o toco, baixo, se pisa: chega a ' + toco.toFixed(0));
return out.join('\n') + '\n' + (ruim ? ruim + ' erros' : 'tudo certo');
