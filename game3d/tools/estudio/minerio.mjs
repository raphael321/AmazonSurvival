// Extrai minério de verdade, sem navegador: corpo, física, golpe, queda do pedaço e mochila. Mede a que distância do
// minério está o bico na hora da pancada. Uso: node tools/estudio/minerio.mjs [m|f]   (sai com erro se algo falhar)
import { abre, modelo } from './cru.mjs';
const corpo = process.argv[2] === 'f' ? 'f' : 'm', TETO = 9; // cm
const M = await abre("export { World3D } from './world3d.js'; export { DEFAULTS3D } from './field.js'; export { Cave } from './cave.js'; export { Waterfall } from './waterfall.js'; export { Combat, Inventory } from './combat.js'; export { PersonMesh } from './pessoa3d.js'; export { BICO } from './picareta.js'; export { mochila } from './itens.js'; export { Player } from '../../game/src/entities/player.js';"), { THREE } = M, V = THREE.Vector3;
const cena = new THREE.Scene(), W = new M.World3D(cena, { ...M.DEFAULTS3D }), wf = new M.Waterfall(cena, W); wf.build(wf.find(0, 0)); W.clearZones = wf.clearZones; const sp = wf.viewpoint() || W.findSpawn(0, 0);
for (let k = 0; k <= 6; k++) W.clearZones.push({ x: sp[0] + (wf.top[0] - sp[0]) * (k / 6), y: sp[1] + (wf.top[1] - sp[1]) * (k / 6), r: 170, corredor: true });
const C = new M.Cave(cena, W); C.build(C.find(...sp), null); W.cave = C;
const inv = new M.Inventory(); M.mochila.poe('picareta', 1); inv.sel = 'picareta'; const cb = new M.Combat(cena, W, { list: [] }, inv); cb.minerios = C.minerios; cb.corpo = () => corpo;
const P = new M.PersonMesh(cena), itens = new THREE.Group(); for (const n of ['facao', 'machado', 'espada', 'arco', 'lanca']) { const o = new THREE.Object3D(); o.name = n; itens.add(o); }
P.pedido = corpo; P.monta(await modelo(M, `assets/pessoa-${corpo}.glb`), { scene: itens }); P.chao = (x, y, z) => W.groundAt(x, y, z);
let ruim = 0, bicos = [], pancadas = 0, vazias = 0; const falha = (t) => { ruim++; console.log('FALHOU', t); }, tira = new V(), dt = 1 / 60;
for (const [i, v] of C.minerios.veios.entries()) {
  const lado = ((i * 37) % 7) / 7 - 0.43, l = 70 + (i * 23) % 40, a = Math.atan2(v.n[1], v.n[0]) + lado, x = v.x + Math.cos(a) * l, y = v.y + Math.sin(a) * l, p = new M.Player(x, y);
  p.z = C.gruta.chao(x, y, v.z + 20) + 1; p.height = 88; p.angle = a + Math.PI; p.weapon = 'picareta'; p.subsolo = true; p.grounded = true; p.escolheGolpe = (q, t) => cb.escolhe(q, t); P.attack = null;
  const antes = v.pedacos.filter((q) => q.estado === 'rocha').length; let clique = false, soltou = 0, n = 0;
  const ordens = { get clicked() { return clique; }, ordem: () => ({ dir: [0, 0], corre: false, pula: false }) };
  const bate = (q) => { // o quadro da pancada: a pose ainda é a do quadro anterior, então atualiza antes de medir
    P.update(q, 0); P.group.updateMatrixWorld(true); const alvo = q.attack.alvo; n++; const era = alvo?.quem?.vida;
    if (alvo?.tipo === 'minerio') { const f = C.minerios.face(alvo.quem); P.armas.picareta.localToWorld(tira.set(...M.BICO)); bicos.push([tira.distanceTo(alvo.quem.pos) - alvo.quem.r, v.tipo, i]); }
    cb.strike(q); if (era === undefined || alvo.quem.vida === era) vazias++; pancadas++;
  };
  for (let t = 0; t < 26 && v.pedacos.some((q) => q.estado === 'rocha'); t += dt) { clique = !p.attack; p.update(dt, ordens, W, [p.x + Math.cos(a + Math.PI) * 50, p.y + Math.sin(a + Math.PI) * 50], bate); P.update(p, dt); C.minerios.update(dt); }
  for (let t = 0; t < 3; t += dt) C.minerios.update(dt);
  soltou = v.pedacos.filter((q) => q.estado === 'chao').length;
  for (const q of v.pedacos) if (q.estado === 'chao') { const h = q.pos.y - C.floorAt(q.pos.x, q.pos.z, q.pos.y - 44); if (h < 0 || h > q.r) falha(`${v.tipo}: pedaço parou a ${h.toFixed(0)} do chão`); }
  const m0 = M.mochila.conta(v.tipo); let quis = 0; for (const q of v.pedacos) if (q.estado === 'chao') { quis += q.n_; C.minerios.recolhe(q); } const veio = M.mochila.conta(v.tipo) - m0;
  if (soltou < antes - 1) falha(`${v.tipo} ${i}: soltou ${soltou} de ${antes}`); if (veio !== quis) falha(`${v.tipo}: ${quis} no chão, ${veio} na mochila`);
  const B = bicos.filter((b) => b[2] === i).map((b) => b[0] / 0.48); console.log(`${i} ${v.tipo.padEnd(12)} de ${l} a ${(lado * 57).toFixed(0)}° · bico ${Math.min(...B).toFixed(0)} a ${Math.max(...B).toFixed(0)} cm · fim em ${Math.hypot(p.x - v.x, p.y - v.y).toFixed(0)}, altura ${(p.z - v.chao).toFixed(0)} · soltou ${soltou}/${antes} em ${n} pancadas, ${veio} na mochila`);
}
{ // jogo salvo: outra caverna igual volta com os mesmos pedaços tirados
  const c0 = new THREE.Scene(), D = new M.Cave(c0, W), s = JSON.parse(JSON.stringify(C.minerios.guarda())); D.build(C.mouthRaw || C.find(...sp), null);
  D.minerios.volta(s); for (let t = 0; t < 2; t += dt) D.minerios.update(dt);
  const conta = (X) => X.minerios.lista.map((p) => (p.estado === 'rocha' ? 'r' : p.n_)).join(); if (conta(C) !== conta(D)) falha('jogo salvo não voltou igual');
  console.log('salvo e aberto de novo:', s.length, 'pedaços fora da rocha,', JSON.stringify(s).length, 'letras');
}
const E = bicos.map((b) => b[0] / 0.48).sort((x, y) => x - y), q = (k) => E[Math.floor(k * (E.length - 1))].toFixed(1);
console.log(`${corpo}: ${pancadas} pancadas, ${vazias} no vazio · do bico até a superfície do minério: metade até ${q(0.5)} cm, 90% até ${q(0.9)} cm, pior ${q(1)} cm (negativo = cravado)`);
if (+q(0.9) > TETO) falha('bico longe do minério'); if (vazias / pancadas > 0.1) falha('pancadas no vazio demais');
process.exit(ruim ? 1 : 0);
