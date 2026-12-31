// Prova das quedas (fisica.js, tombo.js) no mundo de verdade, sem navegador. Uso: node tools/fisica/quedas.mjs [arvore] [mata] [toras] [largar] [casa] [pedra] [agua] [bichos [onca] [cutia] [paca]] [salvo] [custo]
import { readFileSync } from 'node:fs';
import { abre, modelo, raiz } from '../estudio/cru.mjs';
const J = await abre("export { World3D } from './world3d.js'; export { Fisica } from './fisica.js'; export { Coleta } from './coleta.js'; export { RIO, poeNivel } from './nivel.js'; export { Dinos, SPECIES } from './dinos.js'; export { RigBody } from './rigs.js';");
const { THREE, World3D, Fisica, Coleta, Dinos, RigBody, SPECIES, RIO, poeNivel } = J, DT = 1 / 60, M = 48;
let semente = 7; Math.random = () => { semente = (semente * 1664525 + 1013904223) >>> 0; return semente / 4294967296; };
const pedidas = process.argv.slice(2), quer = (n) => !pedidas.length || pedidas.includes(n); let ruim = 0;
const diz = (ok, t) => { if (!ok) ruim++; console.log(ok ? 'ok  ' : 'NÃO ', t); };
const cena = new THREE.Scene(), W = new World3D(cena, {}), H = (x, y) => W.field.H(x, y), f1 = (v) => v.toFixed(1), f2 = (v) => v.toFixed(2);
const enche = (x, y) => { W.streamer.clear(); for (let i = 0; i < 400; i++) { W.streamer.update(x, y); if (!W.streamer.stats.queue) break; } };
W.fisica = await Fisica.abre(W, { scene: cena, bytes: readFileSync(raiz + '/www/assets/rapier.wasm') }); W.fisica.bichos = true;
const caixa = new THREE.BoxGeometry(1, 0.3, 0.3); for (const n of ['tora', 'pedrinha', 'trouxa']) W.pool.define('o:' + n, { geo: caixa, mat: new THREE.MeshStandardMaterial() });
const longe = { x: 1e6, y: 1e6, z: 0 }, tempos = []; const anda = (s, cada, P = longe) => { let i = 0; for (; i < s / DT && W.fisica.coisas.length; i++) { W.fisica.update(DT, P); tempos.push(W.fisica.ms); if (cada?.(i * DT) === false) break; } return i * DT; };
const novaColeta = () => { const c = new Coleta(W, { aviso() {}, som() {}, impactos: { solta() {} }, gesto() {} }); c.corpoDoToco = { geometry: new THREE.CylinderGeometry(0.5, 0.5, 0.5) }; c.quem = { x: 0, y: 0, z: 0, angle: 0 }; return c; };
// lugar com a inclinação pedida, em terra
const acha = (mi, ma, x0 = 2000) => { for (let k = 0; k < 4000; k++) { const x = x0 + (k % 60) * 130, y = -5000 + Math.floor(k / 60) * 130, s = W.field.slope(x, y); if (H(x, y) > 25 && s >= mi && s <= ma) return [x, y]; } return null; };

if (quer('arvore')) for (const [nome, mi, ma, alt, copa] of [['plano', 0, 0.06, 13, { y: 12, r: 7 }], ['ladeira', 0.35, 0.5, 11, { y: 10, r: 5 }], ['palmeira', 0, 0.06, 9, { y: 8, r: 3 }]]) {
  const [x, y] = acha(mi, ma); enche(x, y); const q = { id: 'prova' + nome, x, y, z: H(x, y), sp: nome === 'palmeira' ? 'acai' : 'angelim', collider: 24, s: 1, rot: 0, kind: 'tree' };
  const S = W.fisica.arvore(q, [1, 0], alt, copa); let bate = 0, vmax = 0, ant = 1, tR = 0, tB = 0; const e = new THREE.Vector3();
  const t = anda(14, (t) => { if (S.range) tR ||= t + 1e-6; if (S.bateu) tB ||= t; e.setFromMatrixColumn(S.matriz, 1).normalize(); const a = Math.acos(Math.min(1, e.y)); vmax = Math.max(vmax, (a - bate) / DT); bate = a; if (S.parou) return false; });
  const ang = bate * 57.3, P = S.em(alt * 0.8 * M), folga = (P.pos.y - H(P.pos.x, P.pos.z)) / M;
  const para = S.matriz.elements[4]; diz(S.parou && para > 0.5 && t > 1.6 && t < 8 && tB > 1.2 && Math.abs(tB - tR - 1.75) < 0.35 && vmax < 3 && folga > -0.3 && (ang > 60 || nome === 'ladeira'), `árvore ${nome}: parou em ${f1(t)} s, inclinação final ${f1(ang)} graus, ponta a ${f2(folga)} m do chão, giro máximo ${f1(vmax)} rad/s, range ${f2(tB - tR)} s antes de bater`);
}
if (quer('mata')) { // na mata de verdade, com as vizinhas em volta
  enche(-600, 200); const L = W.streamer.propsNear(-600, 200, 900).filter((q) => q.kind === 'tree').slice(0, 14), A = [];
  for (const [i, q] of L.entries()) { const alt = 8 + i * 1.1, S = W.fisica.arvore(q, [1, 0], alt, { y: alt * 0.95, r: 3 + (i % 4) * 2 }); anda(12, () => (S.parou ? false : undefined)); const m = S.matriz.elements; A.push(Math.round(Math.acos(Math.min(1, m[5])) * 57.3)); }
  diz(A.length > 8 && A.every((a) => a > 40), `mata: ${A.length} árvores deitam no meio das outras, inclinação final ${A.join(' ')} graus`);
}
if (quer('toras')) for (const [nome, mi, ma] of [['plano', 0, 0.05], ['ladeira', 0.3, 0.42], ['ladeira forte', 0.6, 0.8]]) {
  const [x, y] = acha(mi, ma), C = novaColeta(); W.obras.length = 0; enche(x, y); const q = { id: 'x' + nome, x, y, z: H(x, y), collider: 24 };
  const eixo = new THREE.Vector3(1, 0.05, 0).normalize(), solto = { em: (d) => ({ pos: new THREE.Vector3(x + eixo.x * d, H(x, y) + 30 + eixo.y * d, y), eixo }) };
  C.tombou(q, [1, 0], 14, solto); const T = W.obras.filter((p) => p.item), de = T.map((p) => [p.x, p.y]); const t = anda(20);
  const andou = T.map((p, i) => Math.hypot(p.x - de[i][0], p.y - de[i][1]) / M), folga = T.map((p) => (p.z - H(p.x, p.y)) / M);
  diz(T.length === 5 && T.every((p) => !p.solta && p.quat) && folga.every((v) => v > -0.3 && v < 0.6), `toras ${nome}: ${T.length} paradas em ${f1(t)} s, andaram ${andou.map(f1).join(' ')} m, base a ${folga.map(f2).join(' ')} m do chão`);
}
if (quer('largar')) {
  const [x, y] = acha(0, 0.06), C = novaColeta(); W.obras.length = 0; enche(x, y); C.quem = { x, y, z: H(x, y), angle: 0.5 };
  for (const id of ['madeira', 'pedra', 'fibra']) C.larga(id, 3); const n = W.obras.length, t = anda(12, null, C.quem);
  for (const p of W.obras) console.log('     ', p.item, 'a', f2(Math.hypot(p.x - x, p.y - y) / M), 'm do jogador,', f2((p.z - H(p.x, p.y)) / M), 'm do chão');
  diz(n === 3 && W.obras.every((p) => !p.solta && Math.hypot(p.x - x, p.y - y) < 4 * M && Math.abs(p.z - H(p.x, p.y)) < 20), `largar: parado em ${f1(t)} s, ao alcance`);
}
if (quer('casa')) {
  const [x, y] = acha(0, 0.06); W.obras.length = 0; enche(x, y); const z = H(x, y), fins = [];
  for (const [nome, h, tam] of [['parede', 60, [140, 130, 12]], ['telhado', 200, [150, 14, 150]], ['piso', 170, [140, 10, 140]]]) {
    const g = new THREE.BoxGeometry(...tam); g.computeBoundingBox(); const o = new THREE.Mesh(g); o.matrixAutoUpdate = false; o.matrix.makeTranslation(x, z + h + 10, y); const m0 = o.matrix.clone();
    W.fisica.peca(o, m0, o.matrix, g.boundingBox, () => fins.push([nome, (o.matrix.elements[13] - H(o.matrix.elements[12], o.matrix.elements[14])) / M, Math.hypot(o.matrix.elements[12] - x, o.matrix.elements[14] - y) / M]));
  }
  const t = anda(12); diz(fins.length === 3 && fins.every((f) => f[1] > -0.2 && f[1] < 2 && f[2] < 5), `casa: ${fins.length} peças acabam em ${f1(t)} s: ${fins.map((f) => `${f[0]} a ${f2(f[1])} m do chão e ${f1(f[2])} m do lugar`).join(', ')}`);
}
if (quer('pedra')) { // pedra grande (mais de 4 mil triângulos) montada em fatias: o que cai nela para em cima
  W.fisica.limpa(); const [x, y] = acha(0, 0.06); enche(x, y); W.obras.length = 0; const g = new THREE.IcosahedronGeometry(2, 24), m = new THREE.Matrix4().makeScale(M, M, M).setPosition(x, H(x, y), y), velho = W.physics.bodiesNear;
  W.physics.bodiesNear = () => [{ model: { geometry: g }, m }]; const C = novaColeta(), p = C.poe('pedra', 1, 'pedrinha', x + 10, y, H(x, y) + 3.2 * M, 0, 1);
  W.fisica.solta(p, { pos: { x: p.x, y: p.z, z: p.y }, quat: new THREE.Quaternion() }); let em = 0, cheio = 0; const t = anda(6, (t) => { if (!W.fisica.fila.length && !cheio) cheio = t + DT; em = Math.max(em, W.fisica.ms); const r = Math.hypot(p.x - x, p.y - y, p.z - H(x, y)) / M; if (t > 0.45 && r < 1.9) { cheio = 99; return false; } });
  diz(cheio > DT && cheio < 0.45, `pedra de ${g.attributes.position.count / 3} triângulos: pronta em ${f2(cheio)} s, em ${(W.fisica.fixos.get(m) || []).length} pedaços, quadro mais caro ${f1(em)} ms; a pedrinha não entra nela (${f1(t)} s)`); W.physics.bodiesNear = velho; W.fisica.limpa();
}
if (quer('agua')) { // cai no rio com ele cheio e seco; parado, sobe e desce com a água
  let A = null; for (let k = 0; k < 40000 && !A; k++) { const x = -3000 + (k % 200) * 40, y = -3000 + Math.floor(k / 200) * 40; if (H(x, y) < -75 && H(x + 60, y) < -75 && H(x - 60, y) < -75) A = [x, y]; }
  for (const nivel of [0, 26, -27]) {
    poeNivel(nivel); const [x, y] = A, C = novaColeta(); W.obras.length = 0; enche(x, y); C.boiam(); C.quem = { x, y, z: nivel, angle: 0.5 };
    const p = C.poe('madeira', 3, 'tora', x, y, nivel + 40, 0.4, 1), t = C.poe('fibra', 3, 'trouxa', x + 30, y, nivel + 40, 0, 1), g = C.poe('pedra', 1, 'pedrinha', x - 30, y, nivel + 40, 0, 1);
    for (const q of [p, t, g]) W.fisica.solta(q, { pos: { x: q.x, y: q.z, z: q.y }, quat: new THREE.Quaternion() }); const s = anda(16);
    const erro = [p, t].map((q) => q.z - Fisica.flor(q).boia), fundo = g.z - H(g.x, g.y);
    diz(!p.solta && erro.every((e) => Math.abs(e) < 5) && Math.abs(fundo) < 6, `água no nível ${nivel}: em ${f1(s)} s a tora e a trouxa boiam (erro ${erro.map(f1).join(' ')}), a pedra fica a ${f1(fundo)} do fundo`);
    const volta = JSON.parse(JSON.stringify(C.guarda())); W.obras.length = 0; const D = novaColeta(); D.volta(volta); D.update(0); const q = W.obras.find((o) => o.sp === 'tora');
    for (const n of [12, 26, 5, -14, -27]) { poeNivel(n); for (let i = 0; i < 3; i++) D.update(0); } const f = Fisica.flor(q); diz(Math.abs(q.z - Math.max(f.boia, H(q.x, q.y) + f.seco)) < 1, `reaberto, a tora acompanha o rio até a seca (${f1(q.z - f.boia)} da água)`);
  }
  let B = null; for (let k = 0; k < 40000 && !B; k++) { const x = -3000 + (k % 200) * 40, y = -3000 + Math.floor(k / 200) * 40, h = H(x, y); if (h > 4 && h < 12) B = [x, y]; }
  poeNivel(0); W.obras.length = 0; enche(...B); const C = novaColeta(), p = C.poe('madeira', 3, 'tora', ...B), z0 = p.z; C.update(0); const parado = p.z === z0; poeNivel(26); C.update(0); const cheia = p.z - z0; poeNivel(-27); C.update(0);
  diz(parado && cheia > 5 && Math.abs(p.z - z0) < 6, `tora na margem: a cheia levanta ${f1(cheia)}, a seca devolve ao chão (${f1(p.z - z0)})`); poeNivel(0);
}
if (quer('salvo')) {
  const [x, y] = acha(0.3, 0.42), C = novaColeta(); W.obras.length = 0; enche(x, y); const eixo = new THREE.Vector3(1, 0, 0), q = { id: 's', x, y, z: H(x, y), collider: 24 }; C.tombou(q, [1, 0], 9, { em: (d) => ({ pos: new THREE.Vector3(x + d, H(x + d, y) + 40, y), eixo }) });
  anda(0.4); const meio = JSON.parse(JSON.stringify(C.guarda())); anda(20); const fim = JSON.parse(JSON.stringify(C.guarda())), antes = W.obras.filter((p) => p.item).map((p) => p.m.clone());
  W.obras.length = 0; W.cut.clear(); const D = novaColeta(); D.volta(fim); const v = W.obras.filter((p) => p.item), dif = Math.max(...v.map((p, i) => Math.max(...p.m.elements.map((e, k) => Math.abs(e - antes[i].elements[k])))));
  diz(v.length === 3 && dif < 0.8, `salvo: ${v.length} toras voltam como pararam (maior diferença ${f2((dif / M) * 100)} cm)`);
  W.obras.length = 0; novaColeta().volta(meio); const s = W.obras.filter((p) => p.item); diz(s.length === 3 && s.every((p) => Math.abs(p.z - H(p.x, p.y)) < 3), 'salvo no meio da queda: voltam deitadas no chão');
  W.obras.length = 0; novaColeta().volta({ tocos: [], soltos: [['madeira', 3, 'tora', Math.round(x), Math.round(y), Math.round(H(x, y)), 1.2, 1]] }); diz(W.obras.length === 1 && !W.obras[0].quat, 'jogo salvo antigo (sem o giro) continua abrindo');
}
if (quer('bichos')) {
  Object.assign(W.fisica, { tronco() {}, malha() {} }); W.fisica.limpa?.(); // em terreno livre: encostado num tronco, o bicho para apoiado nele
  const arq = { onca: 'bicho-onca', cutia: 'bicho-cutia', paca: 'bicho-paca' };
  for (const k of Object.keys(arq).filter((k) => !pedidas.some((p) => arq[p]) || pedidas.includes(k))) {
    const glb = await modelo(J, `assets/${arq[k]}.glb`), D = new Dinos(cena, W); D.spotFor = () => null;
    for (const [nome, mi, ma, vel, de] of [['parado', 0, 0.06, 0, 1.57], ['de frente', 0, 0.06, 0, Math.PI], ['correndo', 0, 0.06, 1, 0], ['ladeira', 0.35, 0.5, 0, 1.57]]) {
      const [x, y] = acha(mi, ma); enche(x, y); const d = D.spawn(k, x, y), sp = d.sp; d.z = H(x, y); d.a = 0.6; d.scale = 1; d.think = () => {}; const b = (d.body = new RigBody(cena, glb, sp));
      for (let i = 0; i < 50; i++) { d.speed = vel * sp.run; d.want = d.speed; d.update(DT, W, longe); b.update(d, W, true, DT); }
      const em = [d.x, d.y], t0 = performance.now(); d.damage(1e4); d.golpe = { x: Math.cos(d.a + de), y: Math.sin(d.a + de), forca: Math.min(1.7, 60 / sp.length + 0.5) }; b.update(d, W, true, DT); const nasce = performance.now() - t0;
      const alto = d.body.group.position.y, quadril0 = d.pelvis[2] - H(d.pelvis[0], d.pelvis[1]); const T = d.tombo, dob = {}; let empina = 0;
      const t = T ? anda(12, () => { d.update(DT, W, longe); b.update(d, W, true, DT); for (const [n, a] of d.tombo?.dobra?.() || []) dob[n] = Math.max(dob[n] || 0, a * 57.3); empina = Math.max(empina, Math.abs(new THREE.Vector3(Math.cos(d.a), 0, Math.sin(d.a)).applyQuaternion(T.corpos[0].q1).y)); if (d.tombo?.parado) return false; }) : 0;
      // quanto do corpo ficou debaixo da terra ou no ar
      let min = 1e9, fundo = 0, n = 0, maxA = 0; b.root.updateMatrixWorld(true); b.root.traverse((o) => { if (!o.isSkinnedMesh || o.userData.pelo) return; const v = new THREE.Vector3(); for (let i = 0; i < o.geometry.attributes.position.count; i += 7) { const S = o.geometry.attributes.skinWeight; o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld).divideScalar(S.getX(i) + S.getY(i) + S.getZ(i) + S.getW(i)); const h = v.y - H(v.x, v.z); min = Math.min(min, h); maxA = Math.max(maxA, h); if (h < -0.07 * sp.length) fundo++; n++; } });
      if (process.env.TREME && T) console.log('      ', T.corpos.map((c) => f2(c.v.length()) + '/' + f1(c.w || 0)).join(' ')); const quadril = d.pelvis[2] - H(d.pelvis[0], d.pelvis[1]), andou = Math.hypot(d.x - em[0], d.y - em[1]) / M, cima = T ? new THREE.Vector3(0, 1, 0).applyQuaternion(T.corpos[0].q1).y : 1;
      diz(!!T && !T.ruim && !!d.tombo && t < 9.2 && quadril < quadril0 * 0.85 && Math.abs(cima) < 0.8 && (dob.coxa || 0) < 100 && empina < 0.75 && fundo / n < 0.08 && maxA < b.height * b.group.scale.x * 1.15, `${k} ${nome}: parou em ${f1(t)} s, andou ${f2(andou)} m, quadril ${f1(quadril0)} → ${f1(quadril)}, dorso para cima ${f2(cima)}, mais baixo ${f1(min)}, enterrado ${f1((100 * fundo) / n)}%, criado em ${f1(nasce)} ms, dobra máxima ${Object.entries(dob).map(([n, a]) => n + ' ' + a.toFixed(0)).join(', ')} graus, empina ${(Math.asin(Math.min(1, empina)) * 57.3).toFixed(0)} graus`);
      b.dispose(); D.todos = [];
    }
  }
}
if (quer('custo') || !pedidas.length) { tempos.sort((a, b) => a - b); console.log(`custo por quadro com algo caindo (CPU desta máquina): mediana ${f2(tempos[tempos.length >> 1])} ms, 1% pior ${f2(tempos[Math.floor(tempos.length * 0.99)])} ms, máximo ${f2(tempos.at(-1))} ms, ${tempos.length} quadros`); }
console.log(ruim ? ruim + ' problema(s)' : 'tudo certo'); process.exit(ruim ? 1 : 0);
