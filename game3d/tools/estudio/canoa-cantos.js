// A canoa nos cantos difíceis: debaixo da casa e da ponte com o rio subindo, montado na capivara, obra em cima de obra, fogueira alagada, tecla E.
const { RIO, poeNivel, canoas: C, world: W, player: p, vida, obras, noite, montaria } = g, F = W.field; let ruim = 0;
const ok = (n, v, t = '') => { if (!v) ruim++; console.log('> ' + (v ? 'ok    ' : 'FALHOU'), n, t); }, dt = 1 / 60, nada = { quer: [0, 0], corre: false };
let q = null; for (let r = 100; r < 4000 && !q; r += 40) for (let a = 0; a < 6.2; a += 0.4) { const X = -352 + Math.cos(a) * r, Y = 608 + Math.sin(a) * r; if (F.H(X, Y) > 5 && F.H(X, Y) < 12 && F.slope(X, Y) < 0.08) { q = [X, Y]; break; } }
for (let i = 0; i < 40; i++) W.update(1, ...q); poeNivel(-27); const h = F.H(...q);
// casa: a fundação de verdade, com a canoa guardada embaixo na seca
const M = 48, c0 = { z: h + 36 };
const caixa = obras.corpos.fundacao.geometry.boundingBox; console.log('> assoalho', JSON.stringify([caixa.min.y, caixa.max.y].map((v) => v * M)));
const fala = { x: q[0], y: q[1], z: c0.z, ang: 0, r: 4 * M, casa: { pecas: [{ tipo: 'fundacao', vaga: [0, 0, 0, -1] }] } }; obras.casas.push(fala);
{ const c = C.nova(q[0] + 10, q[1], 0.3); let pior = 1e9; for (let z = -27; z < 26; z += 0.05) { poeNivel(z); C.update(dt, nada); const t = obras.assoalho(c.x, c.y); if (t) pior = Math.min(pior, t.z - (c.z + 17)); } ok('o casco não entra no assoalho', pior > -2, `folga ${pior.toFixed(1)}, saiu ${Math.hypot(c.x - q[0], c.y - q[1]) | 0}`); C.tira(c); }
obras.casas.pop();
// ponte
{ const P = []; for (let i = -14; i < 14; i++) for (let j = -14; j < 14; j++) { const b = W.bridges.forChunk(i, j); if (b) P.push(b); }
  let corta = 0, n = 0; for (const b of P.slice(0, 12)) { poeNivel(0); if (F.A(b.x, b.y) > -12) continue; for (let i = 0; i < 12; i++) W.update(1, b.x, b.y); const c = C.nova(b.x, b.y, Math.atan2(b.dy, b.dx) + 1.57); n++; for (let z = 0; z < 26; z += 0.1) { poeNivel(z); C.update(dt, nada); const t = W.bridges.porCima(c.x, c.y, 26); if (t && c.z + 17 > t.z + 2 && c.z < t.z) { corta++; break; } } C.tira(c); }
  ok('a ponte não corta o casco quando o rio sobe', !corta, `${corta} de ${n}`); }
// obra em cima de obra, e a tecla E
poeNivel(0); for (let i = 0; i < 40; i++) W.update(1, ...q); { const c = C.nova(q[0], q[1], 0); Object.assign(p, { x: q[0], y: q[1] + 36, z: h, swimming: false, grounded: true, salta: null, attack: null, hp: 100, subsolo: false, naCanoa: false }); vida.vai = vida.ato = null;
  const A = { m: new THREE.Matrix4() }, r = { ponto: new THREE.Vector3(q[0] + 30, h, q[1] + 8), bateu: true, prop: null, n: new THREE.Vector3(0, 1, 0) }; C.cabe(A, r, 0.8); ok('canoa em cima de canoa recusa', !A.pode, A.motivo);
  Object.assign(obras.alvo, { pode: false, motivo: null }); obras.solto('bau', r, 0); ok('baú dentro da canoa recusa', !obras.alvo.pode, obras.alvo.motivo);
  ok('de frente, oferece', !!C.oferta(-Math.PI / 2)); ok('de costas, não rouba o E', !C.oferta(Math.PI / 2)); C.tira(c); }
// fogueira alagada devolve a cuia
{ const f = obras.poeMovel('fogueira', new THREE.Matrix4().makeTranslation(q[0], h, q[1]), {}, true); vida.cuia = { onde: 'fogo', nivel: 0, tipo: 'barrenta' }; vida.cozinha.poePanela({ ang: 0, F: f, nivel: 1, tipo: 'barrenta', casca: false }, new THREE.Vector3(q[0], h, q[1])); vida.apagados(); ok('seca, a cuia fica', !!vida.cozinha.panela);
  poeNivel(26); noite.queima(dt); vida.apagados(); ok('alagada, a cuia volta', !vida.cozinha.panela && vida.cuia.onde === 'mao', JSON.stringify(vida.cuia)); ok('alagada não se usa', obras.perto('fogueira', q[0], q[1], h, 60) !== f); obras.esconde(f); poeNivel(0); }
return ruim ? ruim + ' FALHAS' : 'tudo certo';
