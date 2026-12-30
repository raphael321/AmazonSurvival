// O jogador anda igual em qualquer taxa de quadros? Roda no Node, com o Player e o mundo de verdade, a 20, 30, 60, 144 e 240 quadros
// por segundo. Também confere a diagonal, o direcional do controle, o limite do mapa e um quadro parado de 3 s.
// uso: node tools/estudio/ritmo.mjs      RAIZ=outra versão do game3d para comparar (só a parte das taxas)
import { abre } from './cru.mjs';
const { THREE, World3D, Player, andar, ctl } = await abre("export { World3D } from './world3d.js'; export { Player } from '../../game/src/entities/player.js'; export * as andar from './andar.js'; export * as ctl from './controles.js';");
const TAXAS = [20, 30, 60, 144, 240], W = new World3D(new THREE.Scene(), {}), f = W.field;
let ruim = 0; const diz = (ok, t) => { if (!ok) ruim++; console.log(ok ? 'ok  ' : 'RUIM', t); };
const livre = { field: f, resolve() {}, groundZ: () => 0, physics: W.physics };
const plano = { ...livre, stepZ: (e, dt) => W.physics.stepZ.call({ inDeepWater: () => false, groundAt: () => 0, world: { field: { H: () => 0 } } }, e, dt) };
// roteiro: função do tempo -> { dir, corre, pula, clicked }
function roda(mundo, hz, seg, roteiro, x = 0, y = 0, z = 0) {
  const p = new Player(x, y); p.z = z; p.grounded = true; let alto = 0, vmax = 0, t = 0; const dt = 1 / hz;
  for (let i = 0; i < Math.round(seg * hz); i++, t += dt) {
    const o = roteiro(t + 1e-9, p, t < 1e-6), ax = p.x, ay = p.y;
    p.update(dt, { get clicked() { return !!o.clicked; }, ordem: () => ({ dir: o.dir, corre: !!o.corre, pula: !!o.pula }) }, mundo, [p.x + 100, p.y], null);
    alto = Math.max(alto, p.z); vmax = Math.max(vmax, Math.hypot(p.x - ax, p.y - ay) / dt);
  }
  return { x: p.x - x, y: p.y - y, alto, vmax };
}
const compara = (nome, r, campo, folga) => { const v = r.map((q) => q[campo]), d = Math.max(...v) - Math.min(...v); diz(d <= folga, `${nome}: ${v.map((n) => n.toFixed(2)).join(' | ')} (diferença ${d.toFixed(2)}, até ${folga})`); };
console.log('quadros por segundo:', TAXAS.join(' | '));
compara('andar 2 s, unidades', TAXAS.map((h) => roda(plano, h, 2, () => ({ dir: [1, 0] }))), 'x', 0.05);
compara('correr 2 s', TAXAS.map((h) => roda(plano, h, 2, () => ({ dir: [1, 0], corre: true }))), 'x', 0.05);
compara('quatro arranques e paradas de 0,5 s', TAXAS.map((h) => roda(plano, h, 4, (t) => ({ dir: Math.floor(t / 0.5) % 2 ? [0, 0] : [1, 0], corre: true }))), 'x', 0.05);
const golpe = { toca: 0.35, solta: 0.5, dura: 0.8 };
compara('avanço do golpe (30 e a parada)', TAXAS.map((h) => roda(plano, h, 1.2, (t, p, ini) => { if (ini) p.attack = { t: 0, hit: false, aim: 0, golpe, anda: 30 }; return { dir: [0, 0] }; })), 'x', 0.3);
compara('altura do pulo', TAXAS.map((h) => roda(plano, h, 1, (t, p, ini) => ({ dir: [0, 0], pula: ini }))), 'alto', 1.1);
// ladeiras: em muitos pontos do mapa, até onde se sobe em 1,5 s
{
  const casos = []; for (let k = 0; casos.length < 60 && k < 40000; k++) { const x = (k * 137.7) % 6000 - 3000, y = (k * 91.3) % 6000 - 3000, h = f.H(x, y), s = f.slope(x, y); if (h > 5 && s > 0.8 && s < 3) { const gx = f.H(x + 8, y) - f.H(x - 8, y), gy = f.H(x, y + 8) - f.H(x, y - 8), l = Math.hypot(gx, gy); casos.push([x, y, h, gx / l, gy / l]); } }
  const M = { field: f, params: W.params, resolve: (e, rad, px, py) => W.resolve.call({ field: f, params: W.params, physics: { bodiesNear: () => [] }, empurraDoTronco: () => false }, e, rad, px, py), stepZ: (e) => Math.max(0, f.H(e.x, e.y)) };
  const sobe = [30, 60, 144].map((hz) => casos.map(([x, y, h, gx, gy]) => roda(M, hz, 1.5, () => ({ dir: [gx, gy] }), x, y, h)).map((r) => Math.hypot(r.x, r.y)));
  const dif = casos.map((_, i) => Math.abs(sobe[1][i] - sobe[2][i])), n = dif.filter((d) => d > 12).length;
  diz(n <= casos.length * 0.05, `ladeiras: ${n} de ${casos.length} terminam a mais de 12 unidades entre 60 e 144 quadros (média andada ${sobe.map((l) => (l.reduce((a, b) => a + b, 0) / l.length).toFixed(1)).join(' | ')} a 30 | 60 | 144)`);
}
if (andar && ctl) {
  const base = { fwd: [Math.cos(0.7), Math.sin(0.7)], right: [-Math.sin(0.7), Math.cos(0.7)] };
  const teclado = (...t) => ({ down: (...c) => c.some((k) => t.includes(k)), hit: () => false });
  const vel = (...t) => { const c = new ctl.Controles(teclado(...t)); const dir = andar.paraOMundo(c.eixo(), base); return roda(plano, 60, 2, () => ({ dir, corre: c.segura('corre') })).vmax; };
  const w = vel('KeyW'), wd = vel('KeyW', 'KeyD'); diz(Math.abs(w - wd) < 0.01, `W ${w.toFixed(2)} e W+D ${wd.toFixed(2)} por segundo`);
  diz(Math.abs(vel('KeyW', 'KeyD', 'ShiftLeft') - vel('KeyW', 'ShiftLeft')) < 0.01, 'correndo na diagonal, a mesma velocidade');
  diz(vel('KeyW', 'KeyS') === 0, 'teclas opostas se anulam');
  const pad = (x, y, b = []) => { const l = { axes: [x, y, 0, 0], mapping: 'standard', connected: true, buttons: Array.from({ length: 17 }, (_, i) => ({ value: b.includes(i) ? 1 : 0, pressed: b.includes(i) })) }; Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { getGamepads: () => [null, l] } }); };
  const c = new ctl.Controles(teclado()), len = () => Math.hypot(...c.eixo());
  pad(0.1, 0.05); c.le(); diz(len() === 0, 'direcional solto não anda');
  pad(0.57, 0); c.le(); diz(Math.abs(len() - 0.5) < 0.01, `direcional pela metade: ${len().toFixed(2)}`);
  pad(1, -1); c.le(); diz(Math.abs(len() - 1) < 1e-9, `direcional no canto: ${len().toFixed(2)}`);
  pad(0, -1, [0]); c.le(); const um = c.aperta('pula'); c.le(); diz(um && !c.aperta('pula') && c.segura('pula'), 'botão do pulo vale uma vez por aperto');
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { getGamepads() { throw new Error('proibido'); } } }); c.le(); diz(len() === 0, 'controle proibido pela página: segue sem ele');
  const e = { x: andar.LIMITE + 90, y: -10, vx: 200, vy: 50 }; diz(andar.dentroDoMapa(e) && e.x === andar.LIMITE && e.vx === 0 && e.vy === 50 && e.y === -10, 'limite do mapa: para de ir para fora e continua ao longo dele');
  diz(!andar.dentroDoMapa({ x: 5, y: 5, vx: 1, vy: 1 }), 'dentro do mapa nada muda');
  diz(andar.tempoDoQuadro(3000) === 0.05 && andar.tempoDoQuadro(-4) === 0 && Math.abs(andar.tempoDoQuadro(1000 / 144) - 1 / 144) < 1e-12, 'aba parada por 3 s vale um quadro de 0,05 s');
}
console.log(ruim ? ruim + ' falhas' : 'tudo certo'); process.exit(ruim ? 1 : 0);
