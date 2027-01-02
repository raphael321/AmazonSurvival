// A canoa no mundo de verdade, sem desenhar: node tools/estudio/paredes.mjs tools/estudio/canoa-jogo.js
const { RIO, poeNivel, canoas: C, world: W, player: p, vida, mochila, obras } = g, F = W.field, falhas = [], ok = (n, v, x = '') => { console.log(`> ${v ? 'ok   ' : 'FALHA'} ${n} ${x}`); if (!v) falhas.push(n); };
let dt = 1 / 60; const G = 100.8, CH = 26, SE = -27, tudo = (x, y) => { for (let i = 0; i < 60; i++) W.update(1, x, y); };
let ultimo = null, pico = 0, dentroT = 0, chao = 0, fundo = 0, n = 0;
const confere = () => { const c = C.lista[0]; if (!c) return; n++; if (![c.x, c.y, c.z, c.ang, c.u, c.bico, c.rola, p.x, p.y, p.z].every(Number.isFinite)) throw new Error('número inválido'); if (ultimo) pico = Math.max(pico, Math.hypot(c.x - ultimo[0], c.y - ultimo[1]) / dt, Math.abs(c.z - ultimo[2]) / dt); ultimo = [c.x, c.y, c.z]; if (C.apertada(c)) dentroT++; let d = 0; for (const t of [-0.95, -0.6, 0, 0.6, 0.95]) { const [x, y] = C.em(c, t * G); d = Math.max(d, F.H(x, y) - (c.z + t * G * Math.sin(c.bico)) - 0.17 * Math.abs(t) ** 3.4 * 48); } chao = Math.max(chao, d); if (d > 4) fundo++; };
// anda um tempo com uma ordem fixa no mundo (ou função)
const passa = (s, quer = [0, 0], corre = false, para) => { for (let t = 0; t < s; t += dt) { let q = vida.vai ? vida.ordem([0, 0]) : typeof quer === 'function' ? quer() : quer; if (vida.vai) vida.vai.t += dt; const leva = C.update(dt, { quer: q, corre }); if (!leva) { const x = p.x, y = p.y; p.vx = q[0] * 115; p.vy = q[1] * 115; p.x += p.vx * dt; p.y += p.vy * dt; W.resolve(p, 11, x, y); p.z = W.stepZ(p, dt); } C.acerta(); C.pose(dt); confere(); if (para?.()) return t; } return s; };
const poe = (x, y) => { Object.assign(p, { x, y, z: W.groundZ(x, y), vx: 0, vy: 0, vz: 0, swimming: false, grounded: true, salta: null, attack: null, subsolo: false }); };
poeNivel(0);
// margem mansa com rio fundo ao lado
let L = null; for (let r = 300; r < 5000 && !L; r += 30) for (let a = 0; a < 6.28 && !L; a += 0.2) { const x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r, h = F.H(x, y); if (h < 6 || h > 16 || F.slope(x, y) > 0.14) continue; for (let k = 0; k < 16; k++) { const b = k * 0.3927, H = (d) => F.H(x + Math.cos(b) * d, y + Math.sin(b) * d); if (H(180) < -8 && H(300) < -60 && H(900) < -60 && H(-160) > 6 && H(-160) < 26) { L = { x, y, b }; break; } } }
ok('achou margem', !!L, L && `${L.x | 0}, ${L.y | 0}`); tudo(L.x, L.y);
const fx = Math.cos(L.b), fy = Math.sin(L.b); poe(L.x - fx * 180, L.y - fy * 180);
// 1. fazer: o alvo de obras no lugar
const A = { m: new THREE.Matrix4() }, alvo = (x, y, a) => { C.cabe(A, { ponto: { x, y: F.H(x, y), z: y }, bateu: true, prop: null }, Math.PI / 2 - a); return A.pode ? 'pode' : A.motivo; };
let lugar = null; for (const l of [0, 30, -30, 60, -60, 90, -90]) for (const d of [0, 30, 60, -30]) if (!lugar && alvo(L.x + fx * d - fy * l, L.y + fy * d + fx * l, L.b) === 'pode') lugar = [L.x + fx * d - fy * l, L.y + fy * d + fx * l];
ok('cabe na margem', !!lugar, alvo(L.x, L.y, L.b)); lugar ||= [L.x, L.y]; alvo(...lugar, L.b);
{ let m = null; for (let r = 800; r < 4000 && !m; r += 50) for (let a = 0; a < 6; a += 0.3) { const x = L.x + Math.cos(a) * r, y = L.y + Math.sin(a) * r; if (F.H(x, y) > 120 && F.slope(x, y) < 0.1) { m = [x, y]; break; } } ok('longe do rio recusa', m && alvo(...m, 0) !== 'pode', m && A.motivo); alvo(...lugar, L.b); }
const c = C.nova(...lugar, L.b); passa(0.5); ok('assenta na areia', c.toca > 0.2 && Math.abs(c.vz) < 1, `toca ${c.toca.toFixed(2)} bico ${(c.bico * 57).toFixed(0)}° rola ${(c.rola * 57).toFixed(0)}°`);
// 2. empurrar até boiar
poe(...C.em(c, -122)); let o = C.oferta(); ok('oferece empurrar', o && /empurrar/.test(o.texto), o?.texto); o?.faz(); passa(3, [0, 0], false, () => C.empurra); ok('pegou na ponta', C.empurra, C.estado);
const x0 = c.x, y0 = c.y, tB = passa(12, [fx, fy], false, () => c.boia > 0.5); ok('empurra até boiar', c.boia > 0.5, `${tB.toFixed(1)} s, ${(Math.hypot(c.x - x0, c.y - y0) / 48).toFixed(1)} m`);
C.aperta(); passa(4, [0, 0], false, () => C.dentro); ok('entra', C.dentro, C.estado); ok('sentado no banco', Math.hypot(p.x - C.assento(c)[0], p.y - C.assento(c)[1]) < 1 && !p.swimming);
// 3. remar
const rumo = [fx, fy]; pico = 0; passa(4, rumo); const v1 = Math.hypot(c.u, c.w); let soma = 0, k = 0; passa(3, rumo, false, () => { soma += c.u; k++; }); const calmo = soma / k; soma = k = 0; passa(3, rumo, true); passa(3, rumo, true, () => { soma += c.u; k++; }); const forte = soma / k;
ok('velocidade', calmo > 85 && calmo < 150 && forte > calmo * 1.25 && forte < 230, `calmo ${(calmo / 48).toFixed(2)} m/s, forte ${(forte / 48).toFixed(2)} m/s`);
let D = null; for (let r = 200; r < 6000 && !D; r += 60) for (let a = 0; a < 6.28; a += 0.3) { const x = L.x + Math.cos(a) * r, y = L.y + Math.sin(a) * r; if ([0, 1, 2, 3].every((i) => F.H(x + Math.cos(i * 1.57) * 130, y + Math.sin(i * 1.57) * 130) < -75) && W.bridges.distToDeck(x, y) > 300) { D = [x, y]; break; } } tudo(...D); Object.assign(c, { x: D[0], y: D[1], u: 0, w: 0, gira: 0 }); ultimo = null;
const a0 = c.ang; passa(1.6, () => [Math.cos(a0 + 1.57), Math.sin(a0 + 1.57)]); const g1 = C.lado; passa(3, () => [Math.cos(a0 + 1.57), Math.sin(a0 + 1.57)]); ok('vira 90 graus em 4,6 s', Math.abs(Math.sin(c.ang - a0 - 1.57)) < 0.5 && g1 === 1, `${((c.ang - a0) * 57).toFixed(0)}°, rema do lado ${g1}`);
passa(4); ok('para sozinha', Math.abs(c.u) < 45, c.u.toFixed(0)); passa(3, () => [-Math.cos(c.ang), -Math.sin(c.ang)]); ok('rema para trás', c.u < -20, c.u.toFixed(0)); passa(4);
// 4. nível: sobe e desce com quem está dentro
for (const [de, ate] of [[0, CH], [CH, SE], [SE, 0]]) for (let N = de; Math.abs(N - ate) > 0.1; N += Math.sign(ate - de) * 0.1) { poeNivel(N); passa(dt); } ok('acompanha o rio', Math.abs(c.z - (RIO.z - 6.2)) < 3 || c.toca > 0, (c.z - RIO.z).toFixed(1));
// 5. passeio às cegas: bate em tudo, nunca entra em nada nem salta
poeNivel(CH); pico = dentroT = chao = fundo = n = 0; ultimo = null; let s = 7, rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, q = [1, 0], andou = 0, xa = c.x, ya = c.y; for (let i = 0; i < 30; i++) { const a = c.ang + (c.toca > 0.3 ? Math.PI : (rnd() - 0.5) * 3); q = [Math.cos(a), Math.sin(a)]; W.update(1, c.x, c.y); passa(5, q, rnd() > 0.5); andou += Math.hypot(c.x - xa, c.y - ya); xa = c.x; ya = c.y; if (!C.ativo) break; }
ok('passeio na cheia', C.dentro && andou > 6000, `${(andou / 48).toFixed(0)} m em ${n} quadros`); ok('nunca salta', pico < 420, pico.toFixed(0)); ok('nunca dentro de tronco', dentroT < n * 0.004, dentroT); const sob = (nome) => ok(nome, chao < 12 && fundo < n * 0.002, `${chao.toFixed(1)}, ${fundo} de ${n} quadros com mais de 4`); sob('nunca sob o chão');
// o mesmo com o computador engasgando (20 quadros por segundo) e com o rio no meio e baixo: a proa bate na margem e não entra nela
for (const [passo, N] of [[20, CH], [20, 0], [60, 0], [60, SE], [20, SE]]) { dt = 1 / passo; poeNivel(N); chao = fundo = n = 0; W.update(1, ...D); Object.assign(c, { x: D[0], y: D[1], u: 0, w: 0, gira: 0 }); C.assenta(c, 0); for (let i = 0; i < 12; i++) { const a = c.ang + (c.toca > 0.3 ? Math.PI : (rnd() - 0.5) * 3); W.update(1, c.x, c.y); passa(5, [Math.cos(a), Math.sin(a)], rnd() > 0.5); } sob(`nunca sob o chão, ${passo} quadros, rio em ${N}`); }
dt = 1 / 60; poeNivel(CH); Object.assign(c, { x: D[0], y: D[1], u: 0, w: 0, gira: 0 }); C.assenta(c, 0); passa(1);
// 6. a água baixa: encalha onde está e a pessoa sai a pé
const onde = [c.x, c.y]; for (let N = CH; N > SE; N -= 0.15) { poeNivel(N); passa(dt); } passa(1); ok('na seca não anda sozinha longe', Math.hypot(c.x - onde[0], c.y - onde[1]) < 260, `toca ${c.toca.toFixed(2)}, ${Math.hypot(c.x - onde[0], c.y - onde[1]).toFixed(0)}`);
C.aperta(); passa(4, [0, 0], false, () => !C.estado); ok('sai', !C.estado && !p.naCanoa, C.estado || ''); passa(1); const e = { ...p }; W.resolve(e, 11, p.x, p.y); ok('de pé fora do casco', C.longe(c).d > 6 && Math.hypot(e.x - p.x, e.y - p.y) < 6, C.longe(c).d.toFixed(0));
// 7. no fundo: sai para a água e volta a subir nadando
poeNivel(0); 
tudo(...D); Object.assign(c, { x: D[0], y: D[1], u: 0, w: 0, gira: 0 }); C.assenta(c, 0); C.desenha(c, 0); C.jaDentro(c); passa(0.5); C.aperta(); passa(4, [0, 0], false, () => !C.estado); ok('sai para a água', p.swimming, C.estado || ''); passa(1); o = C.oferta(); ok('nadando oferece entrar', /entrar/.test(o?.texto || ''), o?.texto); o?.faz(); passa(3, [0, 0], false, () => C.dentro); ok('sobe da água', C.dentro);
// 8. salvar
const G1 = JSON.parse(JSON.stringify(C.guarda())); C.larga(); C.tira(c); ok('tira', !C.lista.length && !W.obras.some((q) => q.tipo === 'canoa')); C.volta(G1); C.chega(); ok('volta do salvo, sentado', C.dentro && Math.hypot(C.lista[0].x - D[0], C.lista[0].y - D[1]) < 80); 
// 9. desmaio larga
C.larga(); ok('larga', !C.estado && !p.naCanoa && !p.monta); C.tira(C.lista[0]); poeNivel(0);
return falhas.length ? 'FALHAS: ' + falhas.join(' | ') : 'tudo certo';
